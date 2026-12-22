// The cast: four animals (one per PDA model), their joints, their props, and every pose.
import * as T from "three";
import { PI, clay, melt, patch, cut, ell, caps, smax, skin, slot, join, gBall, gBox, gSoft, gCyl, gArc, gTube, move } from "./sculpt.js";
const S = Math.sin, C = Math.cos, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ease = (x) => x * x * (3 - 2 * x), two = (f) => [-1, 1].flatMap(f);

/* ---------- palette: every device owns one row of colours, so any number of devices costs the same number of draw calls ---------- */
// 0 body 1 belly 2 dark part 3 hands and feet 4 scarf 5 white 6 ink 7 blush 8 beak or nose 9 screen 10 hat 11 mouth 12 vest 13 parcel 14 tape 15 vest stripe
const FIX = { 5: "#ffffff", 6: "#1d1210", 7: "#ff8c9b", 9: "#4ff0e0", 10: "#ffc928", 11: "#a3263d", 12: "#2a2d3a", 13: "#d99c58", 14: "#f7e6c4", 15: "#ffd21f" };
export const COAT = {
  K3S: [["#ffc62e", "#fff0bd", "#2b2224", "#ff9426", "#1fa565"], ["#7fd69f", "#e2f8e6", "#1f463a", "#ff9426", "#ffc93c"], ["#7cc4f7", "#e2f3ff", "#223764", "#ff9426", "#ff8fb0"], ["#ffa3c5", "#ffe8f1", "#5d2b45", "#ff9426", "#58c7b4"], ["#b99df5", "#efe6ff", "#38265f", "#ff9426", "#ffd34d"], ["#fff0cf", "#ffffff", "#6b4330", "#ff9426", "#4a9fd8"]],
  Q9: [["#8a5638", "#f4dcc4", "#6b3f28", "#6b3f28", "#e5484d"], ["#c98c53", "#fdead2", "#a3693a", "#a3693a", "#2f9e8f"], ["#eed3ab", "#fffaf0", "#cba678", "#cba678", "#4a90d9"], ["#7a98c8", "#e7f0fc", "#5a77a8", "#5a77a8", "#ffc93c"], ["#9d6d9a", "#f5e5f4", "#7a4d77", "#7a4d77", "#7fd0a0"], ["#7ba97e", "#e9f6e6", "#57835c", "#57835c", "#ff8fb0"]],
  "95W": [["#fbf7f4", "#ffffff", "#ffb3c3", "#ffffff", "#ff7fa3"], ["#ffcbdb", "#fff3f7", "#ff86a8", "#ffe3ec", "#6fb8ec"], ["#b9e0fa", "#f1faff", "#76b7e6", "#dff2ff", "#ffc93c"], ["#ffeb99", "#fffbe2", "#eec13c", "#fff6cc", "#57b98a"], ["#d6c2f8", "#f7f1ff", "#a583e6", "#ece1ff", "#ffc93c"], ["#bdebce", "#f3fdf6", "#6bc490", "#e0f8e8", "#a683e3"]],
  CT48: [["#6890d8", "#dbe8ff", "#4a6fb2", "#4a6fb2", "#ff8fb0"], ["#a86c45", "#f6e0c8", "#80502f", "#80502f", "#57b98a"], ["#f2bd50", "#fff2cd", "#ca932a", "#ca932a", "#4a90d9"], ["#6cc7ab", "#dff9f0", "#479e83", "#479e83", "#ff8fb0"], ["#f5a2c1", "#ffeaf2", "#d3769b", "#d3769b", "#7d6bd1"], ["#fbf8f3", "#ffffff", "#33303a", "#33303a", "#e5484d"]],
};
const ROWS = 640, pal = new Float32Array(ROWS * 16 * 4), palTex = new T.DataTexture(pal, 16, ROWS, T.RGBAFormat, T.FloatType); let rowN = 0;
const free = [];
function dye(row, model, coat, kind) {
  const c = COAT[model][coat % 6], k = new T.Color(), mix = new T.Color();
  for (let i = 0; i < 16; i++) {
    k.set(i < 5 ? c[i] : i === 8 ? (model === "K3S" ? "#ff9426" : "#2a1d20") : FIX[i]); let glow = i === 9 ? 1.1 : i === 5 ? .12 : i === 15 ? .22 : 0;
    if (kind === "gone") { mix.set(["#ff97a3", "#ffd9dc", "#ff6f80", "#ffb0b8", "#ff5a6e"][i] || k); k.lerp(mix, i < 5 ? 1 : i === 6 ? .25 : .6); glow = i === 6 ? 0 : .42; }
    if (kind === "off" && i !== 5) { k.lerp(mix.set("#8c9ab8"), .34); if (i === 9) { k.set("#1b2433"); glow = 0; } }
    if (kind === "flat") { k.lerp(mix.set("#b9a7ad"), .3); if (i === 9) { k.set("#241a1f"); glow = 0; } }
    if (kind === "low" && i === 9) { k.set("#ff5a4a"); glow = 1; }
    if (kind === "hot") { k.lerp(mix.set("#ff6a2a"), i < 5 ? .28 : 0); glow = Math.max(glow, i < 5 ? .22 : 0); }
    if (kind === "chg") glow = Math.max(glow, i < 5 ? .16 : 0);
    pal.set([k.r, k.g, k.b, glow], (row * 16 + i) * 4);
  }
  palTex.needsUpdate = true;
}
export const toy = new T.MeshStandardMaterial({ roughness: .5, metalness: 0, envMapIntensity: .32 });
toy.onBeforeCompile = (h) => {
  h.uniforms.pal = { value: palTex };
  h.vertexShader = h.vertexShader.replace("#include <common>", "#include <common>\nattribute float slot; attribute float row; uniform sampler2D pal; varying vec4 vPal;").replace("#include <begin_vertex>", "#include <begin_vertex>\n vPal = texelFetch(pal, ivec2(int(slot + .5), int(row + .5)), 0);");
  h.fragmentShader = h.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec4 vPal;").replace("#include <color_fragment>", "diffuseColor.rgb *= vPal.rgb;")
    .replace("#include <emissivemap_fragment>", "float rimK = pow(1. - abs(dot(normalize(vViewPosition), normal)), 3.); totalEmissiveRadiance += vPal.rgb * vPal.a + (vPal.rgb * .5 + .05) * rimK * .4;");
};

/* ---------- batches: one geometry, many wearers ---------- */
const batches = new Map(); let stage = null, far = false;
// parts too small to need a shadow of their own
const TINY = new Set(["eye", "shut", "happy", "cross", "swirl", "brow", "open", "smile", "frown", "grit", "jaw", "pen", "phones", "bow", "cup"]);
/** from far away everybody wears the light version of the same model */
export function detail(isFar) { if (far === isFar) return; far = isFar; for (const b of batches.values()) if (b.low) b.mesh.geometry = far ? b.low : b.geo; }
class Batch {
  constructor(geo, mat, cap = 48, low) { this.geo = geo; this.low = low; this.size = 0; this.mat = mat; this.nodes = new Set(); this.grow(cap); }
  grow(cap) {
    if (this.mesh) { stage.remove(this.mesh); this.mesh.dispose(); } this.cap = cap; this.row = new T.InstancedBufferAttribute(new Float32Array(cap), 1); this.geo.setAttribute("row", this.row); if (this.low) this.low.setAttribute("row", this.row);
    this.mesh = new T.InstancedMesh(far && this.low ? this.low : this.geo, this.mat, cap); this.mesh.frustumCulled = false; this.mesh.receiveShadow = this.mat === toy; this.mesh.castShadow = this.mat === toy && !this.tiny; this.mesh.count = 0; if (this.mat !== toy) this.mesh.renderOrder = 4; stage.add(this.mesh);
  }
  flush() {
    let n = 0; if (this.nodes.size > this.cap) this.grow(this.nodes.size + 24);
    for (const o of this.nodes) { if (!o.on || o.who.hidden || o.who.out) continue; this.mesh.setMatrixAt(n, o.matrixWorld); this.row.array[n++] = o.who.row; }
    this.mesh.count = n; if (n) { this.mesh.instanceMatrix.needsUpdate = true; this.row.needsUpdate = true; }
  }
}
export function flush() { for (const b of batches.values()) b.flush(); }
const SHAPES = {}, GLOW = {}, batch = (k) => { let b = batches.get(k); if (!b) batches.set(k, b = GLOW[k] ? new Batch(...GLOW[k](), 24) : solid(k)); return b; }, solid = (k) => { const hi = SHAPES[k](); clay.k = 1.75; const lo = SHAPES[k](); clay.k = 1; const b = Object.create(Batch.prototype); b.tiny = TINY.has(k); b.geo = hi; b.low = lo; b.mat = toy; b.nodes = new Set(); b.grow(48); return b; };

