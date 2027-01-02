// Checks the Wi-Fi bridge: tools/adb-bridge.mjs (origin check, byte piping) and the page-side connector (src/wsconn.js
// + AdbServerClient) against a fake adb server. Run: node test/bridge-test.mjs
import { createRequire } from "node:module";
import net from "node:net";
import http from "node:http";
import crypto from "node:crypto";
import { build } from "esbuild";
import { fakeAdbd } from "./fake-adbd.mjs";
import { startBridge, newHub, dialDev } from "../tools/adb-bridge.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");

let fails = 0;
const ok = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) fails++; };
const listen = (srv) => new Promise((r) => srv.listen(0, "127.0.0.1", () => r(srv.address().port)));

// fake adb server: "host:version" and "host:devices-l" (one Wi-Fi device + one USB device)
const seen = [];
const hex4 = (n) => n.toString(16).padStart(4, "0");
const reply = (t) => "OKAY" + hex4(t.length) + t;
const fake = net.createServer((s) => {
  let b = "";
  s.on("data", (d) => {
    b += d.toString();
    while (b.length >= 4 && b.length >= 4 + parseInt(b.slice(0, 4), 16)) {
      const n = parseInt(b.slice(0, 4), 16), cmd = b.slice(4, 4 + n); b = b.slice(4 + n); seen.push(cmd);
      if (cmd === "host:version") s.write(reply("0029"));
      else if (cmd.startsWith("host:devices")) s.write(reply("10.21.120.45:38211 device product:k3s model:K3S device:k3s transport_id:1\nUSB123 device product:q9 model:Q9 device:q9 transport_id:2\n"));
      else s.write("FAIL" + hex4(7) + "unknown");
    }
  });
});
const adbPort = await listen(fake);
const bridge = await startBridge({ port: 0, adbPort, quiet: true });
const bport = bridge.address().port;

// 1) the origin check: raw upgrade requests
const upgrade = (origin) => new Promise((res) => {
  const req = http.request({ host: "127.0.0.1", port: bport, headers: { Connection: "Upgrade", Upgrade: "websocket", "Sec-WebSocket-Version": "13", "Sec-WebSocket-Key": crypto.randomBytes(16).toString("base64"), ...(origin ? { Origin: origin } : {}) } });
  req.on("upgrade", (r, s) => { s.destroy(); res(r.statusCode); });
  req.on("response", (r) => { res(r.statusCode); r.resume(); });
  req.on("error", () => res(0)); req.end();
});
ok(await upgrade("https://idata-tools.flashbplbhub.workers.dev") === 101, "bridge accepts the IDATA TOOLS site");
ok(await upgrade("http://localhost:8080") === 101, "bridge accepts localhost (dev)");
ok(await upgrade("https://evil.example") === 403, "bridge rejects another site");
ok(await upgrade(null) === 403, "bridge rejects a request with no Origin");

// adb server not running (the page stopped it to free the USB cable): the bridge starts it again on the next connection
{
  const late = net.createServer((s) => s.end());
  const probe = net.createServer(); const freePort = await listen(probe); probe.close();
  let started = 0;
  const b2 = await startBridge({ port: 0, adbPort: freePort, quiet: true, onNoAdb: () => { started++; late.listen(freePort, "127.0.0.1"); } });
  const code = await new Promise((res) => {
    const req = http.request({ host: "127.0.0.1", port: b2.address().port, headers: { Connection: "Upgrade", Upgrade: "websocket", "Sec-WebSocket-Version": "13", "Sec-WebSocket-Key": crypto.randomBytes(16).toString("base64"), Origin: "http://localhost" } });
    req.on("upgrade", (r, s) => { s.destroy(); res(r.statusCode); }); req.on("response", (r) => { res(r.statusCode); r.resume(); }); req.on("error", () => res(0)); req.end();
  });
  ok(code === 101 && started === 1, "bridge starts the adb server when none is running, then connects (" + code + ", started " + started + ")");
  b2.close(); late.close();
}

// 2) the page side, in a real browser served from http://localhost (an allowed origin)
const js = (await build({ stdin: { contents: `import { AdbServerClient } from "@yume-chan/adb"; import { wsConnector } from "./src/wsconn.js";
window.run = async (port) => { const c = new AdbServerClient(wsConnector("ws://127.0.0.1:" + port));
  const v = await c.getVersion(); const l = await c.getDevices(["device", "offline", "unauthorized"]);
  let nb = ""; try { await new AdbServerClient(wsConnector("ws://127.0.0.1:1", 800)).getVersion(); } catch (e) { nb = e.message; }
  return { v, l: l.map((x) => x.serial + "|" + x.state + "|" + x.model), nb }; };`, resolveDir: process.cwd(), loader: "js" }, bundle: true, write: false, format: "iife" })).outputFiles[0].text;
