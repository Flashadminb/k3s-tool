// The cards of the wireless page: drawn signs, what just happened to a device (short animations, the strip of news at the bottom),
// why a device is gone, and the big card that grows when a card is dragged.
import { MENU } from "./offwhy.js";
const NS = "http://www.w3.org/2000/svg", $ = (i) => document.getElementById(i);
const still = () => matchMedia("(prefers-reduced-motion:reduce)").matches;
const P = {
  wifi: '<path d="M2 9a15 15 0 0 1 20 0M5.5 13a10 10 0 0 1 13 0M9 16.5a5 5 0 0 1 6 0M12 20h.01"/>',
  nowifi: '<path d="M3 3l18 18M2 9a15 15 0 0 1 5-3.2M11 5.1A15 15 0 0 1 22 9M5.5 13a10 10 0 0 1 4-2.4M9 16.5a5 5 0 0 1 6 0M12 20h.01"/>',
  rest: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z"/>', plug: '<path d="M9 3v5M15 3v5M6 8h12v3a6 6 0 0 1-12 0zM12 17v4"/>',
  pin: '<path d="M12 21s7-6.5 7-12a7 7 0 0 0-14 0c0 5.500 7 12 7 12z"/><circle cx="12" cy="9" r="2.5"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14"/>', pc: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M12 16v4M8 20h8"/>',
  bell: '<path d="M6 17V11a6 6 0 0 1 12 0v6l2 2H4zM10 21.5h4"/>', power: '<path d="M12 3v9M6.5 6.5a8 8 0 1 0 11 0"/>',
  bolt: '<path d="M13 2L5 14h6l-1 8 9-13h-6z" fill="currentColor"/>', boot: '<path d="M20 12a8 8 0 1 1-2.5-5.8M20 3v5h-5"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>', unlock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.5-2"/>',
  batt: '<rect x="2" y="7" width="17" height="10" rx="2"/><path d="M22 11v2M6 10v4"/>', work: '<circle cx="12" cy="12" r="3.500"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.600 5.600l2.100 2.100M16.300 16.300l2.100 2.100M18.400 5.600l-2.100 2.100M7.700 16.300l-2.100 2.100"/>',
  dot: '<circle cx="12" cy="12" r="3.500" fill="currentColor"/>', warn: '<path d="M12 4L2.500 20h19zM12 10v4.500M12 17.500h.01"/>'
};
function svg(inner, size, cls) {
  const s = document.createElementNS(NS, "svg"); s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("width", size); s.setAttribute("height", size);
  s.setAttribute("class", "wi " + cls); s.setAttribute("aria-hidden", "true"); s.innerHTML = inner; return s;
}
export const icon = (name, size = 16, cls = "") => svg(P[name] || P.dot, size, cls);
/** how full it is, drawn */
export const battIcon = (pct) => svg(`<rect x="2" y="7" width="17" height="10" rx="2"/><path d="M22 11v2"/><rect x="4.5" y="9.500" width="${12 * Math.max(0, Math.min(100, +pct || 0)) / 100}" height="5" fill="currentColor" stroke="none"/>`, 16, "");
/** the padlock: closed = in iLauncher and has to leave before deleting, open = outside now */
export const padlock = (size = 19) => svg('<path class="sh" d="M8 11V7a4 4 0 0 1 8 0v4"/><rect class="bd" x="5" y="11" width="14" height="10" rx="2"/>', size, "pad");

let X = null;
/** o: el, st, name(serial), draw(), lines(), open(serial), apiPost or null, main(serial) -> does the main computer keep this device's history */
export function init(o) { X = o; }

/* ---------- what just happened ---------- */
const fl = new Map();      // "serial kind" -> until when
/** a short animation on one card; kind = the class it gets */
export function flash(serial, kind, ms) { fl.set(serial + " " + kind, Date.now() + ms); setTimeout(() => X.lines(), ms + 30); }
const FLASH = ["done", "moved", "ilnow", "ring", "dying"];
export function marks(card, serial) { for (const k of FLASH) card.classList.toggle(k, (fl.get(serial + " " + k) || 0) > Date.now()); }

