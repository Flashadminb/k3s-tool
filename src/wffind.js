// Finding a device by its name on the wireless page: which ones match what was typed, and the way of the line that leads to each.
const flat = (s) => String(s || "").toLowerCase().normalize("NFC").replace(/[^a-z0-9ก-ฮะ-ูเ-ๆ]+/g, "");
const bare = (s) => flat(s).replace(/(\D|^)0+(?=\d)/g, "$1");       // "AREA 01" and "area1" are the same name
/** how many letters have to change to get from one word to the other */
function apart(a, b) { let row = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); row = next; } return row[b.length]; }
/** list: [{s: serial, n: name}] -> Map serial -> "hit" (this very name or serial) or "near" (part of it). A typing slip is only
 *  looked for when nothing else matches, and never in the digits: AREA12 is not a slip of AREA13 */
export function findNames(list, text) {
  const q = flat(text), q1 = bare(text), out = new Map(); if (!q) return out;
  for (const { s, n } of list) {
    const a = flat(n), id = flat(s);
    if (a === q || bare(n) === q1 || id === q) out.set(s, "hit"); else if (a.includes(q) || (q.length >= 3 && id.includes(q))) out.set(s, "near");
  }
  const num = (v) => v.replace(/\D/g, ""), word = (v) => v.replace(/\d/g, "");
  if (!out.size && word(q).length >= 3) for (const { s, n } of list) { const a = bare(n); if ((!num(q1) || num(a) === num(q1)) && apart(word(a), word(q1)) <= (word(q1).length > 3 ? 2 : 1)) out.set(s, "near"); }
  return out;
}
/** a line from the search box to a card that runs only in the gaps between the cards, so it never touches another one.
 *  box, card: {l, r, t, b}, box.L and box.R = the edges of the empty middle it stands in · g = width of a gap */
export function wayTo(box, card, g) {
  const cx = (card.l + card.r) / 2, y0 = (box.t + box.b) / 2, h = g / 2, L = box.L ?? box.l, R = box.R ?? box.r, over = card.r > L && card.l < R, left = over ? cx < (L + R) / 2 : card.r <= L, x0 = left ? box.l : box.r, d = left ? -1 : 1, lane = (left ? L : R) + d * h;
  if (over) { const up = card.b <= box.t, y = up ? card.b + h : card.t - h; return [[x0, y0], [lane, y0], [lane, y], [cx, y], [cx, up ? card.b : card.t]]; }
  const side = left ? card.r : card.l, near = side - d * h, cy = (card.t + card.b) / 2;
  return Math.abs(near - lane) < g ? [[x0, y0], [lane, y0], [lane, cy], [side, cy]] : [[x0, y0], [lane, y0], [lane, card.t - h], [near, card.t - h], [near, cy], [side, cy]];
}
/** the same way with round corners, for <path d> */
export function round(p, r = 7) {
  p = p.filter((q, i) => !i || Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) > .5); let d = `M${p[0].join(" ")}`;
  for (let i = 1; i < p.length; i++) { const [x, y] = p[i], a = p[i - 1], b = p[i + 1]; if (!b) { d += `L${x} ${y}`; break; } const la = Math.hypot(x - a[0], y - a[1]), lb = Math.hypot(b[0] - x, b[1] - y), k = Math.min(r, la / 2, lb / 2); d += `L${x + (a[0] - x) / la * k} ${y + (a[1] - y) / la * k}Q${x} ${y} ${x + (b[0] - x) / lb * k} ${y + (b[1] - y) / lb * k}`; }
  return d;
}
