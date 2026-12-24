// Live screen (docs/ideas/live-screen): one window for the cable and the wireless page. A screenshot loop; click = tap,
// drag = swipe, but only after "take control": it opens for looking only (owner, 2026-12-25). The pictures go from the device to this computer only. With the login server, the owner says who may open
// it and sees who opened which device and for how long (never a picture).
import { CAM_MS, SIDE, openCam, closeCam, keepCam, lookCams, hasCam } from "./cam.js";
let X = null;            // helpers handed over by app.js
const live = { dev: null, on: false, url: null, down: null, used: 0, log: "", bytes: null, starting: false, ctl: "" };      // ctl: "" = only looking, "wait", "on" = clicks reach the device
const cam = { c: null, side: "", until: 0, busy: "", say: "", bad: false, has: null };      // the device's camera (cam.js)
export const IDLE_MS = 3 * 60000;
const TMP = "/data/local/tmp/k3s-shot.png", $ = (id) => document.getElementById(id);
export const initLive = (deps) => { X = deps; };
export const liveOn = () => live.on;
export const mayLive = () => X.auth.me.role === "local" || !!X.auth.me.live;
const mayCam = () => X.auth.me.role === "admin";      // the owner only, and only where it is written down

export async function capture(d) {
  const r = await d.sh(`screencap -p ${TMP}`);
  if (r.code) throw new Error("SCREEN");
  const bytes = await d.pull(TMP);
  if (!bytes.length) throw new Error("SCREEN");
  return bytes;
}

const CSS = `#liveCard{position:fixed;inset:0;z-index:70;display:flex;align-items:center;justify-content:center;padding:14px;background:rgba(2,5,14,.82);color:#e8f4ff}#liveCard[hidden]{display:none}
body.live-on #dlg,body.live-on #vfy,body.live-on #busy{z-index:80}
.lvw{width:min(980px,100%);max-height:100%;overflow:auto;border:1px solid #22e6ff;border-radius:22px;background:#050c1a;box-shadow:0 20px 70px #000,0 0 40px rgba(34,230,255,.25);padding:16px 20px;display:grid;grid-template-columns:minmax(0,430px) minmax(0,1fr);gap:14px 26px}
.lvw>h3{grid-column:1/-1;margin:0;font-size:20px;display:flex;align-items:center;gap:10px;flex-wrap:wrap}.lvw h3 small{color:#8aa3c2;font-size:14px;font-weight:500}.lvw h3 em{font-style:normal;font-weight:600;font-size:13px;color:#ff8d8d;border:1px solid #ff5a5a;border-radius:12px;padding:1px 10px}.lvw h3 button{margin-left:auto}
.lvw button{min-height:0;border:1px solid rgba(34,230,255,.3);background:rgba(34,230,255,.07);color:#e8f4ff;border-radius:12px;padding:9px 12px;font-weight:600;font-size:14px;cursor:pointer}.lvw button:hover{border-color:#22e6ff}
.lvp{position:relative;justify-self:center;align-self:start;border:2px solid #34435c;border-radius:26px;background:#10151f;padding:14px 10px;min-width:200px;min-height:300px;overflow:hidden}
#liveCard #screenImg{display:block;margin:0;border:0;border-radius:8px;max-width:100%;max-height:calc(100vh - 170px);cursor:default;user-select:none;-webkit-user-drag:none}#screenImg:not([src]){visibility:hidden}
.lvt{position:fixed;width:44px;height:44px;margin:-22px 0 0 -22px;border-radius:50%;border:3px solid #0aa7c4;background:rgba(34,230,255,.3);pointer-events:none;z-index:71;animation:lvt .6s forwards}@keyframes lvt{to{opacity:0;transform:scale(1.7)}}
.lvs{display:flex;flex-direction:column;gap:12px;font-size:15px}.lvs .mu{color:#8aa3c2}.lvb{border:1px solid rgba(34,230,255,.28);border-radius:14px;padding:11px 13px}.lvb>b{display:block;margin-bottom:8px}.lvg{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}.lvr{display:flex;gap:8px;flex-wrap:wrap}
.lvr input{flex:1;min-width:120px;background:#08142a;border:1px solid rgba(34,230,255,.3);border-radius:10px;color:#e8f4ff;padding:9px 12px;font-size:15px}.lvn{border-color:#ffcf5a;color:#ffe3a0}.lvw button.end{margin-top:auto;border-color:#ff2bd6;color:#ff7be4;padding:12px;font-size:16px}
.lvc[hidden],.lvc button[hidden]{display:none}.lvc .mu{margin-top:8px;font-size:14px}.lvc .bad{color:#ffcf5a}.lvc.on{border-color:#ff5a5a}.lvc.on .mu{color:#ffb3b3}.lvw button:disabled{opacity:.45;cursor:default}
#liveCard.ctl #screenImg{cursor:crosshair}.lvw h3 em.see{color:#9fe8f5;border-color:#22e6ff}.lvk{border-color:#22e6ff}.lvk{display:flex;align-items:center;gap:8px 14px;flex-wrap:wrap}.lvk .mu{flex:1;min-width:170px;font-size:14px}.lvk button{font-size:16px;padding:11px 18px}.lvw input:disabled{opacity:.45}.lvk .go{background:#0b5f70;border-color:#22e6ff}.lvk.on{border-color:#4fe08a}.lvk.on .mu{color:#8df0b4}
.lvd{position:absolute;inset:auto 24px 50%;transform:translateY(50%);text-align:center;color:#c9d8ea;font-size:16px;white-space:pre-line;pointer-events:none}.lvd[hidden]{display:none}
@media(max-width:760px){.lvw{grid-template-columns:1fr}#liveCard #screenImg{max-height:60vh}}`;