const KEEP = 200;
let evs = null;
const events = () => (evs = evs || X.st.load("wfEv", []));
/** k = the same kinds as the history of the main computer · c = "bad" / "warn" / "ok" / "" · t = what happened */
export function note(s, k, c, t, x = "") {
  if (!X) return;
  evs = [{ s, k, c, t, x, at: Date.now() }, ...events()].slice(0, KEEP); X.st.save("wfEv", evs); drawFeed();
}
/** things done from a page also go to the device's history on the server, so every computer sees them */
export function tell(s, k, v = {}) { const go = X.apiPost(); if (go) go("/api/mon/act", { serial: s, kind: k, ...v }).catch(() => {}); }
export const localEvents = (s) => events().filter((e) => e.s === s);
const hm = (t) => new Date(t).toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" });
export const ICON = { up: "wifi", down: "nowifi", shut: "power", cut: "batt", pwr: "power", boot: "boot", why: "boot", ap: "pin", chg: "bolt", unchg: "batt", low: "batt", hot: "warn", full: "warn", app: "warn", del: "trash", ilin: "lock", ilout: "unlock", lock: "lock", unlock: "unlock", find: "bell" };
let feedSig = "";
export function drawFeed() {
  const box = $("wfFeed"); if (!box) return;
  const l = events().filter((e) => Date.now() - e.at < 12 * 3600000).slice(0, 4), sig = JSON.stringify(l.map((e) => [e.s, e.at, e.k, X.name(e.s)]));
  if (sig === feedSig) return; feedSig = sig;
  box.replaceChildren(...(l.length ? l.map((e) => X.el("button", { class: e.c, title: e.x || "", onclick: () => X.open(e.s) }, X.el("time", { text: hm(e.at) }), X.el("b", { text: X.name(e.s) }), X.el("span", { text: e.t }))) : [X.el("span", { class: "no", text: "ยังไม่มีเหตุการณ์ใหม่" })]));
}

/* ---------- why it is gone ---------- */
const PRESS_MS = 3 * 60000, BOOT_MS = 5 * 60000;
const drops = () => X.st.load("wfDrops", {});
/** the link of a device broke. press = when somebody held its power button (0 = not heard) · how = "user" / "re": switched off / restarted in its menu · boot = this page restarted it · guard = its alarm was on · quiet = it did not say goodbye, it just stopped answering */
export function dropped(serial, { press = 0, how = "", batt = null, chg = false, boot = false, up = false, guard = false, quiet = false }) {
  const at = Date.now(), all = drops(), p = press && at - press < PRESS_MS ? press : 0;
  for (const s of Object.keys(all)) if (at - all[s].at > 30 * 86400000) delete all[s];
  all[serial] = { at, p, h: p ? how : "", b: batt, c: chg ? 1 : 0, r: boot ? 1 : 0, g: guard ? 1 : 0, q: quiet ? 1 : 0 }; X.st.save("wfDrops", all);
  if (p) { flash(serial, "dying", 900); note(serial, "shut", "bad", shutText(all[serial]), `กดปุ่ม ${hm(p)} · ดับใน ${Math.round((at - p) / 1000)} วินาที`); }
  else if (boot) note(serial, "boot", "", "กำลังรีสตาร์ต");
  else if (low(all[serial])) note(serial, "down", "bad", "หลุด น่าจะแบตหมด", `แบตล่าสุด ${batt}%`);
  else note(serial, "down", up ? "" : "bad", up ? "สายของหน้านี้ขาด กำลังต่อใหม่" : "หลุด ไม่มีเตือนก่อน", batt == null ? "" : `แบต ${batt}%`);
  return all[serial];
}
/** A lost device was called again. "away" = nobody there · "shut" = it is there, but its wireless mode is closed. Nobody there first and then closed =
 *  it was off and has started again (USB debugging switched off, as iLauncher does, closes at once and never goes quiet). The alarm heard no
 *  button and no menu, and the battery was not empty: probably the battery came out. A guess; the cable tells the real reason (src/bootwhy.js) */
