// Where the device history is kept (worker/monitor.js): Supabase first, D1 when it is full or silent, both joined on reading.
// D1 = node's sqlite, Supabase = a small fake. With PGDB=<database> the fake runs scripts/supabase-history.sql for real
// through psql (needs the roles anon, authenticated, service_role). Run: node test/store-test.mjs
import http from "node:http";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import { MON_SCHEMA, monReport, monApi } from "../worker/monitor.js";

let fails = 0;
const ok = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) fails++; };
const db = new DatabaseSync(":memory:"); MON_SCHEMA.forEach((q) => db.exec(q));
db.exec("CREATE TABLE devices (serial TEXT, wifi_addr TEXT, name TEXT, model TEXT, last_seen INTEGER)");
const prepare = (sql) => { const mk = (a) => ({ bind: (...b) => mk(b),
  all: async () => ({ results: db.prepare(sql).all(...a) }), first: async () => db.prepare(sql).get(...a) || null,
  run: async () => ({ meta: { changes: db.prepare(sql).run(...a).changes } }) }); return mk([]); };
const DB = { prepare, batch: (l) => Promise.all(l.map((s) => s.run())) };
// the drops are kept in D1 always (the page "why do they drop"); everything else only when Supabase cannot take it
const nOwn = () => db.prepare("SELECT (SELECT COUNT(*) FROM mon_ev WHERE kind NOT IN ('down','up','boot','gap')) + (SELECT COUNT(*) FROM mon_snap) n").get().n;
const nD1 = () => db.prepare("SELECT (SELECT COUNT(*) FROM mon_ev) + (SELECT COUNT(*) FROM mon_snap) n").get().n;

const KEY = "sb_secret_" + "k".repeat(30), PG = process.env.PGDB;
let mode = "ok", calls = 0;
const evs = new Map(), auth = [];
const sql = (q) => execFileSync("psql", ["-X", "-q", "-At", "-v", "ON_ERROR_STOP=1", "-d", PG], { input: q, encoding: "utf8", stdio: "pipe" }).trim();
const run = (fn, p) => {
  if (PG) return JSON.parse(sql(`set role service_role; select public.${fn}($j$${JSON.stringify(p)}$j$::jsonb);`));
  if (fn === "mon_add") { for (const [s, at, k, v] of p.evs) evs.set(s + "|" + at + "|" + k, { s, at, k, v }); return { ok: true, mb: 41 }; }
  if (fn === "mon_drop") { for (const [i, e] of evs) if (e.s === p.serial) evs.delete(i); return { ok: true }; }
  return [...evs.values()].filter((e) => e.s === p.serial && e.at < p.before && e.at >= p.since).sort((a, b) => b.at - a.at).slice(0, 200).map(({ at, k, v }) => ({ at, k, v }));
};
const srv = http.createServer((q, r) => { let b = ""; q.on("data", (c) => (b += c)); q.on("end", () => {
  calls++; auth.push([q.headers.apikey, q.headers.authorization]);
  const fn = q.url.split("/").pop(), out = (c, j) => { r.writeHead(c, { "content-type": "application/json" }); r.end(JSON.stringify(j)); };
  if (mode === "down") return out(503, {});
  if (mode === "full" && fn === "mon_add") return out(200, { ok: false, full: true, mb: 401 });
  const a = run(fn, JSON.parse(b).p);
  if (mode === "lost" && fn === "mon_add") return out(504, {});      // it was kept, but the answer never arrived
  out(200, a);
}); });
await new Promise((r) => srv.listen(0, "localhost", r));

const TOK = "t".repeat(30), env = { DB, MON_TOKEN: TOK, SUPA_URL: `http://localhost:${srv.address().port}/rest/v1/`, SUPA_KEY: KEY };
const json = (j, status = 200) => ({ j, status }), bad = (e, status = 400) => ({ j: { error: e }, status });
let now = Date.now() - 20 * 3600e3, ch = 0;
const send = (up = true) => { now += 60e3; ch ^= 1; return monReport({ headers: new Headers({ authorization: "Bearer " + TOK }) }, env, { id: "a", now, d: [{ s: "D1", m: "K3S", up: up ? 1 : 0, b: 50, c: ch, at: now }] }, json, now); };
const api = (path, m = "GET") => monApi(env, new URL("http://x" + path), m, {}, { owner: true, name: "o" }, json, bad, async () => {}, now);
const hist = async () => (await api("/api/mon/hist?serial=D1")).j, store = async () => (await api("/api/mon")).j.store;

