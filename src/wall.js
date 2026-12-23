// The status centre (docs/ideas/web-tidy.md): small map + every device in one table, turning by itself, for a screen that
// stays on. Read only. The data is what monitor.js already loads (GET /api/mon); app.js hands over the names and the map.
// Two looks (docs/ideas/status-map.md): the cartoon hub (src/toon.js, the usual one, loaded when first needed) and the plain dots.
// the office is a place to rest or charge: nothing in it counts as lost (same rule as the Tracker page)
const isOffice = (z) => !!z && !!(z.office || (!("office" in z) && z.n === 11));
/** the side of the hub (as drawn on the map) nearest to where a device was last seen */
function sideOf(ap, z) { const a = X.aps().find((p) => p.name === ap), x = a ? a.x : z.x + z.w / 2, y = a ? a.y : z.y + z.h / 2; return [["ล่าง", (100 - y) * 3.46], ["บน", y * 3.46], ["ซ้าย", x * 4.62], ["ขวา", (100 - x) * 4.62]].sort((p, q) => p[1] - q[1])[0][0]; }
const mem = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) {} return null; };
let view = mem("wallView") === "dots" ? "dots" : "toon", TOON = null, loading = false, broken = "", animal = (m) => m, query = "", names = mem("wallNames") || "bad", apOn = mem("wallAp") !== "0", words = mem("wallWords") !== "0", lively = mem("wallMotion") !== "light", big = null, sel = new Set((mem("wallSel") || "").split("\n").filter(Boolean)), slowN = 0;
const isToon = () => view === "toon" && !broken;
// lively = the full movement: the usual one, until somebody on this computer chooses the light one (remembered). Stepping down by itself is not remembered.
// big = the map over the whole screen; it keeps what to go back to
let X = null, D = [], page = 0, cur = 0, hold = false, tick = 0, spotS = "", size = 10;
const $ = (id) => document.getElementById(id);
const on = () => document.body.classList.contains("mode-wall");
const NS = "http://www.w3.org/2000/svg";
const svg = (t, a) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); return e; };
const SIGN = { appx: ["appx", "bad", "แอปแปลกปลอม"], job: ["down", "info dl", "กำลังลงแอป"], chg: ["bolt", "on", "กำลังชาร์จ"], low: ["low", "pick", "แบตใกล้หมด"], hot: ["hot", "bad", "เครื่องร้อน"], full: ["disk", "pick", "พื้นที่ใกล้เต็ม"], del: ["trash", "info", "กำลังลบไฟล์"], gone: ["nowifi", "bad", "หลุด"], truck: ["truck", "off", "อาจไปกับรถ"], flap: ["nowifi", "pick", "หลุดๆ ติดๆ"] };
const icon = (k) => { const [id, c, t] = SIGN[k], s = svg("svg", { class: "wi " + c, role: "img", "aria-label": t }), h = svg("title", {}); h.textContent = t; s.append(h, svg("use", { href: "#w-" + id })); return s; };
const STATE = { on: "ต่ออยู่", off: "เพิ่งดับ", bad: "หาย", unk: "ไม่รู้" };
const PIN_H = 58;        // height of one of them, the gap included
const PIN_MAX = 8;       // more problems than this turn with the rest (still sorted first), so the table always fits
const dur = (ms) => { const m = Math.max(0, Math.round(ms / 60000)); return m < 1 ? "เมื่อกี้" : m < 60 ? m + " นาที" : m < 1440 ? Math.floor(m / 60) + " ชม. " + (m % 60 ? m % 60 + " น." : "") : Math.floor(m / 1440) + " วัน"; };

