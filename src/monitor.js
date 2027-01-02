// Device history + lost-device alerts (docs/ideas/device-history.md): the red/yellow bar on the Wi-Fi and Tracker pages
// and the Tracker tab "🕒 ประวัติเครื่อง". The data comes from the always-on bridge through worker/monitor.js.
import { diagnose, CAUSES } from "./diag.js";
import { MENU, offWhy, whyLine } from "./offwhy.js";
let X = null;            // helpers handed over by app.js
let data = null, loading = false, err = "", loadedAt = 0, histAt = 0;
const ui = { filt: "all", q: "", serial: "", evs: [], more: false, model: "", review: null, seq: 0 };
const MIN = 60000;
const $ = (id) => document.getElementById(id);
const owner = () => X.auth.me.role === "admin";
const fill = (box, ...k) => box.replaceChildren(...k.filter((c) => c != null));   // replaceChildren(null) writes the word "null"
const here = () => ["mode-trk", "mode-wifi", "mode-wall", "mode-set"].some((c) => document.body.classList.contains(c));

export function initMonitor(deps) {
  X = deps;
  if (!$("monPane")) return;
  $("monDiagGo").addEventListener("click", drops);
  $("monQ").addEventListener("input", () => { ui.q = $("monQ").value; draw(); });
  // the cable page only shows the bar: it asks every 5 minutes, the other pages every 20 s (the status centre every 10 s, by itself)
  setInterval(() => { if (!document.hidden && Date.now() - loadedAt > (here() ? 19000 : 5 * MIN - 5000)) load(); }, 20000);
  load();
}
/** the devices the bridge knows (for the Tracker map) */
export const monData = () => data, monErr = () => err;
export const monDevs = () => (data ? data.devs : []);
export async function load() {
  if (!X || !$("monPane") || X.auth.me.role === "local" || loading) return;
  loading = true; loadedAt = Date.now();
  const mark = () => { const d = data && data.devs.find((x) => x.s === ui.serial); return d ? [d.up, d.t, d.a].join() : ""; }, was = mark();
  try { data = await X.auth.apiGet("/api/mon"); err = ""; X.mapLoad().then(() => { draw(); X.onData(); }); } catch (e) { err = e.message; X.onData(); }
  loading = false;
  draw();
  if (ui.serial && !$("monPane").hidden && (mark() !== was || Date.now() - histAt > 55000)) hist(false);      // its own story: when something happened, else once a minute
}

/* ---------- words ---------- */
const dur = (ms) => { const m = Math.max(0, Math.round(ms / MIN)); return m < 1 ? "ไม่ถึง 1 นาที" : m < 60 ? m + " นาที" : m < 1440 ? Math.floor(m / 60) + " ชม." + (m % 60 ? " " + (m % 60) + " นาที" : "") : Math.floor(m / 1440) + " วัน" + (Math.floor(m % 1440 / 60) ? " " + Math.floor(m % 1440 / 60) + " ชม." : ""); };
const hm = (t) => new Date(t).toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" });
const nowT = () => data.now;      // the server's clock, so a wrong computer clock does not matter
let regBy = new Map();
export const nameOf = (d) => X.st.nameOf(d.s) || (regBy.get(d.s) || {}).name || d.nm || d.m || "เครื่อง";
const full = (d) => nameOf(d) + " · " + d.s.slice(-6);
const apName = (b) => { if (!b) return "-"; const m = X.trkAp(b); return m ? m.ap.name : "AP " + b.slice(-8); };
const zoneOf = (b) => { const m = b && X.trkAp(b); return m ? X.trkZ(m.ap.zone) : null; };
const batt = (d) => (d.b == null ? "-" : d.b + "%" + (d.c ? " · ⚡ชาร์จ" : d.c === 0 ? " · ไม่ชาร์จ" : ""));
const appLabel = (p) => (X.appName(p) ? X.appName(p) + " (" + p + ")" : p);
/** it takes the call but nothing was read from it for a while: another computer is on it, or it is stuck in a session that broke off */
export const mute = (d, now) => !!d.up && d.st !== "unk" && d.at > 0 && now - d.at > 15 * 60000;
/** what the main computer says about a device NOW: true / false, or null = not known (it is off or silent, or its last report could not be fetched) */
export const seesNow = (s) => { const d = data && !data.silent && !err && data.devs.find((x) => x.s === s); return !d || d.st === "unk" || mute(d, data.now) ? null : !!d.up; };
/** the main computer cannot reach it, and only a cable brings it back ("ref": wireless port closed, "key": the device does not know the hub's key), "" = neither */
export const needsCable = (s) => { const d = data && !data.silent && !err && data.devs.find((x) => x.s === s); return d && !d.up && (d.e === "ref" || d.e === "key") ? d.e : ""; };
/** is the main computer at work and does it look after this device? (whatever it says about it) */
export const watches = (s) => !!data && !data.silent && !err && data.devs.some((x) => x.s === s);
/** a guess only, and the page says so */
function hint(d) {
  if (mute(d, nowT())) return `อ่านค่าไม่ได้มา ${dur(nowT() - d.at)} · มีคอมอื่นใช้อยู่ หรือสายค้าง (ปิดเปิด USB debugging ที่เครื่อง)`;
  if (d.up) return d.fl ? `หลุดแล้วกลับ ${d.fl} ครั้งใน 1 ชม.` : "";
  if (d.e === "ref") return "โหมดไร้สายปิด · มักเกิดหลังรีสตาร์ตหรือถอดแบต · เสียบสายเชื่อมใหม่";
  if (d.e === "key") return "เครื่องยังไม่รู้จักกุญแจของฮับ · เสียบสายเชื่อมใหม่";
  if (d.b != null && d.b <= 10 && !d.c) return "น่าจะแบตหมด";
  const z = zoneOf(d.a);
  return z && z.door ? "อาจออกไปกับรถ" : d.e === "off" ? "ปิดเครื่องหรืออยู่นอกสัญญาณ" : "";
}
const ST = { ok: ["ต่ออยู่", "g"], flap: ["ติดๆดับๆ", "y"], lost: ["ต่อไม่ได้", "r"], unk: ["ไม่รู้ (ตัวกลางเงียบ)", "m"] };
const WARN = { low: "🪫 แบตต่ำ", hot: "🌡 ร้อน", full: "💾 พื้นที่น้อย" };
const pill = (d) => mute(d, nowT()) ? X.el("span", { class: "mpill y", text: "เจอแต่ไม่ตอบ" }) : X.el("span", { class: "mpill " + ST[d.st][1], text: d.st === "flap" && !d.up ? "เพิ่งหลุด" : ST[d.st][0] });

