// The living map: camera, light, who is where, what each one is doing, names over heads, and the page round it.
import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import * as K from "./cast.js";
import * as B from "./place.js";
const $ = (i) => document.getElementById(i), PI = Math.PI, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), rnd = (a, b) => a + Math.random() * (b - a), still = matchMedia("(prefers-reduced-motion:reduce)").matches;
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

/* ---------- sample devices: made up, only to show the picture ---------- */
const WORD = { ok: ["ปกติ", "ok"], chg: ["กำลังชาร์จ", "ok"], job: ["กำลังลงแอป", "ok"], flap: ["หลุดๆ ติดๆ", "am"], low: ["แบตใกล้หมด รอชาร์จ", "am"], hot: ["เครื่องร้อน", "bad"], full: ["พื้นที่ใกล้เต็ม รอลบ", "am"], app: ["เจอแอปแปลก", "am"], off: ["เพิ่งดับ อยู่ในออฟฟิศ", "off"], flat: ["น่าจะแบตหมด", "off"], gone: ["หายเกินกำหนด", "bad"], truck: ["อาจไปกับรถ", "bad"], del: ["กำลังลบไฟล์", "ok"] };
const DEV = `AREA09,K3S,ok,3,78,42 นาที|AREA10,95W,ok,3,64,1 ชม. 5 น.|AREA17,CT48,ok,3,88,2 ชม.|AREA04,K3S,chg,3,39,9 ชม.|AREA12,Q9,ok,4,71,18 นาที|AREA11,K3S,ok,4,55,3 ชม. 2 น.|IN FD 01,K3S,ok,5,92,51 นาที|INLH+BG 02,K3S,ok,6,81,26 นาที|INLH+BG 03,Q9,ok,6,67,26 นาที|INLH+BG 04,CT48,ok,6,49,1 ชม. 40 น.|AREA07,K3S,ok,8,39,12 นาที|AREA18,95W,ok,7,77,4 ชม.|IN FD 02,K3S,ok,10,83,2 ชม. 8 น.|IN FD 03,CT48,ok,10,59,35 นาที|AREA22,Q9,flap,2,44,6 นาที|AREA23,Q9,flap,11,61,4 นาที|OUT4W 01,CT48,ok,2,90,1 ชม.|AREA24,K3S,ok,2,73,22 นาที|AREA08,K3S,app,13,47,6 นาที|AREA25,Q9,ok,13,85,3 ชม.|AREA19,95W,ok,13,58,40 นาที|AREA26,95W,job,19 R5,70,2 นาที|AREA27,K3S,ok,21 R5,66,15 นาที|OUT6W 03,K3S,ok,14,82,1 ชม. 12 น.|OUT6W 01,Q9,ok,15,76,1 ชม. 9 น.|OUT4W 05,95W,hot,16,52,8 นาที|OUT4W 02,CT48,ok,18,94,28 นาที|OUT4W 04,K3S,ok,17,63,55 นาที|AREA28,K3S,ok,O,91,5 ชม.|AREA30,K3S,chg,O,46,1 ชม.|AREA31,CT48,chg,O,68,2 ชม.|AREA32,Q9,low,O,11,20 นาที|AREA29,CT48,full,O,74,3 ชม.|IN FD 08,95W,off,O,35,14 นาที|AREA20,Q9,flat,O,3,16 นาที|AREA21,K3S,truck,22 R5,74,48 นาที,ล่าง|AREA02,K3S,truck,17,99,9 ชม. 3 น.,ล่าง|AREA06,K3S,truck,7,62,6 ชม. 37 น.,บน|INLH+BG 05,CT48,truck,4,85,7 ชม. 20 น.,บน|AREA13,95W,gone,,76,3 ชม. 47 น.|AREA14,Q9,gone,,-,9 ชม. 6 น.|AREA16,K3S,gone,,-,9 ชม. 8 น.`
  .split("|").map((l, i) => { const [name, m, k, a, bat, dur, side] = l.split(","), ap = a === "O" ? "21AP OFFICE FRONTS ADMIN" : a ? "21AP" + a : "", A = B.APS.find((x) => x[0] === ap); return { id: i, name, m, k, ap, zone: A ? A[1] : 0, apx: A, bat, dur, side, coat: (i * 7 + 3) % 6, w: k === "truck" ? "อาจไปกับรถฝั่ง" + side : WORD[k][0], g: WORD[k][1] }; });

/* ---------- picture ---------- */
const cv = $("cv"), over = $("over"); let ren;
try { ren = new T.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: "high-performance" }); } catch { $("load").textContent = "เครื่องนี้เปิดภาพ 3 มิติไม่ได้ ลองเปิดใน Chrome หรือ Edge"; throw new Error("no webgl"); }
ren.shadowMap.enabled = true; ren.shadowMap.type = T.PCFSoftShadowMap; ren.shadowMap.autoUpdate = false; ren.toneMapping = T.NeutralToneMapping;
const scene = new T.Scene(), pm = new T.PMREMGenerator(ren); scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture;
const hemi = new T.HemisphereLight("#fff1e0", "#7d78bd", .62), sun = new T.DirectionalLight("#ffeccf", 2.1), back = new T.DirectionalLight("#8fb4ff", .5); back.position.set(30, 18, -30); scene.add(hemi, sun, sun.target, back);
sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.normalBias = .045; sun.shadow.bias = -.0004; sun.shadow.radius = 3;
const aimSun = (x, z, r) => { sun.position.set(x - 24, 42, z + 22); sun.target.position.set(x, 0, z); Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 5, far: 130 }); sun.shadow.camera.updateProjectionMatrix(); };
const cam = new T.PerspectiveCamera(26, 1, 1, 1500), ctl = new OrbitControls(cam, cv); Object.assign(ctl, { enableDamping: true, dampingFactor: .07, minPolarAngle: .12, maxPolarAngle: 1.72, minDistance: 9, maxDistance: 230, rotateSpeed: .75, zoomSpeed: .9, autoRotateSpeed: .55, screenSpacePanning: false });

