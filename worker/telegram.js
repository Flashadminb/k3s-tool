/*! IDATA TOOLS · created by THANAWAT PHUTTARIT */
/*
 * Telegram alerts (docs/ideas/device-history.md). A cron trigger runs tgTick once a minute: it reads the state the
 * always-on bridge last reported, works out what is new since the last message and sends ONE message to the group.
 *
 *   secret TG_TOKEN          the bot's token (Cloudflare Secret, never on the page, in the repo or in an answer)
 *   mon_state k='tg'         settings: { on, k: { back, app, low, hot, full }, chat: { id, title }, err, url }
 *   mon_state k='tgs'        what was already told: { silent, lost: { serial: since }, w: { serial: [kinds] }, od: { serial: [pkg] } }
 *   mon_state k='tgh'        questions: { v: set up for which bot, address and group, u: the bot's name, at, err }
 *   mon_state k='tgg'        groups the bot was seen in since then: [{ id, title }]
 *
 * Questions (worker/tgask.js): Telegram calls POST /api/tg with a word only it and this Worker know. Only the chosen group gets
 * an answer; what people write to each other is neither read from the database's side nor kept.
 *
 * What was told is saved only after Telegram took the message, so a failed one is tried again the next minute.
 */
import { statusOf, cleanCfg } from "./monitor.js";
import { dur, placeOf, guessOf, readAsk, readButton, tgAnswer, KB, PROMPT } from "./tgask.js";
import { appName } from "../src/appnames.js";

