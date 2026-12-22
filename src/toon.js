// The hub of the status centre in 3D (docs/ideas/hub-3d.md): every device is a small animal in its own zone.
// Built into its own file (dist/toon.js) and loaded by wall.js only when that view opens, so no other page gets heavier.
// hub/layout.js says where things stand, hub/place.js sculpts the place, hub/cast.js the animals; this file is camera, walking, names.
import * as T from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import * as K from "./hub/cast.js";
import * as B from "./hub/place.js";
import { layout, RAFT, TRUCKS } from "./hub/layout.js";
const PI = Math.PI, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), rnd = (a, b) => a + Math.random() * (b - a), dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const coatOf = (s) => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h % 6; };
const modelOf = (m) => { m = String(m || "").toUpperCase(); return /Q9/.test(m) ? "Q9" : /95W/.test(m) ? "95W" : /CT48/.test(m) ? "CT48" : "K3S"; };
export const animal = (m) => K.modelName[modelOf(m)];
const TALL = { ok: 2.35, chg: 3.5, hot: 3.4, low: 3.1, full: 2.9, app: 3.2, gone: 3.9, flat: 2.1, off: 1.8, job: 4.6, del: 3, flap: 3.3, truck: 3.5 };
const GEM = { ok: "#22e06a", am: "#ffb81a", bad: "#ff3b52", off: "#a9bbd6" };
// little movement: only jobs that are done standing still
const QUIET = new Set(["scan", "clip", "tape", "type", "drink", "game", "sort"]), LIES = ["off", "flat"], RAFT_N = 11;
const FARZ = 900;      // the sheet of poses stands here, far from the hub

/** the living map inside `host`. cb: on() = is it on screen, pick(serial), zone(n, place), none() = empty place clicked, speed(pictures a second), slow() = full movement is too much for this computer.
 *  Throws when the browser cannot draw 3D: wall.js then keeps the plain dots. */