K.open(scene); K.warm(); const place = B.build(), sky = B.sky(); scene.add(place.hub, sky.g);
const trucks = B.TRUCKS.map(([side, x, z, r]) => ({ side, x, z, r, load: [], g: null })); const wrapT = (t) => { t.g = B.truck(); t.g.position.set(t.x, -.35, t.z); t.g.rotation.y = t.r; scene.add(t.g); };

/* zone numbers lie on the floor and turn themselves to the reader */
const nums = Object.entries(B.ZONES).map(([n, z]) => { const c = el("canvas"); c.width = 256; c.height = 128; const g = c.getContext("2d"); g.font = "700 104px 'Chakra Petch', Anuphan, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "rgba(43,35,96,.82)"; g.fillText(n, 128, 68); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; const m = new T.Mesh(new T.PlaneGeometry(3.4, 1.7).rotateX(-PI / 2), new T.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 })); m.renderOrder = 1; scene.add(m); return { m, z: z.r, k: Math.min(1, (z.r[3] - z.r[1]) / 5) }; });

/* ---------- the devices walk in ---------- */
const SIZE = 1.22, APX = new Map(B.APS.map((a) => [a[0], a])), D = [], used = new Set(); let turnN = 0; const seat = { chg: 0, low: 0, nap: 0, full: 0, raft: 0 };
const lane = 2.8, DOOR = { 1: [[.3, -12.7], [lane, -11.5]], 2: [[.3, -12.6], [lane, -11.5]], 3: [[lane, -10.2]], 4: [[8.3, -13.7], [8.3, -9.6], [lane, -9]], 5: [[22.8, -10.4], [21, -9.1], [lane, -9]], 6: [[8.3, -9.6], [lane, -9]], 7: [[.3, 0], [lane, 0]], 8: [[5.2, 2.6], [lane, 2.6]], 9: [[24, 6.8], [lane, 6.5]], 10: [[-31.4, 3.6], [-30, 6.4], [lane, 6.5]], 11: [[-15, 7.6], [lane, 6.5]], 12: [[-5, 7.6], [lane, 6.5]], 13: [[5, 7.6], [lane, 6.5]], 14: [[19, 7.6], [lane, 6.5]] };
const route = (a, b, to) => a === b || !a || !b ? [to] : [...DOOR[a], ...[...DOOR[b]].reverse(), to];
function near(d, gap = 1.9) {
  const f = B.ZONES[d.r.zone].f, a = d.r.apx, w = Math.max(3.2, (f[2] - f[0]) * .24); let best, far = -1;
  for (let i = 0; i < 16 && far < gap; i++) { const p = [clamp(a[2] + rnd(-w, w), f[0], f[2]), rnd(f[1], f[3])]; let l = 9; for (const e of D) if (e !== d && !e.c.hidden) { const q = e.goal || e.pos; l = Math.min(l, Math.hypot(q[0] - p[0], q[1] - p[1])); } for (const [, , x, z] of B.APS) l = Math.min(l, Math.hypot(x - p[0], z - p[1]) + .5); if (l > far) { far = l; best = p; } } return best;
}
const face = () => rnd(-.75, .75);
/** what next? A list of small steps: go there, do that. Only the ones that are fine do this */
function plan(d, now) {
  if (d.spot) { used.delete(d.spot); d.spot = null; } const z = B.ZONES[d.r.zone], acts = z.acts; let a = acts[(d.n = (d.n ?? turnN++) + 1) % acts.length]; const go = (p, how = "") => ({ go: p, how }), act = (n, s, dir) => ({ act: n, for: s, dir: dir ?? face() });
  const seats = () => { let l = B.SPOTS[a]; if (l && !Array.isArray(l)) l = l[d.r.zone]; return l && l.map((p) => [p, a + p]).filter(([, k]) => !used.has(k)).sort((x, y) => Math.hypot(x[0][0] - d.pos[0], x[0][1] - d.pos[1]) - Math.hypot(y[0][0] - d.pos[0], y[0][1] - d.pos[1]))[0]; };
  if (["sort", "type", "game", "drink"].includes(a)) { const s = seats(); if (s) { used.add(d.spot = s[1]); d.steps = [go([s[0][0], s[0][1]]), act(a, rnd(9, 16), s[0][2])]; return; } a = d.r.zone === 2 ? "sort" : "stretch"; if (d.r.zone === 2) { d.steps = [act("stretch", 4)]; return; } }
  if (a === "chat") { const e = D.find((e) => e !== d && e.r.k === "ok" && e.r.zone === d.r.zone && !e.trip && !e.spot && !e.pair && Math.hypot(e.pos[0] - d.pos[0], e.pos[1] - d.pos[1]) < 11); if (e) { const p = near(d, 3), s = rnd(9, 13); d.pair = e; e.pair = d; d.c.turn = 0; e.c.turn = 1; d.steps = [go([p[0] - 1, p[1]]), { act: "chat", for: s, dir: 1.05, both: 1 }]; e.steps = [go([p[0] + 1, p[1]]), { act: "chat", for: s, dir: -1.05, both: 1 }]; e.step = null; return; } a = "clip"; }
  const p = near(d), q = () => { let q, i = 0; do q = near(d); while (Math.hypot(q[0] - p[0], q[1] - p[1]) < 3 && i++ < 8); return q; };
  if (a === "carry") { d.steps = [go(p), act("pick", 1.1), go(q(), "carry"), act("drop", 1.1), act("", 1)]; return; }
  if (a === "cart") { d.steps = [act("cart", 1.5), go(p, "cart"), act("cart", 2), go(q(), "cart"), act("cart", 2.5), act("", 1)]; return; }
  if (a === "drive") { d.steps = [go(p, "drive"), act("drive", 5), go(q(), "drive"), act("drive", 5), go(near(d), "drive"), act("drive", 4)]; return; }
  d.steps = [go(p, a === "sweep" ? "" : ""), act(a, a === "scan" ? 12 : a === "stack" ? 12 : rnd(6, 10))]; void now;
}
for (const r of DEV) {
  const d = { r, pos: [0, 0], dir: 0, y: 0, v: 0, steps: [], size: 1, gem: 0 }; d.c = K.hire(r.m, r.coat, r.k); d.c.root.scale.setScalar(SIZE); d.el = el("button", "nm " + r.g); d.el.append(el("b", "", r.name), el("i", "", r.w)); d.el.onclick = () => choose(d); over.append(d.el); D.push(d);
  if (r.k === "truck") { const t = trucks.filter((x) => x.side === r.side && x.load.length < 2).sort((a, b) => Math.abs(a.x - r.apx[2]) - Math.abs(b.x - r.apx[2]))[0]; if (!t.g) wrapT(t); d.truck = t; d.sit = t.load.push(d) - 1; d.dir = 0; }
  else if (r.k === "gone") { const [a, b, c, e] = B.RAFT.r; d.pos = [a + 5.5 + seat.raft++ * 4.6, (b + e) / 2 + .1]; d.y = -.55; void c; }
  else if (r.zone === 11) { const o = B.OFFICE; if (r.k === "ok") { d.pos = [-25, 12]; d.c.hidden = true; d.home = true; } else if (r.k === "chg") { d.pos = o.chg[seat.chg++]; d.y = .13; } else if (r.k === "low") d.pos = o.low[seat.low++]; else if (r.k === "off" || r.k === "flat") { d.pos = o.nap[seat.nap++]; d.y = .12; } else { d.pos = [o.full[0][0] + .8, o.full[0][1]]; d.y = .34; } }
  else { d.pos = near(d); d.dir = face(); if (r.k === "ok") { plan(d); const g = d.steps.find((s) => s.go), a = d.steps.find((s) => s.act); if (g && !["cart", "drive", "pick"].includes(a?.act)) { d.pos = [...g.go]; d.steps = [{ ...a, for: a.for * rnd(.6, 1) }]; d.dir = a.dir; } } }
}
D.forEach((d) => { if (d.r.ap && d.r.k !== "truck") place.busy.add(d.r.ap); });

/* footprints of the ones that change zone */
const PR = 300, born = new T.InstancedBufferAttribute(new Float32Array(PR).fill(-99), 1), sole = mergeGeometries([[.16, .15, .2], [-.2, .11, .13]].map(([z, a, b]) => new T.CircleGeometry(1, 10).rotateX(-PI / 2).scale(a, 1, b).translate(0, 0, z))); sole.setAttribute("born", born);
const prints = new T.InstancedMesh(sole, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { now: { value: 0 } }, vertexShader: "attribute float born; uniform float now; varying float a; void main(){ a = clamp(1.-(now-born)/20.,0.,1.); gl_Position = projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.); }", fragmentShader: "varying float a; void main(){ if(a<=0.) discard; gl_FragColor = vec4(.2,.13,.5,a*.75); }" }), PR); prints.frustumCulled = false; prints.renderOrder = 2; scene.add(prints); let pn = 0; const po = new T.Object3D();
const tread = (d, t) => { if (!d.trip) { d.trod = null; return; } if (d.trod && Math.hypot(d.pos[0] - d.trod[0], d.pos[1] - d.trod[1]) < .85) return; d.trod = [...d.pos]; d.odd = !d.odd; const s = d.odd ? .24 : -.24, i = pn++ % PR; po.position.set(d.pos[0] + Math.cos(d.dir) * s, .035, d.pos[1] - Math.sin(d.dir) * s); po.rotation.y = d.dir; po.scale.setScalar(1.3); po.updateMatrix(); prints.setMatrixAt(i, po.matrix); born.array[i] = t; prints.instanceMatrix.needsUpdate = born.needsUpdate = true; };