export function called(serial, k) {
  const all = drops(), d = all[serial]; if (!d || d.u || d.p || d.r || !d.g) return;
  if (k === "away") { if (!d.q) { d.q = 1; X.st.save("wfDrops", all); } return; }
  if (k !== "shut" || !d.q || d.b == null || (+d.b <= 15 && !d.c)) return;
  d.u = Date.now(); X.st.save("wfDrops", all); note(serial, "cut", "bad", CUT + " · ดับกะทันหัน", `แบตก่อนดับ ${d.b}% · ไม่มีคนกดปิด`); X.draw();
}
export const CUT = "น่าจะแบตหลุด";
/** who switched it off, as far as it is known before the device is back */
export const shutText = (d) => (MENU[d.h] || "ถูกปิดด้วยปุ่มพาวเวอร์");
const low = (d) => d.b != null && d.b !== "" && +d.b <= 10 && !d.c;
export function returned(serial) {
  const all = drops(), d = all[serial]; if (!d) return;
  delete all[serial]; X.st.save("wfDrops", all); note(serial, "up", "ok", "กลับมาแล้ว", "หายไป " + ago(Date.now() - d.at));
}
export const dropOf = (serial) => { const d = drops()[serial]; return d ? { ...d, boot: !!d.r && Date.now() - d.at < BOOT_MS, low: low(d) } : null; };
/** gone after the power button was held, or the battery came out, and nobody has pressed "seen" yet */
export const unseen = (serial) => { const d = drops()[serial]; return !!d && !!(d.p || d.u) && !d.ok; };
export function seen(serial) { const all = drops(); if (!all[serial]) return; all[serial].ok = 1; X.st.save("wfDrops", all); X.draw(); }
export const ago = (ms) => { const m = Math.max(0, Math.floor(ms / 60000)); return m < 1 ? "ไม่ถึงนาที" : m < 60 ? m + " นาที" : m < 1440 ? Math.floor(m / 60) + " ชม." + (m % 60 ? " " + m % 60 + " น." : "") : Math.floor(m / 1440) + " วัน"; };

/* ---------- comparing with the last look ---------- */
const was = new Map();
/** now: { chg, batt, il, zone, zn, del, bad } of one connected device: says what changed since the last time */
export function watch(serial, now) {
  const o = was.get(serial); was.set(serial, now); if (!o) return;
  if (o.batt !== null && now.batt !== null && o.chg !== now.chg) note(serial, now.chg ? "chg" : "unchg", "", `${now.chg ? "เริ่มชาร์จ" : "เลิกชาร์จ"} แบต ${now.batt}%`);
  if (!now.chg && o.batt > 15 && now.batt !== null && now.batt <= 15) note(serial, "low", "warn", `แบตต่ำ ${now.batt}% ไม่ได้ชาร์จ`);
  if (o.il && now.il && o.il !== now.il) { flash(serial, "ilnow", 1000); note(serial, now.il === "in" ? "ilin" : "ilout", now.il === "in" ? "" : "ok", now.il === "in" ? "เข้า iLauncher แล้ว" : "ออก iLauncher แล้ว"); }
  if (o.zone && now.zone && o.zone !== now.zone) { flash(serial, "moved", 4000); note(serial, "ap", "", `ย้ายโซน ${o.zn} → ${now.zn}`); }
  if (o.del && !now.del && !now.bad) { flash(serial, "done", 3000); note(serial, "del", "ok", "ลบไฟล์เสร็จ"); }
}
export const unwatch = (serial) => was.delete(serial);

