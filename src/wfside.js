// Wireless page, the empty space on both sides (owner, 2026-12-24). Left: every connected device in one small table, sorted by what is chosen in one
// drop-down. Right: three round balls: the top one of everything (they take turns), batteries running out, and what has to be looked at.
// It only shows what the page has already read: no question to a device and no request to the server.
const num = (v) => (v === "" || v == null || isNaN(+v) ? null : +v);
const files = (k) => (i) => (i.storage && !i.storage.counting && i.storage[k] ? i.storage[k][0] : null);
const pct = (i) => (i.storage && i.storage.total ? Math.round((i.storage.used / i.storage.total) * 100) : null);
const cnt = (v) => v.toLocaleString("en-US");
const since = (m) => (m < 60 ? Math.round(m) + " นาที" : m < 2880 ? Math.floor(m / 60) + " ชม." : Math.floor(m / 1440) + " วัน");
/** what the table can be sorted by. v: the number of a device (its info), null = not known yet · f: as text · top: words on the ball · full: what fills the bar */
export const BY = [
  { k: "batt", t: "แบตเตอรี่", top: "แบตมากสุด", v: (i) => num(i.battery && i.battery.level), f: (v) => v + "%", full: 100 },
  { k: "used", t: "ความจำที่ใช้", top: "ความจำเต็มสุด", v: pct, f: (v) => v + "%", full: 100 },
  { k: "success", t: "รูปส่งแล้ว", top: "ส่งแล้วมากสุด", v: files("success"), f: cnt, u: "รูป" },
  { k: "fail", t: "ยังไม่ส่ง (fail)", top: "ยังไม่ส่งมากสุด", v: files("fail"), f: cnt, u: "รูป" },
  { k: "trash", t: "ถังขยะ", top: "ถังขยะมากสุด", v: files("trash"), f: cnt, u: "ไฟล์" },
  { k: "hot", t: "ความร้อน", top: "ร้อนสุด", v: (i) => num(i.battery && i.battery.temp), f: (v) => v.toFixed(1) + "°" },
  { k: "up", t: "เปิดเครื่องมานาน", top: "เปิดมานานสุด", v: (i) => (i.bootAt ? Math.max(1, Math.round((Date.now() - i.bootAt) / 60000)) : null), f: since }
];
const byK = (k) => BY.find((b) => b.k === k);
/** devs: [{ s, name, i }] -> the same, sorted, each with its number v. Not known yet = always last */
export function rank(devs, k, dir) {
  const b = byK(k), d = dir === "min" ? 1 : -1;
  return devs.map((x) => ({ ...x, v: b.v(x.i) })).sort((p, q) => (p.v == null) - (q.v == null) || (p.v - q.v) * d || p.name.localeCompare(q.name, "th", { numeric: true }));
}
// "on" is kept up to date from both sides (batt.js), so it goes first
const charging = (i, m) => (i.battery && i.battery.on != null ? i.battery.on : m && m.up && m.c != null ? !!m.c : /^(กำลังชาร์จ|เต็ม)/.test((i.battery && i.battery.status) || ""));
/** what is wrong with one device, the worst first: [{ k, n: how bad, t: words }]. m = the same device as the main computer sees it (or nothing) */
export function watch(i, m, cfg) {
  const out = [], b = num(i.battery && i.battery.level), h = num(i.battery && i.battery.temp), p = pct(i), apps = [...new Set([...(i.bannedFound || []), ...((m && m.od) || [])])];
  if (apps.length) out.push({ k: "app", n: 4, t: "แอปแปลก " + apps.length, apps });
  if (h != null && h >= cfg.hot) out.push({ k: "hot", n: 3, t: "ร้อน " + h.toFixed(0) + "°" });
  if (b != null && b < cfg.low && !charging(i, m)) out.push({ k: "low", n: b <= 10 ? 3.5 : 2.5, t: "แบต " + b + "%" });
  if (p != null && 100 - p < cfg.full) out.push({ k: "full", n: 2, t: "ความจำ " + p + "%" });
  return out.sort((a, c) => c.n - a.n);
}