/** now and then one device moves to another access point, so the walk between zones can be seen */
let tripAt = 9; const ROAM = [["AREA27", "21AP14"], ["OUT4W 02", "21AP2"], ["AREA18", "21AP16"], ["AREA27", "21AP21 R5"], ["OUT4W 02", "21AP18"], ["AREA18", "21AP7"]]; let roamN = 0;
function roam() { const [n, ap] = ROAM[roamN++ % ROAM.length], d = D.find((x) => x.r.name === n), a = APX.get(ap); if (!d || d.trip) return; const from = d.r.zone; if (d.spot) { used.delete(d.spot); d.spot = null; } if (d.pair) { d.pair.pair = null; d.pair.steps = []; d.pair.step = null; d.pair = null; } d.r.ap = ap; d.r.apx = a; d.r.zone = a[1]; const to = near(d), l = route(from, a[1], to); d.trip = true; d.speed = roamN % 2 ? 4.6 : 2.4; d.steps = l.map((p) => ({ go: p, how: "trip" })); d.step = null; say(`${d.r.name} ${roamN % 2 ? "วิ่ง" : "เดิน"}ย้ายจากโซน ${from} ไปโซน ${a[1]}`); place.busy.clear(); D.forEach((e) => { if (e.r.ap && e.r.k !== "truck") place.busy.add(e.r.ap); }); signs(); list(); }
let sayT; const say = (t) => { $("say").textContent = t; $("say").classList.add("on"); clearTimeout(sayT); sayT = setTimeout(() => $("say").classList.remove("on"), 5200); };