/* ---------- sculpting ---------- */
const body = melt(.32, ell([0, .58, 0], [.47, .43, .43]), ell([0, .98, -.01], [.33, .3, .3]));
const torso = (extra = []) => join(
  slot(skin(body, [-.6, .1, -.6, .6, 1.35, .6], .058), 0),
  slot(skin(patch(body, ell([0, .56, .42], [.33, .4, .4]), .014), [-.45, .1, 0, .45, 1.05, .6], .045), 1),
  slot(skin((x, y, z) => { const gap = .1 + Math.max(0, y - .74) * .55; let d = smax(body(x, y, z) - .05, y - 1.16, .03); d = smax(d, .5 - y, .03); return z > 0 ? smax(d, gap - Math.abs(x), .03) : d; }, [-.65, .4, -.65, .65, 1.25, .65], .042), 12),
  ...[.64, .86].map((h) => slot(skin((x, y, z) => { let d = smax(body(x, y, z) - .066, Math.abs(y - h) - .032, .015); return z > 0 ? smax(d, .13 + Math.max(0, h - .74) * .55 - Math.abs(x), .015) : d; }, [-.65, h - .08, -.65, .65, h + .08, .65], .03), 15)),
  // scarf and its loose end, a name badge
  slot(skin(melt(.1, (x, y, z) => Math.hypot(Math.hypot(x / 1.06, z) - .32, (y - 1.13 - z * -.05) / 1.1) - .105, ell([.2, 1.07, .33], [.12, .1, .09])), [-.55, .9, -.55, .55, 1.35, .55], .045), 4),
  slot(gSoft([.17, .36, .07], [.29, .86, .45], [-.16, .1, .26], .03), 4), slot(gSoft([.15, .19, .03], [-.26, .78, .445], [-.1, -.45, 0], .02), 5), slot(gBox([.1, .035, .012], [-.262, .81, .462], [-.1, -.45, 0]), 6), ...extra);
const upper = () => slot(skin(caps([0, .02, 0], [0, -.3, 0], .13, .115), [-.18, -.46, -.18, .18, .2, .18], .05), 0);
const fore = () => join(slot(skin(caps([0, 0, 0], [0, -.2, 0], .118, .105), [-.18, -.36, -.18, .18, .16, .18], .05), 0), slot(skin(melt(.07, ell([0, -.32, 0], [.135, .14, .125]), ell([.1, -.27, .07], [.055, .08, .055])), [-.2, -.5, -.2, .2, -.12, .2], .042), 3));
const leg = (web) => join(slot(skin(caps([0, 0, 0], [0, -.24, 0], .17, .14), [-.24, -.44, -.24, .24, .2, .24], .06), 0), slot(skin(web ? melt(.09, ell([0, -.37, .02], [.13, .09, .15]), ell([-.11, -.4, .17], [.075, .05, .15], [0, -.35, 0]), ell([0, -.4, .2], [.075, .05, .17]), ell([.11, -.4, .17], [.075, .05, .15], [0, .35, 0])) : melt(.08, ell([0, -.35, .06], [.17, .12, .25]), ell([0, -.28, -.02], [.14, .12, .15])), [-.3, -.55, -.28, .3, -.1, .45], .045), 3));

