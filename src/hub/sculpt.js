// Clay for the hub: shapes are written as distance fields, melted together, then turned into a smooth mesh.
import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

export const PI = Math.PI;
/** detail: k = 1 for a close look, larger = coarser clay with fewer triangles */
export const clay = { k: 1 };
export const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; };
export const smax = (a, b, k) => -smin(-a, -b, k);
/** melt several fields together */
export const melt = (k, ...f) => (x, y, z) => { let d = f[0](x, y, z); for (let i = 1; i < f.length; i++) d = smin(d, f[i](x, y, z), k); return d; };
/** the part of f that lies inside g (grown by `up`, so it sits a little proud of what is under it) */
export const patch = (f, g, up = .012, k = .03) => (x, y, z) => smax(f(x, y, z) - up, g(x, y, z), k);
export const cut = (f, g, k = .04) => (x, y, z) => smax(f(x, y, z), -g(x, y, z), k);
export function ell(c, r, rot) {
  const m = rot ? new T.Matrix3().setFromMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(...rot)).invert()).elements : null;
  return (x, y, z) => {
    x -= c[0]; y -= c[1]; z -= c[2];
    if (m) { const a = m[0] * x + m[3] * y + m[6] * z, b = m[1] * x + m[4] * y + m[7] * z; z = m[2] * x + m[5] * y + m[8] * z; x = a; y = b; }
    const a = x / r[0], b = y / r[1], e = z / r[2], k0 = Math.sqrt(a * a + b * b + e * e), k1 = Math.sqrt((a / r[0]) ** 2 + (b / r[1]) ** 2 + (e / r[2]) ** 2);
    return k1 < 1e-6 ? -Math.min(...r) : k0 * (k0 - 1) / k1;
  };
}
export const caps = (a, b, r1, r2 = r1) => (x, y, z) => {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2];
  const h = Math.min(1, Math.max(0, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz)));
  return Math.hypot(px - bx * h, py - by * h, pz - bz * h) - (r1 + (r2 - r1) * h);
};

/** surface nets, then every point is pulled onto the real surface: few triangles, clean light */
export function skin(f, [x0, y0, z0, x1, y1, z1], h) {
  h *= clay.k;
  const nx = Math.ceil((x1 - x0) / h) + 2, ny = Math.ceil((y1 - y0) / h) + 2, nz = Math.ceil((z1 - z0) / h) + 2, v = new Float32Array(nx * ny * nz), id = new Int32Array(nx * ny * nz).fill(-1), at = (i, j, k) => i + nx * (j + ny * k);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) v[at(i, j, k)] = f(x0 + (i - .5) * h, y0 + (j - .5) * h, z0 + (k - .5) * h);
  const P = [], I = [], C = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]], E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const c = C.map(([a, b, e]) => v[at(i + a, j + b, k + e)]); let n = 0, X = 0, Y = 0, Z = 0;
    for (const [a, b] of E) if (c[a] < 0 !== c[b] < 0) { const t = c[a] / (c[a] - c[b]); X += C[a][0] + (C[b][0] - C[a][0]) * t; Y += C[a][1] + (C[b][1] - C[a][1]) * t; Z += C[a][2] + (C[b][2] - C[a][2]) * t; n++; }
    if (n) { id[at(i, j, k)] = P.length / 3; P.push(x0 + (i - .5 + X / n) * h, y0 + (j - .5 + Y / n) * h, z0 + (k - .5 + Z / n) * h); }
  }
  const quad = (a, b, c, d, flip) => { if (Math.min(a, b, c, d) < 0) return; flip ? I.push(a, c, b, a, d, c) : I.push(a, b, c, a, c, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = v[at(i, j, k)] < 0;
    if (s !== v[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !s);
    if (s !== v[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], !s);
    if (s !== v[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !s);
  }
  const N = new Float32Array(P.length), e = h * .2;
  const grad = (x, y, z) => { const a = f(x + e, y, z) - f(x - e, y, z), b = f(x, y + e, z) - f(x, y - e, z), c = f(x, y, z + e) - f(x, y, z - e), l = Math.hypot(a, b, c) || 1; return [a / l, b / l, c / l]; };
  for (let i = 0; i < P.length; i += 3) {
    for (let n = 0; n < 3; n++) { const d = f(P[i], P[i + 1], P[i + 2]), g = grad(P[i], P[i + 1], P[i + 2]), s = Math.max(-h * .5, Math.min(h * .5, d)); for (let q = 0; q < 3; q++) P[i + q] -= g[q] * s; }
    N.set(grad(P[i], P[i + 1], P[i + 2]), i);
  }
  const g = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(new Float32Array(P), 3)); g.setAttribute("normal", new T.BufferAttribute(N, 3)); g.setIndex(I); return g;
}

/* ---------- plain pieces: each carries either a palette slot (characters) or a colour (the place) ---------- */
export function move(g, { p, r, s } = {}) {
  if (s) g.scale(...(Array.isArray(s) ? s : [s, s, s]));
  if (r) g.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(...r)));
  if (p) g.translate(...p); return g;
}
const bare = (g) => { for (const k of Object.keys(g.attributes)) if (k !== "position" && k !== "normal") g.deleteAttribute(k); if (!g.index) { const n = g.attributes.position.count; g.setIndex([...Array(n).keys()]); } return g; };
export const slot = (g, n) => { bare(g); g.setAttribute("slot", new T.BufferAttribute(new Float32Array(g.attributes.position.count).fill(n), 1)); return g; };
export const paint = (g, c) => { bare(g); const k = new T.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([k.r, k.g, k.b], i * 3); g.setAttribute("color", new T.BufferAttribute(a, 3)); return g; };
export const join = (...l) => mergeGeometries(l.flat(9));
export const gBall = (s, p, r, n = 14) => move(new T.SphereGeometry(1, n = Math.max(6, Math.round(n / clay.k)), Math.ceil(n * .7)), { s, p, r });
export const gBox = (s, p, r) => move(new T.BoxGeometry(...s), { p, r });
export const gSoft = (s, p, r, rad = .05) => move(new RoundedBoxGeometry(...s, Math.max(...s) > 1.6 ? 2 : 1, Math.min(rad, ...s.map((v) => v / 2.05))), { p, r });
export const gCyl = (a, b, h, p, r, n = 16) => move(new T.CylinderGeometry(a, b, h, clay.k > 1 ? Math.max(6, Math.round(n * .6)) : n), { p, r });
export const gArc = (rad, w, p, r, len = PI) => move(new T.TorusGeometry(rad, w, clay.k > 1 ? 4 : 6, clay.k > 1 ? 14 : 28, len), { p, r });
export const gTube = (pts, w, n = 24) => new T.TubeGeometry(new T.CatmullRomCurve3(pts.map((p) => new T.Vector3(...p))), clay.k > 1 ? n >> 1 : n, w, clay.k > 1 ? 4 : 6);