function live(d, t, dt) {
  const c = d.c, k = d.r.k; let v = 0, want = null;
  if (d.home) return;
  if (d.truck) { const g = d.truck.g, x = d.truck.load.length > 1 ? (d.sit ? .6 : -.6) : 0, z = 1.35 + d.sit * .8, s = Math.sin(d.truck.r), o = Math.cos(d.truck.r); d.pos = [g.position.x + x * o + z * s, g.position.z - x * s + z * o]; d.y = g.position.y + .61; want = clamp(cam.position.x - d.pos[0], -40, 40) / 60 + (d.truck.side === "บน" && Math.cos(ctl.getAzimuthalAngle()) < 0 ? PI : 0); }
  else if (k === "ok" || d.trip) {
    if (!d.step) { if (!d.steps.length) { if (d.trip) d.trip = false; if (d.pair) { const e = d.pair; d.pair = e.pair = null; } plan(d, t); } d.step = d.steps.shift(); d.for = 0; if (d.step.go) { d.goal = d.step.go; K.startAct(c, d.step.how === "trip" ? "" : d.step.how); } else { if (!d.step.both || arrived(d.pair)) K.startAct(c, d.step.act); } }
    const s = d.step;
    if (s.go) { const dx = s.go[0] - d.pos[0], dz = s.go[1] - d.pos[1], l = Math.hypot(dx, dz), sp = s.how === "trip" ? d.speed : s.how === "drive" ? 3 : s.how === "cart" ? 1.5 : s.how === "carry" ? 1.35 : 1.6; if (l < sp * dt + .03) { d.pos = [...s.go]; d.step = null; } else { d.pos = [d.pos[0] + dx / l * sp * dt, d.pos[1] + dz / l * sp * dt]; want = Math.atan2(dx, dz); } v = s.how === "drive" ? .3 : sp; }
    else { if (s.both && c.act !== "chat") { if (arrived(d.pair)) { K.startAct(c, "chat"); d.for = 0; } else if (d.for > 12) d.step = null; } want = s.dir; d.for += dt; if (d.for > s.for) { d.step = null; if (!d.steps.length) K.startAct(c, ""); } }
  } else if (k === "flap") { if (!d.goal || (d.rest -= dt) < 0) { if (!d.goal || Math.hypot(d.goal[0] - d.pos[0], d.goal[1] - d.pos[1]) < .05) { d.goal = near(d, 1.6); d.rest = rnd(3, 6); } } if (d.rest <= 0 || d.going) { const dx = d.goal[0] - d.pos[0], dz = d.goal[1] - d.pos[1], l = Math.hypot(dx, dz); d.going = l > .06; if (d.going) { v = .7; const w = Math.sin(t * 2.2 + d.r.id) * .5; d.pos = [d.pos[0] + dx / l * v * dt, d.pos[1] + dz / l * v * dt]; want = Math.atan2(dx, dz) + w; } else d.rest = rnd(4, 8); } else want = .1; }
  else if (k === "chg" && d.r.zone !== 11) want = 0;
  if (want != null) d.dir += Math.atan2(Math.sin(want - d.dir), Math.cos(want - d.dir)) * Math.min(1, dt * (v ? 8 : 5));
  const floor = d.trip && d.pos[0] < -30.5 ? 0 : d.y; c.root.position.set(d.pos[0], floor, d.pos[1]); c.root.rotation.y = d.dir; K.pose(c, dt, v); tread(d, t);
}
const arrived = (e) => !e || (e.step && e.step.both);