/* ---------- the bar on top of the pages ---------- */
// Kept on this computer only: barMin = the bars made small, barSeen = what was closed with ✕ (one word per drop, so a device that drops afterwards shows up again)
const boots = [];        // devices that had been off and were read again: { s, why, at }, newest first
/** app.js read from the device why it was off: said on top of every page until it is closed */
export function sayOff(s, why, at) {
  const i = boots.findIndex((x) => x.s === s); if (i >= 0) boots.splice(i, 1);
  boots.unshift({ s, why, at }); boots.length = Math.min(boots.length, 20); if (X) bars();
}
/** the main computer has it on its list of devices that are gone */
export const isGone = (s) => { const d = data && data.devs.find((x) => x.s === s); return !!d && !d.up; };
function bars() {
  const el = X.el, out = [], pills = [], min = X.st.load("barMin", []), seen = new Set(X.st.load("barSeen", []));
  const small = (k, on) => () => { X.st.save("barMin", on ? [...min, k] : min.filter((x) => x !== k)); bars(); };
  const closed = (keys) => () => { X.st.save("barSeen", [...seen, ...keys].slice(-400)); bars(); };
  /** k = which bar, c = colour, list = with the button to the list of lost devices */
  const bar = (k, c, head, text, close, list) => {
    if (min.includes(k)) return pills.push(() => el("button", { class: "mbp " + c, title: "กดเพื่อกางกลับ", onclick: small(k, false) }, el("i"), head + " ▾"));
    out.push(() => el("div", { class: "malert " + c }, el("i"), el("b", { text: head }), el("span", { text }), el("div", { class: "mbx" },
      list ? el("button", { text: "ดูรายชื่อ ›", onclick: () => { ui.filt = "lost"; X.openPane(); } }) : "",
      el("button", { class: "mn", text: "▴ ย่อ", title: "ย่อเป็นป้ายเล็ก", onclick: small(k, true) }), el("button", { class: "x", text: "✕", title: "ปิด · มีเรื่องใหม่จะขึ้นอีก", "aria-label": "ปิดแถบนี้", onclick: close }))));
  };
  if (boots.length) {
    const when = (t) => (new Date(t).toDateString() === new Date().toDateString() ? hm(t) + " น." : X.fmtTime(t)), nm = (x) => X.st.nameOf(x.s) || x.s.slice(-6), n = boots.length;
    bar("boot", "c", n > 1 ? `${n} เครื่องดับแล้วเปิดใหม่` : `${nm(boots[0])} ดับครั้งล่าสุด: ${boots[0].why}`,
      n > 1 ? boots.slice(0, 4).map((x) => `${nm(x)}: ${x.why} (${when(x.at)})`).join(" · ") + (n > 4 ? ` · อีก ${n - 4} เครื่อง (ดูใน Log)` : "") : "เปิดกลับมา " + when(boots[0].at),
      () => { boots.length = 0; bars(); });
  }
  if (data && data.at) {
    const lost = data.devs.filter((d) => d.st === "lost" && !X.linked(d.s))   /* connected to this very page: not gone */
     .sort((a, b) => b.t - a.t);
    const names = (l) => l.slice(0, 4).map((d) => (nameOf(d) === d.m ? full(d) : nameOf(d)) + " " + dur(nowT() - d.t)).join(" · ") + (l.length > 4 ? ` · อีก ${l.length - 4} เครื่อง` : "");
    const need = lost.filter((d) => d.e === "ref" || d.e === "key"), rest = lost.filter((d) => !need.includes(d)), was = data.silent ? data.devs.filter((d) => !d.up).sort((a, b) => b.t - a.t) : [];
    if (data.silent) { const k = "quiet:" + data.at; if (!seen.has(k)) bar("quiet", "y", "ตัวกลางเงียบมา " + dur(data.quiet), "เลยยังไม่รู้สถานะเครื่อง · ไปดูที่คอมตัวกลาง" + (was.length ? ` · ก่อนเงียบมี ${was.length} เครื่องหลุดอยู่: ` + names(was) : ""), closed([k]), was.length > 0); }
    else for (const [k, l, t] of [["need", need, "ต้องเสียบสายเชื่อมใหม่"], ["rest", rest, "หลุดไป ยังไม่กลับมา"]]) {
      const key = (d) => [k, d.s, d.t].join(":"), fresh = l.filter((d) => !seen.has(key(d))), old = l.length - fresh.length;
      if (fresh.length) bar(k, "r", `${fresh.length} เครื่อง${t}`, names(fresh) + (old ? ` · ไม่นับ ${old} เครื่องที่กดปิดไปแล้ว` : ""), closed(fresh.map(key)), true);
    }
    const f = "full:" + new Date(nowT()).toDateString();
    if (data.full && !seen.has(f)) bar("full", "y", "วันนี้หยุดจดประวัติชั่วคราว", "ข้อมูลเยอะเกินโควตาที่กันไว้ · สถานะยังอัปเดต · เริ่มจดใหม่ 07:00 น.", closed([f]));
  }
  document.querySelectorAll(".monbar").forEach((b) => b.replaceChildren(...(pills.length ? [el("div", { class: "mbps" }, ...pills.map((f) => f()))] : []), ...out.map((f) => f())));
}

/* ---------- the tab ---------- */
const FILT = [["all", "ทั้งหมด", () => true], ["ok", "ต่ออยู่", (d) => d.up && d.st !== "unk"], ["lost", "ต่อไม่ได้นาน", (d) => d.st === "lost" || (d.st === "unk" && !d.up)], ["flap", "ติดๆดับๆ", (d) => d.st === "flap"],
  ["low", "🪫 แบตต่ำ", (d) => d.w.includes("low")], ["hot", "🌡 ร้อน", (d) => d.w.includes("hot")], ["full", "💾 พื้นที่น้อย", (d) => d.w.includes("full")], ["app", "🆕 แอปแปลก", (d) => d.od.length > 0]];
