// Where everything stands on the floor of the hub. The zones and access points are the owner's (✏️ โซน / AP).
// While the zones are the 14 of the drawing the hub started with, the hand-made plan is used (furniture, lanes, doors);
// as soon as the owner draws others, every zone is placed and furnished from its own size.
const PI = Math.PI, clamp = (v, a, b) => (a > b ? (a + b) / 2 : Math.min(b, Math.max(a, v)));
const DRAWN = [[2, 1, 173, 63], [36, 69, 138, 41], [180, 7, 68, 80], [253, 0, 157, 64], [416, 2, 42, 88], [253, 69, 157, 39], [12, 122, 162, 96], [251, 120, 128, 98], [382, 110, 76, 135], [5, 227, 30, 26], [5, 259, 37, 78], [46, 263, 126, 75], [176, 262, 74, 80], [255, 262, 200, 80]];
const COLOUR = ["#ffc66e", "#9fdcae", "#ff9f86", "#8fcdf0", "#c4a4f2", "#a2dfc0", "#ffb27a", "#94b2f2", "#f99fb4", "#d9efc4", "#ccb4ee", "#ffd766", "#93dccd", "#ffb98a"];
// r: [left, back, right, front] in floor units, f: the part people can walk on, acts: what is done there (pictures only)
const HAND = {
  1: { r: [-29.5, -22.5, 0, -13], f: [-28.3, -19.3, -1.2, -14.2], acts: ["scan", "carry", "clip", "stack", "chat", "tape", "sweep", "cart"] },
  2: { r: [-22, -12.4, 0, -6.9], f: [-21, -12, -1, -11.4], acts: ["sort"] },
  3: { r: [.6, -22.5, 8, -10.5], f: [1.4, -16.8, 7.2, -11.8], acts: ["game", "drink", "dance", "chat", "stretch"] },
  4: { r: [8.6, -22.5, 22.5, -14], f: [9.6, -19.3, 21.5, -15.2], acts: ["scan", "clip", "stack", "carry"] },
  5: { r: [23.1, -22.5, 29.5, -10.5], f: [24.2, -19, 28.4, -11.8], acts: ["stack", "scan", "cart"] },
  6: { r: [8.6, -13.4, 22.5, -9.2], f: [9.6, -11.2, 21.5, -10.2], acts: ["tape", "scan"] },
  7: { r: [-29.5, -6.3, 0, 5], f: [-27, -2.8, -8.2, 3.8], acts: ["drive", "scan", "cart", "carry", "stack", "sweep"] },
  8: { r: [5.6, -8.6, 20.6, 5], f: [8, 1.6, 18.5, 4], acts: ["type", "clip", "drink"] },
  9: { r: [21.2, -9.9, 29.5, 6.5], f: [22.4, -6.8, 27, 5.2], acts: ["cart", "stack", "scan"] },
  11: { r: [-29.5, 8, -11.5, 22.5], f: [-20, 15.5, -13, 17], acts: ["stretch"] },
  12: { r: [-10.9, 8, 1, 22.5], f: [-9.6, 11.8, 0, 20.6], acts: ["cart", "scan", "stack", "carry"] },
  13: { r: [1.6, 8, 8.6, 22.5], f: [2.6, 11.8, 7.6, 15.8], acts: ["scan", "stack"] },
  14: { r: [9.2, 8, 29.5, 22.5], f: [10.4, 12, 22, 20.6], acts: ["drive", "carry", "cart", "scan", "clip"] },
};
const HAND_AP = { "21AP1": [10, -33.6, -.6], "21AP2": [7, -16.5, -3.4], "21AP3": [1, -21, -18.6], "21AP4": [1, -12.5, -18.6], "21AP5": [1, -4.5, -18.6], "21AP6": [3, 6.9, -17.4], "21AP7": [4, 12.6, -18.8], "21AP8": [4, 18.8, -18.8], "21AP9": [5, 24.4, -19.2], "21AP10": [2, -8, -9.3], "21AP11": [7, -6.5, -3.4], "21AP12": [6, 15.6, -9.7], "21AP13": [8, 19.6, 3.6], "21AP14": [12, -8, 11], "21AP15": [12, -2.4, 11], "21AP16": [13, 5, 11], "21AP17": [14, 14, 11], "21AP18": [14, 21, 11], "21AP19 R5": [5, 28.4, -14.6], "21AP20 R5": [9, 25.4, -7.4], "21AP21 R5": [9, 27.4, -1.4], "21AP22 R5": [9, 27.4, 5] };
const HAND_SPOTS = { sort: [[-18, -11.75, 0], [-5, -11.75, 0], [-11.5, -11.75, 0], [-13, -6.9, PI], [-3.6, -6.9, PI]], type: [[7.05, -3.9, PI / 2], [19.15, -.3, -PI / 2], [7.05, -.3, PI / 2], [19.15, -3.9, -PI / 2]], game: [[3.4, -20.75, 0], [5.2, -20.75, 0]], drink: [[6.1, -15.4, -.4, 3], [2.4, -14.4, .5, 3], [10.4, 2.8, -.5, 8]] };
const HAND_KITS = [
  ...[-26, -20.3, -14.6, -8.9, -3.4].map((x) => ["rack", x, -21.5, 4.6]), ...[11.6, 19.2].map((x) => ["rack", x, -21.5, 5.4]), ...[-26, -20.6, -11, -3.4].map((x) => ["rack", x, -5.3, 4.6]), ["rack", 25.3, -9, 5.6],
  ["loop", -19.6, -9.3, -2.6], ["lounge", 4.3, -21.2], ["plant", 7.2, -11.4], ["plant", 1.4, -11.4], ...[10.6, 14.2, 19].map((x) => ["table", x, -12.55]), ...[24.3, 26.3, 28.3].map((x) => ["cage", x, -21.4]), ["control", 13.1, -2.2],
  ...[[-1.3, 3.7], [-1.3, 1.9], [28.3, 2.6], [28.3, -4.6], [-9.9, 9.1], [-.2, 9.1], [2.6, 9.1], [7.6, 9.1], [10.5, 9.1], [17.4, 9.1], [24.6, 9.1], [28.3, 9.1]].map(([x, z]) => ["pallet", x, z]),
  ...[[-5.2, 9.1], [12.3, 9.1], [26.3, 9.1], [.1, 21.4], [28.4, 20.2], [-28.6, 3.8], [-9.4, 21.4], [-7.9, 21.4], [-6.4, 21.4]].map(([x, z]) => ["cage", x, z]), ["arm", -4.4, .3], ["wrap", 4.9, 19], ["tele", 24.5, 18.9],
];
const lane = 2.8, HAND_DOOR = { 1: [[.3, -12.7], [lane, -11.5]], 2: [[.3, -12.6], [lane, -11.5]], 3: [[lane, -10.2]], 4: [[8.3, -13.7], [8.3, -9.6], [lane, -9]], 5: [[22.8, -10.4], [21, -9.1], [lane, -9]], 6: [[8.3, -9.6], [lane, -9]], 7: [[.3, 0], [lane, 0]], 8: [[5.2, 2.6], [lane, 2.6]], 9: [[24, 6.8], [lane, 6.5]], 10: [[-31.4, 3.6], [-30, 6.4], [lane, 6.5]], 11: [[-15, 7.6], [lane, 6.5]], 12: [[-5, 7.6], [lane, 6.5]], 13: [[5, 7.6], [lane, 6.5]], 14: [[19, 7.6], [lane, 6.5]] };
export const RX = 61, RZ = 47;
/** a small raft in front of the hub: devices whose place is not known */
export const RAFT = [-29, 26.6, -10.5, 31.6];
// side of the hub, x, z, turned
export const TRUCKS = [["ล่าง", 14.5, 24.2, 0], ["ล่าง", 24.5, 24.2, 0], ["ล่าง", -4, 24.2, 0], ["ล่าง", 5.2, 24.2, 0], ["บน", -14, -24.2, PI], ["บน", 14, -24.2, PI], ["บน", 0, -24.2, PI], ["บน", -25, -24.2, PI], ["บน", 25, -24.2, PI], ["ขวา", 31.2, 0, PI / 2], ["ขวา", 31.2, -13, PI / 2], ["ขวา", 31.2, 13, PI / 2], ["ซ้าย", -31.2, -13, -PI / 2], ["ซ้าย", -31.2, 14, -PI / 2]];

