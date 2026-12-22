// The cartoon hub of the status centre (docs/ideas/status-map.md, design 3): every device is a small animal in its own zone.
// Built into its own file (dist/toon.js) and loaded by wall.js only when that view opens, so no other page gets heavier.
import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
const PI = Math.PI, rnd = (a, b) => a + Math.random() * (b - a);
let seed = 7; const sr = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + (seed / 2147483647) * (b - a); };

/* ---------- shapes ---------- */
let Q = 1; // detail: lower when there are many devices
const col = (g, c, o = {}) => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute("uv"); if (o.s) g.scale(...(Array.isArray(o.s) ? o.s : [o.s, o.s, o.s])); if (o.r) { g.rotateX(o.r[0]); g.rotateY(o.r[1]); g.rotateZ(o.r[2]); } if (o.p) g.translate(...o.p); const k = new T.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([k.r, k.g, k.b], i * 3); g.setAttribute("color", new T.BufferAttribute(a, 3)); return g; };
const ball = (c, s, p, r) => { const m = Math.max(...[].concat(s)), n = Math.round((m > .3 ? 22 : m > .13 ? 14 : 9) * Q); return col(new T.SphereGeometry(1, n, Math.ceil(n * .7)), c, { s, p, r }); }, box = (c, s, p, r, rad = .06) => col(new RoundedBoxGeometry(...s, 2, Math.min(rad, ...s.map((v) => v / 2.1))), c, { p, r }), cyl = (c, a, b, h, p, r, n = 16) => col(new T.CylinderGeometry(a, b, h, n), c, { p, r });
const join = (...l) => mergeGeometries(l.flat());
const boltShape = new T.Shape([[.1, .5], [-.22, -.06], [-.02, -.06], [-.12, -.5], [.24, .1], [.03, .1], [.16, .5]].map((p) => new T.Vector2(...p)));
const bolt = new T.ExtrudeGeometry(boltShape, { depth: .08, bevelEnabled: false });
const flame = new T.LatheGeometry(new T.SplineCurve([[0, 0], [.17, .07], [.23, .25], [.17, .47], [.07, .7], [0, .9]].map((p) => new T.Vector2(...p))).getPoints(14), 12);

