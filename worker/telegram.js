/*! IDATA TOOLS · created by THANAWAT PHUTTARIT */
/*
 * Telegram alerts (docs/ideas/device-history.md). A cron trigger runs tgTick once a minute: it reads the state the
 * always-on bridge last reported, works out what is new since the last message and sends ONE message to the group.
 *
 *   secret TG_TOKEN          the bot's token (Cloudflare Secret, never on the page, in the repo or in an answer)
 *   mon_state k='tg'         settings: { on, k: { back, app, low, hot, full }, chat: { id, title }, err, url }
 *   mon_state k='tgs'        what was already told: { silent, lost: { serial: since }, w: { serial: [kinds] }, od: { serial: [pkg] } }
 *
 * What was told is saved only after Telegram took the message, so a failed one is tried again the next minute.
 */
import { statusOf, cleanCfg } from "./monitor.js";
import { matchAp } from "../src/apmatch.js";
import { appName } from "../src/appnames.js";

const MIN = 60e3, SHOW = 15;
export const KINDS = ["back", "app", "low", "hot", "full"];
export const cleanTg = (t) => ({ on: !!(t && t.on), k: Object.fromEntries(KINDS.map((k) => [k, !(t && t.k && t.k[k] === false)])), chat: t && t.chat && t.chat.id ? t.chat : null, err: (t && t.err) || "", url: (t && t.url) || "" });
const dur = (ms) => { const m = Math.max(1, Math.round(ms / MIN)); return m < 60 ? m + " นาที" : m < 1440 ? Math.floor(m / 60) + " ชม." + (m % 60 ? " " + (m % 60) + " นาที" : "") : Math.floor(m / 1440) + " วัน"; };
const parse = (t, def) => { try { return JSON.parse(t) || def; } catch (e) { return def; } };

/** what counts as told when the alerts are switched on: everything that is already so, or the group would get it all at once */
export function tgBase(st, cfg, now) {
  const log = { silent: !st.at || now - st.at > cfg.silent * MIN, lost: {}, w: {}, od: {} };
  for (const [s, d] of Object.entries(st.d || {})) {
    if (statusOf(d, cfg, now, false) === "lost") log.lost[s] = d.t;
    if (Object.keys(d.w || {}).length) log.w[s] = Object.keys(d.w);
    if ((d.od || []).length) log.od[s] = d.od;
  }
  return log;
}
/**
 * Pure: state + what was told -> { text, log }. text "" = nothing to say.
 * names: serial -> name; map: the Tracker's zones and access points (for the last place and the guess)
 */
