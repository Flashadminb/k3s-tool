// The battery of a device: how the answer of "dumpsys battery" is read, and how a newer reading (of this page or of the main computer) replaces an old one.
// Before (owner, 2026-12-30) only the level was read again, so a device taken off the charger went on showing "charging".
const STATUS = { 1: "ไม่ทราบ", 2: "กำลังชาร์จ", 3: "ไม่ได้ชาร์จ", 4: "ไม่ได้ชาร์จ", 5: "เต็ม" };
const HEALTH = { 1: "ไม่ทราบ", 2: "ดี", 3: "ร้อนเกิน", 4: "เสื่อม/เสีย", 5: "แรงดันเกิน", 6: "ผิดปกติ", 7: "เย็นเกิน" };
/** the lines worth asking for again and again */
export const BATT_ASK = "dumpsys battery | grep -E '^ *(level|status|temperature|[A-Za-z]+ powered):'";
/** level, status, temp are words for the page ("" = not told) · on: is power coming in (null = not told) */
export function readBatt(out) {
  const v = (k) => { const m = out.match(new RegExp("^\\s*" + k + ":\\s*(.+)$", "m")); return m ? m[1].trim() : ""; }, t = parseInt(v("temperature"), 10);
  return { level: v("level"), health: HEALTH[v("health")] || v("health"), status: STATUS[v("status")] || "", temp: isNaN(t) ? "" : (t / 10).toFixed(1), on: /powered: *true/.test(out) ? true : /powered: *false/.test(out) ? false : null };
}
const seen = (b) => [b.level, b.status, b.temp && Math.round(b.temp)].join();
/** b: the battery on the page, changed in place · n: read just now. true = something a person would see is different */
export function putBatt(b, n, at = Date.now()) {
  if (!["level", "status", "temp"].some((k) => n[k]) && n.on == null) return false;      // no answer is not a reading
  const was = seen(b);
  for (const k of ["level", "status", "temp"]) if (n[k]) b[k] = n[k];
  if (n.on != null) b.on = n.on;
  b.at = at;
  return seen(b) !== was;
}
/** the same from the main computer (m: b level, c charging, h °C, all or nothing known), read at that time. Older than what the page has = left alone.
 *  It only tells "power comes in or not", so the words change only when that changed (plugged in but too hot to charge stays as the device said it) */
export function putMain(b, m, at) {
  if (!(at > (b.at || 0))) return false;
  const n = { level: m.b == null ? "" : String(m.b) }, on = m.c == null ? null : !!m.c;
  if (m.h != null && !(Math.abs(m.h - b.temp) < 1)) n.temp = m.h.toFixed(1);      // it sends whole degrees
  const was = b.on != null ? b.on : /^(กำลังชาร์จ|เต็ม)/.test(b.status || "");
  if (on != null) { n.on = on; if (on !== was) n.status = !on ? STATUS[3] : m.b === 100 ? STATUS[5] : STATUS[2]; }
  return putBatt(b, n, at);
}
