// Mockup 3 of the status centre: a small 2.5D hub where every device is a cartoon animal. Built into mockup-3.html (three.js inlined).
import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
const $ = (i) => document.getElementById(i), PI = Math.PI, rnd = (a, b) => a + Math.random() * (b - a);
let seed = 7; const sr = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + (seed / 2147483647) * (b - a); };

/* ---------- zones, access points, devices (invented) ---------- */
const Z = [[107,29,173,63],[141,97,138,41],[285,35,68,80],[358,28,157,64],[521,30,42,88],[358,97,157,39],[117,150,162,96],[356,148,128,98],[487,138,76,135],[110,255,30,26],[110,287,37,78],[151,291,126,75],[281,290,74,80],[360,290,200,80]].map(([x, y, w, h], i) => ({ n: i + 1, x: x - 105, y: y - 28, w, h, door: i > 10 }));
const AZ = { 1: 10, 2: 7, 3: 1, 4: 1, 5: 1, 6: 3, 7: 4, 8: 4, 9: 5, 10: 7, 11: 7, 12: 6, 13: 8, 14: 12, 15: 12, 16: 13, 17: 14, 18: 14, 19: 5, 20: 9, 21: 9, 22: 14, 23: 11, 24: 11 };
const AP = []; for (const z of Z) { const l = Object.keys(AZ).filter((k) => AZ[k] === z.n); l.forEach((k, i) => { const tall = z.h > z.w * 1.2, cw = tall ? z.w : z.w / l.length, ch = tall ? z.h / l.length : z.h; AP.push({ id: +k, name: "AP-" + k.padStart(2, "0"), z, cw, ch, x: tall ? z.x + z.w / 2 : z.x + cw * (i + .5), y: tall ? z.y + ch * (i + .5) : z.y + z.h * .5 }); }); }
const ap = (n) => AP.find((a) => a.id === n), w2 = (x, y) => [(x - 231) * .1, (y - 173) * .1];
// kind -> group (colour), words, what the animal does
const K = {
  ok: ["ok", "ปกติ", "เดินเล่นในโซน"], run: ["ok", "ย้ายโซน", "เดินหรือวิ่งตามความเร็ว"], chg: ["ok", "กำลังชาร์จ", "ออร่าสายฟ้าบนหัว"], job: ["ok", "กำลังลงแอป", "ของขวัญลอยลงมา"], flap: ["am", "หลุดๆ ติดๆ", "มึน ดาวหมุน"],
  low: ["am", "แบตใกล้หมด", "เดินหมดแรง"], hot: ["am", "เครื่องร้อน", "ไฟลุกท่วมตัว"], full: ["am", "พื้นที่ใกล้เต็ม", "แบกกล่องล้นหัว"], app: ["am", "แอปแปลก", "เอเลี่ยนเกาะหัว"],
  off: ["off", "เพิ่งดับ", "หลับ รอดูก่อน"], flat: ["bad", "หาย · น่าจะแบตหมด", "สลบอยู่กับพื้น"], gone: ["bad", "หายเกินกำหนด", "กลายเป็นผี"], truck: ["bad", "หาย · อาจไปกับรถ", "นั่งท้ายรถออกไป"],
};
const few = [["DEMO 01", "K3S", 4, 88, "ok"], ["DEMO 02", "Q9", 3, 46, "chg"], ["DEMO 03", "K3S", 8, 71, "hot"], ["DEMO 04", "Q9", 13, 9, "low"], ["DEMO 05", "K3S", 2, 64, "full"], ["DEMO 06", "Q9", 10, 57, "app"], ["DEMO 07", "K3S", 16, 5, "flat"], ["DEMO 08", "Q9", 17, 33, "truck"], ["DEMO 09", "K3S", 20, 52, "gone"], ["DEMO 10", "Q9", 14, 61, "off"], ["DEMO 11", "K3S", 15, 77, "job"], ["DEMO 12", "95W", 7, 69, "flap"], ["DEMO 13", "CT48", 6, 92, "ok"], ["DEMO 14", "K3S", 24, 81, "ok"], ["DEMO 15", "Q9", 18, 74, "ok"], ["DEMO 16", "K3S", 12, 66, "ok"]];
const many = Array.from({ length: 80 }, (_, i) => { const k = { 3: "hot", 9: "low", 16: "chg", 21: "gone", 27: "full", 33: "chg", 38: "app", 44: "off", 50: "low", 56: "job", 61: "flat", 66: "flap", 71: "truck", 75: "chg" }[i] || "ok"; return ["DEMO " + String(i + 1).padStart(2, "0"), i % 11 === 5 ? "95W" : i % 13 === 7 ? "CT48" : i % 3 ? "K3S" : "Q9", k === "truck" ? 18 : [3, 4, 5, 14, 15, 16, 17, 18, 22, 13, 2, 10, 7, 8, 20, 24, 21, 6, 11, 12][(i * 7 + (i >> 3)) % 20], k === "low" ? 8 : k === "flat" ? 4 : 25 + (i * 37) % 74, k]; });

/* ---------- shapes ---------- */
const col = (g, c, o = {}) => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute("uv"); if (o.s) g.scale(...(Array.isArray(o.s) ? o.s : [o.s, o.s, o.s])); if (o.r) { g.rotateX(o.r[0]); g.rotateY(o.r[1]); g.rotateZ(o.r[2]); } if (o.p) g.translate(...o.p); const k = new T.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([k.r, k.g, k.b], i * 3); g.setAttribute("color", new T.BufferAttribute(a, 3)); return g; };
const ball = (c, s, p, r) => col(new T.SphereGeometry(1, 20, 14), c, { s, p, r }), box = (c, s, p, r, rad = .06) => col(new RoundedBoxGeometry(...s, 2, Math.min(rad, ...s.map((v) => v / 2.1))), c, { p, r }), cyl = (c, a, b, h, p, r, n = 16) => col(new T.CylinderGeometry(a, b, h, n), c, { p, r });
const join = (...l) => mergeGeometries(l.flat());
const boltShape = new T.Shape([[.1, .5], [-.22, -.06], [-.02, -.06], [-.12, -.5], [.24, .1], [.03, .1], [.16, .5]].map((p) => new T.Vector2(...p)));
const bolt = new T.ExtrudeGeometry(boltShape, { depth: .08, bevelEnabled: false });
const flame = new T.LatheGeometry([[0, 0], [.17, .08], [.22, .24], [.15, .48], [.05, .72], [0, .9]].map((p) => new T.Vector2(...p)), 10);