const pda = [box("#23303d", [.25, .42, .09], [0, -.5, .2], [-.5, 0, 0], .04), box("#58e6dc", [.19, .27, .03], [0, -.465, .25], [-.5, 0, 0], .01)];
/* ---------- the four animals: one per model, six colours each ---------- */
// coat = [body, belly, dark part (hood or ears), hands, scarf] · no plain red, orange or grey: those mean trouble
const COAT = {
  K3S: [["#ffc62e", "#ffe9a3", "#2a2021", "#2f8a5b", "#2f9e63"], ["#86d6a4", "#d9f5df", "#24443a", "#f2b632", "#ffc93c"], ["#86c9f5", "#dcf1ff", "#24375f", "#ffd34d", "#ff8fb0"], ["#ffa9c8", "#ffe3ee", "#5d2f45", "#7d6bd1", "#7fd0c0"], ["#bfa6f2", "#ebe1ff", "#3b2a63", "#5fc3b0", "#ffd34d"], ["#fff0cf", "#ffffff", "#6b4330", "#58a7d8", "#58a7d8"]],
  Q9: [["#8d5a40", "#f0d9c4", "#74462f", "#74462f", "#e5484d"], ["#c58d58", "#fbe8d0", "#a56f3e", "#a56f3e", "#2f9e8f"], ["#ecd3b0", "#fffaf0", "#cfae82", "#cfae82", "#4a90d9"], ["#7c98c4", "#e3edfb", "#5f7aa6", "#5f7aa6", "#ffc93c"], ["#9a6f98", "#f3e2f2", "#7c5279", "#7c5279", "#7fd0a0"], ["#7ea781", "#e7f4e3", "#5f8763", "#5f8763", "#ff8fb0"]],
  "95W": [["#fdfaf7", "#ffffff", "#ffb7c5", "#ffffff", "#ff7fa3"], ["#ffd3e0", "#fff3f7", "#ff8fb0", "#ffe3ec", "#6fb8ec"], ["#c4e5fa", "#f1faff", "#7fbde8", "#dff2ff", "#ffc93c"], ["#fff0a8", "#fffbe2", "#f0c94a", "#fff6cc", "#57b98a"], ["#dccbf8", "#f7f1ff", "#ab8be6", "#ece1ff", "#ffc93c"], ["#c8efd6", "#f3fdf6", "#74c795", "#e0f8e8", "#a683e3"]],
  CT48: [["#6d95d8", "#d6e5ff", "#5277b8", "#5277b8", "#ffc93c"], ["#a8714b", "#f3dcc4", "#875433", "#875433", "#57b98a"], ["#f0c05a", "#fff0c9", "#cf9a30", "#cf9a30", "#4a90d9"], ["#74c7ae", "#dcf7ee", "#4fa389", "#4fa389", "#ff8fb0"], ["#f3a8c4", "#ffe8f1", "#d67fa1", "#d67fa1", "#7d6bd1"], ["#fbf8f3", "#ffffff", "#33303a", "#33303a", "#e5484d"]],
};
const GHOST = ["#ffb9bd", "#ffdcdd", "#ff9da4", "#ffa9af", "#ff8790"], NAME = { K3S: "เป็ด", Q9: "นาก", "95W": "กระต่าย", CT48: "หมี" };
const FACE = { K3S: { x: .24, y: .53, z: .55, r: .155, bz: .52, top: .74 }, Q9: { x: .29, y: .58, z: .47, r: .14, bz: .45, top: .79 }, "95W": { x: .25, y: .55, z: .47, r: .14, bz: .45, top: .76 }, CT48: { x: .28, y: .57, z: .47, r: .135, bz: .46, top: .77 } };
const MOOD = { ok: "joy", run: "joy", job: "joy", chg: "mad", hot: "mad", full: "joy", app: "joy", truck: "joy", low: "sad", flap: "sad", off: "calm", flat: "sad", gone: "calm" };
const two = (f) => [-1, 1].flatMap(f), arc = (c, r, w, p, up) => col(new T.TorusGeometry(r, w, 6, 12, PI), c, { r: [0, 0, up ? 0 : PI], p });
const eyesOf = (f) => join(two((s) => [ball("#20130f", [f.r * .84, f.r * 1.08, f.r * .42], [s * f.x, f.y, f.z], [0, s * .28, 0]), ball("#ffffff", [f.r * .33, f.r * .37, f.r * .15], [s * f.x - f.r * .24, f.y + f.r * .42, f.z + f.r * .37]), ball("#ffffff", [f.r * .15, f.r * .16, f.r * .1], [s * f.x + f.r * .32, f.y - f.r * .45, f.z + f.r * .33]), ball("#7a4a33", [f.r * .5, f.r * .2, f.r * .1], [s * f.x, f.y - f.r * .62, f.z + f.r * .27])]));
const shutOf = (f) => join(two((s) => arc("#2a1c16", f.r * .72, .024, [s * f.x, f.y + .02, f.z + .07])));
const crossOf = (f) => join(two((s) => [-1, 1].map((k) => box("#2a1c16", [f.r * 1.7, .042, .04], [s * f.x, f.y, f.z + .07], [0, 0, k * .7], .015))));
const dizzyOf = (f) => join(two((s) => [ball("#ffffff", [f.r, f.r, f.r * .4], [s * f.x, f.y, f.z]), col(new T.TorusGeometry(f.r * .66, .02, 6, 16), "#2a1c16", { p: [s * f.x, f.y, f.z + f.r * .36] }), ball("#2a1c16", [f.r * .3, f.r * .3, f.r * .2], [s * f.x, f.y, f.z + f.r * .36])]));
const browOf = (f, m) => (m === "mad" || m === "sad" ? two((s) => ball("#2a1c16", [.095, .026, .03], [s * f.x, f.top + (m === "mad" ? -.03 : .01), f.bz], [0, 0, s * (m === "mad" ? .45 : -.4)])) : []);
const blush = (x, y, z) => two((s) => ball("#ff8f9c", [.115, .075, .045], [s * x, y, z], [0, s * .6, 0]));
const mouthOf = (y, z, m) => (m === "joy" ? [ball("#8e2436", [.12, .105, .07], [0, y, z]), ball("#ff8296", [.075, .045, .05], [0, y - .05, z + .035])] : m === "mad" ? [box("#ffffff", [.2, .075, .05], [0, y + .02, z + .03], null, .03)] : [arc("#3a221b", .06, .017, [0, y + (m === "sad" ? -.01 : .05), z + .055], m === "sad")]);
const HEAD = {
  K3S: ([b, , d], m) => [ball(d, [.71, .65, .63], [0, .55, -.1]), ball(b, [.6, .53, .5], [0, .44, .13]), ball(d, [.18, .05, .085], [-.14, 1.24, -.08], [0, 0, -.6]), ball(d, [.18, .05, .085], [.14, 1.24, -.08], [0, 0, .6]), blush(.41, .35, .5), ball("#ff9a2e", [.2, .075, .18], [0, .4, .63]), ...(m === "joy" ? [ball("#f07f1a", [.14, .045, .13], [0, .27, .6]), ball("#b5304a", [.125, .06, .09], [0, .33, .61])] : [ball("#f07f1a", [.16, .05, .13], [0, .35, .61])])],
  Q9: ([b, w, d], m) => [ball(b, [.68, .54, .55], [0, .5, 0]), ball(w, [.5, .25, .3], [0, .28, .31]), two((s) => [ball(w, [.2, .15, .16], [s * .14, .35, .48]), ball(b, [.14, .15, .09], [s * .56, .8, -.02]), ball(d, [.08, .09, .05], [s * .57, .8, .06])]), ball("#33201b", [.105, .075, .075], [0, .47, .63]), blush(.44, .37, .47), mouthOf(.19, .57, m)],
  "95W": ([b, w, d], m) => [ball(b, [.63, .54, .54], [0, .5, 0]), two((s) => [ball(b, [.15, .48, .1], [s * .27, 1.25, -.03], [0, 0, -s * .16]), ball(d, [.08, .34, .06], [s * .28, 1.25, .045], [0, 0, -s * .16]), ball(w, [.17, .13, .13], [s * .12, .34, .43])]), ball("#ff7f9d", [.07, .05, .05], [0, .43, .56]), blush(.41, .37, .44), mouthOf(.2, .5, m)],
  CT48: ([b, w, d], m) => [ball(b, [.67, .56, .56], [0, .5, 0]), two((s) => [ball(d, [.2, .2, .11], [s * .48, .98, 0]), ball(w, [.11, .11, .07], [s * .48, .98, .08])]), ball(w, [.29, .22, .2], [0, .33, .43]), ball("#26202b", [.1, .07, .06], [0, .45, .62]), blush(.45, .38, .42), mouthOf(.23, .59, m)],
};
const TAIL = { K3S: ([b]) => ball(b, [.17, .12, .22], [0, .62, -.52], [-.6, 0, 0]), Q9: ([, , d]) => [ball(d, [.16, .15, .4], [0, .3, -.6], [.35, 0, 0]), ball(d, [.12, .24, .12], [0, .5, -.92], [-.25, 0, 0])], "95W": ([, w]) => ball(w, [.18, .18, .18], [0, .52, -.48]), CT48: ([, , d]) => ball(d, [.13, .13, .13], [0, .5, -.5]) };
const scarf = (c) => [col(new T.TorusGeometry(.36, .1, 8, 20).rotateX(PI / 2), c, { s: [1.08, .95, 1], p: [0, 1.07, .02] }), ball(c, [.12, .1, .09], [.24, 1.02, .38]), box(c, [.17, .36, .07], [.32, .84, .43], [-.2, 0, .28], .03)];
const memo = {};
/** shapes of one look, made once and shared by every device that wears it */
function look(model, coat, m) {
  if (!HEAD[model]) model = "K3S"; const c = coat < 0 ? GHOST : COAT[model][coat % 6], f = FACE[model], get = (k, fn) => (memo[k + Q] ||= fn()), id = model + coat; const flatten = (...l) => join(l.flat(3));
  const foot = model === "K3S" ? (coat < 0 ? c[2] : "#ff9a2e") : c[3];
  return { body: get("b" + id, () => flatten(ball(c[0], [.55, .56, .49], [0, .68, 0]), ball(c[1], [.39, .43, .2], [0, .66, .34]), TAIL[model](c), scarf(c[4]))), head: get("h" + id + m, () => flatten(HEAD[model](c, m), browOf(f, m))), eyes: get("e" + model, () => eyesOf(f)), shut: get("s" + model, () => shutOf(f)), cross: get("x" + model, () => crossOf(f)), dizzy: get("d" + model, () => dizzyOf(f)),
    armR: get("r" + id, () => flatten(ball(c[0], [.15, .27, .15], [0, -.17, 0]), ball(c[3], [.155, .15, .155], [0, -.4, .05]), pda)), armL: get("l" + id, () => flatten(ball(c[0], [.15, .27, .15], [0, -.17, 0]), ball(c[3], [.155, .15, .155], [0, -.4, .05]))), foot: get("f" + id, () => flatten(ball(foot, [.18, .1, .27], [0, .1, .09]))) };
}
// a soft light edge, like felt
const soft = (m) => { m.onBeforeCompile = (h) => { h.fragmentShader = h.fragmentShader.replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n totalEmissiveRadiance += (diffuseColor.rgb * .75 + .1) * pow(1. - abs(dot(normalize(vViewPosition), normal)), 2.4) + diffuseColor.rgb * .1;"); }; return m; };
const M = (o) => new T.MeshStandardMaterial({ vertexColors: true, roughness: .78, side: T.DoubleSide, ...o });
const mats = { ok: soft(M()), hot: soft(M({ color: "#ffd9b8", emissive: "#7a2600", emissiveIntensity: .3 })), low: soft(M({ color: "#e3e1e4" })), off: soft(M({ color: "#b9c1cf" })), flat: soft(M({ color: "#f3d9d6" })), gone: soft(M({ transparent: true, opacity: .6, emissive: "#ff5a68", emissiveIntensity: .3 })), chg: soft(M({ emissive: "#5a4300", emissiveIntensity: .45 })) };
{ const p = flame.attributes.position, a = new Float32Array(p.count * 3), k = new T.Color(), y = new T.Color("#ffe14a"), o = new T.Color("#ff9a1f"), d = new T.Color("#ff4a14"); for (let i = 0; i < p.count; i++) { const h = p.getY(i) / .9; h < .45 ? k.lerpColors(y, o, h / .45) : k.lerpColors(o, d, (h - .45) / .55); a.set([k.r, k.g, k.b], i * 3); } flame.setAttribute("color", new T.BufferAttribute(a, 3)); }
// the diamond over the head of the device that is being looked at (like The Sims): every side has its own shade, so it shines while it turns
const GEM = (() => { const g = join(col(new T.ConeGeometry(.3, .5, 6, 1, true), "#fff", { p: [0, .75, 0] }), col(new T.ConeGeometry(.3, .5, 6, 1, true), "#fff", { r: [PI, 0, 0], p: [0, .25, 0] })), c = g.attributes.color, n = c.count / 3; for (let i = 0; i < n; i++) { const v = [1, .62, .85, .5, .95, .7][i % (n / 2) >> (n > 12 ? 1 : 0)] * (i < n / 2 ? 1 : .72); for (let k = 0; k < 3; k++) c.setXYZ(i * 3 + k, v, v, v); } return g; })();
const flat = (c, o = {}) => new T.MeshBasicMaterial({ color: c, ...o });
const FX = { f1: flat("#ffffff", { vertexColors: true, transparent: true, opacity: .93 }), bolt: flat("#ffd91a"), aura: flat("#ffe45c", { transparent: true, opacity: .5, side: T.DoubleSide }), shadow: flat("#3a2a12", { transparent: true, opacity: .2, depthWrite: false }), red: flat("#ff3b4a", { transparent: true, opacity: .8, side: T.DoubleSide, depthWrite: false }), pick: flat("#5dff6e", { side: T.DoubleSide, transparent: true, depthWrite: false }), c0: flat("#ff6f91"), c1: flat("#ffc93c"), c2: flat("#58b7f0"), c3: flat("#a97bf0"), dust: flat("#ffffff", { transparent: true, opacity: .7 }) };
function tex(fn, s = 128) { const c = document.createElement("canvas"); c.width = c.height = s; fn(c.getContext("2d"), s); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return new T.SpriteMaterial({ map: t, depthTest: false }); }
const word = (t, c, f = 100) => tex((g, s) => { g.font = `900 ${f}px Arial`; g.textAlign = "center"; g.textBaseline = "middle"; g.lineJoin = "round"; g.lineWidth = 18; g.strokeStyle = "#fff"; g.strokeText(t, s / 2, s / 2); g.fillStyle = c; g.fillText(t, s / 2, s / 2); });
const SP = { q: word("?", "#ff3b4a"), z: word("z", "#5b7bd6", 90), note: tex((g) => { for (const [c, w] of [["#fff", 22], ["#ff7a3d", 9]]) { g.strokeStyle = g.fillStyle = c; g.lineWidth = w; g.lineCap = g.lineJoin = "round"; g.beginPath(); g.moveTo(62, 92); g.lineTo(62, 24); g.quadraticCurveTo(70, 44, 92, 50); g.stroke(); g.beginPath(); g.ellipse(48, 94, w > 9 ? 23 : 16, w > 9 ? 18 : 12, -.3, 0, 7); g.fill(); } }), bat: tex((g, s) => { g.lineWidth = 9; g.fillStyle = "#fff"; g.strokeStyle = "#e23a3a"; g.beginPath(); g.roundRect(14, 38, 90, 52, 12); g.fill(); g.stroke(); g.fillStyle = "#e23a3a"; g.fillRect(106, 54, 11, 20); g.fillRect(25, 49, 14, 30); }), drop: tex((g) => { g.fillStyle = "#4db8ff"; g.strokeStyle = "#fff"; g.lineWidth = 7; g.beginPath(); g.moveTo(64, 14); g.quadraticCurveTo(108, 74, 64, 108); g.quadraticCurveTo(20, 74, 64, 14); g.fill(); g.stroke(); }), star: tex((g) => { g.fillStyle = "#ffd21f"; g.strokeStyle = "#fff"; g.lineWidth = 8; g.lineJoin = "round"; g.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 24 : 54, a = i / 10 * PI * 2 - PI / 2; g.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r); } g.closePath(); g.stroke(); g.fill(); }) };
const G = { bin: join(cyl("#4c8df0", .62, .5, 1.15, [0, .6, 0], null, 20), cyl("#2f62b8", .68, .68, .14, [0, 1.18, 0], null, 20), cyl("#16233f", .55, .55, .04, [0, 1.25, 0], null, 20), ...[-.3, 0, .3].map((x) => box("#dbe8ff", [.09, .7, .06], [x, .6, .56 - Math.abs(x) * .3]))), bit: new T.BoxGeometry(.13, .07, .02), ring: new T.RingGeometry(.62, .8, 32).rotateX(-PI / 2), disc: new T.CircleGeometry(.62, 24).rotateX(-PI / 2), halo: new T.TorusGeometry(.62, .035, 8, 32).rotateX(PI / 2), puff: new T.SphereGeometry(.16, 8, 6),
  boxes: join(box("#d9a05b", [.8, .5, .7], [0, .25, 0]), box("#fff1d6", [.12, .51, .71], [0, .25, 0]), box("#c98a45", [.66, .44, .6], [.06, .72, 0], [0, .3, 0]), box("#e4b06e", [.5, .4, .5], [-.05, 1.14, 0], [0, -.25, 0]), box("#58a7d8", [.13, .41, .51], [-.05, 1.14, 0], [0, -.25, 0])),
  alien: join(ball("#9a5cff", [.3, .25, .27], [0, .24, 0]), ball("#ffffff", [.13, .14, .08], [0, .28, .22]), ball("#1b0b38", [.075, .09, .06], [0, .28, .28]), cyl("#9a5cff", .025, .025, .24, [-.12, .52, 0], [0, 0, .3]), cyl("#9a5cff", .025, .025, .24, [.12, .52, 0], [0, 0, -.3]), ball("#7dff6a", .06, [-.16, .65, 0]), ball("#7dff6a", .06, [.16, .65, 0])),
  gift: join(box("#ff6f91", [.52, .4, .52], [0, 0, 0]), box("#ffffff", [.1, .41, .53], [0, 0, 0]), box("#ffffff", [.53, .41, .1], [0, 0, 0]), col(new T.SphereGeometry(1, 16, 8, 0, PI * 2, 0, PI / 2), "#58c7ff", { s: [.6, .45, .6], p: [0, .75, 0] }), ...[-1, 1].map((s) => cyl("#ffffff", .012, .012, .75, [s * .36, .48, 0], [0, 0, -s * .62]))) };