const DIZZY = 10 * 60000;   // back for this long without another drop = steady again, not "on and off" any more
/** one device of /api/mon -> one row: state (colour), signs, one line of words. rank 0 = nothing to look at */
function rowOf(d, data) {
  const z = X.zoneOf(d.a), den = isOffice(z), s = d.st === "unk" ? "unk" : d.up ? "on" : d.st === "lost" && !den ? "bad" : "off", ap = (d.a && X.apOf(d.a)) || "", i = [], w = [], job = (data.jobs || []).find((j) => j.s === d.s);
  let side = "";
  const low = d.w.includes("low") && !d.c;
  let rank = 0;
  const say = (r, sign, text) => { rank = Math.max(rank, r); if (sign) i.push(sign); if (text) w.push(text); };
  if (s === "bad" || s === "off") {
    const flat = d.b != null && d.b <= 10 && !d.c, truck = z && !den && !flat && (s === "bad" || z.door); if (truck) side = sideOf(ap, z);
    say(s === "bad" ? 5 : 0, "gone", flat ? den ? "น่าจะแบตหมด รอชาร์จ" : "น่าจะแบตหมด" : den ? "ปิดอยู่ในออฟฟิศ" : truck ? "อาจไปกับรถฝั่ง" + side : s === "bad" ? "หายเกินกำหนด" : "เพิ่งดับ รอดูก่อน");
    if (flat) i.push("low"); if (truck) i.push("truck");
  }
  if (d.od.length) say(4, "appx", "แอปนอกรายการ " + d.od.length + " แอป");
  if (s === "on") {
    if (d.w.includes("hot")) say(3, "hot", "เครื่องร้อน" + (d.h != null ? " " + d.h + "°" : ""));
    if (low) say(3, "low", "แบต " + d.b + (den ? "% ต่อคิวชาร์จ" : "% ยังไม่ชาร์จ"));
    if (job && job.k === "install") say(0, "job", "กำลังลงแอป");
    if (job && job.k === "del") say(0, "del", "กำลังลบไฟล์");
    if (d.c) say(0, "chg", "กำลังชาร์จ");
    if (d.fl && data.now - d.t < DIZZY) say(0, "flap", "หลุดๆ ติดๆ");
  }
  if (d.w.includes("full") && !i.includes("del")) say(0, "full", den ? "พื้นที่ใกล้เต็ม รอลบ" : "พื้นที่ใกล้เต็ม");
  return { d, s, z, i, rank, den, side, ap, w: w.join(" · ") || (s === "unk" ? "ตัวกลางเงียบ" : den ? "ปกติ พักในออฟฟิศ" : "ปกติ"), name: X.nameOf(d) === d.m ? d.m + " · " + d.s.slice(-6) : X.nameOf(d), t: d.t ? dur(data.now - d.t) : "-" };
}

/** what the animal of this device does, and its colour group. The most serious thing wins */
function mood(r) {
  const { d, s, i } = r;
  if (s === "unk") return ["off", "off"];
  if (s === "bad") return [i.includes("low") ? "flat" : i.includes("truck") ? "truck" : "gone", "bad"];
  if (s === "off") return r.den && i.includes("low") ? ["flat", "am"] : ["off", "off"];
  const k = i.includes("del") ? "del" : r.den && i.includes("full") ? "full" : i.includes("appx") ? "app" : i.includes("hot") ? "hot" : i.includes("low") ? "low" : i.includes("job") ? "job" : i.includes("full") ? "full" : i.includes("flap") ? "flap" : i.includes("chg") ? "chg" : "ok";
  return [k, ["app", "hot", "low", "full", "flap"].includes(k) ? "am" : "ok"];
}
const POSES = [["ok", "ปกติ", "ทำงานอยู่ในโซน (เป็นภาพ)"], ["run", "ย้ายโซน", "เดินหรือวิ่งไปโซนใหม่"], ["chg", "กำลังชาร์จ", "สายฟ้าล้อมรอบตัว"], ["job", "กำลังลงแอป", "ของขวัญลอยลงมา"], ["del", "กำลังลบไฟล์", "กระโดดลงถังขยะ"], ["flap", "หลุดๆ ติดๆ", "มึน ดาวหมุน"], ["low", "แบตใกล้หมด", "เดินหมดแรง แล้วนั่งพัก"],
  ["hot", "เครื่องร้อน", "ไฟลุกท่วมตัว"], ["full", "พื้นที่ใกล้เต็ม", "แบกกล่องล้นหัว"], ["app", "แอปแปลก", "เอเลี่ยนเกาะหัว"], ["off", "เพิ่งดับ", "หลับ รอดูก่อน"], ["flat", "น่าจะแบตหมด", "สลบอยู่กับพื้น"], ["gone", "หายเกินกำหนด", "กลายเป็นผี"]];