/* ---------- the four animals: one per model ---------- */
const eyes = (c, x, y, z, r) => join([-1, 1].flatMap((s) => [ball("#ffffff", [r, r * 1.08, r * .5], [s * x, y, z]), ball(c, [r * .76, r * .84, r * .45], [s * x * .97, y, z + r * .22]), ball("#ffffff", [r * .26, r * .28, r * .15], [s * x * .97 + r * .28, y + r * .36, z + r * .6])]));
const shut = (x, y, z) => join([-1, 1].map((s) => col(new T.TorusGeometry(.1, .024, 6, 12, PI), "#2a1c16", { r: [0, 0, PI], p: [s * x, y + .02, z + .06] })));
const cheeks = (c, x, y, z) => [-1, 1].map((s) => ball(c, [.12, .075, .05], [s * x, y, z], [0, s * .5, 0]));
const pda = [box("#23303d", [.25, .42, .09], [0, -.5, .2], [-.5, 0, 0], .04), box("#58e6dc", [.19, .27, .03], [0, -.465, .25], [-.5, 0, 0], .01)];
const ANI = {
  K3S: { n: "เป็ด", body: join(ball("#ffc62e", [.54, .54, .48], [0, .7, 0]), ball("#ffdd6e", [.38, .4, .2], [0, .68, .33]), ball("#ffc62e", [.16, .12, .22], [0, .66, -.52], [-.6, 0, 0])),
    head: join(ball("#ffcb3d", [.63, .56, .56], [0, .5, 0]), col(new T.SphereGeometry(1, 26, 10, 0, PI * 2, 0, PI * .365), "#241b1c", { s: [.7, .64, .64], p: [0, .5, 0] }), col(new T.SphereGeometry(1, 20, 8, PI * .94, PI * 1.12, PI * .35, PI * .31), "#241b1c", { s: [.7, .64, .64], p: [0, .5, 0] }), ball("#241b1c", [.17, .045, .08], [-.13, 1.2, 0], [0, 0, -.55]), ball("#241b1c", [.17, .045, .08], [.13, 1.2, 0], [0, 0, .55]), ball("#3f9b4d", [.25, .085, .2], [0, .36, .56]), ball("#2f7f3e", [.2, .06, .15], [0, .3, .53]), cheeks("#ff9d8f", .43, .33, .4)), e: ["#3a1f12", .25, .5, .48, .155], hand: "#3f9b4d", arm: "#ffc62e", foot: ["#ff8a2b", .19] },
  Q9: { n: "นาก", body: join(ball("#8d6450", [.52, .58, .46], [0, .72, 0]), ball("#e8c9b2", [.35, .46, .2], [0, .7, .31]), ball("#7d5745", [.15, .14, .42], [0, .32, -.6], [.35, 0, 0])),
    head: join(ball("#a07560", [.68, .52, .54], [0, .48, 0]), ball("#f0d9c6", [.55, .27, .3], [0, .32, .34]), ball("#4a2f28", [.12, .08, .08], [0, .47, .63]), ball("#8d6450", [.12, .13, .08], [-.6, .72, 0]), ball("#8d6450", [.12, .13, .08], [.6, .72, 0]), cheeks("#ff9ec4", .42, .35, .5)), e: ["#0f3a3c", .29, .55, .46, .145], hand: "#7d5745", arm: "#8d6450", foot: ["#ff9ab0", .15] },
  "95W": { n: "กระต่าย", body: join(ball("#f7f3f0", [.5, .54, .45], [0, .7, 0]), ball("#ffffff", [.17, .17, .17], [0, .55, -.48])),
    head: join(ball("#fbf8f6", [.62, .54, .54], [0, .5, 0]), ...[-1, 1].flatMap((s) => [ball("#fbf8f6", [.15, .46, .1], [s * .27, 1.25, -.03], [0, 0, -s * .16]), ball("#ffb7c5", [.08, .33, .06], [s * .28, 1.25, .045], [0, 0, -s * .16])]), ball("#ff8fa6", [.07, .05, .05], [0, .42, .55]), cheeks("#ffb7c5", .4, .34, .42)), e: ["#7a2740", .25, .53, .45, .145], hand: "#ffffff", arm: "#f7f3f0", foot: ["#f3e6e2", .19] },
  CT48: { n: "หมี", body: join(ball("#5f86c9", [.55, .55, .48], [0, .72, 0]), ball("#c9dcfa", [.36, .4, .2], [0, .7, .33])),
    head: join(ball("#6d95d8", [.66, .56, .56], [0, .5, 0]), ...[-1, 1].flatMap((s) => [ball("#6d95d8", [.2, .2, .11], [s * .48, .98, 0]), ball("#c9dcfa", [.12, .12, .07], [s * .48, .98, .07])]), ball("#dce9ff", [.27, .2, .2], [0, .35, .44]), ball("#26304a", [.09, .065, .06], [0, .45, .63]), cheeks("#ff9ec4", .45, .36, .4)), e: ["#1d2338", .28, .55, .46, .14], hand: "#5277b8", arm: "#5f86c9", foot: ["#5277b8", .18] },
};
for (const a of Object.values(ANI)) { a.eyes = eyes(...a.e); a.shut = shut(a.e[1], a.e[2], a.e[3]); a.armR = join(ball(a.arm, [.14, .27, .14], [0, -.18, 0]), ball(a.hand, [.14, .14, .14], [0, -.4, .06]), pda); a.armL = join(ball(a.arm, [.14, .27, .14], [0, -.18, 0]), ball(a.hand, [.14, .14, .14], [0, -.4, .06])); a.footG = join(ball(a.foot[0], [a.foot[1], .09, .27], [0, .09, .09])); }
const M = (o) => new T.MeshStandardMaterial({ vertexColors: true, roughness: .78, side: T.DoubleSide, ...o });
const mats = { ok: M(), hot: M({ color: "#ffb39c", emissive: "#6b1500", emissiveIntensity: .35 }), low: M({ color: "#c9ccd2" }), off: M({ color: "#aab4c2" }), flat: M({ color: "#e8b4b0" }), gone: M({ color: "#ffb0b0", transparent: true, opacity: .42, emissive: "#ff3b4a", emissiveIntensity: .35, depthWrite: true }), chg: M({ emissive: "#5a4300", emissiveIntensity: .5 }) };
const flat = (c, o = {}) => new T.MeshBasicMaterial({ color: c, ...o });
const FX = { f1: flat("#ff5a1f", { transparent: true, opacity: .88 }), f2: flat("#ffd23f"), bolt: flat("#ffd91a"), aura: flat("#ffe45c", { transparent: true, opacity: .5, side: T.DoubleSide }), shadow: flat("#3a2a12", { transparent: true, opacity: .2, depthWrite: false }), red: flat("#ff3b4a", { transparent: true, opacity: .8, side: T.DoubleSide, depthWrite: false }), pick: flat("#ffb300", { side: T.DoubleSide, transparent: true, depthWrite: false }), dust: flat("#ffffff", { transparent: true, opacity: .7 }) };
function tex(fn, s = 128) { const c = document.createElement("canvas"); c.width = c.height = s; fn(c.getContext("2d"), s); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return new T.SpriteMaterial({ map: t, depthTest: false }); }
const word = (t, c, f = 100) => tex((g, s) => { g.font = `900 ${f}px Arial`; g.textAlign = "center"; g.textBaseline = "middle"; g.lineJoin = "round"; g.lineWidth = 18; g.strokeStyle = "#fff"; g.strokeText(t, s / 2, s / 2); g.fillStyle = c; g.fillText(t, s / 2, s / 2); });
const SP = { q: word("?", "#ff3b4a"), z: word("z", "#5b7bd6", 90), bat: tex((g, s) => { g.lineWidth = 9; g.fillStyle = "#fff"; g.strokeStyle = "#e23a3a"; g.beginPath(); g.roundRect(14, 38, 90, 52, 12); g.fill(); g.stroke(); g.fillStyle = "#e23a3a"; g.fillRect(106, 54, 11, 20); g.fillRect(25, 49, 14, 30); }), drop: tex((g) => { g.fillStyle = "#4db8ff"; g.strokeStyle = "#fff"; g.lineWidth = 7; g.beginPath(); g.moveTo(64, 14); g.quadraticCurveTo(108, 74, 64, 108); g.quadraticCurveTo(20, 74, 64, 14); g.fill(); g.stroke(); }), star: tex((g) => { g.fillStyle = "#ffd21f"; g.strokeStyle = "#fff"; g.lineWidth = 8; g.lineJoin = "round"; g.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 24 : 54, a = i / 10 * PI * 2 - PI / 2; g.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r); } g.closePath(); g.stroke(); g.fill(); }) };
const G = { ring: new T.RingGeometry(.62, .8, 32).rotateX(-PI / 2), disc: new T.CircleGeometry(.62, 24).rotateX(-PI / 2), halo: new T.TorusGeometry(.62, .035, 8, 32).rotateX(PI / 2), puff: new T.SphereGeometry(.16, 8, 6),
  boxes: join(box("#d9a05b", [.8, .5, .7], [0, .25, 0]), box("#fff1d6", [.12, .51, .71], [0, .25, 0]), box("#c98a45", [.66, .44, .6], [.06, .72, 0], [0, .3, 0]), box("#e4b06e", [.5, .4, .5], [-.05, 1.14, 0], [0, -.25, 0]), box("#58a7d8", [.13, .41, .51], [-.05, 1.14, 0], [0, -.25, 0])),
  alien: join(ball("#9a5cff", [.3, .25, .27], [0, .24, 0]), ball("#ffffff", [.13, .14, .08], [0, .28, .22]), ball("#1b0b38", [.075, .09, .06], [0, .28, .28]), cyl("#9a5cff", .025, .025, .24, [-.12, .52, 0], [0, 0, .3]), cyl("#9a5cff", .025, .025, .24, [.12, .52, 0], [0, 0, -.3]), ball("#7dff6a", .06, [-.16, .65, 0]), ball("#7dff6a", .06, [.16, .65, 0])),
  gift: join(box("#ff6f91", [.52, .4, .52], [0, 0, 0]), box("#ffffff", [.1, .41, .53], [0, 0, 0]), box("#ffffff", [.53, .41, .1], [0, 0, 0]), col(new T.SphereGeometry(1, 16, 8, 0, PI * 2, 0, PI / 2), "#58c7ff", { s: [.6, .45, .6], p: [0, .75, 0] }), ...[-1, 1].map((s) => cyl("#ffffff", .012, .012, .75, [s * .36, .48, 0], [0, 0, -s * .62]))) };

