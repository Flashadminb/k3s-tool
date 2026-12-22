// Which access point a Wi-Fi number (BSSID) belongs to. Used by the page (src/app.js) and by the Telegram alerts (worker/telegram.js).
export const macBytes = (m) => String(m || "").split(":").map((h) => parseInt(h, 16));
/** which access point a device's BSSID belongs to: exact, a number the owner matched by hand, or the nearest number
 *  of the same make (one AP sends on several numbers next to its own) */
export function matchAp(M, bssid) {
  if (!bssid) return null;
  const al = M.alias && M.alias[bssid];
  if (al) { const ap = M.aps.find((x) => x.name === al); if (ap) return { ap, how: "hand" }; }
  const ex = M.aps.find((x) => x.mac === bssid);
  if (ex) return { ap: ex, how: "exact" };
  const b = macBytes(bssid), tail = (x) => x[3] * 65536 + x[4] * 256 + x[5];
  let best = null, bd = 17;
  for (const ap of M.aps) {
    const a = macBytes(ap.mac);
    if (a.length !== 6 || a[1] !== b[1] || a[2] !== b[2]) continue;
    // same make + same last two parts: the same box sending another Wi-Fi name (first and 4th parts change per Wi-Fi network, e.g. 68:..:0B:E7:36 -> 76:..:0D:E7:36)
    const same2 = a[4] === b[4] && a[5] === b[5];
    // otherwise the nearest number of the same make
    if (!same2 && (a[0] | 2) !== (b[0] | 2)) continue;
    const d = same2 ? 0.5 : Math.abs(tail(a) - tail(b));
    if (d < bd) { bd = d; best = ap; }
  }
  return best ? { ap: best, how: "near" } : null;
}
