/*! IDATA TOOLS · created by THANAWAT PHUTTARIT */
/*
 * Device history + lost-device alerts (docs/ideas/device-history.md).
 *
 * The bridge on one always-on computer (tools/adb-bridge.mjs with its token file) sends the state of every device once
 * a minute to /api/mon/report. This file compares it with the last state and writes only what changed.
 *
 *   mon_state  k='state' every device now (one row, overwritten) · 'cfg' alert settings · 'base' allowed apps per model
 *              'keys' the computers set up with the one-file installer: SHA-256 of their token, never the token
 *   mon_ev     what happened, per device (key = serial + time + kind: one written row each, no extra index)
 *   mon_snap   once a minute: which devices were connected + battery ("id:battery,...")
 *   mon_apps   the installed apps of each device, rewritten only when they change
 *
 * D1's free plan allows 100,000 written rows a day for the WHOLE account and then refuses every query, the login
 * included. So this file counts its own writes and stops keeping history (never the login) at DAY_ROWS.
 *
 * With the secrets SUPA_URL + SUPA_KEY set, events and snapshots go to Supabase (scripts/supabase-history.sql) and D1
 * keeps only the state. If Supabase is full or does not answer, they go to D1 as before; reading joins both places.
 */
import { tgApi, tgView } from "./telegram.js";
export const MON_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS mon_state(k TEXT PRIMARY KEY, v TEXT NOT NULL) WITHOUT ROWID`,
  `CREATE TABLE IF NOT EXISTS mon_ev(serial TEXT NOT NULL, at INTEGER NOT NULL, kind TEXT NOT NULL, v TEXT, PRIMARY KEY(serial, at, kind)) WITHOUT ROWID`,
  `CREATE TABLE IF NOT EXISTS mon_snap(at INTEGER PRIMARY KEY, n INTEGER, v TEXT)`,
  `CREATE TABLE IF NOT EXISTS mon_apps(serial TEXT PRIMARY KEY, model TEXT, at INTEGER, v TEXT NOT NULL) WITHOUT ROWID`
];
export const DAY_ROWS = 50000;      // rows this feature may write per day (UTC day, like the quota)
export const DEV_EVENTS = 150;      // events kept per device per day (a device jumping between two APs all day)
const SNAP_DAYS = 30, MIN = 60e3, HOUR = 3600e3, DAY = 86400e3;
const JOBS = ["install", "del", "lock", "unlock", "work"], JOB_MS = 30 * MIN;   // a page closed half way never says "done"
const OTHER_MS = 150e3;             // a second bridge is refused while the first one reported this recently
const WHYS = ["user", "re", "low", "hot", "off", "pc", "mdm", "key", "hang", "upd", "cut"];   // the answers of src/bootwhy.js
const ACTS = ["del", "ilout", "ilin", "lock", "unlock"];   // things done from a page that go into the history of the device
const SERIAL = /^[\w.:-]{1,64}$/, PKG = /^[A-Za-z][\w.]{1,150}$/, IPF = /^\d{1,3}(\.\d{1,3}){3}:\d{4,5}$/;

// [default, lowest, highest]
const CFG = { lost: [5, 2, 240], silent: [5, 2, 60], low: [15, 5, 50], hot: [45, 35, 60], full: [10, 3, 50], read: [30, 15, 120], keep: [30, 7, 30] };
const num = (v, lo, hi) => { const n = Math.round(Number(v)); return v !== null && v !== "" && Number.isFinite(n) && n >= lo && n <= hi ? n : null; };
export function cleanCfg(c) {
  const out = { app: !(c && c.app === false) };
  for (const [k, [d, lo, hi]] of Object.entries(CFG)) { const n = Math.round(Number(c && c[k])); out[k] = c && c[k] != null && Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; }
  return out;
}
const mac = (v) => { const x = String(v || "").toUpperCase(); return /^[0-9A-F]{2}(:[0-9A-F]{2}){5}$/.test(x) && x !== "02:00:00:00:00:00" ? x : null; };
const dayOf = (t) => Math.floor(t / DAY);

/**
 * Pure: last state + one report -> new state (st is changed in place) and the events to keep.
 * Device: i id, m model, up, t since when up/down, b battery, c charging, h °C, f free %, u boot time, a AP, r dBm,
 * e why it cannot be reached (ref/key/off, see the bridge), g app on screen, at last read, fl short drops in the last hour, w warnings on now, od apps outside the allowed list, ev [day, count]
 */
export function applyReport(st, body, cfg, now) {
  const evs = [], day = dayOf(now);
  st.d = st.d || {}; st.next = st.next || 1;
  if (!st.rows || st.rows[0] !== day) st.rows = [day, 0];
  // the computer's clock may be wrong: every time it sends is moved by the difference
  const skew = now - (Number(body.now) || now);
  const when = (v) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? Math.min(now, Math.max(now - DAY, Math.round(n + skew))) : now; };
  const add = (s, at, kind, v) => {
    const d = st.d[s];
    if (d) { if (!d.ev || d.ev[0] !== day) d.ev = [day, 0]; if (d.ev[1] >= DEV_EVENTS) return; d.ev[1]++; }
    evs.push([s, at, kind, v || {}]);
  };
  if (st.at && now - st.at > cfg.silent * MIN) add("", now, "gap", { ms: now - st.at });
  const seen = new Set();
  const turn = (s, d, up, at, x, y) => {
    if (!!d.up === up) return;
    at = Math.max(at, (d.t || 0) + 1);
    const ms = at - d.t;
    d.up = up ? 1 : 0; d.t = at;
    if (up) { if (ms <= cfg.lost * MIN) d.fl = [...(d.fl || []), at].slice(-30); add(s, at, "up", { ms, a: mac(x && x.a) || undefined, r: num(x && x.r, -127, 0) ?? undefined, e: d.e }); delete d.e; }
    else add(s, at, "down", { b: d.b, c: d.c, a: d.a, r: d.r ?? undefined, g: d.g || undefined, y: ["cut", "mute"].includes(y) ? y : undefined });
  };
  for (const x of (Array.isArray(body.d) ? body.d : []).slice(0, 500)) {
    const s = x && String(x.s || "");
    if (!s || !SERIAL.test(s) || seen.has(s)) continue;
    seen.add(s);
    let d = st.d[s];
    if (!d) { if (!x.up) continue; d = st.d[s] = { i: st.next++, up: 1, t: now, n: now }; add(s, now, "new", {}); }
    if (IPF.test(x.ip || "")) d.ip = x.ip;
    if (x.m) d.m = String(x.m).trim().slice(0, 40);
    for (const [t, u, y] of (Array.isArray(x.tr) ? x.tr : []).filter(Array.isArray).slice(-60)) {
      // our answer got lost on bad Wi-Fi: the computer sends the same drops again, and they must count once (q = the last one seen, its clock)
      const q = Number(t) || 0; if (q && d.q && q <= d.q && d.q - q < HOUR) continue;
      if (q) d.q = q;
      turn(s, d, !!u, when(t), x, y);
    }
    turn(s, d, !!x.up, now, x);
    if (!(Number(x.at) > 0) || when(x.at) <= (d.at || 0)) continue;       // no newer reading than the one kept
    d.at = when(x.at);
    const b = num(x.b, 0, 100), c = x.c === 1 || x.c === 0 ? x.c : null, a = mac(x.a), u = Number(x.u) > 0 ? Math.round(Number(x.u) + skew) : null;
    // up since: a jump of the boot time = the device was restarted
    if (u && d.u && u - d.u > MIN) add(s, Math.min(d.at, u), "boot", {});
    if (u) d.u = u;
    if (b != null) d.b = b;
    if (c != null) { if (d.c != null && d.c !== c) add(s, d.at, c ? "chg" : "unchg", { b: d.b }); d.c = c; }
    if (a) { if (d.a && d.a !== a) add(s, when(x.aT || x.at), "ap", { a: d.a, b: a }); d.a = a; d.r = num(x.r, -127, 0); }
    const h = num(x.h, -20, 120), f = num(x.f, 0, 100);
    if (h != null) d.h = h;
    if (f != null) d.f = f;
    d.g = PKG.test(x.g || "") ? x.g : null;
    // warnings: written once when they start, over again only after the value has clearly recovered
    const w = d.w = d.w || {};
    const warn = (k, on, off, v) => { if (!w[k] && on) { w[k] = 1; add(s, d.at, k, v); } else if (w[k] && off) delete w[k]; };
    if (d.b != null) warn("low", d.b < cfg.low && !d.c, d.c === 1 || d.b >= cfg.low + 5, { b: d.b });
    if (d.h != null) warn("hot", d.h >= cfg.hot, d.h <= cfg.hot - 3, { h: d.h });
    if (d.f != null) warn("full", d.f < cfg.full, d.f >= cfg.full + 3, { f: d.f });
  }
  const far = new Map((Array.isArray(body.x) ? body.x : []).slice(0, 500).filter(Array.isArray));
  // the report is the whole truth: a device it does not name is not connected
  for (const [s, d] of Object.entries(st.d)) {
    if (!seen.has(s)) turn(s, d, false, now);
    if (!d.up && ["ref", "key", "off"].includes(far.get(s))) d.e = far.get(s);
    d.fl = (d.fl || []).filter((t) => now - t < HOUR);
  }
  st.at = now;
  return evs;
}
/** apps outside the allowed list, per device: { serial: [pkg] }; a newly found one becomes an event */
export function applyOdd(st, odd, now) {
  const evs = [];
  for (const [s, list] of Object.entries(odd)) {
    const d = st.d[s]; if (!d) continue;
    const fresh = list.filter((p) => !(d.od || []).includes(p));
    if (fresh.length) evs.push([s, now, "app", { p: fresh.slice(0, 20) }]);
    d.od = list.slice(0, 40);
  }
  return evs;
}
/** ok · flap (dropped a short time) · lost (longer than the limit) · unk (the bridge itself is silent: nothing is known) */
export function statusOf(d, cfg, now, silent) {
  if (silent) return "unk";
  if (!d.up) return now - d.t > cfg.lost * MIN ? "lost" : "flap";
  return (d.fl || []).some((t) => now - t < HOUR) ? "flap" : "ok";
}

/* ---------- database ---------- */
const parse = (t, def) => { try { return JSON.parse(t) || def; } catch (e) { return def; } };
async function loadAll(env) {
  const m = new Map(((await env.DB.prepare("SELECT k, v FROM mon_state").all()).results || []).map((r) => [r.k, r.v]));
  const base = parse(m.get("base"), {});
  const jobs = [...m].filter(([k]) => k.startsWith("job:")).map(([k, v]) => ({ s: k.slice(4), ...parse(v, {}) }));
  return { jobs, tg: parse(m.get("tg"), {}), tgh: parse(m.get("tgh"), {}), main: parse(m.get("main"), ""), st: parse(m.get("state"), { d: {} }), cfg: cleanCfg(parse(m.get("cfg"), {})), base: { v: base.v || 0, m: base.m || {}, allow: base.allow || [] } };
}
const put = (env, k, v) => env.DB.prepare("INSERT INTO mon_state(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(k, JSON.stringify(v));
/** the comparison runs inside the database: 150 long lists are too much for the Worker's 10 ms */
async function oddApps(env, base, serials, models) {
  const out = {};
  for (const m of new Set(models)) {
    const ss = serials.filter((x) => x[1] === m).map((x) => x[0]);
    for (const s of ss) out[s] = [];
    const B = base.m[m];
    if (!B || !ss.length) continue;     // no list yet for this model: nothing counts as strange
    const q = await env.DB.prepare(`SELECT a.serial s, j.value p FROM mon_apps a, json_each(a.v) j WHERE a.serial IN (SELECT value FROM json_each(?1)) AND j.value NOT IN (SELECT value FROM json_each(?2)) LIMIT 5000`)
      .bind(JSON.stringify(ss), JSON.stringify([...B.pk, ...base.allow])).all();
    for (const r of q.results || []) out[r.s].push(r.p);
  }
  return out;
}

const eq = async (a, b) => {
  const h = async (s) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
  const [x, y] = await Promise.all([h(a), h(b)]);
  let d = 0; for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i];
  return d === 0;
};

/* ---------- Supabase ---------- */
export const SUPA_CAP = 400;        // MB, the same number as in scripts/supabase-history.sql
const RETRY = { err: 5 * MIN, full: HOUR };
/** null = not set up, { bad } = the values cannot be right */
function supaOf(env) {
  const url = String(env.SUPA_URL || "").trim().replace(/\/(rest\/v1)?\/*$/, ""), key = String(env.SUPA_KEY || "").trim();
  if (!url && !key) return null;
  return /^(https:\/\/[a-z0-9-]+\.supabase\.co|http:\/\/localhost:\d+)$/.test(url) && /^[\w.-]{20,}$/.test(key) && !key.startsWith("sb_publishable_") ? { url, key } : { bad: true };
}
async function rpc(S, fn, p) {
  if (S.bad) throw new Error("bad settings");
  const r = await fetch(S.url + "/rest/v1/rpc/" + fn, { method: "POST", signal: AbortSignal.timeout(6000), body: JSON.stringify({ p }),
    // the new sb_secret_ keys are not JWTs and may only stand in apikey; the old service_role key needs both
    headers: { "content-type": "application/json", apikey: S.key, ...(S.key.startsWith("eyJ") ? { authorization: "Bearer " + S.key } : {}) } });
  if (!r.ok) { await r.body?.cancel(); throw new Error("HTTP " + r.status); }
  return r.json();
}
/* the installer's tokens: made here, handed out once inside the file, kept only as a hash, one per computer */
const KEYS = 5, KEYFORM = /^idb_[\w-]{43}$/;
const hex = async (s) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map((x) => x.toString(16).padStart(2, "0")).join("");
const loadKeys = async (env) => parse((await env.DB.prepare("SELECT v FROM mon_state WHERE k='keys'").first() || {}).v, []);
const DIAG = ["down", "up", "boot", "gap"];
const wifiDevs = async (env) => (await env.DB.prepare("SELECT wifi_addr a, serial s, name n, model m, last_seen t FROM devices WHERE wifi_addr IS NOT NULL LIMIT 1000").all()).results || [];
const wifiAddrs = async (env) => (await wifiDevs(env)).map((r) => [r.a, r.s]);
/** POST /api/mon/report. The token is the Worker secret MON_TOKEN or one from the installer; one of the wrong shape costs no database work. */
export async function monReport(req, env, body, json, now = Date.now()) {
  const want = String(env.MON_TOKEN || "").trim(), got = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  let pc = "token";      // which computer: its installer's key, or the one set up by hand with the Worker secret
  if (KEYFORM.test(got)) {
    const h = await hex(got); pc = h.slice(0, 12);
    if (!(await loadKeys(env)).some((k) => k.h === h)) return json({ error: "token นี้ถูกยกเลิกแล้ว โหลดตัวติดตั้งใหม่จากเว็บ" }, 401);
  } else if (want.length < 24 || !got || !(await eq(got, want))) return json({ error: "token ไม่ตรง" }, 401);
  const { st, cfg, base, main } = await loadAll(env);
  const id = String(body.id || "").slice(0, 40);
  // one computer at a time. The others stand by (they get the addresses, so they are ready) and one of them goes on when the
  // working one falls silent; the one the owner chose as the main computer takes the work back as soon as it reaches a device
  if (st.by && id !== st.by && now - (st.at || 0) < OTHER_MS && !(pc === main && st.pc !== main && Array.isArray(body.d) && body.d.some((x) => x && x.up)))
    return json({ error: "มีตัวกลางอีกเครื่องส่งข้อมูลอยู่", addrs: await wifiAddrs(env) }, 409);
  st.by = id; st.pc = pc;
  // taken out of the wireless list by the owner: not watched, until it is added again (its address is back, see below)
  const off = st.off || {}, keepIn = (l, f) => (Array.isArray(l) ? l.filter((x) => x && !off[f(x)]) : l);
  if (Object.keys(off).length) body = { ...body, d: keepIn(body.d, (x) => x.s), x: keepIn(body.x, (x) => x[0]) };
  const evs = applyReport(st, body, cfg, now);
  let used = 1;
  // app lists: only the ones that changed are sent, a few per report
  const lists = (Array.isArray(body.pk) ? body.pk : []).slice(0, 12).filter((x) => x && st.d[x.s] && Array.isArray(x.pk) && x.pk.length)
    .map((x) => [x.s, st.d[x.s].m || "", JSON.stringify([...new Set(x.pk.filter((p) => PKG.test(p)))].sort().slice(0, 1500))]);
  const room = () => st.rows[1] + used < DAY_ROWS;
  const took = [];
  if (lists.length && room()) {
    await env.DB.batch(lists.map(([s, m, v]) => env.DB.prepare("INSERT INTO mon_apps(serial,model,at,v) VALUES(?,?,?,?) ON CONFLICT(serial) DO UPDATE SET model=excluded.model, at=excluded.at, v=excluded.v").bind(s, m, now, v)));
    used += lists.length; took.push(...lists.map((x) => x[0]));
  }
  // the allowed list was changed: every device is compared again; otherwise only those that sent a new list
  const redo = st.bv !== base.v ? Object.entries(st.d).map(([s, d]) => [s, d.m || ""]) : lists.map(([s, m]) => [s, m]);
  if (redo.length) evs.push(...applyOdd(st, await oddApps(env, base, redo, redo.map((x) => x[1])), now));
  st.bv = base.v;
  const day = dayOf(now);
  if (st.purged !== day && room()) {     // once a day: drop what is older than the settings say
    const r = await env.DB.batch([
      env.DB.prepare("DELETE FROM mon_ev WHERE serial IN (SELECT value FROM json_each(?)) AND at<?").bind(JSON.stringify(["", ...Object.keys(st.d)]), now - cfg.keep * DAY),
      env.DB.prepare("DELETE FROM mon_snap WHERE at<?").bind(now - Math.min(SNAP_DAYS, cfg.keep) * DAY)]);
    used += r.reduce((a, x) => a + (x.meta.changes || 0), 0);
    st.purged = day;
  }
  const up = Object.values(st.d).filter((d) => d.up), snap = [Math.floor(now / MIN) * MIN, up.length, up.map((d) => d.i + ":" + (d.b ?? "")).join(",")];
  // Supabase first; after a failure it is left alone for a while and D1 takes over
  const S = supaOf(env), q = [];
  let kept = false;
  if (!S) delete st.sb;
  else if (!st.sb || !st.sb.until || now >= st.sb.until) {
    const mb = st.sb ? st.sb.mb : undefined;
    try {
      const a = await rpc(S, "mon_add", { evs, snap, keep: cfg.keep });
      kept = a.ok === true;
      st.sb = kept ? { mb: a.mb } : { mb: a.mb ?? mb, why: a.full ? "full" : "err", until: now + (a.full ? RETRY.full : RETRY.err) };
    } catch (e) { st.sb = { mb, why: S.bad ? "bad" : "err", msg: String(e.message).slice(0, 60), until: S.bad ? now : now + RETRY.err }; }
  }
  const keep = (l) => { if (l.length) { q.push(env.DB.prepare("INSERT OR IGNORE INTO mon_ev(serial,at,kind,v) SELECT value->>0, value->>1, value->>2, value->>3 FROM json_each(?)").bind(JSON.stringify(l))); used += l.length; } };
  // the drops are kept here as well: the "why do they drop" page needs every device at once (Supabase answers one at a time)
  if (kept) { st.full = 0; if (room()) keep(evs.filter((e) => DIAG.includes(e[2]))); }
  else if (room()) {
    keep(evs);
    q.push(env.DB.prepare("INSERT OR IGNORE INTO mon_snap(at,n,v) VALUES(?,?,?)").bind(...snap));
    used++;
    st.full = 0;
  } else st.full = day;
  st.rows[1] += used;
  // in the wireless system, but this watcher has never reached it: it would be missing from every list, so it is named as gone
  const wd = await wifiDevs(env), far = new Map((Array.isArray(body.x) ? body.x : []).slice(0, 500).filter(Array.isArray));
  st.miss = wd.filter((r) => !st.d[r.s]).slice(0, 300).map((r) => { const e = far.get(r.s); return { s: r.s, n: r.n || "", m: r.m || "", t: r.t || now, e: ["ref", "key", "off"].includes(e) ? e : "" }; });
  for (const r of wd) if (off[r.s]) delete off[r.s];
  await env.DB.batch([...q, put(env, "state", st)]);
  // devices added to the wireless system on any computer
  return json({ ok: true, read: cfg.read, took, addrs: wd.map((r) => [r.a, r.s]) });
}

/** everything under /api/mon for logged-in people; null = not one of these */
export async function monApi(env, url, m, body, who, json, bad, logAct, now = Date.now()) {
  const p = url.pathname;
  if (p === "/api/mon" && m === "GET") {
    const { st, cfg, base, jobs, tg, tgh } = await loadAll(env);
    const quiet = st.at ? now - st.at : 0, silent = !st.at || quiet > cfg.silent * MIN;
    return json({ now, at: st.at || 0, silent, quiet, cfg, ready: String(env.MON_TOKEN || "").trim().length >= 24, full: st.full === dayOf(now),
      store: supaOf(env) ? { on: true, why: st.sb ? st.sb.why || "" : "", msg: st.sb && st.sb.msg || "", mb: st.sb ? st.sb.mb ?? null : null, cap: SUPA_CAP } : { on: false },
      base: Object.fromEntries(Object.entries(base.m).map(([k, v]) => [k, { at: v.at, by: v.by, n: v.pk.length }])), pending: st.bv !== undefined && st.bv !== base.v,
      ...(who.owner ? { tg: tgView(env, tg, tgh) } : {}), jobs: jobs.filter((j) => now - j.at < JOB_MS),
      devs: Object.entries(st.d).map(([s, d]) => ({ s, m: d.m || "", st: statusOf(d, cfg, now, silent), up: d.up, t: d.t, b: d.b ?? null, c: d.c ?? null, h: d.h ?? null, f: d.f ?? null, u: d.u ?? null, n: d.n || 0, ip: d.ip || "", a: d.a || null, r: d.r ?? null, g: d.g || null, e: d.up ? "" : d.e || "",
        at: d.at || 0, fl: (d.fl || []).filter((t) => now - t < HOUR).length, w: Object.keys(d.w || {}), od: cfg.app ? d.od || [] : [], cap: !!d.ev && d.ev[0] === dayOf(now) && d.ev[1] >= DEV_EVENTS }))
        .concat((st.miss || []).filter((x) => !st.d[x.s]).map((x) => ({ s: x.s, nm: x.n, m: x.m, st: silent ? "unk" : now - x.t > cfg.lost * MIN ? "lost" : "flap", up: 0, t: x.t, e: x.e, b: null, c: null, h: null, f: null, u: null, n: 0, ip: "", a: null, r: null, g: null, at: 0, fl: 0, w: [], od: [], cap: false }))) });
  }
  if (p === "/api/mon/hist" && m === "GET") {
    const before = Number(url.searchParams.get("before")) || now + DAY, since = Number(url.searchParams.get("since")) || 0;
    const serial = url.searchParams.get("serial") || "", S = supaOf(env);
    let miss = false;
    const [r, far] = await Promise.all([
      env.DB.prepare("SELECT at, kind, v FROM mon_ev WHERE serial=? AND at<? AND at>=? ORDER BY at DESC LIMIT 200").bind(serial, before, since).all(),
      S ? rpc(S, "mon_hist", { serial, before, since }).catch(() => { miss = true; return []; }) : []]);
    // the same event can be in both places (Supabase kept it but its answer was lost)
    const all = new Map([...(r.results || []).map((x) => ({ at: x.at, k: x.kind, v: parse(x.v, {}) })), ...far].map((x) => [x.at + x.k, x]));
    return json({ l: [...all.values()].sort((a, b) => b.at - a.at).slice(0, 200), miss });
  }
  if (p === "/api/mon/apps" && m === "GET") {
    const model = url.searchParams.get("model") || "";
    const { base } = await loadAll(env);
    const n = await env.DB.prepare("SELECT COUNT(*) n FROM mon_apps WHERE model=?").bind(model).first();
    const r = await env.DB.prepare("SELECT j.value p, COUNT(*) n, CASE WHEN COUNT(*)<=3 THEN group_concat(a.serial) END s FROM mon_apps a, json_each(a.v) j WHERE a.model=? GROUP BY j.value ORDER BY n, p LIMIT 2000").bind(model).all();
    return json({ total: n.n, apps: r.results || [], base: base.m[model] ? base.m[model].pk : null, allow: base.allow });
  }
  if (p === "/api/mon/job" && m === "POST") {
    // what a page is doing to a device right now (the status centre shows it as a symbol): written at the start and at the end
    const s = String(body.serial || ""), k = String(body.kind || "");
    if (!SERIAL.test(s) || (k && !JOBS.includes(k))) return bad("ข้อมูลไม่ถูกต้อง");
    await (k ? put(env, "job:" + s, { k, at: now, by: who.name }) : env.DB.prepare("DELETE FROM mon_state WHERE k=?").bind("job:" + s)).run();
    return json({ ok: true });
  }
  if (p === "/api/mon/pwr" && m === "POST") {
    // long presses on the power button, as the device noted them (src/pwrlive.js). Every computer that is connected may send the same one: kept once
    // off = switched off ("user") or restarted ("re") in its menu, also as the device noted it. why = what Android said about it when it was back on
    const fine = (t) => Number.isInteger(t) && t > now - 30 * DAY && t < now + 5 * MIN, ins = "INSERT OR IGNORE INTO mon_ev(serial,at,kind,v) ";
    const s = String(body.serial || ""), l = (Array.isArray(body.at) ? body.at : []).slice(0, 60).map(Number).filter(fine);
    const off = (Array.isArray(body.off) ? body.off : []).slice(0, 60).filter((x) => Array.isArray(x) && fine(x[0]) && ["user", "re"].includes(x[1])), w = body.why && fine(body.why.at) && WHYS.includes(body.why.r) ? body.why : null;
    if (!SERIAL.test(s)) return bad("ข้อมูลไม่ถูกต้อง");
    const q = [];
    if (l.length) q.push(env.DB.prepare(ins + "SELECT ?, value, 'pwr', '{}' FROM json_each(?)").bind(s, JSON.stringify(l)));
    if (off.length) q.push(env.DB.prepare(ins + "SELECT ?, value->>0, 'shut', json_object('r', value->>1) FROM json_each(?)").bind(s, JSON.stringify(off)));
    // the time of a start is worked out by each computer, a little different every time: one start is kept once
    if (w) q.push(env.DB.prepare(ins + "SELECT ?1, ?2, 'why', ?3 WHERE NOT EXISTS(SELECT 1 FROM mon_ev WHERE serial=?1 AND kind='why' AND at BETWEEN ?2-180000 AND ?2+180000)").bind(s, w.at, JSON.stringify({ r: w.r })));
    if (q.length) await env.DB.batch([env.DB.prepare("DELETE FROM mon_ev WHERE serial=? AND kind IN ('pwr','shut','why') AND at<?").bind(s, now - 30 * DAY), ...q]);
    return json({ ok: true, n: l.length });
  }
  if (p === "/api/mon/act" && m === "POST") {
    // what was done to a device from a page (files deleted, in or out of iLauncher, locked): one line in its history, with who did it
    const s = String(body.serial || ""), k = String(body.kind || ""), n = Number(body.n);
    if (!SERIAL.test(s) || !ACTS.includes(k)) return bad("ข้อมูลไม่ถูกต้อง");
    const v = { by: who.name, ...(k === "del" && Number.isInteger(n) && n > 0 ? { n: Math.min(n, 1e7) } : {}) };
    await env.DB.batch([env.DB.prepare("DELETE FROM mon_ev WHERE serial=? AND kind=? AND at<?").bind(s, k, now - 30 * DAY),
      env.DB.prepare("INSERT OR IGNORE INTO mon_ev(serial,at,kind,v) VALUES(?,?,?,?)").bind(s, now, k, JSON.stringify(v))]);
    return json({ ok: true });
  }
  if (!p.startsWith("/api/mon")) return null;
  if (!who.owner) return bad("เฉพาะเจ้าของเท่านั้น", 403);
  if (p === "/api/mon/diag" && m === "GET") {
    const { st } = await loadAll(env);
    const r = await env.DB.prepare("SELECT serial s, at, kind k, v FROM mon_ev WHERE serial IN (SELECT value FROM json_each(?)) AND at>=? AND kind IN ('down','up','boot','gap') ORDER BY at DESC LIMIT 6000")
      .bind(JSON.stringify(["", ...Object.keys(st.d)]), now - 7 * DAY).all();
    return json({ now, l: (r.results || []).map((x) => ({ ...x, v: parse(x.v, {}) })) });
  }
  if (p === "/api/mon/key" && m === "GET") {
    const [keys, { st, main }] = await Promise.all([loadKeys(env), loadAll(env)]), l = keys.map((k) => ({ id: k.h.slice(0, 12), at: k.at, by: k.by, name: k.name }));
    if (st.pc === "token" || main === "token") l.push({ id: "token", at: 0, by: "", name: "คอมที่ตั้งเอง (ไฟล์ token)" });
    return json(l.map((k) => ({ ...k, main: k.id === main, on: k.id === st.pc && now - (st.at || 0) < OTHER_MS })));
  }
  if (p === "/api/mon/main" && m === "POST") {
    const id = String(body.id || ""), k = (await loadKeys(env)).find((x) => x.h.slice(0, 12) === id);
    if (!k && id !== "token") return bad("ไม่พบ", 404);
    await put(env, "main", id).run(); await logAct("ตั้งคอมหลัก · " + (k ? k.name : "คอมที่ตั้งเอง"));
    return json({ ok: true });
  }
  if (p === "/api/mon/key" && m === "POST") {
    const keys = await loadKeys(env), name = String(body.name || "").trim().slice(0, 40) || "คอม";
    if (keys.length >= KEYS) return bad(`มีครบ ${KEYS} เครื่องแล้ว ยกเลิกเครื่องที่ไม่ใช้ก่อน`);
    const token = "idb_" + btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");
    keys.push({ h: await hex(token), at: now, by: who.name, name });
    await put(env, "keys", keys).run(); await logAct("โหลดตัวติดตั้งตัวกลาง · " + name);
    return json({ token });
  }
  if (p === "/api/mon/key" && m === "DELETE") {
    const id = url.searchParams.get("id") || "", keys = await loadKeys(env), k = keys.find((x) => x.h.slice(0, 12) === id);
    if (!k) return bad("ไม่พบ", 404);
    await put(env, "keys", keys.filter((x) => x !== k)).run(); await logAct("ยกเลิกตัวกลาง · " + k.name);
    return json({ ok: true });
  }
  if (/^\/api\/mon\/tg(\/|$)/.test(p) && m === "POST") return tgApi(env, url, body, json, bad, logAct, now);
  if (p === "/api/mon/cfg" && m === "POST") {
    const cfg = cleanCfg(body); await put(env, "cfg", cfg).run(); await logAct("ตั้งค่าเตือนเครื่องหาย"); return json({ ok: true, cfg });
  }
  if (["/api/mon/base", "/api/mon/allow", "/api/mon/ban"].includes(p) && m === "POST") {
    const { base } = await loadAll(env), op = p.slice(9);
    if (op === "base") {
      // exactly the apps the owner looked at and left ticked, so one that turned up meanwhile is not let in unseen
      const model = String(body.model || "").slice(0, 40), pk = [...new Set((Array.isArray(body.pk) ? body.pk : []).filter((x) => PKG.test(x)))].slice(0, 2000);
      if (!model || !pk.length) return bad("ไม่มีรายการแอป");
      base.m[model] = { at: now, by: who.name, pk };
      await logAct(`ล็อกรายการแอปอนุญาต · ${model} ${pk.length} แอป`);
    } else {
      const g = String(body.pkg || ""); if (!PKG.test(g)) return bad("ชื่อแอปไม่ถูกต้อง");
      base.allow = base.allow.filter((x) => x !== g);
      if (op === "allow") base.allow.push(g); else for (const B of Object.values(base.m)) B.pk = B.pk.filter((x) => x !== g);
      await logAct((op === "allow" ? "อนุญาตแอป · " : "ห้ามแอป · ") + g);
    }
    base.v++;
    await put(env, "base", base).run();
    return json({ ok: true });
  }
  if (p === "/api/mon" && m === "DELETE") {
    // a device that is no longer used: only one that is not connected (a connected one would come straight back)
    const s = url.searchParams.get("serial") || "", { st } = await loadAll(env);
    if (url.searchParams.get("keep")) {      // only out of the wireless list: its history stays, adding it again brings it back
      if (!(await env.DB.prepare("SELECT 1 x FROM devices WHERE serial=?").bind(s).first())) return bad("ไม่พบเครื่อง", 404);
      delete st.d[s]; st.miss = (st.miss || []).filter((x) => x.s !== s); st.off = { ...(st.off || {}), [s]: now };
      // wifi_at = now: a computer that still has the old address cannot put it back
      await env.DB.batch([env.DB.prepare("UPDATE devices SET wifi_addr=NULL, wifi_at=? WHERE serial=?").bind(now, s), put(env, "state", st)]);
      await logAct("เอาออกจากระบบไร้สาย · " + s);
      return json({ ok: true });
    }
    if (!st.d[s] && !(st.miss || []).some((x) => x.s === s)) return bad("ไม่พบเครื่อง", 404);
    if (st.d[s] && st.d[s].up) return bad("เครื่องนี้ยังต่ออยู่ ลบออกไม่ได้");
    const S = supaOf(env);
    if (S) try { await rpc(S, "mon_drop", { serial: s }); } catch (e) { return bad("ติดต่อ Supabase ไม่ได้ ยังไม่ได้ลบ ลองใหม่อีกครั้ง", 502); }
    delete st.d[s]; st.miss = (st.miss || []).filter((x) => x.s !== s);
    // out of the wireless system too, or it would be named as gone again; connecting it once puts it back
    await env.DB.batch([env.DB.prepare("UPDATE devices SET wifi_addr=NULL WHERE serial=?").bind(s), put(env, "state", st), env.DB.prepare("DELETE FROM mon_ev WHERE serial=?").bind(s), env.DB.prepare("DELETE FROM mon_apps WHERE serial=?").bind(s)]);
    await logAct("เลิกเฝ้าเครื่อง · " + s);
    return json({ ok: true });
  }
  return bad("ไม่พบ", 404);
}
