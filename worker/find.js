/*
 * Find mode, walking with a phone (docs/ideas/find-mode.md): one row per search. The computer that started it has the
 * lost device send a Bluetooth signal carrying `uuid`; phones open /f/<token> (from a QR code, no login) and listen for it.
 * A phone sees only: the device's name, the area it is in, the signal code, its Bluetooth number and whether it is still sending. Nothing else
 * of the site is reachable with the token. A search ends by itself (END_MS) or when somebody presses "found".
 * Only the SHA-256 of the token is kept.
 */
import WALK from "./find.html";
export const FIND_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS finds(id TEXT PRIMARY KEY, tok TEXT NOT NULL UNIQUE, uuid TEXT NOT NULL, serial TEXT, name TEXT, area TEXT, st TEXT, why TEXT, link INTEGER, at INTEGER, end_at INTEGER, beat_at INTEGER, ring_until INTEGER, look_at INTEGER, look_lv INTEGER, found_at INTEGER, by_id TEXT, who TEXT)`,
  `CREATE INDEX IF NOT EXISTS finds_end ON finds(end_at)`,
  // Bluetooth numbers, read while the devices are connected: with one a phone can call a device that sends no signal any more
  `CREATE TABLE IF NOT EXISTS find_num(serial TEXT PRIMARY KEY, addr TEXT NOT NULL, bt INTEGER, at INTEGER)`
];
export const END_MS = 60 * 60e3;         // the device's own limit is the same (src/beacon.js)
const KEEP = 30 * 86400e3, RING_MS = 30e3, ALIVE = 90e3, LOOK = 20e3, MAX = 20;
const TOK = /^[\w-]{22}$/, ADDR = /^[0-9A-F]{2}(:[0-9A-F]{2}){5}$/, ST = new Set(["start", "send", "fail", "stop", "call"]);
const now = () => Date.now(), num = (v, a, b) => (Number.isFinite(+v) ? Math.min(b, Math.max(a, Math.round(+v))) : a);

/** the area as the computer worked it out: words for the card and the dots of the small map */
export function cleanArea(a, clip) {
  if (!a || typeof a !== "object" || !a.t) return null;
  return { t: clip(a.t, 40), n: clip(a.n, 60), go: clip(a.go, 40), at: num(a.at, 0, 9e15), dots: (Array.isArray(a.dots) ? a.dots : []).slice(0, 24).map((d) => [clip(d && d[0], 4), num(d && d[1], 0, 2000), num(d && d[2], 0, 2000), d && d[3] ? 1 : 0]) };
}
const open = (r) => !!r && !r.found_at && r.end_at > now() && r.st !== "stop";
const parse = (t) => { try { return JSON.parse(t); } catch (e) { return null; } };

/** logged-in side: the owner's computer */
export async function findApi(env, p, m, body, s, owner, T) {
  const { one, many, exec, json, bad, clip, limited, randToken, sha, display, logEv, req } = T, t = now();
  if (!owner) return bad("เปิดให้เจ้าของลองก่อน", 403);
  if (p === "/api/find/num" && m === "GET") return json({ list: await many(env, "SELECT serial, bt, at FROM find_num") });
  if (p === "/api/find/num" && m === "POST") {
    const serial = clip(body.serial, 64), addr = String(body.addr || "").toUpperCase();
    if (!serial || !ADDR.test(addr)) return bad("เบอร์บลูทูธไม่ถูกต้อง");
    await exec(env, "INSERT INTO find_num(serial,addr,bt,at) VALUES(?,?,?,?) ON CONFLICT(serial) DO UPDATE SET addr=excluded.addr, bt=excluded.bt, at=excluded.at", serial, addr, body.on ? 1 : 0, t);
    return json({ ok: true });
  }
  if (p === "/api/find/start" && m === "POST") {
    const serial = clip(body.serial, 64), call = !!body.call;
    if (!serial) return bad("ไม่รู้ว่าเครื่องไหน");
    if (call && !(await one(env, "SELECT addr FROM find_num WHERE serial=?", serial))) return bad("ยังไม่มีเบอร์บลูทูธของเครื่องนี้ ต้องเคยต่อ Wi-Fi กับเว็บนี้ก่อน", 409);
    if (await limited(env, "find:" + s.user_id, 60, 3600)) return bad("เปิดการค้นหาบ่อยเกินไป รอสักครู่", 429);
    if ((await one(env, "SELECT COUNT(*) AS n FROM finds WHERE end_at>? AND found_at IS NULL AND st<>'stop' AND serial<>?", t, serial)).n >= MAX) return bad(`ตามหาพร้อมกันได้ ${MAX} เครื่อง ปิดบางเครื่องก่อน`, 409);
    const id = randToken(12), token = randToken(16), uuid = crypto.randomUUID();
    await env.DB.batch([
      env.DB.prepare("DELETE FROM finds WHERE at<?").bind(t - KEEP),
      env.DB.prepare("UPDATE finds SET st='stop' WHERE serial=? AND st<>'stop' AND found_at IS NULL").bind(serial),      // one search per device: the newest
      env.DB.prepare("INSERT INTO finds(id,tok,uuid,serial,name,st,link,at,end_at,beat_at,by_id,who) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)").bind(id, await sha(token), uuid, serial, clip(body.name) || "เครื่อง", call ? "call" : "start", call ? 0 : 1, t, t + END_MS, t, s.user_id, display(s))
    ]);
    await logEv(env, req, { user: s, type: "find_start", detail: `${clip(body.name)} ${serial}` });
    return json({ id, token, uuid, end: t + END_MS });
  }
  const id = clip(body && body.id, 40);
  if (p === "/api/find/beat" && m === "POST") {
    const r = await one(env, "SELECT * FROM finds WHERE id=?", id);
    if (!r) return bad("ไม่พบการค้นหานี้", 404);
    if (open(r)) {
      const st = ST.has(body.st) ? body.st : r.st, why = clip(body.why, 160), link = body.link === false ? 0 : 1, a = cleanArea(body.area, clip), area = a ? JSON.stringify(a) : r.area;
      // written only when something is new, or the last sign of life is getting old
      if (st !== r.st || why !== (r.why || "") || link !== r.link || area !== r.area || t - r.beat_at > ALIVE / 3)
        await exec(env, "UPDATE finds SET st=?, why=?, link=?, area=?, beat_at=? WHERE id=? AND found_at IS NULL", st, why, link, area, t, id);
    }
    return json({ open: open(r), found: r.found_at || 0, ring: open(r) && r.ring_until > t, look: r.look_at && t - r.look_at < LOOK * 2 ? { lv: r.look_lv } : null, end: r.end_at });
  }
  if (p === "/api/find/ring" && m === "POST") return ringSet(env, T, await one(env, "SELECT * FROM finds WHERE id=?", id), !!body.on);
  if (p === "/api/find/stop" && m === "POST") {
    await exec(env, `UPDATE finds SET st='stop', ring_until=0${body.found ? ", found_at=COALESCE(found_at,?)" : ""} WHERE id=?`, ...(body.found ? [t, id] : [id]));
    return json({ ok: true });
  }
  if (p === "/api/find" && m === "GET") return json({ list: await many(env, "SELECT id, serial, name, st, at, end_at, found_at, who FROM finds WHERE at>? ORDER BY at DESC LIMIT 50", t - KEEP) });
  return null;
}

/** one device rings at a time: two next to each other could not be told apart */
async function ringSet(env, T, r, on) {
  if (!open(r)) return T.bad("การค้นหานี้จบแล้ว", 410);
  const t = now(); if (on) await T.exec(env, "UPDATE finds SET ring_until=0 WHERE id<>? AND ring_until>?", r.id, t);
  await T.exec(env, "UPDATE finds SET ring_until=? WHERE id=?", on ? t + RING_MS : 0, r.id);
  return T.json({ ok: true, ring: on ? RING_MS : 0 });
}

/** the phone side, without login: everything under /f/ */
export async function findPublic(env, url, m, body, T, ip) {
  const { one, exec, json, bad, html, limited, over, sha } = T, [, , tok = "", act = ""] = url.pathname.split("/"), t = now();
  if (tok === "app.apk") {
    const r = await env.ASSETS.fetch(new Request(url.origin + "/find/idata-find.apk"));
    if (!r.ok || /html/.test(r.headers.get("content-type") || "")) return html("<!doctype html><meta charset=utf-8><meta name=viewport content='width=device-width'><p style='font:18px system-ui;padding:24px'>ยังไม่มีไฟล์แอปบนเว็บ แจ้งเจ้าของระบบ</p>", 404);
    return new Response(r.body, { headers: { "content-type": "application/vnd.android.package-archive", "content-disposition": 'attachment; filename="idata-find.apk"', "cache-control": "no-store", "x-content-type-options": "nosniff" } });
  }
  if (!act && m === "GET") return html(WALK);          // the same page whatever the token: it asks for the state itself
  if (await over(env, "findmiss:" + ip, 60)) return bad("ลองหลายครั้งเกินไป รอสักครู่", 429);
  const r = TOK.test(tok) ? await one(env, "SELECT f.*, n.addr FROM finds f LEFT JOIN find_num n ON n.serial=f.serial WHERE tok=?", await sha(tok)) : null;
  if (!r) { await limited(env, "findmiss:" + ip, 60, 600); return bad("ไม่พบการค้นหานี้", 404); }
  if (m !== "POST") return bad("ไม่พบ", 404);
  if (act === "s") {
    if (!open(r)) return json({ open: false, found: r.found_at || 0, name: r.name });
    const lv = body.lv === undefined ? null : num(body.lv, -1, 10);
    // the computer shows that a phone is listening and how strong it is
    if (lv !== null && (!r.look_at || t - r.look_at > LOOK / 2 || (lv > 0) !== (r.look_lv > 0))) await exec(env, "UPDATE finds SET look_at=?, look_lv=? WHERE id=?", t, lv, r.id);
    return json({ open: true, name: r.name, uuid: r.uuid, addr: r.addr || "", st: r.st, why: r.why || "", link: !!r.link, pc: t - r.beat_at < ALIVE, area: parse(r.area), ring: Math.max(0, (r.ring_until || 0) - t), left: r.end_at - t });
  }
  if (act === "ring") return ringSet(env, T, r, !!body.on);
  if (act === "found") {
    if (open(r)) await exec(env, "UPDATE finds SET found_at=?, ring_until=0 WHERE id=? AND found_at IS NULL", t, r.id);
    return json({ ok: true });
  }
  return bad("ไม่พบ", 404);
}
