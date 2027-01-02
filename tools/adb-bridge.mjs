// IDATA TOOLS · ADB bridge: lets the web page talk to the computer's own adb server (Wi-Fi "Wireless debugging").
// Zero dependencies, Node 18+. Listens on 127.0.0.1 only and accepts WebSocket upgrades only from the allowed sites.
// A WebSocket on /dev?a=IP:5555 = one TCP socket straight to that device (the page signs in with the hub's shared key, so
// no "Allow" per computer and no adb.exe); on / = one to the adb server (127.0.0.1:5037, pairing with a code only); on
// /hub the page says hello and hands the shared key to the history mode, which keeps it in memory and never on disk.
//
// Device history (only when the file adb-bridge.token lies next to this one): this computer also watches every device
// by itself, day and night, and sends one summary a minute to the web site. It only reads (battery, access point,
// uptime, free space, app on screen, list of installed apps); it never changes a device. With the shared key it talks to
// the devices itself and leaves the USB cable alone; without it (never handed over yet) it works through adb.
import http from "node:http";
import net from "node:net";
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { basename, dirname, join } from "node:path";

const PORT = +process.env.BRIDGE_PORT || 15037;
const ADB_PORT = +process.env.ADB_SERVER_PORT || 5037;
const ORIGINS = (process.env.BRIDGE_ORIGINS || "https://idata-tools.flashbplbhub.workers.dev,http://localhost,http://127.0.0.1")
  .split(",").map((s) => s.trim()).filter(Boolean);
// http://localhost:8080 etc. count as http://localhost
const originOk = (o) => { if (!o) return false; try { const u = new URL(o); return ORIGINS.includes(u.origin) || ORIGINS.includes(u.protocol + "//" + u.hostname); } catch (e) { return false; } };
const GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";

/** one WebSocket frame (server -> client, never masked) */
function frame(op, payload) {
  const n = payload.length;
  const head = n < 126 ? Buffer.from([0x80 | op, n]) : n < 65536 ? Buffer.from([0x80 | op, 126, n >> 8, n & 255]) : (() => { const b = Buffer.alloc(10); b[0] = 0x80 | op; b[1] = 127; b.writeBigUInt64BE(BigInt(n), 2); return b; })();
  return Buffer.concat([head, payload]);
}

/** a device on the hub's own network with the fixed adb port; nothing else can be reached through the bridge */
const devAddr = (a) => { const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3}):(\d{4})$/.exec(String(a || "")); if (!m) return false; const [w, x, y, z, port] = m.slice(1).map(Number); return port >= 5555 && port <= 5585 && [w, x, y, z].every((n) => n < 256) && (w === 10 || (w === 172 && x >= 16 && x < 32) || (w === 192 && x === 168)); };
/** what the page hands over (memory only) and what it may know about this bridge */
export const newHub = () => ({ keys: [], mon: false, on: null, app: false });      // app = the installer put it here, so idata-bridge:// opens it

/** the frames a page sends: onData(bytes) per message part, end() when it leaves */
function wsRead(sock, onData, end) {
  let buf = Buffer.alloc(0);
  sock.on("error", end); sock.on("close", end); sock.on("end", end);      // "end": the page hung up without a goodbye. Without it the device stays taken (95W: for every computer)
  sock.on("data", (d) => {
    buf = Buffer.concat([buf, d]);
    for (;;) {
      if (buf.length < 2) return;
      const op = buf[0] & 15, masked = !!(buf[1] & 128);
      let len = buf[1] & 127, off = 2;
      if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); off = 4; }
      else if (len === 127) { if (buf.length < 10) return; len = Number(buf.readBigUInt64BE(2)); off = 10; }
      if (!masked) return end();   // browsers always mask; anything else is not a browser
      if (buf.length < off + 4 + len) return;
      const mask = buf.subarray(off, off + 4), data = Buffer.from(buf.subarray(off + 4, off + 4 + len));
      for (let i = 0; i < data.length; i++) data[i] ^= mask[i & 3];
      buf = buf.subarray(off + 4 + len);
      if (op === 8) return end();
      if (op === 9) sock.write(frame(10, data));
      else if (op === 0 || op === 1 || op === 2) onData(data);
    }
  });
}