const HEADS = {
  K3S() {
    const f = melt(.2, ell([0, .5, 0], [.6, .54, .55]), ell([-.27, .33, .16], [.3, .24, .3]), ell([.27, .33, .16], [.3, .24, .3]));
    const face = melt(.12, ell([-.2, .56, .5], [.31, .3, .5]), ell([.2, .56, .5], [.31, .3, .5]), ell([0, .27, .5], [.5, .32, .52]));
    const hood = cut((x, y, z) => f(x, y, z) - .045, face, .06);
    const tuft = melt(.05, caps([0, 1.0, -.02], [-.03, 1.27, -.1], .075, .03), caps([.02, 1.0, -.02], [.19, 1.21, -.04], .07, .028), caps([-.02, 1.0, -.02], [-.22, 1.17, -.06], .065, .028));
    const beak = melt(.09, ell([0, .4, .6], [.2, .062, .19], [.12, 0, 0]), ell([0, .46, .54], [.09, .09, .1]));
    return { f, geo: [[skin(f, [-.8, -.15, -.75, .8, 1.15, .8], .06), 0], [skin(hood, [-.8, -.15, -.8, .8, 1.2, .8], .052), 2], [skin(tuft, [-.36, .9, -.2, .32, 1.36, .12], .034), 2], [skin(beak, [-.3, .28, .35, .3, .62, .86], .036), 8], ...two((s) => [[gBall([.016, .01, .02], [s * .05, .485, .635]), 6]])], eye: [.225, .55, .13], cheek: [.42, .36], mouth: [0, .335, .57], brow: .77 };
  },
  Q9() {
    const b = ell([0, .52, 0], [.62, .5, .52]), f = melt(.16, b, ell([-.3, .34, .14], [.34, .26, .34]), ell([.3, .34, .14], [.34, .26, .34]));
    const muz = melt(.09, ell([-.13, .33, .5], [.2, .155, .16]), ell([.13, .33, .5], [.2, .155, .16]), ell([0, .22, .44], [.19, .12, .14])), all = melt(.03, f, muz);
    const bib = patch(f, melt(.1, ell([0, .2, .4], [.44, .24, .4]), ell([0, .32, .5], [.3, .16, .3])), .014);
    return { f: all, geo: [[skin(melt(.07, f, ...two((s) => ell([s * .52, .85, -.05], [.15, .15, .09]))), [-.85, -.12, -.7, .85, 1.12, .75], .06), 0], [skin(bib, [-.6, -.1, 0, .6, .6, .75], .045), 1], [skin(muz, [-.4, .02, .2, .4, .56, .75], .042), 1], ...two((s) => [[gBall([.085, .09, .04], [s * .53, .86, .03]), 2]]), [skin(melt(.05, ell([0, .47, .62], [.11, .07, .07]), ell([0, .43, .63], [.05, .06, .05])), [-.2, .3, .5, .2, .6, .75], .032), 8], ...two((s) => [0, 1, 2].map((i) => [gCyl(.007, .004, .34, [s * .42, .36 - i * .055, .52], [0, s * .35, PI / 2 + s * (i - 1) * .16], 4), 5]))], eye: [.27, .6, .125], cheek: [.46, .4], mouth: [0, .2, .6], brow: .8 };
  },
  "95W"() {
    const f = melt(.18, ell([0, .5, 0], [.58, .52, .52]), ell([-.26, .33, .14], [.3, .24, .3]), ell([.26, .33, .14], [.3, .24, .3]));
    const muz = melt(.07, ell([-.1, .34, .46], [.145, .115, .13]), ell([.1, .34, .46], [.145, .115, .13]));
    return { f: melt(.03, f, muz), geo: [[skin(f, [-.75, -.12, -.7, .75, 1.12, .75], .06), 0], [skin(muz, [-.3, .15, .2, .3, .52, .7], .038), 1], [skin(melt(.03, ell([-.03, .45, .55], [.05, .04, .045]), ell([.03, .45, .55], [.05, .04, .045]), ell([0, .42, .56], [.03, .04, .035])), [-.12, .34, .46, .12, .53, .65], .026), 7], [gSoft([.1, .1, .04], [0, .2, .53], null, .015), 5], [gBox([.008, .09, .042], [0, .2, .531]), 6]], eye: [.25, .57, .13], cheek: [.43, .38], mouth: [0, .235, .54], brow: .78 };
  },
  CT48() {
    const b = melt(.2, ell([0, .5, 0], [.64, .52, .53]), ell([-.28, .32, .12], [.34, .26, .33]), ell([.28, .32, .12], [.34, .26, .33]));
    const muz = melt(.08, ell([0, .33, .45], [.27, .2, .2]), ell([0, .24, .42], [.2, .13, .16]));
    return { f: melt(.03, b, muz), geo: [[skin(melt(.08, b, ...two((s) => ell([s * .47, .95, -.03], [.2, .2, .12]))), [-.85, -.12, -.72, .85, 1.25, .72], .06), 0], ...two((s) => [[skin(ell([s * .475, .955, .06], [.125, .125, .07]), [s * .475 - .16, .8, -.05, s * .475 + .16, 1.12, .16], .04), 1]]), [skin(muz, [-.4, .05, .15, .4, .6, .75], .045), 1], [skin(ell([0, .44, .62], [.1, .068, .06]), [-.14, .34, .52, .14, .54, .72], .034), 8]], eye: [.27, .58, .12], cheek: [.46, .4], mouth: [0, .25, .6], brow: .77 };
  },
};
const HEAD = {};
/** where the skin is when you look at the face from the front, and which way it faces there */
function onSkin(f, x, y) { let z = 1.2; for (let i = 0; i < 60; i++) { const d = f(x, y, z); if (d < .002) break; z -= d * .8; } const e = .01, n = new T.Vector3(f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)).normalize(); return { p: [x, y, z], n }; }
for (const m in HEADS) {
  SHAPES["head" + m] = () => { const h = HEADS[m](); const cheeks = two((s) => { const { p, n } = onSkin(h.f, s * h.cheek[0], h.cheek[1]), g = gBall([.1, .065, .022], null, null, 12); g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, 1), n)); return slot(g.translate(...p), 7); }); return join(h.geo.map(([g, s]) => slot(g, s)), cheeks); };
}
SHAPES.torso = () => torso();
SHAPES.upper = upper; SHAPES.fore = fore; SHAPES.leg = () => leg(false); SHAPES.web = () => leg(true);
SHAPES.earR = () => join(slot(skin(melt(.1, ell([0, .36, 0], [.15, .44, .085]), ell([0, .06, 0], [.1, .14, .08])), [-.22, -.15, -.15, .22, .88, .15], .046), 0), slot(gBall([.085, .32, .035], [0, .37, .065], null, 14), 2));
SHAPES.tailK3S = () => slot(skin(melt(.08, ell([0, 0, -.05], [.2, .14, .2]), caps([0, .02, -.1], [0, .2, -.3], .1, .03), caps([.05, 0, -.1], [.12, .12, -.3], .08, .025), caps([-.05, 0, -.1], [-.12, .12, -.3], .08, .025)), [-.3, -.2, -.42, .3, .32, .2], .042), 0);
SHAPES.tailQ9 = () => slot(skin(melt(.14, caps([0, 0, .05], [0, -.12, -.35], .2, .17), caps([0, -.12, -.35], [0, -.02, -.72], .17, .12), caps([0, -.02, -.72], [0, .22, -.95], .12, .06)), [-.3, -.42, -1.1, .3, .4, .3], .055), 2);
SHAPES.tail95W = () => slot(skin(melt(.05, ell([0, 0, -.06], [.17, .17, .16]), ell([.09, .06, -.1], [.1, .1, .1]), ell([-.09, .05, -.1], [.1, .1, .1]), ell([0, -.08, -.12], [.1, .1, .1])), [-.28, -.26, -.3, .28, .26, .16], .042), 1);
SHAPES.tailCT48 = () => slot(gBall([.13, .13, .13], [0, 0, -.03]), 2);
SHAPES.hat = () => { const d = ell([0, 0, 0], [.4, .33, .42]); return join(slot(skin(melt(.05, (x, y, z) => smax(d(x, y, z), -y, .03), (x, y, z) => smax(Math.abs(y - .015) - .028, Math.hypot(x / 1, (z - .05) / 1.12) - .47, .03), (x, y, z) => smax(smax(d(x, y, z) - .035, -y, .02), Math.abs(x) - .05, .02)), [-.6, -.1, -.6, .6, .44, .7], .042), 10), slot(gSoft([.2, .13, .03], [0, .17, .395], [-.35, 0, 0], .02), 5), slot(gBox([.12, .04, .02], [0, .18, .412], [-.35, 0, 0]), 6)); };
SHAPES.phones = () => join(slot(gArc(.62, .04, [0, .42, 0], null).scale(1, 1, 1).translate(0, -.42, 0).scale(1.03, .9, 1).translate(0, .42, 0), 6), ...two((s) => [slot(gCyl(.15, .15, .1, [s * .63, .42, 0], [0, 0, PI / 2]), 6), slot(gCyl(.1, .1, .12, [s * .65, .42, 0], [0, 0, PI / 2]), 15)]), slot(gTube([[.64, .36, .08], [.6, .16, .4], [.32, .1, .62]], .018), 6), slot(gBall([.05, .04, .04], [.3, .1, .63]), 6));
SHAPES.bow = () => join(...two((s) => slot(skin(ell([s * .13, 0, 0], [.13, .09, .06], [0, 0, s * .35]), [s * .13 - .17, -.15, -.1, s * .13 + .17, .15, .1], .04), 4)), slot(gBall([.055, .055, .055]), 4));
SHAPES.nightcap = () => join(slot(skin(melt(.1, caps([0, .02, 0], [.05, .34, -.04], .34, .16), caps([.05, .34, -.04], [.4, .38, -.05], .15, .06)), [-.5, -.34, -.5, .6, .62, .45], .055), 4), slot(gArc(.37, .06, [0, 0, 0], [PI / 2, 0, 0], PI * 2), 5), slot(gBall([.1, .1, .1], [.5, .32, -.05]), 5));
// face
SHAPES.eye = () => join(slot(gBall([.84, 1.1, .3], null, null, 18), 6), slot(gBall([.55, .26, .1], [0, -.62, .2]), 2), slot(gBall([.32, .36, .12], [-.24, .44, .25]), 5), slot(gBall([.14, .15, .08], [.32, -.38, .26]), 5));
SHAPES.shut = () => slot(gArc(.72, .13, [0, .1, .1], [0, 0, PI]), 6);
SHAPES.happy = () => slot(gArc(.72, .15, [0, -.3, .1]), 6);
SHAPES.cross = () => join(...two((s) => slot(gSoft([1.8, .26, .2], [0, 0, .12], [0, 0, s * .75], .1), 6)));
SHAPES.swirl = () => join(slot(gBall([1, 1.05, .22], null, null, 18), 5), slot(gTube(Array.from({ length: 22 }, (_, i) => [C(i * .62) * i * .037, S(i * .62) * i * .037, .26 - i * .004]), .075, 60), 6));
SHAPES.brow = () => slot(gBall([.1, .028, .03], null, null, 10), 6);
SHAPES.open = () => { const f = ell([0, 0, 0], [.12, .13, .07]); return join(slot(skin((x, y, z) => smax(f(x, y, z), y - .02, .02), [-.18, -.18, -.12, .18, .08, .12], .026), 11), slot(gBall([.07, .045, .04], [0, -.075, .04]), 7)); };
SHAPES.smile = () => join(...two((s) => slot(gArc(.05, .014, [s * .05, .02, .02], [0, 0, PI]), 6)));
SHAPES.frown = () => slot(gArc(.06, .017, [0, -.04, .02]), 6);
SHAPES.grit = () => join(slot(gSoft([.22, .09, .05], [0, 0, 0], null, .035), 5), ...[-1, 0, 1].map((i) => slot(gBox([.008, .08, .052], [i * .055, 0, .001]), 6)), slot(gBox([.2, .008, .052], [0, 0, .001]), 6));
SHAPES.jaw = () => join(slot(skin(ell([0, -.012, .08], [.15, .038, .14]), [-.2, -.09, -.1, .2, .06, .26], .034), 8), slot(gBall([.11, .02, .1], [0, .018, .07]), 11));
// props
SHAPES.pda = () => join(slot(gSoft([.24, .46, .075], [0, 0, 0], null, .035), 12), slot(gSoft([.255, .1, .1], [0, -.2, 0], null, .03), 15), slot(gBox([.19, .27, .012], [0, .02, .037]), 9), slot(gBox([.1, .02, .012], [0, .175, .037]), 5));
const parcel = (w, h, d) => [slot(gSoft([w, h, d], [0, h / 2, 0], null, .03), 13), slot(gBox([w * .16, h + .012, d + .012], [0, h / 2, 0]), 14), slot(gBox([w * .32, .008, d * .34], [w * .27, h + .004, d * .2]), 5), slot(gBox([w * .3, h * .36, .008], [-w * .27, h * .55, d / 2 + .004]), 5), ...[0, 1, 2, 3].map((i) => slot(gBox([w * .02 * (1 + i % 2), h * .2, .01], [-w * .36 + i * w * .06, h * .5, d / 2 + .006]), 6))];
SHAPES.box = () => join(parcel(.72, .5, .56)); SHAPES.small = () => join(parcel(.5, .36, .42));
SHAPES.stand = () => join(slot(gSoft([1, .08, .75], [0, .52, 0], null, .03), 12), ...two((a) => two((b) => [slot(gCyl(.035, .035, .46, [a * .43, .27, b * .3]), 5), slot(gBall([.06, .06, .06], [a * .43, .05, b * .3]), 6)])), slot(gBox([.9, .04, .65], [0, .2, 0]), 15));
SHAPES.broom = () => join(slot(gCyl(.03, .03, 1.5, [0, .85, 0]), 13), slot(gSoft([.6, .1, .14], [0, .2, 0], null, .03), 4), ...Array.from({ length: 7 }, (_, i) => slot(gBox([.075, .2, .1], [-.255 + i * .085, .08, 0], [0, 0, (i - 3) * .05]), 14)));
SHAPES.cup = () => join(slot(gCyl(.095, .07, .2, [0, 0, 0]), 5), slot(gCyl(.1, .1, .03, [0, .11, 0]), 13), slot(gCyl(.092, .08, .08, [0, 0, 0]), 4));
SHAPES.clip = () => join(slot(gSoft([.4, .52, .03], null, null, .015), 13), slot(gBox([.34, .43, .01], [0, -.02, .02]), 5), slot(gSoft([.16, .06, .05], [0, .25, .02], null, .02), 6), ...[0, 1, 2, 3].map((i) => slot(gBox([.24, .018, .01], [.02, .12 - i * .085, .026]), 2)));
SHAPES.pen = () => join(slot(gCyl(.02, .02, .3, null, null, 8), 15), slot(gCyl(.02, .002, .05, [0, -.17, 0], null, 8), 6));
SHAPES.gun = () => join(slot(gCyl(.13, .13, .1, [0, 0, 0], [0, 0, PI / 2]), 14), slot(gCyl(.06, .06, .12, [0, 0, 0], [0, 0, PI / 2]), 6), slot(gSoft([.09, .3, .08], [0, .16, .02], null, .03), 11), slot(gBox([.12, .05, .16], [0, -.06, .13]), 11));
SHAPES.cart = () => join(slot(gSoft([.95, .07, .7], [0, .2, .15], null, .03), 15), ...two((s) => [slot(gCyl(.03, .03, 1.05, [s * .38, .7, -.2], [-.12, 0, 0]), 12), slot(gCyl(.12, .12, .09, [s * .42, .12, -.1], [0, 0, PI / 2]), 6), slot(gCyl(.12, .12, .09, [s * .42, .12, .4], [0, 0, PI / 2]), 6)]), slot(gCyl(.035, .035, .84, [0, 1.2, -.26], [0, 0, PI / 2]), 12), move(join(parcel(.8, .45, .6)), { p: [0, .24, .15] }), move(join(parcel(.55, .36, .46)), { p: [.06, .69, .15], r: [0, .3, 0] }));
SHAPES.lift = () => join(slot(gSoft([1.35, .55, 1.6], [0, .5, -.15], null, .12), 15), slot(gSoft([1.25, .55, .5], [0, .85, -.85], null, .14), 12), slot(gSoft([1.1, .1, .75], [0, .82, -.1], null, .04), 6), ...two((s) => [slot(gCyl(.32, .32, .24, [s * .6, .32, .42], [0, 0, PI / 2], 20), 6), slot(gCyl(.26, .26, .22, [s * .58, .27, -.72], [0, 0, PI / 2], 20), 6), slot(gCyl(.13, .13, .26, [s * .61, .32, .42], [0, 0, PI / 2]), 5), slot(gCyl(.045, .045, 2.5, [s * .56, 1.95, -.92]), 12), slot(gCyl(.045, .045, 2.6, [s * .56, 1.9, .55]), 12), slot(gSoft([.09, 2.5, .12], [s * .33, 1.35, .82], null, .02), 12), slot(gBall([.09, .09, .05], [s * .45, .62, .67]), 9)]), slot(gSoft([1.3, .09, 1.7], [0, 3.2, -.18], null, .04), 15), slot(gCyl(.03, .03, .6, [0, 1.05, .42], [.5, 0, 0]), 6), slot(gArc(.17, .03, [0, 1.3, .3], [-1.05, 0, 0], PI * 2), 6));
SHAPES.fork = () => join(...two((s) => slot(gBox([.12, .05, 1.1], [s * .28, .06, 1.4]), 12)), slot(gSoft([.8, .5, .07], [0, .3, .9], null, .02), 12), slot(gBox([1.15, .09, 1], [0, .13, 1.5]), 13), move(join(parcel(.95, .62, .8)), { p: [0, .18, 1.5] }), move(join(parcel(.6, .4, .5)), { p: [-.1, .8, 1.5], r: [0, .2, 0] }));
SHAPES.stool = () => join(slot(gCyl(.33, .33, .1, [0, .44, 0], null, 20), 12), slot(gCyl(.045, .045, .4, [0, .22, 0]), 5), slot(gCyl(.26, .3, .05, [0, .03, 0], null, 20), 6));
SHAPES.blanket = () => slot(skin(melt(.12, ell([0, .24, .1], [.62, .3, .75])), [-.75, .02, -.75, .75, .62, .95], .07), 4);
SHAPES.wisp = () => slot(skin(melt(.2, ell([0, .5, 0], [.44, .3, .4]), caps([0, .35, 0], [.05, -.02, -.12], .3, .16), caps([.05, -.02, -.12], [.24, -.28, -.3], .14, .03)), [-.6, -.42, -.6, .6, .86, .5], .058), 0);
SHAPES.alien = () => join(slot(gCyl(.5, .3, .1, [0, .14, 0], null, 24), 12), slot(gCyl(.36, .5, .09, [0, .22, 0], null, 24), 5), ...Array.from({ length: 8 }, (_, i) => slot(gBall([.045, .045, .045], [C(i * PI / 4) * .45, .17, S(i * PI / 4) * .45], null, 8), i % 2 ? 9 : 15)), slot(skin(melt(.1, ell([0, .5, 0], [.26, .24, .22]), ell([0, .3, 0], [.15, .14, .14])), [-.34, .1, -.3, .34, .82, .3], .045), 9), ...two((s) => [slot(gBall([.075, .1, .04], [s * .1, .52, .2], [0, 0, -s * .35]), 6), slot(gCyl(.012, .012, .2, [s * .12, .78, 0], [0, 0, -s * .35], 6), 9), slot(gBall([.045, .045, .045], [s * .16, .88, 0], null, 8), 15)]));
SHAPES.gift = () => join(slot(gSoft([.5, .4, .5], [0, 0, 0], null, .04), 7), slot(gBox([.1, .412, .512]), 5), slot(gBox([.512, .412, .1]), 5), slot(skin(cut((x, y, z) => ell([0, .78, 0], [.62, .46, .62])(x, y, z), ell([0, .68, 0], [.62, .4, .62]), .02), [-.7, .6, -.7, .7, 1.3, .7], .06), 9), ...two((s) => two((q) => slot(gCyl(.01, .01, .8, [s * .3, .5, q * .3], [q * .42, 0, -s * .42], 5), 5))));
SHAPES.bin = () => join(slot(gCyl(.62, .48, 1.05, [0, .55, 0], null, 24), 9), slot(gCyl(.68, .68, .12, [0, 1.1, 0], null, 24), 12), slot(gCyl(.56, .56, .02, [0, 1.165, 0], null, 24), 6), slot(gSoft([.4, .4, .05], [0, .55, .53], [-.13, 0, 0], .04), 5));
// glowing things
const add = (c, o = 1, x = {}) => new T.MeshBasicMaterial({ color: c, transparent: true, opacity: o, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, toneMapped: false, ...x });
GLOW.beam = () => { const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute([0, 0, 0, -.36, -.95, 0, .36, -.95, 0], 3)); g.setAttribute("color", new T.Float32BufferAttribute([1, 1, 1, .25, .25, .25, .25, .25, .25], 3)); return [g, add("#ff3a4d", .75, { vertexColors: true })]; };
GLOW.line = () => [gBox([.74, .02, .03]), add("#ff5566", 1)];
GLOW.halo = () => [gArc(.62, .035, null, [PI / 2, 0, 0], PI * 2), new T.MeshBasicMaterial({ color: "#ffd21f", transparent: true, opacity: .8, depthWrite: false, toneMapped: false })];
GLOW.bolt = () => { const s = new T.Shape([[.1, .5], [-.22, -.06], [-.02, -.06], [-.12, -.5], [.24, .1], [.03, .1], [.16, .5]].map((p) => new T.Vector2(...p))); return [new T.ExtrudeGeometry(s, { depth: .07, bevelEnabled: false }), new T.MeshBasicMaterial({ color: "#ffd91a", toneMapped: false })]; };
const flameGeo = (r, h) => { const g = new T.LatheGeometry(new T.SplineCurve([[0, 0], [.17, .07], [.23, .25], [.17, .47], [.07, .74], [0, 1]].map(([x, y]) => new T.Vector2(x * r, y * h))).getPoints(14), 12), p = g.attributes.position, a = [], k = new T.Color(), y0 = new T.Color("#fff07a"), o = new T.Color("#ff9a1f"), d = new T.Color("#ff3d10"); for (let i = 0; i < p.count; i++) { const t = p.getY(i) / h; t < .45 ? k.lerpColors(y0, o, t / .45) : k.lerpColors(o, d, (t - .45) / .55); a.push(k.r, k.g, k.b); } g.setAttribute("color", new T.Float32BufferAttribute(a, 3)); return g; };
GLOW.flame = () => [flameGeo(1.1, 1), new T.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: .92, toneMapped: false })];
GLOW.puff = () => [new T.SphereGeometry(.16, 10, 8), new T.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: .6, depthWrite: false })];
GLOW.bit = () => [gBox([.13, .07, .02]), new T.MeshBasicMaterial({ color: "#ffc93c", toneMapped: false })];
GLOW.shade = () => { const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d"), r = g.createRadialGradient(32, 32, 4, 32, 32, 32); r.addColorStop(0, "rgba(30,20,50,.62)"); r.addColorStop(.55, "rgba(30,20,50,.3)"); r.addColorStop(1, "rgba(30,20,50,0)"); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return [new T.PlaneGeometry(1.75, 1.75).rotateX(-PI / 2), new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true, depthWrite: false })]; };
GLOW.alarm = () => [new T.RingGeometry(.66, .8, 36).rotateX(-PI / 2), new T.MeshBasicMaterial({ color: "#ff3148", transparent: true, opacity: .8, depthWrite: false, toneMapped: false })];

/* small pictures over the head */
const tex = (fn, s = 128) => { const c = document.createElement("canvas"); c.width = c.height = s; fn(c.getContext("2d"), s); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return new T.SpriteMaterial({ map: t, depthTest: false, toneMapped: false }); };
const word = (t, c, f = 100) => tex((g, s) => { g.font = `900 ${f}px Anuphan, Arial`; g.textAlign = "center"; g.textBaseline = "middle"; g.lineJoin = "round"; g.lineWidth = 18; g.strokeStyle = "#fff"; g.strokeText(t, s / 2, s / 2); g.fillStyle = c; g.fillText(t, s / 2, s / 2); });
const bubble = (fn) => tex((g) => { g.fillStyle = "#fff"; g.beginPath(); g.roundRect(8, 12, 112, 82, 30); g.fill(); g.beginPath(); g.moveTo(42, 88); g.lineTo(38, 120); g.lineTo(72, 90); g.fill(); fn(g); });
const SP = {
  q: word("?", "#ff3b4a"), z: word("z", "#5b7bd6", 90), bang: word("!", "#ff8a1f"),
  ok: tex((g) => { g.fillStyle = "#1fb877"; g.beginPath(); g.arc(64, 64, 52, 0, 7); g.fill(); g.strokeStyle = "#fff"; g.lineWidth = 15; g.lineCap = g.lineJoin = "round"; g.beginPath(); g.moveTo(40, 66); g.lineTo(58, 84); g.lineTo(90, 46); g.stroke(); }),
  bat: tex((g) => { g.lineWidth = 9; g.fillStyle = "#fff"; g.strokeStyle = "#e23a3a"; g.beginPath(); g.roundRect(14, 38, 90, 52, 12); g.fill(); g.stroke(); g.fillStyle = "#e23a3a"; g.fillRect(106, 54, 11, 20); g.fillRect(25, 49, 14, 30); }),
  drop: tex((g) => { g.fillStyle = "#4db8ff"; g.strokeStyle = "#fff"; g.lineWidth = 7; g.beginPath(); g.moveTo(64, 14); g.quadraticCurveTo(108, 74, 64, 108); g.quadraticCurveTo(20, 74, 64, 14); g.fill(); g.stroke(); }),
  star: tex((g) => { g.fillStyle = "#ffd23a"; g.strokeStyle = "#fff"; g.lineWidth = 8; g.lineJoin = "round"; g.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 22 : 52, a = i * PI / 5 - PI / 2; g.lineTo(64 + C(a) * r, 66 + S(a) * r); } g.closePath(); g.stroke(); g.fill(); }),
  note: tex((g) => { for (const [c, w] of [["#fff", 22], ["#7a5cf0", 9]]) { g.strokeStyle = g.fillStyle = c; g.lineWidth = w; g.lineCap = g.lineJoin = "round"; g.beginPath(); g.moveTo(62, 92); g.lineTo(62, 24); g.quadraticCurveTo(70, 44, 92, 50); g.stroke(); g.beginPath(); g.ellipse(48, 94, w > 9 ? 23 : 16, w > 9 ? 18 : 12, -.3, 0, 7); g.fill(); } }),
  wifi: tex((g) => { for (const [c, w] of [["#fff", 24], ["#f0a020", 11]]) { g.strokeStyle = g.fillStyle = c; g.lineWidth = w; g.lineCap = "round"; for (const r of [24, 46]) { g.beginPath(); g.arc(64, 92, r, -PI * .76, -PI * .24); g.stroke(); } g.beginPath(); g.arc(64, 92, w > 20 ? 14 : 8, 0, 7); g.fill(); } }),
  talk: bubble((g) => { g.fillStyle = "#5b46d8"; for (const x of [38, 64, 90]) { g.beginPath(); g.arc(x, 53, 9, 0, 7); g.fill(); } }),
  haha: bubble((g) => { g.fillStyle = "#e5484d"; g.beginPath(); g.moveTo(64, 80); g.bezierCurveTo(24, 54, 34, 24, 64, 42); g.bezierCurveTo(94, 24, 104, 54, 64, 80); g.fill(); }),
  steam: tex((g) => { g.strokeStyle = "rgba(255,255,255,.75)"; g.lineWidth = 10; g.lineCap = "round"; for (const x of [44, 82]) { g.beginPath(); g.moveTo(x, 110); g.bezierCurveTo(x - 24, 80, x + 24, 54, x, 20); g.stroke(); } }),
};

