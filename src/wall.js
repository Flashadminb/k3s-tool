// The status centre (docs/ideas/web-tidy.md): small map + every device in one table, turning by itself, for a screen that
// stays on. Read only. The data is what monitor.js already loads (GET /api/mon); app.js hands over the names and the map.
let X = null, D = [], page = 0, cur = 0, hold = false, tick = 0, spotS = "", size = 10;
const $ = (id) => document.getElementById(id);
const on = () => document.body.classList.contains("mode-wall");
const NS = "http://www.w3.org/2000/svg";
const svg = (t, a) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); return e; };
const SIGN = { appx: ["appx", "bad", "แอปแปลกปลอม"], job: ["down", "info dl", "กำลังลงแอป"], chg: ["bolt", "on", "กำลังชาร์จ"], low: ["low", "pick", "แบตใกล้หมด"], hot: ["hot", "bad", "เครื่องร้อน"], full: ["disk", "pick", "พื้นที่ใกล้เต็ม"], gone: ["nowifi", "bad", "หลุด"], truck: ["truck", "off", "อาจไปกับรถ"] };
const icon = (k) => { const [id, c, t] = SIGN[k], s = svg("svg", { class: "wi " + c, role: "img", "aria-label": t }), h = svg("title", {}); h.textContent = t; s.append(h, svg("use", { href: "#w-" + id })); return s; };
const STATE = { on: "ต่ออยู่", off: "เพิ่งดับ", bad: "หาย", unk: "ไม่รู้" };
const PIN_MAX = 8;       // more problems than this turn with the rest (still sorted first), so the table always fits
const dur = (ms) => { const m = Math.max(0, Math.round(ms / 60000)); return m < 1 ? "เมื่อกี้" : m < 60 ? m + " นาที" : m < 1440 ? Math.floor(m / 60) + " ชม. " + (m % 60 ? m % 60 + " น." : "") : Math.floor(m / 1440) + " วัน"; };

/** one device of /api/mon -> one row: state (colour), signs, one line of words. rank 0 = nothing to look at */
function rowOf(d, data) {
  const s = d.st === "unk" ? "unk" : d.up ? "on" : d.st === "lost" ? "bad" : "off", z = X.zoneOf(d.a), i = [], w = [], job = (data.jobs || []).find((j) => j.s === d.s);
  const low = d.w.includes("low") && !d.c;
  let rank = 0;
  const say = (r, sign, text) => { rank = Math.max(rank, r); if (sign) i.push(sign); if (text) w.push(text); };
  if (s === "bad" || s === "off") {
    const truck = z && z.door, flat = d.b != null && d.b <= 10 && !d.c;
    say(s === "bad" ? 5 : 0, "gone", flat ? "น่าจะแบตหมด" : truck ? "หลุดที่ประตูรถ" : s === "bad" ? "หายเกินกำหนด" : "เพิ่งดับ รอดูก่อน");
    if (flat) i.push("low"); if (truck) i.push("truck");
  }
  if (d.od.length) say(4, "appx", "แอปนอกรายการ " + d.od.length + " แอป");
  if (s === "on") {
    if (d.w.includes("hot")) say(3, "hot", "เครื่องร้อน" + (d.h != null ? " " + d.h + "°" : ""));
    if (low) say(3, "low", "แบต " + d.b + "% ยังไม่ชาร์จ");
    if (job && job.k === "install") say(0, "job", "กำลังลงแอป");
    if (d.c) say(0, "chg", "กำลังชาร์จ");
    if (d.fl) say(0, "", `หลุดแล้วกลับ ${d.fl} ครั้งใน 1 ชม.`);
  }
  if (d.w.includes("full")) say(0, "full", "พื้นที่ใกล้เต็ม");
  return { d, s, z, i, rank, w: w.join(" · ") || (s === "unk" ? "ตัวกลางเงียบ" : "ปกติ"), name: X.nameOf(d) === d.m ? d.m + " · " + d.s.slice(-6) : X.nameOf(d), t: d.t ? dur(data.now - d.t) : "-" };
}