export function startBridge({ port = PORT, adbPort = ADB_PORT, quiet = false, onNoAdb = null, hub = newHub(), addrOk = devAddr, dial = dialDev } = {}) {
  const say = (...a) => { if (!quiet) console.log(...a); };
  const server = http.createServer((req, res) => { res.writeHead(426, { "content-type": "text/plain" }); res.end("IDATA TOOLS ADB bridge"); });
  server.on("upgrade", (req, sock) => {
    const key = req.headers["sec-websocket-key"];
    if (!originOk(req.headers.origin) || !key || (req.headers.upgrade || "").toLowerCase() !== "websocket") {
      say("ปฏิเสธการเชื่อมต่อจาก", req.headers.origin || "(ไม่มี Origin)");
      sock.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n"); return;
    }
    sock.on("error", () => {});
    const accept = () => sock.write("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: " +
      crypto.createHash("sha1").update(key + GUID).digest("base64") + "\r\n\r\n");
    const refuse = (t) => sock.end(`HTTP/1.1 ${t}\r\nConnection: close\r\n\r\n`);
    let url; try { url = new URL(req.url, "http://x"); } catch (e) { return refuse("400 Bad Request"); }
    if (url.pathname === "/hub") {
      accept();
      const hello = () => sock.write(frame(1, Buffer.from(JSON.stringify({ v: 2, mon: hub.mon, key: hub.keys.length > 0, app: hub.app, fast: true, clear: true, calm: true, w95: true, quick: true, share: true }))));
      let text = "";
      wsRead(sock, (d) => {
        text += d.toString("utf8"); if (text.length > 65536) return sock.destroy();
        let j; try { j = JSON.parse(text); } catch (e) { return; }
        text = "";
        const ks = (Array.isArray(j && j.keys) ? j.keys : []).slice(0, 40).map(keyOf).filter(Boolean);
        if (hub.mon && ks.length) { hub.keys = ks; if (hub.on) hub.on(); }
        hello();
      }, () => sock.destroy());
      return hello();
    }
    const direct = url.pathname === "/dev", addr = url.searchParams.get("a");
    if (direct && !addrOk(addr)) return refuse("403 Forbidden");
    const piped = (err, tcp) => {
      if (err || sock.destroyed) { try { if (tcp) tcp.destroy(); } catch (e) {} refuse("502 Bad Gateway"); return; }
      let closing = false;
      const end = () => { if (closing) return; closing = true; try { sock.destroy(); } catch (e) {} try { tcp.destroy(); } catch (e) {} };
      accept();
      tcp.on("data", (d) => { if (!sock.destroyed) sock.write(frame(2, d)); });
      tcp.on("error", end);
      tcp.on("close", () => { if (!sock.destroyed) { try { sock.write(frame(8, Buffer.alloc(0))); } catch (e) {} } end(); });
      wsRead(sock, (d) => tcp.write(d), end);
    };
    // the page stops the adb server to give the USB cable back; the next connection starts it again (here)
    // straight to a device: take the page's call first, dial afterwards. A browser opens one WebSocket at a time to the same
    // address, so a device that is away would keep every other device (and the hello) waiting until its dial gives up
    if (direct) {
      accept(); let tcp = null, gone = false; const early = [];
      const end = () => { if (gone) return; gone = true; try { sock.destroy(); } catch (e) {} if (tcp) tcp.destroy(); };
      wsRead(sock, (d) => (tcp ? tcp.write(d) : early.push(d)), end);
      const away = () => { if (!gone) { gone = true; sock.end(frame(8, Buffer.from([4502 >> 8, 4502 & 255]))); } };      // 4502 = not reached
      return dial(addr).then((t) => {
        if (gone) return t.destroy();
        tcp = t; for (const d of early) t.write(d);
        t.on("data", (d) => { if (!sock.destroyed) sock.write(frame(2, d)); });
        t.on("error", end); t.on("close", () => { if (!sock.destroyed) { try { sock.write(frame(8, Buffer.alloc(0))); } catch (e) {} } end(); });
      }, away);
    }
    openAdb(adbPort, onNoAdb, piped);
  });
  return new Promise((ok, bad) => { server.once("error", bad); server.listen(port, "127.0.0.1", () => ok(server)); });
}

