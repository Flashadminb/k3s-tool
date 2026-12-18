// iLauncher daily password (changes every day; Flash IT lists a week at a time on its IT Support page, topic 20).
// Kept as { "YYYY-MM-DD": "code" } under the shared setting "ilPw" (owner decided 2026-12-18: a leak is not serious).

export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/**
 * Read the text copied from the IT page:
 *   สำหรับวันที่ 16/12/2026 - 22/12/2026
 *   วันที่ 16: 667050
 * Only the day of the month is on each line: the header (or today, without one) says which month and year.
 * A day smaller than the first day of the range belongs to the next month (e.g. 29, 30, 31, 1, 2).
 */
export function parseIlPw(text, now = new Date()) {
  const s = String(text || "");
  const h = s.match(/(\d{1,2})\s*\/\s*(\d{1,2})\s*\/\s*(\d{4})/);
  let y = now.getFullYear(), m = now.getMonth(), startDay = null;
  if (h) {
    y = +h[3]; if (y > 2400) y -= 543;   // a Buddhist-era year
    m = +h[2] - 1; startDay = +h[1];
  }
  const out = {};
  for (const line of s.split(/\r?\n/)) {
    const r = line.match(/(?:วันที่|day)?\s*(\d{1,2})\s*[:：=\-]\s*([0-9A-Za-z]{3,20})\s*$/i);
    if (!r || /\//.test(line)) continue;
    const day = +r[1];
    if (day < 1 || day > 31) continue;
    let mm = m, yy = y;
    if (startDay != null ? day < startDay : day < now.getDate() - 15) { mm++; if (mm > 11) { mm = 0; yy++; } }
    const dt = new Date(yy, mm, day);
    if (dt.getDate() !== day) continue;   // 31 in a 30-day month
    out[dayKey(dt)] = r[2];
  }
  return out;
}

/** Merge new codes in and drop days older than a week */
export function mergeIlPw(cur, add, now = new Date()) {
  const keep = dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7));
  const all = { ...(cur || {}), ...(add || {}) };
  return Object.fromEntries(Object.entries(all).filter(([k]) => k >= keep).sort(([a], [b]) => a.localeCompare(b)));
}

/** How many days from today on have a code (0 = none for today) */
export function daysLeft(map, now = new Date()) {
  let n = 0;
  for (let i = 0; i < 60; i++) { if (!(map || {})[dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() + i))]) break; n++; }
  return n;
}