await send(); await send(); await send();
let h = await hist(), st = await store();
ok(h.l.length === 3 && h.l[2].k === "new" && h.l[0].v.b === 50 && !h.miss && nD1() === 0, "history goes to Supabase and none of it to D1");
ok(st.on && !st.why && st.mb > 0 && st.cap === 400, "the page is told how much space is used");
ok(auth.every((a) => a[0] === KEY && !a[1]), "a new-style key is sent only as apikey");

mode = "down"; const c0 = calls;
await send(); await send();
ok(calls === c0 + 1 && nD1() === 4 && (await store()).why === "err", "Supabase silent: D1 takes over, and it is not asked again every minute");
h = await hist(); ok(h.miss && h.l.length === 2, "reading while it is silent: what D1 has, marked as incomplete");
ok((await send(false)).status === 200 && (await api("/api/mon?serial=D1", "DELETE")).status === 502 && (await hist()).l.length === 4, "a device is not dropped while half of its history cannot be deleted");
mode = "ok"; now += 5 * 60e3; const d1 = nOwn();
await send(); h = await hist();
ok(nOwn() === d1 && !(await store()).why && !h.miss && h.l.length >= 7 && h.l.every((e, i) => !i || h.l[i - 1].at >= e.at), "back again: Supabase carries on by itself, both places are read as one list");

mode = "lost"; await send(); const n = (await hist()).l;
ok(n.length === h.l.length + 1 && n.length === new Set(n.map((e) => e.at + e.k)).size, "kept in both places because the answer was lost: shown once");
mode = "full"; now += 6 * 60e3; const d2 = nD1(); await send();
st = await store(); ok(st.why === "full" && st.mb === 401 && nD1() > d2, "Supabase at the limit: D1 takes over");
mode = "ok"; now += 10 * 60e3; const c1 = calls; await send(); ok(calls === c1, "a full one is asked once an hour");
now += 61 * 60e3; const d3 = nOwn(); await send(); ok(nOwn() === d3 && !(await store()).why, "space again: back to Supabase");
await send(false); const dg = (await api("/api/mon/diag")).j.l;
ok(dg.some((e) => e.s === "D1" && e.k === "down" && e.v.b === 50) && dg.some((e) => e.k === "gap") && dg.every((e) => ["down", "up", "boot", "gap"].includes(e.k)) && !(await store()).why, "drops can be read for every device at once although Supabase keeps the history");
ok((await api("/api/mon?serial=D1", "DELETE")).status === 200 && (await hist()).l.length === 0, "dropping a device clears both places");

const good = env.SUPA_KEY; env.SUPA_KEY = "sb_publishable_" + "k".repeat(30);
const c2 = calls, d4 = nD1(); await send(); ok(calls === c2 && nD1() > d4 && (await store()).why === "bad", "the public key by mistake: not used, said on the page, history kept in D1");
env.SUPA_KEY = good; await send(); ok(!(await store()).why, "corrected: works on the next report");
delete env.SUPA_URL; delete env.SUPA_KEY; const d5 = nD1(); await send(); ok(nD1() > d5 && !(await store()).on, "without the secrets everything stays in D1 as before");

if (PG) {
  const deny = (role, q) => { try { sql(`set role ${role}; ${q}`); return false; } catch (e) { return /permission denied/.test(e.stderr); } };
  ok(["anon", "authenticated"].every((r) => ["mon_add", "mon_hist", "mon_drop"].every((f) => deny(r, `select public.${f}('{}')`)) && deny(r, "select * from mon.ev")), "SQL: the public roles can call and read nothing");
  const T = Math.floor(Date.now() / 86400e3);
  for (const d of [T - 31, T - 30]) sql(`create table mon.ev_${d} partition of mon.ev for values from (${d * 86400e3}) to (${(d + 1) * 86400e3}); insert into mon.ev values('OLD',${d * 86400e3 + 5},'x','{}');`);
  run("mon_add", { evs: [["OLD", (T - 40) * 86400e3, "x", {}]], snap: null, keep: 30 });
  ok(sql("select string_agg(at::text,',') from mon.ev where serial='OLD'") === String((T - 30) * 86400e3 + 5), "SQL: only days older than the limit go; an impossible time is ignored");
  sql(readFileSync("scripts/supabase-history.sql", "utf8"));
  ok(sql("select count(*) from mon.ev where serial='OLD'") === "1", "SQL: running the script again keeps the data");
}
srv.close();
console.log(fails ? fails + " FAILED" : "all passed");
process.exit(fails ? 1 : 0);
