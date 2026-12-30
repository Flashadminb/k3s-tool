// Find mode with Bluetooth, the computer's side (docs/ideas/find-mode.md): one window per lost device that is still
// connected. It has the device send a signal with a code of its own (src/beacon.js), works out which part of the hub it is
// in, and shows a QR code: a phone that scans it opens the walking screen (worker/find.html) for that device only.
// Several searches run at the same time, each with its own code. For the owner only while it is being tried out.
import qrcode from "qrcode-generator";
import DEX from "./beacon.dex";
import * as plan from "./applan.js";
import { startBeacon, lookBeacon, ringBeacon, stopBeacon, readArea, numOf, btSet } from "./beacon.js";
import { APP, putFinder, openFinder, dropFinder } from "./finder.js";
let X = null; const runs = new Map(), $ = (id) => document.getElementById(id);      // serial -> run
const BEAT = 3000, AREA = 45000, GIVE_UP = 45000;
let shown = "";
const nums = new Map();          // serial -> { bt, at }: whose Bluetooth number the server has
export const mayCall = (serial) => mayFind() && nums.has(serial);
export const mayFind = () => X.auth.me.role === "admin";
export const finding = (serial) => { const r = runs.get(serial); return !!r && !r.over; };

const CSS = `#findCard{position:fixed;inset:0;z-index:70;display:flex;align-items:center;justify-content:center;padding:14px;background:rgba(2,5,14,.82);color:#e8f4ff}#findCard[hidden]{display:none}
.fdw{width:min(900px,100%);max-height:100%;overflow:auto;border:1px solid #22e6ff;border-radius:22px;background:#050c1a;box-shadow:0 20px 70px #000,0 0 40px rgba(34,230,255,.25);padding:18px 22px;display:grid;grid-template-columns:minmax(0,1fr) 300px;gap:14px 26px;font-size:16px;line-height:1.55}
.fdw>h3{grid-column:1/-1;margin:0;font-size:21px;display:flex;align-items:center;gap:10px;flex-wrap:wrap}.fdw h3 em{font-style:normal;font-weight:600;font-size:14px;color:#ffd24a;border:1px solid #ffd24a;border-radius:12px;padding:1px 10px}.fdw h3 button{margin-left:auto}
.fdw button{min-height:46px;border:1px solid rgba(34,230,255,.3);background:rgba(34,230,255,.07);color:#e8f4ff;border-radius:12px;padding:9px 14px;font-weight:600;font-size:16px;cursor:pointer}.fdw button:hover{border-color:#22e6ff}.fdw button:disabled{opacity:.45;cursor:default}
.fdl{display:flex;flex-direction:column;gap:12px;min-width:0}.fdb{border:1px solid rgba(34,230,255,.28);border-radius:14px;padding:11px 14px}.fdb span{display:block;color:#9db4d0;font-size:14px}.fdb b{display:block;font-size:20px;line-height:1.4}.fdb.ok b{color:#b6ff3b}.fdb.wait b,.fdb.at b{color:#ffd24a}.fdb.bad{border-color:#ff7a6b}.fdb.bad b{color:#ff7a6b}
.fdg{display:grid;grid-template-columns:1fr 1fr;gap:10px}.fdg .ring{border-color:#ffd24a;color:#ffd24a;background:#2a1f05}.fdg .done{border:2px solid #b6ff3b;color:#b6ff3b;background:#1c3203}.fdq{text-align:center;display:flex;flex-direction:column;gap:8px;align-items:center}.fdq svg{width:264px;height:264px;background:#fff;border-radius:16px;padding:10px;display:block}.fdq .off{width:264px;height:264px;border:1px dashed #56708f;border-radius:16px;display:grid;place-content:center;color:#9db4d0;padding:20px}.fdq p{margin:0}
.fdu{width:100%;border-top:1px solid rgba(34,230,255,.28);padding-top:12px;margin-top:4px;display:flex;flex-direction:column;gap:8px;text-align:left}.fdu[hidden]{display:none}.fdu select{min-height:46px;width:100%;border:1px solid rgba(34,230,255,.3);background:#071425;color:#e8f4ff;border-radius:12px;padding:8px 10px;font-size:16px}.fdu .go{border:2px solid #22e6ff;background:#0b3a48}.fdu .out{border-color:#ffd24a;color:#ffd24a}.fdu .bad{color:#ff7a6b}
.fdw .mu{color:#9db4d0;font-size:14px;margin:0}.fdc{grid-column:1/-1;display:flex;gap:8px;flex-wrap:wrap}.fdc button[aria-pressed=true]{border-color:#22e6ff;background:rgba(34,230,255,.2)}
body.find-on #dlg,body.find-on #vfy,body.find-on #busy{z-index:80}
@media(max-width:760px){.fdw{grid-template-columns:minmax(0,1fr);padding:16px 14px}}`;

