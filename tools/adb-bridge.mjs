// IDATA TOOLS · ADB bridge: lets the web page talk to the computer's own adb server (Wi-Fi "Wireless debugging").
// Zero dependencies, Node 18+. Listens on 127.0.0.1 only and accepts WebSocket upgrades only from the allowed sites.
// Every WebSocket = one TCP socket to the adb server (127.0.0.1:5037); bytes are piped both ways. Nothing is stored.
//
// Device history (only when the file adb-bridge.token lies next to this one): this computer also watches every device
// by itself, day and night, and sends one summary a minute to the web site. It only reads (battery, access point,
// uptime, free space, app on screen, list of installed apps); it never changes a device. While it watches, adb keeps
// the USB cable, so use one always-on computer that is not used for the cable pages.
import http from "node:http";
import net from "node:net";
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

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

export function startBridge({ port = PORT, adbPort = ADB_PORT, quiet = false, onNoAdb = null } = {}) {
  const say = (...a) => { if (!quiet) console.log(...a); };
  const server = http.createServer((req, res) => { res.writeHead(426, { "content-type": "text/plain" }); res.end("IDATA TOOLS ADB bridge"); });
  server.on("upgrade", (req, sock) => {
    const key = req.headers["sec-websocket-key"];
    if (!originOk(req.headers.origin) || !key || (req.headers.upgrade || "").toLowerCase() !== "websocket") {
      say("ปฏิเสธการเชื่อมต่อจาก", req.headers.origin || "(ไม่มี Origin)");
      sock.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n"); return;
    }
    sock.on("error", () => {});
    // the page stops the adb server to give the USB cable back; the next connection starts it again (here)
    openAdb(adbPort, onNoAdb, (err, tcp) => {
    if (err || sock.destroyed) { try { if (tcp) tcp.destroy(); } catch (e) {} sock.end("HTTP/1.1 502 Bad Gateway\r\nConnection: close\r\n\r\n"); return; }
    let open = true, buf = Buffer.alloc(0), closing = false;
    const end = () => { if (closing) return; closing = true; try { sock.destroy(); } catch (e) {} try { tcp.destroy(); } catch (e) {} };
    sock.write("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: " +
      crypto.createHash("sha1").update(key + GUID).digest("base64") + "\r\n\r\n");
    tcp.on("data", (d) => { if (!sock.destroyed) sock.write(frame(2, d)); });
    tcp.on("error", end);
    tcp.on("close", () => { if (open && !sock.destroyed) { try { sock.write(frame(8, Buffer.alloc(0))); } catch (e) {} } end(); });
    sock.on("error", end); sock.on("close", end);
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
        else if (op === 0 || op === 1 || op === 2) tcp.write(data);
      }
    });
    });
  });
  return new Promise((ok, bad) => { server.once("error", bad); server.listen(port, "127.0.0.1", () => ok(server)); });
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
// everything in one command per device; "@@" separates the answers
const READ_CMD = ["getprop ro.serialno", "getprop ro.product.model", "dumpsys battery", "dumpsys wifi 2>/dev/null | grep -m1 mWifiInfo", "cat /proc/uptime", "df -k /data 2>/dev/null | tail -n 1",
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

export function startMonitor({ url, token, adbPort = ADB_PORT, file = null, startAdb: wake = null, say = console.log, reportMs = 60000, graceMs = 60000, readMs = 0, appsMs = 7 * 60000, dialMs = 60000, atOnce = 20 }) {
  const devs = new Map();     // serial -> what is known now
  const links = new Map();    // adb name (ip:port, adb-…, USB serial) -> { s, fails, failAt, busy }
  let mem = { id: crypto.randomUUID(), addrs: {} }, stop = false, track = null, readyAt = Infinity, every = readMs || 30000, lastSay = "", sending = false;
  try { if (file) mem = { ...mem, ...JSON.parse(readFileSync(file, "utf8")) }; } catch (e) { /* first start */ }
  const save = () => { try { if (file) writeFileSync(file, JSON.stringify(mem)); } catch (e) { /* read-only folder */ } };
  save();
  const once = (t) => { if (t !== lastSay) { lastSay = t; say(new Date().toLocaleTimeString("th-TH") + " · " + t); } };
  const ipOf = (a) => String(a).replace(/:\d+$/, "");
  // at most `atOnce` devices are talked to at the same time
  const line = []; let running = 0;
  const queue = (fn) => new Promise((ok) => { line.push(() => fn().catch(() => {}).finally(() => { running--; ok(); next(); })); next(); });
  const next = () => { while (running < atOnce && line.length) { running++; line.shift()(); } };

  const alive = (s) => [...links.values()].some((l) => l.s === s);
  const turn = (d, up, at) => { if (d.up === up) return; d.up = up; d.tr.push([at, up ? 1 : 0]); if (d.tr.length > 60) d.tr.shift(); };
  const lose = (l, at) => { const s = l.s; l.s = null; if (s && !alive(s)) turn(devs.get(s), false, at); };

  async function read(addr, l) {
    if (l.busy) return;
    l.busy = true;
    try {
      const x = parseRead(await adbAsk(adbPort, ["host:transport:" + addr, "shell:" + READ_CMD]));
      if (links.get(addr) !== l) return;       // the link went away while reading
      if (!x) throw new Error("NO_ANSWER");
      l.fails = 0;
      if (l.s && l.s !== x.s) lose(l, Date.now());   // the address was given to another device
      l.s = x.s;
      if (/:\d+$/.test(addr)) mem.addrs[addr] = [x.s, Date.now()];
      let d = devs.get(x.s);
      if (!d) devs.set(x.s, (d = { up: false, tr: [], a: null }));
      const now = Date.now(); turn(d, true, now);
      // an access point counts after two readings in a row (a device between two APs flips back and forth)
      if (x.a && x.a !== d.a) { if (d.cand === x.a) { d.a = x.a; d.aT = d.candT; d.cand = null; } else { d.cand = x.a; d.candT = now; } } else if (x.a) d.cand = null;
      Object.assign(d, { m: x.m, b: x.b, c: x.c, h: x.h, u: x.u, f: x.f, g: x.g, r: x.r, at: now });
      if (now - (d.pkAt || 0) >= appsMs) {
        const t = await adbAsk(adbPort, ["host:transport:" + addr, "shell:pm list packages"], { ms: 20000 }), pk = [...t.matchAll(/^package:([\w.]+)\s*$/gm)].map((m) => m[1]).sort();
        d.pkAt = now; if (pk.length > 5) d.pk = pk.join(" ");      // a device still starting up answers with nothing
      }
    } catch (e) {
      // adb can go on listing a device that has lost its power: three readings without an answer = gone since the first
      if (links.get(addr) !== l) return;
      if (!l.fails++) l.failAt = Date.now();
      if (l.fails >= 3) lose(l, l.failAt);
    } finally { l.busy = false; }
  }
  const readAll = () => { for (const [a, l] of links) if (!l.busy) queue(() => read(a, l)); };

  function watch() {
    if (stop) return;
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
      if (stop) return;
      // adb itself stopped: that says nothing about the devices, so nobody is marked as lost and nothing is sent until it is back
      readyAt = Infinity; links.clear();
      once("adb บนคอมนี้ไม่ทำงาน กำลังเปิดใหม่ (ช่วงนี้ไม่ส่งข้อมูล)");
      if (wake) wake();
      setTimeout(watch, 3000);
    });
  }
  // devices that announce themselves, and the addresses reached before (a device back on Wi-Fi does not call by itself)
  let dialing = false;
  async function dial() {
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
    sending = true;
    // a device that was there before adb restarted and did not come back
    for (const [s, d] of devs) if (d.up && !alive(s)) turn(d, false, d.at || Date.now());
    const cut = new Map([...devs].map(([s, d]) => [s, d.tr.length]));
    const lists = [...devs].filter(([, d]) => d.pk && d.pk !== d.pkSent).slice(0, 10).map(([s, d]) => [s, d.pk]);
    const body = { id: mem.id, now: Date.now(), d: [...devs].map(([s, d]) => ({ s, m: d.m, up: d.up ? 1 : 0, b: d.b, c: d.c, h: d.h, f: d.f, u: d.u, a: d.a, aT: d.aT, r: d.r, g: d.g, at: d.at, tr: d.tr })), pk: lists.map(([s, t]) => ({ s, pk: t.split(" ") })) };
    try {
      const r = await fetch(url + "/api/mon/report", { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + token }, body: JSON.stringify(body), signal: AbortSignal.timeout(20000) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "HTTP " + r.status);
      for (const [s, n] of cut) devs.get(s).tr.splice(0, n);
      for (const [s, t] of lists) if ((j.took || []).includes(s)) devs.get(s).pkSent = t;
      if (!readMs && j.read >= 15 && j.read <= 120 && j.read * 1000 !== every) { every = j.read * 1000; clearInterval(tRead); tRead = setInterval(readAll, every); }
      once("📡 ส่งประวัติแล้ว · ต่ออยู่ " + [...devs.values()].filter((d) => d.up).length + " จาก " + devs.size + " เครื่อง");
    } catch (e) { once("ส่งประวัติไม่สำเร็จ: " + e.message + " (จะลองใหม่เอง)"); }
    finally { sending = false; }
  }
  watch();
  let tRead = setInterval(readAll, every);
  const tDial = setInterval(dial, dialMs), tRep = setInterval(report, reportMs);
  return { devs, links, report, stop() { stop = true; clearInterval(tRead); clearInterval(tDial); clearInterval(tRep); if (track) track.destroy(); } };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  // adb is started only when the Wi-Fi page asks for it, so the USB cable keeps working in the other pages
  startBridge({ onNoAdb: startAdb }).then(() => {
    console.log("ตัวกลาง ADB พร้อม · เปิดหน้าเว็บ แล้วกดสวิตช์ 📶 Wi-Fi");
    console.log("ปิดหน้าต่างนี้เมื่อเลิกใช้ · ฟังเฉพาะเครื่องนี้ (127.0.0.1) พอร์ต " + PORT);
    const here = dirname(fileURLToPath(import.meta.url)), tf = [join(here, "adb-bridge.token"), join(here, "adb-bridge.token.txt")].find(existsSync);
    if (tf) {
      const token = readFileSync(tf, "utf8").replace(/^\uFEFF/, "").trim();
      if (token.length < 24) return console.log("ไฟล์ adb-bridge.token ไม่ถูกต้อง (สั้นเกินไป) จึงไม่เก็บประวัติ");
      console.log("📡 โหมดเก็บประวัติเครื่อง: เปิดหน้าต่างนี้ค้างไว้ตลอด · คอมนี้ใช้เว็บโหมดสาย USB / scrcpy ไม่ได้");
      startMonitor({ url: (process.env.MON_URL || "https://idata-tools.flashbplbhub.workers.dev").replace(/\/$/, ""), token, file: join(here, "adb-monitor.json"), startAdb });
    }
  }).catch((e) => { console.log(e.code === "EADDRINUSE" ? "ตัวกลางเปิดอยู่แล้ว (พอร์ต " + PORT + ")" : "เปิดไม่ได้: " + e.message); process.exit(1); });
}