/* ---------- one animal ---------- */
const FACE = { ok: ["eye", "open"], chg: ["eye", "grit", .45], hot: ["eye", "grit", .5], full: ["eye", "grit", -.35], app: ["eye", "open", -.3], truck: ["eye", "open", -.4], job: ["happy", "open"], low: ["eye", "frown", -.45], flap: ["swirl", "frown"], off: ["shut", "smile"], flat: ["cross", "frown"], gone: ["eye", "open", -.3], del: ["happy", "open"] };
export const modelName = { K3S: "เป็ด", Q9: "นาก", "95W": "กระต่าย", CT48: "หมี" };
const JOINTS = ["rig", "head", "sL", "eL", "sR", "eR", "lL", "lR", "earL", "earR", "tail"];
export function open(scene) { stage = scene; clay.k = 3; for (const m in HEADS) HEAD[m] = HEADS[m](); clay.k = 1; }
export function hire(model, coat, kind, also = "") {
  const h = HEAD[model], o = { model, coat, kind, row: free.length ? free.pop() : Math.min(ROWS - 1, rowN++), root: new T.Group(), j: {}, w: {}, tgt: {}, parts: [], sprites: [], hidden: false, t0: Math.random() * 9, ph: 0, v: 0, act: "", at: 0 };
  dye(o.row, model, coat, kind);
  const grp = (n, par, p) => { const g = new T.Group(); g.position.set(...p); par.add(g); o.j[n] = g; o.tgt[n] = [0, 0, 0, ...p]; g.home = p; return g; };
  const put = (shape, par, p, r, s, on = true) => { const n = new T.Object3D(); if (p) n.position.set(...p); if (r) n.rotation.set(...r); if (s) n.scale.setScalar(s); n.on = on; n.who = o; par.add(n); batch(shape).nodes.add(n); o.parts.push([shape, n]); return n; };
  o.put = put; const j = o.j, rig = grp("rig", o.root, [0, 0, 0]), head = grp("head", rig, [0, 1.1, 0]);
  put("torso", rig); put("head" + model, head); o.shade = put("shade", o.root, [0, .02, 0]);
  for (const [k, s] of [["L", -1], ["R", 1]]) { grp("s" + k, rig, [s * .385, 1.02, 0]); grp("e" + k, j["s" + k], [0, -.3, 0]); put("upper", j["s" + k]); put("fore", j["e" + k]); grp("l" + k, rig, [s * .2, .49, 0]); if (kind !== "gone") put(model === "K3S" ? "web" : "leg", j["l" + k]); }
  if (kind === "gone") put("wisp", rig, [0, -.05, 0]);
  grp("tail", rig, [0, model === "CT48" || model === "95W" ? .5 : .46, -.4]); if (kind !== "gone") put("tail" + model, j.tail);
  if (model === "95W") for (const [k, s] of [["L", -1], ["R", 1]]) { grp("ear" + k, head, [s * .23, .95, -.03]); put("earR", j["ear" + k]); } else { o.tgt.earL = o.tgt.earR = null; }
  if (kind === "off") put("nightcap", head, [0, model === "K3S" ? .93 : .88, -.06], [-.18, 0, -.1], 1); else if (model === "CT48") put("hat", head, [0, .87, .02], [-.08, 0, 0], .95); else if (model === "Q9") put("phones", head, [0, .06, 0]); else if (model === "95W") put("bow", head, [.3, .97, .16], [-.35, .2, -.3], 1.1);
  // face: the parts lie on the skin, wherever this head's skin happens to be
  const [ey, mo, br] = FACE[kind] || FACE.ok, Zup = new T.Vector3(0, 0, 1); o.eyes = []; o.lids = []; o.joy = [];
  for (const s of [-1, 1]) {
    const { p, n } = onSkin(h.f, s * h.eye[0], h.eye[1]); n.y *= .5; n.x *= .8; n.normalize(); const q = new T.Quaternion().setFromUnitVectors(Zup, n), r = new T.Euler().setFromQuaternion(q), e = [r.x, r.y, r.z];
    o.eyes.push(put(ey, head, p, e, h.eye[2])); if (ey === "eye") { o.lids.push(put("shut", head, p, e, h.eye[2], false)); o.joy.push(put("happy", head, p, e, h.eye[2], false)); }
    if (br) { const b = onSkin(h.f, s * (h.eye[0] + .01), h.brow + .02); put("brow", head, [b.p[0], b.p[1], b.p[2] + .045], [0, 0, s * br]); }
  }
  if (model === "K3S") { o.jaw = put("jaw", head, h.mouth, [mo === "open" ? .42 : .08, 0, 0]); o.jawOpen = mo === "open"; } else o.mouth = put(mo, head, h.mouth), o.mouth2 = mo === "open" ? put("smile", head, h.mouth, null, null, false) : null;
  o.pda = put("pda", j.eR, [0, -.44, .1], [.25, 0, 0]);
  const sp = (k, z = .6) => { const s = new T.Sprite(SP[k]); s.scale.setScalar(z); s.size = z; s.renderOrder = 8; o.root.add(s); o.sprites.push(s); return s; }; o.sp = sp;
  const many = (n, f) => Array.from({ length: n }, (_, i) => f(i)), W = o.w;
  if (["gone", "flat", "truck"].includes(kind)) W.alarm = put("alarm", o.root, [0, .05, 0]);
  if (kind === "chg") { W.halo = many(3, () => put("halo", o.root)); W.bolt = many(6, () => put("bolt", o.root)); }
  if (kind === "hot") W.flame = [[-.8, -.1, 1.5], [-.5, -.42, 2.3], [-.2, -.55, 2.9], [.18, -.55, 3.2], [.5, -.42, 2.5], [.82, -.1, 1.7], [-.55, .5, .8], [.55, .5, .9]].map(([x, z, k]) => { const n = put("flame", o.root, [x, .02, z]); n.k = k; return n; });
  if (kind === "low") { W.bat = sp("bat", .85); W.drop = sp("drop", .32); }
  if (kind === "gone" || kind === "truck") W.q = sp("q", .95);
  if (kind === "flat") { W.bat = sp("bat", .8); W.star = many(3, () => sp("star", .3)); }
  if (kind === "off") { W.z = many(3, () => sp("z", .5)); W.blanket = put("blanket", o.root, [0, .05, .28]); }
  if (kind === "flap") { W.star = many(4, () => sp("star", .34)); W.wifi = sp("wifi", .7); }
  if (kind === "full") { W.pile = many(4, (i) => put(i % 2 ? "small" : "box", rig)); W.drop = sp("drop", .3); }
  if (kind === "app") W.alien = put("alien", head, [0, .96, 0], null, .95);
  if (kind === "job") { W.gift = put("gift", o.root); W.bit = many(9, () => put("bit", o.root)); }
  // a second state shows on top of the first: bolts beside the body while it charges, stars round the head while it drops in and out
  if (also.includes("chg")) o.zap = many(4, () => put("bolt", o.root)); if (also.includes("flap")) o.daze = many(4, () => sp("star", .34));
  if (kind === "del") { W.bin = put("bin", o.root, [.95, 0, 0]); }
  W.puff = many(3, () => put("puff", o.root, null, null, null, false));
  o.root.traverse((n) => { n.matrixAutoUpdate = true; }); stage.add(o.root); return o;
}
/** make every shape now, so nothing stutters later */
export const warm = () => Object.keys(SHAPES).forEach((k) => batch(k));
/** props are made the first time a hand needs them */
const prop = (o, k, make) => { const n = o.w[k] || (o.w[k] = make()); n.used = true; if (n.isSprite) n.visible = true; else n.on = true; return n; };
export function fire(o) { o.sprites.forEach((s) => s.removeFromParent()); for (const [s, n] of o.parts) batches.get(s).nodes.delete(n); stage.remove(o.root); free.push(o.row); }
export function startAct(o, name) { if (o.act === name) return; o.act = name; o.at = 0; }

