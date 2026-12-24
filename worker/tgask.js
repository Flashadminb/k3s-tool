/*! IDATA TOOLS · created by THANAWAT PHUTTARIT */
/*
 * Questions to the Telegram bot: what was asked (readAsk) and the answer (tgAnswer), from the state the always-on bridge last
 * reported. Pure functions, no network: worker/telegram.js receives and sends. Test: test/tgask-test.mjs
 */
import { statusOf } from "./monitor.js";
import { matchAp } from "../src/apmatch.js";

const MIN = 60e3, DAY = 1440 * MIN;
export const dur = (ms) => { const m = Math.max(1, Math.round(ms / MIN)); return m < 60 ? m + " นาที" : m < 1440 ? Math.floor(m / 60) + " ชม." + (m % 60 ? " " + (m % 60) + " นาที" : "") : Math.floor(m / 1440) + " วัน"; };
/** where a device was heard last: { z: zone, t: words } */
export const placeOf = (map) => (d) => { const m = map && Array.isArray(map.aps) && d.a ? matchAp({ alias: {}, ...map }, d.a) : null, z = m && (map.zones || []).find((x) => x.n === m.ap.zone); return { z, t: z ? `โซน ${z.n}${z.name ? " " + z.name : ""}` : "" }; };
/** a guess only, and the messages say so */
export const guessOf = (d, z) => (d.e === "ref" || d.e === "key" ? "ต้องเสียบสายเชื่อมใหม่" : d.b != null && d.b <= 10 && !d.c ? "น่าจะแบตหมด" : z && z.door ? "อาจออกไปกับรถ" : "");
const clock = (o) => { const f = new Intl.DateTimeFormat("th-TH", { timeZone: "Asia/Bangkok", hour: "2-digit", minute: "2-digit", hourCycle: "h23", ...o }); return (t) => f.format(new Date(t)); };
const hm = clock(), dhm = clock({ day: "numeric", month: "short" }), when = (t, now) => (now - t < DAY / 2 ? hm(t) : dhm(t));

/* ---------- what was asked ---------- */
const OPS = { all: "all", status: "all", "ทั้งหมด": "all", "สถานะ": "all", lost: "lost", "หลุด": "lost", find: "find", "หา": "find", "เครื่อง": "find", help: "help", start: "help" };
/** a message in the group -> { op, arg, at: name of the bot it was sent to } or null: people talking to each other */
export function readAsk(text, me = "") {
  const t = String(text || "").trim().slice(0, 200), c = /^\/([^\s@]+)(?:@(\w+))?(?:\s+([\s\S]*))?$/.exec(t);
  if (c) { const op = OPS[c[1].toLowerCase()], arg = (c[3] || "").trim(); return op ? { op: arg && op !== "help" ? "find" : op, arg, at: c[2] || "" } : null; }
  const s = /^(?:บอท|bot|@(\w+))[\s,:]+([\s\S]+)$/i.exec(t);
  return s && (!s[1] || !me || s[1].toLowerCase() === me.toLowerCase()) ? { op: "say", arg: s[2].trim(), at: s[1] || "" } : null;
}
/** a button under a message of the bot */
export function readButton(data) {
  const t = String(data || ""); if (["all", "lost", "find"].includes(t)) return { op: t, arg: "" };
  return t.startsWith("d:") ? { op: "dev", arg: t.slice(2) } : null;
}