/** one animal with its parts and the effects of its state */
function creature(model, kind) {
  const A = ANI[model] || ANI.K3S, root = new T.Group(), rig = new T.Group(), head = new T.Group(), m = mats[kind] || (kind === "truck" ? mats.ok : mats.ok), mk = (g, p, par = rig, mm = m) => { const x = new T.Mesh(g, mm); if (p) x.position.set(...p); par.add(x); return x; };
  root.add(rig); head.position.y = 1.02; rig.add(head);
  const o = { root, rig, head, body: mk(A.body), aL: mk(A.armL, [-.5, .98, .04]), aR: mk(A.armR, [.5, .98, .04]), fL: mk(A.footG, [-.23, 0, 0]), fR: mk(A.footG, [.23, 0, 0]), fx: [], kind, t: rnd(0, 9) };
  mk(A.head, null, head); o.eyes = mk(A.eyes, null, head); o.shut = mk(A.shut, null, head); const asleep = kind === "off" || kind === "flat"; o.eyes.visible = !asleep; o.shut.visible = asleep;
  o.shadow = mk(G.disc, [0, .03, 0], root, FX.shadow); o.shadow.renderOrder = 1;
  const sp = (s, z = .7) => { const x = new T.Sprite(SP[s]); x.scale.set(z, z, 1); root.add(x); return x; };
  if (kind === "hot") for (let i = 0; i < 7; i++) { const g = new T.Group(), p = [[0, 1.85, -.1], [-.42, 1.75, -.15], [.42, 1.75, -.15], [-.72, .75, -.05], [.72, .75, -.05], [-.55, .05, .25], [.55, .05, .25]][i], z = i ? 1.15 : 1.6, b = mk(flame, null, g, FX.f1), c = mk(flame, [0, .03, .2], g, FX.f2); b.renderOrder = 1; c.renderOrder = 2; c.scale.set(z * .55, z * .6, z * .3); b.scale.setScalar(z); g.position.set(...p); rig.add(g); o.fx.push(g); }
  if (kind === "chg") { o.halo = mk(G.halo, [0, 2.4, 0], root, FX.aura); o.halo2 = mk(G.halo, [0, .2, 0], root, FX.aura); for (let i = 0; i < 4; i++) { const b = mk(bolt, null, root, FX.bolt); b.scale.setScalar(i ? .62 : 1.05); o.fx.push(b); } }
  if (kind === "low") { o.fx.push(sp("bat", .85), sp("drop", .34)); }
  if (kind === "gone") { o.fx.push(sp("q", 1)); }
  if (["gone", "flat", "truck"].includes(kind)) { o.red = mk(G.ring, [0, .06, 0], root, FX.red.clone()); o.red.renderOrder = 2; }
  if (kind === "flat") o.fx.push(sp("bat", .8), sp("star", .3), sp("star", .3));
  if (kind === "truck") o.fx.push(sp("q", .8));
  if (kind === "off") o.fx.push(sp("z", .6), sp("z", .6), sp("z", .6));
  if (kind === "flap") for (let i = 0; i < 4; i++) o.fx.push(sp("star", .34));
  if (kind === "full") o.fx.push(mk(G.boxes, [0, 1.0, 0], head));
  if (kind === "app") o.fx.push(mk(G.alien, [0, 1.02, 0], head));
  if (kind === "job") o.fx.push(mk(G.gift, null, root));
  for (let i = 0; i < 3; i++) { const p = mk(G.puff, null, root, FX.dust); p.visible = false; (o.puffs = o.puffs || []).push(p); }
  return o;
}
/** pose for this moment. v = speed in floor units a second (0 = standing) */
function pose(o, t, v) {
  const k = o.kind, q = t + o.t, run = v > 2.6, f = run ? 15 : k === "low" ? 4 : 4 + v * 3.4, s = v > .02 ? Math.sin(q * f) : 0, amp = run ? 1 : k === "low" ? .35 : .62, S = Math.sin;
  o.rig.rotation.set(0, 0, 0); o.rig.position.set(0, 0, 0); o.rig.scale.set(1, 1, 1); o.head.rotation.set(0, 0, 0);
  o.fL.position.set(-.23, Math.max(0, s) * .22 * amp, s * .3 * amp); o.fR.position.set(.23, Math.max(0, -s) * .22 * amp, -s * .3 * amp);
  o.aL.rotation.set(-s * amp, 0, -.32); o.aR.rotation.set(s * amp, 0, .32);
  if (v > .02) { o.rig.position.y = Math.abs(S(q * f)) * (run ? .2 : .07); o.rig.rotation.z = s * .07; if (run) o.rig.rotation.x = .24; o.head.rotation.x = run ? -.35 : -.18; } else { const b = S(q * 2.4) * .02; o.rig.scale.set(1 - b, 1 + b, 1 - b); o.aL.rotation.x = -.15; o.aR.rotation.x = -.75; o.head.rotation.x = -.2 + S(q * .7) * .05; o.head.rotation.y = S(q * .5) * .25; }
  o.puffs.forEach((p, i) => { p.visible = run; const a = (q * 2.6 + i / 3) % 1; p.position.set((i - 1) * .2, .1 + a * .35, -.5 - a * .8); p.scale.setScalar(.5 + a); });
  const awake = !(k === "off" || k === "flat"); if (awake) { const bl = (q % 3.7) < .13; o.eyes.visible = !bl; o.shut.visible = bl; }
  if (k === "hot") { o.fx.forEach((g, i) => g.scale.set(1 + S(q * 11 + i) * .12, 1 + S(q * 14 + i * 2) * .28, 1)); if (v < .02) { o.rig.position.x = S(q * 32) * .025; o.aL.rotation.z = -1.9 + S(q * 13) * .5; o.aR.rotation.z = 1.9 - S(q * 13) * .5; } }
  if (k === "low") { o.rig.rotation.x = .2; o.head.rotation.x = .38; o.head.rotation.z = S(q * 1.6) * .08; o.aL.rotation.set(-.55, 0, 0); o.aR.rotation.set(-.55, 0, 0); o.rig.scale.y = .93; o.eyes.scale.y = .55; o.eyes.position.y = .2; o.fx[0].position.set(0, 2.5 + S(q * 3) * .05, 0); o.fx[0].visible = q % .9 < .62; const a = q % 1.5 / 1.5; o.fx[1].position.set(.62, 1.75 - a * .6, .4); }
  if (k === "chg") { o.halo.position.y = 2.35 + S(q * 3) * .06; o.halo.scale.setScalar(1 + S(q * 6) * .07); const u = q * .8 % 1; o.halo2.position.y = .1 + u * 2; o.halo2.scale.setScalar(1.25 - u * .2); o.aL.rotation.z = -2.5; o.aR.rotation.z = 2.5; o.fx.forEach((b, i) => { if (!i) { b.position.set(0, 2.95 + S(q * 5) * .06, 0); b.rotation.y = S(q * 1.8) * .5; b.scale.setScalar(1.1 + (S(q * 17) > .6 ? .25 : 0)); return; } const a = q * 2.2 + i * 2.1; b.position.set(Math.cos(a) * .85, 1.95 + S(q * 4 + i) * .2, S(a) * .6); b.visible = S(q * 9 + i * 2) > -.55; }); }
  if (k === "gone") { o.rig.position.y = .55 + S(q * 1.8) * .18; o.fL.position.y = o.fR.position.y = -.1; o.aL.rotation.set(-1.4, 0, -.2); o.aR.rotation.set(-1.4, 0, .2); o.rig.rotation.z = S(q * 1.1) * .12; o.fx[0].position.set(0, 3.05 + S(q * 2.6) * .1, 0); }
  if (o.red) { const a = q * .75 % 1; o.red.scale.setScalar(.7 + a * 1.5); o.red.material.opacity = .85 * (1 - a); }
  if (k === "flat") { o.rig.rotation.set(-.35, 0, PI / 2); o.rig.position.set(.95, .5, 0); o.aL.rotation.set(-.9, 0, -.2); o.aR.rotation.set(-1.2, 0, .5); o.head.rotation.set(-.1, 0, .12); o.fx[0].position.set(0, 1.75 + S(q * 3) * .05, 0); o.fx[0].visible = q % 1 < .7; [1, 2].forEach((i) => o.fx[i].position.set(-.65 + Math.cos(q * 3 + i * PI) * .5, 1.35, S(q * 3 + i * PI) * .25)); o.shadow.scale.set(1.8, 1, 1); }
  if (k === "off") { o.rig.position.y = -.12 + S(q * 1.5) * .015; o.rig.scale.y = .92 + S(q * 1.5) * .02; o.fL.position.set(-.26, .06, .34); o.fR.position.set(.26, .06, .34); o.head.rotation.set(.32, 0, .22); o.aL.rotation.x = o.aR.rotation.x = -.3; o.fx.forEach((z, i) => { const a = (q * .4 + i / 3) % 1; z.position.set(.5 + a * .5 + S(a * 6) * .1, 1.9 + a * 1.1, 0); z.scale.setScalar(.3 + a * .42); }); }
  if (k === "flap") { o.rig.rotation.z = S(q * 3.2) * .16; o.head.rotation.z = S(q * 3.2 + 1) * .2; o.fx.forEach((s2, i) => s2.position.set(Math.cos(q * 3.4 + i * PI / 2) * .75, 2.25 + S(q * 6 + i) * .06, S(q * 3.4 + i * PI / 2) * .5)); }
  if (k === "full") { o.fx[0].rotation.z = S(q * 2.6) * .09; o.aL.rotation.set(0, 0, -2.6); o.aR.rotation.set(0, 0, 2.6); }
  if (k === "app") { o.fx[0].position.y = 1.02 + Math.abs(S(q * 5)) * .14; o.fx[0].rotation.y = S(q * 2) * .6; if (v < .02) o.head.rotation.z = S(q * 9) * .06; }
  if (k === "job") { const a = Math.min(1, q % 3.4 / 2.4); o.fx[0].position.set(S(q * 2) * .16 * (1 - a), 4.2 - a * 1.75, .1); o.fx[0].rotation.z = S(q * 2) * .15 * (1 - a); o.aL.rotation.set(0, 0, -2.7); o.aR.rotation.set(0, 0, 2.7); o.head.rotation.x = -.25; }
  if (k === "truck") { o.fx[0].position.set(0, 2.75 + S(q * 3) * .08, 0); o.aL.rotation.z = -2.4 + S(q * 9) * .4; }
}

