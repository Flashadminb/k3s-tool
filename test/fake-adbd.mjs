// A device's own adb service on a TCP port (what "adb tcpip 5555" opens), for the tests: asks for a signature, checks it
// against the public keys it was told to trust, and answers "shell:" / "exec:" streams. solo: one computer at a time, the next
// one is connected but hears nothing until the first hangs up (as the 95W does). opts: { solo, trust: [KeyObject], shell(cmd) -> text }
import net from "node:net";
import crypto from "node:crypto";
const SHA1 = Buffer.from("3021300906052b0e03021a05000414", "hex");
export function fakeAdbd(opts) {
  const log = { signed: 0, asked: 0, live: new Set(), cmds: [] };
  const wait = []; let cur = null;
  const free = (s) => { if (cur !== s) return; cur = null; while (wait.length && !cur) { const n = wait.shift(); if (!n.destroyed) { cur = n; n.resume(); } } };
  const srv = net.createServer((s) => {
    if (opts.solo) { s.on("close", () => free(s)); s.on("end", () => free(s)); if (cur) wait.push(s); else cur = s; }
    let buf = Buffer.alloc(0), token = null, id = 100, v2 = false;
    const send = (cmd, a0, a1, body = Buffer.alloc(0)) => {
      const h = Buffer.alloc(24); h.write(cmd, 0, "latin1"); h.writeUInt32LE(a0, 4); h.writeUInt32LE(a1, 8); h.writeUInt32LE(body.length, 12);
      h.writeUInt32LE(body.reduce((x, y) => x + y, 0), 16); h.writeUInt32LE((h.readUInt32LE(0) ^ 0xffffffff) >>> 0, 20); s.write(Buffer.concat([h, body]));
    };
    const ask = () => { token = crypto.randomBytes(20); send("AUTH", 1, 0, token); };
    log.live.add(s); s.on("close", () => log.live.delete(s)); s.on("error", () => {});
    s.on("data", (d) => {
      buf = Buffer.concat([buf, d]);
      while (buf.length >= 24 && buf.length >= 24 + buf.readUInt32LE(12)) {
        const cmd = buf.toString("latin1", 0, 4), a0 = buf.readUInt32LE(4), a1 = buf.readUInt32LE(8), n = buf.readUInt32LE(12), body = buf.subarray(24, 24 + n); buf = buf.subarray(24 + n);
        if (cmd === "CNXN") { v2 = body.includes("shell_v2"); ask(); }
        else if (cmd === "AUTH" && a0 === 2) {
          const good = opts.trust.some((k) => { try { return crypto.publicDecrypt({ key: k, padding: crypto.constants.RSA_PKCS1_PADDING }, body).equals(Buffer.concat([SHA1, token])); } catch (e) { return false; } });
          if (good) { log.signed++; send("CNXN", 0x01000000, 4096, Buffer.from("device::ro.product.name=k3s;ro.product.model=K3S;ro.product.device=k3s;features=cmd\0")); } else ask();
        } else if (cmd === "AUTH" && a0 === 3) log.asked++;      // the device would show "Allow" now
        else if (cmd === "OPEN") {
          const c = body.toString().replace(/\0$/, ""), me = id++; log.cmds.push(c);
          // no answer at all, then the link breaks: what a device does while it restarts its adb
          if (opts.silent && opts.silent.test(c)) { setTimeout(() => s.destroy(), 300); continue; }
          if (!/^(shell|exec):/.test(c)) { send("CLSE", 0, a0); continue; }
          send("OKAY", me, a0); const out = Buffer.from(opts.shell(c.slice(c.indexOf(":") + 1)));
          for (let i = 0; i < out.length; i += 4096) send("WRTE", me, a0, out.subarray(i, i + 4096));
          send("CLSE", me, a0);
        }
      }
    });
    if (opts.solo && cur !== s) s.pause();
  });
  return { srv, log };
}