/* ---------- straight to a device: the adb protocol itself, signed with the hub's shared key ---------- */
// When the Wi-Fi drops in the middle of a session, the device can miss our goodbye and go on believing it is in that session.
// A 95W then takes calls but answers nobody, until USB debugging is switched off and on. Calling again from the same local port
// makes both systems notice the dead session and drop it (RFC 793, half-open connections), so nobody has to touch the device
// A device with its screen off, or changing access point, can be silent for a while. Keep-alive gives up about 10 s after its first
// question, so at 20 s it cut devices that were about to come back. The page and the monitor write often enough to notice a dead link
const QUIET = 300000;
const past = new Map();      // address -> { ports: local ports of sessions that ended, mute: the last call got no answer at all }
export async function dialDev(addr, ms = 6000) {
  const p = past.get(addr);
  if (p && p.mute) for (const port of [...p.ports]) {
    try {
      const t = await dialFrom(addr, Math.min(ms, 4000), port); p.ports.delete(port);
      if (!p.ports.size) { p.mute = false; return t; }
      t.destroy();
    } catch (e) { if (e.code !== "EADDRINUSE") p.ports.delete(port); }      // in use: Windows still holds the port, next time
  }
  return dialFrom(addr, ms);
}
function dialFrom(addr, ms, localPort) {
  return new Promise((ok, bad) => {
    const [host, port] = addr.split(":"), t = net.connect({ port: +port, host, localPort });
    const no = (e) => { clearTimeout(tm); t.destroy(); bad(e); }, tm = setTimeout(() => no(new Error("TIMEOUT")), ms);
    t.once("error", no);
    t.once("connect", () => {
      clearTimeout(tm); t.off("error", no); t.on("error", () => {}); t.setNoDelay(true); t.setKeepAlive(true, QUIET);
      const mine = t.localPort;
      t.once("close", () => {
        if (!past.has(addr)) past.set(addr, { ports: new Set(), mute: false });
        const p = past.get(addr);
        if (!t.bytesRead) { p.mute = true; return; }
        p.mute = false; p.ports.delete(mine); p.ports.add(mine); if (p.ports.size > 3) p.ports.delete([...p.ports][0]);
      });
      ok(t);
    });
  });
}
function keyOf(k) { try { return crypto.createPrivateKey({ key: Buffer.from(String(k), "base64url"), format: "der", type: "pkcs8" }); } catch (e) { return null; } }
const SHA1 = Buffer.from("3021300906052b0e03021a05000414", "hex");   // the device's 20 random bytes are signed as if they were a SHA-1
const packet = (cmd, a0, a1, body = Buffer.alloc(0)) => {
  const h = Buffer.alloc(24); h.write(cmd, 0, "latin1"); h.writeUInt32LE(a0, 4); h.writeUInt32LE(a1, 8); h.writeUInt32LE(body.length, 12);
  let sum = 0; for (const x of body) sum += x;
  h.writeUInt32LE(sum >>> 0, 16); h.writeUInt32LE((h.readUInt32LE(0) ^ 0xffffffff) >>> 0, 20);
  return Buffer.concat([h, body]);
};
/** Sign in to one device. A device that knows none of the keys gives NEEDS_ALLOW: it is never asked to show "Allow" from here. */
export async function openDevice(addr, keys, ms = 10000) {
  const tcp = await dialDev(addr);
  return new Promise((ok, bad) => {
    let buf = Buffer.alloc(0), n = 0, next = 1, up = false, over = null;
    const jobs = new Map();      // our stream id -> { out, done }
    const end = (e) => {
      if (over) return; over = e; clearTimeout(tm); tcp.destroy();
      if (!up) return bad(e);
      for (const j of jobs.values()) j.done(e); jobs.clear();
      if (link.onclose) link.onclose();
    };
    const tm = setTimeout(() => end(new Error("BUSY")), ms);      // it took the connection but says nothing: another computer is on it
    const link = {
      onclose: null, close: () => end(new Error("CLOSED")),
      sh: (cmd, wait = 12000) => new Promise((yes, no) => {
        if (over) return no(over);
        const id = next++, t = setTimeout(() => { jobs.delete(id); no(new Error("TIMEOUT")); }, wait);
        jobs.set(id, { out: [], done: (e) => { clearTimeout(t); const j = jobs.get(id); jobs.delete(id); e ? no(e) : yes(Buffer.concat(j.out).toString("utf8")); } });
        tcp.write(packet("OPEN", id, 0, Buffer.from("shell:" + cmd + "\0")));
      })
    };
    tcp.on("close", () => end(new Error("CLOSED")));
    tcp.on("data", (d) => {
      buf = Buffer.concat([buf, d]);
      while (!over && buf.length >= 24) {
        const cmd = buf.toString("latin1", 0, 4), a0 = buf.readUInt32LE(4), a1 = buf.readUInt32LE(8), len = buf.readUInt32LE(12);
        if (len > 1 << 21) return end(new Error("BAD_ANSWER"));
        if (buf.length < 24 + len) return;
        const body = Buffer.from(buf.subarray(24, 24 + len)); buf = buf.subarray(24 + len);
        if (cmd === "AUTH" && a0 === 1) {
          if (n >= keys.length) return end(new Error("NEEDS_ALLOW"));
          tcp.write(packet("AUTH", 2, 0, crypto.privateEncrypt({ key: keys[n++], padding: crypto.constants.RSA_PKCS1_PADDING }, Buffer.concat([SHA1, body]))));
        } else if (cmd === "CNXN") { up = true; clearTimeout(tm); ok(link); }
        else if (cmd === "WRTE") { const j = jobs.get(a1); if (j) { j.out.push(body); tcp.write(packet("OKAY", a1, a0)); } else tcp.write(packet("CLSE", a1, a0)); }
        else if (cmd === "CLSE") { const j = jobs.get(a1); if (j) { tcp.write(packet("CLSE", a1, a0)); j.done(null); } }
        else if (cmd === "OPEN") tcp.write(packet("CLSE", 0, a0));
        else if (cmd !== "OKAY") return end(new Error("BAD_ANSWER"));
      }
    });
    tcp.write(packet("CNXN", 0x01000000, 262144, Buffer.from("host::\0")));
  });
}

/** Windows: a click inside the black window starts "Select" and freezes the whole program until Esc. Switch that off for this window.
 *  PowerShell must start in a hidden console of its own and only then attach to ours: started in ours (UTF-8) it changes the font to one
 *  without Thai (everything shown as ????) and the title. */
function noSelect() {
  if (process.platform !== "win32") return;
  const ps = `$t = Add-Type -PassThru -Name C -Namespace I -MemberDefinition '[DllImport("kernel32.dll", CharSet = CharSet.Unicode)] public static extern IntPtr CreateFile(string n, uint a, uint s, IntPtr p, uint c, uint f, IntPtr t); [DllImport("kernel32.dll")] public static extern bool GetConsoleMode(IntPtr h, out uint m); [DllImport("kernel32.dll")] public static extern bool SetConsoleMode(IntPtr h, uint m); [DllImport("kernel32.dll")] public static extern bool FreeConsole(); [DllImport("kernel32.dll")] public static extern bool AttachConsole(uint p);'
[void]$t::FreeConsole(); if (-not $t::AttachConsole(${process.pid})) { exit }
$h = $t::CreateFile('CONIN$', 3221225472, 3, [IntPtr]::Zero, 3, 0, [IntPtr]::Zero); $m = [uint32]0
if ($t::GetConsoleMode($h, [ref]$m)) { [void]$t::SetConsoleMode($h, [uint32](($m -band 4294967231) -bor 128)) }
[void]$t::FreeConsole()`;
  spawn("powershell.exe", ["-NoProfile", "-EncodedCommand", Buffer.from(ps, "utf16le").toString("base64")], { stdio: "ignore", windowsHide: true }).on("error", () => {});
}