function draw() {
  if (data) regBy = new Map(X.registryRows().map((r) => [r.serial, r]));
  bars();
  drawSet();
  if (!$("monPane") || $("monPane").hidden) return;
  const el = X.el;
  $("monMsg").textContent = err ? "โหลดไม่ได้: " + err : !data ? "กำลังโหลด…" : !data.at ? "ยังไม่มีข้อมูล: ต้องตั้งตัวกลางที่คอมประจำก่อน" + (owner() ? " (วิธีอยู่ที่เมนู ตั้งค่า)" : " (ให้เจ้าของตั้ง)") : "ข้อมูลล่าสุด " + hm(data.at) + " · อัปเดตเองทุก 20 วินาที · \"ต่อไม่ได้\" = ADB ผ่าน Wi-Fi ต่อไม่ติด ไม่ได้แปลว่าเครื่องดับเสมอไป";
  if (!data) return;
  const D = data.devs;
  $("monChips").replaceChildren(...FILT.map(([k, t, f]) => [k, t, D.filter(f).length]).filter(([k, , n]) => n || ["all", "ok", "lost", "flap"].includes(k) || k === ui.filt)
    .map(([k, t, n]) => el("button", { class: (ui.filt === k ? "on " : "") + (k === "lost" && n ? "r" : k !== "all" && k !== "ok" && n ? "y" : ""), onclick: () => { ui.filt = k; draw(); } }, t + " ", el("b", { text: String(n) }))));
  const f = FILT.find((x) => x[0] === ui.filt)[2], q = ui.q.trim().toLowerCase(), ord = { lost: 0, flap: 1, unk: 2, ok: 3 };
  const rows = D.filter(f).filter((d) => !q || [nameOf(d), d.s, d.m, apName(d.a)].join(" ").toLowerCase().includes(q))
    .sort((a, b) => ord[a.st] - ord[b.st] || (a.up ? nameOf(a).localeCompare(nameOf(b), "th", { numeric: true }) : a.t - b.t));
  $("monTb").replaceChildren(...(rows.length ? rows.map((d) => el("tr", { class: d.s === ui.serial ? "on" : "", onclick: () => pick(d.s) },
    el("td", {}, el("b", { text: full(d) }), X.el("div", { class: "tnote", text: nameOf(d) === d.m ? "" : d.m })), el("td", {}, pill(d)), el("td", { text: d.up ? "—" : dur(nowT() - d.t) }), el("td", { text: batt(d) }), el("td", { text: apName(d.a) }),
    el("td", { text: [hint(d), ...d.w.map((k) => WARN[k]), d.od.length ? "🆕 แอปแปลก " + d.od.length : ""].filter(Boolean).join(" · ") })))
    : [el("tr", {}, el("td", { colspan: "6", class: "tnote", text: D.length ? "ไม่มีเครื่องในกลุ่มนี้" : "ยังไม่มีเครื่อง" }))]));
  drawDev();
}
/** the owner's settings page (menu ตั้งค่า) */
function drawSet() {
  if (!data || !owner() || !document.body.classList.contains("mode-set")) return;
  drawCfg(); drawTg(); drawApps(); drawSetup();
}
export function paneOpen() { draw(); load(); }
/** open the history of one device (from the Wi-Fi page, the Tracker map or the table) */
export function pick(serial) { ui.serial = serial; ui.evs = []; ui.more = false; draw(); hist(false); $("monDev").scrollIntoView({ block: "nearest", behavior: "smooth" }); }