/** one animal with its parts and the effects of its state */
function creature(model, kind, coat = 0, also = "") {
  const A = look(model, kind === "gone" ? -1 : coat, MOOD[kind]), root = new T.Group(), rig = new T.Group(), head = new T.Group(), m = mats[kind] || (kind === "truck" ? mats.ok : mats.ok), mk = (g, p, par = rig, mm = m) => { const x = new T.Mesh(g, mm); if (p) x.position.set(...p); par.add(x); return x; };
  root.add(rig); head.position.y = 1.02; rig.add(head);
  const o = { root, rig, head, body: mk(A.body), aL: mk(A.armL, [-.5, .98, .04]), aR: mk(A.armR, [.5, .98, .04]), fL: mk(A.foot, [-.23, 0, 0]), fR: mk(A.foot, [.23, 0, 0]), fx: [], kind, t: rnd(0, 9) };
  mk(A.head, null, head); o.eyes = mk(kind === "flap" || also.includes("flap") ? A.dizzy : A.eyes, null, head); o.shut = mk(kind === "flat" ? A.cross : A.shut, null, head); const asleep = kind === "off" || kind === "flat"; o.eyes.visible = !asleep; o.shut.visible = asleep;
  o.shadow = mk(G.disc, [0, .03, 0], root, FX.shadow); o.shadow.renderOrder = 1;
  const sp = (s, z = .7) => { const x = new T.Sprite(SP[s]); x.scale.set(z, z, 1); root.add(x); return x; };
  if (kind === "hot") { o.back = new T.Group(); root.add(o.back); [[-.98, .1, -.1, 1.7], [-.66, .1, -.4, 2.5], [-.3, .15, -.55, 3.1], [.08, .15, -.6, 3.6], [.42, .15, -.55, 2.9], [.74, .1, -.4, 2.4], [1.02, .1, -.1, 1.6], [-.62, 0, .5, .8], [.62, 0, .5, .8]].forEach(([x, y, z, k]) => { const g = mk(flame, [x, y, z], o.back, FX.f1); g.scale.set(k * .95, k, k * .5); g.userData.k = k; o.fx.push(g); }); }
  if (kind === "job") o.bits = Array.from({ length: 9 }, (_, i) => mk(G.bit, null, root, FX["c" + (i % 4)]));
  if (kind === "chg") { o.halo = mk(G.halo, [0, 2.4, 0], root, FX.aura); o.halo2 = mk(G.halo, [0, .2, 0], root, FX.aura); for (let i = 0; i < 6; i++) { const b = mk(bolt, null, root, FX.bolt); o.fx.push(b); } }
  if (kind === "low") { o.fx.push(sp("bat", .85), sp("drop", .34)); }
  if (kind === "gone") { o.fx.push(sp("q", 1)); }
  if (["gone", "flat", "truck"].includes(kind)) { o.red = mk(G.ring, [0, .06, 0], root, FX.red.clone()); o.red.renderOrder = 2; }
  if (kind === "flat") o.fx.push(sp("bat", .8), sp("star", .3), sp("star", .3));
  if (kind === "truck") o.fx.push(sp("q", .8));
  if (kind === "off") o.fx.push(sp("z", .6), sp("z", .6), sp("z", .6));
  if (kind === "flap") for (let i = 0; i < 4; i++) o.fx.push(sp("star", .34));
  if (kind === "del") o.fx.push(mk(G.bin, [.85, 0, 0], root));
  if (kind === "full") o.fx.push(mk(G.boxes, [0, 1.0, 0], head));
  if (kind === "app") o.fx.push(mk(G.alien, [0, 1.02, 0], head));
  if (kind === "job") o.fx.push(mk(G.gift, null, root));
  // a second state shows on top of the first: bolts beside the body while it charges, stars around the head while it drops in and out
  if (also.includes("chg")) o.zap = [1.15, .6, .6, .6].map((k) => { const b = mk(bolt, null, root, FX.bolt); b.scale.setScalar(k); return b; });
  if (also.includes("flap")) o.daze = [0, 1, 2, 3].map(() => sp("star", .34));
  for (let i = 0; i < 3; i++) { const p = mk(G.puff, null, root, FX.dust); p.visible = false; (o.puffs = o.puffs || []).push(p); }
  return o;
}
const sit = (o, q) => { const b = Math.sin(q * 1.6) * .018; o.rig.rotation.x = 0; o.rig.position.y = -.2; o.rig.scale.set(1 - b, 1 + b, 1 - b); o.fL.position.set(-.3, .36, .42); o.fR.position.set(.3, .36, .42); o.fL.rotation.x = o.fR.rotation.x = -1.15; o.aL.rotation.set(-.75, 0, .25); o.aR.rotation.set(-.75, 0, -.25); };
/** pose for this moment. v = speed in floor units a second (0 = standing) */
function pose(o, t, v) {
  const k = o.kind, q = t + o.t, run = v > 2.6, f = run ? 15 : k === "low" ? 4 : 4 + v * 3.4, s = v > .02 ? Math.sin(q * f) : 0, amp = run ? 1 : k === "low" ? .35 : .62, S = Math.sin;
  o.rig.rotation.set(0, 0, 0); o.rig.position.set(0, 0, 0); o.rig.scale.set(1, 1, 1); o.head.rotation.set(0, 0, 0); o.fL.rotation.x = o.fR.rotation.x = 0;
  o.fL.position.set(-.23, Math.max(0, s) * .22 * amp, s * .3 * amp); o.fR.position.set(.23, Math.max(0, -s) * .22 * amp, -s * .3 * amp);
  o.aL.rotation.set(-s * amp, 0, -.32); o.aR.rotation.set(s * amp, 0, .32);
  if (v > .02) { o.rig.position.y = Math.abs(S(q * f)) * (run ? .2 : .07); o.rig.rotation.z = s * .07; if (run) o.rig.rotation.x = .24; o.head.rotation.x = run ? -.35 : -.18; } else { const b = S(q * 2.4) * .02; o.rig.scale.set(1 - b, 1 + b, 1 - b); o.aL.rotation.x = -.15; o.aR.rotation.x = -.75; o.head.rotation.x = -.2 + S(q * .7) * .05; o.head.rotation.y = S(q * .5) * .25; }
  o.puffs.forEach((p, i) => { p.visible = run; const a = (q * 2.6 + i / 3) % 1; p.position.set((i - 1) * .2, .1 + a * .35, -.5 - a * .8); p.scale.setScalar(.5 + a); });
  const awake = !(k === "off" || k === "flat"); if (awake) { const bl = (q % 3.7) < .13; o.eyes.visible = !bl; o.shut.visible = bl; }
  if (k === "hot") { o.back.rotation.y = -o.root.rotation.y; o.fx.forEach((g, i) => { const z = g.userData.k; g.scale.set(z * (.95 + S(q * 9 + i) * .08), z * (1 + S(q * 12 + i * 2.1) * .16), z * .5); g.rotation.z = S(q * 6 + i) * .06; }); if (v < .02) { o.rig.position.x = S(q * 32) * .025; o.aL.rotation.z = -1.9 + S(q * 13) * .5; o.aR.rotation.z = 1.9 - S(q * 13) * .5; } }
  if (k === "low") { o.rig.rotation.x = .2; o.head.rotation.x = .38; o.head.rotation.z = S(q * 1.6) * .08; o.aL.rotation.set(-.55, 0, 0); o.aR.rotation.set(-.55, 0, 0); o.eyes.scale.y = .6; o.eyes.position.y = .2; if (v < .02) { sit(o, q); o.head.rotation.set(.3 + S(q * 1.4) * .04, 0, .1); } o.fx[0].position.set(0, 2.5 + S(q * 3) * .05, 0); o.fx[0].visible = q % .9 < .62; const a = q % 1.5 / 1.5; o.fx[1].position.set(.62, 1.75 - a * .6, .4); }
  if (k === "chg") { o.halo.position.y = 2.35 + S(q * 3) * .06; o.halo.scale.setScalar(1 + S(q * 6) * .07); const u = q * .8 % 1; o.halo2.position.y = .1 + u * 2; o.halo2.scale.setScalar(1.25 - u * .2); o.aL.rotation.z = -2.5; o.aR.rotation.z = 2.5; o.fx.forEach((b, i) => { if (!i) { b.position.set(0, 2.95 + S(q * 5) * .06, 0); b.rotation.y = S(q * 1.8) * .5; b.scale.setScalar(1.35 + (S(q * 17) > .6 ? .25 : 0)); return; } const a = q * 1.6 + i * 1.257; b.scale.setScalar(.5 + (i % 3) * .18); b.rotation.z = -Math.cos(a) * .5; b.position.set(Math.cos(a) * 1.02, 1.25 + (i % 3) * .5 + S(q * 4 + i) * .12, S(a) * .6); b.visible = S(q * 9 + i * 2) > -.55; }); }
  if (k === "gone") { o.rig.position.y = .55 + S(q * 1.8) * .18; o.fL.position.y = o.fR.position.y = -.1; o.aL.rotation.set(-1.4, 0, -.2); o.aR.rotation.set(-1.4, 0, .2); o.rig.rotation.z = S(q * 1.1) * .12; o.fx[0].position.set(0, 3.05 + S(q * 2.6) * .1, 0); }
  if (o.red) { const a = q * .75 % 1; o.red.scale.setScalar(.7 + a * 1.5); o.red.material.opacity = .85 * (1 - a); }
  if (k === "flat") { o.fL.position.set(-.23, 0, .25); o.fR.position.set(.23, .12 + S(q * 5) * .06, .3); o.rig.rotation.set(-.35, 0, PI / 2); o.rig.position.set(.95, .5, 0); o.aL.rotation.set(-.9, 0, -.2); o.aR.rotation.set(-1.2, 0, .5); o.head.rotation.set(-.1, 0, .12); o.fx[0].position.set(0, 1.75 + S(q * 3) * .05, 0); o.fx[0].visible = q % 1 < .7; [1, 2].forEach((i) => o.fx[i].position.set(-.65 + Math.cos(q * 3 + i * PI) * .5, 1.35, S(q * 3 + i * PI) * .25)); o.shadow.scale.set(1.8, 1, 1); }
  if (k === "off") { sit(o, q); o.head.rotation.set(.16, 0, .2 + S(q * 1.5) * .02); o.fx.forEach((z, i) => { const a = (q * .4 + i / 3) % 1; z.position.set(.5 + a * .5 + S(a * 6) * .1, 1.9 + a * 1.1, 0); z.scale.setScalar(.3 + a * .42); }); }
  if (o.zap) o.zap.forEach((b, i) => { if (!i) { b.position.set(-1, 2.1 + S(q * 4) * .06, .2); b.rotation.y = S(q * 1.8) * .4; b.scale.setScalar(1.15 + (S(q * 17) > .6 ? .2 : 0)); return; } const a = q * 1.6 + i * 2.09; b.position.set(Math.cos(a) * 1, .8 + i * .3, S(a) * .6); b.visible = S(q * 9 + i * 2) > -.55; });
  if (o.daze) o.daze.forEach((s2, i) => s2.position.set(Math.cos(q * 3.4 + i * PI / 2) * .75, 2.05 + S(q * 6 + i) * .06, S(q * 3.4 + i * PI / 2) * .5));
  if (k === "flap") { o.rig.rotation.z = S(q * 3.2) * .16; o.head.rotation.z = S(q * 3.2 + 1) * .2; o.fx.forEach((s2, i) => s2.position.set(Math.cos(q * 3.4 + i * PI / 2) * .75, 2.25 + S(q * 6 + i) * .06, S(q * 3.4 + i * PI / 2) * .5)); }
  // deleting: it leaps into the bin, the bin shakes, out it comes again until the job is over
  if (k === "del") { const u = q % 3 / 3, a = Math.min(1, Math.max(0, (u - .2) / .25)), b = Math.min(1, Math.max(0, (u - .78) / .2)), x = a - b, inn = a === 1 && b === 0; o.rig.position.set(-.75 + 1.6 * x, S(x * PI) * 1.5 + (inn ? .1 : x * .5), 0); o.rig.rotation.z = -S(x * PI) * .5; o.rig.scale.setScalar(1 - x * .55); o.rig.visible = !inn; o.aL.rotation.set(0, 0, -2.6); o.aR.rotation.set(0, 0, 2.6); o.shadow.position.x = -.75; o.fx[0].rotation.z = inn ? S(q * 30) * .07 : 0; }
  if (k === "full" && o.star) { o.rig.position.y = Math.abs(S(q * 3.4)) * .28; }
  if (k === "full") { o.fx[0].rotation.z = S(q * 2.6) * .09; o.aL.rotation.set(0, 0, -2.6); o.aR.rotation.set(0, 0, 2.6); }
  if (k === "app") { o.fx[0].position.y = 1.02 + Math.abs(S(q * 5)) * .14; o.fx[0].rotation.y = S(q * 2) * .6; if (v < .02) o.head.rotation.z = S(q * 9) * .06; }
  if (k === "job") { const a = Math.min(1, q % 3.4 / 2.4); o.fx[0].position.set(S(q * 2) * .16 * (1 - a), 4.2 - a * 1.75, .1); o.fx[0].rotation.z = S(q * 2) * .15 * (1 - a); o.aL.rotation.set(0, 0, -2.7); o.aR.rotation.set(0, 0, 2.7); o.head.rotation.x = -.25; o.bits.forEach((b, i) => { const a = (q * .45 + i / 9) % 1; b.position.set(S(i * 2.4) * 1.1 + S(q * 3 + i) * .08, 3 - a * 2.4, Math.cos(i * 2.4) * .45); b.rotation.set(q * 4 + i, q * 3, i); b.scale.setScalar(a > .9 ? (1 - a) * 10 : 1); }); }
  if (o.note) { const a = q * .5 % 1; o.note.position.set(.75 + a * .3, 1.8 + a * .8, .2); o.note.scale.setScalar(.5 * Math.sin(a * PI)); }
  if (k === "truck") { o.fx[0].position.set(0, 2.75 + S(q * 3) * .08, 0); o.aL.rotation.z = -2.4 + S(q * 9) * .4; }
}

