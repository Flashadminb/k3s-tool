// IDATA TOOLS · ADB bridge: lets the web page talk to the computer's own adb server (Wi-Fi "Wireless debugging").
// Zero dependencies, Node 18+. Listens on 127.0.0.1 only and accepts WebSocket upgrades only from the allowed sites.
// Every WebSocket = one TCP socket to the adb server (127.0.0.1:5037); bytes are piped both ways. Nothing is stored.
import http from "node:http";
import net from "node:net";
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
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

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  // adb is started only when the Wi-Fi page asks for it, so the USB cable keeps working in the other pages
  startBridge({ onNoAdb: startAdb }).then(() => {
    console.log("ตัวกลาง ADB พร้อม · เปิดหน้าเว็บ แล้วกดสวิตช์ 📶 Wi-Fi");
    console.log("ปิดหน้าต่างนี้เมื่อเลิกใช้ · ฟังเฉพาะเครื่องนี้ (127.0.0.1) พอร์ต " + PORT);
  }).catch((e) => { console.log(e.code === "EADDRINUSE" ? "ตัวกลางเปิดอยู่แล้ว (พอร์ต " + PORT + ")" : "เปิดไม่ได้: " + e.message); process.exit(1); });
}
