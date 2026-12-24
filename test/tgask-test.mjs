// Questions to the Telegram bot: what is understood, and what is answered. Invented devices only.
import { readAsk, readButton, findDevs, tgAnswer, PROMPT } from "../worker/tgask.js";
import { cleanCfg } from "../worker/monitor.js";
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL: " + m); } };
const M = 60e3, now = Date.UTC(2026, 11, 25, 7, 22), cfg = cleanCfg({}), d = (o) => ({ m: "K3S", up: 1, t: now - 180 * M, at: now - M, b: 80, c: 0, w: {}, od: [], ...o });
const st = { at: now - M, d: { SER000001: d({ b: 82, h: 34, f: 40, a: "AA:00:00:00:00:10", u: now - 6 * 1440 * M }), SER000012: d({ c: 1 }), SER000003: d({ up: 0, t: now - 120 * M, b: 45, e: "ref" }), SER000005: d({ up: 0, t: now - 300 * M, b: 8, e: "off" }), SER000020: d({ up: 0, t: now - 2 * M }), XYZ777777: d({ m: "CT48" }) } };
const names = { SER000001: "AREA01", SER000012: "AREA12", SER000003: "AREA 03", SER000005: "NW05", SER000020: "Area 20" }, map = { zones: [{ n: 3, name: "ออก" }], aps: [{ name: "AP6", mac: "AA:00:00:00:00:10", zone: 3 }], alias: {} };
const say = (text, n = now, s = st) => { const a = readAsk(text, "hub_bot"); return a && tgAnswer(s, cfg, a, n, names, map); }, t = (text, ...x) => (say(text, ...x) || {}).text || "";

ok(readAsk("/all").op === "all" && readAsk("/lost@hub_bot").at === "hub_bot" && readAsk("/find AREA01").arg === "AREA01" && readAsk("/ALL").op === "all" && readAsk("/หลุด").op === "lost" && readAsk("/all area").op === "find", "commands");
ok(["สวัสดีครับ", "บอทพังแล้ว", "ใครหลุดบ้าง", "/weather", "", "@somchai ไปดูหน่อย"].every((x) => readAsk(x, "hub_bot") === null), "people talking to each other are left alone");
ok(readAsk("บอท ใครหลุด").op === "say" && readAsk("@hub_bot AREA01", "hub_bot").arg === "AREA01", "plain words after บอท or the bot's name");
ok(readButton("all").op === "all" && readButton("d:SER000001").arg === "SER000001" && readButton("rm -rf") === null, "buttons");
{ const a = t("/all"); ok(a.includes("ต่ออยู่ 3 · หลุด 3 · ทั้งหมด 6") && a.includes("AREA01 82%") && a.includes("AREA12 80%⚡") && a.includes("CT48 777777") && a.includes("ต่อไม่ได้ 2") && a.includes("AREA 03 (2 ชม.)") && /เพิ่งหลุด[^\n]*1 เครื่อง\nArea 20/.test(a) && a.includes("ข้อมูลเมื่อ 14:21"), "all: " + a); }
{ const a = t("/lost"); ok(a.includes("ต่อไม่ได้ 2 เครื่อง") && /ต้องเสียบสายเชื่อมใหม่ 1 เครื่อง\n• AREA 03 · 2 ชม\. · แบต 45%/.test(a) && /หลุดไป ยังไม่กลับมา 1 เครื่อง\n• NW05 · 5 ชม\. · แบต 8% · \(เดา: น่าจะแบตหมด\)/.test(a) && !a.includes("AREA01"), "lost: " + a); }
{ const a = t("/find area 1"); ok(a.startsWith("🟢 AREA01 · ต่ออยู่ 3 ชม.") && a.includes("82% ไม่ได้ชาร์จ") && a.includes("34°") && a.includes("ว่าง 40%") && a.includes("โซน 3 ออก") && a.includes("เปิดเครื่องมาแล้ว 6 วัน"), "one device, written another way: " + a); }
{ const a = t("/find 000003"); ok(a.startsWith("🔴 AREA 03 · ต่อไม่ได้มา 2 ชม.") && a.includes("ต้องเสียบสาย") && a.includes("ค่าล่าสุดก่อนหาย: 🔋 45%"), "a lost one, by the end of its number: " + a); }
ok(t("บอท AREA12 หลุดไหม").startsWith("🟢 AREA12") && t("บอท area01 เป็นไงบ้าง").startsWith("🟢 AREA01") && t("บอท ใครหลุดบ้าง").startsWith("🔴 ต่อไม่ได้ 2") && t("บอท สรุปทุกเครื่อง").startsWith("📊"), "sentences: a device's name first, then the lists");
{ const r = say("/find area"); ok(r.text.includes("เจอ 4 เครื่อง") && r.kb.length === 4 && r.kb[0][0].text.includes("AREA01") && r.kb.every((x) => x[0].callback_data.startsWith("d:")), "several: one button each"); }
ok(say("/find").force && say("/find").text.startsWith(PROMPT) && t("/find ไม่มีจริง").includes("ไม่พบเครื่อง") && t("/help").includes("/lost"), "no name: asks for it; unknown: says so");
ok(tgAnswer(st, cfg, { op: "find", arg: "รับทราบครับ", soft: true }, now, names, map) === null && tgAnswer(st, cfg, { op: "find", arg: "area01", soft: true }, now, names, map).text.includes("AREA01"), "an answer to an alert: only a device's name gets a reply");
{ const late = now + 60 * M, a = t("/all", late), b = t("/find area01", late); ok(a.includes("ตัวกลางเงียบมา 1 ชม.") && a.includes("ไม่รู้สถานะตอนนี้") && a.includes("ต่ออยู่ 3") && b.includes("ตอนนั้นต่ออยู่ 2 ชม. 59 นาที") && b.includes("ไม่รู้สถานะตอนนี้"), "the main computer is off: says that nothing is known now " + b); }
ok(t("/all", now, { d: {} }).includes("ยังไม่มีข้อมูล") && t("/lost", now, { at: now, d: { SER000001: d({}) } }).includes("ไม่มีเครื่องที่หลุดนาน") && t("/find AREA01", now, { at: now, d: { SER000001: d({ at: now - 40 * M }) } }).includes("อ่านค่าไม่ได้มา 40 นาที"), "nothing yet, nobody lost, takes the call but does not answer");
{ const big = { at: now, d: Object.fromEntries(Array.from({ length: 300 }, (_, i) => ["SERIALNUMBER" + i, d(i % 2 ? { up: 0, t: now - 99 * M, a: "AA:00:00:00:00:10" } : {})])) }, nn = Object.fromEntries(Object.keys(big.d).map((s) => [s, "ก".repeat(40)]));
  for (const op of ["all", "lost"]) { const a = tgAnswer(big, cfg, { op }, now, nn, map).text; ok(a.length < 4000 && a.includes("และอีก"), op + ": 300 devices fit one message (" + a.length + ")"); } }
console.log(`tgask: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