/* ---------- which device ---------- */
const flat = (t) => String(t || "").toLowerCase().replace(/[\s._+·()#/-]+/g, "").replace(/(^|\D)0+(?=\d)/g, "$1");      // "AREA 01" = "area1"
/** the devices meant by a few typed words; an exact name or number wins over the ones that only look like it */
export function findDevs(st, q, names) {
  const f = flat(q), raw = String(q || "").toLowerCase().replace(/\s+/g, ""), all = Object.keys(st.d); if (!f) return [];
  const pick = (fn) => all.filter((s) => fn(flat(names[s]), s.toLowerCase()));
  for (const fn of [(n, s) => n === f || s === raw || (raw.length >= 4 && s.endsWith(raw)), (n) => n.startsWith(f), (n, s) => n.includes(f) || (raw.length >= 3 && s.includes(raw))]) { const l = pick(fn); if (l.length) return l; }
  return [];
}
/** a sentence with a device's name in it ("AREA01 หลุดไหม"): the longest name that fits, "AREA1" is not in "AREA12" */
function named(st, text, names) {
  const t = flat(text), hits = Object.keys(st.d).map((s) => [s, flat(names[s])])
    .filter(([, n]) => n.length > 2 && t.split(n).slice(1).some((rest) => !(/\d$/.test(n) && /^\d/.test(rest)))), len = Math.max(0, ...hits.map((x) => x[1].length));
  return hits.filter((x) => x[1].length === len).map((x) => x[0]);
}

/* ---------- the answer ---------- */
export const KB = [[{ text: "📊 ทั้งหมด", callback_data: "all" }, { text: "🔴 ที่หลุด", callback_data: "lost" }, { text: "🔎 หาเครื่อง", callback_data: "find" }]];
export const PROMPT = "🔎 พิมพ์ชื่อหรือเลขเครื่อง";
const HELP = "ถามได้แบบนี้\n/all ดูทุกเครื่อง\n/lost ดูเครื่องที่หลุด\n/find AREA01 ดูรายเครื่อง\nหรือกดปุ่มข้างล่าง";
/** joined up to max letters, the rest as a number */
const fit = (l, sep, max) => { let t = "", i = 0; for (; i < l.length && t.length + l[i].length + sep.length <= max; i++) t += (i ? sep : "") + l[i]; return t + (i < l.length ? `${sep}และอีก ${l.length - i} เครื่อง` : ""); };
/**
 * ask: from readAsk / readButton; names: serial -> name; map: zones and access points of the Tracker
 * -> { text, kb, force: the next message is the answer to this one } or null = say nothing (ask.soft and nothing found)
 */
export function tgAnswer(st, cfg, ask, now, names = {}, map = null) {
  const all = Object.entries(st.d || {});
  if (ask.op === "help") return { text: HELP, kb: KB };
  if (!st.at || !all.length) return { text: "ยังไม่มีข้อมูลเครื่อง · ตัวกลางที่คอมหลักยังไม่ได้ส่งข้อมูลมา" };
  if (ask.op === "find" && !ask.arg) return { text: PROMPT + " เช่น AREA01", force: true };
  // the bridge is silent: nothing is known about now, only what was so when it last reported
  const quiet = now - st.at > cfg.silent * MIN, at = quiet ? st.at : now, place = placeOf(map), sOf = (d) => statusOf(d, cfg, at, false);
  const name = (s) => { const n = names[s], m = st.d[s].m; return n && n !== m ? n : `${m || "เครื่อง"} ${s.slice(-6)}`; };
  const byName = (a, b) => name(a[0]).localeCompare(name(b[0]), "th", { numeric: true }), fresh = quiet ? `🟡 ตัวกลางเงียบมา ${dur(now - st.at)} · ไม่รู้สถานะตอนนี้\nข้างล่างคือที่รู้ครั้งสุดท้าย ${when(st.at, now)}` : `ข้อมูลเมื่อ ${hm(st.at)}`;
  const up = all.filter(([, d]) => d.up).sort(byName), lost = all.filter(([, d]) => sOf(d) === "lost").sort((a, b) => b[1].t - a[1].t), gone = all.filter(([, d]) => !d.up && sOf(d) !== "lost").sort((a, b) => b[1].t - a[1].t);
  const just = gone.length ? `\n\n🟡 เพิ่งหลุด ยังไม่ถึง ${cfg.lost} นาที ${gone.length} เครื่อง\n` + fit(gone.map(([s]) => name(s)), " · ", 300) : "";
  const showAll = () => ({ kb: KB, text: `📊 ต่ออยู่ ${up.length} · หลุด ${lost.length + gone.length} · ทั้งหมด ${all.length} เครื่อง\n${fresh}`
    + (up.length ? `\n\n🟢 ต่ออยู่ ${up.length}\n` + fit(up.map(([s, d]) => name(s) + (d.b != null ? ` ${d.b}%${d.c ? "⚡" : ""}` : "")), " · ", 1900) : "")
    + (lost.length ? `\n\n🔴 ต่อไม่ได้ ${lost.length}\n` + fit(lost.map(([s, d]) => `${name(s)} (${dur(at - d.t)})`), " · ", 1200) : "") + just });
  const showLost = () => {
    if (!lost.length) return { kb: KB, text: `🟢 ไม่มีเครื่องที่หลุดนาน · ต่ออยู่ ${up.length} จาก ${all.length} เครื่อง\n${fresh}${just}` };
    const need = lost.filter(([, d]) => d.e === "ref" || d.e === "key"), rest = lost.filter((x) => !need.includes(x));
    const line = ([s, d]) => { const p = place(d), g = d.e === "ref" || d.e === "key" ? "" : guessOf(d, p.z); return "• " + [name(s), dur(at - d.t), d.b != null && `แบต ${d.b}%`, p.t, g && `(เดา: ${g})`].filter(Boolean).join(" · "); };
    const part = (head, l) => (l.length ? `\n\n${head} ${l.length} เครื่อง\n` + fit(l.map(line), "\n", 1700) : "");
    return { kb: KB, text: `🔴 ต่อไม่ได้ ${lost.length} เครื่อง\n${fresh}` + part("🔌 ต้องเสียบสายเชื่อมใหม่", need) + part("❔ หลุดไป ยังไม่กลับมา", rest) + just };
  };
  const showDev = (s) => {
    const d = st.d[s], x = sOf(d), p = place(d), g = guessOf(d, p.z), mute = d.up && d.at && at - d.at > 15 * MIN, w = d.w || {};
    const head = d.up ? `${mute ? "🟡" : "🟢"} ${name(s)} · ${quiet ? "ตอนนั้นต่ออยู่" : "ต่ออยู่"} ${dur(at - d.t)}` : `${x === "lost" ? "🔴" : "🟡"} ${name(s)} · ${x === "lost" ? "ต่อไม่ได้มา" : "เพิ่งหลุดไป"} ${dur(at - d.t)}`;
    const vals = [d.b != null && `🔋 ${d.b}%${d.c ? " กำลังชาร์จ" : d.c === 0 ? " ไม่ได้ชาร์จ" : ""}`, d.h != null && `🌡 ${d.h}°`, d.f != null && `💾 ว่าง ${d.f}%`].filter(Boolean).join(" · ");
    return { kb: KB, text: [head, `${d.m || "ไม่รู้รุ่น"} · ${s.slice(-6)}`, !d.up && (g || d.e === "off") && `คำใบ้ (เดา): ${g || "ปิดเครื่องหรืออยู่นอกสัญญาณ"}`, mute && `เจอเครื่องแต่อ่านค่าไม่ได้มา ${dur(at - d.at)}`,
      vals && (d.up && !mute ? "" : "ค่าล่าสุดก่อนหาย: ") + vals, p.t && `📍 ล่าสุด ${p.t}`, d.up && d.u && at > d.u && `🔄 เปิดเครื่องมาแล้ว ${dur(at - d.u)}`,
      [w.low && "🪫 แบตต่ำ", w.hot && "🌡 ร้อน", w.full && "💾 พื้นที่ใกล้เต็ม"].filter(Boolean).join(" · "), (quiet ? "\n" : "") + fresh.replace(/\nข้างล่างคือ/, "\nข้างบนคือ")].filter(Boolean).join("\n") };
  };
  const show = (l) => l.length === 1 ? showDev(l[0]) : { text: `เจอ ${l.length} เครื่อง กดเลือก${l.length > 10 ? " (หรือพิมพ์ชื่อให้ครบกว่านี้)" : ""}`,
    kb: l.sort((a, b) => name(a).localeCompare(name(b), "th", { numeric: true })).slice(0, 10).map((s) => [{ text: `${st.d[s].up ? "🟢" : "🔴"} ${name(s)} · ${s.slice(-6)}`.slice(0, 60), callback_data: ("d:" + s).slice(0, 64) }]) };
  if (ask.op === "all") return showAll();
  if (ask.op === "lost") return showLost();
  if (ask.op === "dev") return st.d[ask.arg] ? showDev(ask.arg) : { text: "ไม่มีเครื่องนี้ในระบบแล้ว", kb: KB };
  // words: a device first ("AREA01 หลุดไหม"), then the two lists
  let l = findDevs(st, ask.arg, names); if (!l.length) l = named(st, ask.arg, names);
  if (l.length) return show(l);
  if (ask.op === "say" || ask.soft) {
    if (/หลุด|หาย|ต่อไม่ได้|ไม่ได้ต่อ|ไม่ติด/.test(ask.arg)) return ask.soft ? null : showLost();
    if (/ทั้งหมด|ทุกเครื่อง|ต่ออยู่|สถานะ|สรุป|กี่เครื่อง|เครื่องไหน/.test(ask.arg)) return ask.soft ? null : showAll();
  }
  return ask.soft ? null : { text: `ไม่พบเครื่อง "${ask.arg.slice(0, 40)}"\n` + HELP, kb: KB };
}