/** connect to the adb server; when nothing listens, start it (onNoAdb) and try again for a few seconds */
function openAdb(adbPort, onNoAdb, cb, tries = 0) {
  const t = net.connect(adbPort, "127.0.0.1");
  t.once("connect", () => { t.removeAllListeners("error"); cb(null, t); });
  t.once("error", (e) => {
    t.destroy();
    if (onNoAdb && e.code === "ECONNREFUSED" && tries < 6) { if (tries === 0) onNoAdb(); setTimeout(() => openAdb(adbPort, onNoAdb, cb, tries + 1), 1000); }
    else cb(e);
  });
}

/** start the adb server of Google's platform-tools (next to this file, or on PATH) so the first connect works */
function startAdb() {
  const here = dirname(fileURLToPath(import.meta.url));
  const exe = process.platform === "win32" ? "adb.exe" : "adb";
  const local = [join(here, exe), join(here, "platform-tools", exe), join(here, "..", "platform-tools", exe)].find(existsSync);
  const p = spawn(local || "adb", ["start-server"], { stdio: "ignore", windowsHide: true });
  p.on("error", () => console.log("หา adb ไม่เจอ: วางไฟล์นี้ไว้ในโฟลเดอร์ platform-tools หรือเพิ่ม adb ใน PATH"));
}

/* ---------- device history: watch every device and report once a minute ---------- */
const hex4 = (n) => n.toString(16).padStart(4, "0");
/** one request to the adb server -> everything it answers until it closes (len = the answer starts with its length) */
function adbAsk(port, steps, { len = false, ms = 12000 } = {}) {
  return new Promise((ok, bad) => {
    const s = net.connect(port, "127.0.0.1"); let buf = Buffer.alloc(0), i = 0, over = false;
    const end = (e, v) => { if (over) return; over = true; clearTimeout(t); s.destroy(); e ? bad(e) : ok(v); };
    const t = setTimeout(() => end(new Error("TIMEOUT")), ms);
    const send = () => s.write(hex4(Buffer.byteLength(steps[i])) + steps[i]);
    s.on("connect", send); s.on("error", end);
    s.on("data", (d) => {
      buf = Buffer.concat([buf, d]);
      while (i < steps.length && buf.length >= 4) {
        const st = buf.toString("latin1", 0, 4);
        if (st !== "OKAY") { if (st === "FAIL" && buf.length < 8) return; return end(new Error(buf.toString("utf8", 8) || st)); }
        buf = buf.subarray(4); if (++i < steps.length) send();
      }
      if (len && i === steps.length && buf.length >= 4) { const n = parseInt(buf.toString("latin1", 0, 4), 16); if (buf.length >= 4 + n) end(null, buf.toString("utf8", 4, 4 + n)); }
    });
    s.on("close", () => (i === steps.length && !len ? end(null, buf.toString("utf8")) : end(new Error("CLOSED"))));
  });
}
// everything in one command per device; "@@" separates the answers. The Wi-Fi report goes on by itself once its one line is there: on Android 6
// (95W) it can take over 10 s to end, and all that time nobody else would get in (same as WIFI_INFO in src/adb.js)
const READ_CMD = ["getprop ro.serialno", "getprop ro.product.model", "dumpsys battery", "(dumpsys wifi </dev/null 2>/dev/null &) | grep -m1 mWifiInfo", "cat /proc/uptime", "df -k /data 2>/dev/null | tail -n 1",
  "dumpsys window 2>/dev/null | grep -m1 mCurrentFocus"].join("; echo @@; ") + "; echo @@";
export function parseRead(out, now = Date.now()) {
  const p = String(out).replace(/\r/g, "").split("@@").map((x) => x.trim());
  if (p.length < 8 || !p[0]) return null;      // cut off half way, or not a device's answer
  const n = (re, t) => { const m = re.exec(t); return m ? Number(m[1]) : null; };
  const temp = n(/^\s*temperature: *(-?\d+)/m, p[2]), up = n(/^([\d.]+)/, p[4]), df = /\s(\d+)\s+(\d+)\s+(\d+)\s+\d+%/.exec(p[5]);
  const ap = /BSSID: ?([0-9a-fA-F]{2}(?::[0-9a-fA-F]{2}){5})/.exec(p[3]), foc = /\s([A-Za-z][\w.]*)\/[\w.$]+\}?/.exec(p[6]);
  return { s: p[0], m: p[1], b: n(/^\s*level: *(\d+)/m, p[2]), c: /powered: *(true|false)/.test(p[2]) ? (/powered: *true/.test(p[2]) ? 1 : 0) : null, h: temp == null ? null : Math.round(temp / 10),
    a: ap && !/^02:00:00:00:00:00$/.test(ap[1]) ? ap[1].toUpperCase() : null, r: ap ? n(/RSSI: *(-?\d+)/, p[3]) : null,
    u: up == null ? null : Math.round(now - up * 1000), f: df && +df[1] ? Math.round((+df[3] / +df[1]) * 100) : null, g: foc ? foc[1] : null };
}

