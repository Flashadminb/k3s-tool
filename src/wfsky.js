// The space behind the cards of the wireless page. Painted once; only three sheets of stars fade (done by the graphics card, and by CSS, so it
// stops by itself in a hidden tab, in the saving mode and where the computer asks for less motion).
let was = "";
const mk = (w, h) => { const c = document.createElement("canvas"); c.width = Math.round(w); c.height = Math.round(h); const g = c.getContext("2d"); return [c, g]; };
export function sky(box) {
  const W = box.clientWidth, H = box.clientHeight, key = W + "x" + H; if (!W || !H || key === was) return; was = key;
  const r = Math.min(devicePixelRatio || 1, 1.5), [c, g] = mk(W * r, H * r); g.scale(r, r); let a = g.createLinearGradient(0, 0, W, H);
  a.addColorStop(0, "#070b1f"); a.addColorStop(.55, "#101747"); a.addColorStop(1, "#0b2a5c"); g.fillStyle = a; g.fillRect(0, 0, W, H);
  for (const [x, y, s, col] of [[.2, .3, .45, "rgba(150,60,190,.38)"], [.72, .12, .4, "rgba(30,130,210,.4)"], [.45, .7, .4, "rgba(40,90,220,.28)"]]) { a = g.createRadialGradient(x * W, y * H, 0, x * W, y * H, s * W); a.addColorStop(0, col); a.addColorStop(1, "transparent"); g.fillStyle = a; g.fillRect(0, 0, W, H); }
  let seed = 77; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const stars = (q, n) => { for (let i = 0; i < n; i++) { const s = rnd(); q.fillStyle = s > .85 ? "#ffe2a8" : "#fff"; q.globalAlpha = .4 + rnd() * .6; q.beginPath(); q.arc(rnd() * W, rnd() * H, .6 + s * 1.3, 0, 7); q.fill(); } q.globalAlpha = 1; };
  stars(g, 90);
  const R = Math.max(W, 700) * .62, cx = W * .84, cy = H + R * .5, disc = (q, rad, f) => { q.fillStyle = f; q.beginPath(); q.arc(cx, cy, rad, 0, 7); q.fill(); };
  const sheets = [0, 1, 2].map((i) => { const [s, q] = mk(W * r, H * r); q.scale(r, r); stars(q, 55); q.globalCompositeOperation = "destination-out"; disc(q, R, "#000"); s.className = "tw tw" + i; return s; });
  a = g.createRadialGradient(cx, cy, R * .96, cx, cy, R * 1.14); a.addColorStop(0, "rgba(95,200,255,.75)"); a.addColorStop(1, "transparent"); disc(g, R * 1.14, a);
  a = g.createRadialGradient(cx - R * .35, cy - R * .75, R * .05, cx, cy, R); a.addColorStop(0, "#3c9fdc"); a.addColorStop(.5, "#174f94"); a.addColorStop(1, "#071a3a"); disc(g, R, a);
  const star = document.createElement("i"); star.className = "meteor"; box.replaceChildren(c, ...sheets, star);
}