const hit = (r) => { if (!query) return true; const m = query.match(/^(?:โซน|zone)\s*(\d+)$/); return m ? !!r.z && r.z.n === +m[1] : [r.name, r.d.s, r.d.m, r.ap, r.z ? "โซน " + r.z.n + " " + (r.z.name || "") : "ไม่รู้โซน", STATE[r.s], r.w].join(" ").toLowerCase().includes(query); };
let focus = null;      // {n, k}: the zone, or the place in the office ("in" = the rest room), whose devices fill the panel on the right
const PLACE = { in: "ห้องพัก", chg: "ที่ชาร์จ", low: "คิวชาร์จ", full: "รอลบ", look: "ต้องดู", del: "กำลังลบ" };
const inFocus = (r) => !focus || (!!r.z && r.z.n === focus.n && (!focus.k || !TOON || !isToon() || TOON.who(focus.k).includes(r.d.s)));
const shown = () => D.filter((r) => hit(r) && inFocus(r));
function zone(n, k = "") { focus = focus && focus.n === n && focus.k === k ? null : { n, k }; if (focus && sel.size) { sel.clear(); mem("wallSel", ""); if (TOON) TOON.select(sel); } cur = 0; page = 0; draw(); if (focus && innerWidth < 900) $("wZoneB").scrollIntoView({ block: "start", behavior: "smooth" }); }
/** where to go from one device: the wireless page (delete files, lock ...) or the Tracker */
const go = (s, a, b) => X.el("div", { class: "wgo" }, X.wifi ? X.el("button", { class: "wf", title: "ไปหน้าไร้สาย เพื่อลบไฟล์หรือสั่งงานเครื่องนี้", text: a, onclick: (e) => { e.stopPropagation(); X.wifi(s); } }) : "", X.el("button", { text: b, onclick: (e) => { e.stopPropagation(); X.open(s); } }));
/** battery with its cells, room left, S/F photo counts and every status: the same block on the card and in the zone list */
function detail(r) {
  const el = X.el, d = r.d, on = r.s === "on", f = X.files ? X.files(d.s) : null, low = d.b != null && d.b < 15, gb = (kb) => (kb >= 1048576 ? (kb / 1048576).toFixed(1) + " GB" : Math.round(kb / 1024) + " MB");
  const left = f && f.total ? Math.round((1 - f.used / f.total) * 100) : d.f, full = d.w.includes("full"), num = (k) => (f && f[k] ? f[k][0].toLocaleString() : "-");
  return el("div", { class: "wdt" },
    el("div", { class: "wsts" }, ...r.w.split(" · ").map((t) => el("span", { class: t === "กำลังชาร์จ" ? "ok" : mood(r)[1], text: (t === "กำลังชาร์จ" ? "⚡ " : "") + t }))),
    el("div", { class: "wln" }, el("em", { text: "แบต" }), el("span", { class: "wcell" + (low ? " bad" : on && d.c ? " chg" : "") }, ...Array.from({ length: 10 }, (_, i) => el("i", { class: d.b != null && d.b > i * 10 ? "on" : "" }))), el("strong", { class: low ? "bad" : "", text: d.b == null ? "-" : d.b + "%" }), on && d.c ? el("span", { class: "zap", text: "⚡ กำลังชาร์จ" }) : ""),
    el("div", { class: "wln" }, el("em", { text: "พื้นที่" }), el("strong", { class: full ? "am" : "", text: left == null ? "-" : "เหลือ " + (f && f.total ? gb(f.total - f.used) + " " : "") + (f && f.total ? `(${left}%)` : left + "%") }), f && f.total ? el("small", { text: "จาก " + gb(f.total) }) : ""),
    el("div", { class: "wln" }, el("em", { text: "รูป" }), el("span", { class: "sf s", title: "รูปที่ส่งแล้ว (success)" }, el("b", { text: "S" }), num("success")), el("span", { class: "sf f" + (f && f.fail && f.fail[0] ? " has" : ""), title: "ยังไม่ส่ง (fail)" }, el("b", { text: "F" }), num("fail")),
      el("small", { text: !f ? "คอมนี้ยังไม่ได้นับ (ต้องต่อเครื่องนี้ในหน้าไร้สาย)" : f.success ? "นับเมื่อ " + (Date.now() - f.at < 60000 ? "กี้" : dur(Date.now() - f.at) + "ที่แล้ว") : "กำลังนับ ..." })));
}
/** everything about every device of the chosen zone, one under the other */
function zoneList() {
  const el = X.el, box = $("wZone"), was = box.scrollTop, l = shown(), z = X.map().zones.find((q) => q.n === focus.n), bad = l.filter((r) => ["bad", "am"].includes(mood(r)[1])).length;
  $("wZoneT").textContent = (focus.k ? PLACE[focus.k] + " · " : "") + "โซน " + focus.n + (focus.n === 10 && !(z && z.name) ? " ป้อมยาม" : isOffice(z) ? " ออฟฟิศ" : z && z.name ? " " + z.name : ""); $("wZoneN").textContent = l.length + " เครื่อง" + (bad ? ` · ต้องดู ${bad}` : "");
  box.replaceChildren(...(l.length ? l.map((r) => {
    const d = r.d, g = mood(r)[1], c = el("div", { class: "wzc", onclick: () => pick(d.s), title: "กดเพื่อซูมไปหา" }, el("b", {}, r.name, el("small", { text: [d.m, d.s.slice(-6)].filter(Boolean).join(" · ") })),
      el("p", { text: [r.ap || "ไม่รู้ AP", d.h != null ? d.h + "°" : "", r.t === "-" ? "" : (r.s === "on" ? "ต่อมาแล้ว " : r.s === "unk" ? "" : "หลุดมา ") + r.t, r.s === "on" && r.d.fl ? `หลุด ${r.d.fl} ครั้งใน 1 ชม.` : ""].filter(Boolean).join(" · ") }),
      detail(r), go(d.s, "ไร้สาย ›", "Tracker ›"));
    c.dataset.s = d.s; c.dataset.g = g; c.classList.toggle("sel", sel.has(d.s)); return c;
  }) : [el("p", { class: "mu", text: query ? "ไม่พบเครื่องที่ค้นหาในโซนนี้" : "ตอนนี้ไม่มีเครื่องอยู่ตรงนี้" })])); box.scrollTop = was;
}