export function startMonitor({ url, token, adbPort = ADB_PORT, file = null, startAdb: wake = null, say = console.log, reportMs = 60000, graceMs = 60000, readMs = 0, appsMs = 7 * 60000, dialMs = 60000, atOnce = 20, blipMs = 90000, soonMs = 3000, gapMs = 15000, apMs = 5000, nearMs = 20000, hub = newHub(), addrOk = devAddr, open = null }) {
  const devs = new Map();     // serial -> what is known now
  const links = new Map();    // adb name (ip:port, adb-…, USB serial) -> { s, fails, failAt, busy, dev = the straight link }
  const denied = new Map();   // address -> when it refused the shared key
  const away = new Map();     // serial -> why it cannot be reached: "ref" = it is on but Wi-Fi debugging is off, "key" = does not know the shared key, "off" = no answer at all
  let mem = { id: crypto.randomUUID(), addrs: {}, one: {} }, stop = false, track = null, readyAt = Infinity, every = readMs || 30000, lastSay = "", sending = false;
  try { if (file) mem = { ...mem, ...JSON.parse(readFileSync(file, "utf8")) }; } catch (e) { /* first start */ }
  // straight to the devices, or through adb? Once the shared key was handed over it is never adb again: adb signs with this
  // computer's own key, which would make every new device in the hub show "Allow"
  const direct = () => hub.keys.length > 0 || !!mem.direct;
  hub.mon = true;
  const save = () => { try { if (file) writeFileSync(file, JSON.stringify(mem)); } catch (e) { /* read-only folder */ } };
  mem.one = mem.one || {}; delete mem.solo;      // the old list also held devices that had only been silent for a moment
  save();
  // Some models (95W) serve one computer at a time: holding the link would lock every other computer out. Those are visited:
  // connect, read, hang up. While another computer is on one it does not answer, which still means it is there
  // a device not proven to be like that is given 3 minutes, not half a day
  const held = (s) => (mem.one[s] ? 12 * 3600e3 : 180e3), visit = (l) => { l.solo = true; if (l.dev) { l.dev.onclose = null; l.dev.close(); l.dev = null; } };
  const once = (t) => { if (t !== lastSay) { lastSay = t; say(new Date().toLocaleTimeString("th-TH") + " · " + t); } };
  const ipOf = (a) => String(a).replace(/:\d+$/, "");
  // at most `atOnce` devices are talked to at the same time
  const line = []; let running = 0;
  const queue = (fn) => new Promise((ok) => { line.push(() => fn().catch(() => {}).finally(() => { running--; ok(); next(); })); next(); });
  const next = () => { while (running < atOnce && line.length) { running++; line.shift()(); } };

  const alive = (s) => [...links.values()].some((l) => l.s === s);
  // a device came, went or moved to another access point: told a moment later, not at the next full minute (at most one report per gapMs)
  let soonT = null, lastRep = 0, standby = false;
  const soon = () => { if (!stop && !soonT && !standby) soonT = setTimeout(() => { soonT = null; if (!stop) report(); }, Math.max(soonMs, lastRep + gapMs - Date.now(), readyAt === Infinity ? 0 : readyAt - Date.now() + 50)); };
  const turn = (d, up, at, y) => { if (d.up === up) return; d.up = up; if (!up) d.downAt = at; d.tr.push(y ? [at, 0, y] : [at, up ? 1 : 0]); if (d.tr.length > 60) d.tr.shift(); soon(); };
  // a link that breaks is not yet a device that is gone: call it again every few seconds first, and only then say so (from when it broke)
  const blips = new Map();    // serial -> [since, how the link ended]
  const lose = (l, at, y) => {
    const s = l.s; l.s = null; if (!s || alive(s)) return;
    if (!direct() || !blipMs) return turn(devs.get(s), false, at, y);
    if (devs.get(s).up && !blips.has(s)) { blips.set(s, [at, y]); setTimeout(redial, Math.min(500, blipMs / 10)); }
  };   // y: "cut" = the link closed, "mute" = no answer any more

  const ask = (addr, l, cmd, ms) => (l.dev ? l.dev.sh(cmd, ms) : adbAsk(adbPort, ["host:transport:" + addr, "shell:" + cmd], { ms }));
  const watchLink = (a, l) => { l.dev.onclose = () => { if (links.get(a) !== l) return; links.delete(a); lose(l, Date.now(), "cut"); }; };
  /** Silent to a second caller while the first link answers, twice in a row: that is the model. Silent once is only bad Wi-Fi (null = cannot tell, ask again later) */
  async function takesOne(addr, l) {
    for (let i = 0; i < 2; i++) {
      try { (await openDevice(addr, hub.keys, 5000)).close(); return false; } catch (e) { if (e.message !== "BUSY") return null; }
      try { await l.dev.sh("getprop ro.serialno", 3000); } catch (e) { return null; }
    }
    return true;
  }
  async function read(addr, l) {
    if (l.busy) return;
    l.busy = true;
    try {
      if (l.solo) l.dev = await openDevice(addr, hub.keys, 8000);
      const x = parseRead(await ask(addr, l, READ_CMD));
      if (links.get(addr) !== l) return;       // the link went away while reading
      if (!x) throw new Error("NO_ANSWER");
      l.fails = 0; l.okAt = Date.now();
      if (l.s && l.s !== x.s) lose(l, Date.now());   // the address was given to another device
      l.s = x.s;
      if (/:\d+$/.test(addr)) mem.addrs[addr] = [x.s, Date.now()];
      let d = devs.get(x.s);
      if (!d) devs.set(x.s, (d = { up: false, tr: [], a: null }));
      const now = Date.now(); blips.delete(x.s); turn(d, true, now);
      // an access point counts after two readings in a row (a device between two APs flips back and forth); the second one comes at once
      if (x.a && x.a !== d.a) {
        if (d.cand === x.a) { d.a = x.a; d.aT = d.candT; d.cand = null; soon(); }
        else { d.cand = x.a; d.candT = now; setTimeout(() => { if (!stop && links.get(addr) === l && d.cand) queue(() => read(addr, l)); }, apMs); }
      } else if (x.a) d.cand = null;
      Object.assign(d, { m: x.m, b: x.b, c: x.c, h: x.h, u: x.u, f: x.f, g: x.g, r: x.r, at: now });
      if (now - (d.pkAt || 0) >= appsMs) {
        const t = await ask(addr, l, "pm list packages", 20000), pk = [...t.matchAll(/^package:([\w.]+)\s*$/gm)].map((m) => m[1]).sort();
        d.pkAt = now; if (pk.length > 5) d.pk = pk.join(" ");      // a device still starting up answers with nothing
      }
      if (/^95W/i.test(x.m) && !mem.one[x.s]) { mem.one[x.s] = 1; save(); }      // known model: never hold it, or no page gets in
      if (l.solo && !mem.one[x.s] && l.dev) { l.solo = false; watchLink(addr, l); }      // it was only silent for a moment: stay on it
      if (l.dev && !l.solo && !l.tried) {      // once per link: does it take a second computer?
        l.tried = true;
        if (mem.one[x.s]) visit(l);
        else {
          const one = await takesOne(addr, l); l.asks = (l.asks || 0) + 1; if (one === null && l.asks < 5) l.tried = false;
          if (one && links.get(addr) === l) { mem.one[x.s] = 1; visit(l); save(); }
        }
      }
    } catch (e) {
      // adb can go on listing a device that has lost its power: three readings without an answer = gone since the first
      if (links.get(addr) !== l) return;
      if (l.solo && e.message === "BUSY" && Date.now() - l.okAt < held(l.s)) { l.fails = 0; return; }
      if (!l.fails++) l.failAt = Date.now();
      // straight link: a new call gets through as soon as the device wakes, the old link waits longer and longer between its tries
      if (l.fails >= (l.dev && !l.solo && blipMs ? 1 : 3)) { const straight = l.solo || l.dev; if (straight) links.delete(addr); lose(l, l.failAt, "mute"); if (l.dev) l.dev.close(); }
    } finally { if (l.solo && l.dev) { l.dev.close(); l.dev = null; } l.busy = false; }
  }
  // a spare computer leaves a 95W alone: its readings go nowhere, and each visit keeps the main computer and the pages out
  const readAll = () => { for (const [a, l] of links) if (!l.busy && !(standby && l.solo && l.okAt && mem.one[l.s])) queue(() => read(a, l)); };

  function watch() {
    if (stop || direct()) return;
    const s = track = net.connect(adbPort, "127.0.0.1"); let buf = "", okd = false;
    s.on("connect", () => s.write(hex4(18) + "host:track-devices"));
    s.on("error", () => {});
    s.on("data", (b) => {
      buf += b.toString("latin1");
      if (!okd) { if (buf.length < 4) return; if (!buf.startsWith("OKAY")) return s.destroy(); buf = buf.slice(4); okd = true; readyAt = Date.now() + graceMs; dial(); }
      while (buf.length >= 4) {
        const n = parseInt(buf.slice(0, 4), 16); if (buf.length < 4 + n) break;
        const on = new Set(buf.slice(4, 4 + n).split("\n").map((x) => x.split("\t")).filter((x) => x[1] && x[1].trim() === "device").map((x) => x[0])); buf = buf.slice(4 + n);
        for (const [a, l] of [...links]) if (!on.has(a)) { links.delete(a); lose(l, Date.now()); }
        for (const a of on) if (!links.has(a)) { const l = { s: null, fails: 0, busy: false }; links.set(a, l); queue(() => read(a, l)); }
      }
    });
    s.on("close", () => {
      if (stop || direct()) return;
      // adb itself stopped: that says nothing about the devices, so nobody is marked as lost and nothing is sent until it is back
      readyAt = Infinity; links.clear();
      once("adb บนคอมนี้ไม่ทำงาน กำลังเปิดใหม่ (ช่วงนี้ไม่ส่งข้อมูล)");
      if (wake) wake();
      setTimeout(watch, 3000);
    });
  }
  // devices that announce themselves, and the addresses reached before (a device back on Wi-Fi does not call by itself)
  let dialing = false, opened = false;
  /** the page handed over the shared key: let go of adb (and with it the USB cable) and go straight to the devices */
  hub.on = () => {
    denied.clear();
    if (!mem.direct) { mem.direct = true; save(); links.clear(); if (track) track.destroy(); adbAsk(adbPort, ["host:kill"], { ms: 3000 }).catch(() => {}); }
    if (readyAt === Infinity) readyAt = Date.now() + graceMs;
    once("🔑 ได้กุญแจกลางจากเว็บแล้ว ต่อเครื่องเองโดยไม่ใช้ adb และไม่จับสาย USB");
    dial();
  };
  const calling = new Set();
  async function call(a) {
    if (calling.has(a) || links.has(a)) return;
    calling.add(a);
    try {
      const dev = await openDevice(a, hub.keys); if (stop) return dev.close();
      const k = { s: null, fails: 0, busy: false, dev }; links.set(a, k);
      watchLink(a, k);
      queue(() => read(a, k));
    } catch (e) {
      const s = (mem.addrs[a] || [])[0];
      if (s && e.message === "BUSY" && !stop) {      // another computer is on it right now
        const k = { s, fails: 0, busy: false, dev: null, okAt: Date.now() }; visit(k); links.set(a, k);
        if (!devs.has(s)) devs.set(s, { up: false, tr: [], a: null });
        blips.delete(s); turn(devs.get(s), true, Date.now()); return;
      }
      if (s && e.code === "ECONNREFUSED") gone(s);      // it is there and says no: nothing to wait for
      if (s) away.set(s, e.message === "NEEDS_ALLOW" ? "key" : e.code === "ECONNREFUSED" ? "ref" : "off");
      if (e.message === "NEEDS_ALLOW") { denied.set(a, Date.now()); once("เครื่องที่ " + a + " ยังไม่ได้อนุญาตกุญแจกลาง · เสียบสายเพิ่มที่หน้าไร้สาย 1 ครั้ง"); } } finally { calling.delete(a); }
  }
  const gone = (s) => { const b = blips.get(s); if (b) { blips.delete(s); turn(devs.get(s), false, ...b); } };
  function redial() {
    if (stop) return;
    for (const [s, [t]] of [...blips]) {
      if (Date.now() - t >= blipMs) gone(s);
      else for (const [a, x] of Object.entries(mem.addrs)) if (x[0] === s && addrOk(a)) call(a);
    }
  }
  /** gone within the last hour (a truck that left, a restart, Wi-Fi off and on): called every 20 s, the others every minute */
  function dialNear() {
    if (stop || !direct() || !hub.keys.length) return;
    for (const [a, [s]] of Object.entries(mem.addrs)) { const d = devs.get(s); if (d && !d.up && Date.now() - (d.downAt || 0) < 3600e3 && !blips.has(s) && !alive(s) && addrOk(a) && Date.now() - (denied.get(a) || 0) > 10 * 60000) call(a); }
  }
  async function dialDirect() {
    if (dialing || stop) return;
    if (!hub.keys.length) { once("รอกุญแจกลาง: เปิดเว็บ IDATA TOOLS ที่คอมนี้แล้วล็อกอิน (ช่วงนี้ไม่ส่งข้อมูล)"); if (open && !opened) { opened = true; open(); } return; }
    dialing = true;
    try {
      const haveS = new Set([...links.values()].map((l) => l.s).filter(Boolean)), l = [];
      for (const [a, [s, t]] of Object.entries(mem.addrs)) {
        if (Date.now() - t > 14 * 86400e3) { delete mem.addrs[a]; continue; }
        if (addrOk(a) && !links.has(a) && !haveS.has(s) && Date.now() - (denied.get(a) || 0) > 10 * 60000) l.push(a);
      }
      await Promise.all(Array.from({ length: 16 }, async () => { while (l.length && !stop) await call(l.shift()); }));
      save();
    } finally { dialing = false; }
  }
  async function dial() {
    if (direct()) return dialDirect();
    if (dialing || stop) return; dialing = true;
    try {
      const have = new Set([...links.keys()].map(ipOf)), want = new Set();
      const haveS = new Set([...links.values()].map((l) => l.s).filter(Boolean));
      let sv = ""; try { sv = await adbAsk(adbPort, ["host:mdns:services"], { len: true, ms: 5000 }); } catch (e) { /* adb without mDNS */ }
      for (const m of sv.matchAll(/^(\S+)\s+_adb-tls-connect\._tcp\.?\s+(\d+\.\d+\.\d+\.\d+:\d+)/gm)) if (!have.has(ipOf(m[2])) && !links.has(m[1] + "._adb-tls-connect._tcp") && !links.has(m[1] + "._adb-tls-connect._tcp.")) want.add(m[2]);
      for (const [a, [s, t]] of Object.entries(mem.addrs)) {
        if (Date.now() - t > 14 * 86400e3) { delete mem.addrs[a]; continue; }
        if (!have.has(ipOf(a)) && !haveS.has(s)) want.add(a);
      }
      const l = [...want];
      await Promise.all(Array.from({ length: 16 }, async () => { while (l.length && !stop) { try { await adbAsk(adbPort, ["host:connect:" + l.shift()], { len: true, ms: 10000 }); } catch (e) { /* not there */ } } }));
      save();
    } finally { dialing = false; }
  }

  async function report() {
    if (sending || Date.now() < readyAt) return;
    sending = true; lastRep = Date.now();
    // a device that was there before adb restarted and did not come back
    for (const [s, d] of devs) if (d.up && !alive(s) && !blips.has(s)) turn(d, false, d.at || Date.now());
    const cut = new Map([...devs].map(([s, d]) => [s, d.tr.length]));
    const lists = [...devs].filter(([, d]) => d.pk && d.pk !== d.pkSent).slice(0, 10).map(([s, d]) => [s, d.pk]);
    const body = { id: mem.id, now: Date.now(), d: [...devs].map(([s, d]) => ({ s, m: d.m, up: d.up ? 1 : 0, b: d.b, c: d.c, h: d.h, f: d.f, u: d.u, a: d.a, aT: d.aT, r: d.r, ip: (Object.entries(mem.addrs).filter(([a, x]) => x[0] === s && addrOk(a)).sort((p, q) => q[1][1] - p[1][1])[0] || [])[0], g: d.g, at: d.at, tr: d.tr })), x: [...away].filter(([s]) => !alive(s)).slice(0, 500), pk: lists.map(([s, t]) => ({ s, pk: t.split(" ") })) };
    try {
      const r = await fetch(url + "/api/mon/report", { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + token }, body: JSON.stringify(body), signal: AbortSignal.timeout(20000) });
      const j = await r.json().catch(() => ({}));
      // devices added on any computer: their addresses come back with the answer (to a computer standing by as well)
      for (const [a, s] of Array.isArray(j.addrs) ? j.addrs.slice(0, 1000) : []) if (addrOk(a) && !mem.addrs[a]) { mem.addrs[a] = [String(s), Date.now()]; if (direct() && hub.keys.length && !alive(String(s))) call(a); }
      const was = standby; standby = r.status === 409; if (was && !standby) readAll();
      if (standby) return once("⏸ คอมสำรอง: มีคอมอื่นเก็บประวัติอยู่ · ถ้าคอมนั้นปิด เครื่องนี้จะเก็บต่อให้เอง");
      if (!r.ok) throw new Error(j.error || "HTTP " + r.status);
      for (const [s, n] of cut) devs.get(s).tr.splice(0, n);
      if ([...devs.values()].some((d) => d.tr.length)) soon();      // changed while this report was on its way
      for (const [s, t] of lists) if ((j.took || []).includes(s)) devs.get(s).pkSent = t;
      if (!readMs && j.read >= 15 && j.read <= 120 && j.read * 1000 !== every) { every = j.read * 1000; clearInterval(tRead); tRead = setInterval(readAll, every); }
      once("📡 ส่งประวัติแล้ว · ต่ออยู่ " + [...devs.values()].filter((d) => d.up).length + " จาก " + devs.size + " เครื่อง");
    } catch (e) { once("ส่งประวัติไม่สำเร็จ: " + e.message + " (จะลองใหม่เอง)"); }
    finally { sending = false; }
  }
  if (direct()) { readyAt = Infinity; dial(); } else watch();
  let tRead = setInterval(readAll, every);
  const tDial = setInterval(dial, dialMs), tNear = setInterval(dialNear, nearMs), tRep = setInterval(report, reportMs), tBlip = setInterval(redial, Math.max(50, Math.min(5000, blipMs / 4)));
  return { devs, links, report, stop() { stop = true; clearTimeout(soonT); clearInterval(tRead); clearInterval(tDial); clearInterval(tNear); clearInterval(tRep); clearInterval(tBlip); if (track) track.destroy(); for (const l of links.values()) if (l.dev) { l.dev.onclose = null; l.dev.close(); } } };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  // adb is started only when the Wi-Fi page asks for it, so the USB cable keeps working in the other pages
  const hub = newHub(); hub.app = basename(dirname(fileURLToPath(import.meta.url))) === "iData-Bridge";
  startBridge({ onNoAdb: startAdb, hub }).then(() => {
    noSelect();
    console.log("ตัวกลาง ADB พร้อม · เปิดหน้าเว็บ แล้วกดสวิตช์ 📶 Wi-Fi");
    console.log("ปิดหน้าต่างนี้เมื่อเลิกใช้ · ฟังเฉพาะเครื่องนี้ (127.0.0.1) พอร์ต " + PORT);
    const here = dirname(fileURLToPath(import.meta.url)), tf = [join(here, "adb-bridge.token"), join(here, "adb-bridge.token.txt")].find(existsSync);
    if (tf) {
      const token = readFileSync(tf, "utf8").replace(/^\uFEFF/, "").trim();
      if (token.length < 24) return console.log("ไฟล์ adb-bridge.token ไม่ถูกต้อง (สั้นเกินไป) จึงไม่เก็บประวัติ");
      console.log("📡 โหมดเก็บประวัติเครื่อง: เปิดหน้าต่างนี้ค้างไว้ตลอด · เปิดเว็บที่คอมนี้แล้วล็อกอิน 1 ครั้ง เพื่อรับกุญแจกลาง");
      startMonitor({ url: (process.env.MON_URL || "https://idata-tools.flashbplbhub.workers.dev").replace(/\/$/, ""), token, file: join(here, "adb-monitor.json"), startAdb, hub,
        open: () => { if (process.platform === "win32") spawn("explorer.exe", ["https://idata-tools.flashbplbhub.workers.dev/#wifi"], { stdio: "ignore" }).on("error", () => {}); } });
    }
  }).catch((e) => { console.log(e.code === "EADDRINUSE" ? "ตัวกลางเปิดอยู่แล้ว (พอร์ต " + PORT + ")" : "เปิดไม่ได้: " + e.message); process.exit(e.code === "EADDRINUSE" ? 3 : 1); });
}