export function tgPlan(st, cfg, tg, log0, now, names = {}, map = null) {
  const log = { silent: !!log0.silent, lost: { ...log0.lost }, w: { ...log0.w }, od: { ...log0.od } }, out = [];
  const end = () => ({ text: out.join("\n\n") + (out.length && tg.url ? "\n\n" + tg.url + "/#status" : ""), log });
  if (!st.at) return end();
  // the bridge itself is silent: one message, and nothing about single devices (nothing is known about them)
  if (now - st.at > cfg.silent * MIN) {
    if (!log.silent) { log.silent = true; out.push(`🟡 ตัวกลางเงียบมา ${dur(now - st.at)}\nยังไม่รู้สถานะเครื่อง · ไปดูคอมหลักว่าเปิดตัวกลางอยู่ไหม`); }
    return end();
  }
  if (log.silent) { log.silent = false; out.push("🟢 ตัวกลางกลับมาแล้ว"); }
  const name = (s) => { const d = st.d[s] || {}, n = names[s]; return n && n !== d.m ? `${n} (${s.slice(-6)})` : `${d.m || "เครื่อง"} · ${s.slice(-6)}`; };
  const place = (d) => { const m = map && Array.isArray(map.aps) && d.a ? matchAp({ alias: {}, ...map }, d.a) : null, z = m && (map.zones || []).find((x) => x.n === m.ap.zone); return { z, t: z ? `โซน ${z.n}${z.name ? " " + z.name : ""}` : "" }; };
  const list = (head, l) => { if (l.length) out.push(head(l.length) + "\n" + l.slice(0, SHOW).map((x) => "• " + x).join("\n") + (l.length > SHOW ? `\n• และอีก ${l.length - SHOW} เครื่อง` : "")); };
  const lost = [], back = [], app = [], W = { low: [], hot: [], full: [] };
  for (const [s, d] of Object.entries(st.d)) {
    if (d.up) { if (log.lost[s]) { back.push(`${name(s)} · หายไป ${dur(d.t - log.lost[s])}`); delete log.lost[s]; } }
    else if (statusOf(d, cfg, now, false) === "lost" && log.lost[s] !== d.t) {
      // came back and dropped again between two looks: still told once per time it is gone
      log.lost[s] = d.t;
      const p = place(d), guess = d.e === "ref" || d.e === "key" ? "ต้องเสียบสายเชื่อมใหม่" : d.b != null && d.b <= 10 && !d.c ? "น่าจะแบตหมด" : p.z && p.z.door ? "อาจออกไปกับรถ" : "";
      lost.push([name(s), dur(now - d.t), p.t && "ล่าสุด " + p.t, d.b != null && `แบต ${d.b}%`, guess && `(เดา: ${guess})`].filter(Boolean).join(" · "));
    }
    const w = Object.keys(d.w || {}), was = log.w[s] || [];
    for (const k of w) if (!was.includes(k) && W[k] && d.up) W[k].push(name(s) + (k === "low" ? ` · ${d.b}%` : k === "hot" ? ` · ${d.h}°` : ` · เหลือ ${d.f}%`));
    // a device that is away keeps its old warnings: not told now, looked at again when it is back
    if (d.up) { if (w.length) log.w[s] = w; else delete log.w[s]; }
    const od = d.od || [], fresh = od.filter((p) => !(log.od[s] || []).includes(p));
    if (fresh.length) app.push(`${name(s)} · ${fresh.slice(0, 4).map((p) => (appName(p) ? `${appName(p)} (${p})` : p)).join(", ")}${fresh.length > 4 ? ` +${fresh.length - 4}` : ""}`);
    if (od.length) log.od[s] = od; else delete log.od[s];
  }
  for (const part of ["lost", "w", "od"]) for (const s of Object.keys(log[part])) if (!st.d[s]) delete log[part][s];     // no longer watched
  list((n) => `🔴 ต่อไม่ได้เกิน ${cfg.lost} นาที · ${n} เครื่อง`, lost);
  if (tg.k.app && cfg.app) list((n) => `🆕 พบแอปนอกรายการ · ${n} เครื่อง`, app);
  if (tg.k.hot) list((n) => `🌡 เครื่องร้อน · ${n} เครื่อง`, W.hot);
  if (tg.k.low) list((n) => `🪫 แบตต่ำ ยังไม่ชาร์จ · ${n} เครื่อง`, W.low);
  if (tg.k.full) list((n) => `💾 พื้นที่ใกล้เต็ม · ${n} เครื่อง`, W.full);
  if (tg.k.back) list((n) => `🟢 กลับมาแล้ว · ${n} เครื่อง`, back);
  return end();
}