/* ---------- the big card ---------- */
export const bigSize = () => [Math.min(1080, innerWidth - 16), Math.min(800, innerHeight - 16)];
const cl = (v, a, b) => Math.max(a, Math.min(b, v)), put = (b, x, y, w, h) => Object.assign(b.style, { left: x + "px", top: y + "px", width: w + "px", height: h + "px" });
const rest = (b, x, y) => { const [w, h] = bigSize(); put(b, cl(x, 8, Math.max(8, innerWidth - w - 8)), cl(y, 8, Math.max(8, innerHeight - h - 8)), w, h); };
let drag = null, moved = false;
/** shown by a click: in the middle. Shown while it is dragged: wherever the hand is */
export function bigShow(box) { const [w, h] = bigSize(); box.style.setProperty("--bw", w + "px"); box.style.setProperty("--bh", h + "px"); if (!drag && box.hidden) rest(box, (innerWidth - w) / 2, (innerHeight - h) / 2); }
export const dragging = () => !!(drag && drag.go);
/** grid = where the cards are · box = the big card · open(serial), close() */
export function initDrag(grid, box, { can, open, close }) {
  const begin = (m) => { m.go = true; moved = true; box.classList.remove("snap"); put(box, m.r.left, m.r.top, m.r.width, m.r.height); open(m.s); document.body.style.cursor = "grabbing"; };
  grid.addEventListener("pointerdown", (e) => {
    moved = false; const c = e.target.closest(".wfdev[data-serial]"); if (!c || e.button || e.target.closest("button") || !can(c.dataset.serial)) return;
    const r = c.getBoundingClientRect(), m = drag = { s: c.dataset.serial, x: e.clientX, y: e.clientY, fx: (e.clientX - r.left) / r.width, fy: (e.clientY - r.top) / r.height, r, go: false, ok: e.pointerType === "mouse", id: e.pointerId, p: 0 };
    if (!m.ok) m.t = setTimeout(() => { if (drag !== m) return; m.ok = true; if (navigator.vibrate) navigator.vibrate(15); begin(m); }, 320);      // finger: press and hold first, so the page can still be scrolled
  });
  addEventListener("pointermove", (e) => {
    const m = drag; if (!m || m.id !== e.pointerId) return;
    const s = Math.hypot(e.clientX - m.x, e.clientY - m.y);
    if (!m.ok) { if (s > 10) { clearTimeout(m.t); drag = null; } return; }
    if (!m.go) { if (s < 7) return; begin(m); }
    const t = m.p = cl((s - 7) / 130, 0, 1), [W, H] = bigSize(), w = m.r.width + (W - m.r.width) * t, h = m.r.height + (H - m.r.height) * t;
    put(box, e.clientX - w * m.fx, e.clientY - h * Math.min(m.fy, .5), w, h);
  });
  const end = (e) => {
    const m = drag; if (!m || m.id !== e.pointerId) return; clearTimeout(m.t); drag = null; document.body.style.cursor = "";
    if (!m.go) return; setTimeout(() => (moved = false), 0); if (!still()) { box.classList.add("snap"); setTimeout(() => box.classList.remove("snap"), 260); }
    if (m.p > .35 && e.type === "pointerup") return rest(box, parseFloat(box.style.left), parseFloat(box.style.top));
    put(box, m.r.left, m.r.top, m.r.width, m.r.height); setTimeout(close, still() ? 0 : 230);      // not far enough: back into its place
  };
  addEventListener("pointerup", end); addEventListener("pointercancel", end);
  addEventListener("touchmove", (e) => { if (dragging()) e.preventDefault(); }, { passive: false });
  grid.addEventListener("contextmenu", (e) => { if (drag) e.preventDefault(); });
  grid.addEventListener("click", (e) => { if (moved) { e.stopPropagation(); e.preventDefault(); moved = false; } }, true);      // the end of a drag is not a click
  box.addEventListener("pointerdown", (e) => {
    if (!e.target.closest(".wfcard>h3") || e.target.closest("button")) return;
    const x = e.clientX - parseFloat(box.style.left), y = e.clientY - parseFloat(box.style.top), mv = (v) => { box.style.left = v.clientX - x + "px"; box.style.top = Math.max(0, v.clientY - y) + "px"; };
    const up = () => { removeEventListener("pointermove", mv); removeEventListener("pointerup", up); removeEventListener("pointercancel", up); };
    addEventListener("pointermove", mv); addEventListener("pointerup", up); addEventListener("pointercancel", up);
  });
  addEventListener("resize", () => { if (!box.hidden) { const [w, h] = bigSize(); box.style.setProperty("--bw", w + "px"); box.style.setProperty("--bh", h + "px"); rest(box, parseFloat(box.style.left), parseFloat(box.style.top)); } });
}