const nameOf = (s) => X.st.nameOf(s) || (runs.get(s) || {}).name || (X.dev(s) && X.dev(s).info.model) || "เครื่อง";
const keep = () => X.st.save("finds", [...runs.values()].filter((r) => !r.over).map(({ serial, name, id, token, uuid, end, st }) => ({ serial, name, id, token, uuid, end, call: st === "call" })));
export const linkOf = (r) => location.origin + "/f/" + r.token;
function qr(text) {
  const c = qrcode(0, "M"); c.addData(text); c.make();
  const n = c.getModuleCount(), s = document.createElementNS("http://www.w3.org/2000/svg", "svg"), p = document.createElementNS("http://www.w3.org/2000/svg", "path"); let d = "";
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (c.isDark(y, x)) d += `M${x + 4} ${y + 4}h1v1h-1z`;
  s.setAttribute("viewBox", `0 0 ${n + 8} ${n + 8}`); s.setAttribute("shape-rendering", "crispEdges"); s.setAttribute("role", "img"); s.setAttribute("aria-label", "QR สำหรับมือถือคนเดินหา"); p.setAttribute("d", d); p.setAttribute("fill", "#000"); s.append(p); return s;
}

function build() {
  if ($("findCard")) return; const el = X.el;
  document.head.append(el("style", { text: CSS }));
  document.body.append(el("div", { id: "findCard", hidden: "", role: "dialog", "aria-label": "ตามหาเครื่องด้วยบลูทูธ" }, el("div", { class: "fdw" },
    el("h3", {}, el("span", { id: "fdName" }), el("em", { text: "ทดลอง" }), el("button", { text: "✕", "aria-label": "ปิดหน้าต่าง (ยังตามหาต่อ)", title: "ปิดหน้าต่าง · ยังตามหาต่อ", onclick: hide })),
    el("div", { class: "fdc", id: "fdOthers" }),
    el("div", { class: "fdl" },
      el("div", { class: "fdb", id: "fdSend", role: "status" }, el("span", { text: "สัญญาณบลูทูธของเครื่อง" }), el("b"), el("span")),
      el("div", { class: "fdb at", id: "fdArea" }, el("span", { text: "เครื่องอยู่บริเวณ" }), el("b"), el("span")),
      el("div", { class: "fdb", id: "fdLook" }, el("span", { text: "มือถือคนเดินหา" }), el("b"), el("span")),
      el("div", { class: "fdg" }, el("button", { class: "ring", id: "fdRing", onclick: ring }), el("button", { class: "done", id: "fdFound", text: "✓ เจอแล้ว", onclick: () => end(runs.get(shown), true) }),
        el("button", { id: "fdAgain", text: "🔄 สั่งส่งใหม่", onclick: () => { const r = runs.get(shown), d = r && X.dev(r.serial); if (d) begin(d, true); } }), el("button", { id: "fdStop", text: "■ เลิกหา", onclick: () => end(runs.get(shown), false) })),
      el("p", { class: "mu", text: "เปิดหน้าเว็บนี้ค้างไว้ระหว่างหา · เครื่องหยุดส่งเองใน 1 ชั่วโมง แล้วปิดบลูทูธคืนถ้าเดิมปิดอยู่" })),
    el("div", { class: "fdq" }, el("div", { id: "fdQr" }), el("p", { id: "fdTell", text: "สแกนด้วยกล้องมือถือ แล้วทำตามหน้าจอ" }), el("p", { class: "mu", text: "QR นี้ใช้หาเครื่องนี้เครื่องเดียว ไม่ต้องใส่รหัสผ่าน" }), el("button", { id: "fdCopy", text: "คัดลอกลิงก์", onclick: async (e) => { const r = runs.get(shown), b = e.currentTarget; if (!r) return; try { await navigator.clipboard.writeText(linkOf(r)); b.textContent = "คัดลอกแล้ว ✓"; } catch (x) { b.textContent = "คัดลอกไม่ได้"; } setTimeout(() => { b.textContent = "คัดลอกลิงก์"; }, 2000); } }), el("div", { class: "fdu", id: "fdUse" })))));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && shown && !["dlg", "vfy"].some((i) => $(i) && !$(i).hidden)) hide(); });
}
function hide() { shown = ""; if ($("findCard")) $("findCard").hidden = true; document.body.classList.remove("find-on"); X.changed(); }
const say = (box, kind, big, small) => { const b = $(box), [, m, s] = b.children; b.className = "fdb " + kind; if (m.textContent !== big) m.textContent = big; if (s.textContent !== small) s.textContent = small; };