/* ---------- Telegram ---------- */
const tokenOf = (env) => { const t = String(env.TG_TOKEN || "").trim(); return /^\d{5,}:[\w-]{30,}$/.test(t) ? t : ""; };
export const tgReady = (env) => (tokenOf(env) ? "ok" : String(env.TG_TOKEN || "").trim() ? "bad" : "");
/** the answer's result, or an Error with .code and words for the page; the address (it holds the token) never gets into it */
async function call(env, method, p) {
  const root = /^http:\/\/localhost:\d+$/.test(env.TG_API || "") ? env.TG_API : "https://api.telegram.org";     // tests only
  const fail = (t, code, extra) => Object.assign(new Error(t), { code, ...extra });
  let r, j;
  try { r = await fetch(`${root}/bot${tokenOf(env)}/${method}`, { method: "POST", signal: AbortSignal.timeout(8000), headers: { "content-type": "application/json" }, body: JSON.stringify(p || {}) }); j = await r.json(); }
  catch (e) { throw fail("ติดต่อ Telegram ไม่ได้", 0); }
  if (j && j.ok) return j.result;
  const c = r.status, moved = j && j.parameters && j.parameters.migrate_to_chat_id;
  throw fail(c === 401 || c === 404 ? "รหัสบอทไม่ถูกต้อง ใส่ TG_TOKEN ใหม่" : c === 403 ? "บอทถูกเอาออกจากกลุ่ม เชิญกลับแล้วเลือกกลุ่มใหม่" : c === 409 ? "บอทนี้ถูกโปรแกรมอื่นใช้อยู่ ให้สร้างบอทใหม่" : c === 429 ? "Telegram ให้รอสักครู่" : "Telegram ไม่รับ: " + String((j && j.description) || c).slice(0, 80), c, { moved });
}
/** sends, and follows a group that Telegram moved to a new number (a group turned into a supergroup) */
async function send(env, tg, text) {
  const go = () => call(env, "sendMessage", { chat_id: tg.chat.id, text: text.slice(0, 4000), link_preview_options: { is_disabled: true } });
  try { await go(); } catch (e) { if (!e.moved) throw e; tg.chat = { ...tg.chat, id: e.moved }; await go(); }
}
const put = (env, k, v) => env.DB.prepare("INSERT INTO mon_state(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(k, JSON.stringify(v));
async function load(env) {
  const m = new Map(((await env.DB.prepare("SELECT k, v FROM mon_state WHERE k IN ('state','cfg','tg','tgs')").all()).results || []).map((r) => [r.k, r.v]));
  const st = parse(m.get("state"), { d: {} }); st.d = st.d || {};
  return { st, cfg: cleanCfg(parse(m.get("cfg"), {})), tg: cleanTg(parse(m.get("tg"), {})), log: m.get("tgs") || "" };
}

/** one message to the group right now, when alerts are on (worker/doctor.js). Never fails: true = sent */
export async function tgSay(env, text) {
  try { if (!tokenOf(env)) return false; const { tg } = await load(env); if (!tg.on || !tg.chat) return false; await send(env, tg, text); return true; } catch (e) { return false; }
}

/** once a minute; writes only when something was said or changed */
export async function tgTick(env, now = Date.now()) {
  if (!tokenOf(env)) return;
  const { st, cfg, tg, log } = await load(env);
  if (!tg.on || !tg.chat) return;
  const was = parse(log, null);
  if (!was) { await put(env, "tgs", tgBase(st, cfg, now)).run(); return; }
  let plan = tgPlan(st, cfg, tg, was, now);
  if (plan.text) {        // names and places only when there is something to say
    const [n, z] = await Promise.all([env.DB.prepare("SELECT serial, name FROM devices WHERE name IS NOT NULL AND name<>''").all(), env.DB.prepare("SELECT v FROM settings WHERE k='trkMap'").first()]);
    plan = tgPlan(st, cfg, tg, was, now, Object.fromEntries((n.results || []).map((r) => [r.serial, r.name])), z ? parse(z.v, null) : null);
    const old = JSON.stringify(tg);
    let err = "";
    try { await send(env, tg, plan.text); } catch (e) { err = e.message; }
    tg.err = err;
    // only these two fields: the owner may be changing the settings at this very moment
    if (JSON.stringify(tg) !== old) await env.DB.prepare("UPDATE mon_state SET v=json_set(v,'$.err',?,'$.chat',json(?)) WHERE k='tg'").bind(tg.err, JSON.stringify(tg.chat)).run();
    if (err) return;
  }
  const next = JSON.stringify(plan.log);
  if (next !== log) await env.DB.prepare("INSERT INTO mon_state(k,v) VALUES('tgs',?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(next).run();
}

/** what the page may know: never the token */
export const tgView = (env, raw) => { const t = cleanTg(raw); return { ready: tgReady(env), on: t.on, k: t.k, chat: t.chat ? t.chat.title : "", err: t.err }; };
/** owner only (checked in monitor.js): /api/mon/tg/find · /api/mon/tg/chat · /api/mon/tg */
export async function tgApi(env, url, body, json, bad, logAct, now = Date.now()) {
  const op = url.pathname.slice("/api/mon/tg".length), { st, cfg, tg } = await load(env);
  if (!tokenOf(env)) return bad(tgReady(env) === "bad" ? "TG_TOKEN ไม่ครบ คัดลอกจาก BotFather ใหม่ทั้งบรรทัด" : "ยังไม่ได้ใส่ TG_TOKEN ใน Cloudflare");
  const groups = async () => {
    const by = new Map();
    for (const u of await call(env, "getUpdates", { allowed_updates: ["message", "my_chat_member"], limit: 100 })) {
      const x = u.message || u.my_chat_member, c = x && x.chat;
      if (!c || !/group$/.test(c.type)) continue;
      const gone = u.my_chat_member && /left|kicked/.test((u.my_chat_member.new_chat_member || {}).status) || x.migrate_to_chat_id;
      if (gone) by.delete(c.id); else by.set(c.id, { id: c.id, title: String(c.title || "กลุ่ม").slice(0, 80) });
    }
    return [...by.values()];
  };
  try {
    if (op === "/find") return json({ bot: (await call(env, "getMe")).username, l: await groups() });
    if (op === "/chat") {
      // only a group the bot really is in right now
      const c = (await groups()).find((x) => x.id === Number(body.id));
      if (!c) return bad("ไม่พบกลุ่มนี้ กดหากลุ่มใหม่");
      const t = { ...tg, on: true, chat: c, err: "", url: url.origin }, n = Object.values(st.d).filter((d) => statusOf(d, cfg, now, false) === "lost").length;
      await send(env, t, `✅ เริ่มแจ้งเตือนในกลุ่มนี้แล้ว\nเฝ้าอยู่ ${Object.keys(st.d).length} เครื่อง${n ? ` · ตอนนี้ต่อไม่ได้อยู่แล้ว ${n} เครื่อง (จะไม่แจ้งซ้ำ)` : ""}\n\n${t.url}/#status`);
      await env.DB.batch([put(env, "tg", t), put(env, "tgs", tgBase(st, cfg, now))]);
      await logAct("ตั้งกลุ่มแจ้งเตือน Telegram · " + c.title);
      return json({ ok: true });
    }
    if (op === "") {
      const t = cleanTg({ ...tg, on: body.on, k: body.k });
      if (t.on && !t.chat) return bad("เลือกกลุ่มก่อน");
      // switched on again: what happened meanwhile is not sent afterwards
      await env.DB.batch([put(env, "tg", t), ...(t.on && !tg.on ? [put(env, "tgs", tgBase(st, cfg, now))] : [])]);
      await logAct(t.on ? "ตั้งค่าแจ้งเตือน Telegram" : "ปิดแจ้งเตือน Telegram");
      return json({ ok: true });
    }
    if (op === "/test") {
      if (!tg.chat) return bad("เลือกกลุ่มก่อน");
      await send(env, tg, "🔔 ทดสอบแจ้งเตือนจาก IDATA TOOLS");
      await put(env, "tg", { ...tg, err: "" }).run();
      return json({ ok: true });
    }
  } catch (e) { return bad(e.code === undefined ? "ทำไม่สำเร็จ" : e.message, 502); }
  return bad("ไม่พบ", 404);
}