function build() {
  if ($("liveCard")) return;
  const el = X.el, key = (t, k) => el("button", { "data-key": String(k), text: t, onclick: () => send("input keyevent " + k, k === 224) });
  document.head.append(el("style", { text: CSS }));
  const img = el("img", { id: "screenImg", alt: "หน้าจอเครื่อง", draggable: "false" });
  const point = (e) => { const r = img.getBoundingClientRect(), f = (v, a, size, n) => Math.min(n - 1, Math.max(0, Math.round(((v - a) / size) * n))); return [f(e.clientX, r.left, r.width, live.w), f(e.clientY, r.top, r.height, live.h)]; };
  img.addEventListener("mousedown", (e) => { e.preventDefault(); if (live.ctl !== "on") return onlyLooking(); if (live.w) live.down = { p: point(e), t: Date.now() }; });
  // released anywhere: a swipe that ends outside the picture still counts, up to its edge
  window.addEventListener("mouseup", (e) => {
    if (!live.down || !live.on || live.ctl !== "on") { live.down = null; return; }
    const [x1, y1] = live.down.p, [x2, y2] = point(e), ms = Math.max(100, Date.now() - live.down.t); live.down = null;
    if (Math.hypot(x2 - x1, y2 - y1) < 15) {
      const t = el("i", { class: "lvt", style: `left:${e.clientX}px;top:${e.clientY}px` }); $("liveCard").append(t); setTimeout(() => t.remove(), 700);
      send(`input tap ${x1} ${y1}`);
    } else send(`input swipe ${x1} ${y1} ${x2} ${y2} ${Math.min(ms, 1500)}`);
  });
  const txt = el("input", { type: "text", id: "liveText", autocomplete: "off", placeholder: "อังกฤษ / ตัวเลข" });
  const type = () => {
    const t = txt.value; if (!t) return;
    if (/[^\x20-\x7e]/.test(t)) return say("พิมพ์ไทยเข้าเครื่องไม่ได้ ใช้ได้เฉพาะอังกฤษ ตัวเลข และสัญลักษณ์");
    txt.value = ""; send(`input text ${X.q(t.replace(/ /g, "%s"))}`);
  };
  txt.addEventListener("keydown", (e) => { if (e.key === "Enter") type(); });
  document.body.append(el("div", { id: "liveCard", hidden: "", role: "dialog", "aria-label": "หน้าจอสด" }, el("div", { class: "lvw" },
    el("h3", {}, el("span", { id: "liveName" }), el("small", { id: "liveInfo" }), el("em", { id: "liveMode" }), el("button", { text: "✕", "aria-label": "ปิดจอสด", onclick: () => stopLive() })),
    el("div", { class: "lvp" }, img, el("div", { class: "lvd", id: "liveDark", hidden: "", text: "ภาพดำ จอเครื่องน่าจะดับอยู่\nกด 💡 ปลุกจอ เพื่อดู" })),
    el("div", { class: "lvs" }, el("div", { class: "lvb lvk", id: "liveCtl" }, el("button", { id: "liveTake", onclick: () => (live.ctl === "on" ? letGo() : takeOver()) }), el("div", { class: "mu", id: "liveCtlNote", role: "status" })),
      el("div", { class: "lvb" }, el("b", { text: "ปุ่มของเครื่อง" }), el("div", { class: "lvg" }, key("◀ ย้อนกลับ", 4), key("● หน้าหลัก", 3), key("■ แอปล่าสุด", 187), key("💡 ปลุกจอ", 224), key("🔉 เบาลง", 25), key("🔊 ดังขึ้น", 24))),
      el("div", { class: "lvb lvc", id: "liveCam" }, el("b", { text: "📷 กล้อง · ใช้หาเครื่อง" }), el("div", { class: "lvr" }, ...["back", "front"].map((k) => el("button", { "data-cam": k, onclick: () => camGo(k) })),
        el("button", { id: "liveCamKeep", text: "▶ ใช้ต่ออีก 1 นาที", onclick: camKeep }), el("button", { id: "liveCamOff", text: "■ ปิดกล้อง", onclick: () => { used(); camOff("ปิดกล้องแล้ว"); } })), el("div", { class: "mu", id: "liveCamNote", role: "status" })),
      el("div", { class: "lvb" }, el("b", { text: "พิมพ์เข้าเครื่อง" }), el("div", { class: "lvr" }, txt, el("button", { id: "liveSend", text: "ส่ง", onclick: type }), key("⏎ Enter", 66))),
      el("div", { class: "lvb" }, el("b", { text: "เครื่องมือ" }), el("div", { class: "lvr" }, el("button", { id: "liveSave", text: "📷 เก็บภาพนี้", onclick: () => { used(); if (live.bytes && !cam.c && !cam.busy) X.download(new Blob([live.bytes], { type: "image/png" }), `screen-${live.dev.serial.slice(-6)}-${Date.now()}.png`); } }),
        el("button", { id: "liveFlash", text: "🔄 รีสตาร์ตแอป Flash", onclick: () => { if (live.ctl !== "on") return onlyLooking(); used(); X.restartFlash(live.dev); } }))),
      el("div", { class: "lvb lvn", id: "liveNote", role: "status" }), el("button", { class: "end", id: "liveEnd", text: "ปิดจอสด", onclick: () => stopLive() })))));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && live.on && !["dlg", "vfy"].some((i) => $(i) && !$(i).hidden)) stopLive(); });
  setInterval(tick, 1000);
  // the page is closed with the window open: the end is still written down
  window.addEventListener("pagehide", () => { if (live.log) endLog(true); });
}
const used = () => { live.used = Date.now(); };
const say = (t) => { live.msg = t; live.msgAt = Date.now(); tick(); };
const onlyLooking = () => { used(); say("ตอนนี้ดูอย่างเดียว กด 🖐 เริ่มคุม ก่อน"); };
/* ---------- only looking first; taps, keys, typing and the camera work after "take control" ---------- */
function ctlDraw() {
  const on = live.ctl === "on", busy = live.ctl === "wait", put = (id, t) => { if ($(id).textContent !== t) $(id).textContent = t; };
  $("liveCard").classList.toggle("ctl", on); $("liveCtl").classList.toggle("on", on); $("liveMode").classList.toggle("see", !on);
  put("liveMode", on ? "● กำลังคุมเครื่อง" : "👁 ดูอย่างเดียว");
  put("liveTake", on ? "👁 หยุดคุม" : busy ? "กำลังเริ่มคุม ..." : "🖐 เริ่มคุม"); $("liveTake").disabled = busy; $("liveTake").classList.toggle("go", !on);
  $("liveCtlNote").style.whiteSpace = "pre-line";
  put("liveCtlNote", on ? "✓ คุมสำเร็จ\nคลิกที่ภาพ = แตะ · ลากเมาส์ = ปัด" : (live.ctlSay ? "⚠️ " + live.ctlSay + "\n" : "") + "คลิกโดนภาพก็ไม่ไปถึงเครื่อง\nภาพเปลี่ยนเป็นช่วงๆ ไม่ลื่นเหมือนวิดีโอ");
  for (const b of $("liveCard").querySelectorAll("[data-key], #liveText, #liveSend, #liveFlash")) b.disabled = !on && b.dataset.key !== "224";
}
async function takeOver() {
  const d = live.dev, run = live.run; if (!d || live.ctl) return; used(); live.ctl = "wait"; live.ctlSay = ""; ctlDraw();
  // waking the screen is also the test: only a device that takes it is under control
  let why = ""; try { const r = await d.sh("input keyevent 224"); if (r.code || /exception|error|not found/i.test(r.out + r.err)) why = "เครื่องไม่ยอมให้คุม ดูได้อย่างเดียว"; } catch (e) { why = "เริ่มคุมไม่ได้: " + (e.message || e); }
  if (!live.on || live.dev !== d || live.run !== run) return;
  live.ctl = why ? "" : "on"; live.ctlSay = why; used(); ctlDraw(); camDraw();
}
function letGo() { live.ctl = ""; live.ctlSay = ""; live.down = null; used(); if (cam.c) camOff("ปิดกล้องแล้ว เพราะหยุดคุม"); ctlDraw(); camDraw(); }
/** is the picture all black? (the device's screen is off, a picture of it is still sent) */
const eye = document.createElement("canvas"); eye.width = eye.height = 24;
function dark(im) { const c = eye.getContext("2d", { willReadFrequently: true }); c.drawImage(im, 0, 0, 24, 24); const p = c.getImageData(0, 0, 24, 24).data; for (let i = 0; i < p.length; i += 4) if (p[i] + p[i + 1] + p[i + 2] > 24) return false; return true; }
async function send(cmd, look) {
  const d = live.dev; if (!d) return;
  if (!look && live.ctl !== "on") return onlyLooking();
  used();
  try { const r = await d.sh(cmd); if (r.code) say("เครื่องไม่รับคำสั่งนี้"); } catch (e) { if (live.dev === d) say("ส่งคำสั่งไม่สำเร็จ: " + e.message); }
}
function tick() {
  if (!live.on) return;
  const left = IDLE_MS - (Date.now() - live.used);
  if (left <= 0) return stopLive("ปิดจอสดให้เอง: ไม่มีใครกดอะไร 3 นาที");
  if (cam.c && Date.now() >= cam.until) camOff("ปิดกล้องให้แล้ว: ครบ 1 นาที"); else camDraw();
  const n = $("liveNote"), base = left < 31000 ? `⏱ จะปิดเองใน ${Math.ceil(left / 1000)} วินาที · กดอะไรก็ได้เพื่อใช้ต่อ` : "⏱ ไม่มีใครกดอะไร 3 นาที จะปิดเอง";
  const t = (live.msg && Date.now() - live.msgAt < 6000 ? "⚠️ " + live.msg + "\n" : "") + base + (/95W/i.test(live.dev.info.model || "") && live.dev.via === "wifi" ? "\n95W: ระหว่างนี้คอมอื่นใช้เครื่องนี้ไม่ได้" : "");
  if (n.textContent !== t) { n.style.whiteSpace = "pre-line"; n.textContent = t; }
}
/* ---------- the device's camera ---------- */
function camDraw() {
  const box = $("liveCam"); box.hidden = !mayCam(); if (box.hidden) return;
  const left = Math.max(0, Math.ceil((cam.until - Date.now()) / 1000)), none = (k) => !!cam.has && hasCam(cam.has, k) === false;
  box.classList.toggle("on", !!cam.c);
  for (const b of box.querySelectorAll("[data-cam]")) {
    const k = b.dataset.cam, t = none(k) ? "ไม่มี" + SIDE[k] : (cam.busy === k ? "กำลังเปิด ..." : (k === "back" ? "📷 " : "🤳 ") + SIDE[k]); if (b.textContent !== t) b.textContent = t;
    b.disabled = none(k) || live.ctl !== "on" || !!cam.busy || (!!cam.c && cam.side === k);
  }
  $("liveCamKeep").hidden = $("liveCamOff").hidden = !cam.c || !!cam.busy; $("liveSave").disabled = !!cam.c || !!cam.busy; $("liveSave").title = $("liveSave").disabled ? "ระหว่างเปิดกล้อง เก็บภาพไม่ได้" : "";
  const n = $("liveCamNote"), rule = "เครื่องจะสั่นและขึ้นข้อความทุกครั้ง · จดว่าใครเปิด\nไม่เก็บภาพ · ปิดเองใน 1 นาที";
  const t = cam.busy ? "กำลังบอกคนที่เครื่อง แล้วเปิด" + SIDE[cam.busy] : cam.c ? `● ${cam.side ? SIDE[cam.side] : "กล้อง"}เปิดอยู่ · ปิดเองใน ${left} วินาที${cam.say ? "\n" + cam.say : ""}` : (cam.say ? cam.say + "\n" : "") + (live.ctl === "on" ? rule : "กด 🖐 เริ่มคุม ก่อน ถึงเปิดกล้องได้");
  n.classList.toggle("bad", cam.bad && !cam.c); if (n.textContent !== t) { n.style.whiteSpace = "pre-line"; n.textContent = t; }
}
async function camGo(side) {
  const d = live.dev, run = live.run; if (!d || cam.busy || !mayCam() || live.ctl !== "on") return;
  const alive = () => live.on && live.dev === d && live.run === run && !d.closed, old = cam.c;
  used(); Object.assign(cam, { busy: side, say: "", bad: false, until: Infinity }); camDraw();
  try {
    await X.auth.apiPost("/api/live/cam", { id: live.log, cam: side });      // written down first: no record, no camera
    if (!alive()) return;
    const r = await openCam(d, side, { alive, signal: X.signal, screen: X.screen });
    if (r && alive()) Object.assign(cam, { c: r.c, side: r.side, say: r.say, until: Date.now() + CAM_MS });
  } catch (e) { if (alive()) { if (old) closeCam(d, old).catch(() => {}); Object.assign(cam, { c: null, side: "", say: "เปิดกล้องไม่ได้: " + (e.message || e), bad: true }); } }
  if (alive()) { cam.busy = ""; used(); live.bytes = null; camDraw(); }
}
async function camKeep() {
  const d = live.dev, c = cam.c; if (!d || !c) return; used();
  const ok = await keepCam(d, c).catch(() => false); if (cam.c !== c) return;
  if (ok) cam.until = Date.now() + CAM_MS; else Object.assign(cam, { c: null, side: "", say: "กล้องปิดไปแล้ว กดเปิดใหม่ได้", bad: true });
  camDraw();
}
function camOff(why) {
  const d = live.dev, c = cam.c; if (!d || !c) return;
  Object.assign(cam, { c: null, side: "", say: why, bad: false }); live.bytes = null; camDraw();
  closeCam(d, c).catch(() => { if (live.dev === d) { cam.say = "สั่งปิดกล้องไม่ถึงเครื่อง เครื่องจะปิดเองใน 1 นาที"; cam.bad = true; camDraw(); } });
}
function endLog(leaving) {
  const id = live.log; live.log = "";
  if (!id) return;
  if (leaving) fetch("/api/live/end", { method: "POST", keepalive: true, credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ id }) }).catch(() => {});
  else X.auth.apiPost("/api/live/end", { id }).catch(() => {});
}
/** opens the window; false = not allowed or not possible (the reason is in the log line) */
export async function startLive(d) {
  if (live.on || live.starting) return live.dev === d;
  live.starting = true;
  let id = "";
  try {
    if (!mayLive()) throw new Error("เจ้าของยังไม่เปิดให้บัญชีนี้ใช้จอสด");
    if (X.auth.me.role !== "local") id = (await X.auth.apiPost("/api/live/start", { serial: d.serial, name: X.st.nameOf(d.serial) || d.info.model || "" })).id;
  } catch (e) { X.say("เปิดจอสดไม่ได้: " + e.message, true); return false; } finally { live.starting = false; }
  build();
  Object.assign(live, { dev: d, on: true, log: id, bytes: null, down: null, msg: "", w: 0, h: 0, ctl: "", ctlSay: "" }); Object.assign(cam, { c: null, side: "", until: 0, busy: "", say: "", bad: false, has: null }); used();
  if (d.closed) { stopLive("เครื่องหลุดไปแล้ว เปิดจอสดไม่ได้"); return false; }
  $("liveName").textContent = X.st.nameOf(d.serial) || d.info.model || "เครื่อง";
  $("liveInfo").textContent = [d.info.model, d.serial.slice(-6), d.info.battery && d.info.battery.level !== "" ? "🔋" + d.info.battery.level + "%" : "", d.via === "wifi" ? "ไร้สาย" : "เสียบสาย"].filter(Boolean).join(" · ");
  $("screenImg").removeAttribute("src"); $("liveDark").hidden = true; ctlDraw(); $("liveCard").hidden = false; document.body.classList.add("live-on"); tick();
  loop(d);
  if (mayCam()) { const run = live.run; lookCams(d, true).then((r) => { if (live.on && live.run === run) { cam.has = r; camDraw(); } }).catch(() => {}); }
  return true;
}
async function loop(d) {
  const run = live.run = {};
  const mine = () => live.on && live.run === run && !d.closed;
  for (let miss = 0; mine();) {
    try {
      const bytes = await capture(d); if (!mine()) break;
      miss = 0; live.bytes = bytes;
      const url = URL.createObjectURL(new Blob([bytes], { type: "image/png" }));
      // read completely first: an <img> has no size for a moment while its picture changes, and a tap then would land elsewhere
      const next = new Image(); next.src = url; await next.decode();
      if (!mine()) { URL.revokeObjectURL(url); break; }
      live.w = next.naturalWidth; live.h = next.naturalHeight; $("screenImg").src = url; $("liveDark").hidden = !!cam.c || !dark(next);
      if (live.url) URL.revokeObjectURL(live.url);
      live.url = url;
    } catch (e) { if (mine() && ++miss >= 3) { stopLive("จอสดหยุด: อ่านภาพจากเครื่องไม่ได้"); break; } }
    await new Promise((r) => setTimeout(r, 300));
  }
  if (live.run === run && live.on) stopLive("จอสดหยุด: เครื่องหลุด");
  if (!d.closed && !(live.on && live.dev === d)) d.sh(`rm -f ${TMP}`).catch(() => {});      // no picture of the screen stays on the device
}
export function stopLive(why) {
  if (!live.on) return;
  const d = live.dev, c = cam.c;
  if (c) { cam.c = null; if (!d.closed) closeCam(d, c).catch(() => {}); else if (why) why += " · กล้องจะปิดเองใน 1 นาที"; }
  live.on = false; live.dev = null; live.bytes = null; live.down = null;
  $("liveCard").hidden = true; $("screenImg").removeAttribute("src"); $("liveText").value = ""; document.body.classList.remove("live-on");
  if (live.url) { URL.revokeObjectURL(live.url); live.url = null; }
  endLog(false);
  if (why) X.say(why, true);
}
export const liveDev = () => live.dev;

