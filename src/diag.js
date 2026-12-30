// Why devices drop: pure rules over the kept events (down / up / boot / gap). Used by the history tab and the file made from it.
const MIN = 60000;
/** cause -> [name, what to do] */
export const CAUSES = {
  net: ["หลุดพร้อมกันหลายเครื่อง คนละ AP", "น่าจะเป็นที่เครือข่ายหรือคอมตัวกลาง ไม่ใช่ที่เครื่อง · ดูว่าคอมหลับหรือเน็ตสะดุดไหม"],
  ap: ["หลุดพร้อมกันทั้ง AP เดียว", "น่าจะเป็นที่ AP ตัวนั้น · แจ้ง IT ให้ดู"],
  pc: ["ช่วงคอมตัวกลางปิดหรือเงียบ", "ไม่ใช่อาการของเครื่อง · เปิดคอมตัวกลางค้างไว้และตั้งไม่ให้หลับ"],
  low: ["แบตหมด", "ชาร์จให้ถึงก่อนเข้ากะ"],
  boot: ["เครื่องรีสตาร์ต", "ถ้ารีสตาร์ตเองบ่อย ให้แยกเครื่องไปตรวจแบตและฮาร์ดแวร์"],
  off: ["เปิดอยู่ แต่โหมดไร้สายปิด", "มักเกิดหลังรีสตาร์ตหรือถอดแบต · เสียบสายเชื่อมใหม่ที่หน้าไร้สาย"],
  weak: ["สัญญาณ Wi-Fi อ่อน", "หลุดในจุดสัญญาณอ่อน · ดูว่าเกิดที่ AP ไหนบ่อย"],
  move: ["หลุดตอนย้าย AP", "เกิดตอนเดินข้ามโซน กลับมาเองได้ · ถ้าบ่อยให้แจ้ง IT เรื่องการสลับ AP"],
  away: ["หายไปนาน", "ปิดเครื่อง ออกนอกคลัง หรือไปกับรถ"],
  sleep: ["หลุดสั้นๆ ทั้งที่สัญญาณดี", "น่าจะ Wi-Fi พักตอนจอดับ · ดูการตั้งค่าประหยัดพลังงานของเครื่อง"],
  unk: ["ยังบอกไม่ได้", "ข้อมูลไม่พอ"]
};
/** events [{ s, at, k, v }] -> { drops: [{ s, at, ms, a, r, b, y, why }] newest first, by: { cause: n }, devs: [{ s, n, top }], aps: [[bssid, n]] } */
export function diagnose(evs, now) {
  const l = [...evs].sort((a, b) => a.at - b.at), gaps = l.filter((e) => e.k === "gap"), bySer = new Map(), drops = [];
  for (const e of l) if (e.s) { if (!bySer.has(e.s)) bySer.set(e.s, []); bySer.get(e.s).push(e); }
  for (const [s, es] of bySer) es.forEach((e, i) => {
    if (e.k !== "down") return;
    const v = e.v || {}, up = es.slice(i + 1).find((x) => x.k === "up" || x.k === "down"), back = up && up.k === "up" ? up : null, end = back ? back.at : now;
    drops.push({ s, at: e.at, ms: end - e.at, back: !!back, a: v.a || null, r: v.r ?? null, b: v.b ?? null, c: v.c ?? null, y: v.y || "", g: v.g || "", e: (back && back.v && back.v.e) || "", a2: (back && back.v && back.v.a) || null,
      boot: es.some((x) => x.k === "boot" && x.at >= e.at - 2 * MIN && x.at <= end + 2 * MIN) });
  });
  drops.sort((a, b) => a.at - b.at);
  let lo = 0, hi = 0;
  drops.forEach((d) => {
    while (drops[lo].at < d.at - MIN) lo++;
    while (hi < drops.length && drops[hi].at <= d.at + MIN) hi++;
    const near = drops.slice(lo, hi), n = new Set(near.map((x) => x.s)).size, same = new Set(near.filter((x) => x.a === d.a).map((x) => x.s)).size;
    d.why = gaps.some((g) => d.at >= g.at - ((g.v || {}).ms || 0) - MIN && d.at <= g.at + 2 * MIN) ? "pc"
      : d.b != null && d.b <= 10 && !d.c ? "low" : d.boot ? "boot"
      : n >= 4 ? (d.a && same >= n * 0.8 ? "ap" : "net")
      : d.e === "ref" ? "off" : d.r != null && d.r <= -75 ? "weak" : d.a && d.a2 && d.a2 !== d.a ? "move" : d.ms > 30 * MIN ? "away" : d.r != null ? "sleep" : "unk";
  });
  const count = (key) => { const m = new Map(); for (const d of drops) { const k = key(d); if (k) m.set(k, (m.get(k) || 0) + 1); } return [...m].sort((a, b) => b[1] - a[1]); };
  const devs = count((d) => (d.why === "pc" ? null : d.s)).map(([s, n]) => { const m = {}; for (const d of drops) if (d.s === s && d.why !== "pc") m[d.why] = (m[d.why] || 0) + 1; return { s, n, top: Object.entries(m).sort((a, b) => b[1] - a[1])[0][0] }; });
  return { drops: drops.reverse(), by: Object.fromEntries(count((d) => d.why)), devs, aps: count((d) => (d.why === "pc" ? null : d.a)) };
}
