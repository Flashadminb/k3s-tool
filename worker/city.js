/*! IDATA TOOLS · created by THANAWAT PHUTTARIT */
/*
 * Sends what the status centre shows to the owner's "BPL city" site (repo bpl-hub/bpl-city, docs/ideas/city-send.md).
 * Runs in the once-a-minute cron after the Telegram alerts. Reads only: nothing is written to D1 and no device is asked.
 *
 *   secret CITY_URL   https address of the city     secret CITY_KEY   the same value as KEY_IDATA over there
 *   Without both of them this does nothing. Deleting CITY_KEY stops it.
 *
 * The city works out what each device looks like (the rules of rowOf + mood in src/wall.js). It gets the name, model, zone,
 * state and battery. Never sent: serial number, IP, Wi-Fi / AP numbers, app names, people.
 * One short try a minute, no retry: the next minute brings the newest state anyway.
 */
import { statusOf, cleanCfg, JOB_MS } from "./monitor.js";
import { placeOf } from "./tgask.js";

const MIN = 60e3, MAX = 300, WAIT = 2000;
const parse = (t, def) => { try { return JSON.parse(t) || def; } catch (e) { return def; } };
const isOffice = (z) => !!(z.office || (!("office" in z) && z.n === 11));      // same rule as the status centre
const short = (v, n) => [...String(v || "").trim()].slice(0, n).join("");

/** where to send, or null = not set up */
export function cityOf(env) {
  const url = String(env.CITY_URL || "").trim().replace(/\/+$/, ""), key = String(env.CITY_KEY || "").trim();
  return /^(https:\/\/[\w.-]+|http:\/\/localhost:\d+)$/.test(url) && key.length >= 24 ? { url, key } : null;
}

/**
 * Pure: the watcher's state -> what the city gets.
 * dev = [key, name, model, zone, state, up, seconds since it changed, battery, signs, job]
 *   key: the watcher's own small number (0 = never reached by it) · signs: c charging, l low, h hot, f full, a strange app, x short drops
 */
export function cityPack(st, cfg, now, names = {}, map = null, jobs = {}) {
  const silent = !st.at || now - st.at > cfg.silent * MIN, place = placeOf(map), seen = new Map();
  const zone = (d) => { if (!d.a) return 0; if (!seen.has(d.a)) { const { z } = place(d); seen.set(d.a, z ? z.n : 0); } return seen.get(d.a); };
  const age = (t) => Math.max(0, Math.round((now - (t || now)) / 1000));
  const dev = ([s, d]) => {
    const w = d.w || {}, j = jobs[s], n = names[s];
    const signs = [d.c && "c", w.low && "l", w.hot && "h", w.full && "f", cfg.app && (d.od || []).length && "a", (d.fl || []).some((t) => now - t < 60 * MIN) && "x"].filter(Boolean).join("");
    return [d.i || 0, short(n && n !== d.m ? n : `${d.m || "เครื่อง"} #${d.i || 0}`, 20), short(d.m, 20), zone(d), statusOf(d, cfg, now, silent), d.up ? 1 : 0, age(d.t), d.b ?? null, signs, j && now - j.at < JOB_MS ? j.k : ""];
  };
  const devs = Object.entries(st.d || {}).map(dev);
  for (const x of st.miss || []) if (!(st.d || {})[x.s]) devs.push([0, short(x.n || x.m || "เครื่อง", 20), short(x.m, 20), 0, silent ? "unk" : now - x.t > cfg.lost * MIN ? "lost" : "flap", 0, age(x.t), null, "", ""]);
  return { now: { zones: ((map && map.zones) || []).slice(0, 60).map((z) => [z.n, short(z.name, 24), isOffice(z) ? 1 : 0, z.door ? 1 : 0]), devs: devs.slice(0, MAX) } };
}

/** once a minute. "" = not set up, otherwise the answer's status or a word for the Worker's log (never the address or the key) */
export async function cityTick(env, now = Date.now()) {
  const C = cityOf(env); if (!C) return "";
  const [m, n, z] = await Promise.all([
    env.DB.prepare("SELECT k, v FROM mon_state WHERE k IN ('state','cfg') OR (k>='job:' AND k<'job;')").all(),
    env.DB.prepare("SELECT serial, name FROM devices WHERE name IS NOT NULL AND name<>''").all(),
    env.DB.prepare("SELECT v FROM settings WHERE k='trkMap'").first()]);
  const by = new Map((m.results || []).map((r) => [r.k, r.v])), jobs = {};
  for (const [k, v] of by) if (k.startsWith("job:")) jobs[k.slice(4)] = parse(v, {});
  const body = cityPack(parse(by.get("state"), { d: {} }), cleanCfg(parse(by.get("cfg"), {})), now, Object.fromEntries((n.results || []).map((r) => [r.serial, r.name])), z ? parse(z.v, null) : null, jobs);
  try {
    const r = await fetch(C.url + "/api/ingest/idata", { method: "POST", redirect: "manual", signal: AbortSignal.timeout(WAIT), headers: { "content-type": "application/json", authorization: "Bearer " + C.key }, body: JSON.stringify(body) });
    await r.body?.cancel();
    return r.status;
  } catch (e) { return e.name === "TimeoutError" ? "timeout" : "unreachable"; }
}