/** the strips of the drawing that hold the office are stretched to a useful size, the rest gives a little */
const strip = (a, len, all, want, half) => { const more = Math.max(0, want - len); return (v) => ((v < a ? v : v < a + len ? a + (v - a) * (len + more) / len : v + more) / (all + more) * 2 - 1) * half; };
/** the zones of the drawing grow into the empty floor around them, never into each other */
function grow(Z) {
  for (let pass = 0; pass < 2; pass++) for (const z of Z) for (const [p, l, q, m, end] of [["x", "w", "y", "h", 462], ["y", "h", "x", "w", 346]]) {
    const near = Z.filter((o) => o !== z && o[q] < z[q] + z[m] && z[q] < o[q] + o[m]), lo = Math.max(0, ...near.filter((o) => o[p] + o[l] <= z[p] + 1).map((o) => o[p] + o[l] + 4)), hi = Math.min(end, ...near.filter((o) => o[p] >= z[p] + z[l] - 1).map((o) => o[p] - 4));
    const a = clamp((z[p] - lo) / (lo <= 0 ? 1 : 2), 0, 7), b = clamp((hi - z[p] - z[l]) / (hi >= end ? 1 : 2), 0, 7); z[p] -= a; z[l] += a + b;
  }
}
/** the office: a house to rest in, mats, chargers with a queue, a stage beside the bin. All from the one it was made for */
function officeOf([x0, z0, x1, z1]) {
  const w = x1 - x0, h = z1 - z0, k = Math.min(1, w / 18, h / 14.5), at = (x, z) => [x0 + (x + 29.5) * w / 18, z0 + (z - 8) * h / 14.5];
  const row = (z, a, b, gap) => (i, n) => { const [p, y] = at(a, z), [q] = at(b, z), s = Math.min(gap * k, (q - p) / Math.max(1, n - 1)); return [p + s * i, y]; }, set = (...l) => (i) => at(...l[Math.min(i, l.length - 1)]);
  return { k, house: at(-25, 12), door: at(-24.8, 15.2), stage: at(-16.8, 19.4), bin: at(-12.8, 20.4), pods: [-18.6, -16.6, -14.6, -12.7].map((x) => at(x, 11.3)), mats: [-27.6, -25.2, -22.8].map((x) => at(x, 18.4)), plants: [at(-29, 16), at(-20.8, 15.2)], sign: { in: [...at(-25, 12), 4.7 * k], chg: [...at(-15.7, 10), 3.5 * k], low: [...at(-17, 14.9), .1], full: [...at(-16.8, 21.9), .1] },
    chg: set([-18.6, 11.3], [-16.6, 11.3], [-14.6, 11.3], [-12.7, 11.3], [-20.4, 12.6]), low: row(14.1, -19, -12.5, 1.6), look: row(16.5, -19.6, -12.5, 1.75), nap: set([-27.6, 18.4], [-25.2, 18.4], [-22.8, 18.4]), full: set([-17.9, 19.3], [-16.8, 19.8], [-15.7, 19.3], [-19.4, 20.8]), del: set([-13.4, 20.8], [-13.4, 18.4], [-20, 21.4]), in: () => at(-24.8, 15.2) };
}
/** put the zone's own furniture in: returns the part that stays free to walk on */
function furnish(z, kits, spots, got) {
  const [x0, z0, x1, z1] = z.r, w = x1 - x0, h = z1 - z0, x = (x0 + x1) / 2, f = [x0 + 1.1, z0 + 1.7, x1 - 1.1, z1 - 1]; z.acts = ["scan", "clip", "stack", "carry", "tape", "chat"];
  if (w < 4 || h < 4) { z.acts = ["scan", "clip"]; return f; }
  if (z.n === 8 && w >= 14 && h >= 12.5 && !got.control) { got.control = 1; const cz = z0 + 6.4; kits.push(["control", x, cz]); spots.type = [[-6.05, -1.7], [6.05, 1.9], [-6.05, 1.9], [6.05, -1.7]].map(([a, b]) => [x + a, cz + b, a < 0 ? PI / 2 : -PI / 2]); spots.drink.push([x - 2.7, z0 + 11.4, -.5, z.n]); z.acts = ["type", "clip", "drink"]; f[1] = z0 + 10.2; return f; }
  if (z.n === 3 && w >= 6.4 && h >= 9 && !got.lounge) { got.lounge = 1; kits.push(["lounge", x, z0 + 1.3], ["plant", x1 - .9, z1 - .9], ["plant", x0 + .9, z1 - .9]); spots.game = [[x - .9, z0 + 1.75, 0], [x + .9, z0 + 1.75, 0]]; spots.drink.push([x + 1.8, z0 + 7.1, -.4, z.n]); z.acts = ["game", "drink", "dance", "chat", "stretch"]; f[1] = z0 + 5.7; return f; }
  if (z.n === 2 && w >= 12 && h >= 5.2 && !got.loop) { got.loop = 1; const a = x0 + 2.4, b = x1 - 2.6, y = z0 + 3.1; kits.push(["loop", a, y, b]); spots.sort = [[a + 1.6, y - 2.45, 0], [b - 2.4, y - 2.45, 0], [x, y - 2.45, 0], [x + 1.5, y + 2.4, PI], [b - 1, y + 2.4, PI]]; z.acts = ["sort"]; return [x0 + 1, z0 + .4, x1 - 1, z0 + 1]; }
  const back = z0 + 1;
  if (z.door) for (let i = 0; i < Math.floor((w - 1) / 2.1); i++) kits.push([i % 3 === 2 ? "cage" : "pallet", x0 + 1.4 + i * 2.1, z0 + 1.1]);
  else if (w < 7) for (let i = 0; i < Math.floor((w - .6) / 2); i++) kits.push([i % 2 ? "pallet" : "cage", x0 + 1.2 + i * 2, z0 + 1.1]);
  else { const n = Math.max(1, Math.floor(w / 6)); for (let i = 0; i < n; i++) kits.push(["rack", x0 + w * (i + .5) / n, back, Math.min(5.6, w / n - 1.1)]); }
  f[1] = Math.min(z0 + 3.4, z1 - 1.4);
  if (w >= 13 && h >= 8) { z.acts.push("cart", "drive"); if (!z.door && !got.arm) { got.arm = 1; kits.push(["arm", x1 - 4, z0 + h * .58]); f[2] = x1 - 7.4; } else if (z.door && z1 > 20 && h >= 11.5 && !got.tele) { got.tele = 1; kits.push(["tele", x1 - 3.4, z1 - 4]); f[2] = x1 - 5.4; } }
  else if (h >= 13 && w >= 6 && !got.wrap) { got.wrap = 1; kits.push(["wrap", x, z1 - 3.4]); f[3] = z1 - 6.2; }
  return f;
}
/** zones: [{n, name, door, office, x, y, w, h}] in % of the drawing · aps: [{name, zone, x, y, own}] */
export function layout(zones, aps) {
  const Z = zones.filter((z) => z.w > 0 && z.h > 0).map((z) => ({ n: z.n, name: z.name || "", door: z.door, office: !!z.office, x: z.x * 4.62, y: z.y * 3.46, w: z.w * 4.62, h: z.h * 3.46, c: COLOUR[(z.n - 1 + 140) % 14] })), one = Z.find((z) => z.office); Z.forEach((z) => (z.office = z === one));
  const off = (z) => { const b = DRAWN[z.n - 1]; return b ? Math.abs(b[0] - z.x) + Math.abs(b[1] - z.y) + Math.abs(b[2] - z.w) + Math.abs(b[3] - z.h) : 1e9; }, hand = Z.length === 14 && new Set(Z.map((z) => z.n)).size === 14 && Z.every((z) => off(z) < 40) && !!one && one.n === 11;
  const L = { hand, zones: new Map(), aps: new Map(), kits: [], spots: { sort: [], type: [], game: [], drink: [] }, office: null, guard: null };
  const gp = Z.find((z) => z.n === 10 && !z.office && z.x + z.w / 2 < 90), old = new Map(Z.map((z) => [z, [z.x, z.y, z.w, z.h]]));
  let W = null;
  if (!hand) { W = [one ? strip(one.x, one.w, 462, 140, 29.5) : strip(0, 1, 462, 0, 29.5), one ? strip(one.y, one.h, 346, 105, 22.5) : strip(0, 1, 346, 0, 22.5)]; const l = Z.filter((z) => z !== gp); l.forEach((z) => { z.w = Math.min(z.w, 462 - z.x); z.h = Math.min(z.h, 346 - z.y); }); grow(l); }
  if (gp) { const cz = hand ? 1.8 : clamp(W[1](gp.y + gp.h / 2), -14, 14); gp.guard = true; L.guard = [-35.7, cz]; gp.r = [-39, cz - 3.4, -32.4, cz + 3.4]; gp.f = [-36.4, cz + .8, -34, cz + 2.6]; gp.acts = ["clip"]; }
  const got = {};
  for (const z of Z) {
    if (z !== gp) { if (hand) { Object.assign(z, HAND[z.n]); } else { z.r = [W[0](z.x), W[1](z.y), W[0](z.x + z.w), W[1](z.y + z.h)].map((v) => +v.toFixed(3)); if (z.office) { const [x0, z0, x1, z1] = z.r, w = x1 - x0, h = z1 - z0; z.f = [x0 + w * .53, z0 + h * .52, x1 - w * .08, z0 + h * .62]; z.acts = ["stretch"]; } else z.f = furnish(z, L.kits, L.spots, got); } }
    z.f = [Math.min(z.f[0], (z.f[0] + z.f[2]) / 2), Math.min(z.f[1], (z.f[1] + z.f[3]) / 2), Math.max(z.f[2], (z.f[0] + z.f[2]) / 2), Math.max(z.f[3], (z.f[1] + z.f[3]) / 2)]; L.zones.set(z.n, z);
  }
  if (hand) { L.kits = HAND_KITS; L.spots = HAND_SPOTS; } if (one) L.office = officeOf(one.r);
  for (const a of aps) {
    const z = L.zones.get(a.zone); if (!z || L.aps.has(a.name)) continue; const here = aps.filter((q) => q.zone === a.zone), i = here.indexOf(a), [x0, z0, x1, z1] = z.r, h = HAND_AP[a.name]; let p;
    if (z.guard) p = [-33.6 - i * 1.4, z0 + 1];
    else if (z.office) { const w = (x1 - x0) / 18; p = [x0 + 8.9 * w + i * (8.4 * w) / Math.max(1, here.length), z0 + 1 * L.office.k]; }
    else {
      const [ox, oy, ow, oh] = old.get(z), u = clamp((a.x * 4.62 - ox) / ow, 0, 1), v = clamp((a.y * 3.46 - oy) / oh, 0, 1); p = [x0 + u * (x1 - x0), z0 + v * (z1 - z0)];
      if (hand && h && h[0] === a.zone && (!a.own || Math.hypot(h[1] - p[0], h[2] - p[1]) < 7)) p = [h[1], h[2]]; else p = [clamp(p[0], x0 + .8, x1 - .8), clamp(a.own ? p[1] : p[1] - (z1 - z0) * .2, Math.max(z0 + .6, z.f[1] - .8), z1 - .8)];
    }
    // two signs never stand in each other
    for (let k = 0; k < 6; k++) for (const o of L.aps.values()) if (o.zone === a.zone && Math.hypot(o.p[0] - p[0], o.p[1] - p[1]) < 1.5) p = [clamp(p[0] + (p[0] < o.p[0] ? -1.6 : 1.6), x0 + .6, x1 - .6), clamp(p[1] + (k > 2 ? 1.3 : 0), z0 + .6, z1 - .6)];
    L.aps.set(a.name, { name: a.name, zone: a.zone, z, p });
  }
  const out = (z) => (z.guard ? [[-31.4, L.guard[1] + 1.8], [-29.9, L.guard[1] + 1.8]] : []);
  /** the way from one zone to another: along the lanes when there are any */
  L.route = (a, b, to) => (!a || !b || a === b ? [to] : hand ? [...HAND_DOOR[a.n], ...[...HAND_DOOR[b.n]].reverse(), to] : [...out(a), ...out(b).reverse(), to]);
  return L;
}