/* ---------- the hub ---------- */
const lights = (s) => { s.add(new T.HemisphereLight("#fff6e4", "#b9b49a", 1.55)); const d = new T.DirectionalLight("#fff0d8", 1.75); d.position.set(-22, 34, 20); s.add(d); const r = new T.DirectionalLight("#cfe6ff", .45); r.position.set(20, 12, -20); s.add(r); return d; };
const scene = new T.Scene(); scene.background = new T.Color("#a9d487");
const sun = lights(scene); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -36, right: 36, top: 32, bottom: -32, far: 100 }); sun.shadow.bias = -.0008; sun.shadow.normalBias = .04; sun.shadow.radius = 5;
const stat = M(), hard = []; const put = (...g) => hard.push(...g.flat());
const PASTEL = ["#ffe2a8", "#cfe8c9", "#ffd0bd", "#c6e3f3", "#e3d3f3", "#d2ecdd", "#ffdcc0", "#cddcf7", "#f9d3dc", "#dff0cf", "#e6dcf2", "#f7e3b0", "#cde9e6", "#f4d6c2"];
put(box("#a9d487", [150, 1, 120], [0, -1.15, 0], null, .1), box("#efe3cd", [49, .7, 37.6], [0, -.35, 0], null, .3), box("#8a929c", [49, .3, 9], [0, -.62, 23.2], null, .1));
for (let i = -5; i < 6; i++) put(box("#ffffff", [2, .02, .25], [i * 4.4, -.46, 25.3]));
// back and side walls, cut low so nobody is hidden
put(box("#fff8ea", [49, 3.1, .5], [0, 1.4, -18.9], null, .15), box("#e58f5b", [49.3, .35, .8], [0, 3, -18.9], null, .15), box("#fff8ea", [.5, 3.1, 37.6], [-24.4, 1.4, 0], null, .15), box("#e58f5b", [.8, .35, 37.8], [-24.4, 3, 0], null, .15));
for (let i = 0; i < 9; i++) put(box("#9fdcf5", [3.2, 1.3, .12], [-20.5 + i * 5.1, 1.75, -18.62]), box("#ffffff", [.12, 1.3, .16], [-20.5 + i * 5.1, 1.75, -18.6]));
const crate = (x, z, s = 1, c = "#d9a05b") => [box(c, [.95 * s, .75 * s, .85 * s], [x, .15 + .37 * s, z]), box("#fff1d6", [.14 * s, .76 * s, .86 * s], [x, .15 + .37 * s, z])];
const plant = (x, z) => [cyl("#f4f1ea", .34, .26, .55, [x, .42, z]), ball("#59a95b", [.5, .62, .5], [x, 1.15, z]), ball("#79c46e", [.34, .4, .34], [x + .22, 1.45, z + .12])];
const rack = (x, z, w) => [...[-1, 1].flatMap((s) => [-.35, .35].map((d) => box("#3f7fc0", [.1, 2, .1], [x + s * w / 2, 1.1, z + d]))), ...[.55, 1.3, 2].map((y) => box("#f2a33c", [w, .1, .85], [x, y, z])), ...[.6, 1.35].flatMap((y) => Array.from({ length: Math.floor(w / .85) }, (_, i) => sr() < .82 ? box(["#d9a05b", "#c98a45", "#e4b06e", "#e8c48f"][Math.floor(sr(0, 4))], [.62, sr(.35, .58), .6], [x - w / 2 + .5 + i * .85, y + .26, z]) : null).filter(Boolean))];
const desk = (x, z) => [box("#f7ead3", [1.5, .1, .8], [x, .95, z]), ...[-1, 1].map((s) => box("#c9b28d", [.1, .8, .7], [x + s * .65, .55, z])), box("#2c3a49", [.75, .5, .06], [x, 1.4, z - .15]), box("#6fe6dc", [.65, .4, .03], [x, 1.4, z - .11]), box("#e9edf1", [.55, .04, .2], [x, 1.02, z + .18])];
const tree = (x, z, s = 1) => [cyl("#8a5b3a", .3 * s, .42 * s, 2 * s, [x, .3 * s, z]), ball("#5fae52", [1.7 * s, 1.6 * s, 1.7 * s], [x, 2.5 * s, z]), ball("#7cc665", [1.2 * s, 1.1 * s, 1.2 * s], [x + .7 * s, 3.3 * s, z + .4 * s]), ball("#6cba5a", [1 * s, .9 * s, 1 * s], [x - .9 * s, 3 * s, z + .5 * s])];
for (const z of Z) {
  const [x, y] = w2(z.x + z.w / 2, z.y + z.h / 2), w = z.w * .1, h = z.h * .1, x0 = x - w / 2, z0 = y - h / 2;
  put(box("#ffffff", [w, .2, h], [x, .05, y], null, .1), box(PASTEL[z.n - 1], [w - .28, .2, h - .28], [x, .075, y], null, .09));
  if (z.n === 11) put(desk(x - .3, z0 + 1), desk(x - .3, z0 + 3.1), plant(x0 + w - .5, z0 + .7));
  else if (z.n === 8) { put(desk(x - 4.2, z0 + 1.7), desk(x - 1.4, z0 + 1.7), desk(x + 1.4, z0 + 1.7), desk(x + 4.2, z0 + 1.7), box("#2c3a49", [7.4, 2.1, .16], [x, 2.05, z0 + .4]), box("#123c4a", [7.1, 1.8, .05], [x, 2.05, z0 + .5]), plant(x0 + .6, z0 + 9), plant(x0 + w - .6, z0 + 9)); for (let i = 0; i < 12; i++) put(box(i % 4 === 1 ? "#ffc93c" : "#5fe6d8", [.32, .3 + sr(0, .95), .04], [x - 3 + i * .54, 1.75, z0 + .54], null, .02)); }
  else if (z.n === 3) put(box("#f08a6c", [3.4, .5, 1.1], [x, .45, z0 + .95], null, .2), box("#e5785a", [3.4, 1, .35], [x, .8, z0 + .5], null, .15), box("#f7ead3", [1.5, .12, .8], [x, .55, z0 + 2.2]), cyl("#c9b28d", .1, .1, .4, [x, .35, z0 + 2.2]), cyl("#ffffff", .1, .08, .16, [x + .3, .69, z0 + 2.2]), plant(x0 + .7, z0 + .8), plant(x0 + w - .7, z0 + .8));
  else if (z.n === 10) put(plant(x0 + .55, z0 + .6));
  else if (z.n === 2) { put(box("#59636e", [w - 2, .35, 1], [x, .75, y - .7], null, .15), box("#39424c", [w - 2.2, .05, .7], [x, .94, y - .7])); for (let i = 0; i < 6; i++) put(box("#aab3bd", [.12, .5, .8], [x0 + 1.8 + i * (w - 3.6) / 5, .38, y - .7])); }
  else if (z.n === 6) put(rack(x - 4.6, z0 + .6, 4), rack(x + 4.6, z0 + .6, 4));
  else if (z.n === 5) put(crate(x0 + .7, z0 + .7), crate(x0 + 1.75, z0 + .7, .8, "#c98a45"));
  else if (z.n === 9) put(rack(x, z0 + .7, 5.2), crate(x0 + 6.7, z0 + 12.6), crate(x0 + 6.6, z0 + 11.5, .8), plant(x0 + .6, z0 + 12.8));
  else if (z.door) { for (let i = 0; i < Math.round(w / 3.4); i++) put(crate(x0 + .9 + i * 3.4, z0 + .7, sr(.8, 1.05)), crate(x0 + 1.9 + i * 3.4, z0 + .7, sr(.65, .9), "#c98a45")); }
  else { const n = Math.max(1, Math.floor(w / 6)); for (let i = 0; i < n; i++) put(rack(x0 + w * (i + .5) / n, z0 + .65, Math.min(4.4, w / n - 1.2))); put(crate(x0 + w - .7, z0 + h - .7, .8)); }
}
const beltBox = Array.from({ length: 5 }, (_, i) => { const m = new T.Mesh(join(crate(0, 0, .62, ["#d9a05b", "#e4b06e", "#c98a45"][i % 3])), stat); scene.add(m); return m; });
for (const a of AP) { const [x, y] = w2(a.x, a.y); a.p = [x, y - Math.min(a.ch * .1 * .22, 1.3)]; put(cyl("#ffffff", .07, .09, 2.5, [a.p[0], 1.35, a.p[1]]), cyl("#dfe6ec", .3, .36, .14, [a.p[0], .2, a.p[1]]), box("#ffffff", [.85, .28, .5], [a.p[0], 2.65, a.p[1]], null, .13), ball("#35c9ba", .07, [a.p[0], 2.65, a.p[1] + .27]), ...[-1, 1].map((s) => cyl("#ffffff", .035, .035, .5, [a.p[0] + s * .28, 2.98, a.p[1]], [0, 0, -s * .25]))); }
for (const [x, z, s] of [[-30, -14, 1.5], [-29, -3, 1.1], [-31, 7, 1.4], [-28.500, 17, 1], [30, -15, 1.4], [28.500, -6, 1], [31, 4, 1.5], [29, 14, 1.1], [-19, -24, 1.4], [-8, -25, 1.1], [4, -24, 1.5], [15, -25, 1.1], [25, -24, 1.4], [-37, 1, 1.6], [38, -3, 1.6]]) put(tree(x, z, s));
for (let i = 0; i < 90; i++) { const side = i % 3, x = side ? (side === 1 ? sr(-38, -26) : sr(26, 38)) : sr(-30, 30), z = side ? sr(-18, 20) : sr(-27, -21); put(ball(["#ffffff", "#ffd23f", "#ff9ec4"][i % 3], [.2, .1, .2], [x, -.45, z]), ball("#ffb02e", [.08, .08, .08], [x, -.37, z])); }
const hub = new T.Mesh(join(hard), stat); hub.castShadow = hub.receiveShadow = true; scene.add(hub);
const truckGeo = join(box("#f7f4ee", [2.7, 2.3, .15], [0, 1.6, 4.3]), ...[-1, 1].map((s) => box("#f7f4ee", [.12, 1.1, 4.4], [s * 1.3, 1, 2.1])), box("#d8d2c4", [2.7, .2, 4.4], [0, .4, 2.1]), box("#ffc928", [2.6, 1.9, 1.7], [0, 1.1, 5.4], null, .35), box("#8fd6f2", [2.2, .8, .1], [0, 1.45, 6.25]), ...[-1, 1].flatMap((s) => [1, 5.2].map((z) => cyl("#2e353d", .45, .45, .35, [s * 1.2, .1, z], [0, 0, PI / 2]))));
const trucks = [[-15, 0], [-2.3, 1], [8.500, 2], [15, 3]].map(([x, i]) => { const m = new T.Mesh(truckGeo, stat); m.position.set(x, -.35, 18.7); m.userData.i = i; scene.add(m); return m; });