function pages() { const l = D.filter((r) => !r.pin); return Math.max(1, Math.ceil(l.length / size)); }
function trOf(r) {
  const el = X.el, b = r.d.b;
  const tr = el("tr", { onclick: () => X.open(r.d.s), title: "กดเพื่อดูบนแผนที่" }, el("td", {}, r.name, el("small", { text: r.d.m && r.name.startsWith(r.d.m) ? "" : r.d.m })), el("td", {}, el("span", { class: "wls " + r.s, text: STATE[r.s] })),
    el("td", {}, b == null ? "-" : el("span", { class: "wbt" }, el("span", {}, el("i", { class: b < 15 ? "bad" : "", style: "width:" + b + "%" })), b + "%")),
    el("td", { text: r.z ? "โซน " + r.z.n : "-" }), el("td", {}, el("span", { class: "wic" }, ...r.i.map(icon))), el("td", { text: r.w, title: r.w }), el("td", { class: "mu", text: r.t }));
  tr.dataset.s = r.d.s; return tr;
}
const cols = () => X.el("colgroup", {}, ...[21, 12, 13, 10, 12, 21, 11].map((w) => X.el("col", { style: "width:" + w + "%" })));
function tables() {
  const el = X.el, pin = D.filter((r) => r.pin), rest = D.filter((r) => !r.pin);
  // as many rows as the screen holds, so a screen on the wall never needs scrolling
  size = Math.max(6, Math.min(16, Math.floor((innerHeight - 400 - pin.length * 43) / 43)));
  page %= pages();
  $("wNeed").hidden = !pin.length;
  $("wT1").replaceChildren(cols(), el("tr", {}, ...["เครื่อง", "สถานะ", "แบต", "ที่อยู่", "สัญลักษณ์", "เกิดอะไรขึ้น", "นานแค่ไหน"].map((t) => el("th", { text: t }))), ...pin.map(trOf));
  $("wT2").replaceChildren(cols(), ...rest.slice(page * size, page * size + size).map(trOf));
  $("wPg").textContent = pages() > 1 ? `หน้า ${page + 1} จาก ${pages()} · หมุนเองทุก 8 วินาที เอาเมาส์วางเพื่อหยุด` : rest.length + " เครื่อง";
}
function map() {
  const box = $("wMap"), el = X.el, M = X.map();
  box.replaceChildren(...M.zones.map((z) => el("div", { class: "wz" + (z.door ? " door" : ""), style: `left:${z.x}%;top:${z.y}%;width:${z.w}%;height:${z.h}%`, text: String(z.n), title: z.name || "" })));
  const by = new Map(); for (const r of D) if (r.z) (by.get(r.z.n) || by.set(r.z.n, []).get(r.z.n)).push(r);
  const W = box.clientWidth || 480, H = box.clientHeight || 360;
  for (const z of M.zones) {
    const l = (by.get(z.n) || []).sort((a, b) => a.d.s.localeCompare(b.d.s)), w = z.w * W / 100 - 12, h = z.h * H / 100 - 24;
    if (!l.length) continue;
    // an even grid that always fits its zone: the dots move closer together when it fills up
    const step = Math.min(15, Math.max(4, Math.sqrt(Math.max(1, w * Math.max(h, 8)) / l.length))), n = Math.max(1, Math.floor(w / step));
    l.forEach((r, i) => { const dot = el("i", { class: "wd " + r.s, title: r.name, style: `left:calc(${z.x}% + ${8 + (i % n) * step}px);top:calc(${z.y}% + ${25 + Math.floor(i / n) * step}px)`, onclick: () => X.open(r.d.s) }); dot.dataset.s = r.d.s; box.append(dot); });
  }
}
/** one row at a time: its dot blinks yellow and the fibre runs from the dot to the row */
function spot(serial) {
  const rows = [...document.querySelectorAll("#wallApp tr[data-s]")], fib = $("wFib");
  fib.replaceChildren();
  if (!rows.length) { $("wWho").textContent = ""; return; }
  const row = rows.find((r) => r.dataset.s === serial) || rows[cur % rows.length], r = D.find((x) => x.d.s === row.dataset.s);
  spotS = row.dataset.s;
  rows.forEach((x) => x.classList.toggle("hot", x === row));
  document.querySelectorAll("#wMap .wd").forEach((x) => x.classList.toggle("pick", x.dataset.s === spotS));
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
  $("wCen").hidden = !$("wMsg").hidden; $("wSum").hidden = !$("wMsg").hidden;
  if (!$("wMsg").hidden) { $("wMsg").textContent = X.err() ? "โหลดไม่ได้: " + X.err() : !data ? "กำลังโหลด…" : "ยังไม่มีข้อมูล · ต้องเปิดตัวกลางที่คอมหลัก แล้วเพิ่มเครื่องที่หน้าไร้สาย"; return; }
  D = data.devs.map((d) => rowOf(d, data));
  const seen = { off: 1, unk: 2, on: 3 };
  D.sort((a, b) => b.rank - a.rank || (a.rank ? b.d.t - a.d.t : (seen[a.s] || 0) - (seen[b.s] || 0) || a.name.localeCompare(b.name, "th", { numeric: true })));
  D.forEach((r, i) => { r.pin = r.rank > 0 && i < PIN_MAX; });
  const n = (s) => D.filter((r) => r.s === s).length, big = (v, t, c) => el("div", { class: c }, el("b", { text: String(v) }), " " + t), C = [["on", n("on"), "ต่ออยู่"], ["off", n("off"), "เพิ่งดับ"], ["bad", n("bad"), "หายเกินกำหนด"], ["unk", n("unk"), "ไม่รู้"]].filter(([k, v]) => v || k !== "unk");
  $("wSum").replaceChildren(big(D.length, "เครื่อง", ""), ...C.map(([k, v, t]) => big(v, t, k)), el("div", { class: "wbar" }, ...C.filter(([, v]) => v).map(([k, v]) => el("i", { class: k, style: "flex:" + v }))),
    el("small", { text: "ข้อมูลล่าสุด " + new Date(data.at).toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" }) }));
  tables(); map(); spot(spotS);
}
export function open() { cur = 0; page = 0; tick = 0; spotS = ""; draw(); X.load(); }
export function initWall(deps) {
  X = deps;
  if (!$("wallApp")) return;
  $("wLeg").replaceChildren(...Object.keys(SIGN).map((k) => X.el("span", {}, icon(k), SIGN[k][2])));
  $("wCen").addEventListener("mouseover", (e) => { const tr = e.target.closest("tr[data-s]"); hold = !!e.target.closest("table"); if (tr && tr.dataset.s !== spotS) spot(tr.dataset.s); });
  $("wCen").addEventListener("mouseleave", () => { hold = false; });
  addEventListener("resize", () => { if (on()) draw(); });
  setInterval(() => {
    if (!on() || document.hidden) return;
    if (++tick % 15 === 0) X.load();       // every 30 s
    if (hold || !D.length) return;
    cur++;
    if (tick % 4 === 0 && pages() > 1) { page = (page + 1) % pages(); tables(); }
    spot();
  }, 2000);
}