function draw() {
  const r = runs.get(shown); if (!r || !$("findCard") || $("findCard").hidden) return;
  const name = nameOf(r.serial), d = X.dev(r.serial), here = !!d && !d.closed, live = !r.over && r.st === "send";
  $("fdName").textContent = "📶 ตามหา " + name;
  $("fdOthers").replaceChildren(...(runs.size > 1 ? [...runs.values()].map((o) => X.el("button", { "aria-pressed": String(o === r), text: (o.over ? "✓ " : "") + nameOf(o.serial), onclick: () => show(o.serial) })) : []));
  if (r.over) say("fdSend", r.over === "found" ? "ok" : "", r.over === "found" ? "✓ เจอแล้ว" : r.over === "time" ? "ครบ 1 ชั่วโมงแล้ว" : "เลิกหาแล้ว", r.left ? "สั่งหยุดไม่ถึงเครื่อง เครื่องจะหยุดส่งเองเมื่อครบเวลา" : "เครื่องหยุดส่งสัญญาณแล้ว");
  else if (r.st === "start") say("fdSend", "wait", here ? "กำลังสั่งเครื่อง ..." : "เครื่องหลุด รอเครื่องกลับมา", "เปิดบลูทูธแล้วเริ่มส่ง ราว 5-10 วินาที");
  else if (live) say("fdSend", here ? "ok" : "wait", here ? "● กำลังส่งอยู่" : "● หลุด Wi-Fi แต่สั่งส่งไว้แล้ว", `ถึง ${new Date(r.end).toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" })} น.`);
  else if (r.st === "call") say("fdSend", "wait", "📞 หาแบบเรียกเบอร์", (nums.get(r.serial) || {}).bt === 0 ? "ตอนอ่านล่าสุดบลูทูธของเครื่องปิดอยู่ อาจไม่ตอบ" : "ใช้มือถือ Android กับแอปรุ่นใหม่ · บอกแค่ว่าอยู่แถวนั้นไหม · ถ้าเครื่องกลับมาต่อ Wi-Fi จะสั่งส่งคลื่นให้เอง");
  else say("fdSend", "bad", "ส่งสัญญาณไม่ได้", r.why || "ไม่รู้สาเหตุ");
  $("fdSend").title = r.raw || "";
  const a = r.area; $("fdArea").firstChild.textContent = a && (!here || Date.now() - a.at > 3 * AREA) ? "เห็นล่าสุดที่" : "เครื่องอยู่บริเวณ";
  say("fdArea", "at", a ? a.t : r.noArea ? "ไม่รู้บริเวณ" : "กำลังวัด ...", a ? a.n : r.noArea ? "ไม่เจอ AP ที่อยู่ในตารางของฮับ" : "");
  const l = r.look; say("fdLook", l && l.lv >= 0 ? "ok" : l ? "wait" : "", !l ? "ยังไม่มีมือถือเปิดอยู่" : l.lv > 0 ? `จับสัญญาณได้ แรง ${l.lv} จาก 10` : l.lv === 0 ? "📞 เครื่องตอบ อยู่แถวมือถือ" : "เปิดแล้ว ยังจับสัญญาณไม่ได้", "");
  $("fdRing").textContent = r.ring ? "⏹ หยุดร้อง" : "🔊 ให้เครื่องร้อง"; $("fdRing").disabled = !!r.over || !here || r.st === "start";
  $("fdFound").disabled = $("fdStop").disabled = !!r.over; $("fdAgain").disabled = !here || (!r.over && r.st === "start");
  const key = r.over ? "" : r.token; if (r.qrFor !== key || !$("fdQr").firstChild || $("fdQr").dataset.k !== key) { r.qrFor = key; $("fdQr").dataset.k = key; $("fdQr").replaceChildren(key ? qr(linkOf(r)) : X.el("div", { class: "off", text: "การค้นหานี้จบแล้ว" })); }
  drawUse(r);
  $("fdCopy").disabled = !!r.over; $("fdTell").hidden = !!r.over;
}
/* ---- an iData device instead of the phone: the app is put on it from here, no QR code ---- */
const use = { on: "", busy: false, msg: "", bad: false };
const has = () => X.st.load("finderOn", {}), setHas = (s, v) => { const h = has(); if (v) h[s] = v; else delete h[s]; X.st.save("finderOn", h); };
function drawUse(r) {
  const el = X.el, box = $("fdUse"), h = has(), l = X.devs().filter((d) => !d.closed && d.serial !== r.serial && !(finding(d.serial))).sort((a, b) => !!h[b.serial] - !!h[a.serial] || (a.via === "wifi") - (b.via === "wifi"));
  if (!l.some((d) => d.serial === use.on)) use.on = l.length ? l[0].serial : "";
  const d = X.dev(use.on), mine = d && h[d.serial], left = l.filter((x) => h[x.serial]);
  box.hidden = !!r.over && !left.length && !use.msg;
  const key = JSON.stringify([l.map((x) => [x.serial, x.via, nameOf(x.serial), h[x.serial]]), use, !!r.over, r.serial]); if (box.dataset.k === key) return; box.dataset.k = key;
  const say = (t, bad) => { use.msg = t; use.bad = !!bad; if (shown) drawUse(runs.get(shown)); };
  const job = (fn) => async () => { if (use.busy) return; if (d.busy) return say("เครื่องนี้กำลังทำงานอื่นอยู่ รอสักครู่", true); use.busy = true; d.busy = "แอปตามหา"; try { await fn(); } catch (e) { say(e.message || String(e), true); } finally { if (d.busy === "แอปตามหา") d.busy = null; use.busy = false; say(use.msg, use.bad); } };
  const open = async () => { if (await openFinder(d, r.token)) say("เปิดหน้าหาบนเครื่องแล้ว กด ▶ เริ่มเดินหา ที่จอ ถอดสายได้เลย"); else { setHas(d.serial); say("ไม่พบแอปในเครื่องแล้ว กดลงแอปใหม่", true); } };
  const put = async () => { const bt = await putFinder(d, say); setHas(d.serial, { bt: bt || !!(mine && mine.bt), v: APP }); X.log(`${nameOf(d.serial)}: ลงแอปตามหาแล้ว`); await open(); };
  const drop = async () => { say("กำลังถอนแอป ..."); await dropFinder(d, mine.bt); setHas(d.serial); X.log(`${nameOf(d.serial)}: ถอนแอปตามหาออกแล้ว`); say("ถอนแอปออกแล้ว"); };
  const b = (text, cls, fn) => el("button", { class: cls, text, onclick: job(fn), ...(use.busy ? { disabled: "" } : {}) });
  box.replaceChildren(el("b", { text: "หรือใช้ไอดาต้าหาแทนมือถือ" }), ...(!l.length ? [el("p", { class: "mu", text: "เสียบสายไอดาต้าอีกเครื่องที่จะใช้เดินหา แล้วปุ่มลงแอปจะขึ้นตรงนี้" })] : [
    el("select", { "aria-label": "ไอดาต้าที่จะใช้เดินหา", onchange: (e) => { use.on = e.target.value; say(""); }, ...(use.busy ? { disabled: "" } : {}) }, ...l.map((x) => el("option", { value: x.serial, text: `${x.via === "wifi" ? "📶" : "🔌"} ${nameOf(x.serial)} · ${x.serial.slice(-5)}${h[x.serial] ? " · มีแอปแล้ว" : ""}`, ...(x.serial === use.on ? { selected: "" } : {}) }))),
    ...(r.over ? [] : [mine && mine.v === APP ? b("▶ เปิดหน้าหาบนเครื่องนี้", "go", open) : mine ? b("⬆ อัปเดตแอป แล้วเปิดให้เลย", "go", put) : b("⬇ ลงแอปใส่เครื่องนี้ แล้วเปิดให้เลย", "go", put)]),
    mine ? b("🗑 ถอนแอปออก", "out", drop) : null].filter(Boolean)),
    ...(use.msg ? [el("p", { class: use.bad ? "bad" : "mu", role: "status", text: use.msg })] : r.over && left.length ? [el("p", { class: "mu", text: "หาเสร็จแล้ว อย่าลืมถอนแอปออกจากเครื่องที่ใช้หา" })] : []));
}
function show(serial) { build(); if (shown !== serial && !use.busy) { use.msg = ""; use.bad = false; } shown = serial; $("findCard").hidden = false; document.body.classList.add("find-on"); draw(); }

