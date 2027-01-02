// What the page does with the list of long presses on the power button that a device keeps (src/pwralarm.js), while it is connected:
//   the card on the wireless page blinks red, with "stop" and "softer" while it sounds, then "seen"
//   every press goes to the device history (POST /api/mon/pwr), also those from before the connection, e.g. just before it was switched off
// One open "tail" per device where the alarm is on: the device speaks when something happens, it is never asked again and again.
import { icon, note as cardNote } from "./wfcards.js";
import { followCmd, readState, readLine, hush, soften, when } from "./pwralarm.js";
const PRESS_MS = 3 * 60000, SHOW_MS = 5 * 60000, LOUD_MS = 30000, AGAIN = 30000;
let X = null; const runs = new Map(), alerts = new Map(), last = new Map();      // serial -> { d, h, on } · { at, on, off } · { at, how }
/** the last press, also after "seen": { at, how: "" | "user" | "re" (chosen in the menu) } or null. So a drop right after it is told from a broken link */
export const pressOf = (serial) => { const p = last.get(serial); return p && Date.now() - p.at < PRESS_MS ? p : null; };
/** o: el, st, name(serial), dev(serial), say(text, bad), post(serial, presses, offs) -> promise, draw(), pressed(serial): it may go off now */
export function init(o) {
  X = o;
  setInterval(() => { for (const [s, r] of runs) { const d = X.dev(s); if (d !== r.d || !d || d.closed) { drop(s); if (d && !d.closed) follow(d); } else if (r.on && !r.h && !d.resting) follow(d); } }, AGAIN);
}
const drop = (s) => { const r = runs.get(s); runs.delete(s); if (r && r.h) r.h.stop(); };

/** the server keeps every press once, whoever sends it; what this computer has sent already is not sent again */
async function keep(serial, times, offs = []) {
  const sent = X.st.load("pwrSent", {})[serial] || 0, l = [...new Set(times)].filter((t) => t > sent).slice(-60), o = offs.filter((x) => x[0] > sent).slice(-60);
  if (!l.length && !o.length) return 0;
  try { if (!(await X.post(serial, l, o))) return 0; X.st.save("pwrSent", { ...X.st.load("pwrSent", {}), [serial]: Math.max(...l, ...o.map((x) => x[0])) }); } catch (e) { return 0; }      // next time
  return l.length;
}
/** called when a device is connected, and again after the alarm was switched on or off */
export async function follow(d) {
  drop(d.serial);
  const r = { d, h: null, on: false }, old = [], offs = [], had = new Set(); let live = false;
  runs.set(d.serial, r);
  try {
    r.h = await d.listen(followCmd(), (l) => {
      if (runs.get(d.serial) !== r) return;
      const s = !live && readState(l); if (s) { r.on = s.k === "on"; return; }
      if (l.trim() === "LIVE") { live = true; keep(d.serial, old, offs).then((n) => { if (n) X.say(`🚨 ${X.name(d.serial)}: มีคนกดปุ่มพาวเวอร์ค้างก่อนหน้านี้ ${n} ครั้ง ล่าสุด ${when(Math.max(...old))} · จดลงประวัติเครื่องแล้ว`, true); }); return; }
      const e = readLine(l); if (!e || had.has(l)) return;      // the last lines come twice
      had.add(l);
      if (!live) { if (e.on) old.push(e.at); else if (e.off) offs.push([e.at, e.off]); return; }
      if (e.off) { going(d.serial, e.off); keep(d.serial, [], [[e.at, e.off]]); return; }
      if (e.on) { ring(d.serial); keep(d.serial, [e.at]); } else quiet(d.serial);
    }, () => { if (runs.get(d.serial) === r) r.h = null; });
    if (runs.get(d.serial) !== r) r.h.stop();      // replaced while it was being opened
  } catch (e) { r.h = null; }
}
function ring(serial) {
  const a = { at: Date.now(), on: true }; alerts.set(serial, a); last.set(serial, { at: a.at, how: "" });
  X.say(`🚨 ${X.name(serial)}: มีคนกดปุ่มพาวเวอร์ค้างอยู่`, true); cardNote(serial, "pwr", "warn", "มีคนกดปุ่มปิดเครื่องค้าง"); X.draw(); X.pressed(serial);
  setTimeout(() => { if (alerts.get(serial) === a && a.on) quiet(serial); }, LOUD_MS);
  setTimeout(() => { if (alerts.get(serial) === a) seen(serial); }, SHOW_MS);
}
/** Android has begun to switch off: nothing stops it now */
function going(serial, off) {
  const p = pressOf(serial), a = { at: p ? p.at : Date.now(), on: false, off }; alerts.set(serial, a); last.set(serial, { at: a.at, how: off });
  X.say(`⏻ ${X.name(serial)}: ${GOING[off]} · สั่งจากเมนูที่เครื่อง`, true); X.draw(); X.pressed(serial);
  setTimeout(() => { if (alerts.get(serial) === a) seen(serial); }, SHOW_MS);
}
const GOING = { user: "กำลังปิดเครื่อง", re: "กำลังรีสตาร์ต" };
function quiet(serial) { const a = alerts.get(serial); if (a && a.on) { a.on = false; X.draw(); } }
function seen(serial) { alerts.delete(serial); X.draw(); }
/** the alarm is on there: a hold of the button or the menu would have been heard */
export const guards = (serial) => !!(runs.get(serial) || {}).on;
export const alertOf = (serial) => alerts.get(serial) || null;

const told = async (serial, job, ok) => {
  const d = X.dev(serial), n = X.name(serial);
  try { if (!d || d.closed) throw new Error("เครื่องหลุดไปแล้ว"); const did = await job(d); X.say(did ? `${n}: ${ok}` : `${n}: เสียงหยุดไปแล้ว`); if (!did) quiet(serial); }
  catch (e) { X.say(`${n}: สั่งไม่ได้ · ${/UNPLUGGED/.test(e.message) ? "เครื่องหลุดไปแล้ว" : e.message}`, true); }
};
/** what can be done about it now: stop / softer while it sounds, then "seen" */
export function buttons(serial) {
  const a = alerts.get(serial); if (!a) return [];
  const btn = (text, title, fn) => X.el("button", { text, title, onclick: (e) => { e.stopPropagation(); fn(); } });
  return a.on ? [btn("หยุดเสียง", "หยุดเสียงที่เครื่องเดี๋ยวนี้", () => told(serial, hush, "หยุดเสียงแล้ว")), btn("เบาลง", "เบาลงทีละขั้น เฉพาะครั้งนี้", () => told(serial, soften, "เบาเสียงลงแล้ว"))]
    : [btn("รับทราบ", "เลิกกะพริบ (ยังอยู่ในประวัติเครื่อง)", () => seen(serial))];
}
/** the red edge and the buttons on one card. Called at every drawing */
export function mark(card, serial) {
  const a = alerts.get(serial), key = a ? a.at + (a.on ? "on" : "") + (a.off || "") : "", box = card.querySelector(".pwrx");
  card.classList.toggle("pwr", !!a); card.classList.toggle("loud", !!a && a.on);
  if (box && box.dataset.k === key) return;
  if (box) box.remove();
  if (!a) return;
  card.append(X.el("div", { class: "pwrx", "data-k": key, title: "มีคนกดปุ่มพาวเวอร์ค้าง " + when(a.at) }, X.el("b", {}, icon("bell", 16, "bell"), X.el("span", { text: GOING[a.off] || "มีคนกดปิดเครื่อง" }), X.el("time", { text: when(a.at).split(" ")[1] })), X.el("div", {}, ...buttons(serial))));
}