const MIN = 60e3, SHOW = 15;
export const KINDS = ["back", "app", "low", "hot", "full", "ask"];
export const cleanTg = (t) => ({ on: !!(t && t.on), k: Object.fromEntries(KINDS.map((k) => [k, !(t && t.k && t.k[k] === false)])), chat: t && t.chat && t.chat.id ? t.chat : null, err: (t && t.err) || "", url: (t && t.url) || "" });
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
  const place = placeOf(map);
  const list = (head, l) => { if (l.length) out.push(head(l.length) + "\n" + l.slice(0, SHOW).map((x) => "• " + x).join("\n") + (l.length > SHOW ? `\n• และอีก ${l.length - SHOW} เครื่อง` : "")); };
  const lost = [], back = [], app = [], W = { low: [], hot: [], full: [] };
  for (const [s, d] of Object.entries(st.d)) {
    if (d.up) { if (log.lost[s]) { back.push(`${name(s)} · หายไป ${dur(d.t - log.lost[s])}`); delete log.lost[s]; } }
    else if (statusOf(d, cfg, now, false) === "lost" && log.lost[s] !== d.t) {
      // came back and dropped again between two looks: still told once per time it is gone
      log.lost[s] = d.t;
      const p = place(d), guess = guessOf(d, p.z);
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
async function send(env, tg, text, hook) {
  const kb = tg.k.ask && hook && hook.v && !hook.err ? { reply_markup: { inline_keyboard: KB } } : {};       // buttons only when a press is answered
  const go = () => call(env, "sendMessage", { chat_id: tg.chat.id, text: text.slice(0, 4000), link_preview_options: { is_disabled: true }, ...kb });
  try { await go(); } catch (e) { if (!e.moved) throw e; tg.chat = { ...tg.chat, id: e.moved }; await go(); }
}
const put = (env, k, v) => env.DB.prepare("INSERT INTO mon_state(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(k, JSON.stringify(v));
async function load(env) {
  const m = new Map(((await env.DB.prepare("SELECT k, v FROM mon_state WHERE k IN ('state','cfg','tg','tgs','tgh','tgg')").all()).results || []).map((r) => [r.k, r.v]));
  const st = parse(m.get("state"), { d: {} }); st.d = st.d || {};
  return { st, cfg: cleanCfg(parse(m.get("cfg"), {})), tg: cleanTg(parse(m.get("tg"), {})), log: m.get("tgs") || "", hook: parse(m.get("tgh"), {}), seen: parse(m.get("tgg"), []) };
}

/* ---------- questions ---------- */
const CMDS = [{ command: "all", description: "ดูทุกเครื่อง ต่ออยู่ / หลุด" }, { command: "lost", description: "ดูเครื่องที่หลุด" }, { command: "find", description: "ดูรายเครื่อง เช่น /find AREA01" }];
const digest = async (t) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)));
/** the word Telegram sends along with every call: made from the token, so there is no second secret to keep */
const hookKey = async (env) => [...await digest("idata-hook:" + tokenOf(env))].map((x) => x.toString(16).padStart(2, "0")).join("");
const botOf = (env) => tokenOf(env).split(":")[0], hookOn = (env, hook) => String(hook.v || "").startsWith(`1|${botOf(env)}|`);
/** tells Telegram where to bring the questions and which commands to offer; does nothing when that is already so (a failed try: again after 10 minutes) */
async function hookUp(env, tg, hook, now) {
  const want = ["1", botOf(env), tg.url, tg.chat && tg.chat.id].join("|");
  if (!tg.chat || !tg.k.ask || !/^https?:\/\//.test(tg.url) || (hook.v === want && !hook.err) || (hook.err && hook.w === want && now - hook.at < 10 * MIN)) return hook;
  let next;
  try {
    const me = await call(env, "getMe");
    await call(env, "setWebhook", { url: tg.url + "/api/tg", secret_token: await hookKey(env), allowed_updates: ["message", "callback_query", "my_chat_member"], max_connections: 5 });
    await call(env, "setMyCommands", { commands: CMDS, scope: { type: "chat", chat_id: tg.chat.id } });
    next = { v: want, u: me.username, at: now };
  } catch (e) { next = { ...hook, w: want, at: now, err: e.message }; }
  await put(env, "tgh", next).run();
  return next;
}
/** POST /api/tg: a message, a pressed button or a change of members, brought by Telegram */
export async function tgHook(req, env, u, now = Date.now()) {
  const [a, b] = await Promise.all([digest(req.headers.get("x-telegram-bot-api-secret-token") || ""), digest(await hookKey(env))]);
  let diff = 0; for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  if (!tokenOf(env) || diff) return new Response("", { status: 403 });
  // always "taken": Telegram would bring a failed one again and again
  try { await hear(env, u, now); } catch (e) {}
  return new Response("ok");
}
async function hear(env, u, now) {
  const cb = u.callback_query, m = cb ? cb.message : u.message || u.my_chat_member, chat = m && m.chat, who = cb ? cb.from : m && m.from; if (!chat) return;
  const re = !cb && m.reply_to_message, text = !cb && u.message ? String(m.text || "") : "", moved = !cb && m.migrate_from_chat_id, joined = u.my_chat_member || (!cb && (m.new_chat_members || m.group_chat_created));
  if (!cb && text && chat.type === "private") return void await call(env, "sendMessage", { chat_id: chat.id, text: "ถามได้ในกลุ่มที่เจ้าของตั้งไว้เท่านั้น" });
  let ask = cb ? readButton(cb.data) : readAsk(text);
  // an answer to a message of the bot needs no command; anything but a device's name in it stays without an answer, unless the bot had asked for one
  if (!ask && text && re && re.from && re.from.is_bot) ask = { op: "find", arg: text.trim().slice(0, 100), re: re.from.username, soft: !String(re.text || "").startsWith(PROMPT) };
  if (!(ask || moved || joined) || (who && who.is_bot)) return;       // people talking to each other: not looked at any further
  const { st, cfg, tg, hook, seen } = await load(env), mine = tg.chat && chat.id === tg.chat.id;
  if (moved && tg.chat && moved === tg.chat.id) return void await env.DB.prepare("UPDATE mon_state SET v=json_set(v,'$.chat.id',?) WHERE k='tg'").bind(chat.id).run();
  if (!mine) {
    if (!/group$/.test(chat.type)) return;
    // another group the bot is in: only remembered, for "เปลี่ยนกลุ่ม" on the settings page
    const out = u.my_chat_member && /left|kicked/.test((u.my_chat_member.new_chat_member || {}).status), l = seen.filter((x) => x.id !== chat.id); if (!out) l.push({ id: chat.id, title: String(chat.title || "กลุ่ม").slice(0, 80) });
    if (JSON.stringify(l) !== JSON.stringify(seen)) await put(env, "tgg", l.slice(-10)).run();
    return;
  }
  const me = String(hook.u || "").toLowerCase(), to = ask && (ask.at || ask.re);
  if (!ask || (to && me && to.toLowerCase() !== me)) return;          // meant for another bot
  if (cb) await call(env, "answerCallbackQuery", { callback_query_id: cb.id, ...(tg.k.ask ? {} : { text: "ปิดการตอบคำถามอยู่" }) }).catch(() => {});
  if (!tg.k.ask) return;
  const [n, z] = await Promise.all([env.DB.prepare("SELECT serial, name FROM devices WHERE name IS NOT NULL AND name<>''").all(), env.DB.prepare("SELECT v FROM settings WHERE k='trkMap'").first()]);
  const r = tgAnswer(st, cfg, ask, now, Object.fromEntries((n.results || []).map((x) => [x.serial, x.name])), z ? parse(z.v, null) : null); if (!r) return;
  // the question is opened for typing only for the one who asked: by answering their message, or by their @name after a button
  const tag = r.force && cb && who && who.username ? "@" + who.username + " " : "";
  await call(env, "sendMessage", { chat_id: chat.id, text: ((r.force ? r.text + (tag ? "\n" + tag : "") : r.text)).slice(0, 4000), link_preview_options: { is_disabled: true },
    ...(m.is_topic_message && m.message_thread_id ? { message_thread_id: m.message_thread_id } : {}), ...(cb ? {} : { reply_parameters: { message_id: m.message_id, allow_sending_without_reply: true } }),
    ...(r.force ? { reply_markup: { force_reply: true, selective: true, input_field_placeholder: "เช่น AREA01" } } : r.kb ? { reply_markup: { inline_keyboard: r.kb } } : {}) });
}

/** one message to the group right now, when alerts are on (worker/doctor.js). Never fails: true = sent */
export async function tgSay(env, text) {
  try { if (!tokenOf(env)) return false; const { tg } = await load(env); if (!tg.on || !tg.chat) return false; await send(env, tg, text); return true; } catch (e) { return false; }
}

/** once a minute; writes only when something was said or changed */
export async function tgTick(env, now = Date.now()) {
  if (!tokenOf(env)) return;
  const { st, cfg, tg, log, hook: h0 } = await load(env);
  if (!tg.chat) return;
  const hook = await hookUp(env, tg, h0, now);
  if (!tg.on) return;
  const was = parse(log, null);
  if (!was) { await put(env, "tgs", tgBase(st, cfg, now)).run(); return; }
  let plan = tgPlan(st, cfg, tg, was, now);
  if (plan.text) {        // names and places only when there is something to say
    const [n, z] = await Promise.all([env.DB.prepare("SELECT serial, name FROM devices WHERE name IS NOT NULL AND name<>''").all(), env.DB.prepare("SELECT v FROM settings WHERE k='trkMap'").first()]);
    plan = tgPlan(st, cfg, tg, was, now, Object.fromEntries((n.results || []).map((r) => [r.serial, r.name])), z ? parse(z.v, null) : null);
    const old = JSON.stringify(tg);
    let err = "";
    try { await send(env, tg, plan.text, hook); } catch (e) { err = e.message; }
    tg.err = err;
    // only these two fields: the owner may be changing the settings at this very moment
    if (JSON.stringify(tg) !== old) await env.DB.prepare("UPDATE mon_state SET v=json_set(v,'$.err',?,'$.chat',json(?)) WHERE k='tg'").bind(tg.err, JSON.stringify(tg.chat)).run();
    if (err) return;
  }
  const next = JSON.stringify(plan.log);
  if (next !== log) await env.DB.prepare("INSERT INTO mon_state(k,v) VALUES('tgs',?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(next).run();
}

/** what the page may know: never the token */
export const tgView = (env, raw, hook) => { const t = cleanTg(raw), h = hook || {}; return { ready: tgReady(env), on: t.on, k: t.k, chat: t.chat ? t.chat.title : "", err: t.err, bot: h.u || "", ask: !t.chat || !t.k.ask ? "" : h.err ? h.err : hookOn(env, h) ? "ok" : "wait" }; };
/** owner only (checked in monitor.js): /api/mon/tg/find · /api/mon/tg/chat · /api/mon/tg */
export async function tgApi(env, url, body, json, bad, logAct, now = Date.now()) {
  const op = url.pathname.slice("/api/mon/tg".length), { st, cfg, tg, hook, seen } = await load(env);
  if (!tokenOf(env)) return bad(tgReady(env) === "bad" ? "TG_TOKEN ไม่ครบ คัดลอกจาก BotFather ใหม่ทั้งบรรทัด" : "ยังไม่ได้ใส่ TG_TOKEN ใน Cloudflare");
  const groups = async () => {
    const by = new Map(), ask = () => call(env, "getUpdates", { allowed_updates: ["message", "my_chat_member"], limit: 100 });
    // Telegram brings the messages itself since the questions work: the groups are remembered as they come (see hear)
    if (hookOn(env, hook)) return [...(tg.chat ? [tg.chat] : []), ...seen.filter((x) => !tg.chat || x.id !== tg.chat.id)];
    for (const u of await ask().catch(async (e) => { if (e.code !== 409 || !/\/api\/tg$/.test((await call(env, "getWebhookInfo")).url || "")) throw e; await call(env, "deleteWebhook"); return ask(); })) {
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
      const h = await hookUp(env, t, hook, now);
      await send(env, t, `✅ เริ่มแจ้งเตือนในกลุ่มนี้แล้ว\nเฝ้าอยู่ ${Object.keys(st.d).length} เครื่อง${n ? ` · ตอนนี้ต่อไม่ได้อยู่แล้ว ${n} เครื่อง (จะไม่แจ้งซ้ำ)` : ""}${t.k.ask && !h.err ? "\n💬 ถามบอทได้: พิมพ์ / แล้วเลือก หรือกดปุ่มข้างล่าง" : ""}\n\n${t.url}/#status`, h);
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
      await send(env, tg, "🔔 ทดสอบแจ้งเตือนจาก IDATA TOOLS", hook);
      await put(env, "tg", { ...tg, err: "" }).run();
      return json({ ok: true });
    }
  } catch (e) { return bad(e.code === undefined ? "ทำไม่สำเร็จ" : e.message, 502); }
  return bad("ไม่พบ", 404);
}