export function start(host, cb) {
  const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const cv = mk("canvas"), over = mk("div", "wover"), say = mk("div", "tsay"), view = mk("div", "tview"), bar = mk("div", "tctl"); say.setAttribute("role", "status"); cv.setAttribute("role", "img");
  const ren = new T.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: "high-performance" });
  view.append(cv, over, say); host.replaceChildren(view, bar);
  ren.shadowMap.enabled = true; ren.shadowMap.type = T.PCFSoftShadowMap; ren.shadowMap.autoUpdate = false; ren.toneMapping = T.NeutralToneMapping;
  const still = matchMedia("(prefers-reduced-motion:reduce)").matches;
  const scene = new T.Scene(), world = new T.Group(), pm = new T.PMREMGenerator(ren); scene.add(world); scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture; pm.dispose();
  const hemi = new T.HemisphereLight("#fff1e0", "#7d78bd", .62), sun = new T.DirectionalLight("#ffeccf", 2.1), back = new T.DirectionalLight("#8fb4ff", .5); back.position.set(30, 18, -30); scene.add(hemi, sun, sun.target, back);
  sun.castShadow = true; sun.shadow.normalBias = .045; sun.shadow.bias = -.0004; sun.shadow.radius = 3; sun.position.set(-24, 42, 24); sun.target.position.set(0, 0, 2); Object.assign(sun.shadow.camera, { left: -44, right: 44, top: 44, bottom: -44, near: 5, far: 130 }); sun.shadow.mapSize.set(2048, 2048);
  const cam = new T.PerspectiveCamera(26, 1, 1, 1500), ctl = new OrbitControls(cam, cv); Object.assign(ctl, { enableDamping: true, dampingFactor: .09, minPolarAngle: .12, maxPolarAngle: 1.6, minDistance: 9, maxDistance: 240, rotateSpeed: .75, zoomSpeed: .9, autoRotateSpeed: .55, screenSpacePanning: false, enableZoom: false }); cv.style.touchAction = "pan-y";
  K.open(scene); K.warm(); const sky = B.sky(); world.add(sky.g);

  const tag = (c, t, click) => { const e = mk("div", c, t || ""); e.style.opacity = 0; e.style.visibility = "hidden"; if (click) e.onclick = click; over.append(e); return e; };
  let L = null, place = null, key = "", first = true, T0 = 0, full = false, nums = [], signs = [], focus = 0;
  const D = new Map(), used = new Set(), piles = new Map();
  const truck0 = B.truck(), trucks = TRUCKS.map(([side, x, z, r]) => { const g = truck0.clone(); g.position.set(x, -.35, z); g.rotation.y = r; g.visible = false; world.add(g); return { side, x, z, r, g, load: [] }; });
  const den = [["in", ""], ["chg", ""], ["low", ""], ["full", ""]].map(([k]) => ({ k, e: tag("den" + (k === "in" ? "" : " s"), "", () => { const z = officeZ(); if (z) cb.zone(z.n, k); }) })), postEl = tag("den s", "ป้อมยาม", () => cb.zone(10, "")), raftEl = tag("den", "ไม่รู้โซน", () => cb.zone(0, "")), officeZ = () => L && [...L.zones.values()].find((z) => z.office);
  const glow = new T.Mesh(new T.PlaneGeometry(1, 1).rotateX(-PI / 2), new T.MeshBasicMaterial({ color: "#3dff57", transparent: true, opacity: .3, depthWrite: false, toneMapped: false })); glow.visible = false; glow.renderOrder = 1; world.add(glow);

  /* zone numbers (and the owner's names for them) lie on the floor and turn themselves to the reader */
  const numG = new T.PlaneGeometry(1, 1).rotateX(-PI / 2);
  function number(z) {
    const c = mk("canvas"), name = z.office ? "ออฟฟิศ" : z.name || ""; c.width = 512; c.height = 256; const g = c.getContext("2d"); g.textAlign = "left"; g.textBaseline = "alphabetic"; g.fillStyle = "rgba(43,35,96,.84)"; g.font = `700 ${name ? 180 : 250}px 'Chakra Petch', Anuphan, sans-serif`; g.fillText(z.n, 10, name ? 142 : 214); if (name) { let s = 92; do g.font = `600 ${s}px Anuphan, 'Noto Sans Thai', sans-serif`; while (g.measureText(name).width > 484 && (s -= 4) > 26); g.fillText(name, 10, 236); }
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; const m = new T.Mesh(numG, new T.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -1 })), k = Math.min(1, (z.r[2] - z.r[0]) / 6.4, (z.r[3] - z.r[1]) / 4); m.renderOrder = 1; world.add(m); return { m, r: z.r, w: 5.8 * k, h: 2.9 * k };
  }
  const turnNums = (dt) => { const az = Math.round(ctl.getAzimuthalAngle() / (PI / 2)) * PI / 2; for (const n of nums) { if (n.a === az) continue; const d = Math.atan2(Math.sin(az - (n.a ?? az)), Math.cos(az - (n.a ?? az))); n.a = n.a == null || Math.abs(d) < .01 ? az : n.a + d * Math.min(1, dt * 6); const c = Math.cos(n.a), s = Math.sin(n.a), [x0, z0, x1, z1] = n.r, lx = -c + s, lz = c + s, side = Math.abs(s) > .7, px = (side ? n.h : n.w) / 2 + .3, pz = (side ? n.w : n.h) / 2 + .25; n.m.position.set(lx < 0 ? x0 + px : x1 - px, .03, lz > 0 ? z1 - pz : z0 + pz); n.m.rotation.y = n.a; n.m.scale.set(n.w, 1, n.h); } };

  function build(zones, aps) {
    const k = JSON.stringify([zones, aps]); if (k === key) return false; key = k; const had = !!L && L.aps.size; L = layout(zones, aps); if (place) place.drop(); place = B.build(L); world.add(place.hub); place.calm(!full);
    nums.forEach((n) => { n.m.material.map.dispose(); n.m.material.dispose(); n.m.removeFromParent(); }); nums = [...L.zones.values()].filter((z) => !z.guard).map(number); signs.forEach((a) => a.e.remove()); signs = [...L.aps.values()].map((a) => ({ a, n: -1, e: tag("ap no", a.name) }));
    cv.setAttribute("aria-label", "แผนที่ฮับ แต่ละเครื่องเป็นตัวการ์ตูนในโซนของตัวเอง · โซน " + [...L.zones.keys()].join(", ")); used.clear(); mark(); shN = 0;
    for (const d of D.values()) { loose(d); d.ap = L.aps.get(d.apn) || null; d.slot = null; d.spot = ""; d.steps = []; d.step = null; d.trip = false; d.pos = near(d); }
    if (had && !L.aps.size) first = true; return true;
  }
  const mark = () => { const z = L && L.zones.get(focus); glow.visible = !!z; if (z) { const [a, b, c, d] = z.r; glow.position.set((a + c) / 2, .022, (b + d) / 2); glow.scale.set(c - a, 1, d - b); } };

  /* ---------- who stands where ---------- */
  let size1 = 1.22;
  /** a free place near this device's access point: the best of a few tries, away from where the others stand or are going */
  function near(d, gap = 1.7) {
    if (!d.ap) return [rnd(RAFT[0] + 1.4, RAFT[2] - 1.4), rnd(RAFT[1] + 1.6, RAFT[3] - .9)];
    const f = d.ap.z.f, [ax, az] = d.ap.p, w = Math.max(3.2, (f[2] - f[0]) * .24), l = [...D.values()].filter((e) => e !== d && e.ap === d.ap && !e.inside && e.pos).map((e) => e.goal || e.pos), poles = signs.filter((s) => s.a.z === d.ap.z).map((s) => s.a.p); let best, far = -1; gap *= size1;
    for (let i = 0; i < 16 && far < gap; i++) { const p = [clamp(ax + rnd(-w, w), f[0], f[2]), rnd(f[1], f[3])]; let m = 9; for (const q of l) m = Math.min(m, dist(q, p)); for (const q of poles) m = Math.min(m, dist(q, p) + .5); if (m > far) { far = m; best = p; } } return best;
  }
  /** let go of a seat or of the one it talks with */
  function loose(d) { if (d.seat) { used.delete(d.seat); d.seat = null; } if (d.pair) { const e = d.pair; d.pair = e.pair = null; e.steps = []; e.step = null; } }
  const face = () => rnd(-.75, .75);
  /** what next? A list of small steps: go there, do that. Only the ones that are fine do this, and it is only a picture */
  function plan(d) {
    loose(d); const z = d.ap && d.ap.z, long = full ? 1 : 5, go = (p, how = "") => ({ go: p, how }), act = (n, s, dir) => ({ act: n, for: s * long, dir: dir ?? face() }); if (!z) { d.steps = [act("", rnd(20, 40))]; return; }
    let acts = full ? z.acts : z.acts.filter((a) => QUIET.has(a)); if (!acts.length) acts = ["clip", ""]; let a = acts[(d.n = (d.n ?? Math.floor(rnd(0, 9))) + 1) % acts.length];
    if (["sort", "type", "game", "drink"].includes(a)) {
      const s = L.spots[a].filter((p) => (p[3] ?? { sort: 2, type: 8, game: 3 }[a]) === z.n && !used.has(a + p)).sort((x, y) => dist(x, d.pos) - dist(y, d.pos))[0]; if (s) { used.add(d.seat = a + s); d.steps = [go([s[0], s[1]]), act(a, rnd(9, 16), s[2])]; return; }
      a = full ? "stretch" : ""; if (z.n === 2) { d.steps = [act(a, 4)]; return; }
    }
    if (a === "chat") { const e = [...D.values()].find((e) => e !== d && e.k === "ok" && e.ap && e.ap.z === z && !e.trip && !e.seat && !e.pair && !e.slot && dist(e.pos, d.pos) < 11); if (e) { const p = near(d, 2.6), s = rnd(9, 13); d.pair = e; e.pair = d; d.first = 0; e.first = 1; d.steps = [go([p[0] - size1 * .8, p[1]]), { act: "chat", for: s, dir: 1.05, both: 1 }]; e.steps = [go([p[0] + size1 * .8, p[1]]), { act: "chat", for: s, dir: -1.05, both: 1 }]; e.step = null; return; } a = "clip"; }
    const p = near(d), q = () => { let q, i = 0; do q = near(d); while (dist(q, p) < 3 && i++ < 8); return q; };
    d.steps = a === "carry" ? [go(p), act("pick", 1.1), go(q(), "carry"), act("drop", 1.1), act("", 1)] : a === "cart" ? [act("cart", 1.5), go(p, "cart"), act("cart", 2), go(q(), "cart"), act("cart", 2.5), act("", 1)] : a === "drive" ? [go(p, "drive"), act("drive", 5), go(q(), "drive"), act("drive", 5), go(near(d), "drive"), act("drive", 4)] : [go(p), act(a, a === "scan" || a === "stack" ? 12 : rnd(6, 10))];
  }
  let sayT = 0; const tell = (t) => { say.textContent = t; say.classList.add("on"); clearTimeout(sayT); sayT = setTimeout(() => say.classList.remove("on"), 6000); };

  /** rows: {s, m, name, k (what it does), g (colour), w (words), also, ap (access point name or ""), den, side} */
  function set(rows, zones, aps) {
    build(zones, aps); const seen = new Set(), moves = [], n = rows.length, sz = n > 90 ? .84 : n > 60 ? 1 : 1.22; if (sz !== size1) size1 = sz; trucks.forEach((t) => (t.load = []));
    for (const r of rows) {
      seen.add(r.s); let k = r.k, d = D.get(r.s); const a = L.aps.get(r.ap) || null;
      if (k === "truck") { const p = a ? a.p : [0, 0], t = trucks.filter((x) => x.side === r.side && x.load.length < 3).sort((x, y) => dist([x.x, x.z], p) - dist([y.x, y.z], p))[0]; if (t) t.load.push(r.s); else k = "gone"; }
      if (!d) { const e = tag("nm", "", () => cb.pick(r.s)); e.append(mk("b"), mk("i")); e.dataset.s = r.s; d = { steps: [], step: null, dir: 0, y: 0, ap: a, apn: r.ap, el: e, spot: "", slot: null, rest: rnd(2, 7), id: D.size }; d.r = r; D.set(r.s, d); d.pos = near(d); }
      else if (d.apn !== r.ap) {
        // moved: far between two reports (30 s) is a run, near is a walk, and so is the way back of one that had been away (an estimate: only the access point is known)
        const from = d.ap, was = d.pos; loose(d); d.apn = r.ap; d.ap = a; d.step = null; d.steps = []; const to = near(d);
        if (first || still || document.hidden || !from || !a || k === "truck" || d.k === "truck") { d.pos = to; d.trip = false; } else { const l = L.route(from.z, a.z, to), m = l.reduce((s, p) => { s.v += dist(p, s.p); s.p = p; return s; }, { p: was, v: 0 }).v, fast = m > 20 && !["off", "flat", "gone"].includes(k); d.speed = fast ? clamp(m / 7, 3.8, 8) : clamp(m / 11, 1.4, 2.5); d.trip = true; d.steps = l.map((p) => ({ go: p, how: "trip" })); if (from.z !== a.z) moves.push(`${r.name} ${fast ? "วิ่ง" : ""}ย้ายจากโซน ${from.z.n} ไปโซน ${a.z.n}`); }
      } else if (d.k === "truck" && k !== "truck") d.pos = near(d);
      const look = [k, r.m, r.also].join(); if (d.look !== look) { if (d.k !== k) { loose(d); if (!d.trip) { d.steps = []; d.step = null; } } d.look = look; d.k = k; if (d.c) { K.fire(d.c); d.c = null; } }
      d.r = r; d.y = d.ap ? 0 : -.55; d.el.className = "nm " + r.g; d.el.firstChild.textContent = r.name; d.el.lastChild.textContent = d.trip ? going(d) : r.w;
    }
    for (const [s, d] of D) if (!seen.has(s)) { loose(d); if (d.c) K.fire(d.c); d.el.remove(); D.delete(s); }
    homes(); const was = shape(); place.raft.visible = [...D.values()].some((d) => !d.ap && d.k !== "truck"); trucks.forEach((t) => (t.g.visible = t.load.length > 0)); if (was !== shape() || first) refit();
    first = false; if (moves.length) tell(moves.length > 2 ? `${moves[0]} และอีก ${moves.length - 1} เครื่อง` : moves.join(" · "));
    place.busy.clear(); for (const s of signs) { const n = rows.filter((r) => r.ap === s.a.name).length; if (n) place.busy.add(s.a.name); if (s.n !== n) { s.n = n; s.e.textContent = s.a.name; if (n) s.e.append(mk("b", "", n)); s.e.className = n ? "ap" : "ap no"; } } if (!full) place.calm(true);
    shN = 0; run();
  }
  const going = (d) => (d.speed > 2.6 ? "กำลังวิ่งไปโซน " : "กำลังเดินไปโซน ") + d.ap.z.n, shape = () => [place.raft.visible, ...trucks.map((t) => t.g.visible)].join();
  /** a crowd is not drawn one by one: what does not fit stands in one pile with its number on it (costs nothing to draw) */
  const pile = (id, pos, y, l, n, k) => { let p = piles.get(id); if (!p) piles.set(id, (p = { el: tag("pile") })); p.el.textContent = "+" + l.length; p.el.onclick = () => cb.zone(n, k); p.pos = pos; p.y = y; p.used = true; for (const d of l) { d.slot = pos; d.spot = "pile"; } };
  /** who goes where in the office (fine ones into the house, low battery in the queue, nearly full ones on the stage), on the raft, and in a crowded zone */
  function homes() {
    const O = L.office, oz = officeZ(), all = [...D.values()], was = new Map(all.map((d) => [d, [d.slot, d.spot]])), l = { in: [], nap: [], chg: [], low: [], look: [], full: [], del: [] }, bad = (d) => (d.r.g === "bad" ? 2 : d.r.g === "am" ? 1 : 0); piles.forEach((p) => (p.used = false));
    for (const d of all) { d.slot = null; d.spot = ""; if (!O || !d.r.den || !d.ap || !d.ap.z.office || d.k === "truck") continue; const g = { ok: "in", job: "look", off: "nap", gone: "nap", flat: "nap", hot: "look", app: "look", flap: "look" }[d.k] || d.k, at = g === "look" && (d.r.also || "").includes("chg") ? "chg" : g; l[at === "nap" && l.nap.length > 2 ? (d.k === "flat" ? "low" : "in") : at].push(d); }
    const CAP = { chg: 4, low: 5, look: 5, full: 3, del: 2 };
    if (O) for (const k in l) { const cap = CAP[k] || 1e9, n = Math.min(l[k].length, cap + 1), more = l[k].slice(cap); l[k].forEach((d, i) => { d.spot = d.group = k; d.slot = O[k](Math.min(i, cap), n); }); if (more.length) pile("o" + k, O[k](cap, n), 0, more, oz.n, k); }
    const raft = all.filter((d) => !d.ap && d.k !== "truck").sort((a, b) => bad(b) - bad(a) || (a.r.s < b.r.s ? -1 : 1)), at = (i) => [RAFT[0] + 5.6 + (i % 5) * 2.7 + (i > 4 ? -1.3 : 0), i > 4 ? RAFT[3] - 1.2 : RAFT[1] + 1.9]; raft.forEach((d, i) => { d.spot = "raft"; d.slot = at(Math.min(i, RAFT_N - 1)); }); if (raft.length > RAFT_N) pile("raft", at(RAFT_N - 1), -.55, raft.slice(RAFT_N - 1), 0, "");
    // the other zones: as many as the floor round one access point takes; the ones with a problem are always among those that are drawn
    for (const s of signs) {
      const a = s.a, f = a.z.f, mine = all.filter((d) => d.ap === a && !d.slot && d.k !== "truck"), share = signs.filter((x) => x.a.z === a.z).length, cap = clamp(Math.floor((f[2] - f[0]) * (f[3] - f[1]) / share / (5 * size1)), 3, 8); if (mine.length <= cap) continue;
      mine.sort((x, y) => bad(y) - bad(x) || (x.r.s < y.r.s ? -1 : 1)); pile("a" + a.name, [clamp(a.p[0] + 1.3, a.z.r[0] + .8, a.z.r[2] - .8), a.p[1] + .7], 0, mine.slice(cap), a.z.n, "");
    }
    piles.forEach((p, k) => { if (!p.used) { p.el.remove(); piles.delete(k); } });
    for (const [d, [slot, from]] of was) {
      if (!d.slot) { if (slot && !d.trip) { d.inside = false; const to = near(d); if (first || still || d.k === "gone" || LIES.includes(d.k)) d.pos = to; else { d.step = null; d.steps = [{ go: to, how: "" }]; } } continue; }
      if (slot && dist(slot, d.slot) < .05 && from === d.spot) continue; if (d.seat || d.pair) loose(d);
      if (d.trip && d.steps.length) d.steps[d.steps.length - 1].go = d.slot; else if (!slot || first || still || LIES.includes(d.k) || ["gone", "del"].includes(d.k) || (from === "pile" && d.spot === "pile")) { d.pos = d.slot; d.steps = []; d.step = null; d.trip = false; } else { if (from === "in" && O) d.pos = O.door; d.step = null; d.steps = [{ go: d.slot, how: "" }]; }
    }
    if (O) { const quiet = l.in.filter((d) => d.k !== "ok").length, text = { in: `ห้องพัก · ปกติ ${l.in.length - quiet}` + (quiet ? ` · ดับ ${quiet}` : ""), chg: "ที่ชาร์จ" + (l.chg.length ? " " + l.chg.length : ""), low: "คิวชาร์จ " + l.low.length, full: "รอลบ" + (l.full.length ? " " + l.full.length : "") }; den.forEach((x) => { x.e.textContent = text[x.k]; x.on = x.k !== "low" || l.low.length > 0; }); place.bin.visible = !l.del.length; }
  }

  /* footprints of the ones changing zone: they show where it came from and fade by themselves. One draw call, the oldest print is reused */
  const PR = 400, born = new T.InstancedBufferAttribute(new Float32Array(PR).fill(-99), 1), sole = mergeGeometries([[.16, .15, .2], [-.2, .11, .13]].map(([z, a, b]) => new T.CircleGeometry(1, 10).rotateX(-PI / 2).scale(a, 1, b).translate(0, 0, z))); sole.setAttribute("born", born);
  const prints = new T.InstancedMesh(sole, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { now: { value: 0 } }, vertexShader: "attribute float born; uniform float now; varying float a; void main(){ a = clamp(1.-(now-born)/20.,0.,1.); gl_Position = projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.); }", fragmentShader: "varying float a; void main(){ if(a<=0.) discard; gl_FragColor = vec4(.2,.13,.5,a*.75); }" }), PR); prints.frustumCulled = false; prints.renderOrder = 2; world.add(prints); let pn = 0; const po = new T.Object3D();
  const tread = (d) => { if (!d.trip) { d.trod = null; return; } if (d.trod && dist(d.pos, d.trod) < .7 * size1) return; d.trod = d.pos; d.odd = !d.odd; const s = d.odd ? .2 * size1 : -.2 * size1, i = pn++ % PR; po.position.set(d.pos[0] + Math.cos(d.dir) * s, .035, d.pos[1] - Math.sin(d.dir) * s); po.rotation.y = d.dir; po.scale.setScalar(1.06 * size1); po.updateMatrix(); prints.setMatrixAt(i, po.matrix); born.array[i] = T0; prints.instanceMatrix.needsUpdate = born.needsUpdate = true; };

  const arrived = (e) => !e || (e.step && e.step.both), SEAT = [[-.65, 1.1], [.65, 1.3], [0, 2.5]];
  function live(d, dt) {
    const k = d.k; let v = 0, want = null, lift = 0;
    d.inside = !!d.slot && (d.spot === "in" || d.spot === "pile") && !d.steps.length && !d.step && k !== "truck"; if (d.inside) { if (d.c) d.c.root.visible = !(d.c.hidden = true); return; }
    if (!d.c) { d.c = K.hire(modelOf(d.r.m), coatOf(d.r.s), k, d.r.also || ""); d.c.root.rotation.y = d.dir; } const c = d.c; c.hidden = false; c.turn = d.first || 0;
    if (k === "truck") { const t = trucks.find((x) => x.load.includes(d.r.s)); if (t) { const [x, z] = SEAT[t.load.indexOf(d.r.s)], s = Math.sin(t.r), o = Math.cos(t.r), g = t.g.position; d.pos = [g.x + x * o + z * s, g.z - x * s + z * o]; lift = g.y + .61; } want = ctl.getAzimuthalAngle(); }
    else if (k === "ok" && !d.slot || d.trip || d.steps.length || d.step) {
      if (!d.step) { if (!d.steps.length) { if (d.trip) { d.trip = false; d.el.lastChild.textContent = d.r.w; } if (d.pair) d.pair = d.pair.pair = null; if (k === "ok" && !d.slot && !still) plan(d); else if (!d.slot && k === "ok") d.steps = [{ act: "", for: 99, dir: 0 }]; } d.step = d.steps.shift() || null; d.for = 0; if (d.step) { if (d.step.go) { d.goal = d.step.go; K.startAct(c, d.step.how === "trip" ? "" : d.step.how); } else if (!d.step.both || arrived(d.pair)) K.startAct(c, d.step.act); } }
      const s = d.step;
      if (s && s.go) { const l = dist(s.go, d.pos), sp = s.how === "trip" ? d.speed : s.how === "drive" ? 3 : s.how === "cart" ? 1.5 : s.how === "carry" ? 1.35 : k === "low" ? .5 : 1.6; if (l < sp * dt + .03) { d.pos = s.go; d.step = null; if (d.trip && !d.steps.length) { d.trip = false; d.el.lastChild.textContent = d.r.w; } } else { const q = sp * dt / l; want = Math.atan2(s.go[0] - d.pos[0], s.go[1] - d.pos[1]); d.pos = [d.pos[0] + (s.go[0] - d.pos[0]) * q, d.pos[1] + (s.go[1] - d.pos[1]) * q]; } v = s.how === "drive" ? .3 : sp; }
      else if (s) { if (s.both && c.act !== "chat") { if (arrived(d.pair)) { K.startAct(c, "chat"); d.for = 0; } else if (d.for > 12) d.step = null; } else if (!s.both && c.act !== s.act) K.startAct(c, s.act); want = s.dir; d.for += dt; if (d.for > s.for) { d.step = null; if (!d.steps.length) K.startAct(c, ""); } }
    } else {
      if (c.act) K.startAct(c, ""); want = LIES.includes(k) ? 0 : .1;
      if (k === "flap" && full && !d.slot && (d.rest -= dt) < 0) { d.rest = rnd(6, 11); d.steps = [{ go: near(d, 1.4), how: "" }]; }
    }
    if (want != null) d.dir += Math.atan2(Math.sin(want - d.dir), Math.cos(want - d.dir)) * Math.min(1, dt * (v ? 8 : 5));
    const settled = d.slot && !d.step && !d.steps.length, y = k === "truck" ? lift : settled && d.spot === "full" ? .38 * L.office.k : settled && (d.spot === "nap" || d.spot === "chg") ? .13 : d.y; d.lift = y;
    c.root.position.set(d.pos[0], y, d.pos[1]); c.root.rotation.y = d.dir; c.root.scale.setScalar(size1 * (k === "truck" ? .85 : 1)); K.pose(c, dt, v); tread(d);
  }

  /* ---------- camera ---------- */
  let W = 1, H = 1, sel = new Set(), hot = "", hover = "", found = null, show = "bad", signsOn = true, wordsOn = true, night = 0, nightTo = 0, fly = null, atHome = true, turn = null, view1 = [0, .76]      /* from the front: the owner's choice */;
  const v3 = new T.Vector3(), scr = (x, y, z) => { v3.set(x, y, z).project(cam); return [(v3.x + 1) / 2 * W, (1 - v3.y) / 2 * H, v3.z]; };
  /** the place to stand so that the whole hub, with the islands and trucks that are there, fills the picture */
  function fit(az, el) {
    const pts = [[-30.6, -2, -23.6], [30.6, -2, -23.6], [-30.6, -2, 23.6], [30.6, -2, 23.6], [-30, 3, -23], [30, 3, -23]]; if (L && L.guard) pts.push([-39.8, 3.4, L.guard[1] - 4], [-39.8, -2, L.guard[1] + 4]); if (place && place.raft.visible) pts.push([RAFT[0] - .6, -2, RAFT[3] + .6], [RAFT[2] + .6, -2, RAFT[3] + .6]); for (const t of trucks) if (t.g.visible) for (const y of [-1, 3.4]) pts.push([t.x + Math.sin(t.r) * 6.4, y, t.z + Math.cos(t.r) * 6.4]);
    const c = new T.PerspectiveCamera(cam.fov, W / H, 1, 1500), right = new T.Vector3(Math.cos(az), 0, -Math.sin(az)), ahead = new T.Vector3(-Math.sin(az), 0, -Math.cos(az)); let x = 0, z = 1, d = 130; const lo = -1 + 12 / H, hi = 1 - Math.min(.2, 72 / H), mid = (lo + hi) / 2;      // the names of the back row need a little air above, nothing else does
    for (let i = 0; i < 12; i++) { c.position.set(x + Math.sin(az) * Math.cos(el) * d, Math.sin(el) * d, z + Math.cos(az) * Math.cos(el) * d); c.lookAt(x, 0, z); c.updateMatrixWorld(); c.updateProjectionMatrix(); let a = 9, b = -9, e = 9, f = -9; for (const p of pts) { v3.set(...p).project(c); a = Math.min(a, v3.x); b = Math.max(b, v3.x); e = Math.min(e, v3.y); f = Math.max(f, v3.y); } const u = (a + b) / 2, w = (e + f) / 2 - mid, h = Math.tan(cam.fov * PI / 360) * d; x += right.x * u * h * c.aspect + ahead.x * w * h / Math.sin(el); z += right.z * u * h * c.aspect + ahead.z * w * h / Math.sin(el); d *= Math.max((b - a) / 1.9, (f - e) / (hi - lo)); }
    return { x, y: 0, z, d: Math.min(238, d), az, el };
  }
  function goTo(a, s = 1.1) { const t = ctl.target, o = cam.position.clone().sub(t), d0 = o.length() || 1, el0 = Math.asin(clamp(o.y / d0, -1, 1)), az0 = Math.atan2(o.x, o.z); let az = a.az ?? az0; az = az0 + Math.atan2(Math.sin(az - az0), Math.cos(az - az0)); fly = { k: 0, s: still ? .01 : s, a: [t.x, t.y, t.z, d0, az0, el0], b: [a.x ?? t.x, a.y ?? 0, a.z ?? t.z, a.d ?? d0, az, a.el ?? el0] }; }
  function fling(dt) { if (!fly) return; fly.k = Math.min(1, fly.k + dt / fly.s); const e = fly.k * fly.k * (3 - 2 * fly.k), [x, y, z, d, az, el] = fly.a.map((v, i) => v + (fly.b[i] - v) * e); ctl.target.set(x, y, z); cam.position.set(x + Math.sin(az) * Math.cos(el) * d, y + Math.sin(el) * d, z + Math.cos(az) * Math.cos(el) * d); if (fly.k === 1) fly = null; }
  const elNow = () => Math.asin(clamp((cam.position.y - ctl.target.y) / cam.position.distanceTo(ctl.target), -1, 1)), one = () => (sel.size === 1 ? D.get([...sel][0]) : null);
  const home = (s = 1.1) => { atHome = true; goTo(fit(...view1), s); }, refit = () => { if (atHome && !sel.size && W > 1) home(first ? .01 : 1); };
  const look = (az, el) => { spin(false); view1 = [az, el]; const d = one(); if (d) goTo({ az, el: Math.min(el, 1.2) }); else home(); };
  const quarter = (s) => { spin(false); const az = (turn ?? ctl.getAzimuthalAngle()) + s * PI / 4; clearTimeout(quarter.t); quarter.t = setTimeout(() => (turn = null), 750); turn = az; if (one() || !atHome) goTo({ az }, .8); else { view1 = [az, clamp(elNow(), .45, 1.42)]; home(.8); } };
  const zoom = (k) => { atHome = false; spin(false); goTo({ x: ctl.target.x, y: ctl.target.y, z: ctl.target.z, d: clamp((fly ? fly.b[3] : cam.position.distanceTo(ctl.target)) * k, ctl.minDistance, ctl.maxDistance) }, .45); };
  ctl.addEventListener("start", () => { fly = null; atHome = false; spin(false); wake(); });
  const btn = (text, title, fn, cls) => { const b = mk("button", cls, text); b.type = "button"; b.title = title; b.setAttribute("aria-label", title); b.onclick = () => { fn(b); wake(); }; bar.append(b); return b; };
  btn("⟲", "หมุนซ้าย", () => quarter(-1), "ic"); const spinB = btn("หมุนเอง", "หมุนรอบฮับช้าๆ เอง", () => { fly = null; spin(!ctl.autoRotate); }), spin = (v) => { ctl.autoRotate = v && !still; spinB.setAttribute("aria-pressed", String(ctl.autoRotate)); }; btn("⟳", "หมุนขวา", () => quarter(1), "ic"); btn("＋", "ซูมเข้า", () => zoom(.72), "ic"); btn("－", "ซูมออก", () => zoom(1.4), "ic");
  btn("มุมเอียง", "ดูจากมุมเอียง เห็นทั้งฮับ", () => look(.5, .82)); btn("มุมหน้า", "ดูจากด้านหน้าตรง", () => look(0, .76)); btn("มุมบน", "ดูจากด้านบน เหมือนแผนผัง", () => look(0, 1.42)); const nightB = btn("กะดึก", "ปิดไฟใหญ่ เปิดไฟโคม", () => { nightTo = nightTo ? 0 : 1; nightB.setAttribute("aria-pressed", String(!!nightTo)); try { localStorage.setItem("wallNight", nightTo ? "1" : ""); } catch (e) {} }); spin(false); try { if (localStorage.getItem("wallNight")) night = nightTo = 1; } catch (e) {} nightB.setAttribute("aria-pressed", String(!!nightTo));

  /* ---------- names ---------- */
  const tall = (d) => TALL[d.k] * size1 * (d.k === "truck" ? .85 : 1);
  function hide(e) { if (e.on !== 0) { e.on = 0; e.style.opacity = 0; e.style.pointerEvents = "none"; e.style.visibility = "hidden"; } }
  function names() {
    const nar = W < 640, zoom = 125 / cam.position.distanceTo(ctl.target), box = [], clear = (x, y, w, h) => !box.some((u) => Math.abs(u[0] - x) < (u[2] + w) / 2 && Math.abs(u[1] - (y - h / 2)) < (u[3] + h) / 2);      // y is the foot of a label, the boxes keep its middle
    const put = (e, [x, y, z], w, h, tries) => { if (z > 1 || x < 4 || x > W - 4 || y < 10 || y > H + 14) return hide(e); x = clamp(x, w / 2 + 4, Math.max(w / 2 + 4, W - w / 2 - 4)); if (tries) { const o = tries.find(([a, b]) => y + b > h && clear(x + a, y + b, w, h)); if (!o) return hide(e); x += o[0]; y += o[1]; } box.push([x, y - h / 2, w, h]); if (e.on !== 1) { e.on = 1; e.style.opacity = 1; e.style.pointerEvents = ""; e.style.visibility = ""; } e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%)`; };
    const up = [[0, 0], [0, -20], [0, 20], [0, -40], [0, 40], [-40, -20], [40, -20]], wide = (d) => clamp(24 + Math.max(d.r.name.length * 7.4, d.el.lastChild.textContent.length * 6.2), 84, 250), at = (d) => { const [x, z] = d.inside ? d.slot : d.pos; return scr(x, d.inside ? (d.spot === "in" ? 5 * L.office.k : 1.4) : (d.lift || 0) + tall(d), z); };
    const top = (d) => { const s = d.r.s; return (s === hot && wordsOn ? 9 : 0) + (sel.has(s) ? 8 : 0) + (s === hover ? 7 : 0) + (d.r.g === "bad" ? 2 : d.r.g === "am" ? 1 : 0); }, l = [...D.values()].sort((a, b) => top(b) - top(a));
    for (const d of l) if (top(d) > 6) { const p = at(d); d.el.classList.toggle("sel", sel.has(d.r.s) || d.r.s === hot); if (d.gem) p[1] -= d.gem; put(d.el, p, wide(d), 38, sel.size > 1 || d.r.s === hot ? up : [[0, 0]]); }
    for (const p of piles.values()) put(p.el, scr(p.pos[0], p.y + .9, p.pos[1]), 48, 28, up);
    for (const s of signs) !signsOn || (nar && zoom < 1.6) ? hide(s.e) : put(s.e, scr(s.a.p[0], 3.7, s.a.p[1]), 22 + s.a.name.length * 6.6 + (s.n ? 20 : 0), 20, up);
    const O = L && L.office; for (const x of den) { const p = O && O.sign[x.k]; !p || !x.on || !wordsOn || (nar && zoom < 1.3) ? hide(x.e) : put(x.e, scr(p[0], p[2], p[1]), 20 + x.e.textContent.length * 7, 24, up); }
    L && L.guard && wordsOn && !(nar && zoom < 1.3) ? put(postEl, scr(-37, 3.9, L.guard[1] - 1.6), 70, 22, up) : hide(postEl); place && place.raft.visible ? put(raftEl, scr(RAFT[0] + 2.2, -.4, RAFT[3] - .2), 82, 24, up) : hide(raftEl);
    for (const d of l) {
      if (top(d) > 6) continue; d.el.classList.remove("sel"); const f = found && found.has(d.r.s), on = f || (wordsOn && !found && !d.inside && (d.trip || ["full", "del"].includes(d.spot) || show === "all" || (show === "bad" && d.r.g !== "ok")));
      if (!on || (nar && zoom < 1.3 && d.r.g !== "bad" && !f)) { hide(d.el); continue; } put(d.el, at(d), wide(d), 38, [[0, 0], [0, -34], [-70, -8], [70, -8], [-60, -44], [60, -44]]);
    }
  }
  /* the diamonds: a large one over the device that is being looked at, small ones over those that were picked */
  const gemG = new T.OctahedronGeometry(1, 0).scale(.62, 1, .62), gems = Array.from({ length: 12 }, () => { const m = new T.Mesh(gemG, new T.MeshStandardMaterial({ roughness: .12, metalness: .1, envMapIntensity: 1.3, emissiveIntensity: 1.2 })); m.visible = false; world.add(m); return m; }), ring = new T.Mesh(new T.RingGeometry(.95, 1.12, 48).rotateX(-PI / 2), new T.MeshBasicMaterial({ transparent: true, opacity: .9, depthWrite: false, toneMapped: false })); ring.renderOrder = 3; ring.visible = false; world.add(ring);
  function jewels() {
    const l = [hover, hot, ...sel].filter((s, i, a) => s && D.has(s) && a.indexOf(s) === i).slice(0, gems.length); for (const d of D.values()) d.gem = 0; ring.visible = false;
    gems.forEach((g, i) => {
      const d = l[i] && D.get(l[i]); g.visible = !!d; if (!d) return; const big = d.r.s === hover || d.r.s === hot || sel.size === 1, [x, z] = d.inside ? d.slot : d.pos, y = d.inside ? (d.spot === "in" ? 5 * L.office.k : 1.4) : (d.lift || 0) + tall(d), px = (big ? 15 : 9) / (H / (2 * Math.tan(cam.fov * PI / 360) * cam.position.distanceTo(v3.set(x, y, z))));
      g.scale.setScalar(px); g.position.set(x, y + px * 1.1 + (still || !big ? 0 : Math.abs(Math.sin(T0 * 3)) * px * .3), z); g.rotation.y = still ? 0 : T0 * 2; g.material.color.set(GEM[d.r.g] || GEM.ok); g.material.emissive.set(GEM[d.r.g] || GEM.ok).multiplyScalar(.35); d.gem = big ? 44 : 26;
      if (big && !d.inside && !ring.visible) { ring.visible = true; ring.position.set(x, (d.lift || 0) + .06, z); ring.scale.setScalar(size1 * .82); ring.material.color.set(GEM[d.r.g] || GEM.ok); }
    });
  }

  /* ---------- pointing ---------- */
  const at = (e) => { const b = cv.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top; let m = "", s = Math.max(22, 30 * 60 / cam.position.distanceTo(ctl.target)); for (const d of D.values()) { if (d.inside) continue; const q = scr(d.pos[0], (d.lift || 0) + 1.1 * size1, d.pos[1]), l = Math.hypot(q[0] - x, q[1] - y); if (l < s) { s = l; m = d.r.s; } } return m; };
  /** the zone under the mouse: [number, "in" when it is the rest house]; 0 = the raft */
  function zoneAt(e) {
    const b = cv.getBoundingClientRect(), nx = (e.clientX - b.left) / b.width * 2 - 1, ny = 1 - (e.clientY - b.top) / b.height * 2, hit = (y) => { const p = new T.Vector3(nx, ny, .5).unproject(cam).sub(cam.position), k = (y - cam.position.y) / p.y; return k > 0 ? [cam.position.x + p.x * k, cam.position.z + p.z * k] : [999, 999]; }, O = L && L.office; if (!L) return null;
    if (O) { const [x, y] = hit(2 * O.k); if (Math.abs(x - O.house[0]) < 4.3 * O.k && Math.abs(y - O.house[1]) < 3.2 * O.k) return [officeZ().n, "in"]; }
    const [x, y] = hit(0), z = [...L.zones.values()].find(({ r }) => x >= r[0] && x <= r[2] && y >= r[1] && y <= r[3]); return z ? [z.n, ""] : place.raft.visible && x > RAFT[0] && x < RAFT[2] && y > RAFT[1] && y < RAFT[3] ? [0, ""] : null;
  }
  let down = null; cv.addEventListener("pointerdown", (e) => (down = [e.clientX, e.clientY])); cv.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse" && !e.buttons) { hover = at(e); cv.style.cursor = hover || zoneAt(e) ? "pointer" : "grab"; } }); cv.addEventListener("pointerleave", () => (hover = ""));
  cv.addEventListener("click", (e) => { if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return; const s = at(e); if (s) return cb.pick(s); const z = zoneAt(e); if (z) cb.zone(...z); else cb.none(); });

  /* ---------- the sheet that explains every pose: made only when somebody opens it ---------- */
  let sheet = null;
  function legend(box, items) {
    if (sheet) return; const c = mk("canvas"), grid = mk("div", "tgrid"); c.setAttribute("aria-hidden", "true"); box.replaceChildren(c, grid);
    const r2 = new T.WebGLRenderer({ canvas: c, antialias: true, alpha: true }), pm2 = new T.PMREMGenerator(r2), env2 = pm2.fromScene(new RoomEnvironment(), .04).texture, c2 = new T.PerspectiveCamera(20, 1, 1, 60), stand = new T.Group(); r2.toneMapping = T.NeutralToneMapping; r2.setClearColor(0, 0); stand.visible = false; scene.add(stand);
    { const m = (col, a, b, h, y) => { const x = new T.Mesh(new T.CylinderGeometry(a, b, h, 48), new T.MeshStandardMaterial({ color: col, roughness: .55 })); x.position.y = y; stand.add(x); }; m("#3b3488", 1.75, 1.95, .3, -.19); m("#8f83ea", 1.62, 1.62, .04, -.02); }
    const cells = items.map(([k, name, text], i) => { const o = K.hire(["K3S", "Q9", "95W", "CT48"][i % 4], i % 6, k === "run" ? "ok" : k), f = mk("figure"), d = mk("div"), t = mk("figcaption"); o.hidden = true; o.root.position.set(0, 0, FARZ + i * 60); if (k === "ok") K.startAct(o, "scan"); t.append(mk("b", "p-" + k, name), text); f.append(d, t); grid.append(f); return { k, o, d }; }); let lw = 0, lh = 0;
    sheet = (dt) => {
      const w = c.clientWidth, h = c.clientHeight, b = c.getBoundingClientRect(); if (!w || b.bottom < 0 || b.top > innerHeight) return; if (w !== lw || h !== lh) { lw = w; lh = h; r2.setPixelRatio(Math.min(1.25, devicePixelRatio)); r2.setSize(w, h, false); }
      const env = scene.environment, ei = scene.environmentIntensity, all = [...D.values()].filter((d) => d.c && !d.c.hidden); world.visible = false; stand.visible = true; scene.environment = env2; scene.environmentIntensity = 1; all.forEach((d) => (d.c.hidden = true)); K.detail(false); r2.setScissorTest(false); r2.clear(); r2.setScissorTest(true);
      for (const { k, o, d } of cells) {
        const r = d.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight) continue; const p = o.root.position, v = k === "run" ? 4.6 : 0, a = r.width / r.height; o.hidden = false; o.root.rotation.y = k === "run" ? .9 : k === "del" || LIES.includes(k) ? .35 : .3; K.pose(o, still ? 0 : dt, v); stand.position.copy(p); c2.aspect = a; c2.position.set(0, p.y + 4.4, p.z + 13 / Math.min(1, a * 1.1)); c2.lookAt(0, 1.7, p.z); c2.updateProjectionMatrix();
        scene.updateMatrixWorld(); K.flush(); r2.info.render.frame++; r2.setViewport(r.left - b.left, b.bottom - r.bottom, r.width, r.height); r2.setScissor(r.left - b.left, b.bottom - r.bottom, r.width, r.height); r2.render(scene, c2); o.hidden = true;
      }
      world.visible = true; stand.visible = false; scene.environment = env; scene.environmentIntensity = ei; all.forEach((d) => (d.c.hidden = false));
    };
    run();
  }

  /* ---------- time ---------- */
  let running = false, last = 0, pr = 1, shN = 0, awake = 0, seenN = 0, from = 0, slow = 0, grace = 0;
  const v3c = new T.Color(), fr = new T.Frustum(), m4 = new T.Matrix4(), ball = new T.Sphere(new T.Vector3(), 4.2), wake = () => { awake = performance.now() + 1500; };
  function motion(v) { full = v && !still; pr = full ? Math.min(1.5, devicePixelRatio || 1) : Math.min(1, devicePixelRatio || 1); slow = 0; grace = performance.now() + 4000; sky.calm(!full, ren); if (place) place.calm(!full); for (const d of D.values()) if (d.k === "ok" && !d.slot && !d.trip) { loose(d); d.step = null; d.steps = []; } const s = full ? 4096 : 2048; if (sun.shadow.mapSize.x !== s) { sun.shadow.mapSize.set(s, s); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } } W = 1; shN = 0; }
  function size() { /* the camera buttons stand beside the hub when the picture has room there, else below it: never on top */ const aside = innerWidth > 1100 && (host.clientWidth - 110) / host.clientHeight > 1.6; if (host.classList.contains("side") !== aside) host.classList.toggle("side", aside); const w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return false; if (w === W && h === H) return true; const firstTime = !cam.userData.set; W = w; H = h; ren.setPixelRatio(pr); ren.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); shN = 0; if (firstTime) { cam.userData.set = true; cam.position.set(20, 80, 80); goTo(fit(...view1), .01); fling(1); if (sel.size) aim(); } else if (atHome && !sel.size) home(.01); return true; }
  function tick(dt) {
    T0 += dt; if (!size() || !L) return; fling(dt); ctl.update(dt); const s = one(); if (s && !fly && follow) { const p = s.inside ? s.slot : s.pos, k = Math.min(1, dt * 4), dx = (p[0] - ctl.target.x) * k, dz = (p[1] - ctl.target.z) * k; ctl.target.x += dx; ctl.target.z += dz; cam.position.x += dx; cam.position.z += dz; }
    if (full) trucks.forEach((t, i) => { if (t.g.visible) t.g.position.y = -.35 + Math.sin(T0 * 1.1 + i * 2) * .13; }); for (const d of D.values()) live(d, dt); place.tick(T0, dt, night); prints.material.uniforms.now.value = T0; turnNums(dt); sky.tick(full ? T0 : 0, cam.position);
    if (Math.abs(night - nightTo) > .001) { night += (nightTo - night) * Math.min(1, dt * 3); shN = 0; } hemi.intensity = .62 - night * .38; sun.intensity = 2.1 - night * 1.65; sun.color.set("#ffeccf").lerp(v3c.set("#7f9dff"), night); hemi.color.set("#fff1e0").lerp(v3c.set("#7c86e8"), night); back.intensity = .5 + night * .5; scene.environmentIntensity = 1 - night * .55;
    jewels(); K.detail(cam.position.distanceTo(ctl.target) > (full ? 48 : 30)); cam.updateMatrixWorld(); fr.setFromProjectionMatrix(m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); for (const d of D.values()) if (d.c) { const p = d.c.root.position; ball.center.set(p.x, p.y + 1.5, p.z); d.c.out = !fr.intersectsSphere(ball); d.c.root.visible = !d.c.hidden && !d.c.out; }
    scene.updateMatrixWorld(); K.flush(); if (shN++ % (full ? 2 : 5) === 0) ren.shadowMap.needsUpdate = true; ren.info.render.frame++; /* three marks instances as sent during the shadow pass and would skip them in the next picture */ ren.render(scene, cam); names(); if (sheet) sheet(dt);
  }
  /** every 2 seconds: tell how smooth it is; a slow computer gets fewer pixels first, then little movement */
  function speed(ms) { seenN++; if (ms - from < 2000) return; const f = Math.round(seenN / (ms - from) * 1000); seenN = 0; from = ms; if (ms < grace) return; cb.speed(f); slow = f < (full ? 22 : 9) ? slow + 1 : 0; if (slow > 1) { slow = 0; if (pr > .8) { pr = Math.max(.75, pr * .75); W = 1; } else if (full) cb.slow(); } }
  function frame(ms) { if (!cb.on()) { running = false; return; } requestAnimationFrame(frame); if (document.hidden) { from = last = ms; seenN = 0; return; } const busy = full || fly || ctl.autoRotate || ms < awake; if (ms - last < (full ? 14 : busy ? 28 : 62)) return; const dt = Math.min(.1, (ms - last) / 1000); last = ms; speed(ms); tick(dt); }
  function run() { if (running || !cb.on()) return; running = true; from = last = performance.now(); seenN = 0; grace = from + 4000; requestAnimationFrame(frame); }

  let follow = false; const aim = () => { const d = one(); if (!d) return; follow = true; const [x, z] = d.inside ? d.slot : d.pos; goTo({ x, y: d.inside ? 2 : (d.y || 0) + 1.1, z, d: d.inside ? 40 : W < 640 ? 32 : 26, el: clamp(elNow(), .35, .75) }, 1.2); };
  const PLACES = { in: ["in"], chg: ["chg"], low: ["low"], full: ["full", "del"], look: ["look"], del: ["del", "full"] };
  motion(false);
  return { set, legend, run, tick, motion,
    /** serials of the devices at one place of the office, piles included */
    who: (k) => [...D.values()].filter((d) => d.r.den && PLACES[k] && PLACES[k].includes(d.group)).map((d) => d.r.s),
    zone: (n) => { focus = n; mark(); }, names: (v) => { show = v; }, signs: (v) => { signsOn = v; wake(); }, words: (v) => { wordsOn = v; wake(); },
    select: (s) => { const was = one(); sel = new Set(s); const now = one(); if (now && now !== was) aim(); else if (!now && was) { follow = false; home(); } }, spot: (s) => { hot = s; }, find: (s) => { found = s; },
    /** the whole screen: the wheel zooms and a finger may drag in every direction */
    big: (v) => { ctl.enableZoom = v; cv.style.touchAction = v ? "none" : "pan-y"; }, stats: () => ({ ...ren.info.render, full, pr, zones: [...L.zones.keys()], hand: L.hand, D }) };
}