/* ---------- the hub, built from the owner's zones and access points ---------- */
const KX = 1.2;     // the floor is this much wider than the drawing: more room for many devices
// the strips of the drawing that hold the office are stretched to a useful size, the rest gives a little: [across, down]
const strip = (a, len, all, want) => { const more = Math.max(0, want - len); return (v) => ((v < a ? v : v < a + len ? a + (v - a) * (len + more) / len : v + more) / (all + more) - .5) * all * .1; };
let warp = [strip(0, 1, 462, 0), strip(0, 1, 346, 0)];
const KY = 1.28;    // and this much deeper, so the tilted view still fills the screen
const w2 = (x, y) => [warp[0](x) * KX * 1.035, warp[1](y) * 1.05 * KY];
const PASTEL = ["#ffe2a8", "#cfe8c9", "#ffd0bd", "#c6e3f3", "#e3d3f3", "#d2ecdd", "#ffdcc0", "#cddcf7", "#f9d3dc", "#dff0cf", "#e6dcf2", "#f7e3b0", "#cde9e6", "#f4d6c2"];
const MAT = { x: -28.2, y: 25.6, w: 19, h: 4.6 };     // a small raft in front of the hub: devices whose place is not known
// the drawing the hub started with; while a zone still has this shape, animals walk along its aisles
const BASE = [[2, 1, 173, 63], [36, 69, 138, 41], [180, 7, 68, 80], [253, 0, 157, 64], [416, 2, 42, 88], [253, 69, 157, 39], [12, 122, 162, 96], [251, 120, 128, 98], [382, 110, 76, 135], [5, 227, 30, 26], [5, 259, 37, 78], [46, 263, 126, 75], [176, 262, 74, 80], [255, 262, 200, 80]];
const OUT = { 1: [[177, 45], [177, 92], [214, 97]], 2: [[177, 92], [214, 97]], 3: [[214, 91]], 4: [[250, 60], [250, 92], [214, 97]], 5: [[413, 60], [413, 106], [381, 109], [381, 250]], 6: [[250, 90], [214, 97]], 7: [[177, 170], [214, 170]], 8: [[248, 170], [214, 170]], 9: [[381, 170], [381, 250]], 10: [[38, 245], [38, 250]], 11: [[38, 290], [38, 250]], 12: [[100, 262], [100, 250]], 13: [[212, 262], [212, 250]], 14: [[320, 262], [320, 250]] };
const lights = (s) => { s.add(new T.HemisphereLight("#fff6e4", "#b9b49a", 1.55)); const d = new T.DirectionalLight("#fff0d8", 1.75); d.position.set(-22, 34, 20); s.add(d); const r = new T.DirectionalLight("#cfe6ff", .45); r.position.set(20, 12, -20); s.add(r); return d; };
const stat = M();
const crate = (x, z, s = 1, c = "#d9a05b") => [box(c, [.95 * s, .75 * s, .85 * s], [x, .15 + .37 * s, z]), box("#fff1d6", [.14 * s, .76 * s, .86 * s], [x, .15 + .37 * s, z])];
const plant = (x, z) => [cyl("#f4f1ea", .34, .26, .55, [x, .42, z]), ball("#59a95b", [.5, .62, .5], [x, 1.15, z]), ball("#79c46e", [.34, .4, .34], [x + .22, 1.45, z + .12])];
const rack = (x, z, w) => [...[-1, 1].flatMap((s) => [-.35, .35].map((d) => box("#3f7fc0", [.1, 2, .1], [x + s * w / 2, 1.1, z + d]))), ...[.55, 1.3, 2].map((y) => box("#f2a33c", [w, .1, .85], [x, y, z])), ...[.6, 1.35].flatMap((y) => Array.from({ length: Math.floor(w / .85) }, (_, i) => sr() < .82 ? box(["#d9a05b", "#c98a45", "#e4b06e", "#e8c48f"][Math.floor(sr(0, 4))], [.62, sr(.35, .58), .6], [x - w / 2 + .5 + i * .85, y + .26, z]) : null).filter(Boolean))];
const desk = (x, z) => [box("#f7ead3", [1.5, .1, .8], [x, .95, z]), ...[-1, 1].map((s) => box("#c9b28d", [.1, .8, .7], [x + s * .65, .55, z])), box("#2c3a49", [.75, .5, .06], [x, 1.4, z - .15]), box("#6fe6dc", [.65, .4, .03], [x, 1.4, z - .11]), box("#e9edf1", [.55, .04, .2], [x, 1.02, z + .18])];
/** the hub itself: a thin floating plan, open on every side. Nothing outside it: the page's own space shows around it */
function shell() { return [box("#e3e6f3", [49, .5, 37.6], [0, -.25, 0], null, .2), box("#39406e", [49.4, .7, 38], [0, -.8, 0], null, .3)]; }
const rim = () => join(box("#5ff0e2", [49.5, .14, .1], [0, -.6, 19.02], null, .04), box("#5ff0e2", [.1, .14, 38], [24.74, -.6, 0], null, .04));
/** the zones of the drawing grow into the empty floor around them, never into each other: room for more devices */
function grow(Z) {
  for (let pass = 0; pass < 2; pass++) for (const z of Z) for (const [p, l, q, m, end] of [["x", "w", "y", "h", 462], ["y", "h", "x", "w", 346]]) {
    const near = Z.filter((o) => o !== z && o[q] < z[q] + z[m] && z[q] < o[q] + o[m]), lo = Math.max(-2, ...near.filter((o) => o[p] + o[l] <= z[p] + 1).map((o) => o[p] + o[l] + 4)), hi = Math.min(end + 2, ...near.filter((o) => o[p] >= z[p] + z[l] - 1).map((o) => o[p] - 4));
    const a = Math.max(0, Math.min(7, (z[p] - lo) / (lo < 0 ? 1 : 2))), b = Math.max(0, Math.min(7, (hi - z[p] - z[l]) / (hi > end ? 1 : 2))); z[p] -= a; z[l] += a + b;
  }
}
/** the guard post (zone 10): its own small island outside the hub, with a hut, a barrier and a bridge over to the hub */
function guard(x0, z0, x1, z1) {
  const x = (x0 + x1) / 2, y = (z0 + z1) / 2, w = x1 - x0, h = z1 - z0, hx = x0 + 1.5, hz = z0 + 1.4, g = [box("#e3e6f3", [w + .8, .5, h + .8], [x, -.25, y], null, .2), box("#39406e", [w + 1, .7, h + 1], [x, -.8, y], null, .3), box("#c9cee6", [3, .3, 1.8], [x1 + 1, -.12, y + 1.2], null, .1)];
  g.push(box("#f7f4ee", [2, 1.1, 1.7], [hx, .7, hz], null, .08), box("#8fd6f2", [1.9, .8, 1.6], [hx, 1.6, hz], null, .05), ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => box("#f7f4ee", [.16, .9, .16], [hx + a * .92, 1.6, hz + b * .77])), box("#2f6fd6", [2.6, .3, 2.3], [hx, 2.15, hz], null, .12), ball("#ff4d5e", [.17, .2, .17], [hx, 2.42, hz]));
  g.push(box("#ffc928", [.35, 1, .35], [x1 - .35, .6, y + 2.3], null, .06), ...[0, 1, 2, 3, 4].map((i) => box(i % 2 ? "#ffffff" : "#ff4d5e", [.14, .16, .5], [x1 - .35, 1, y + 1.95 - i * .5], null, .03)));
  return g;
}
/** the office is a rest place: a room to vanish into, a floor to sleep on, chargers with a queue, and a stage beside the bin */
function denOf(z) {
  const [x0, z0] = w2(z.x, z.y), [x1, z1] = w2(z.x + z.w, z.y + z.h), sx = (x1 - x0) / 12.2, sy = (z1 - z0) / 7.8, at = (u, v) => [x0 + u * sx, z0 + v * sy];
  // n places side by side between two points: closer together when there are many
  const line = (u, v, u2, gap) => (i, n) => { const [a, y] = at(u, v), [b] = at(u2, v), s = Math.min(gap, (b - a) / Math.max(1, n - 1)); return [a + s * i, y]; };
  return { at, k: Math.min(1.3, sx, sy), door: at(2.6, 4.7), roof: at(2.6, 2.2), in: line(1.2, 2.2, 4.2, 1), nap: line(.9, 6.6, 5, 1.35), chg: line(6.3, 2, 11.4, 1.7), low: line(6, 3.9, 11.6, 1.25), look: line(5.9, 5.1, 11.6, 1.4), full: line(6.7, 6.6, 9.2, 1.5), del: line(9.6, 6.6, 11, 1.4), bin: at(10.9, 6.5) };
}
function office(z) {
  const d = denOf(z), k = d.k, [hx, hz] = d.roof, g = [box("#fff7ea", [4.4 * k, 2.3 * k, 3.4 * k], [hx, 1.3 * k, hz], null, .15), box("#7a6cf0", [4.9 * k, .35 * k, 3.9 * k], [hx, 2.6 * k, hz], null, .15), box("#9a8ff8", [3.6 * k, .3 * k, 2.8 * k], [hx, 2.9 * k, hz], null, .12)], f = hz + 1.7 * k;
  g.push(box("#3a2f63", [1.35 * k, 1.75 * k, .12], [hx, 1.03 * k, f]), box("#ffd98a", [1.1 * k, 1.55 * k, .14], [hx, .95 * k, f + .01]), ...[-1, 1].flatMap((s) => [box("#3a2f63", [.95 * k, .85 * k, .1], [hx + s * 1.45 * k, 1.45 * k, f]), box("#8fd6f2", [.78 * k, .68 * k, .12], [hx + s * 1.45 * k, 1.45 * k, f + .01])]), box("#ff9fb8", [1.5 * k, .05, .8 * k], [hx, .2, f + .6 * k], null, .02));
  for (let i = 0; i < 4; i++) { const [x, y] = d.nap(i, 4); g.push(box(["#a9d8f5", "#ffd0dc", "#cdebc0", "#ffe3a0"][i], [1.1 * k, .1, 1.5 * k], [x, .22, y], null, .04), box("#ffffff", [.7 * k, .16, .35 * k], [x, .3, y - .5 * k], null, .07)); }
  for (let i = 0; i < 4; i++) { const [x, y] = d.chg(i, 4), b = y - 1.25 * k; g.push(box("#2c3a64", [1.15 * k, 2 * k, .5 * k], [x, 1.1 * k, b], null, .12), box("#5dff9e", [.8 * k, .5 * k, .06], [x, 1.55 * k, b + .27 * k]), cyl("#4fe3d2", .62 * k, .7 * k, .1, [x, .22, y])); }
  const [a, y] = d.full(0, 3), [b] = d.full(2, 3); g.push(box("#ff9c5a", [b - a + 1.7 * k, .32, 1.6 * k], [(a + b) / 2, .3, y], null, .1), box("#fff1d6", [b - a + 1.4 * k, .1, 1.3 * k], [(a + b) / 2, .45, y], null, .04));
  return g;
}
/** floor and furniture of one zone. The first drawing's rooms keep their look; any other zone gets shelves or crates */
function room(z, i) {
  const [x0, z0] = w2(z.x, z.y), [x1, z1] = w2(z.x + z.w, z.y + z.h), w = x1 - x0, h = z1 - z0, x = x0 + w / 2, y = z0 + h / 2, n = z.base ? z.n : 0;
  const g = [box("#ffffff", [w, .2, h], [x, .05, y], null, .1), box(PASTEL[i % 14], [Math.max(.2, w - .28), .2, Math.max(.2, h - .28)], [x, .075, y], null, .09)], put = (...l) => g.push(...l.flat());
  if (w < 2.4 || h < 2.4) return g;
  if (z.office) put(office(z));
  else if (z.guard) put(guard(x0, z0, x1, z1));
  else if (n === 2) { put(box("#59636e", [w - 2, .35, 1], [x, .75, y - .7], null, .15), box("#39424c", [w - 2.2, .05, .7], [x, .94, y - .7])); for (let k = 0; k < 6; k++) put(box("#aab3bd", [.12, .5, .8], [x0 + 1.8 + k * (w - 3.6) / 5, .38, y - .7])); }
  else if (n === 8) { put(desk(x - 4.2, z0 + 1.7), desk(x - 1.4, z0 + 1.7), desk(x + 1.4, z0 + 1.7), desk(x + 4.2, z0 + 1.7), box("#2c3a49", [7.4, 2.1, .16], [x, 2.05, z0 + .4]), box("#123c4a", [7.1, 1.8, .05], [x, 2.05, z0 + .5]), plant(x0 + .6, z0 + 9), plant(x0 + w - .6, z0 + 9)); for (let k = 0; k < 12; k++) put(box(k % 4 === 1 ? "#ffc93c" : "#5fe6d8", [.32, .3 + sr(0, .95), .04], [x - 3 + k * .54, 1.75, z0 + .54], null, .02)); }
  else if (n === 3) put(box("#f08a6c", [3.4, .5, 1.1], [x, .45, z0 + .95], null, .2), box("#e5785a", [3.4, 1, .35], [x, .8, z0 + .5], null, .15), box("#f7ead3", [1.5, .12, .8], [x, .55, z0 + 2.2]), cyl("#c9b28d", .1, .1, .4, [x, .35, z0 + 2.2]), plant(x0 + .7, z0 + .8), plant(x0 + w - .7, z0 + .8));
  else if (z.door) for (let k = 0; k < Math.floor(w / 3.2); k++) put(crate(x0 + .9 + k * 3.4, z0 + .7, sr(.8, 1.05)), crate(x0 + 1.9 + k * 3.4, z0 + .7, sr(.65, .9), "#c98a45"));
  else if (w < 5) put(crate(x0 + .7, z0 + .7), crate(x0 + 1.75, z0 + .7, .8, "#c98a45"));
  else { const k = Math.max(1, Math.floor(w / 6)); for (let j = 0; j < k; j++) put(rack(x0 + w * (j + .5) / k, z0 + .65, Math.min(4.4, w / k - 1.2))); put(crate(x0 + w - .7, z0 + h - .7, .8)); }
  return g;
}
const pole = ([x, y]) => [cyl("#ffffff", .07, .09, 2.5, [x, 1.35, y]), cyl("#dfe6ec", .3, .36, .14, [x, .2, y]), box("#ffffff", [.85, .28, .5], [x, 2.65, y], null, .13), ball("#35c9ba", .07, [x, 2.65, y + .27]), ...[-1, 1].map((s) => cyl("#ffffff", .035, .035, .5, [x + s * .28, 2.98, y], [0, 0, -s * .25]))];
// only the back of the truck: the open bed with its riders
const truckG = () => join(box("#ffc928", [2.9, 1.7, .3], [0, 1.2, 3.7], null, .1), ...[-1, 1].map((s) => box("#f7f4ee", [.14, 1, 3.7], [s * 1.35, .95, 1.8])), box("#d8d2c4", [2.8, .2, 3.7], [0, .4, 1.8]), ...[-1, 1].map((s) => cyl("#2e353d", .45, .45, .35, [s * 1.2, .1, 1.5], [0, 0, PI / 2])));
const SEAT = [[-.6, .9], [.6, .9], [0, 2.4]];