/** opens the window; starts a search unless this device already has one */
export async function openFind(d) {
  if (X.auth.me.role === "local") return X.say("ตามหาด้วยบลูทูธใช้ได้เฉพาะเว็บที่ล็อกอิน (มือถือต้องเปิดหน้าจากเซิร์ฟเวอร์)", true);
  if (!mayFind()) return X.say("ตามหาด้วยบลูทูธ เปิดให้เจ้าของลองก่อน", true);
  if (finding(d.serial)) return show(d.serial);
  return begin(d);
}
/** a device that is not connected any more: nothing can be ordered, but a phone can call its Bluetooth number */
export async function openCall(serial, last, name) {
  if (!mayFind()) return;
  if (finding(serial)) return show(serial);
  const old = runs.get(serial); if (old && old.busy) return;
  try {
    const j = await X.auth.apiPost("/api/find/start", { serial, name: X.st.nameOf(serial) || name || nameOf(serial), call: true });
    const r = { serial, name: name || "", id: j.id, token: j.token, uuid: j.uuid, end: j.end, st: "call", why: "", area: last || null, look: null, ring: false, over: "", raw: "", since: Date.now() };
    runs.set(serial, r); keep(); show(serial); X.changed(); X.log(`${nameOf(serial)}: หาแบบเรียกเบอร์บลูทูธ`); beat(r);
  } catch (e) { X.say("เรียกเบอร์ไม่ได้: " + (e.message || e), true); }
}
/** for the device card: is its number kept, so that it can be called when it is lost */
export const btText = (serial) => { const n = nums.get(serial); return n ? "✓ เก็บแล้ว · บลูทูธ" + (n.bt === 1 ? "เปิด" : "ปิดอยู่") : "ยังไม่มี"; };
export const btOn = (serial) => (nums.get(serial) || {}).bt === 1;
/** Bluetooth of a connected device on or off from the web; its number is kept at once, so it can be called later */
export async function btSwitch(d) {
  const on = !btOn(d.serial), w = on ? "เปิด" : "ปิด";
  if (!mayFind()) return;
  if (finding(d.serial)) return X.say("กำลังเดินหาเครื่องนี้อยู่ บลูทูธเปิดอยู่แล้ว กดเลิกหาก่อนค่อยเปลี่ยน", true);
  X.say(`กำลังสั่ง${w}บลูทูธ ...`);
  try {
    const n = await btSet(d, on); let kept = false;
    if (n.addr) try { await X.auth.apiPost("/api/find/num", { serial: d.serial, addr: n.addr, on: n.on }); kept = true; } catch (e) { /* read again by itself later */ }
    if (kept) nums.set(d.serial, { bt: n.on ? 1 : 0, at: Date.now() });
    X.log(`${nameOf(d.serial)}: สั่ง${w}บลูทูธ ${n.on === on ? "สำเร็จ" : "ไม่สำเร็จ"}`);
    if (n.on !== on) X.say(`${w}บลูทูธไม่ได้ เครื่องไม่ยอมเปลี่ยน ลองกดที่เครื่อง ถ้ากดไม่ได้ให้ถาม Flash IT`, true);
    else X.say(!on ? "ปิดบลูทูธแล้ว" : kept ? "เปิดบลูทูธแล้ว · เก็บเบอร์แล้ว เรียกเบอร์ได้" : "เปิดบลูทูธแล้ว · แต่ยังไม่ได้เบอร์ของเครื่อง", on && !kept);
  } catch (e) { X.say(`${w}บลูทูธไม่ได้: ` + (e.message || e), true); }
  X.changed();
}
const DAY = 86400e3;
/** reads the Bluetooth number of the connected devices, one at a time and once a day each; sent only when it is new */
async function learn() {
  for (const d of X.devs()) {
    const told = X.st.load("btNum", {}), o = told[d.serial]; if (d.closed || d.resting || (o && Date.now() - o.at < DAY && nums.has(d.serial) === !!o.k)) continue;
    try {
      const n = await numOf(d), k = n.addr ? n.addr + (n.on ? "+" : "-") : "";
      if (k && (!o || o.k !== k || !nums.has(d.serial))) { await X.auth.apiPost("/api/find/num", { serial: d.serial, addr: n.addr, on: n.on }); nums.set(d.serial, { bt: n.on ? 1 : 0, at: Date.now() }); }
      X.st.save("btNum", { ...X.st.load("btNum", {}), [d.serial]: { k, at: Date.now() } });
    } catch (e) { /* asked again at the next round */ }
    return;
  }
}
async function begin(d, again, quiet) {
  const serial = d.serial, old = runs.get(serial); if (old && old.busy) return;
  // sending again: the phones that are out looking keep their page, so the search and its code stay the same
  const keepIt = again && old && !old.over && old.end - Date.now() > 60000;
  const r = keepIt ? old : { serial, st: "start", why: "", area: null, look: null, ring: false, over: "", raw: "" };
  Object.assign(r, { st: "start", why: "", busy: true, since: Date.now(), ring: false });
  try {
    if (!keepIt) { const j = await X.auth.apiPost("/api/find/start", { serial, name: nameOf(serial) }); Object.assign(r, { id: j.id, token: j.token, uuid: j.uuid, end: j.end }); runs.set(serial, r); keep(); }
    if (!quiet) show(serial);
    await startBeacon(d, DEX, r.uuid, Math.max(60, Math.round((r.end - Date.now()) / 1000)));
    X.log(`${nameOf(serial)}: สั่งให้ส่งสัญญาณบลูทูธแล้ว`);
  } catch (e) {
    if (!r.id) { X.say("เริ่มตามหาไม่ได้: " + (e.message || e), true); return; }
    if (!d.closed) Object.assign(r, { st: "fail", why: e.message || String(e) });
  } finally { r.busy = false; }
  X.changed(); draw(); beat(r);
}
async function area(r) {
  const d = X.dev(r.serial); if (!d || d.closed || r.measuring) return; r.measuring = true; r.areaAt = Date.now();
  try { await X.mapLoad(); const a = await readArea(d, X.wifiAp, X.trkAp, plan); if (a) { r.area = a; r.noArea = false; } else if (!r.area) r.noArea = true; } catch (e) { /* asked again next time */ }
  r.measuring = false; draw();
}
/** one look at the device and one word with the server, again and again until the search is over */
async function beat(r) {
  clearTimeout(r.timer); if (r.over) return;
  if (r.beating) return; r.beating = true;
  const d = X.dev(r.serial), here = !!d && !d.closed;
  if (Date.now() > r.end) { r.beating = false; return finish(r, "time"); }
  // called by its number until now and back on Wi-Fi: it can be told to send again
  if (here && r.st === "call" && !r.busy && r.end - Date.now() > 60000) { r.beating = false; return begin(d, true, true); }
  try {
    if (here && !r.busy) {
      const s = await lookBeacon(d, r.uuid); r.raw = s.raw;
      if (s.st === "start" && Date.now() - r.since > GIVE_UP) Object.assign(s, { st: "fail", why: "เครื่องไม่ตอบว่าเริ่มส่งแล้ว ลองสั่งใหม่" });
      if (s.reboot && !r.busy && !r.over && r.end - Date.now() > 60000) { r.beating = false; X.log(`${nameOf(r.serial)}: เครื่องเปิดใหม่ สั่งส่งสัญญาณให้อีกครั้ง`); return begin(d, true, true); }
      if (s.st === "stop" && r.st !== "fail") Object.assign(s, { st: "fail", why: "ตัวส่งสัญญาณในเครื่องหยุดไป (เครื่องอาจเปิดใหม่) กดสั่งส่งใหม่" });
      if (!r.busy && !r.over && !(s.st === "stop" && r.st === "fail")) { if (s.st !== r.st) X.log(`${nameOf(r.serial)}: ${s.st === "send" ? "ส่งสัญญาณบลูทูธอยู่" : s.st === "fail" ? "ส่งสัญญาณไม่ได้: " + s.why : "กำลังเริ่มส่งสัญญาณ"} (${s.raw})`); r.st = s.st; r.why = s.why; r.rang = s.ring; }
      if (!r.areaAt || Date.now() - r.areaAt > AREA) area(r);
    }
  } catch (e) { /* the link broke: the device goes on by itself */ }
  try {
    const j = await X.auth.apiPost("/api/find/beat", { id: r.id, st: r.st, why: r.why, link: here, area: r.area }); r.miss = 0;
    if (!r.over) {
      if (j.found) { r.beating = false; X.log(`${nameOf(r.serial)}: คนเดินหากด "เจอแล้ว"`); return finish(r, "found"); }
      if (!j.open) { r.beating = false; return finish(r, "stop"); }
      r.look = j.look; r.ring = j.ring; await ringNow(r, d, here);
    }
  } catch (e) { r.miss = (r.miss || 0) + 1; }
  r.beating = false; draw(); if (!r.over) r.timer = setTimeout(() => beat(r), r.miss > 3 ? BEAT * 4 : BEAT);
}
async function ringNow(r, d, here) {
  if (!here || r.busy || r.ring === !!r.told) return;
  const want = r.ring; try { if (await ringBeacon(d, r.uuid, want)) r.told = want; } catch (e) { /* tried again at the next look */ }
}
async function ring() {
  const r = runs.get(shown); if (!r || r.over) return; const on = !r.ring; $("fdRing").disabled = true;
  try {
    await X.auth.apiPost("/api/find/ring", { id: r.id, on }); if (on) for (const o of runs.values()) if (o !== r) o.ring = false;
    r.ring = on; const d = X.dev(r.serial); await ringNow(r, d, !!d && !d.closed);
  } catch (e) { X.say("สั่งร้องไม่ได้: " + (e.message || e), true); }
  draw();
}
async function end(r, found) {
  if (!r || r.over) return;
  if (found && !(await X.confirmBox(`เจอ ${nameOf(r.serial)} แล้วใช่ไหม? จะปิดการค้นหาให้ทุกจอ และสั่งเครื่องหยุดส่งสัญญาณ`))) return;
  if (r.over) return;
  X.auth.apiPost("/api/find/stop", { id: r.id, found }).catch(() => {});
  return finish(r, found ? "found" : "stop");
}
/** the search is over: the device stops now, or by itself later if it cannot be reached */
async function finish(r, why) {
  if (r.over) return; r.over = why; r.ring = false; clearTimeout(r.timer); keep(); draw(); X.changed();
  const d = X.dev(r.serial); r.left = true;
  if (d && !d.closed) try { await stopBeacon(d, r.uuid); r.left = false; } catch (e) { /* said in the window */ }
  X.log(`${nameOf(r.serial)}: จบการตามหา${why === "found" ? " เจอแล้ว" : ""}${r.left ? " (สั่งหยุดไม่ถึงเครื่อง จะหยุดเองเมื่อครบเวลา)" : ""}`); draw();
}
/** deps from app.js. Searches that were running when the page was closed go on */
export function initFind(deps) { X = deps; }
export async function resumeFinds() {
  if (!mayFind()) return;
  X.auth.apiGet("/api/find/num").then((j) => { for (const n of j.list || []) nums.set(n.serial, n); }).catch(() => {}).finally(() => { setInterval(learn, 8000); });
  for (const s of X.st.load("finds", [])) if (s && s.end > Date.now() && !runs.has(s.serial)) { const r = { ...s, st: s.call ? "call" : "start", why: "", area: null, look: null, ring: false, over: "", raw: "", since: Date.now() }; runs.set(s.serial, r); beat(r); }
}
