// The history inside the big card: what the main computer noted about this device, and what was done to it from a page.
import { icon, ICON, localEvents, dropOf, CUT } from "./wfcards.js";
import { offWhy } from "./offwhy.js";
const TABS = [["all", "ทั้งหมด"], ["pwr", "ปิดเครื่อง"], ["net", "หลุด / กลับมา"], ["batt", "แบต"], ["ap", "ย้ายที่"], ["do", "สั่งงาน"]];
const IN = { pwr: ["pwr", "shut", "boot", "why"], net: ["down", "shut", "up", "new", "gap"], batt: ["chg", "unchg", "low", "hot"], ap: ["ap"], do: ["del", "ilin", "ilout", "lock", "unlock"] };
const DONE = IN.do, AFTER = 3 * 60000, AGAIN = 60000;
let X = null, S = { s: "", tab: "all", evs: [], at: 0, more: false, err: "", busy: false, seq: 0 }, box = null;
/** o: el, get(path) or null (no login system), line(event, serial) -> [class, text, small], main(serial), knows(serial) -> is its time since boot known */
export const init = (o) => { X = o; };
/** the same element every time for one device, so its place in the list stays while the card around it is drawn again */
export function logBox(serial) {
  if (!box || S.s !== serial) { box = X.el("div", { class: "wflogs" }); S = { s: serial, tab: "all", evs: [], at: 0, more: false, err: "", busy: false, seq: S.seq + 1 }; draw(); }
  if (Date.now() - S.at > AGAIN) load(false); else draw();
  return box;
}
async function load(older) {
  const get = X.get(); S.at = Date.now(); if (!get || S.busy) return draw();
  const me = S, last = me.evs[me.evs.length - 1]; me.busy = true; draw();
  try {
    const { l } = await get("/api/mon/hist?serial=" + encodeURIComponent(me.s) + (older && last ? "&before=" + last.at : ""));
    const all = new Map([...me.evs, ...l].map((e) => [e.at + e.k, e])); me.evs = [...all.values()].sort((a, b) => b.at - a.at); if (older || me.evs.length === l.length) me.more = l.length === 200; me.err = "";
  } catch (e) { me.err = e.message; }
  me.busy = false; if (me === S) draw();
}
const hms = (t) => new Date(t).toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
const bare = (t) => String(t).replace(/^[\p{Extended_Pictographic}\uFE0F\u200D]+\s*/u, "");
/** both lists in one. What the main computer writes down itself is taken from there; this page's own notes only fill what it has not ("cut" is said at the drop itself) */
export function merge(far, near, main) {
  const has = (e) => far.some((f) => f.k === e.k && Math.abs(f.at - e.at) < AFTER);
  return [...far, ...near.filter((e) => e.k !== "cut" && !has(e) && (!main || DONE.includes(e.k)))].sort((a, b) => b.at - a.at);
}
function draw() {
  const el = X.el, l = merge(S.evs, localEvents(S.s), X.main(S.s)), kids = []; let day = "";
  const knows = X.knows(S.s), lastDown = l.findIndex((e) => e.k === "down");
  l.forEach((e, i) => {
    const off = offWhy(l, i, knows) || (i === lastDown && (dropOf(S.s) || {}).u ? { k: "off", t: CUT + " · ดับกะทันหัน", sec: 0 } : null);
    if (S.tab !== "all" && !IN[S.tab].includes(e.k) && !(S.tab === "pwr" && off && off.k === "off")) return;
    let r = e.t ? [e.c, e.t, e.x] : X.line(e, S.s); if (!r) return;
    if (off) r = [off.k === "off" ? "bad" : "warn", off.t, [off.sec ? `กดปุ่มก่อนดับ ${off.sec} วินาที` : "", bare(r[1]), r[2]].filter(Boolean).join(" · ")];
    const d = new Date(e.at).toLocaleDateString("th-TH", { weekday: "short", day: "numeric", month: "short" }); if (d !== day) kids.push(el("div", { class: "day", text: (day = d) }));
    kids.push(el("div", { class: "ev " + (r[0] || "") }, el("time", { text: hms(e.at) }), icon(off && off.k === "off" ? "power" : ICON[e.k] || "dot"), el("div", {}, bare(r[1]), r[2] ? el("small", { text: r[2] }) : null)));
  });
  const was = box.querySelector(".lg"), top = was ? was.scrollTop : 0;
  const lg = el("div", { class: "lg", tabindex: "0" }, ...(kids.length ? kids : [el("div", { class: "day", text: S.busy ? "กำลังโหลดประวัติ ..." : S.err ? "โหลดประวัติไม่ได้: " + S.err : "ยังไม่มีรายการ" })]),
    S.more ? el("button", { text: S.busy ? "กำลังโหลด ..." : "ดูเก่ากว่านี้", onclick: () => load(true) }) : null);
  box.replaceChildren(el("div", { class: "lgt" }, ...TABS.map(([k, t]) => el("button", { class: S.tab === k ? "on" : "", "aria-pressed": String(S.tab === k), text: t, onclick: () => { S.tab = k; draw(); } }))), lg); lg.scrollTop = top;
}