/* ---------- movement ---------- */
/** v = speed over the floor. Every joint eases to its target, so one job flows into the next */
export function pose(o, dt, v = 0) {
  o.v = v; o.at += dt; const t = (o.clock = (o.clock || o.t0) + dt), u = o.at, k = o.kind, W = o.w, T0 = o.tgt, J = (n, x = 0, y = 0, z = 0) => { const g = T0[n]; if (g) { g[0] = x; g[1] = y; g[2] = z; } }, P = (n, x = 0, y = 0, z = 0) => { const g = T0[n], h = o.j[n].home; g[3] = h[0] + x; g[4] = h[1] + y; g[5] = h[2] + z; };
  for (const n in W) if (W[n] && W[n].used) { W[n].used = false; if (W[n].isSprite) W[n].visible = false; else W[n].on = false; }
  let pda = true, blink = (t % 3.9) < .13, joy = false, talk = 0, rate = 13; const run = v > 2.8, br = S(t * 2.3);
  for (const n of JOINTS) if (o.j[n]) { J(n); P(n); }
  let sq = 1 + br * .012;
  if (v > .02) {
    o.ph += dt * (run ? 13 : 4.5 + v * 3.2); const s = S(o.ph), c = Math.abs(C(o.ph)), a = run ? 1.05 : k === "low" ? .35 : .68; rate = 22;
    J("lL", s * a); J("lR", -s * a); J("sL", -s * a * .9, 0, -.16); J("sR", s * a * .9, 0, .16); J("eL", run ? -1.5 : -.35); J("eR", run ? -1.5 : -.35);
    J("rig", run ? .24 : .05, s * .1, S(o.ph) * .05); P("rig", 0, c * (run ? .2 : .06)); J("head", run ? -.2 : -.03, -s * .08, -s * .05); J("tail", 0, s * .35, 0); J("earL", (run ? -.75 : -.12) + c * .22, 0, .14); J("earR", (run ? -.75 : -.12) + c * .22, 0, -.14); sq = 1 + (c - .5) * (run ? .08 : .03);
  } else {
    J("sL", .05, 0, -.2 - br * .02); J("sR", -.35, 0, .16 + br * .02); J("eL", -.25); J("eR", -.95); J("head", S(t * .7) * .06, S(t * .53) * .32, S(t * .4) * .05); J("tail", 0, S(t * 2.1) * .25); J("earL", S(t * 1.1) * .06, 0, .13 + (t % 5 < .3 ? .3 : 0)); J("earR", S(t * 1.3) * .06, 0, -.13);
  }
  W.puff.forEach((p, i) => { p.on = run || (o.act === "sweep" && v < .02 && i < 2); const a = (t * 2.4 + i / 3) % 1; p.position.set((i - 1) * .22, .1 + a * .35, (o.act === "sweep" ? .9 : -.4) - (o.act === "sweep" ? -a * .4 : a * .8)); p.scale.setScalar((.4 + a) * (1 - a * .5)); });
  const both = (sx, sz, ex) => { J("sL", sx, 0, -sz); J("sR", sx, 0, sz); J("eL", ex); J("eR", ex); };
  const crouch = (d) => { P("rig", 0, -.2 * d, -.05 * d); J("lL", -.95 * d, 0, -.25 * d); J("lR", -.95 * d, 0, .25 * d); P("lL", 0, .02 * d, .06); P("lR", 0, .02 * d, .06); };
  const sit = (h = .3) => { P("rig", 0, h - .3); J("lL", -1.42, .18, 0); J("lR", -1.42, -.18, 0); P("lL", 0, -.06, .12); P("lR", 0, -.06, .12); };

  /* ----- jobs of the ones that are fine: only a picture, they say nothing about real work ----- */
  if (k === "ok" || o.act === "wave") switch (o.act) {
    case "scan": {
      const c = (u % 3) / 3, n = Math.floor(u / 3), sw = S(clamp((c - .15) / .45) * PI * 2), on = c > .15 && c < .6;
      J("rig", .1, -.08); J("head", .22, .05 + sw * .08); J("sR", -1.02, -.1 + sw * .16, -.1); J("eR", -.42); J("sL", -.75, 0, -.12); J("eL", -.95); J("tail", 0, S(t * 5) * .3);
      prop(o, "stand", () => o.put("stand", o.root, [.08, 0, 1.22])); const b = prop(o, "item", () => o.put("small", o.root, [.08, .57, 1.22])); const g = clamp(c / .1) * clamp((1 - c) / .1); b.scale.set(1.3, 1.3 * ease(g), 1.3).multiplyScalar(Math.max(.01, ease(g))); b.rotation.y = (n % 3 - 1) * .35; b.position.y = .57 + (c > .6 && c < .75 ? S((c - .6) / .15 * PI) * .1 : 0);
      if (on) { const m = prop(o, "beam", () => o.put("beam", o.pda, [0, -.26, 0])); m.scale.x = .75 + S(t * 26) * .08; const l = prop(o, "line", () => o.put("line", o.root, [.08, 1.07, 1.2])); l.position.z = 1.22 + sw * .2; }
      if (c > .6 && c < .96) { const s = prop(o, "tick", () => o.sp("ok", .5)), a = (c - .6) / .36; s.position.set(.1, 1.45 + a * .5, 1.25); s.scale.setScalar(.55 * Math.min(1, a * 6) * clamp((1 - a) * 5)); joy = true; } break;
    }
    case "tape": {
      const s = S(u * 2.6); crouch(1); J("rig", .32); J("head", .1, s * .15); J("sL", -1.05, 0, -.05); J("eL", -.35); J("sR", -1.1, s * .5, 0); J("eR", -.3); pda = false; const b = prop(o, "item2", () => o.put("box", o.root, [0, 0, 1.05])); b.scale.setScalar(1.15); prop(o, "gun", () => o.put("gun", o.j.eR, [0, -.46, .06], [PI, 0, 0])); break;
    }
    case "stack": {
      const c = (u % 3) / 3, n = Math.floor(u / 3) % 4, side = c < .45 ? ease(clamp(c / .12)) : 1 - 2 * ease(clamp((c - .45) / .2)), low = c < .3 ? S(clamp(c / .3) * PI) : 0; pda = false; crouch(low);
      const has = c > .15 && c < .78, y = n * .36, put = clamp((c - .6) / .2); J("rig", low * .4, (c < .45 ? .95 : .95 - 1.9 * ease(clamp((c - .45) / .2)))); both(-1 - y * .5 * put + low * .1, .02, -.55 + y * .3 * put); if (c > .8) both(-.5, .2, -.5); J("head", .15 + low * .1);
      if (has) prop(o, "held", () => o.put("small", o.rigHold || o.j.rig, [0, .82, .78])).position.y = .82 + y * .45 * put;
      for (let i = 0; i < 3; i++) if (i < n || (i === n && c > .78 && n < 3)) { const b = prop(o, "pile" + i, () => o.put("small", o.root, [-1.02, .02 + i * .36, .52], [0, -.95 + i * .16, 0])); b.scale.setScalar(1); }
      const s = prop(o, "src", () => o.put("box", o.root, [1.05, 0, .5], [0, .8, 0])); s.scale.setScalar(1); void side; break;
    }
    case "clip": {
      const look = u % 4.2 > 2.6; J("sL", -.75, .35, 0); J("eL", -1.35, 0, .3); J("sR", -.85, -.4, 0); J("eR", -1.35 + (look ? 0 : S(u * 15) * .06), 0, look ? 0 : S(u * 7) * .1); J("head", look ? -.28 : .3, look ? S(u * 1.5) * .5 : -.1); pda = false; prop(o, "clip", () => o.put("clip", o.j.eL, [.12, -.42, .12], [1.15, .1, .2])); prop(o, "pen", () => o.put("pen", o.j.eR, [0, -.42, .08], [.9, 0, 0])); break;
    }
    case "sweep": {
      const s = S(u * 2.7); pda = false; J("rig", .14, s * .34); J("sL", -1.15, .35, 0); J("eL", -.55); J("sR", -.75, -.5, 0); J("eR", -.7); J("head", .22, -s * .2); J("lL", .12); J("lR", -.12); prop(o, "broom", () => o.put("broom", o.j.rig, [0, 0, .85], [-.22, 0, 0])).rotation.set(-.24, 0, s * .16); break;
    }
    case "type": {
      sit(.44); const a = S(u * 17), b = S(u * 13 + 1); J("rig", .08); both(-.85, .02, -.75); T0.eL[0] += a * .1; T0.eR[0] += b * .1; J("head", S(u * .9) * .08, S(u * .6) * .4); pda = false; prop(o, "stool", () => o.put("stool", o.root)); if (u % 7 > 5.6) { J("sL", -2.6, 0, -.5); J("sR", -2.6, 0, .5); J("eL", -.6); J("eR", -.6); J("rig", -.12); joy = true; } break;
    }
    case "drink": {
      const c = (u % 4.4) / 4.4, up = ease(clamp((c - .3) / .12) * clamp((.68 - c) / .12)); J("sR", -.65 - up * .95, -.35 * up, .1); J("eR", -1.15 - up * .75); J("head", -.24 * up, up ? 0 : S(u) * .3); pda = false; joy = c > .68; prop(o, "cup", () => o.put("cup", o.j.eR, [0, -.42, .1], [1.55, 0, 0])).rotation.x = 1.55 + up * .75; if (!up) { const s = prop(o, "steam", () => o.sp("steam", .4)); s.position.set(.42, 1.42 + S(u * 2) * .05, .5); } break;
    }
    case "game": { sit(.42); both(-.8, -.12, -1.15); const s = S(u * 6); J("rig", -.05, 0, s * .05); J("head", .3, 0, S(u * 3) * .12); T0.eR[2] = s * .12; talk = u % 3 > 2.4 ? 1 : 0; const n = prop(o, "note", () => o.sp("note", .4)), a = u * .5 % 1; n.position.set(.7 + a * .3, 1.7 + a * .8, .2); n.scale.setScalar(.42 * S(a * PI)); break; }
    case "chat": {
      const mine = (Math.floor(u / 2.4) + (o.turn || 0)) % 2 === 0; if (mine) { J("sR", -.9 + S(u * 5) * .3, 0, .5); J("eR", -1.1 + S(u * 6) * .35); J("sL", -.6 + S(u * 4 + 1) * .25, 0, -.4); J("eL", -1); talk = 1; const s = prop(o, "say", () => o.sp(o.turn ? "haha" : "talk", .8)); s.position.set(0, 2.85 + S(u * 4) * .04, 0); s.scale.setScalar(.85 * clamp((u % 2.4) * 6)); } else { J("head", .06 + S(u * 4) * .1, 0, .1); joy = u % 2.4 > 1.2; } break;
    }
    case "dance": {
      const b = u * 7; P("rig", S(b * .5) * .1, Math.abs(S(b)) * .16); J("rig", 0, S(b * .25) * .5, S(b * .5) * .14); J("sL", 0, 0, -2.3 + S(b) * .35); J("sR", 0, 0, 2.3 + S(b) * .35); J("eL", -.3, 0, -.4); J("eR", -.3, 0, .4); J("lL", S(b) * .35); J("lR", -S(b) * .35); J("head", 0, 0, -S(b * .5) * .2); J("tail", 0, S(b) * .6); J("earL", 0, 0, .15 + S(b) * .2); J("earR", 0, 0, -.15 + S(b) * .2); joy = true; rate = 20; const n = prop(o, "note", () => o.sp("note", .4)), a = u * .7 % 1; n.position.set(.8 + a * .2, 1.8 + a * .9, .2); n.scale.setScalar(.5 * S(a * PI)); break;
    }
    case "stretch": { const a = S(u * 1.5); J("rig", 0, 0, a * .28); J("sL", 0, 0, a > 0 ? -.5 : -2.7); J("sR", 0, 0, a > 0 ? 2.7 : .5); J("eL", 0, 0, a > 0 ? 0 : .5); J("eR", 0, 0, a > 0 ? -.5 : 0); J("head", 0, 0, a * .15); blink = Math.abs(a) > .6; rate = 7; break; }
    case "sort": {
      const c = (u % 2) / 2, r = ease(clamp(c / .25)) * (1 - ease(clamp((c - .5) / .15))), yaw = ease(clamp((c - .35) / .2)) * (1 - ease(clamp((c - .8) / .2))), dir = Math.floor(u / 2) % 2 ? 1 : -1; pda = false;
      J("rig", .1 + r * .14, yaw * dir * 1.15); both(-.95 - r * .35, .06, -.7 + r * .4); J("head", .22, -yaw * dir * .3); if (c > .22 && c < .72) { const b = prop(o, "held", () => o.put("small", o.j.rig, [0, .82, .78])); b.position.y = .82; } break;
    }
    case "pick": { const c = S(clamp(u / 1.1) * PI); crouch(c); J("rig", c * .45); both(-1.05, .02, -.5); J("head", .2); pda = false; if (u > .55) prop(o, "held", () => o.put("box", o.j.rig, [0, .72, .82])).position.y = .72; break; }
    case "drop": { const c = S(clamp(u / 1.1) * PI); crouch(c); J("rig", c * .45); both(-1.05, .02, -.5); J("head", .2); pda = false; if (u < .55) prop(o, "held", () => o.put("box", o.j.rig, [0, .72, .82])).position.y = .72; break; }
    case "carry": both(-1.02, .02, -.62); J("head", -.02, 0, -S(o.ph) * .05); T0.rig[0] = -.09; pda = false; prop(o, "held", () => o.put("box", o.j.rig, [0, .72, .82])).position.y = .74 + Math.abs(C(o.ph)) * .03; break;
    case "cart": both(-.95, .04, -.42); T0.rig[0] = v > .02 ? .16 : .02; pda = false; prop(o, "cart", () => o.put("cart", o.root, [0, 0, 1.12])); break;
    case "drive": {
      sit(.8); P("rig", 0, .5, -.2); both(-.95, -.04, -.55); T0.sL[1] = S(u * 1.6) * .2; T0.sR[1] = S(u * 1.6) * .2; J("head", 0, S(u * .8) * .35); pda = false; const l = prop(o, "lift", () => o.put("lift", o.root)); l.position.y = v > .02 ? Math.abs(S(u * 14)) * .015 : 0; prop(o, "fork", () => o.put("fork", o.root)).position.y = v > .02 ? .12 : .12 + (S(u * 1.1) * .5 + .5) * .9; joy = u % 6 > 4.5; break;
    }
    case "wave": J("sR", 0, 0, 2.55); J("eR", 0, 0, .25 + S(u * 9) * .5); J("sL", 0, 0, -.35); J("head", -.08, 0, .1); P("rig", 0, Math.abs(S(u * 4.5)) * .08); pda = false; joy = u % 2 > .8; talk = 1; break;
  }

  /* ----- poses that carry a real state ----- */
  if (W.alarm) { const a = t * .75 % 1; W.alarm.scale.setScalar(.7 + a * 1.5); W.alarm.on = a < .85; }
  if (k === "chg") {
    const p = S(t * 2.2) * .5 + .5; J("sL", 0, 0, -2.35 - p * .2); J("sR", 0, 0, 2.35 + p * .2); J("eL", 0, 0, -.45 + S(t * 9) * .06); J("eR", 0, 0, .45 + S(t * 9) * .06); P("rig", 0, .04 + p * .1); J("head", -.12); J("earL", 0, 0, .05); J("earR", 0, 0, -.05); if (o.act === "wave") J("eR", 0, 0, S(t * 9) * .5);
    W.halo.forEach((h, i) => { const a = (t * .55 + i / 3) % 1; h.position.y = .1 + a * 2.5; h.scale.setScalar(1.4 - Math.abs(a - .4) * .5); h.on = a > .03; });
    W.bolt.forEach((b, i) => { if (!i) { b.position.set(0, 2.95 + S(t * 4) * .06, 0); b.rotation.y = S(t * 1.8) * .6; b.scale.setScalar(1.25 + (S(t * 17) > .6 ? .2 : 0)); return; } const a = t * 1.7 + i * 1.257; b.scale.setScalar(.42 + (i % 3) * .14); b.rotation.set(0, -a, -C(a) * .4); b.position.set(C(a) * 1, 1.1 + (i % 3) * .5 + S(t * 4 + i) * .12, S(a) * .9); b.on = S(t * 8 + i * 2) > -.5; });
  }
  if (k === "low") {
    const tired = S(t * 1.4) * .04; if (v < .02) { sit(.3); J("rig", .16); both(-.35, .02, -.35); J("head", .42 + tired, 0, .12); } else { T0.rig[0] = .28; J("head", .4, 0, tired * 2); J("sL", -.35); J("sR", -.35); J("eL", -.05); J("eR", -.05); } J("earL", -.2, 0, 1.15); J("earR", -.2, 0, -1.15); o.eyes.forEach((e) => (e.scale.y = e.scale.x * .62));
    W.bat.position.set(0, 2.75 + S(t * 3) * .05, 0); W.bat.visible = t % .9 < .62; const a = t % 1.5 / 1.5; W.drop.position.set(.6, 2 - a * .6, .4); W.drop.scale.setScalar(.32 * (1 - a * a));
  }
  if (k === "flat") {
    J("rig", -PI / 2 + .02); P("rig", 0, .42, .95); J("sL", 0, 0, -1.45); J("sR", 0, 0, 1.45 + (t % 3 < .4 ? S(t * 30) * .12 : 0)); J("lL", -.25, 0, -.3); J("lR", -.3 + (t % 4 < .5 ? S(t * 26) * .3 : 0), 0, .3); J("head", 0, 0, .14); J("earL", 0, 0, .7); J("earR", 0, 0, -.7); o.shade.scale.set(1.2, 1, 1.9); W.bat.position.set(0, 1.75 + S(t * 3) * .05, -.6); W.bat.visible = t % 1 < .7;
    W.star.forEach((s, i) => s.position.set(C(t * 2.8 + i * 2.1) * .6, 1.3, -.75 + S(t * 2.8 + i * 2.1) * .35));
  }
  if (k === "off") {
    J("rig", -PI / 2 + .02); P("rig", 0, .5, .95); const b = S(t * 1.5); J("head", .12, .3, 0); J("sL", -.5, 0, -.3); J("sR", -.5, 0, .3); J("eL", -1.2); J("eR", -1.2); J("earL", 0, 0, .8); J("earR", 0, 0, -.8); W.blanket.scale.set(1, 1 + b * .07, 1); pda = false; o.shade.scale.set(1.2, 1, 1.9);
    W.z.forEach((z, i) => { const a = (t * .35 + i / 3) % 1; z.position.set(.35 + a * .6 + S(a * 7) * .1, 1.1 + a * 1.4, -.9); z.scale.setScalar((.25 + a * .42) * clamp((1 - a) * 4)); });
  }
  if (k === "gone") {
    P("rig", S(t * .9) * .12, .75 + S(t * 1.8) * .16); J("rig", .08, S(t * .7) * .3, S(t * 1.1) * .1); J("sL", -1.45 + S(t * 2) * .1, .1, 0); J("sR", -1.45 + S(t * 2 + 1) * .1, -.1, 0); J("eL", .35 + S(t * 2) * .15); J("eR", .35 + S(t * 2 + 1) * .15); J("earL", -.4 + S(t * 2) * .2, 0, .2); J("earR", -.4 + S(t * 2) * .2, 0, -.2); pda = false; W.q.position.set(0, 3.35 + S(t * 2.6) * .1, 0);
  }
  if (k === "truck") { const w = S(t * 8); J("sL", 0, 0, -2.5 + w * .35); J("sR", 0, 0, 2.5 + w * .35); J("eL", 0, 0, -.2); J("eR", 0, 0, .2); P("rig", 0, Math.abs(S(t * 4)) * .12); talk = 1; W.q.position.set(0, 3 + S(t * 3) * .08, 0); }
  if (k === "flap") {
    J("rig", S(t * 2.1) * .08, S(t * 1.3) * .2, S(t * 2.6) * .17); J("head", .05, 0, S(t * 2.6 + 1) * .24); J("sL", .1, 0, -.6 + S(t * 2.6) * .25); J("sR", -.2, 0, .6 + S(t * 2.6) * .25); if (v < .02) { J("lL", 0, 0, -.12); J("lR", 0, 0, .12); } J("earL", 0, 0, .5 + S(t * 3) * .3); J("earR", 0, 0, -.5 + S(t * 3) * .3); o.eyes.forEach((e, i) => { e.rotation.z = t * (i ? -4 : 4); });
    W.star.forEach((s, i) => s.position.set(C(t * 3 + i * PI / 2) * .78, 2.35 + S(t * 6 + i) * .06, S(t * 3 + i * PI / 2) * .6)); W.wifi.position.set(0, 2.95, 0); W.wifi.visible = t % 1.6 < .9 && !(t % .3 < .08);
  }
  if (k === "hot") { const a = S(t * 14); J("sL", -.6, 0, -1.5 + a * .5); J("sR", -.6, 0, 1.5 - a * .5); J("eL", -1.5 + a * .4); J("eR", -1.5 - a * .4); P("rig", S(t * 34) * .015, Math.abs(S(t * 9)) * .1); J("lL", S(t * 9) * .5); J("lR", -S(t * 9) * .5); J("head", -.1, S(t * 3) * .3); rate = 26; talk = 1; W.flame.forEach((g, i) => { g.scale.set(g.k * (.8 + S(t * 9 + i) * .08), g.k * (.95 + S(t * 11 + i * 2.1) * .16), g.k * .8); g.rotation.z = S(t * 6 + i) * .06; }); }
  if (k === "full") {
    const w = S(t * 2.4), w2 = S(t * 2.4 - .5); J("rig", -.1, 0, w * .09); both(-1.1, .1, -.5); J("head", -.05, -.2, .12 - w * .1); if (v < .02) { J("lL", .12 + w * .16); J("lR", -.12 - w * .16); } pda = false; let y = .62; W.pile.forEach((b, i) => { const l = i / 3; b.position.set(.34 + S(t * 2.4 - i * .45) * .09 * i, y - .1, .8 + (i % 2 ? .03 : 0)); b.rotation.set(0, (i % 2 ? .3 : -.12), S(t * 2.4 - i * .45) * .05 * (1 + l)); y += i % 2 ? .35 : .49; }); void w2; const a = t % 1.3 / 1.3; W.drop.position.set(-.62, 2.2 - a * .5, .3); W.drop.scale.setScalar(.3 * (1 - a * a));
  }
  if (k === "app") { const h = Math.abs(S(t * 4)); W.alien.position.y = (o.model === "K3S" ? 1.05 : .98) + h * .14; W.alien.rotation.set(0, t * 1.6, S(t * 3) * .1); const r = S(t * 1.1) > 0; J("sR", 0, 0, r ? 2.75 + S(t * 12) * .15 : .3); J("eR", 0, 0, r ? -.6 : 0); J("sL", 0, 0, r ? -.3 : -2.75 + S(t * 12) * .15); J("eL", 0, 0, r ? 0 : .6); J("head", -.2, S(t * 2) * .15, S(t * 5) * .06); talk = 1; pda = false; J("earL", -.5, 0, 1.1); J("earR", -.5, 0, -1.1); }
  if (k === "job") { const a = Math.min(1, t % 3.6 / 2.4), e = ease(a); W.gift.position.set(S(t * 2) * .22 * (1 - a), 4.4 - e * 1.75, .1); W.gift.rotation.set(0, t * .6, S(t * 2) * .16 * (1 - a)); J("sL", 0, 0, -2.75); J("sR", 0, 0, 2.75); J("head", -.3); P("rig", 0, a === 1 ? Math.abs(S(t * 7)) * .16 : 0); W.bit.forEach((b, i) => { const a = (t * .45 + i / 9) % 1; b.position.set(S(i * 2.4) * 1.1 + S(t * 3 + i) * .08, 3.1 - a * 3, C(i * 2.4) * .6); b.rotation.set(t * 4 + i, t * 3, i); }); }
  if (k === "del") { const c = t % 3 / 3, a = clamp((c - .2) / .25), b = clamp((c - .78) / .2), x = a - b, inn = a === 1 && b === 0; o.j.rig.position.set(-.8 + 1.75 * x, S(x * PI) * 1.6 + (inn ? .15 : 0), 0); P("rig", -.8 + 1.75 * x, S(x * PI) * 1.6 + (inn ? .15 : 0)); J("rig", 0, 0, -S(x * PI) * .5); J("sL", 0, 0, -2.6); J("sR", 0, 0, 2.6); o.j.rig.scale.setScalar(1 - x * .5); sq = 0; W.bin.rotation.z = inn ? S(t * 30) * .06 : 0; o.shade.position.x = -.8; }

  if (o.zap) o.zap.forEach((b, i) => { if (!i) { b.position.set(-.95, 2.15 + S(t * 4) * .06, .2); b.rotation.y = S(t * 1.8) * .5; b.scale.setScalar(1.05); return; } const a = t * 1.6 + i * 2.09; b.scale.setScalar(.5); b.position.set(C(a) * 1, .8 + i * .3, S(a) * .7); b.on = S(t * 9 + i * 2) > -.55; });
  if (o.daze) o.daze.forEach((s, i) => s.position.set(C(t * 3 + i * PI / 2) * .78, 2.2 + S(t * 6 + i) * .06, S(t * 3 + i * PI / 2) * .6));

  /* ----- to the joints ----- */
  if (o.act === "drive" || k === "del") rate = 30; const e = dt > .5 ? 1 : 1 - Math.exp(-dt * rate);
  for (const n of JOINTS) { const g = o.j[n], a = T0[n]; if (!g || !a) continue; g.rotation.x += (a[0] - g.rotation.x) * e; g.rotation.y += (a[1] - g.rotation.y) * e; g.rotation.z += (a[2] - g.rotation.z) * e; g.position.x += (a[3] - g.position.x) * e; g.position.y += (a[4] - g.position.y) * e; g.position.z += (a[5] - g.position.z) * e; }
  if (sq) o.j.rig.scale.set(2 - sq, sq, 2 - sq);
  o.pda.on = pda; const shut = blink && !joy; if (o.lids.length) { o.eyes.forEach((x) => (x.on = !shut && !joy)); o.lids.forEach((x) => (x.on = shut)); o.joy.forEach((x) => (x.on = joy)); }
  const wide = talk ? S(t * 14) > -.2 : joy || (k !== "ok" ? true : S(t * .6) > .2); if (o.jaw) o.jaw.rotation.x = o.jawOpen ? (wide ? .42 : .1) : .06; else if (o.mouth2) { o.mouth.on = wide; o.mouth2.on = !wide; }
}
export const ACTS = { scan: "สแกนพัสดุ", carry: "ยกกล่องไปวาง", cart: "เข็นรถกล่อง", drive: "ขับรถยก", stack: "เรียงกล่อง", tape: "แพ็กกล่อง", sort: "คัดพัสดุที่สายพาน", clip: "เดินเช็กสต็อก", sweep: "กวาดพื้น", type: "นั่งดูจอ", drink: "จิบกาแฟ", game: "นั่งเล่นพัก", chat: "ยืนคุยกัน", dance: "เต้น", stretch: "ยืดเส้น", wave: "โบกมือ" };