const $ = (id) => document.getElementById(id);
let X = null, open = false, turn = 0, still = false, sig = "", orbSig = "";
const now = () => { const w = X.st.load("wfRank", {}); return w.k === "watch" || byK(w.k) ? { k: w.k, dir: w.dir === "max" ? "max" : "min" } : { k: "batt", dir: "min" }; };
const words = ({ k, dir }) => (k === "watch" ? "⚠ ต้องเฝ้าระวัง" : byK(k).t + " · " + (dir === "max" ? "มากสุด" : "น้อยสุด"));
function choose(k, dir = "max") { X.st.save("wfRank", { k, dir }); menu(false); draw(true); $("wfRkW").scrollTop = 0; }
function menu(on) {
  open = on; $("wfRkM").hidden = !on; $("wfRkB").setAttribute("aria-expanded", String(on)); if (!on) return;
  const w = now(), one = (k, dir, t) => { const yes = w.k === k && (k === "watch" || w.dir === dir); return X.el("button", { type: "button", role: "menuitemradio", "aria-checked": String(yes), onclick: () => choose(k, dir) }, X.el("i", { text: yes ? "★" : "☆" }), t); };
  $("wfRkM").replaceChildren(...BY.map((b) => X.el("div", { role: "group", "aria-label": b.t }, X.el("span", { text: b.t }), one(b.k, "max", "มากสุด"), one(b.k, "min", "น้อยสุด"))),
    X.el("div", { class: "w" }, one("watch", "max", "⚠ ต้องเฝ้าระวัง: แอปแปลก แบตใกล้หมด ร้อน ความจำใกล้เต็ม")));
}
export function initSide(deps) {
  X = deps; if (!$("wfRank")) return;
  $("wfRkB").addEventListener("click", () => menu(!open));
  document.addEventListener("click", (e) => { if (open && !e.target.closest("#wfRkB, #wfRkM")) menu(false); });
  $("wfRank").addEventListener("keydown", (e) => { if (e.key === "Escape" && open) { menu(false); $("wfRkB").focus(); } });
  const o = $("wfOrbTop"); for (const [e, v] of [["mouseenter", true], ["mouseleave", false], ["focus", true], ["blur", false]]) o.addEventListener(e, () => { still = v; });
  setInterval(() => { if (!still && !document.hidden && document.body.classList.contains("mode-wifi")) { turn++; draw(); } }, 6000);
}
/** a ball: what it is about, the big number, whose it is. tone: ok / am / bad */
function ball(id, tone, t, big, sub, go, tip, extra) {
  const b = $(id); b.className = "orb " + tone; b.title = tip; b.onclick = go;
  b.replaceChildren(X.el("span", { class: "in" }, X.el("small", { text: t }), X.el("b", { class: big.length > 6 ? "s" : "", text: big }), ...sub.map((x) => X.el("em", { text: x })), extra || null));
}
export function draw(force) {
  if (!X || !$("wfRank")) return;
  const devs = X.devs(), cfg = { low: 15, hot: 45, full: 10, ...X.cfg() }, w = now();
  $("wfRank").hidden = $("wfOrbs").hidden = !devs.length; if (!devs.length) { sig = orbSig = ""; return; }
  const bad = new Map(devs.map((d) => [d.s, watch(d.i, X.mon(d.s), cfg)])), of = (k) => devs.filter((d) => bad.get(d.s).some((x) => x.k === k));
  // left: the table
  const rows = w.k === "watch" ? devs.filter((d) => bad.get(d.s).length).map((d) => ({ ...d, w: bad.get(d.s) })).sort((p, q) => q.w[0].n - p.w[0].n || q.w.length - p.w.length || p.name.localeCompare(q.name, "th", { numeric: true })) : rank(devs, w.k, w.dir);
  const s1 = JSON.stringify([w, rows.map((r) => [r.s, r.name, r.v, r.w, X.picked(r.s)])]);
  if (force || s1 !== sig) {
    sig = s1; $("wfRkW").classList.toggle("thin", /batt|used|hot/.test(w.k)); $("wfRkB").firstChild.textContent = words(w);
    const b = byK(w.k), most = b ? b.full || Math.max(1, ...rows.map((r) => r.v || 0)) : 1, wait = b ? rows.filter((r) => r.v == null).length : 0;
    $("wfRkT").replaceChildren(...rows.map((r, n) => X.el("tr", { class: X.picked(r.s) + (r.v == null && b ? " no" : "") + (bad.get(r.s).some((x) => (w.k === "batt" && x.k === "low") || (w.k === "used" && x.k === "full") || (w.k === "hot" && x.k === "hot")) ? " am" : ""), "data-serial": r.s, style: `--p:${b && r.v != null ? Math.round((r.v / most) * 100) : 0}%`, title: b ? r.name + " · " + b.t + " " + (r.v == null ? "ยังไม่รู้" : b.f(r.v)) : r.name + " · " + r.w.map((x) => x.t + (x.apps ? ": " + x.apps.map(X.appName).join(", ") : "")).join(" · "), onclick: () => X.pick(r.s) },
      X.el("td", { text: String(n + 1) }), X.el("td", {}, X.el("button", { type: "button", text: r.name }), b ? null : X.el("small", { text: r.w.map((x) => x.t).join(" · ") })), b ? X.el("td", { text: r.v == null ? "…" : b.f(r.v) }) : null)));
    $("wfRkN").textContent = !rows.length ? "ไม่มีเครื่องที่ต้องเฝ้าระวัง ✓" : (w.k === "watch" ? rows.length + " จาก " + devs.length : devs.length) + " เครื่อง" + (wait ? " · ยังอ่านไม่เสร็จ " + wait : "");
  }
  // right: the balls
  const tops = BY.map((b) => [b, rank(devs, b.k, "max")[0]]).filter(([, r]) => r.v), at = tops.length ? tops[turn % tops.length] : null, low = rank(of("low"), "batt", "min"), least = rank(devs, "batt", "min")[0];
  const look = devs.filter((d) => bad.get(d.s).some((x) => x.k !== "low")), n = { app: of("app").length, hot: of("hot").length, full: of("full").length };
  const s2 = JSON.stringify([at && [at[0].k, at[1].s, at[1].v, at[1].name], tops.length, low.map((d) => [d.s, d.v]), least && [least.s, least.v], n, [...bad]]);
  if (!force && s2 === orbSig) return; orbSig = s2;
  const same = at ? devs.filter((d) => at[0].v(d.i) === at[1].v).length - 1 : 0;      // others with the very same number
  if (at) ball("wfOrbTop", "ok", at[0].top, at[0].f(at[1].v), [at[1].name + (same ? " +" + same : "")], () => choose(at[0].k, "max"), "มากสุดตอนนี้ (กดเพื่อดูทั้งตาราง)\n" + tops.map(([b, r]) => b.top + ": " + r.name + " " + b.f(r.v) + (b.u ? " " + b.u : "")).join("\n"), X.el("span", { class: "pips", "aria-hidden": "true" }, ...tops.map(([b]) => X.el("i", { class: b === at[0] ? "on" : "" }))));
  else ball("wfOrbTop", "ok", "มากสุดตอนนี้", "…", ["กำลังอ่านเครื่อง"], () => {}, "กำลังอ่านเครื่อง");
  ball("wfOrbLow", !low.length ? "ok" : low[0].v <= 10 ? "bad" : "am", "🔋 แบตใกล้หมด", low.length ? String(low.length) : "0", low.length ? low.slice(0, 2).map((d) => d.name + " " + d.v + "%") : least && least.v != null ? ["น้อยสุด " + least.v + "%" + (charging(least.i, X.mon(least.s)) ? " ⚡" : ""), least.name] : ["กำลังอ่าน"], () => choose("batt", "min"),
    low.length ? "แบตต่ำกว่า " + cfg.low + "% และไม่ได้ชาร์จ (กดเพื่อดูทั้งตาราง)\n" + low.map((d) => d.name + " " + d.v + "%").join("\n") : "ไม่มีเครื่องที่แบตต่ำกว่า " + cfg.low + "%");
  const say = [n.app ? "แอปแปลก " + n.app : "", n.hot ? "ร้อน " + n.hot : "", n.full ? "ความจำใกล้เต็ม " + n.full : ""].filter(Boolean);
  ball("wfOrbBad", n.app || n.hot ? "bad" : n.full ? "am" : "ok", "⚠ เฝ้าระวัง", String(look.length), say.length ? say.slice(0, 2) : ["ปกติทุกเครื่อง"], () => choose("watch"),
    look.length ? "กดเพื่อดูทั้งตาราง\n" + look.map((d) => d.name + ": " + bad.get(d.s).map((x) => x.t).join(" · ")).join("\n") : "ไม่มีแอปแปลกปลอม ไม่มีเครื่องร้อน ความจำไม่เต็ม");
}