/* ---------- moving about ---------- */
// from inside a zone to the aisles: the last point lies on the long aisle (y 250) or the middle one (x 214)
const OUT = { 1: [[177, 45], [177, 92], [214, 97]], 2: [[177, 92], [214, 97]], 3: [[214, 91]], 4: [[250, 60], [250, 92], [214, 97]], 5: [[413, 60], [413, 106], [381, 109], [381, 250]], 6: [[250, 90], [214, 97]], 7: [[177, 170], [214, 170]], 8: [[248, 170], [214, 170]], 9: [[381, 170], [381, 250]], 10: [[38, 245], [38, 250]], 11: [[38, 290], [38, 250]], 12: [[100, 262], [100, 250]], 13: [[212, 262], [212, 250]], 14: [[320, 262], [320, 250]] };
function way(a, b, to) { const p = [...OUT[a.z.n]], q = [...OUT[b.z.n]].reverse(), e = p[p.length - 1], f = q[0], mid = (e[1] === 250) !== (f[1] === 250) ? [[214, 250]] : []; return [...(a.z === b.z ? [] : [...p, ...mid, ...q]).map((c) => w2(...c)), to]; }
const spot = (a) => [a.p[0] + rnd(-1, 1) * Math.max(.4, a.cw * .05 - .8), Math.min((a.z.y + a.z.h - 173) * .1 - .5, a.p[1] + .7 + Math.random() * Math.max(.4, a.ch * .1 * .5 - .6))];
let D = [], sel = new Set(), pick = null, q = "", show = "bad", page = 0, hover = null;
const still = matchMedia("(prefers-reduced-motion:reduce)").matches, stays = (k) => ["gone", "flat", "off", "chg", "job"].includes(k);
function fill(list) {
  D.forEach((d) => { scene.remove(d.c.root); d.tag.remove(); }); const size = list.length > 40 ? 1 : 1.35; $("aps").querySelectorAll(".nm").forEach((e) => e.remove());
  D = list.map(([name, m, a, b, k]) => { const d = { name, m, ap: ap(a), b, k, g: K[k][0], c: creature(m, k), path: [], wait: rnd(0, 4), v: 0, dir: 0 }; d.pos = spot(d.ap); d.c.root.scale.setScalar(size); d.sz = size; scene.add(d.c.root); d.tag = document.createElement("div"); d.tag.className = "nm " + d.g; d.tag.innerHTML = `<b>${name}</b><i>${K[k][1]}</i>`; $("aps").append(d.tag); return d; });
  // start apart from each other
  for (let r = 0; r < 60; r++) for (const d of D) for (const e of D) if (d !== e && d.ap === e.ap && Math.hypot(d.pos[0] - e.pos[0], d.pos[1] - e.pos[1]) < 1.15 * size) d.pos = spot(d.ap);
  const o = { bad: 0, am: 1, off: 2, ok: 3 }; D.sort((a, b) => o[a.g] - o[b.g] || a.name.localeCompare(b.name));
  const tr = D.find((d) => d.k === "truck"); trucks.forEach((t) => (t.userData.d = tr && t.userData.i === 2 ? tr : null)); sel.clear(); pick = null; page = 0; side();
}
function travel(d, to, sp) { d.from = d.ap; d.path = way(d.ap, to, spot(to)); d.ap = to; d.sp = sp; d.trip = true; say(`${d.name} ${sp > 2.6 ? "วิ่ง" : "เดิน"}จากโซน ${d.from.z.n} ไปโซน ${to.z.n}`); side(); }
let sayT = 0; const say = (t) => { $("say").textContent = t; $("say").classList.add("on"); clearTimeout(sayT); sayT = setTimeout(() => $("say").classList.remove("on"), 5000); };
function trip() { const l = D.filter((d) => d.k === "ok" && !d.trip); if (!l.length) return; const d = pick && l.includes(pick) ? pick : l[Math.floor(Math.random() * l.length)], to = AP.filter((a) => a.z !== d.ap.z && a.z.n !== 10); travel(d, to[Math.floor(Math.random() * to.length)], Math.random() < .5 ? 1.9 : 4.6); }
function step(d, t, dt) {
  if (d.k === "truck") { const tr = trucks[2], a = (t * .085) % 1, z = 18.7 + (a < .25 ? 0 : a < .8 ? ((a - .25) / .55) ** 2 * 26 : 0); tr.position.z = z; tr.visible = a < .8 || a > .9; d.c.root.visible = tr.visible; d.pos = [tr.position.x, z + 1.8]; d.c.root.position.set(d.pos[0], .15, d.pos[1]); d.c.root.rotation.y = PI * (a < .25 ? 0 : 1); d.c.shadow.visible = false; pose(d.c, t, 0); return; }
  if (d.path.length) { const g = d.path[0], dx = g[0] - d.pos[0], dy = g[1] - d.pos[1], l = Math.hypot(dx, dy), v = d.trip ? d.sp : d.k === "low" ? .3 : .85; d.v = v; if (l < v * dt + .02) { d.pos = g; d.path.shift(); if (!d.path.length) { d.trip = false; d.wait = rnd(1.5, 6); d.v = 0; } } else { d.pos = [d.pos[0] + dx / l * v * dt, d.pos[1] + dy / l * v * dt]; const a = Math.atan2(dx, dy); d.dir += Math.atan2(Math.sin(a - d.dir), Math.cos(a - d.dir)) * Math.min(1, dt * 9); } }
  else { d.v = 0; d.dir += Math.atan2(Math.sin(-d.dir), Math.cos(-d.dir)) * Math.min(1, dt * 4); if (!stays(d.k) && !still && (d.wait -= dt) < 0) d.path = [spot(d.ap)]; }
  d.c.root.position.set(d.pos[0], .18, d.pos[1]); d.c.root.rotation.y = d.dir; pose(d.c, t, d.v);
}