async function hist(older) {
  const s = ui.serial, my = ++ui.seq, last = ui.evs[ui.evs.length - 1]; histAt = Date.now();
  const u = "/api/mon/hist?serial=" + encodeURIComponent(s) + (older && last ? "&before=" + last.at : "");
  try {
    const { l, miss } = await X.auth.apiGet(u);
    if (my !== ui.seq) return;
    if (miss && !ui.miss) X.log("⚠️ อ่านประวัติจาก Supabase ไม่ได้ตอนนี้ · ที่เห็นยังไม่ครบ");
    ui.miss = miss;
    if (!older && ui.evs.length > 200) { const top = l.filter((x) => x.at > ui.evs[0].at); ui.evs = [...top, ...ui.evs]; }   // older pages are open: keep them
    else { ui.evs = older ? [...ui.evs, ...l] : l; ui.more = l.length === 200; }
    // times without any data (the bridge was off) belong to every device
    const from = ui.evs.length ? ui.evs[ui.evs.length - 1].at : 0;
    const g = await X.auth.apiGet("/api/mon/hist?serial=&since=" + from);
    if (my !== ui.seq) return;
    ui.gaps = g.l;
  } catch (e) { X.log("โหลดประวัติไม่ได้: " + e.message); }
  drawDev();
}
function line(e, d, first) {
  const v = e.v || {}, b = v.b != null ? " · แบต " + v.b + "%" : "";
  switch (e.k) {
    case "new": return ["", "🆔 เริ่มเก็บประวัติเครื่องนี้"];
    case "down": return first && !d.up ? ["bad", "ต่อไม่ได้ ผ่านมา " + dur(nowT() - e.at), [v.b != null ? "แบตตอนนั้น " + v.b + "%" : "", v.a ? "อยู่ " + apName(v.a) : "", v.r != null ? "สัญญาณ " + v.r : "", hint(d) && hint(d) + " (เดา)"].filter(Boolean).join(" · ")] : ["bad", "ต่อไม่ได้" + b, [v.a ? "อยู่ " + apName(v.a) : "", v.r != null ? "สัญญาณ " + v.r : ""].filter(Boolean).join(" · ")];
    case "up": return ["ok", "🟢 กลับมาแล้ว (หายไป " + dur(v.ms) + ")"];
    case "boot": return ["ok", "🔄 เครื่องเปิดใหม่ (รีสตาร์ต)"];
    case "ap": return apName(v.a) === apName(v.b) ? null : ["", "📍 ย้าย " + apName(v.a) + " → " + apName(v.b)];   // the same box on another radio is not a move
    case "chg": return ["", "⚡ เริ่มชาร์จ" + b];
    case "unchg": return ["", "🔌 เลิกชาร์จ" + b];
    case "low": return ["warn", "🪫 แบตต่ำ " + v.b + "% และไม่ได้ชาร์จ"];
    case "hot": return ["warn", "🌡 เครื่องร้อน " + v.h + "°C"];
    case "pwr": return ["warn", "🚨 มีคนกดปุ่มพาวเวอร์ค้าง"];
    case "shut": return ["bad", "⏻ " + (MENU[v.r] || "ถูกปิดเครื่อง")];
    case "why": { const w = whyLine(v.r); return [w[0], "🔎 " + w[1]]; }
    case "del": return ["", "🗑 ลบไฟล์ " + (v.n || 0).toLocaleString() + " ไฟล์", v.by ? "โดย " + v.by : ""];
    case "ilout": return ["ok", "🔓 ออก iLauncher แล้ว", v.by ? "โดย " + v.by : ""];
    case "ilin": return ["", "🔒 กลับเข้า iLauncher แล้ว", v.by ? "โดย " + v.by : ""];
    case "lock": return ["", "🔒 ล็อกออกงาน", v.by ? "โดย " + v.by : ""];
    case "unlock": return ["", "🔓 ปลดล็อกออกงาน", v.by ? "โดย " + v.by : ""];
    case "full": return ["warn", "💾 พื้นที่ว่างเหลือ " + v.f + "%"];
    case "app": return ["warn", "🆕 พบแอปนอกรายการอนุญาต", (v.p || []).map(appLabel).join(", ")];
    case "gap": return ["mut", "ตัวกลางเงียบ " + dur(v.ms) + " ก่อนหน้านี้ (ช่วงนั้นไม่มีข้อมูล)"];
    default: return ["", e.k];
  }
}
/** one event in words, for the card on the wireless page */
export const evLine = (e, s) => { const d = data && data.devs.find((x) => x.s === s); return line(e, d || { up: 1 }, false); };
function drawDev() {
  const el = X.el, box = $("monDev"), d = data && data.devs.find((x) => x.s === ui.serial);
  if (!d) return fill(box, el("h3", { text: "🕒 ประวัติรายเครื่อง" }), el("div", { class: "tnote", text: "กดเครื่องในตารางด้านบน เพื่อดูว่าไปไหนมา ชาร์จเมื่อไหร่ หลุดตอนไหน" }));
  const kv = (k, v) => el("div", {}, el("small", { text: k }), v);
  const all = [...ui.evs, ...(ui.gaps || [])].sort((a, b) => b.at - a.at), firstDown = ui.evs.find((e) => e.k === "down");
  const kids = []; let day = "";
  for (const e of all) {
    let l = line(e, d, e === firstDown); if (!l) continue;
    const off = e.k === "down" && offWhy(ui.evs, ui.evs.indexOf(e), !!d.u); if (off) l = [off.k === "off" ? "bad" : "warn", (off.k === "off" ? "⏻ " : "📶 ") + off.t, [off.sec ? `กดปุ่มก่อนดับ ${off.sec} วินาที` : "", l[1], l[2]].filter(Boolean).join(" · ")];
    const dd = new Date(e.at).toLocaleDateString("th-TH", { weekday: "short", day: "numeric", month: "short" });
    if (dd !== day) kids.push(el("div", { class: "mday", text: (day = dd) }));
    kids.push(el("div", { class: "mev " + l[0] }, el("time", { text: hm(e.at) }), el("div", {}, l[1], l[2] ? el("small", { text: l[2] }) : null)));
  }
  fill(box, el("h3", {}, full(d) + " ", pill(d), d.up ? null : el("small", { text: "มา " + dur(nowT() - d.t) })),
    el("div", { class: "mkv" }, kv("แบต", batt(d)), kv("อุณหภูมิ", d.h == null ? "-" : d.h + "°C"), kv("AP ล่าสุด", apName(d.a)), kv("เปิดเครื่องมา", d.u ? (d.up ? "" : "ก่อนหลุด ") + dur((d.up ? nowT() : d.t) - d.u) : "-"), kv("พื้นที่ว่าง", d.f == null ? "-" : d.f + "%"), kv("แอปหน้าจอ", d.g ? X.appName(d.g) || d.g : "-")),
    ...d.od.map((p) => el("div", { class: "mapp" }, el("span", { text: "🆕 " + appLabel(p) }), ...appBtns(p))),
    d.cap ? el("div", { class: "tnote", text: "วันนี้เครื่องนี้มีเหตุการณ์เยอะเกินเพดาน หยุดจดถึงพรุ่งนี้ 07:00 น. (สถานะด้านบนยังอัปเดต)" }) : null,
    el("div", { class: "mtl" }, ...(kids.length ? kids : [el("div", { class: "tnote", text: "ยังไม่มีเหตุการณ์" })])),
    el("div", { class: "mrow" }, ui.more ? el("button", { text: "ดูเก่ากว่านี้", onclick: () => hist(true) }) : null,
      owner() && !d.up ? el("button", { text: "🗑 เลิกเฝ้าเครื่องนี้", onclick: () => forget(d) }) : null),
    miniMap(d));
}
/** today's way through the hub, zone to zone; a click opens the big map */
function miniMap(d) {
  const M = X.trkMapNow(), start = new Date().setHours(0, 0, 0, 0), N = "http://www.w3.org/2000/svg";
  const moves = ui.evs.filter((e) => e.k === "ap" && e.at >= start).reverse(), zs = [];
  for (const b of [...(moves.length ? [moves[0].v.a] : []), ...moves.map((e) => e.v.b), d.a]) { const z = zoneOf(b); if (z && (!zs.length || zs[zs.length - 1].n !== z.n)) zs.push(z); }
  if (!zs.length) return X.el("div", { class: "mmap0", text: "🗺 ยังไม่รู้โซนของเครื่องนี้ (ไม่มี AP นี้ในตาราง โซน / AP)" });
  const s = document.createElementNS(N, "svg"); s.setAttribute("viewBox", "0 0 462 346"); s.setAttribute("class", "mmap");
  const add = (t, a, txt) => { const e = document.createElementNS(N, t); for (const [k, v] of Object.entries(a)) e.setAttribute(k, v); if (txt) e.textContent = txt; s.append(e); };
  const last = zs[zs.length - 1], cx = (z) => (z.x + z.w / 2) * 4.62, cy = (z) => (z.y + z.h / 2) * 3.46;
  for (const z of M.zones) add("rect", { x: z.x * 4.62, y: z.y * 3.46, width: z.w * 4.62, height: z.h * 3.46, rx: 5, class: z.n === last.n ? "on" : "" });
  add("polyline", { points: zs.map((z) => cx(z) + "," + cy(z)).join(" ") });
  add("circle", { cx: cx(last), cy: cy(last), r: 7 });
  s.addEventListener("click", () => X.trkSelect(d.s));
  return X.el("div", { class: "mmapw" }, X.el("small", { text: "🗺 เส้นทางวันนี้ · " + zs.slice(-6).map((z) => X.zoneName(z)).join(" → ") + " · กดเพื่อเปิดแผนที่ใหญ่" }), s);
}