const web = http.createServer((q, r) => { r.writeHead(200, { "content-type": "text/html" }); r.end("<!doctype html><script>" + js.replace(/<\/script>/g, "<\\/script>") + "</script>"); });
const wport = await listen(web);
const br = await chromium.launch(); const page = await br.newPage();
await page.goto("http://localhost:" + wport + "/");
const r = await page.evaluate((p) => window.run(p), bport);
ok(r.v === 0x29, "page: adb server version through the bridge (" + r.v + ")");
ok(r.l.length === 2 && r.l[0] === "10.21.120.45:38211|device|K3S", "page: device list through the bridge " + JSON.stringify(r.l));
ok(r.nb === "NO_BRIDGE", "page: no bridge gives NO_BRIDGE (" + r.nb + ")");
ok(seen.includes("host:version"), "fake adb server saw the commands");

// 3) the shared key: page -> bridge -> device, with the real page code and a device that really checks the signature
{
  const pair = () => crypto.generateKeyPairSync("rsa", { modulusLength: 2048 }), mine = pair(), other = pair(), b64 = (k) => k.privateKey.export({ type: "pkcs8", format: "der" }).toString("base64url");
  const big = "x".repeat(300000), sh = (c) => c.includes("getprop ro.serialno") ? "K3SREAL01\n" : c.includes("tcp.port") ? "5555\n" : c.includes("big") ? big : "";
  const A = fakeAdbd({ trust: [mine.publicKey], shell: sh }), B = fakeAdbd({ trust: [other.publicKey], shell: sh }), pa = await listen(A.srv), pb = await listen(B.srv);
  const hub = newHub(); hub.mon = true; hub.app = true; let told = 0; hub.on = () => told++;
  const b3 = await startBridge({ port: 0, adbPort: 1, quiet: true, hub, addrOk: () => true }), p3 = b3.address().port;
  const strict = await startBridge({ port: 0, adbPort: 1, quiet: true, hub: newHub() }), p4 = strict.address().port;
  const code = async (port) => (await build({ stdin: { contents: `import * as adb from "./src/adb.js"; window.adb = adb;`, resolveDir: process.cwd(), loader: "js" }, bundle: true, write: false, format: "iife" })).outputFiles[0].text.replaceAll("127.0.0.1:15037", "127.0.0.1:" + port);
  await page.addScriptTag({ content: await code(p3) });
  const x = await page.evaluate(async ([keys, a, b]) => {
    adb.setSharedKeys(keys.map(adb.unb64u)); const out = { h0: await adb.bridgeHello(), h1: await adb.bridgeHello() };
    const d = await adb.openDirect(a); out.s = d.serial; out.via = d.via; out.open = await adb.wifiPortOpen(d); out.big = (await d.sh("cat big")).out.length;
    const d2 = await adb.openDirect(a); out.two = d2.serial; await d2.close(); out.still = (await d.sh("getprop ro.serialno")).out.trim(); await d.close();
    try { await adb.openDirect(b); } catch (e) { out.deny = e.message; } try { await adb.openDirect("127.0.0.1:1"); } catch (e) { out.gone = e.message; } return out;
  }, [[b64(mine)], "127.0.0.1:" + pa, "127.0.0.1:" + pb]);
  ok(x.h0 && x.h0.mon && x.h0.app && x.h1.key === true && hub.keys.length === 1 && told === 1, "the page hands the shared key to the always-on bridge once " + JSON.stringify([x.h0, x.h1]));
  ok(x.s === "K3SREAL01" && x.via === "wifi" && x.open === true, "page: opens a device with the shared key, no Allow");
  ok(x.big === 300000, "page: a large answer arrives whole (" + x.big + ")");
  ok(x.two === "K3SREAL01" && x.still === "K3SREAL01", "two connections to one device at the same time do not disturb each other");
  ok(x.deny === "NEEDS_ALLOW" && A.log.asked + B.log.asked === 0, "a device without the shared key: NEEDS_ALLOW, and nothing pops up on it (" + x.deny + ")");
  ok(!!x.gone && x.gone !== "NEEDS_ALLOW", "a device that is away gives an error soon (" + x.gone + ")");
  // a link put down for another computer: a device that serves one at a time is free then, and the next command calls it again by itself
  let sn = "K3SREAL09"; const R = fakeAdbd({ solo: true, trust: [mine.publicKey], shell: (c) => c.includes("ro.serialno") ? sn + "\n" : "hi\n" }), pr = await listen(R.srv);
  await page.evaluate(async (a) => { window.r = await adb.openDirect(a); window.rGone = false; r.disconnected.then(() => { rGone = true; }); }, "127.0.0.1:" + pr);
  const r1 = await page.evaluate(async () => { const busy = r.sh("x"), no = await r.rest(); await busy; const yes = await r.rest(); await new Promise((f) => setTimeout(f, 400)); return { no, yes, closed: r.closed, gone: rGone }; });
  ok(r1.no === false && r1.yes === true && !r1.closed && !r1.gone && R.log.live.size === 0, "rest: not while a command runs; afterwards the device is free and still on the page " + JSON.stringify(r1));
  const r2 = await page.evaluate(async () => (await Promise.all([r.sh("a"), r.sh("b"), r.sh("c")])).map((v) => v.out.trim()).join());
  ok(r2 === "hi,hi,hi" && R.log.live.size === 1, "three commands at once wake it with one call (" + r2 + ", " + R.log.live.size + ")");
  // another computer is on it when this page wants it back: not gone, a clear answer, and it works again once that one is done
  await page.evaluate(() => r.rest()); await new Promise((f) => setTimeout(f, 300)); const rival = net.connect(pr, "127.0.0.1"); rival.on("error", () => {}); await new Promise((f) => setTimeout(f, 200));
  const r4 = await page.evaluate(async () => { const e = await r.sh("a").then(() => "ran", (x) => x.message); return { e, rest: r.resting, closed: r.closed, gone: rGone }; });
  ok(r4.e.startsWith("คอมอื่นกำลังใช้") && r4.rest && !r4.closed && !r4.gone, "in use by another computer: not called lost " + JSON.stringify(r4));
  const r5p = page.evaluate(async () => (await r.sh("a")).out.trim()); setTimeout(() => rival.destroy(), 20000);
  ok(await r5p === "hi", "the other one lets go after 20 s: the waiting command goes through");
  await page.evaluate(() => r.rest()); sn = "SOMEBODYELSE"; const nCmd = R.log.cmds.length;
  const r3 = await page.evaluate(async () => { const e = await r.sh("rm important").then(() => "ran", (x) => x.message); await new Promise((f) => setTimeout(f, 300)); return { e, closed: r.closed, gone: rGone }; });
  ok(r3.e === "UNPLUGGED" && r3.closed && r3.gone && !R.log.cmds.slice(nCmd).some((c) => c.includes("rm important")), "the address belongs to another device by now: the command is not sent to it, the old one counts as gone " + JSON.stringify(r3));
  R.srv.close();
  // a command cut off by a breaking link must end soon, not hang for ever
  const Q = fakeAdbd({ trust: [mine.publicKey], silent: /^tcpip:|cut-off/, shell: (c) => c.includes("ro.serialno") ? "K3SREAL02\n" : c.includes("addr show wlan0") ? "inet 10.0.0.9/24\n" : c.includes("/proc/net/tcp") ? "  sl  local_address rem_address   st\n   0: 00000000:15B3 00000000:0000 0A 0\n   1: 9578150A:15B3 4D78150A:C001 01 0\n   2: 9578150A:9999 0100007F:C001 01 0\n   0: 0000000000000000FFFF00009578150A:15B3 0000000000000000FFFF00005878150A:C2 01\n   3: 0000000000000000FFFF00009578150A:15B3 0000000000000000FFFF00005878150A:C200 01 0\n" : "" }), pq = await listen(Q.srv);
  const z = await page.evaluate(async (a) => {
    const lim = (p) => Promise.race([p.then((r) => r, (e) => e.message), new Promise((r) => setTimeout(() => r("HUNG"), 4000))]);
    const cut = await lim((await adb.openDirect(a)).sh("cut-off")); const steps = [];
    return { cut, port: await lim(adb.enableWifiPort(await adb.openDirect(a), 5555, (t) => steps.push(t))), steps: steps.length, who: await adb.portPeers(await adb.openDirect(a)) };
  }, "127.0.0.1:" + pq);
  ok(z.cut === "UNPLUGGED", "a command on a link that breaks fails at once (" + z.cut + ")");
  ok(z.port && z.port.restarted === true && z.port.ip === "10.0.0.9" && z.steps === 1, "opening the wireless port: a cut-off answer is not a failure and does not hang " + JSON.stringify(z.port));
  ok(JSON.stringify(z.who) === '["10.21.120.77","10.21.120.88"]', "reads who holds the wireless port " + JSON.stringify(z.who));
  Q.srv.close();
  // devices that are away (their dial takes seconds to give up) must not hold up the hello nor a device that is there
  const slow = await startBridge({ port: 0, adbPort: 1, quiet: true, hub, addrOk: () => true, dial: (x) => x.startsWith("10.9.") ? new Promise((r, bad) => setTimeout(() => bad(new Error("TIMEOUT")), 3000)) : new Promise((r) => { const t = net.connect(+x.split(":")[1], "127.0.0.1", () => r(t)); }) });
  await page.addScriptTag({ content: await code(slow.address().port) });
  const w = await page.evaluate(async ([keys, a]) => {
    adb.setSharedKeys(keys.map(adb.unb64u)); const dead = [1, 2, 3, 4].map((i) => adb.openDirect("10.9.0." + i + ":5555").then(() => "opened", (e) => e.message + (e.far && e.ms > 2500 && e.ms < 6000 ? "" : " far " + e.far + " ms " + e.ms)));
    let t = performance.now(); const h = await adb.bridgeHello(), hello = performance.now() - t; t = performance.now(); const d = await adb.openDirect(a), open = performance.now() - t; await d.close();
    const h2 = await adb.bridgeHello(); return { v: h && h.v, fast: h && h.fast, again: h2 && h2.v, hello, open, dead: await Promise.all(dead) };
  }, [[b64(mine)], "127.0.0.1:" + pa]);
  ok(w.v === 2 && w.fast === true && w.again === 2 && w.hello < 1500 && w.open < 1500, "4 devices that are away do not hold up the hello (" + Math.round(w.hello) + " ms) nor another device (" + Math.round(w.open) + " ms)");
  ok(w.dead.every((x) => x === "NO_BRIDGE"), "and each is reported as not reached, by the bridge itself and with the time it took " + JSON.stringify(w.dead));
  slow.close();
  // a device that takes the call but stays silent is called again from the port of the session it may still believe in
  {
    const nap = (ms) => new Promise((r) => setTimeout(r, ms)); let good = false, seen = [];
    // up to three rounds: another program on this computer may take a freed port in between (then the bridge leaves it for next time)
    for (let i = 0; i < 3 && !good; i++) {
      const from = []; let mute = false; const one = net.createServer((s) => { from.push(s.remotePort); s.on("error", () => {}); s.on("data", () => {}); if (!mute) s.write("HI"); }), at = "127.0.0.1:" + await listen(one);
      const talk = async () => { const t = await dialDev(at); t.on("data", () => {}); await nap(120); t.resetAndDestroy(); await nap(80); };
      await talk(); await talk(); mute = true; await talk(); mute = false; await talk(); await talk();
      good = from[0] !== from[1] && ![from[0], from[1]].includes(from[2]) && from[3] === from[0] && from[4] === from[1] && !from.slice(0, 5).includes(from[5]);
      seen.push(from.map((x) => from.indexOf(x))); one.close();
    }
    ok(good, "a silent device: the old sessions are cleared from their own ports, then calls are normal again " + JSON.stringify(seen));
  }
  // the page goes away without a goodbye, or while the bridge is still dialling: the device must not stay taken
  {
    let held = 0; const one = net.createServer((s) => { held++; s.on("error", () => {}); s.on("data", () => {}); s.on("close", () => held--); }), po = await listen(one);
    const lag = await startBridge({ port: 0, adbPort: 1, quiet: true, hub, addrOk: () => true, dial: () => new Promise((r) => setTimeout(() => { const t = net.connect(po, "127.0.0.1", () => r(t)); }, 300)) });
    const call = () => { const c = net.connect(lag.address().port, "127.0.0.1"); c.on("error", () => {}); c.on("data", () => {});
      c.write("GET /dev?a=10.9.0.9:5555 HTTP/1.1\r\nHost: x\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nOrigin: http://localhost\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n\r\n"); return c; };
    const nap = (ms) => new Promise((r) => setTimeout(r, ms)), a1 = call(); await nap(700); const was = held; a1.end(); const a2 = call(); await nap(100); a2.end(); await nap(900);
    ok(was === 1 && held === 0, "a page that is gone never leaves the device taken (" + was + " -> " + held + ")");
    lag.close(); one.close();
  }
  await page.addScriptTag({ content: await code(p4) });
  const y = await page.evaluate(async (a) => { try { await adb.openDirect(a); return "opened"; } catch (e) { return e.message; } }, "127.0.0.1:" + pa);
  ok(y !== "opened", "the real bridge refuses addresses that are not a device port in the hub's network (" + y + ")");
  b3.close(); strict.close(); A.srv.close(); B.srv.close();
}
await br.close(); bridge.close(); fake.close(); web.close();
console.log(fails ? fails + " FAILED" : "all passed");
process.exit(fails ? 1 : 0);