/* ---------- signs and names ---------- */
const AP = B.APS.map(([n, z, x, y]) => { const e = el("div", "ap"); over.append(e); return { n, z, x, y, e }; });
const signs = () => AP.forEach((a) => { const n = D.filter((d) => d.r.ap === a.n && d.r.k !== "truck").length; a.k = n; a.e.className = "ap" + (n ? "" : " no"); a.e.replaceChildren(a.n); if (n) a.e.append(el("b", "", n)); });
const DEN = [["ห้องพัก · ปกติ " + D.filter((d) => d.home).length, -25, 4.6, 12], ["ที่ชาร์จ", -15.7, 3.4, 10], ["คิวชาร์จ " + D.filter((d) => d.r.k === "low").length, -17, .1, 16.2], ["รอลบ", -16.8, .1, 21.9], ["ป้อมยาม", -37, 3.8, .2], ["ไม่รู้โซน", -26.6, -.4, 31]].map(([t, x, y, z]) => { const e = el("div", "den", t); over.append(e); return { e, p: [x, y, z] }; });
const TALL = Object.fromEntries(Object.entries({ ok: 2.35, chg: 3.5, hot: 3.4, low: 3.1, full: 2.9, app: 3.2, gone: 3.9, flat: 2.1, off: 1.8, job: 4.6, flap: 3.3, truck: 3.5 }).map(([k, v]) => [k, v * SIZE]));
const v3 = new T.Vector3(); let W = 1, H = 1, show = "bad", sel = null, hover = null, query = "", gallery = false, night = 0, nightTo = 0, saver = false, shift = 0;
const scr = (x, y, z) => { v3.set(x, y, z).project(cam); return [(v3.x + 1) / 2 * W, (1 - v3.y) / 2 * H, v3.z]; };
function hide(e) { if (e.on !== 0) { e.on = 0; e.style.opacity = 0; e.style.pointerEvents = "none"; e.style.visibility = "hidden"; } }
function names() {
  const nar = W < 640, zoom = 125 / cam.position.distanceTo(ctl.target), box = [], R = W - (nar ? 0 : shift * 2), clear = (x, y, w, h) => !box.some((u) => Math.abs(u[0] - x) < (u[2] + w) / 2 && Math.abs(u[1] - (y - h / 2)) < (u[3] + h) / 2); /* y is the foot of a label, the boxes keep its middle */
  const put = (e, [x, y, z], w, h, tries) => { if (z > 1 || x < -20 || x > R + 20 || y < 10 || y > H + 20) return hide(e); if (tries) { const o = tries.find(([a, b]) => clear(x + a, y + b, w, h) && y + b > h); if (!o) return hide(e); x += o[0]; y += o[1]; } box.push([x, y - h / 2, w, h]); if (e.on !== 1) { e.on = 1; e.style.opacity = 1; e.style.pointerEvents = ""; e.style.visibility = ""; } e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%)`; };
  if (gallery) { AP.forEach((a) => hide(a.e)); DEN.forEach((a) => hide(a.e)); D.forEach((d) => hide(d.el)); return; }
  const top = (d) => (d === sel ? 9 : 0) + (d === hover ? 6 : 0) + (query && hit(d) ? 4 : 0) + (d.r.g === "bad" ? 2 : d.r.g === "am" ? 1 : 0), l = [...D].sort((a, b) => top(b) - top(a)), up = [[0, 0], [0, -20], [0, 20], [0, -40], [0, 40], [-40, -20], [40, -20]];
  for (const d of l) if (d === sel || d === hover) { const p = d.c.root.position; put(d.el, scr(p.x, p.y + (d.home ? 5.2 : TALL[d.r.k]) , p.z).map((q, i) => (i === 1 ? q - (d.gem ? 44 : 0) : q)), 130, 40, [[0, 0]]); }
  if (!nar) box.push([262, 44, 486, 62], [R + 200, H / 2, 400, H]); /* the count and the list: no label slides half under them */
  for (const a of AP) nar && zoom < 1.6 ? hide(a.e) : put(a.e, scr(a.x, 3.7, a.y), 22 + a.n.length * 6.6 + (a.k ? 20 : 0), 20, up);
  for (const a of DEN) nar && zoom < 1.3 ? hide(a.e) : put(a.e, scr(...a.p), 20 + a.e.textContent.length * 7, 24, up);
  for (const d of l) { if (d === sel || d === hover) continue; const p = d.c.root.position, on = !d.home && (query ? hit(d) : d.trip || show === "all" || (show === "bad" && d.r.g !== "ok")); if (!on || (nar && zoom < 1.3 && d.r.g !== "bad" && !query)) { hide(d.el); continue; } put(d.el, scr(p.x, p.y + TALL[d.r.k], p.z), nar ? 100 : Math.max(100, d.r.w.length * 7), 38, [[0, 0], [0, -34], [-70, -8], [70, -8], [-60, -44], [60, -44]]); }
}
const hit = (d) => (d.r.name + d.r.m + d.r.ap + "โซน " + d.r.zone + d.r.w).toLowerCase().includes(query);

/* the diamond over the one you picked */
const gemG = (() => { const g = new T.OctahedronGeometry(1, 0).scale(.62, 1, .62); return g; })(), GEM = { ok: "#22e06a", am: "#ffb81a", bad: "#ff3b52", off: "#a9bbd6" }, gem = new T.Mesh(gemG, new T.MeshStandardMaterial({ roughness: .12, metalness: .1, envMapIntensity: 1.3, transparent: true, opacity: .94 })), ringS = new T.Mesh(new T.RingGeometry(.95, 1.12, 48).rotateX(-PI / 2), new T.MeshBasicMaterial({ transparent: true, opacity: .9, depthWrite: false, toneMapped: false })); ringS.renderOrder = 3; scene.add(gem, ringS); gem.visible = ringS.visible = false;

/* ---------- camera ---------- */
let fly = null; const HOME = () => fit(.5, W < 640 ? .95 : .82);
/** the place to stand so that the whole hub, islands and trucks included, fills the free part of the screen */
function fit(az, el) {
  const pts = [[-40, 3, -2], [-40, -3, 6], [-30, 4, -23], [30, 4, -23], [31, -1, 23], [31, 1, -23], [-29.5, -2, 32], [-10, -2, 32], [-14, 3, -30], [14, 3, -30], [14.5, 1, 30], [24.5, 1, 30]], c = new T.PerspectiveCamera(cam.fov, (W - shift * 2) / H, 1, 1500), nar = W < 640; let x = 0, z = 1, d = 130;
  const right = new T.Vector3(Math.cos(az), 0, -Math.sin(az)), ahead = new T.Vector3(-Math.sin(az), 0, -Math.cos(az));
  for (let i = 0; i < 12; i++) { c.position.set(x + Math.sin(az) * Math.cos(el) * d, Math.sin(el) * d, z + Math.cos(az) * Math.cos(el) * d); c.lookAt(x, 0, z); c.updateMatrixWorld(); c.updateProjectionMatrix(); let a = 9, b = -9, e = 9, f = -9; for (const p of pts) { v3.set(...p).project(c); a = Math.min(a, v3.x); b = Math.max(b, v3.x); e = Math.min(e, v3.y); f = Math.max(f, v3.y); } const lo = nar ? -.98 : -.82, hi = nar ? .98 : .86, u = (a + b) / 2, w = (e + f) / 2 - (lo + hi) / 2, h = Math.tan(cam.fov * PI / 360) * d; x += right.x * u * h * c.aspect + ahead.x * w * h / Math.sin(el); z += right.z * u * h * c.aspect + ahead.z * w * h / Math.sin(el); d *= Math.max((b - a) / (nar ? 2.05 : 1.95), (f - e) / (hi - lo)); }
  return { x, y: 0, z, d, az, el };
}
function goTo(a, s = 1.1) { const t = ctl.target, o = cam.position.clone().sub(t), d0 = o.length(), el0 = Math.asin(clamp(o.y / d0, -1, 1)), az0 = Math.atan2(o.x, o.z); let az = a.az ?? az0; az = az0 + Math.atan2(Math.sin(az - az0), Math.cos(az - az0)); fly = { k: 0, s: still ? .01 : s, a: [t.x, t.y, t.z, d0, az0, el0], b: [a.x ?? t.x, a.y ?? 0, a.z ?? t.z, a.d ?? d0, az, a.el ?? el0] }; }
function fling(dt) { if (!fly) return; fly.k = Math.min(1, fly.k + dt / fly.s); const e = fly.k * fly.k * (3 - 2 * fly.k), [x, y, z, d, az, el] = fly.a.map((v, i) => v + (fly.b[i] - v) * e); ctl.target.set(x, y, z); cam.position.set(x + Math.sin(az) * Math.cos(el) * d, y + Math.sin(el) * d, z + Math.cos(az) * Math.cos(el) * d); if (fly.k === 1) fly = null; }
ctl.addEventListener("start", () => { fly = null; if (ctl.autoRotate) spin(false); $("hint").classList.add("gone"); });
function spin(v) { ctl.autoRotate = v; $("spin").setAttribute("aria-pressed", v); }
let turn = null; const quarter = (s) => { spin(false); const az = (turn ?? ctl.getAzimuthalAngle()) + s * PI / 4; turn = az; goTo(sel || gallery ? { az } : fit(az, clamp(Math.asin((cam.position.y - ctl.target.y) / cam.position.distanceTo(ctl.target)), .5, 1.42)), .8); setTimeout(() => (turn = null), 750); };

/* ---------- the stage for looking at one pose from close by ---------- */
const FARZ = 900, stageG = new T.Group(); stageG.position.set(0, 0, FARZ); { const g = new T.Mesh(new T.CylinderGeometry(7.4, 7.9, .6, 72), new T.MeshStandardMaterial({ color: "#3b3488", roughness: .5 })), h = new T.Mesh(new T.CylinderGeometry(7.05, 7.05, .04, 72), new T.MeshStandardMaterial({ color: "#8f83ea", roughness: .55 })), e = new T.Mesh(new T.TorusGeometry(7.62, .07, 8, 90).rotateX(PI / 2), new T.MeshBasicMaterial({ color: "#41f3e0", toneMapped: false })); g.position.y = -.34; h.position.y = -.02; e.position.y = -.12; g.receiveShadow = h.receiveShadow = true; stageG.add(g, h, e); } scene.add(stageG); stageG.visible = false;
let show4 = [], poseK = "scan", coatN = 0; const REAL = { chg: "กำลังชาร์จ", low: "แบตใกล้หมด", flat: "น่าจะแบตหมด", off: "เพิ่งดับ", gone: "หายเกินกำหนด", truck: "อาจไปกับรถ", flap: "หลุดๆ ติดๆ", hot: "เครื่องร้อน", full: "พื้นที่ใกล้เต็ม", app: "แอปแปลก", job: "กำลังลงแอป", del: "กำลังลบไฟล์" }, PLAY = { ...K.ACTS, walk: "เดิน", run: "วิ่งย้ายโซน" };
function cast4() { show4.forEach((o) => K.fire(o)); show4 = []; const real = REAL[poseK], wide = ["drive", "cart", "stack", "del", "hot"].includes(poseK) ? 3.35 : 2.9; ["K3S", "Q9", "95W", "CT48"].forEach((m, i) => { const o = K.hire(m, [0, 1, 1, 0][i] + coatN, real ? poseK : "ok"); if (!real && !["walk", "run"].includes(poseK)) K.startAct(o, poseK); o.turn = i % 2; if (W < 640) o.root.position.set((i % 2 - .5) * wide * 1.15, 0, FARZ + (i < 2 ? -2.3 : 2)); else o.root.position.set((i - 1.5) * wide, 0, FARZ + (i % 3 ? .9 : -.5)); o.root.rotation.y = poseK === "chat" ? (i % 2 ? -.7 : .7) : poseK === "del" ? 0 : (1.5 - i) * .16; o.vel = { walk: 1.3, carry: 1.3, cart: 1.3, run: 4.6 }[poseK] || 0; show4.push(o); }); document.querySelectorAll("#poses button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.k === poseK)); $("poseT").textContent = real || PLAY[poseK]; $("poseS").textContent = real ? "ท่านี้มาจากข้อมูลเครื่องจริง" : "ท่าประกอบ ไม่ได้มาจากข้อมูล"; }
function mode(g) { gallery = g; if (location.hash.slice(1) !== (g ? "poses" : "hub")) history.replaceState(null, "", g ? "#poses" : "#hub"); document.body.classList.toggle("gal", g); for (const [b, v] of [["mHub", !g], ["mPose", g]]) $(b).setAttribute("aria-pressed", v); D.forEach((d) => (d.c.hidden = g || !!d.home));  place.hub.visible = !g; sky.disc.visible = !g; prints.visible = !g; nums.forEach((n) => (n.m.visible = !g)); trucks.forEach((t) => t.g && (t.g.visible = !g)); stageG.visible = g; spin(false); choose(null); fly = null; ctl.minDistance = g ? 7 : 9; size(true); if (g) { cast4(); aimSun(0, FARZ, 12); } else { show4.forEach((o) => K.fire(o)); show4 = []; aimSun(0, 2, 44); } const h = g ? { x: 0, y: 1.5, z: FARZ, d: W < 640 ? 25 : 21.5, az: 0, el: W < 640 ? .48 : .2 } : HOME(); ctl.target.set(h.x, h.y || 0, h.z); goTo(h, .01); fling(1); }

/* ---------- page ---------- */
function count() { const n = { all: D.length, on: 0, off: 0, bad: 0 }; D.forEach((d) => { ["gone", "truck"].includes(d.r.k) ? n.bad++ : ["off", "flat"].includes(d.r.k) ? n.off++ : n.on++; }); for (const k in n) $("n-" + k).textContent = n[k]; for (const k of ["on", "off", "bad"]) $("b-" + k).style.flexGrow = n[k]; }
function row(d) { const b = el("button", "row " + d.r.g + (d === sel ? " sel" : "")); const l = el("span", "a"); l.append(el("b", "", d.r.name), el("small", "", d.r.m + " " + K.modelName[d.r.m])); const m = el("span", "b"); m.append(d.r.zone ? "โซน " + d.r.zone : "ไม่รู้โซน", el("small", "", d.r.ap.replace("21AP OFFICE FRONTS ADMIN", "ออฟฟิศ") || "-")); const w = el("span", "c"); w.append(el("em", "", d.r.w), el("small", "", d.r.dur)); b.append(l, m, w); b.onclick = () => choose(d === sel ? null : d); return b; }
function list() { const bad = D.filter((d) => d.r.g === "bad" && hit(d)), rest = D.filter((d) => d.r.g !== "bad" && hit(d)).sort((a, b) => "am off ok".indexOf(a.r.g) - "am off ok".indexOf(b.r.g)); $("bad").replaceChildren(...bad.map(row)); $("rest").replaceChildren(...rest.map(row)); $("badH").hidden = !bad.length; $("restH").hidden = !rest.length; $("none").hidden = !!(bad.length + rest.length); }
function choose(d) {
  sel = d; list(); $("card").hidden = !d; if (!d) return; const r = d.r; $("cName").textContent = r.name; $("cSub").textContent = `${r.m} ${K.modelName[r.m]} · ${r.zone ? "โซน " + r.zone + " · " + r.ap : "ไม่รู้โซน"}`; $("cW").textContent = r.w; $("cW").className = "tag " + r.g; const n = Math.round((+r.bat || 0) / 10); $("cBat").replaceChildren(...Array.from({ length: 10 }, (_, i) => el("i", i < n ? (n < 2 ? "lo" : "f") : ""))); $("cPc").textContent = r.bat === "-" ? "ไม่ทราบ" : r.bat + "%";
  if (!d.home && r.k === "ok" && !d.trip && !["type", "game", "sort", "drive"].includes(d.c.act)) { d.steps = [{ act: "wave", for: 2.6, dir: ctl.getAzimuthalAngle() }]; if (d.spot) { used.delete(d.spot); d.spot = null; } if (d.pair) { d.pair.step = null; d.pair.steps = []; d.pair.pair = null; d.pair = null; } d.step = null; }
  if (d.c.root.parent) { const p = d.pos; goTo({ x: p[0], y: d.home ? 2 : d.y + 1.1, z: p[1], d: d.home ? 40 : W < 640 ? 30 : 24, el: clamp(Math.asin(clamp((cam.position.y - ctl.target.y) / cam.position.distanceTo(ctl.target), -1, 1)), .35, .75) }, 1.2); }
}
const press = (id, v) => $(id).setAttribute("aria-pressed", v);
$("left").onclick = () => quarter(-1); $("right").onclick = () => quarter(1); $("spin").onclick = () => { fly = null; spin(!ctl.autoRotate); }; $("home").onclick = () => { choose(null); gallery ? mode(true) : goTo(HOME()); }; $("front").onclick = () => goTo(gallery ? { az: 0, el: .2 } : fit(0, .82)); $("topv").onclick = () => goTo(gallery ? { az: 0, el: 1 } : fit(0, 1.42));
$("night").onclick = () => { nightTo = nightTo ? 0 : 1; press("night", !!nightTo); }; $("saver").onclick = () => { saver = !saver; press("saver", saver); size(true); };
$("names").onclick = (e) => { const b = e.target.closest("button"); if (!b) return; show = b.dataset.v; $("names").querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b)); };
$("q").oninput = () => { query = $("q").value.trim().toLowerCase(); list(); }; $("cX").onclick = () => { choose(null); goTo(HOME()); }; $("mHub").onclick = () => mode(false); $("mPose").onclick = () => mode(true); $("coat").onclick = () => { coatN++; cast4(); };
addEventListener("keydown", (e) => { if (e.target.matches("input")) return; if (e.key === "Escape" && sel) $("cX").click(); if (e.key === "ArrowLeft") quarter(-1); if (e.key === "ArrowRight") quarter(1); });
addEventListener("hashchange", () => { const g = location.hash === "#poses"; if (g !== gallery) mode(g); });
{ const mk = (o, box) => box.append(...Object.entries(o).map(([k, t]) => { const b = el("button", "", t); b.dataset.k = k; b.onclick = () => { poseK = k; cast4(); }; return b; })); mk(PLAY, $("play")); mk(REAL, $("real")); }
const at = (e) => { const b = cv.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top; let m = null, s = Math.max(24, 30 * 60 / cam.position.distanceTo(ctl.target)); for (const d of D) { if (d.home) continue; const p = d.c.root.position, q = scr(p.x, p.y + 1.1, p.z), l = Math.hypot(q[0] - x, q[1] - y); if (l < s) { s = l; m = d; } } return m; };
let downAt = null; cv.addEventListener("pointerdown", (e) => (downAt = [e.clientX, e.clientY])); cv.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse" && !e.buttons && !gallery) { hover = at(e); cv.style.cursor = hover ? "pointer" : "grab"; } }); cv.addEventListener("pointerleave", () => (hover = null)); cv.addEventListener("click", (e) => { if (gallery || !downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 6) return; const d = at(e); if (d) choose(d); else if (sel) choose(null); });

let pr = Math.min(1.75, devicePixelRatio || 1);
function size(force) { const w = cv.clientWidth, h = cv.clientHeight; if (!w || !h || (!force && w === W && h === H)) return; const first = W === 1; W = w; H = h; shift = innerWidth > 1000 ? ($("side").offsetWidth + 16) / 2 : 0; ren.setPixelRatio(saver ? Math.min(1, pr) : pr); ren.setSize(w, h, false); cam.aspect = w / h; cam.setViewOffset(w, h, shift, 0, w, h); if (first) { const o = HOME(); cam.position.set(0, 10, 10); ctl.target.set(o.x, 0, o.z); goTo(o, .01); fling(1); } }

let last = 0, T0 = 0, fps = 0, fpsAt = 0, slow = 0, shN = 0;
function tick(dt, draw = true) {
  T0 += dt; size(); fling(dt); const mv = still ? 0 : dt; ctl.update(dt);
  if (sel && !fly && !gallery) { const p = sel.pos, k = Math.min(1, dt * 4), dx = (p[0] - ctl.target.x) * k, dz = (p[1] - ctl.target.z) * k; ctl.target.x += dx; ctl.target.z += dz; cam.position.x += dx; cam.position.z += dz; }
  if (gallery) show4.forEach((o) => K.pose(o, mv, o.vel)); else {
    trucks.forEach((t, i) => { if (t.g) { t.g.position.y = -.35 + (still ? 0 : Math.sin(T0 * 1.1 + i * 2) * .13); t.g.rotation.z = still ? 0 : Math.sin(T0 * .8 + i) * .012; } });
    for (const d of D) live(d, T0, mv); place.tick(T0, mv, night); prints.material.uniforms.now.value = T0; if (!still && T0 > tripAt) { tripAt = T0 + 17; roam(); }
    const az = Math.round(ctl.getAzimuthalAngle() / (PI / 2)) * PI / 2; nums.forEach((n) => { const a = n.a = (n.a ?? az) + Math.atan2(Math.sin(az - (n.a ?? az)), Math.cos(az - (n.a ?? az))) * Math.min(1, dt * 6), c = Math.cos(a), s = Math.sin(a), [x0, z0, x1, z1] = n.z, lx = -c + s, lz = c + s; n.m.position.set(lx < 0 ? x0 + 1.35 : x1 - 1.35, .03, lz > 0 ? z1 - 1.15 : z0 + 1.15); n.m.rotation.y = a; n.m.scale.setScalar(n.k); });
  }
  sky.tick(T0, cam.position); if (Math.abs(night - nightTo) > .001) { night += (nightTo - night) * Math.min(1, dt * 3); shN = 0; } hemi.intensity = .62 - night * .38; sun.intensity = 2.1 - night * 1.65; sun.color.set("#ffeccf").lerp(v3c.set("#7f9dff"), night); hemi.color.set("#fff1e0").lerp(v3c.set("#7c86e8"), night); back.intensity = .5 + night * .5; scene.environmentIntensity = 1 - night * .55;
  const g = !gallery && (sel || hover); gem.visible = ringS.visible = !!g; for (const d of D) d.gem = d === g; if (g) { const p = g.c.root.position, y = p.y + (g.home ? 5.4 : TALL[g.r.k] + .15), px = 15 / (H / (2 * Math.tan(cam.fov * PI / 360) * cam.position.distanceTo(p))); gem.scale.setScalar(px); gem.position.set(p.x, y + px + Math.abs(Math.sin(T0 * 3)) * px * .3, p.z); gem.rotation.y = T0 * 2; gem.material.color.set(GEM[g.r.g]); gem.material.emissive.set(GEM[g.r.g]).multiplyScalar(.35); ringS.position.set(p.x, p.y + .06, p.z); ringS.scale.setScalar(1 + Math.sin(T0 * 5) * .06); ringS.material.color.set(GEM[g.r.g]); ringS.visible = !g.home; }
  if (!draw) return; K.detail(!gallery && cam.position.distanceTo(ctl.target) > 48); cull(); scene.updateMatrixWorld(); K.flush(); if (shN++ % (saver ? 6 : 2) === 0) ren.shadowMap.needsUpdate = true; ren.info.render.frame++; /* three marks instances as sent during the shadow pass and would skip them in the next picture */ ren.render(scene, cam); names();
}
const v3c = new T.Color(), fr = new T.Frustum(), m4 = new T.Matrix4(), ball = new T.Sphere(new T.Vector3(), 4.2);
/** nobody outside the picture is drawn */
function cull() { cam.updateMatrixWorld(); fr.setFromProjectionMatrix(m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); for (const d of D) { const p = d.c.root.position; ball.center.set(p.x, p.y + 1.5, p.z); d.c.out = !fr.intersectsSphere(ball); d.c.root.visible = !gallery && !d.c.out && !d.home; } }
function loop(ms) { requestAnimationFrame(loop); if (document.hidden) { last = ms; return; } if (ms - last < (saver ? 80 : 14)) return; const dt = Math.min(.08, (ms - last) / 1000); last = ms; tick(dt); fps++; if (ms - fpsAt > 2000) { const f = fps / (ms - fpsAt) * 1000; fps = 0; fpsAt = ms; slow = f < 24 && !saver ? slow + 1 : 0; if (slow > 1 && pr > .8) { pr = Math.max(.75, pr * .8); slow = 0; size(true); } } }
aimSun(0, 2, 44); signs(); count(); list(); size(); if (location.hash === "#poses") mode(true); $("load").remove(); window.hub3d = { tick, D, choose, mode, goTo, HOME, ren, set night(v) { night = nightTo = v; }, set pose(v) { poseK = v; cast4(); } };
if (!window.__hold) requestAnimationFrame((t) => { last = fpsAt = t; loop(t + 16); });
setTimeout(() => $("hint").classList.add("gone"), 9000);