const coatOf = (s) => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h % 6; };
const modelOf = (m) => { m = String(m || "").toUpperCase(); return /Q9/.test(m) ? "Q9" : /95W/.test(m) ? "95W" : /CT48/.test(m) ? "CT48" : "K3S"; };
export const animal = (m) => NAME[modelOf(m)];
const TALL = { ok: 2.5, chg: 3.6, hot: 3.5, low: 3.1, full: 3.9, app: 3, gone: 3.8, flat: 2.4, off: 2.4, job: 4.4, del: 3, flap: 2.8, truck: 3.4 };
const GEMS = Object.fromEntries(Object.entries({ ok: "#3dff57", am: "#ffc21a", bad: "#ff4256", off: "#b9c8dc" }).map(([k, c]) => [k, flat(c, { vertexColors: true, transparent: true, opacity: .93, depthTest: false })]));
const STAYS = ["gone", "flat", "off", "chg", "job", "truck", "del"];

/** the living map inside `box`. cb: on() = is it on screen, pick(serial), none() = empty place clicked, speed(pictures a second).
 *  Throws when the browser cannot draw 3D: wall.js then keeps the plain dots. */
export function start(host, cb) {
  const cv = document.createElement("canvas"), over = document.createElement("div"), say = document.createElement("div");
  cv.setAttribute("role", "img"); cv.setAttribute("aria-label", "แผนที่ฮับ แต่ละเครื่องเป็นตัวการ์ตูนในโซนของตัวเอง"); over.className = "wover"; say.className = "tsay"; say.setAttribute("role", "status");
  const ren = new T.WebGLRenderer({ canvas: cv, antialias: true, alpha: true });
  host.replaceChildren(cv, over, say);
  ren.shadowMap.enabled = true; ren.shadowMap.type = T.PCFSoftShadowMap; ren.shadowMap.autoUpdate = false;
  const scene = new T.Scene(); ren.setClearColor(0, 0);
  const sun = lights(scene); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -42, right: 42, top: 38, bottom: -38, far: 110 }); sun.shadow.bias = -.0008; sun.shadow.normalBias = .04; sun.shadow.radius = 5;
  const still = matchMedia("(prefers-reduced-motion:reduce)").matches, tag = (c, t) => { const e = document.createElement("div"); e.className = c; e.textContent = t || ""; e.style.opacity = 0; over.append(e); return e; };
  let Z = [], AP = new Map(), hub = null, key = "", D = new Map(), first = true;
  const land = new T.Mesh(join(shell()), stat); const edge = new T.Mesh(rim(), flat("#ffffff", { vertexColors: true })); land.scale.x = edge.scale.x = KX; land.scale.z = edge.scale.z = KY; land.castShadow = land.receiveShadow = true; scene.add(land, edge);
  const mat = new T.Mesh(join(box("#d9dcf0", [MAT.w, .5, MAT.h], [MAT.x + MAT.w / 2, -.77, MAT.y + MAT.h / 2], null, .2), box("#39406e", [MAT.w - 1, 1, MAT.h - 1], [MAT.x + MAT.w / 2, -1.4, MAT.y + MAT.h / 2], null, .4), box("#c3b8f5", [MAT.w - .6, .06, MAT.h - .6], [MAT.x + MAT.w / 2, -.51, MAT.y + MAT.h / 2], null, .02)), stat); mat.receiveShadow = true; mat.visible = false; scene.add(mat);
  const matEl = tag("zn", "ไม่รู้โซน");
  // a device that got lost sits in the truck on the side of the hub where it was last seen
  const tg = truckG(), trucks = [...[-6, 4, 14, 23.5].map((x) => ["ล่าง", x, 19 * KY + .4, 0]), ...[-22, -11, 0, 11, 22].map((x) => ["บน", x, -19 * KY - .4, PI]), ...[-17, -6, 19].map((z) => ["ซ้าย", -29.8, z, -PI / 2]), ...[-16, 0, 16].map((z) => ["ขวา", 29.8, z, PI / 2])].map(([side, x, z, r]) => { const m = new T.Mesh(tg, stat); m.position.set(x, -.35, z); m.rotation.y = r; m.visible = false; m.userData = { side, x, z, r, load: [] }; scene.add(m); return m; });
  const bin = new T.Mesh(G.bin, stat); bin.scale.setScalar(1.25); bin.visible = false; scene.add(bin);
  const denEl = tag("den"), pods = tag("den s"), queue = tag("den s"), wait = tag("den s"), piles = new Map(); let den = null, focus = 0;
  [[denEl, "in"], [pods, "chg"], [queue, "low"], [wait, "full"]].forEach(([e, k]) => { e.onclick = () => { const z = Z.find((x) => x.office); if (z) cb.zone(z.n, k); }; });
  const glow = new T.Mesh(new T.PlaneGeometry(1, 1).rotateX(-PI / 2), flat("#3dff57", { transparent: true, opacity: .3, depthWrite: false })); glow.visible = false; glow.renderOrder = 1; scene.add(glow);
  /** a crowd is not drawn one by one: what does not fit stands in one pile with its number on it (costs nothing to draw) */
  const pile = (key, pos, l, n, k) => { let p = piles.get(key); if (!p) { p = { el: tag("pile") }; piles.set(key, p); } p.el.textContent = "+" + l.length; p.el.onclick = () => cb.zone(n, k); p.pos = pos; p.used = true; for (const d of l) { d.slot = pos; d.spot = "pile"; } };
  const belt = Array.from({ length: 5 }, (_, i) => { const m = new T.Mesh(join(crate(0, 0, .62, ["#d9a05b", "#e4b06e", "#c98a45"][i % 3])), stat); scene.add(m); return m; });

  function build(zones, aps) {
    const k = JSON.stringify([zones, aps]); if (k === key) return; key = k; seed = 7;
    const of = zones.find((z) => z.office && z.w > 0 && z.h > 0); warp = of ? [strip(of.x * 4.62, of.w * 4.62, 462, 160), strip(of.y * 3.46, of.h * 3.46, 346, 105)] : [strip(0, 1, 462, 0), strip(0, 1, 346, 0)];
    Z.forEach((z) => z.el.remove()); AP.forEach((a) => a.el.remove()); if (hub) { scene.remove(hub); hub.geometry.dispose(); }
    Z = zones.map((z) => { const o = { n: z.n, name: z.name, door: z.door, office: z.office, x: z.x * 4.62, y: z.y * 3.46, w: z.w * 4.62, h: z.h * 3.46 }, b = BASE[z.n - 1]; o.base = !!b && Math.abs(b[0] - o.x) + Math.abs(b[1] - o.y) + Math.abs(b[2] - o.w) + Math.abs(b[3] - o.h) < 6; o.el = tag("zn", String(z.n)); return o; });
    // the guard post stands outside the hub, level with its place on the drawing; its old spot goes to the zones around it
    const gp = Z.find((z) => z.n === 10 && !z.office && z.x + z.w / 2 < 90); if (gp) { Object.assign(gp, { guard: true, x: -72, y: gp.y + gp.h / 2 - 23, w: 54, h: 46 }); gp.el.textContent = "10 ป้อมยาม"; gp.el.style.fontSize = "13px"; }
    for (const z of Z) if (z.office) { z.el.textContent = z.n + " ออฟฟิศ"; z.el.style.fontSize = "14px"; }
    grow(Z.filter((z) => !z.guard)); const old = AP; AP = new Map();
    for (const a of aps) {
      const z = Z.find((x) => x.n === a.zone); if (!z) continue; const n = aps.filter((x) => x.zone === a.zone).length, tall = z.h > z.w * 1.2, [x, y] = z.guard ? w2(z.x + z.w * .62, z.y + z.h * .5) : w2(a.x * 4.62, a.y * 3.46), H0 = w2(0, z.y + z.h)[1] - w2(0, z.y)[1];
      // in the office the pole stands at the back wall, between the room and the chargers, so its sign is always free
      const here = aps.filter((q) => q.zone === a.zone), po = z.office && denOf(z).at(5.5 + 5.5 * here.indexOf(a) / here.length, .35);
      AP.set(a.name, { name: a.name, z, p: po || [x, a.own ? y : y - Math.min(H0 * .22 / (tall ? n : 1), 1.3)], hw: Math.max(.4, (w2(z.x + z.w, 0)[0] - w2(z.x, 0)[0]) / 2 / (tall ? 1 : n) - .8), hh: Math.max(.4, H0 / 2 / (tall ? n : 1) - .6), el: tag("ap no", a.name), n: 0 });
    }
    const oz = Z.find((z) => z.office); den = oz ? denOf(oz) : null; if (den) bin.position.set(den.bin[0], .17, den.bin[1]);
    const parts = [...Z.flatMap(room), ...[...AP.values()].flatMap((a) => pole(a.p))];
    if (parts.length) { hub = new T.Mesh(join(parts), stat); hub.castShadow = hub.receiveShadow = true; scene.add(hub); } else hub = null;
    const b = Z.find((z) => z.base && z.n === 2); belt.forEach((m) => (m.visible = !!b));
    ren.shadowMap.needsUpdate = true; mark1();
    for (const d of D.values()) { d.slot = null; d.path = []; d.trip = false; d.ap = AP.get(d.apn) || null; d.pos = spot(d.ap, d); }
    if (old.size && !AP.size) first = true;
  }
  const mid = (v, a, b) => (a > b ? (a + b) / 2 : Math.min(b, Math.max(a, v)));
  /** a free place near this access point: the best of a few tries, away from where the others stand or are going */
  function spot(a, me) {
    let best, far = -1; const near = [...D.values()].filter((e) => e !== me && e.ap === a && e.pos).map((e) => e.path.length ? e.path[e.path.length - 1] : e.pos);
    for (let i = 0; i < 10 && far < 2.2; i++) { const p = place1(a), l = Math.min(9, ...near.map((q) => Math.hypot(q[0] - p[0], q[1] - p[1]))); if (l > far) { far = l; best = p; } }
    return best;
  }
  function place1(a) {
    if (!a) return [MAT.x + rnd(1, MAT.w - 1), MAT.y + rnd(1.5, MAT.h - .7)];
    const [x0, y0] = w2(a.z.x, a.z.y), [x1, y1] = w2(a.z.x + a.z.w, a.z.y + a.z.h); return [mid(a.p[0] + rnd(-1, 1) * a.hw, x0 + .7, x1 - .7), mid(a.p[1] + .7 + Math.random() * a.hh * 1.6, y0 + 1.5, y1 - .6)];
  }
  function way(a, b, to) {
    if (!a || !b || a.z === b.z || !a.z.base || !b.z.base) return [to];
    const p = [...OUT[a.z.n]], q = [...OUT[b.z.n]].reverse(), mid = (p[p.length - 1][1] === 250) !== (q[0][1] === 250) ? [[214, 250]] : []; return [...[...p, ...mid, ...q].map((c) => w2(...c)), to];
  }
  const len = (from, l) => l.reduce((s, p) => { s.v += Math.hypot(p[0] - s.p[0], p[1] - s.p[1]); s.p = p; return s; }, { p: from, v: 0 }).v;
  const dress = (d, size) => { if (d.c) scene.remove(d.c.root); d.c = creature(modelOf(d.r.m), d.k, coatOf(d.r.s), d.r.also); d.c.root.scale.setScalar(size); d.sz = size; scene.add(d.c.root); };
  let sayT = 0; const tell = (t) => { say.textContent = t; say.classList.add("on"); clearTimeout(sayT); sayT = setTimeout(() => say.classList.remove("on"), 6000); };

  /** rows: {s, m, name, k (what it does), g (colour), w (words), ap (access point name or "")} */
  function set(rows, zones, aps) {
    build(zones, aps);
    const size = rows.length > 80 ? .62 : rows.length > 40 ? .74 : rows.length > 15 ? .88 : 1, q0 = rows.length > 120 ? .45 : rows.length > 40 ? .6 : 1, seen = new Set(), moves = [];
    trucks.forEach((t) => (t.userData.load = []));
    Q = q0;
    for (const r of rows) {
      seen.add(r.s); let k = r.k; const a = AP.get(r.ap) || null; let d = D.get(r.s);
      if (k === "truck") { const p = a ? a.p : [0, 0], far = (x) => Math.hypot(x.userData.x - p[0], x.userData.z - p[1]), t = trucks.filter((x) => x.userData.side === r.side && x.userData.load.length < 3).sort((x, y) => far(x) - far(y))[0]; if (t) t.userData.load.push(r.s); else k = "gone"; }
      if (!d) { d = { path: [], wait: rnd(0, 4), v: 0, dir: 0, ap: a, apn: r.ap, el: tag("nm") }; d.el.append(document.createElement("b"), document.createElement("i")); d.el.dataset.s = r.s; d.el.onclick = () => cb.pick(r.s); d.pos = spot(a); D.set(r.s, d); }
      else if (d.apn !== r.ap) {
        // moved: far between two reports (30 s) is a run, near is a walk, and so is the way back of one that had been away (an estimate: only the access point is known)
        const to = spot(a, d), l = way(d.ap, a, to), from = d.ap; d.apn = r.ap; d.ap = a;
        if (first || still || document.hidden || !from || !a || r.k === "truck") { d.pos = to; d.path = []; d.trip = false; } else { d.path = l; const m = len(d.pos, l), fast = m > 20 && !["off", "flat", "gone", "truck"].includes(d.k); d.sp = fast ? Math.min(8, Math.max(3.6, m / 7)) : Math.min(2.4, Math.max(1.2, m / 11)); d.trip = true; if (from.z !== a.z) moves.push(`${r.name} ${d.sp > 2.6 ? "วิ่ง" : ""}ย้ายจากโซน ${from.z.n} ไปโซน ${a.z.n}`); }
      }
      const look = [k, r.m, size, q0, r.also].join(); d.r = r; if (d.look !== look) { d.look = look; d.k = k; dress(d, size); }
      d.el.className = "nm " + r.g; d.el.firstChild.textContent = r.name; d.el.lastChild.textContent = d.trip ? (d.sp > 2.6 ? "กำลังวิ่งไปโซน " : "กำลังเดินไปโซน ") + a.z.n : r.w;
    }
    Q = 1; homes(rows, size);
    for (const [s, d] of D) if (!seen.has(s)) { scene.remove(d.c.root); d.el.remove(); D.delete(s); }
    if (first) for (let i = 0, l = [...D.values()]; i < 40; i++) for (const d of l) for (const e of l) if (d !== e && !d.slot && d.ap === e.ap && Math.hypot(d.pos[0] - e.pos[0], d.pos[1] - e.pos[1]) < 1.15 * size) d.pos = spot(d.ap, d);
    first = false; if (moves.length) tell(moves.length > 2 ? `${moves[0]} และอีก ${moves.length - 1} เครื่อง` : moves.join(" · "));
    AP.forEach((a) => { const n = rows.filter((r) => r.ap === a.name).length; if (a.n !== n) { a.n = n; a.el.textContent = a.name; if (n) { const b = document.createElement("b"); b.textContent = n; a.el.append(b); } a.el.className = n ? "ap" : "ap no"; } });
    mat.visible = rows.some((r) => !AP.has(r.ap)); run();
  }
  /** who goes where in the office: fine ones into the room, low battery in the queue, nearly full ones on the stage */
  function homes(rows, size) {
    const l = { in: [], nap: [], chg: [], low: [], look: [], full: [], del: [] };
    for (const r of rows) { const d = D.get(r.s); if (!den || !r.den) { d.slot = null; d.spot = ""; continue; } const g = { ok: "in", job: "look", off: "nap", gone: "nap", flat: "low", hot: "look", app: "look", flap: "look" }[d.k] || d.k, at = g === "look" && (r.also || "").includes("chg") ? "chg" : g; l[at === "nap" && l.nap.length > 3 ? "in" : at].push(d); }
    piles.forEach((p) => (p.used = false)); const ozn = (Z.find((z) => z.office) || {}).n, was = new Map([...D.values()].map((d) => [d, [d.slot, d.spot]])), CAP = { chg: 4, low: 5, look: 5, full: 3, del: 2 };
    for (const k in l) { const cap = CAP[k] || 1e9, n = Math.min(l[k].length, cap + 1), more = l[k].length > cap ? l[k].slice(cap) : []; l[k].forEach((d, i) => { d.spot = d.group = k; d.slot = den[k](Math.min(i, cap), n); }); if (more.length) pile("o" + k, den[k](cap, n), more, ozn, k); }
    // the other zones: as many as the floor around one access point takes; the ones with a problem are always among those that are drawn
    for (const a of AP.values()) {
      const all = [...D.values()].filter((d) => d.ap === a && !d.r.den && d.k !== "truck"), cap = Math.min(8, Math.max(4, Math.floor(a.hw * a.hh * 4 / (5.5 * size)))); if (all.length <= cap) continue;
      const bad = (d) => (d.r.g === "bad" ? 2 : d.r.g === "am" ? 1 : 0); all.sort((x, y) => bad(y) - bad(x) || (x.r.s < y.r.s ? -1 : 1));
      pile("a" + a.name, [a.p[0] + Math.min(1.4, a.hw), a.p[1] + .5], all.slice(cap), a.z.n, "");
    }
    piles.forEach((p, k) => { if (!p.used) { p.el.remove(); piles.delete(k); } });
    for (const [d, [slot, from]] of was) if (d.slot) {
      const k = d.spot; d.c.star = k === "full"; const goal = k === "in" ? den.door : d.slot;
      if (d.path.length && d.trip) d.path[d.path.length - 1] = goal; else if ((!slot && d.r.den) || first || still || ["off", "flat", "gone", "del"].includes(d.k)) { d.pos = d.slot; d.path = []; } else if (from === "in" && k !== "in") { d.pos = den.door; d.path = [goal]; }
    }
    const all = (k) => l[k].length; pods.textContent = "ที่ชาร์จ" + (all("chg") ? " " + all("chg") : ""); queue.textContent = "คิวชาร์จ " + all("low"); wait.textContent = "รอลบ" + (all("full") ? " " + all("full") : "");
    const quiet = l.in.filter((d) => d.k !== "ok").length; denEl.textContent = `ห้องพัก · ปกติ ${l.in.length - quiet}` + (quiet ? ` · ดับ ${quiet}` : ""); bin.visible = !!den && !l.del.length;
  }
  // footprints of the ones changing zone: they show where it came from and fade by themselves. One draw call, the oldest print is reused, so it never grows
  const PRINTS = 400, STAY = 20, born = new T.InstancedBufferAttribute(new Float32Array(PRINTS).fill(-99), 1), sole = join([[0, .16, .15, .2], [0, -.2, .11, .13]].map(([x, z, a, b]) => new T.CircleGeometry(1, 10).rotateX(-PI / 2).scale(a, 1, b).translate(x, 0, z)));
  sole.setAttribute("born", born);
  const prints = new T.InstancedMesh(sole, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { now: { value: 0 } },
    vertexShader: `attribute float born; uniform float now; varying float a; void main() { a = clamp(1. - (now - born) / ${STAY}., 0., 1.); gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }`,
    fragmentShader: "varying float a; void main() { if (a <= 0.) discard; gl_FragColor = vec4(.23, .16, .5, a * .8); }" }), PRINTS);
  prints.frustumCulled = false; prints.renderOrder = 2; scene.add(prints); let nPrint = 0; const foot = new T.Object3D();
  const tread = (d, now) => {
    if (!d.trip) { d.trod = null; return; } const gap = .75 * d.sz * (d.sp > 2.6 ? 1.5 : 1); if (d.trod && Math.hypot(d.pos[0] - d.trod[0], d.pos[1] - d.trod[1]) < gap) return;
    d.trod = d.pos; d.odd = !d.odd; const side = (d.odd ? .26 : -.26) * d.sz, i = nPrint++ % PRINTS;
    foot.position.set(d.pos[0] + Math.cos(d.dir) * side, .21, d.pos[1] - Math.sin(d.dir) * side); foot.rotation.y = d.dir; foot.scale.setScalar(d.sz * 1.45); foot.updateMatrix(); prints.setMatrixAt(i, foot.matrix); born.array[i] = now; prints.instanceMatrix.needsUpdate = born.needsUpdate = true;
  };
  function step(d, t, dt) {
    const floor = d.ap ? d.spot === "full" && !d.path.length ? .48 : .18 : -.5;
    if (d.slot && !d.path.length && d.k !== "truck") { const goal = d.slot, there = Math.hypot(goal[0] - d.pos[0], goal[1] - d.pos[1]) < .05; if (d.spot === "in") { if (!there) { if (Math.hypot(den.door[0] - d.pos[0], den.door[1] - d.pos[1]) > .1) d.path = [den.door]; else d.pos = goal; } } else if (!there) { if (d.spot === "pile" && !d.trip && d.inside) d.pos = goal; else d.path = [goal]; } }
    d.inside = !!d.slot && (d.spot === "in" || d.spot === "pile") && !d.path.length; d.c.root.visible = !d.inside;
    if (d.k === "truck") { const tr = trucks.find((x) => x.userData.load.includes(d.r.s)), n = tr ? tr.userData.load.indexOf(d.r.s) : 0; if (tr) { const [a, b] = SEAT[n], c = Math.cos(tr.rotation.y), s = Math.sin(tr.rotation.y); d.pos = [tr.position.x + a * c + b * s, tr.position.z - a * s + b * c]; } d.c.root.position.set(d.pos[0], tr ? tr.position.y + .5 : .15, d.pos[1]); d.c.root.scale.setScalar(d.sz * .8); d.c.root.rotation.y = 0; d.c.shadow.visible = false; pose(d.c, t, 0); return; }
    const turn = (a, k) => { d.dir += Math.atan2(Math.sin(a - d.dir), Math.cos(a - d.dir)) * Math.min(1, dt * k); };
    if (d.path.length) { const g = d.path[0], dx = g[0] - d.pos[0], dy = g[1] - d.pos[1], l = Math.hypot(dx, dy), v = d.trip ? d.sp : d.k === "low" ? .3 : .85; d.v = v; if (l < v * dt + .02) { d.pos = g; d.path.shift(); if (!d.path.length) { if (d.trip) d.el.lastChild.textContent = d.r.w; d.trip = false; d.wait = rnd(1.5, 6); d.v = 0; } } else { d.pos = [d.pos[0] + dx / l * v * dt, d.pos[1] + dy / l * v * dt]; turn(Math.atan2(dx, dy), 9); } }
    else { d.v = 0; turn(0, 4); if (!d.slot && !STAYS.includes(d.k) && !still && (d.wait -= dt) < 0) d.path = [spot(d.ap, d)]; }
    d.c.root.position.set(d.pos[0], floor, d.pos[1]); d.c.root.rotation.y = d.dir; d.c.root.scale.setScalar(d.sz * (d.spot === "full" ? 1.2 : 1)); if (!d.inside) pose(d.c, t, d.v);
  }

  /* camera, labels, clicks */
  const cam = new T.PerspectiveCamera(12, 1, 1, 700), view = { x: 0, z: 0, s: 1, far: 100, ox: 0, oy: 0, up: 1 }, aim = { ...view }, v3 = new T.Vector3(), rings = [], gems = [], ring0 = new T.Mesh(G.ring, FX.pick); ring0.renderOrder = 3;
  let W = 1, H = 1, sel = new Set(), hot = "", hover = "", found = null, show = "bad", saver = false, fresh = true;
  const place = () => { cam.updateProjectionMatrix(); cam.projectionMatrix.elements[8] += view.ox; cam.projectionMatrix.elements[9] += view.oy; const far = view.far / view.s, dir = v3.set(0, view.up, 1).normalize(); cam.position.set(view.x + dir.x * far, dir.y * far, view.z + dir.z * far); cam.lookAt(view.x, .5, view.z); cam.updateMatrixWorld(); };
  /** distance, shift and tilt that make the hub (with the raft or trucks when they are there) fill the picture both ways */
  function fit() {
    const pts = [[-24.8, 3, -18.9], [24.8, 3, -18.9], [-24.8, 1, 19], [-24.8, -1.2, 19], [24.8, -1.2, 19]].map(([x, y, z]) => [x * KX, y, z * KY]); for (const z of Z) if (z.guard) { const [a, b] = w2(z.x, z.y), c = w2(0, z.y + z.h)[1]; pts.push([a - .6, 2.4, b], [a - .6, -1.2, c + .5]); } if (mat.visible) pts.push([MAT.x, -1.6, MAT.y + MAT.h], [MAT.x + MAT.w, -1.6, MAT.y + MAT.h]); trucks.forEach((x) => { const u = x.userData; if (u.load.length) pts.push([u.x + Math.sin(u.r) * 4.6, u.side === "ล่าง" ? -.8 : u.side === "บน" ? 5 : 2, u.z + Math.cos(u.r) * 4.6]); });
    const keep = { ...view }; Object.assign(view, { x: 0, z: 0, s: 1, far: 100, ox: 0, oy: 0, up: 1 }); let a, b, c, d;
    for (let i = 0; i < 14; i++) { place(); a = c = 9; b = d = -9; for (const p of pts) { v3.set(...p).project(cam); a = Math.min(a, v3.x); b = Math.max(b, v3.x); c = Math.min(c, v3.y); d = Math.max(d, v3.y); } const fw = (b - a) / 1.97, fh = (d - c) / (2 - 36 / H); view.far *= Math.max(fw, fh); if (i < 11) view.up = Math.min(.86, Math.max(.6, view.up * (fw / fh) ** .8)); }
    const r = { x: 0, z: 0, s: 1, far: view.far, ox: (a + b) / 2, oy: (c + d) / 2, up: view.up }; Object.assign(view, keep); return r;
  }
  const tall = (d) => d.inside ? d.spot === "in" ? 3 * den.k : 2.2 : TALL[d.k] * d.sz * (d.spot === "full" ? 1.2 : 1);
  const scr = (x, y, z) => { v3.set(x, y, z).project(cam); return [(v3.x + 1) / 2 * W, (1 - v3.y) / 2 * H]; };
  function labels() {
    const nar = W < 640, used = [];
    const free = (x, y, w, h) => !used.some((u) => Math.abs(u[0] - x) < (u[2] + w) / 2 && Math.abs(u[1] - y) < (u[3] + h) / 2);
    // must: a marked device moves its name a little aside instead of losing it
    const put = (e, x, y, on, w, h, must) => { if (must && must !== "ap") y = Math.max(y, h + 6); if (w > 90 && x > 10 && x < W - 10) x = Math.min(W - w / 2 - 8, Math.max(w / 2 + 8, x)); let ok = on && x > 10 && x < W - 10 && y > 14 && y < H - 2; if (ok && w) { const o = (must === "ap" ? [[0, 0], [0, -19], [0, 19], [0, -38], [0, 38]] : must ? [[0, 0], [0, -38], [-w * .8, 12], [w * .8, 12], [-w, -26], [w, -26]] : [[0, 0]]).find(([a, b]) => y + b > h + 2 && (!a || (x + a > w / 2 && x + a < W - w / 2)) && free(x + a, y + b, w, h)); ok = !!o; if (ok) { x += o[0]; y += o[1]; used.push([x, y, w, h]); } } if (!ok) { if (e.on !== 0) { e.on = 0; e.style.opacity = 0; e.style.pointerEvents = "none"; } return; } if (e.on !== 1) { e.on = 1; e.style.opacity = 1; e.style.pointerEvents = ""; } e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%)`; };
    for (const z of Z) { const [x, y] = w2(z.x, z.y + z.h); put(z.el, ...scr(x + (z.guard ? 2.4 : z.office ? 1.9 : .75), z.office ? -.1 : .2, y - .15), true); }
    put(matEl, ...scr(MAT.x + 2.4, -.4, MAT.y + MAT.h - .2), mat.visible);
    // the access point signs come first: device names move aside for them, never the other way round
    for (const a of AP.values()) put(a.el, ...scr(a.p[0], 3.35, a.p[1]), !nar || view.s > 1.4, (a.n ? 36 : 14) + a.name.length * 6.6, 18, "ap");
    if (den) { const at = (e, p, h, w) => put(e, ...scr(p[0], h, p[1]), !nar || view.s > 1.4, w, 22, true); at(denEl, den.roof, 3.2 * den.k, 150); at(pods, den.chg(1.5, 4), 2.6 * den.k, 0); at(wait, [den.full(1, 3)[0], den.full(1, 3)[1] + 1], .1, 0); put(queue, ...scr(den.at(8.8, 4.5)[0], .1, den.at(8.8, 4.7)[1]), queue.textContent !== "คิวชาร์จ 0" && (!nar || view.s > 1.4)); }
    for (const p of piles.values()) put(p.el, ...scr(p.pos[0], .9, p.pos[1]), true, 44, 28, "ap");
    const l = [...D.values()], top = (d) => (sel.has(d.r.s) ? 4 : 0) + (d.r.s === hover ? 3 : 0) + (d.r.s === hot ? 8 : 0) + (d.r.g === "bad" ? 1 : 0);
    for (const d of l.sort((a, b) => top(b) - top(a))) {
      const s = d.r.s, p = d.c.root.position, [x, y] = scr(p.x, p.y + tall(d), p.z), mine = sel.has(s) || s === hover || s === hot;
      d.el.classList.toggle("sel", sel.has(s) || s === hot); const up = d.gem || 0; d.sx = x; d.sy = d.inside ? -999 : scr(p.x, p.y + 1.2 * d.sz, p.z)[1];
      put(d.el, x, y - up, (!found || found.has(s) || mine) && (mine || !!found || d.trip || d.spot === "full" || d.spot === "del" || !d.inside && ( show === "all" || (show === "bad" && d.r.g !== "ok"))) && (!nar || mine || d.r.g === "bad" || view.s > 1.4), nar ? 96 : Math.max(112, Math.min(250, 20 + d.r.w.length * 5.6)), 36, mine || d.r.g === "bad" || d.spot === "full" || d.spot === "del");
    }
  }
  const at = (e) => { const b = cv.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top; let m = "", s = 34 * Math.max(1, view.s * .8); for (const d of D.values()) { const l = Math.hypot(d.sx - x, d.sy - y); if (l < s) { s = l; m = d.r.s; } } return m; };
  /** the zone under the mouse: [number, "in" when it is the rest room] */
  function zoneAt(e) {
    const b = cv.getBoundingClientRect(), nx = (e.clientX - b.left) / b.width * 2 - 1, ny = 1 - (e.clientY - b.top) / b.height * 2;
    const hit = (y) => { const p = new T.Vector3(nx, ny, .5).unproject(cam).sub(cam.position), k = (y - cam.position.y) / p.y; return [cam.position.x + p.x * k, cam.position.z + p.z * k]; };
    if (den) { const [x, y] = hit(1.5 * den.k); if (Math.abs(x - den.roof[0]) < 2.4 * den.k && Math.abs(y - den.roof[1]) < 2.3 * den.k) return [Z.find((z) => z.office).n, "in"]; }
    const [x, y] = hit(.2), z = Z.find((q) => { const [x0, z0] = w2(q.x, q.y), [x1, z1] = w2(q.x + q.w, q.y + q.h); return x >= x0 && x <= x1 && y >= z0 && y <= z1; }); return z ? [z.n, ""] : null;
  }
  const mark1 = () => { const z = Z.find((q) => q.n === focus); glow.visible = !!z; if (z) { const [x0, z0] = w2(z.x, z.y), [x1, z1] = w2(z.x + z.w, z.y + z.h); glow.position.set((x0 + x1) / 2, .19, (z0 + z1) / 2); glow.scale.set(x1 - x0, 1, z1 - z0); } };
  cv.onmousemove = (e) => { hover = at(e); cv.style.cursor = hover || zoneAt(e) ? "pointer" : "default"; }; cv.onmouseleave = () => { hover = ""; }; cv.onclick = (e) => { const s = at(e); if (s) return cb.pick(s); const z = zoneAt(e); if (z) cb.zone(...z); else cb.none(); };

  /* the sheet that explains every pose: made only when somebody opens it */
  let sheet = null;
  function legend(el, items) {
    if (sheet) return; const c = document.createElement("canvas"), grid = document.createElement("div"); c.setAttribute("aria-hidden", "true"); grid.className = "tgrid"; el.replaceChildren(c, grid);
    const r2 = new T.WebGLRenderer({ canvas: c, antialias: true, alpha: true }), s2 = new T.Scene(), c2 = new T.PerspectiveCamera(20, 1, 1, 60); lights(s2);
    const g = [ball("#a9d47c", [1.9, .16, 1.15], [0, -.14, 0])]; for (const [x, z, h] of [[-1.35, -.2, .34], [-1.2, -.3, .5], [-1.05, -.2, .32], [1.2, .1, .3], [1.33, -.05, .46], [1.46, .08, .3]]) g.push(ball("#6bb155", [.075, h, .06], [x, h * .6, z], [0, 0, -x * .12])); s2.add(new T.Mesh(join(g), stat));
    const cells = items.map(([k, name, text], i) => { const o = creature(["K3S", "Q9", "95W", "CT48"][i % 4], k === "run" ? "ok" : k, i % 6), f = document.createElement("figure"), d = document.createElement("div"), t = document.createElement("figcaption"), b = document.createElement("b"); b.className = "p-" + k; b.textContent = name; t.append(b, text); f.append(d, t); grid.append(f); o.root.visible = false; s2.add(o.root); return { k, o, d }; });
    let lw = 0, lh = 0;
    sheet = (t) => {
      const w = c.clientWidth, h = c.clientHeight, b = c.getBoundingClientRect(); if (!w || b.bottom < 0 || b.top > innerHeight) return;
      if (w !== lw || h !== lh) { lw = w; lh = h; r2.setPixelRatio(Math.min(1.5, devicePixelRatio)); r2.setSize(w, h, false); }
      r2.setScissorTest(false); r2.clear(); r2.setScissorTest(true);
      for (const { k, o, d } of cells) { const r = d.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight) continue; const v = k === "run" ? 4.6 : k === "ok" ? .9 : k === "low" && t % 9 < 4 ? .3 : 0, a = r.width / r.height; o.root.visible = true; o.root.rotation.y = k === "run" ? .9 : v ? .45 : 0; pose(o, t, v); c2.aspect = a; c2.position.set(0, 4.2, 11.9 / Math.min(1, a * 1.15)); c2.lookAt(0, 1.62, 0); c2.updateProjectionMatrix(); r2.setViewport(r.left - b.left, b.bottom - r.bottom, r.width, r.height); r2.setScissor(r.left - b.left, b.bottom - r.bottom, r.width, r.height); r2.render(s2, c2); o.root.visible = false; }
    };
    run();
  }

  let live = false, last = 0, pr = Math.min(1.5, devicePixelRatio), seenN = 0, from = 0, slow = 0;
  /** every 2 seconds: tell how smooth it is, and draw fewer pixels when the computer is slow */
  function speed(ms) { seenN++; if (ms - from < 2000) return; const f = Math.round(seenN / (ms - from) * 1000); seenN = 0; from = ms; cb.speed(f); slow = !saver && f < 18 ? slow + 1 : 0; if (slow > 1 && pr > .75) { pr = pr > 1 ? 1 : .75; W = 0; slow = 0; } }
  let clock = 0;
  function frame(ms) {
    if (!cb.on()) { live = false; return; }
    requestAnimationFrame(frame); if (document.hidden) { from = ms; seenN = 0; last = ms; return; } if (ms - last < (saver ? 98 : 30)) return; speed(ms);
    const dt = Math.min(.1, (ms - last) / 1000), t = ms / 1000, w = cv.clientWidth, h = cv.clientHeight; last = ms; if (!w || !h) return;
    if (w !== W || h !== H) { W = w; H = h; ren.setPixelRatio(pr); ren.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); fresh = true; }
    trucks.forEach((x, i) => { x.visible = x.userData.load.length > 0; const u = x.userData, o = still ? 0 : .7 - .7 * Math.cos(t * .5 + i); x.position.set(u.x + Math.sin(u.r) * o, -.35 + (still ? 0 : Math.sin(t * .9 + i) * .16), u.z + Math.cos(u.r) * o); });
    prints.material.uniforms.now.value = clock += dt; for (const d of D.values()) { step(d, t, dt); tread(d, clock); }
    if (belt[0].visible) belt.forEach((b, i) => { const [x, y] = w2(46 + ((t * .06 + i / 5) % 1) * 118, 82.5); b.position.set(x, .82, y); });
    const one = sel.size === 1 && D.get([...sel][0]); const all = fit(); Object.assign(aim, all, one ? { x: one.pos[0], z: one.pos[1] - .3, s: Math.max(1.6, Math.min(2.6, 2.4 * all.far / 168)), ox: 0, oy: 0 } : {}); if (fresh) { fresh = false; Object.assign(view, aim); } for (const k in view) view[k] += (aim[k] - view[k]) * (still ? 1 : Math.min(1, dt * 3.5)); place();
    const mark = [...D.values()].filter((d) => sel.has(d.r.s) || (found && found.has(d.r.s)) || d.r.s === hover || d.r.s === hot); while (rings.length < mark.length) { const r = ring0.clone(); rings.push(r); const g = new T.Mesh(GEM, GEMS.ok); g.renderOrder = 6; gems.push(g); scene.add(r, g); }
    rings.forEach((r, i) => { const d = mark[i]; r.visible = !!d && !d.inside; if (d) { r.position.set(d.pos[0], d.c.root.position.y + .16, d.pos[1]); r.scale.setScalar(d.sz * (1.15 + Math.sin(t * 5) * .08)); } });
    // the diamond keeps a readable size on the screen however far the camera is, and drops in when the turn comes to this device
    for (const d of D.values()) d.gem = 0;
    gems.forEach((g, i) => {
      const d = mark[i]; g.visible = !!d; if (!d) return; const now = d.r.s === hot || d.r.s === hover, p = d.c.root.position, y = p.y + tall(d) + .1, unit = H / (2 * Math.tan(PI / 30) * cam.position.distanceTo(v3.set(p.x, y, p.z)));
      if (now && !d.was) d.at = t; d.was = now; const a = still ? 1 : Math.min(1, (t - (d.at ?? -9)) / .35), px = now ? 46 : 28, k = px / unit, bob = still ? 0 : (1 - a) * (1 - a) * 1.6 + (now ? Math.abs(Math.sin(t * 3.2)) * .16 * k : 0);
      g.material = GEMS[d.r.g] || GEMS.ok; g.scale.setScalar(k); g.position.set(p.x, y + bob, p.z); g.rotation.y = still ? 0 : t * 2.2; d.gem = px + 8;
    });
    for (const d of D.values()) if (!d.gem) d.was = false;
    ren.render(scene, cam); labels(); if (sheet) sheet(t);
  }
  function run() { if (live || !cb.on()) return; live = true; from = last = performance.now(); seenN = 0; requestAnimationFrame(frame); }
  const HOME = { in: ["in"], chg: ["chg"], low: ["low"], full: ["full", "del"], look: ["look"], del: ["del", "full"] };
  /** serials of the devices at one place of the office, piles included */
  const who = (k) => [...D.values()].filter((d) => d.r.den && HOME[k] && HOME[k].includes(d.group)).map((d) => d.r.s);
  return { set, legend, run, who, zone: (n) => { focus = n; mark1(); }, saver: (v) => { saver = v; slow = 0; }, names: (v) => { show = v; }, select: (s) => { sel = new Set(s); }, spot: (s) => { hot = s; }, find: (s) => { found = s; } };
}
