// Wireless page: which cell of the frame each device card gets, so that it lies on (or next to) its zone of the hub drawing behind it.
/** cells: [row, col][] that are free · want: one zone { x, y, w, h } in % of the frame, or null, per card · size: { tw, th, gap, W, H } in px
 *  → one cell per card. Closest pairs first; cards without a known zone get what is left, nearest the middle */
export function placeByZone(cells, want, { tw, th, gap, W, H }) {
  const mid = cells.map(([r, c]) => [(c - 1) * (tw + gap) + tw / 2, (r - 1) * (th + gap) + th / 2]), out = want.map(() => null), used = new Set(), pairs = [];
  want.forEach((z, i) => {
    if (!z) return;
    const x0 = z.x * W / 100, y0 = z.y * H / 100, x1 = x0 + z.w * W / 100, y1 = y0 + z.h * H / 100;
    // 0 inside the zone; the small part pulls the cards to its centre
    mid.forEach(([x, y], k) => pairs.push([Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(y0 - y, 0, y - y1)) + 0.15 * Math.hypot(x - (x0 + x1) / 2, y - (y0 + y1) / 2), i, k]));
  });
  for (const [, i, k] of pairs.sort((a, b) => a[0] - b[0] || a[1] - b[1])) if (!out[i] && !used.has(k)) { out[i] = cells[k]; used.add(k); }
  const rest = cells.map((c, k) => [c, k, Math.hypot(mid[k][0] - W / 2, mid[k][1] - H / 2)]).filter(([, k]) => !used.has(k)).sort((a, b) => a[2] - b[2]);
  return out.map((c) => c || (rest.length ? rest.shift()[0] : cells[cells.length - 1]));
}
