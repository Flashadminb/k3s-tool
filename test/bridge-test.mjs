// Checks the Wi-Fi bridge: tools/adb-bridge.mjs (origin check, byte piping) and the page-side connector (src/wsconn.js
// + AdbServerClient) against a fake adb server. Run: node test/bridge-test.mjs
import { createRequire } from "node:module";
import net from "node:net";
import http from "node:http";
import crypto from "node:crypto";
import { build } from "esbuild";
import { startBridge } from "../tools/adb-bridge.mjs";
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
await br.close(); bridge.close(); fake.close(); web.close();
console.log(fails ? fails + " FAILED" : "all passed");
process.exit(fails ? 1 : 0);