/* ---------- why do they drop (owner): the last 7 days, asked for only when pressed ---------- */
async function drops() {
  const el = X.el, box = $("monDiag"), btn = $("monDiagGo"); btn.disabled = true;
  try {
    const r = await X.auth.apiGet("/api/mon/diag"), g = diagnose(r.l, r.now), by = new Map(monDevs().map((d) => [d.s, d])), nm = (s) => (by.has(s) ? full(by.get(s)) : s);
    const list = (h, l) => el("div", { class: "mdg" }, el("h4", { text: h }), ...(l.length ? l : [el("div", { class: "tnote", text: "ยังไม่มี" })]));
    const row = (n, t, sub) => el("div", { class: "mapp" }, el("b", { text: n + " ครั้ง" }), el("span", {}, t, sub ? el("small", { text: " " + sub }) : ""));
    fill(box, el("div", { class: "tnote", text: `7 วันล่าสุด · หลุด ${g.drops.length} ครั้ง · สาเหตุเป็นการเดาจากข้อมูลที่จดไว้` + (r.l.length >= 6000 ? " · ข้อมูลเยอะ แสดงเฉพาะช่วงล่าสุด" : "") }),
      list("น่าจะเพราะอะไร", Object.entries(g.by).map(([k, n]) => row(n, CAUSES[k][0], CAUSES[k][1]))),
      list("เครื่องที่หลุดบ่อย", g.devs.slice(0, 10).map((d) => row(d.n, nm(d.s), "ส่วนใหญ่: " + CAUSES[d.top][0]))),
      list("AP ที่หลุดบ่อย", g.aps.slice(0, 8).map(([a, n]) => row(n, apName(a)))),
      list("เครื่องบอกเอง (เฉพาะที่คอมนี้เห็น)", Object.entries(X.dropNotes().reduce((a, x) => ((a[x.why] = (a[x.why] || 0) + 1), a), {})).sort((a, b) => b[1] - a[1]).map(([t, n]) => row(n, t))),
      el("div", { class: "mrow" }, el("button", { id: "monDiagFile", text: "⬇ โหลดไฟล์อาการ (ส่งให้ Claude วิเคราะห์)", onclick: () => X.download(diagFile(g, nm), "idata-drops-" + new Date(r.now).toLocaleDateString("sv") + ".csv", "text/csv") })),
      el("div", { class: "tnote", text: "ในไฟล์มีชื่อเครื่อง เลขเครื่อง และ AP · ไม่มีรหัสผ่านหรือกุญแจ" }));
  } catch (e) { fill(box, el("div", { class: "tnote", text: "โหลดไม่ได้: " + e.message })); }
  btn.disabled = false;
}
/** one line per drop; a name starting with = + - @ would run as a formula in Excel */
function diagFile(g, nm) {
  const q = (v) => { const t = String(v ?? ""); return '"' + (typeof v !== "number" && /^[=+\-@\t\r]/.test(t) ? "'" : "") + t.replace(/"/g, '""') + '"'; };
  return "\ufeff" + [["time", "device", "serial", "gone_min", "back", "cause", "ap_before", "ap_after", "rssi", "battery", "charging", "app", "link", "reach"],
    ...g.drops.map((d) => [new Date(d.at).toLocaleString("sv"), nm(d.s), d.s, Math.round(d.ms / 6000) / 10, d.back ? 1 : 0, d.why, d.a ? apName(d.a) : "", d.a2 ? apName(d.a2) : "", d.r, d.b, d.c, d.g, d.y, d.e]),
    [], ["back_at", "device", "serial", "gone_min", "device_says", "screen", "wifi_cuts", "reason", "own", "others_dropped", "raw"],
    ...X.dropNotes().map((x) => [new Date(x.t).toLocaleString("sv"), nm(x.s), x.s, Math.round(x.ms / 6000) / 10, x.k, x.screen, x.n, x.reason, x.own ? 1 : 0, x.many, x.raw])].map((r) => r.map(q).join(",")).join("\r\n");
}

/* ---------- owner's actions ---------- */
async function act(fn, done) { try { await fn(); if (done) X.log(done); await load(); } catch (e) { X.log("ไม่สำเร็จ: " + e.message); $("monMsg").textContent = "ไม่สำเร็จ: " + e.message; } }
async function forget(d) {
  if (!(await X.confirmBox(`เลิกเฝ้า ${full(d)}?\nประวัติของเครื่องนี้จะถูกลบ และไม่ขึ้นแดงอีก · ถ้าเครื่องกลับมาต่อ จะเริ่มเก็บใหม่เอง`))) return;
  await act(() => X.auth.apiDel("/api/mon?serial=" + encodeURIComponent(d.s)), "เลิกเฝ้า " + full(d) + " แล้ว");
}
function appBtns(p) {
  if (!owner()) return [];
  const gone = () => data.devs.forEach((d) => (d.od = d.od.filter((x) => x !== p)));
  return [X.el("button", { text: "✅ อนุญาตแอปนี้", onclick: () => act(async () => { await X.auth.apiPost("/api/mon/allow", { pkg: p }); }, "อนุญาต " + p + " แล้ว (มีผลใน 1 นาที)").then(() => { gone(); draw(); }) }),
    X.el("button", { class: "r", text: "⛔ ห้ามแอปนี้", onclick: () => act(async () => { await X.auth.apiPost("/api/mon/ban", { pkg: p }); X.ban(p); }, "เพิ่ม " + p + " ในแอปต้องห้ามแล้ว · ถอนออกได้ที่หน้า แอป") })];
}
const CF = [["lost", "ถือว่า \"ต่อไม่ได้นาน\" เมื่อเกิน", "นาที"], ["silent", "ถือว่าตัวกลางเงียบเมื่อเกิน", "นาที"], ["low", "เตือนแบตต่ำกว่า (และไม่ชาร์จ)", "%"], ["hot", "เตือนเครื่องร้อนตั้งแต่", "°C"], ["full", "เตือนพื้นที่ว่างน้อยกว่า", "%"], ["read", "อ่านเครื่องทุก", "วินาที"], ["keep", "เก็บประวัติ", "วัน"]];
const storeText = (s) => !s.on ? "Cloudflare"
  : s.why === "full" ? `Cloudflare ชั่วคราว · Supabase ถึงเพดาน ${s.cap} MB`
  : s.why === "bad" ? "Cloudflare · SUPA_URL หรือ SUPA_KEY ไม่ถูกต้อง"
  : s.why ? `Cloudflare ชั่วคราว · ติดต่อ Supabase ไม่ได้ (${s.msg || "ไม่ทราบสาเหตุ"})`
  : s.mb == null ? "Supabase · รอข้อมูลชุดแรก" : `Supabase · ใช้ ${s.mb} จาก ${s.cap} MB`;
function drawCfg() {
  const el = X.el, box = $("monCfg"), c = data.cfg;
  if (box.contains(document.activeElement) && document.activeElement.matches("input")) return;       // being edited
  fill(box, el("h3", { text: "⚙️ ตั้งค่าเตือน" }),
    ...CF.map(([k, t, u]) => el("label", {}, t, el("span", {}, el("input", { type: "number", "data-k": k, value: String(c[k]) }), " " + u))),
    el("label", {}, "เตือนเมื่อพบแอปนอกรายการอนุญาต", el("input", { type: "checkbox", "data-k": "app", ...(c.app ? { checked: "" } : {}) })),
    el("label", {}, "Telegram", el("span", { class: "tnote", id: "monTgS", text: tgText(data.tg || {}) })),
    el("label", {}, "เก็บประวัติไว้ที่", el("span", { class: "tnote", id: "monStore", text: storeText(data.store || {}) })),
    el("div", { class: "mrow" }, el("button", { id: "monCfgSave", text: "บันทึก", onclick: () => act(async () => {
      const b = {}; box.querySelectorAll("[data-k]").forEach((i) => (b[i.dataset.k] = i.type === "checkbox" ? i.checked : i.value === "" ? null : Number(i.value)));
      await X.auth.apiPost("/api/mon/cfg", b);
    }, "บันทึกค่าเตือนแล้ว") })));
}
/* ---------- Telegram alerts (worker/telegram.js) ---------- */
const TGK = [["back", "🟢 กลับมาแล้ว"], ["app", "🆕 แอปนอกรายการ"], ["low", "🪫 แบตต่ำ"], ["hot", "🌡 เครื่องร้อน"], ["full", "💾 พื้นที่ใกล้เต็ม"], ["ask", "💬 ตอบคำถามในกลุ่ม"]];
const tgText = (t) => t.err ? "⚠️ " + t.err : t.on ? "เปิด · " + t.chat : t.chat ? "ปิดอยู่" : "ยังไม่ได้ตั้ง";
let tgFound = null;
function drawTg() {
  const el = X.el, box = $("monTg"), t = data.tg || {}, post = (p, b, done) => act(() => X.auth.apiPost("/api/mon/tg" + p, b), done);
  if (t.ready !== "ok") return fill(box, el("details", {}, el("summary", { text: "📨 วิธีเปิดแจ้งเตือน Telegram" }), el("ol", { class: "mtg" },
    ...[t.ready === "bad" ? "⚠️ TG_TOKEN ที่ใส่ไว้ไม่ครบ คัดลอกจาก BotFather ใหม่ทั้งบรรทัด" : null, "ใน Telegram ค้นหา @BotFather พิมพ์ /newbot แล้วตั้งชื่อ จะได้รหัสบอท (ห้ามส่งให้ใคร รวมถึงในแชต)",
      "เปิด Cloudflare › Workers & Pages › idata-tools › Settings › Variables and Secrets › Add · Type เลือก Secret · ชื่อ TG_TOKEN · วางรหัส แล้วกด Deploy", "สร้างกลุ่ม แล้วเชิญบอทเข้ากลุ่ม", "กลับมาหน้านี้แล้วรีเฟรช จะมีปุ่มเลือกกลุ่มให้"].filter(Boolean).map((x) => el("li", { text: x })))));
  const k = () => Object.fromEntries([...box.querySelectorAll("[data-tk]")].map((i) => [i.dataset.tk, i.checked]));
  const find = () => act(async () => { tgFound = await X.auth.apiPost("/api/mon/tg/find", {}); });
  fill(box, el("h3", { text: "📨 แจ้งเตือน Telegram" }),
    t.chat ? null : el("div", { class: "tnote", text: "เชิญบอทเข้ากลุ่มก่อน แล้วกดหากลุ่ม" }),
    ...(t.chat ? TGK.map(([id, n]) => el("label", {}, n, el("input", { type: "checkbox", "data-tk": id, ...(t.k[id] ? { checked: "" } : {}), onchange: () => post("", { on: t.on, k: k() }, "บันทึก Telegram แล้ว") }))) : []),
    t.chat ? el("div", { class: "tnote", text: "เครื่องต่อไม่ได้และตัวกลางเงียบ แจ้งเสมอ · คนในกลุ่มเห็นชื่อและที่อยู่เครื่อง เชิญเฉพาะทีม" }) : null,
    t.ask ? el("div", { class: "tnote", id: "monTgAsk", text: t.ask === "ok" ? `💬 ถามบอท @${t.bot} ได้แล้ว: พิมพ์ / ในกลุ่มแล้วเลือก (all ทั้งหมด · lost ที่หลุด · find ชื่อเครื่อง)` : t.ask === "wait" ? "💬 กำลังเปิดให้ถามบอท ไม่เกิน 1 นาที" : "⚠️ ยังถามบอทไม่ได้: " + t.ask + " · จะลองใหม่เองใน 10 นาที" }) : null,
    tgFound ? el("div", { class: "mrow", id: "monTgL" }, ...(tgFound.l.length ? tgFound.l.map((c) => el("button", { text: "ใช้กลุ่ม " + c.title, onclick: () => { tgFound = null; post("/chat", { id: c.id }, "ตั้งกลุ่ม Telegram แล้ว"); } })) : [el("span", { class: "tnote", text: "ยังไม่เจอกลุ่ม · ดูว่ามีบอท @" + tgFound.bot + " อยู่ในกลุ่มแล้ว จากนั้นพิมพ์ในกลุ่มว่า /start@" + tgFound.bot + " แล้วกดหากลุ่มอีกครั้ง" })])) : null,
    el("div", { class: "mrow" }, el("button", { id: "monTgFind", text: t.chat ? "เปลี่ยนกลุ่ม" : "หากลุ่ม", onclick: find }),
      t.chat ? el("button", { id: "monTgOn", text: t.on ? "ปิดแจ้งเตือน" : "เปิดแจ้งเตือน", onclick: () => post("", { on: !t.on, k: k() }, t.on ? "ปิด Telegram แล้ว" : "เปิด Telegram แล้ว") }) : null,
      t.chat ? el("button", { text: "ส่งทดสอบ", onclick: () => post("/test", {}, "ส่งข้อความทดสอบแล้ว") }) : null));
}
function drawApps() {
  const el = X.el, box = $("monApps"), models = [...new Set(data.devs.map((d) => d.m).filter(Boolean))].sort();
  if (ui.review) return;      // the list is open: a refresh must not wipe the ticks
  if (!models.includes(ui.model)) ui.model = models[0] || "";
  const odd = new Map(); for (const d of data.devs) for (const p of d.od) odd.set(p, [...(odd.get(p) || []), nameOf(d)]);
  fill(box, el("h3", { text: "📦 รายการแอปที่อนุญาต" }),
    el("div", { class: "tnote", text: "ถ่ายแอปที่มีอยู่ตอนนี้เป็นฐาน แยกตามรุ่น · แอปที่โผล่ใหม่หลังจากนั้นจะเตือน" }),
    ...models.map((m) => { const b = data.base[m]; return el("div", { class: "mapp" }, el("span", {}, el("b", { text: m }), el("small", { text: b ? ` ล็อกแล้ว ${b.n} แอป · ${X.fmtTime(b.at)}` : " ยังไม่ล็อก (ยังไม่เตือน)" })), owner() ? el("button", { text: b ? "ถ่ายฐานใหม่" : "ไล่ดูแล้วล็อก", onclick: () => review(m) }) : null); }),
    !models.length ? el("div", { class: "tnote", text: "รอข้อมูลจากตัวกลางก่อน" }) : null,
    odd.size ? el("h3", { style: "margin-top:12px", text: "🆕 แอปนอกรายการ " + odd.size }) : null,
    ...[...odd].map(([p, l]) => el("div", { class: "mapp" }, el("span", {}, appLabel(p), el("small", { text: " " + l.length + " เครื่อง: " + l.slice(0, 4).join(", ") + (l.length > 4 ? " …" : "") })), ...appBtns(p))));
}
async function review(model) {
  const el = X.el, box = $("monApps");
  let r; try { r = await X.auth.apiGet("/api/mon/apps?model=" + encodeURIComponent(model)); } catch (e) { return X.log("โหลดรายการแอปไม่ได้: " + e.message); }
  if (!r.apps.length) { X.log("ยังไม่มีรายการแอปของ " + model + " (ตัวกลางส่งทุก 7 นาที รอสักครู่)"); $("monMsg").textContent = "ยังไม่มีรายการแอปของ " + model + " รอสักครู่"; return; }
  ui.review = model;
  const ban = new Set(X.st.banned()), was = r.base ? new Set([...r.base, ...r.allow]) : null, few = (a) => r.total > 3 && a.n <= 3;
  const rows = r.apps.map((a) => {
    const fresh = was && !was.has(a.p), names = a.s ? a.s.split(",").map((s) => X.st.nameOf(s) || (regBy.get(s) || {}).name || s.slice(-6)).join(", ") : "";
    return el("label", { class: "mrev" + (few(a) || fresh || ban.has(a.p) ? " y" : "") }, el("input", { type: "checkbox", value: a.p, ...(ban.has(a.p) || fresh ? {} : { checked: "" }) }),
      el("span", {}, appLabel(a.p), el("small", { text: ` ${a.n}/${r.total} เครื่อง` + (names ? " · " + names : "") + (ban.has(a.p) ? " · แอปต้องห้าม" : fresh ? " · ไม่อยู่ในฐานเดิม" : few(a) ? " · มีน้อยเครื่อง ดูให้ดี" : "") })));
  });
  const close = () => { ui.review = null; draw(); };
  fill(box, el("h3", { text: `📦 ${model}: ไล่ดูก่อนล็อก (${r.apps.length} แอป จาก ${r.total} เครื่อง)` }),
    el("div", { class: "tnote", text: "เรียงจากแอปที่มีน้อยเครื่องก่อน · เอาติ๊กออก = ไม่อนุญาต (จะขึ้นเตือนที่เครื่องที่มีแอปนั้น)" }),
    el("div", { class: "mrevs" }, ...rows),
    el("div", { class: "mrow" }, el("button", { id: "monLock", text: "🔒 ล็อกเป็นรายการอนุญาต", onclick: () => act(async () => {
      await X.auth.apiPost("/api/mon/base", { model, pk: [...box.querySelectorAll("input:checked")].map((i) => i.value) }); ui.review = null;
    }, "ล็อกรายการแอปของ " + model + " แล้ว") }), el("button", { text: "ยกเลิก", onclick: close })));
}
const b64 = (buf) => { let t = ""; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i += 8192) t += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(t); };
/** the installer with the bridge and a fresh token of its own inside */
async function oneFile() {
  const btn = $("monOne"); btn.disabled = true;
  try {
    const get = async (f) => { const r = await fetch("/wifi/" + f, { cache: "no-store" }); if (!r.ok) throw new Error(f + " " + r.status); return r.arrayBuffer(); };
    const [tpl, mjs, cmd] = await Promise.all(["idata-bridge-setup.cmd", "adb-bridge.mjs", "adb-bridge.cmd"].map(get));
    const { token } = await X.auth.apiPost("/api/mon/key", { name: $("monPc").value });
    X.download(new TextDecoder().decode(tpl).replace("__MJS__", b64(mjs)).replace("__CMD__", b64(cmd)).replace("__TOKEN__", token), "idata-MAIN-setup.cmd", "application/octet-stream");
    X.log("โหลดไฟล์คอมเก็บประวัติแล้ว · ดับเบิลคลิกไฟล์ idata-MAIN-setup.cmd ที่คอมที่จะใช้");
    await drawKeys();
  } catch (e) { X.log("โหลดตัวติดตั้งไม่ได้: " + e.message); }
  btn.disabled = false;
}
export const onMac = /Macintosh/.test(navigator.userAgent) && !(navigator.maxTouchPoints > 1);      // an iPad says Macintosh too
// a file from the browser may not be started by a double click on a Mac, so Terminal runs the newest one downloaded
const MAC_RUN = 'bash "$(ls -t ~/Downloads/idata-MAC-setup*.sh | head -1)"';
/** the installer for a computer that only gives orders over Wi-Fi: no history, no token inside, so anybody logged in may take it */
export async function secondPc() {
  try {
    const get = async (f) => { const r = await fetch("/wifi/" + f, { cache: "no-store" }); if (!r.ok) throw new Error(f + " " + r.status); return r.arrayBuffer(); };
    if (onMac) {
      const [sh, mjs] = await Promise.all(["idata-bridge-setup-mac.sh", "adb-bridge.mjs"].map(get));
      X.download(new TextDecoder().decode(sh).replace("__MJS__", b64(mjs)), "idata-MAC-setup.sh", "application/octet-stream");
      const copied = await navigator.clipboard.writeText(MAC_RUN).then(() => true, () => false);
      X.log("โหลดไฟล์สำหรับ Mac แล้ว · วางคำสั่งนี้ใน Terminal: " + MAC_RUN);
      await X.confirmBox(`🍎 โหลดไฟล์สำหรับ Mac แล้ว เหลืออีก 3 ขั้น\n\n1. กด Cmd + Space พิมพ์ Terminal แล้วกด Enter\n2. ${copied ? "กด Cmd + V วางคำสั่ง (คัดลอกให้แล้ว)" : "คัดลอกคำสั่งข้างล่างไปวาง"} แล้วกด Enter\n3. ถ้า Mac ถามสิทธิ์โฟลเดอร์ Downloads ให้กด Allow · รอจนขึ้นว่า "เสร็จแล้ว"\n\n${MAC_RUN}`, "", { info: true });
      return;
    }
    const [tpl, mjs, cmd] = await Promise.all(["idata-bridge-setup.cmd", "adb-bridge.mjs", "adb-bridge.cmd"].map(get));
    X.download(new TextDecoder().decode(tpl).replace("__MJS__", b64(mjs)).replace("__CMD__", b64(cmd)).replace("__TOKEN__", "none"), "idata-NORMAL-setup.cmd", "application/octet-stream");
    X.log("โหลดไฟล์คอมทั่วไปแล้ว · ดับเบิลคลิกไฟล์ idata-NORMAL-setup.cmd รอจนขึ้นว่า เสร็จแล้ว");
  } catch (e) { X.log("โหลดตัวติดตั้งไม่ได้: " + e.message); }
}
async function drawKeys() {
  const el = X.el, box = $("monKeys"); if (!box) return;
  let l; try { l = await X.auth.apiGet("/api/mon/key"); } catch (e) { return; }
  fill(box, l.length ? el("div", { class: "tnote", text: "คอมที่เก็บประวัติได้ · ทำงานทีละเครื่อง ที่เหลือเป็นสำรอง · คอมหลักที่เลือกไว้เปิดเมื่อไหร่ จะกลับมาเก็บเองเสมอ" }) : el("div", { class: "tnote", text: "ยังไม่มีคอมเก็บประวัติ · โหลดไฟล์ในข้อ 1 ก่อน แล้วชื่อคอมจะขึ้นตรงนี้ให้กดเลือก" }), ...l.map((k) => el("div", { class: "mapp" },
    el("span", {}, el("b", { text: k.name }), k.main ? el("em", { class: "mpc", text: "คอมหลัก" }) : null, k.on ? el("em", { class: "mpc on", text: "กำลังเก็บประวัติ" }) : null, " ", el("small", { text: !k.at ? "" : new Date(k.at).toLocaleString("th-TH", { dateStyle: "short", timeStyle: "short" }) + " · " + k.by })),
    k.main ? null : el("button", { "data-main": k.id, text: "ตั้งเป็นคอมหลัก", onclick: async () => { await act(() => X.auth.apiPost("/api/mon/main", { id: k.id }), k.name + " เป็นคอมหลักแล้ว · ถ้าเปิดอยู่ จะเริ่มเก็บแทนใน 1-2 นาที"); drawKeys(); } }),
    k.id === "token" ? null : el("button", { class: "r", "data-del": k.id, text: "ยกเลิก", onclick: async () => {
      if (!(await X.confirmBox(`ยกเลิก ${k.name}?\nตัวกลางที่คอมนั้นจะส่งข้อมูลไม่ได้อีก จนกว่าจะโหลดตัวติดตั้งใหม่`))) return;
      await act(() => X.auth.apiDel("/api/mon/key?id=" + k.id), "ยกเลิก " + k.name + " แล้ว"); drawKeys();
    } }))));
}
function drawSetup() {
  const el = X.el, box = $("monSetup");
  if (box.childElementCount) return;
  const step = (n, ...t) => el("div", { class: "mstep" }, el("b", { text: n }), el("div", {}, ...t));
  const kind = (cls, t, tag, does, ...k) => el("div", { class: "pck " + cls }, el("h4", {}, t, el("em", { class: "mpc" + (cls === "a" ? "" : " on"), text: tag })), ...does.map(([y, x]) => el("div", { class: "pcl" + (y ? "" : " no"), text: (y ? "✅ " : "✖ ") + x })), el("div", { class: "mstep" }, ...k));
  const fold = el("div", {}, el("h3", { text: "💻 1. โหลดโปรแกรมให้แต่ละคอม (เลือกอย่างใดอย่างหนึ่ง)" }),
    el("div", { class: "pcks" },
      kind("a", "คอมเก็บประวัติ", "คอมหลัก + สำรอง", [[1, "เก็บประวัติและสถานะ เปิดค้างไว้ตลอด"], [1, "สั่งงานไร้สายได้"]],
        el("input", { id: "monPc", maxlength: "40", placeholder: "ตั้งชื่อคอม เช่น คอมหลัก" }), el("button", { id: "monOne", text: "⬇ โหลดไฟล์คอมเก็บประวัติ", onclick: oneFile }), el("small", { text: "ใช้กับ Windows เท่านั้น · ได้ไฟล์ idata-MAIN-setup.cmd · โหลดใหม่ทุกครั้งที่ลงคอมใหม่ · มีรหัสลับ ห้ามส่งต่อ" })),
      kind("b", "คอมทั่วไป", "คอมที่เหลือ", [[1, "สั่งงานไร้สายได้"], [0, "ไม่เก็บประวัติ"]],
        el("button", { id: "monTwo", text: "⬇ โหลดไฟล์คอมทั่วไป", onclick: secondPc }), el("small", { text: "ได้ไฟล์ idata-NORMAL-setup.cmd · ใช้ไฟล์เดียวกันได้ทุกคอม Windows · Mac ให้เปิดเว็บที่ Mac แล้วกดปุ่มนี้ จะได้ไฟล์ของ Mac · โหลดจากหน้าไร้สายก็ได้ เป็นไฟล์เดียวกัน" }))),
    el("div", { class: "tnote", text: "ดับเบิลคลิกไฟล์ที่โหลดมา รอจนขึ้นว่า \"เสร็จแล้ว\" · คอมเก็บประวัติให้ตอบ Y ตอนถามว่าให้เปิดเองไหม และตั้งคอมไม่ให้หลับ" }),
    el("h3", { style: "margin-top:18px", text: "⭐ 2. เลือกว่าเครื่องไหนเป็นคอมหลัก" }),
    el("div", { id: "monKeys" }),
    el("details", { id: "monManual" }, el("summary", { text: "ตั้งเองทีละไฟล์ (ถ้าตัวติดตั้งใช้ไม่ได้)" }),
      step("1", el("button", { id: "monTok", text: "⬇ สร้างไฟล์ adb-bridge.token", onclick: () => {
        const t = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");
        X.download(t, "adb-bridge.token", "application/octet-stream");
      } }), el("small", { text: "กุญแจลับ ห้ามส่งในแชต · กดสร้างใหม่ได้ถ้ารั่ว (ต้องทำข้อ 2-3 ใหม่)" })),
      step("2", "เปิดไฟล์ด้วย Notepad คัดลอกข้อความ ไปวางที่ Cloudflare › Workers & Pages › idata-tools › Settings › Variables and Secrets › Add › ชนิด Secret · ชื่อ ", el("code", { text: "MON_TOKEN" }), " แล้วกด Deploy"),
      step("3", "วางไฟล์ token ในโฟลเดอร์ platform-tools ข้างตัวกลาง และโหลดตัวกลางตัวใหม่ทับของเดิม: ", el("a", { href: "/wifi/adb-bridge.mjs", download: "", text: "adb-bridge.mjs" }), " · ", el("a", { href: "/wifi/adb-bridge.cmd", download: "", text: "adb-bridge.cmd" })),
      step("4", "ดับเบิลคลิก adb-bridge.cmd เปิดค้างไว้ตลอด (ตั้งคอมไม่ให้หลับ) · ประมาณ 2 นาที เครื่องจะขึ้นในหน้านี้")),
    step("+", "เก็บประวัติที่ Supabase: รัน scripts/supabase-history.sql ในโปรเจกต์ แล้วใส่ Secret 2 ตัวใน Cloudflare ที่เดียวกับข้อ 2: ", el("code", { text: "SUPA_URL" }), " (Project URL) และ ", el("code", { text: "SUPA_KEY" }), " (Secret key ห้ามส่งในแชต) · ไม่ใส่ = เก็บที่ Cloudflare"),
    el("div", { class: "tnote", text: "เปิดเว็บและล็อกอินที่คอมนี้ 1 ครั้ง เพื่อให้ตัวกลางได้กุญแจกลาง · คอมรีสตาร์ต หน้าเว็บจะเปิดขึ้นมาเองให้ · คอมหลัก 1 เครื่อง สำรองอีก 1 เครื่องก็พอ" }));
  fill(box, fold); drawKeys();
}
