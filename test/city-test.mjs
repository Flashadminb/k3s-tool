// What is sent to the BPL city (worker/city.js) with a small fake city and node's sqlite. Run: node test/city-test.mjs
import http from "node:http";
import { DatabaseSync } from "node:sqlite";
import { MON_SCHEMA, cleanCfg } from "../worker/monitor.js";
import { cityTick, cityPack, cityOf } from "../worker/city.js";
let fails = 0; const ok = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) fails++; };
const db = new DatabaseSync(":memory:"); MON_SCHEMA.forEach((q) => db.exec(q));
db.exec("CREATE TABLE devices (serial TEXT, name TEXT); CREATE TABLE settings (k TEXT, v TEXT); INSERT INTO devices VALUES('SER0000001','PACK 01')");
let writes = 0;
const prepare = (sql) => { const mk = (a) => ({ bind: (...b) => mk(b), all: async () => ({ results: db.prepare(sql).all(...a) }), first: async () => db.prepare(sql).get(...a) || null, run: async () => { writes++; } }); return mk([]); };
const put = (k, v) => db.prepare("INSERT INTO mon_state VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").run(k, JSON.stringify(v));
const M = 60e3, now = Date.now(), MAC = "AA:00:00:00:00:10", KEY = "k".repeat(40);
const map = { zones: [{ n: 7, name: "Pack" }, { n: 11, name: "" }, { n: 12, name: "ประตู", door: true }], aps: [{ name: "AP1", mac: MAC, zone: 7 }], alias: {} };
const st = { at: now, d: {
  SER0000001: { i: 1, m: "K3S", up: 1, t: now - 90e3, b: 80, c: 1, a: MAC, r: -50, ip: "10.1.2.3:5555", g: "com.secret.app", w: {}, od: [], fl: [now - 2 * M] },
  SER0000002: { i: 2, m: "Q9", up: 0, t: now - 30 * M, b: 4, c: 0, w: { low: 1 }, od: ["com.odd.game"] },
  SER0000003: { i: 3, m: "95W", up: 1, t: now, b: null, w: { hot: 1, full: 1 }, od: [] } },
  miss: [{ s: "SER0000009", n: "NW 05", m: "CT48", t: now - 9 * M, e: "ref" }] };
const cfg = cleanCfg({}), names = { SER0000001: "PACK 01" }, P = cityPack(st, cfg, now, names, map, { SER0000001: { k: "install", at: now - M }, SER0000003: { k: "del", at: now - 40 * M } }).now;
ok(JSON.stringify(P.zones) === JSON.stringify([[7, "Pack", 0, 0], [11, "", 1, 0], [12, "ประตู", 0, 1]]), "zones: name, office, door");
ok(JSON.stringify(P.devs[0]) === JSON.stringify([1, "PACK 01", "K3S", 7, "flap", 1, 90, 80, "cx", "install"]), "a connected one: zone from its access point, charging, short drops, job");
ok(JSON.stringify(P.devs[1]) === JSON.stringify([2, "Q9 #2", "Q9", 0, "lost", 0, 1800, 4, "la", ""]), "a lost one without a name");
ok(P.devs[2][7] === null && P.devs[2][8] === "hf" && P.devs[2][9] === "", "battery unknown stays unknown; a job left open for 40 minutes is over");
ok(JSON.stringify(P.devs[3]) === JSON.stringify([0, "NW 05", "CT48", 0, "lost", 0, 540, null, "", ""]), "never reached by the watcher: named as gone");
ok(!/SER0|10\.1\.2|AA:00|com\./.test(JSON.stringify(P)), "no serial, IP, Wi-Fi number or app name");
ok(cityPack(st, cleanCfg({ app: false }), now).now.devs[1][8] === "l", "app warnings switched off: not sent either");
ok(cityPack({ ...st, at: now - 10 * M }, cfg, now).now.devs.every((d) => d[4] === "unk"), "bridge silent: nothing is known");
ok(cityPack({}, cfg, now).now.devs.length === 0, "nothing watched yet");
const big = { at: now, d: Object.fromEntries(Array.from({ length: 400 }, (_, i) => ["S" + i, { i: i + 1, m: "K3S", up: 1, t: now, b: 50, c: 0, a: MAC }])) }, t0 = performance.now(), B = cityPack(big, cfg, now, Object.fromEntries(Object.keys(big.d).map((s) => [s, "ชื่อเครื่องยาวมากเกินยี่สิบตัวอักษร"])), map);
ok(B.now.devs.length === 300 && performance.now() - t0 < 50, "at most 300 devices, quick");
ok(new TextEncoder().encode(JSON.stringify(B)).length < 32768, "and it fits what the city takes: " + new TextEncoder().encode(JSON.stringify(B)).length);

const got = []; let mode = 200;
const srv = http.createServer((q, r) => { let b = ""; q.on("data", (c) => (b += c)); q.on("end", () => { got.push({ url: q.url, auth: q.headers.authorization, body: JSON.parse(b) }); if (mode === "hang") return; r.writeHead(mode); r.end("{}"); }); });
await new Promise((r) => srv.listen(0, "localhost", r));
const env = { DB: { prepare } }, url = `http://localhost:${srv.address().port}`;
ok((await cityTick({ DB: { prepare() { throw new Error("read"); } } }, now)) === "", "not set up: the database is not even read");
ok(!cityOf({ CITY_URL: "http://example.com", CITY_KEY: KEY }) && !cityOf({ CITY_URL: "https://a.b", CITY_KEY: "short" }) && cityOf({ CITY_URL: "https://a.b/ ", CITY_KEY: KEY }).url === "https://a.b", "https and a long key only");
env.CITY_URL = url + "/"; env.CITY_KEY = KEY + "\n";
ok((await cityTick(env, now)) === 200 && got[0].body.now.devs.length === 0, "an empty database is fine");
put("state", st); put("cfg", {}); put("job:SER0000001", { k: "del", at: now }); put("tg", { on: true }); db.prepare("INSERT INTO settings VALUES('trkMap',?)").run(JSON.stringify(map));
ok((await cityTick(env, now)) === 200 && got[1].url === "/api/ingest/idata" && got[1].auth === "Bearer " + KEY, "sent to the city with the key");
ok(got[1].body.now.devs[0][1] === "PACK 01" && got[1].body.now.devs[0][3] === 7 && got[1].body.now.devs[0][9] === "del", "names, zones and jobs come from the database");
mode = 401; ok((await cityTick(env, now)) === 401, "refused: said, not thrown");
mode = "hang"; const t1 = Date.now(); ok((await cityTick(env, now)) === "timeout" && Date.now() - t1 < 4000, "a slow city is given up after 2 seconds");
ok((await cityTick({ ...env, CITY_URL: "http://localhost:1" }, now)) === "unreachable", "no city there: said, not thrown");
ok(writes === 0, "nothing is written to the database");
srv.closeAllConnections(); srv.close();
console.log(fails ? `${fails} FAILED` : "ALL PASSED"); process.exit(fails ? 1 : 0);