/** when it was lost: [the day, empty for today, the clock time] */
function sinceText(t) {
  const d = new Date(t), day = (x) => new Date(x).setHours(0, 0, 0, 0), ago = Math.round((day(Date.now()) - day(t)) / 864e5), c = d.toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" }) + " น.";
  return [ago < 1 ? "" : ago === 1 ? "เมื่อวาน" : d.toLocaleDateString("th-TH", { day: "numeric", month: "short" }), c];
}
/** a row of "needs a look": what is wrong, where, and since when it cannot be reached */
function needRow(r) {
  const el = X.el, d = r.d, g = mood(r)[1], off = r.s === "bad" || r.s === "off", low = d.b != null && d.b < 15, k = r.i.includes("truck") ? "truck" : r.i.includes("gone") && r.i.includes("low") ? "low" : r.i[0] || "gone";
  const tr = el("tr", { class: "wpin", onclick: () => (isToon() ? pick(d.s) : X.open(d.s)), title: isToon() ? "กดเพื่อซูมไปหา" : "กดเพื่อดูบนแผนที่" }, el("td", {}, el("div", { class: "wnd" }, el("span", { class: "ico" }, icon(k)),
    el("div", { class: "ndn" }, el("b", { text: r.name }), el("small", { text: [r.name.startsWith(d.m || "-") ? d.s.slice(-6) : d.m, r.z ? "โซน " + r.z.n : "ไม่รู้โซน", r.ap].filter(Boolean).join(" · ") })),
    el("div", { class: "why" }, el("b", { text: r.w, title: r.w }), el("small", { class: low ? "low" : "", text: d.b == null ? "ไม่รู้แบต" : (off ? "แบตก่อนหลุด " : "แบต ") + d.b + "%" })),
    off && d.t ? el("div", { class: "when", title: "เชื่อมต่อไม่ได้ตั้งแต่ " + sinceText(d.t).join(" ") }, el("small", { text: ("หลุดตั้งแต่ " + sinceText(d.t)[0]).trim() }), el("b", { text: sinceText(d.t)[1] }), el("em", { text: r.t === "เมื่อกี้" ? r.t : r.t.trim().replace(/ น\.$/, " นาที") + "แล้ว" })) : el("div", { class: "when ok" }, el("b", { text: r.s === "on" ? "ยังต่ออยู่" : "-" })))));
  tr.dataset.s = d.s; tr.dataset.g = g; tr.classList.toggle("sel", isToon() && sel.has(d.s)); return tr;
}
function pages() { const l = shown().filter((r) => !r.pin); return Math.max(1, Math.ceil(l.length / size)); }
function trOf(r) {
  const el = X.el, b = r.d.b;
  if (isToon()) {
    const [, g] = mood(r), tr = el("tr", { onclick: () => pick(r.d.s), title: "กดเพื่อซูมไปหา" }, el("td", {}, r.name, el("small", { text: r.name.startsWith(r.d.m || "-") ? r.d.s.slice(-6) : r.d.m || "" })), el("td", {}, r.z ? "โซน " + r.z.n : "ไม่รู้โซน", el("small", { text: r.ap || "-" })), el("td", { class: b != null && b < 15 ? "bad" : "", text: b == null ? "-" : b + "%" }), el("td", { class: "wtx " + g, title: r.w }, el("span", { class: "n" + Math.min(3, r.w.split(" · ").length), text: r.w })), wide() ? el("td", { class: "mu", text: r.t }) : "");
    tr.dataset.s = r.d.s; tr.dataset.g = g; tr.classList.toggle("sel", sel.has(r.d.s)); return tr;
  }
  const tr = el("tr", { onclick: () => X.open(r.d.s), title: "กดเพื่อดูบนแผนที่" }, el("td", {}, r.name, el("small", { text: r.d.m && r.name.startsWith(r.d.m) ? "" : r.d.m })), el("td", {}, el("span", { class: "wls " + r.s, text: STATE[r.s] })),
    el("td", {}, b == null ? "-" : el("span", { class: "wbt" }, el("span", {}, el("i", { class: b < 15 ? "bad" : "", style: "width:" + b + "%" })), b + "%")),
    el("td", { text: r.z ? "โซน " + r.z.n : "-" }), el("td", {}, el("span", { class: "wic" }, ...r.i.map(icon))), el("td", { text: r.w, title: r.w }), el("td", { class: "mu", text: r.t }));
  tr.dataset.s = r.d.s; return tr;
}
const wide = () => $("wT2").clientWidth > 540;     // room for one more column
const cols = () => X.el("colgroup", {}, ...(isToon() ? (wide() ? [25, 18, 9, 31, 17] : [32, 20, 13, 35]) : [21, 12, 13, 10, 12, 21, 11]).map((w) => X.el("col", { style: "width:" + w + "%" })));
/** height left for the map and the table on this screen (the line that explains the poses comes right below) */
const room = () => { if (big) return Math.max(300, innerHeight - $("wCen").getBoundingClientRect().top - 14); const t = $("wCen").getBoundingClientRect().top + scrollY; return Math.max(380, innerHeight - t - 16); };
function tables() {
  document.body.classList.toggle("wall-zone", !!focus); $("wZoneB").hidden = !focus; if (focus) { $("wZone").style.maxHeight = Math.max(260, room() - 80) + "px"; zoneList(); return; }
  const el = X.el, all = shown(), pin = all.filter((r) => r.pin), need = all.filter((r) => r.rank).length, rest = all.filter((r) => !r.pin), toon = isToon();
  // as many rows as the screen holds, so a screen on the wall never needs scrolling
  size = toon ? Math.max($("wNow").hidden ? (pin.length > 5 ? 4 : 6) : 3, Math.min(30, Math.floor((room() - 26 - 46 - ($("wNow").hidden ? 0 : $("wNow").offsetHeight + 12) - (pin.length ? 30 + 28 + pin.length * PIN_H : 28)) / 41.5))) : Math.max(6, Math.min(16, Math.floor((innerHeight - 456 - pin.length * PIN_H) / 43)));
  page %= pages();
  $("wNeed").hidden = !pin.length;
  const head = el("tr", {}, ...(toon ? ["เครื่อง", "โซน / AP", "แบต", "เกิดอะไรขึ้น", ...(wide() ? ["นานแค่ไหน"] : [])] : ["เครื่อง", "สถานะ", "แบต", "ที่อยู่", "สัญลักษณ์", "เกิดอะไรขึ้น", "นานแค่ไหน"]).map((t) => el("th", { text: t })));
  $("wNeedN").textContent = pin.length < need ? `${pin.length} จาก ${need}` : String(need);
  $("wT1").replaceChildren(...pin.map(needRow));
  $("wT2").replaceChildren(cols(), head, ...rest.slice(page * size, page * size + size).map(trOf));
  $("wAll").textContent = query ? "ค้นเจอ" : "ทุกเครื่อง"; $("wNone").hidden = !!all.length;
  $("wPg").textContent = toon ? (pages() > 1 ? `หน้า ${page + 1}/${pages()} ›` : all.length + " เครื่อง") : pages() > 1 ? `หน้า ${page + 1} จาก ${pages()} · หมุนเองทุก 8 วินาที เอาเมาส์วางเพื่อหยุด` : rest.length + " เครื่อง";
}
function map() {
  const box = $("wMap"), el = X.el, M = X.map();
  box.replaceChildren(...M.zones.map((z) => el("div", { class: "wz" + (z.door ? " door" : "") + (focus && focus.n === z.n ? " sel" : ""), onclick: () => zone(z.n), style: `left:${z.x}%;top:${z.y}%;width:${z.w}%;height:${z.h}%`, text: String(z.n), title: z.name || "" })));
  const by = new Map(); for (const r of D) if (r.z) (by.get(r.z.n) || by.set(r.z.n, []).get(r.z.n)).push(r);
  const W = box.clientWidth || 480, H = box.clientHeight || 360;
  for (const z of M.zones) {
    const l = (by.get(z.n) || []).sort((a, b) => a.d.s.localeCompare(b.d.s)), w = z.w * W / 100 - 12, h = z.h * H / 100 - 24;
    if (!l.length) continue;
    // an even grid that always fits its zone: the dots move closer together when it fills up
    const step = Math.min(15, Math.max(4, Math.sqrt(Math.max(1, w * Math.max(h, 8)) / l.length))), n = Math.max(1, Math.floor(w / step));
    l.forEach((r, i) => { const dot = el("i", { class: "wd " + r.s, title: r.name + (r.ap ? " · " + r.ap : ""), style: `left:calc(${z.x}% + ${8 + (i % n) * step}px);top:calc(${z.y}% + ${25 + Math.floor(i / n) * step}px)`, onclick: () => X.open(r.d.s) }); dot.dataset.s = r.d.s; dot.classList.toggle("dim", !hit(r)); box.append(dot); });
  }
}
/* ---------- the cartoon hub ---------- */
async function toonLoad() {
  if (TOON || loading) return; loading = true; $("wToon").replaceChildren(X.el("p", { class: "twait", role: "status", text: "กำลังปั้นฮับ…" })); await new Promise((r) => setTimeout(r, 60));      // the models are sculpted here (a second or two): let the words show first
  try {
    const mod = await import(new URL("toon.js", location.href).href);
    TOON = mod.start($("wToon"), { on: () => on() && isToon(), pick, zone, none: () => { if (focus) { focus = null; draw(); } if (sel.size) { sel.clear(); picked(); } }, speed, slow: () => { motion(false); slowSay("คอมนี้วาดอนิเมชั่นเต็มไม่ทัน เลยลดเป็นแบบเบาให้"); } });
    animal = mod.animal; TOON.motion(lively); TOON.big(!!big); TOON.names(names); TOON.signs(apOn); TOON.words(words); TOON.select(sel); broken = ""; if ($("wHelp").open) TOON.legend($("wPose"), POSES);
  } catch (e) { broken = "คอมนี้เปิดแบบการ์ตูนไม่ได้ เลยแสดงแบบจุดแทน"; }
  loading = false; draw();
}
function toonDraw() {
  const h = big || innerWidth > 1100 ? room() : Math.min(560, $("wToon").clientWidth * .82); $("wToon").style.setProperty("--wh", Math.round(h) + "px"); $("wCen").style.setProperty("--wf", Math.round(h) + "px"); $("wToon").style.setProperty("--wl", !big && innerWidth > 1100 ? Math.min(0, 10 - Math.round($("wCen").getBoundingClientRect().left)) + "px" : "0px");
  if (!TOON) { toonLoad(); return; }
  const gone = [...sel].filter((s) => !D.some((r) => r.d.s === s)); if (gone.length) { gone.forEach((s) => sel.delete(s)); TOON.select(sel); }
  TOON.set(D.map((r) => { const [k, g] = mood(r); return { s: r.d.s, m: r.d.m, name: r.name, k, g, w: r.w, also: ["chg", "flap"].filter((x) => x !== k && r.s === "on" && r.i.includes(x)).join(), ap: r.ap, den: r.den, side: r.side }; }), X.map().zones.map((z) => ({ ...z, office: isOffice(z) })), X.aps());
  TOON.zone(focus ? focus.n : 0);
  TOON.find(query ? new Set(shown().map((r) => r.d.s)) : null);
}
/** a slow computer gets a hint; the plain dots are never chosen for it */
function speed(f) { slowN = !lively && f < 6 ? slowN + 1 : 0; if (slowN > 2) slowSay("คอมนี้ช้า ลองสลับเป็นแบบจุด"); }
function slowSay(t) { $("wSlow").textContent = t; $("wSlow").hidden = !t; }
function motion(v) { lively = v; slowN = 0; slowSay(""); if (TOON) TOON.motion(v); tools(); }
/** the map over the whole screen with the full movement, the list beside it (never on top). Leaving brings back what was there before */
function screen(v) {
  if (v === !!big) return; const root = document.documentElement;
  if (v) { big = { lively }; document.body.classList.add("wall-full"); if (root.requestFullscreen) root.requestFullscreen().catch(() => {}); }      // refused: it still fills the window
  else { lively = big.lively; big = null; document.body.classList.remove("wall-full"); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); }
  if (TOON) TOON.big(v); page = 0; motion(v || lively); draw();
}
function pick(s) { if (!sel.delete(s)) sel.add(s); picked(); }
function picked() { mem("wallSel", [...sel].join("\n")); if (TOON) TOON.select(sel); card(); tables(); spot(spotS); }
/** the device that is looked at: one card above the table */
function card() {
  const el = X.el, r = isToon() && sel.size ? D.find((x) => x.d.s === [...sel].pop()) : null, box = $("wNow");
  $("wClr").hidden = !isToon() || !sel.size; $("wClr").textContent = `✕ เลือก ${sel.size} เครื่อง`;
  box.hidden = !r || !!focus; if (box.hidden) return;
  box.replaceChildren(el("h3", {}, r.name, el("small", { text: [r.d.m, animal(r.d.m), r.d.s.slice(-6)].filter(Boolean).join(" · ") })), el("p", { text: [r.z ? "โซน " + r.z.n + (r.z.name ? " " + r.z.name : "") : "ไม่รู้โซน", r.ap, r.d.h != null ? r.d.h + "°" : "", r.t === "-" ? "" : (r.s === "on" ? "ต่อมาแล้ว " : r.s === "unk" ? "" : "หลุดมา ") + r.t, r.s === "on" && r.d.fl ? `หลุด ${r.d.fl} ครั้งใน 1 ชม.` : ""].filter(Boolean).join(" · ") }),
    detail(r), go(r.d.s, "ไปหน้าไร้สาย ›", "ดูใน Tracker ›"));
}
function tools() {
  const toon = isToon();
  document.body.classList.toggle("wall-toon", toon);
  document.querySelectorAll("#wView button").forEach((b) => b.setAttribute("aria-pressed", String((b.dataset.v === "toon") === toon)));
  document.querySelectorAll("#wNames button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.n === names)));
  for (const [id, v] of [["wApOn", apOn], ["wWords", words]]) { $(id).setAttribute("aria-pressed", String(v)); $(id).textContent = $(id).dataset.t + (v ? " เปิด" : " ปิด"); }
  document.querySelectorAll("#wMove button").forEach((b) => b.setAttribute("aria-pressed", String((b.dataset.m === "full") === lively)));
  $("wBig").textContent = big ? "✕ ออกจากเต็มจอ" : "⛶ เต็มจอ"; $("wView").hidden = !!big;
  $("wApOn").hidden = $("wWords").hidden = $("wMove").hidden = $("wBig").hidden = !toon; $("wNames").hidden = !toon || !words; $("wHelp").hidden = !toon || !!big; $("wBroke").hidden = !broken; $("wBroke").textContent = broken;
  if (!toon) $("wSlow").hidden = true;
}

/** one row at a time: its dot blinks yellow and the fibre runs from the dot to the row (cartoon: a diamond over its head, also when
 *  some devices are selected; while zoomed in on a single one it stays there) */
function spot(serial) {
  const rows = [...document.querySelectorAll(focus ? "#wZone [data-s]" : "#wallApp tr[data-s]")], fib = $("wFib");
  fib.replaceChildren();
  if (!rows.length) { $("wWho").textContent = ""; if (TOON) TOON.spot(""); return; }
  if (isToon() && sel.size === 1 && !hold) serial = [...sel][0];      // zoomed in on one: stay with it
  const row = rows.find((r) => r.dataset.s === serial) || rows[cur % rows.length], r = D.find((x) => x.d.s === row.dataset.s);
  spotS = row.dataset.s;
  rows.forEach((x) => x.classList.toggle("hot", x === row));
  if (focus && !hold) { const b = $("wZone"), t = row.offsetTop - b.offsetTop; if (t < b.scrollTop || t + row.offsetHeight > b.scrollTop + b.clientHeight) b.scrollTop = t; }
  document.querySelectorAll("#wMap .wd").forEach((x) => x.classList.toggle("pick", x.dataset.s === spotS));
  if (isToon()) { if (TOON) TOON.spot(hold || sel.size !== 1 || sel.has(spotS) ? spotS : ""); return; }
  $("wWho").textContent = r.name + (r.z ? " อยู่โซน " + r.z.n : " ยังไม่รู้โซน");
  const dot = document.querySelector("#wMap .wd.pick"), cen = $("wCen").getBoundingClientRect(), a = dot && dot.getBoundingClientRect(), b = row.getBoundingClientRect(), m0 = $("wMap").getBoundingClientRect();
  if (!dot || b.left < m0.right) return;      // unknown place, or one column on a phone
  const x1 = a.left + a.width / 2 - cen.left, y1 = a.top + a.height / 2 - cen.top, x2 = b.left - cen.left, y2 = b.top + b.height / 2 - cen.top, m = m0.right - cen.left + 18;
  const f = (o) => `M${x1} ${y1}C${m} ${y1 + o},${m - 10} ${y2 + o},${x2} ${y2}`;
  fib.append(...[-26, -13, 13, 26].map((o) => svg("path", { d: f(o), stroke: "#35e0d0", "stroke-opacity": ".28" })), svg("path", { d: f(0), stroke: "#ffd23f", "stroke-width": "2" }));
  if (!matchMedia("(prefers-reduced-motion:reduce)").matches) { const c = svg("circle", { r: 4, fill: "#fff" }); c.append(svg("animateMotion", { dur: "1.1s", repeatCount: "indefinite", path: f(0) })); fib.append(c); }
}

export function draw() {
  if (!X || !on()) return;
  const data = X.data(), el = X.el;
  $("wMsg").hidden = !!(data && data.at && data.devs.length);
  tools();
  $("wCen").hidden = $("wTool").hidden = $("wSum").hidden = !$("wMsg").hidden; if ($("wCen").hidden) $("wHelp").hidden = true;
  if (!$("wMsg").hidden) { $("wMsg").textContent = X.err() ? "โหลดไม่ได้: " + X.err() : !data ? "กำลังโหลด…" : "ยังไม่มีข้อมูล · ต้องเปิดตัวกลางที่คอมหลัก แล้วเพิ่มเครื่องที่หน้าไร้สาย"; return; }
  D = data.devs.map((d) => rowOf(d, data));
  const seen = { off: 1, unk: 2, on: 3 };
  D.sort((a, b) => b.rank - a.rank || (a.rank ? b.d.t - a.d.t : (seen[a.s] || 0) - (seen[b.s] || 0) || a.name.localeCompare(b.name, "th", { numeric: true })));
  D.forEach((r, i) => { r.pin = r.rank > 0 && i < PIN_MAX; });
  const n = (s) => D.filter((r) => r.s === s).length, big = (v, t, c) => el("div", { class: c }, el("b", { text: String(v) }), " " + t), C = [["on", n("on"), "ต่ออยู่"], ["off", n("off"), "เพิ่งดับ"], ["bad", n("bad"), "หายเกินกำหนด"], ["unk", n("unk"), "ไม่รู้"]].filter(([k, v]) => v || k !== "unk");
  $("wSum").replaceChildren(big(D.length, "เครื่อง", ""), ...C.map(([k, v, t]) => big(v, t, k)), el("div", { class: "wbar" }, ...C.filter(([, v]) => v).map(([k, v]) => el("i", { class: k, style: "flex:" + v }))),
    el("small", { text: "ข้อมูลล่าสุด " + new Date(data.at).toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" }) }));
  if (big && !isToon()) screen(false);
  if (isToon()) toonDraw(); else map();
  card(); tables(); spot(spotS);
}
function look(v) { focus = null; if (v !== "toon") screen(false); if (v === "toon") broken = ""; view = v; mem("wallView", v); slowN = 0; page = 0; draw(); }
export function open() { focus = null; cur = 0; page = 0; tick = 0; spotS = ""; draw(); X.load(); }
export function initWall(deps) {
  X = deps;
  if (!$("wallApp")) return;
  $("wLeg").replaceChildren(...Object.keys(SIGN).map((k) => X.el("span", {}, icon(k), SIGN[k][2])));
  $("wCen").addEventListener("mouseover", (e) => { const tr = e.target.closest(".wlist [data-s]"); hold = !!e.target.closest("table,#wZone"); if (tr && tr.dataset.s !== spotS) spot(tr.dataset.s); });
  $("wCen").addEventListener("mouseleave", () => { hold = false; });
  $("wView").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) look(b.dataset.v); });
  $("wNames").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; names = b.dataset.n; mem("wallNames", names); if (TOON) TOON.names(names); tools(); });
  $("wApOn").addEventListener("click", () => { apOn = !apOn; mem("wallAp", apOn ? "1" : "0"); if (TOON) TOON.signs(apOn); tools(); });
  $("wWords").addEventListener("click", () => { words = !words; mem("wallWords", words ? "1" : "0"); if (TOON) TOON.words(words); tools(); });
  $("wMove").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; const v = b.dataset.m === "full"; mem("wallMotion", v ? "full" : "light"); if (big) big.lively = v; motion(v); });
  $("wBig").addEventListener("click", () => screen(!big));
  document.addEventListener("fullscreenchange", () => { if (!document.fullscreenElement && big) screen(false); });
  new MutationObserver(() => { if (big && !on()) screen(false); }).observe(document.body, { attributes: true, attributeFilter: ["class"] });      // a button of the card went to another page
  $("wClr").addEventListener("click", () => { sel.clear(); picked(); });
  $("wQ").addEventListener("input", () => { query = $("wQ").value.trim().toLowerCase(); page = 0; draw(); });
  $("wZoneX").addEventListener("click", () => { focus = null; draw(); });
  addEventListener("keydown", (e) => { if (e.key !== "Escape" || !on()) return; if (focus) { focus = null; draw(); } else if (big) screen(false); });
  $("wPg").addEventListener("click", () => { if (pages() > 1) { page = (page + 1) % pages(); tick = 1; tables(); spot(); } });
  $("wHelp").addEventListener("toggle", () => { if ($("wHelp").open && TOON) TOON.legend($("wPose"), POSES); });
  addEventListener("resize", () => { if (on()) draw(); });
  setInterval(() => {
    if (!on() || document.hidden) return;
    if (++tick % 15 === 0) X.load();       // every 30 s
    if (hold || !D.length || query) return;
    cur++;
    if (!focus && tick % 4 === 0 && pages() > 1) { page = (page + 1) % pages(); tables(); }
    spot();
  }, 2000);
}