/* ---------- camera, labels, clicks ---------- */
const cam = new T.PerspectiveCamera(20, 1, 1, 400), view = { x: 0, z: 1.2, s: 1 }, aim = { x: 0, z: 1.2, s: 1 };
const ren = new T.WebGLRenderer({ canvas: $("cv"), antialias: true }); ren.shadowMap.enabled = true; ren.shadowMap.type = T.PCFSoftShadowMap; ren.shadowMap.autoUpdate = false; ren.shadowMap.needsUpdate = true;
const ringP = new T.Mesh(G.ring, FX.pick); ringP.position.y = .3; ringP.renderOrder = 3; const rings = []; const v3 = new T.Vector3(); let W = 1, H = 1;
function place() { const far = (W / H > 1.75 ? 101 : 101 * 1.75 / (W / H)) / view.s, dir = v3.set(-.13, .9, 1).normalize(); cam.position.set(view.x + dir.x * far, dir.y * far, view.z + dir.z * far); cam.lookAt(view.x, .5, view.z); cam.updateMatrixWorld(); }
const scr = (x, y, z) => { v3.set(x, y, z).project(cam); return [(v3.x + 1) / 2 * W, (1 - v3.y) / 2 * H]; };
for (const a of AP) { a.el = document.createElement("div"); a.el.className = "ap"; $("aps").append(a.el); } for (const z of Z) { z.el = document.createElement("div"); z.el.className = "zn"; z.el.textContent = z.n; $("aps").append(z.el); }
const hit = (d) => { if (!q) return true; const m = q.match(/^โซน\s*(\d+)$/); return m ? d.ap.z.n === +m[1] : [d.name, d.m, ANI[d.m].n, d.ap.name, "โซน " + d.ap.z.n, K[d.k][1]].join(" ").toLowerCase().includes(q); }, found = () => D.filter(hit).sort((a, b) => sel.has(b) - sel.has(a));
function labels() {
  const nar = W < 640, used = []; const put2 = (e, x, y, on, w, h) => { let ok = on && x > 10 && x < W - 10 && y > 14 && y < H - 2; if (ok && w) { ok = !used.some((u) => Math.abs(u[0] - x) < (u[2] + w) / 2 && Math.abs(u[1] - y) < (u[3] + h) / 2); if (ok) used.push([x, y, w, h]); } e.style.opacity = ok ? 1 : 0; e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%)`; };
  for (const z of Z) { const [x, y] = w2(z.x, z.y + z.h); put2(z.el, ...scr(x + .75, .2, y - .15), true); }
  const tall = { ok: 2.5, chg: 3.6, hot: 3, low: 3.1, full: 3.9, app: 3, gone: 3.8, flat: 2.4, off: 2.4, job: 4.4, flap: 2.8, truck: 3.4 };
  const want = (d) => d === pick || d === hover || sel.has(d) || (q && hit(d)) || d.trip || show === "all" || (show === "bad" && d.g !== "ok");
  for (const d of [...D].sort((a, b) => (b === pick) - (a === pick) || (b === hover) - (a === hover) || sel.has(b) - sel.has(a))) { const p = d.c.root.position, [x, y] = scr(p.x, tall[d.k] * d.sz, p.z), t = d.trip ? (d.sp > 2.6 ? "กำลังวิ่งไปโซน " : "กำลังเดินไปโซน ") + d.ap.z.n : K[d.k][1]; if (d.t0 !== t) { d.t0 = t; d.tag.lastChild.textContent = t; } d.tag.classList.toggle("sel", d === pick || sel.has(d)); put2(d.tag, x, y, d.c.root.visible && want(d) && (!nar || d === pick || sel.has(d) || d.g === "bad"), nar ? 92 : 104, 36); d.sx = x; d.sy = scr(p.x, 1.2 * d.sz, p.z)[1]; }
  for (const a of AP) { const n = D.filter((d) => d.ap === a).length; if (a.n !== n) { a.n = n; a.el.innerHTML = a.name + (n ? `<b>${n}</b>` : ""); a.el.classList.toggle("no", !n); } put2(a.el, ...scr(a.p[0], 3.35, a.p[1]), !nar || view.s > 1.4, 62, 18); }
}
const at = (e) => { const b = $("cv").getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top; let m = null, s = 34 * Math.max(1, view.s * .8); for (const d of D) { const l = Math.hypot(d.sx - x, d.sy - y); if (l < s) { s = l; m = d; } } return m; };
$("cv").onmousemove = (e) => { hover = at(e); $("cv").style.cursor = hover ? "pointer" : "default"; }; $("cv").onmouseleave = () => { hover = null; }; $("cv").onclick = (e) => { const d = at(e); d ? choose(d) : all(); };
function choose(d) { if (sel.has(d)) sel.delete(d); else sel.add(d); pick = sel.has(d) ? d : [...sel].pop() || null; side(); }
function all() { sel.clear(); pick = null; side(); }
/* ---------- words ---------- */
function side() {
  const n = (g) => D.filter((d) => d.g === g).length; $("sum").innerHTML = [[D.length, "เครื่อง", ""], [n("ok"), "ปกติ", "ok"], [n("am"), "มีปัญหา", "am"], [n("off"), "เพิ่งดับ", "off"], [n("bad"), "หาย", "bad"]].map(([v, t, c]) => `<span class="${c}"><b>${v}</b>${t}</span>`).join("");
  $("now").hidden = !pick; if (pick) $("now").innerHTML = `<h1>${pick.name}<small>${pick.m} · ${ANI[pick.m].n}</small></h1><p class="dt ${pick.g}">${K[pick.k][1]}</p><p>โซน ${pick.ap.z.n} · ${pick.ap.name}</p><div class="bt"><u><i class="${pick.b < 15 ? "bad" : ""}" style="width:${pick.b}%"></i></u>${pick.b}%</div>`;
  const l = found(), S = pick ? 9 : 12, P = Math.max(1, Math.ceil(l.length / S)); page %= P; $("tt").textContent = q ? `ค้นเจอ ${l.length} เครื่อง` : "ทุกเครื่อง"; $("pg").hidden = P < 2; $("pg").textContent = `หน้า ${page + 1}/${P} ›`; $("none").hidden = !!l.length; $("clr").hidden = !sel.size; $("clr").textContent = `เลือก ${sel.size} เครื่อง · ดูทั้งหมด`;
  $("tb").replaceChildren(...l.slice(page * S, page * S + S).map((d) => { const r = document.createElement("tr"); r.className = sel.has(d) ? "sel" : ""; r.innerHTML = `<td><b>${d.name}</b><small>${d.m}</small></td><td>โซน ${d.ap.z.n}<small>${d.ap.name}</small></td><td class="dt ${d.g}">${K[d.k][1].replace("หาย · ", "")}</td>`; r.onclick = () => choose(d); r.onmouseenter = () => { hover = d; }; r.onmouseleave = () => { hover = null; }; return r; }));
  document.querySelectorAll("[data-b]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.b === show));
}
$("q").oninput = () => { q = $("q").value.trim().toLowerCase(); page = 0; side(); }; $("pg").onclick = () => { page++; side(); }; $("clr").onclick = all; $("go").onclick = trip; document.querySelectorAll("[data-b]").forEach((b) => (b.onclick = () => { show = b.dataset.b; side(); }));
$("many").onclick = () => { const big = D.length < 20; fill(big ? many : few); $("many").textContent = big ? "กลับไป 16 เครื่อง" : "ลองดูตอนมี 80 เครื่อง"; };

/* ---------- the row of sample moves ---------- */
const s2 = new T.Scene(); lights(s2); const keys = Object.keys(K).filter((k) => k !== "truck"), stage = keys.map((k, i) => { const c = creature(["K3S", "Q9"][i % 2], k === "run" ? "ok" : k); c.root.position.x = 0; s2.add(c.root); c.root.visible = false; return c; }), cam2 = new T.PerspectiveCamera(20, 1, 1, 60); cam2.position.set(0, 4.6, 12.4); cam2.lookAt(0, 1.75, 0);
$("moves").innerHTML = keys.map((k) => `<figure><div></div><figcaption class="${K[k][0]}"><b>${K[k][1].replace("หาย · ", "")}</b>${K[k][2]}</figcaption></figure>`).join("");
const ren2 = new T.WebGLRenderer({ canvas: $("cv2"), antialias: true, alpha: true });
function row(t) { const c = $("cv2"), b = c.getBoundingClientRect(); if (b.bottom < 0 || b.top > innerHeight) return; const w = c.clientWidth, h = c.clientHeight, pr = Math.min(1.5, devicePixelRatio); if (row.w !== w || row.h !== h) { row.w = w; row.h = h; ren2.setPixelRatio(pr); ren2.setSize(w, h, false); } ren2.setScissorTest(false); ren2.clear(); ren2.setScissorTest(true); [...$("moves").children].forEach((f, i) => { const r = f.firstChild.getBoundingClientRect(), x = r.left - b.left, y = b.bottom - r.bottom; if (r.right < b.left || r.left > b.right) return; const o = stage[i]; o.root.visible = true; pose(o, t, keys[i] === "run" ? 4.6 : ["ok", "low"].includes(keys[i]) ? (keys[i] === "low" ? .3 : .9) : 0); o.root.rotation.y = keys[i] === "run" ? .9 : ["ok", "low"].includes(keys[i]) ? .5 : 0; ren2.setViewport(x, y, r.width, r.height); ren2.setScissor(x, y, r.width, r.height); cam2.aspect = r.width / r.height; cam2.updateProjectionMatrix(); ren2.render(s2, cam2); o.root.visible = false; }); }

let last = 0, tq = 5; const clock = new T.Clock();
function frame(ms) {
  requestAnimationFrame(frame); if (document.hidden || ms - last < 30) return; const dt = Math.min(.1, (ms - last) / 1000), t = ms / 1000; last = ms;
  const c = $("cv"), w = c.clientWidth, h = c.clientHeight; if (w !== W || h !== H) { W = w; H = h; ren.setPixelRatio(Math.min(1.5, devicePixelRatio)); ren.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
  if (!still && (tq -= dt) < 0) { tq = 9; trip(); }
  for (const d of D) step(d, t, dt);
  beltBox.forEach((b, i) => { const a = (t * .06 + i / 5) % 1, [x, y] = w2(36 + 10 + a * 118, 69 + 13.5); b.position.set(x, .82, y); });
  if (pick && sel.size === 1) Object.assign(aim, { x: pick.pos[0], z: pick.pos[1] - .3, s: 2.3 }); else Object.assign(aim, { x: 0, z: 2.4, s: .97 }); for (const k in view) view[k] += (aim[k] - view[k]) * Math.min(1, dt * 3.5); place();
  const mark = D.filter((d) => sel.has(d) || (q && hit(d)) || d === hover); while (rings.length < mark.length) { const r = ringP.clone(); rings.push(r); scene.add(r); } rings.forEach((r, i) => { r.visible = !!mark[i]; if (mark[i]) { r.position.set(mark[i].pos[0], .34, mark[i].pos[1]); r.scale.setScalar(mark[i].sz * (1.15 + Math.sin(t * 5) * .08)); } });
  ren.render(scene, cam); labels(); row(t);
}
window.__demo = { D: () => D, travel, ap, choose };
fill(few); requestAnimationFrame(frame);