/* ---------- owner's settings: who may use it, who opened what ---------- */
export async function drawLiveSet() {
  const box = $("liveSet"); if (!box || X.auth.me.role !== "admin") return;
  const el = X.el, p2 = (n) => String(n).padStart(2, "0"), when = (t) => { const d = new Date(t); return `${d.getDate()}/${d.getMonth() + 1} ${p2(d.getHours())}:${p2(d.getMinutes())}`; };
  const lasted = (r) => (r.end_at ? (r.end_at - r.at < 60000 ? "ไม่ถึง 1 นาที" : Math.round((r.end_at - r.at) / 60000) + " นาที") : Date.now() - r.at < 10 * 60000 ? "น่าจะเปิดอยู่" : "ไม่รู้เวลาปิด");
  let j; try { j = await X.auth.apiGet("/api/live"); } catch (e) { box.replaceChildren(el("h3", { text: "🖥 จอสด" }), el("div", { class: "tnote", text: "โหลดไม่ได้: " + e.message })); return; }
  box.replaceChildren(el("h3", { text: "🖥 ใครใช้จอสดได้" }), el("div", { class: "tnote", text: "เจ้าของใช้ได้เสมอ · คนที่ไม่ได้ติ๊กจะไม่เห็นปุ่มจอสด" }),
    ...(j.users.length ? j.users.map((u) => el("label", { class: "lvm" }, el("input", { type: "checkbox", "data-live": u.id, ...(u.live ? { checked: "" } : {}), onchange: async (e) => {
      const on = e.target.checked; e.target.disabled = true;
      try { await X.auth.apiPost("/api/live/allow", { id: u.id, on }); X.log(`${on ? "เปิด" : "ปิด"}จอสดให้ ${u.name} แล้ว${on ? " · ให้รีเฟรชเว็บ 1 ครั้ง ปุ่มถึงจะขึ้น" : ""}`); } catch (x) { e.target.checked = !on; X.log("บันทึกไม่ได้: " + x.message); }
      e.target.disabled = false;
    } }), el("span", { text: u.name }))) : [el("div", { class: "tnote", text: "ยังไม่มีสมาชิกคนอื่น" })]),
    el("h3", { style: "margin-top:18px", text: "🕒 ใครเปิดดูเครื่องไหน" }), el("div", { class: "tnote", text: "เก็บ 30 วัน · ไม่เก็บภาพหน้าจอ · 📷 = เปิดกล้องของเครื่อง (เจ้าของเท่านั้น)" }),
    el("div", { id: "liveLog", style: "max-height:300px;overflow:auto" }, ...(j.log.length ? j.log.map((r) => el("div", { class: "lvm" }, el("span", { text: `${r.who} → ${r.name || "เครื่อง"} · ${r.serial.slice(-6)}${r.cam ? " · 📷 " + r.cam.split(",").map((k) => SIDE[k] || k).join(" + ") : ""}` }), el("small", { style: "margin-left:auto", text: when(r.at) + " · " + lasted(r) }))) : [el("div", { class: "tnote", text: "ยังไม่มีใครเปิด" })])));
}
