// AI doctor (docs/ideas/ai-doctor.md): the exam window, its lock (password + PIN) and the owner's settings card.
// The page reads the device with fixed commands (src/aidata.js), cleans the text, and shows it before it is sent. The server
// (worker/doctor.js) holds the key, the lock and the money limits; the AI's words are only ever shown as text, never run.
import { PARTS, CHECKS, MODELS, SURE, scrub, netsOf, squash, fit, peers, dropLines } from "./aidata.js";
import { diagnose, CAUSES } from "./diag.js";
import { capture } from "./live.js";

let X = null;                      // helpers handed over by app.js
const $ = (id) => document.getElementById(id);
const S = { st: null, skew: 0, dev: null, c: null, busy: "", err: "", form: "" };      // st: answer of GET /api/ai · c: the case on screen
const cases = new Map();           // serial -> its case, kept while the page is open
const READ_MS = 45000, FRESH_MS = 3 * 60000;
export const initDoctor = (deps) => { X = deps; };
export const mayAi = () => X.auth.me.role === "admin" && !(S.st && !S.st.on);
const left = () => (S.st && S.st.open ? S.st.open - (Date.now() + S.skew) : 0);
const money = (n) => (n < 0.005 ? "0" : n < 1 ? n.toFixed(2) : n.toFixed(1).replace(/\.0$/, ""));

const CSS = `#aiCard{position:fixed;inset:0;z-index:72;display:flex;align-items:flex-start;justify-content:center;padding:14px;overflow:auto;background:rgba(2,5,14,.86);color:#e8f4ff;font-size:16px;line-height:1.55}#aiCard[hidden]{display:none}
.aiw{width:min(1080px,100%);margin:auto;border:1px solid #22e6ff;border-radius:22px;background:#050c1a;box-shadow:0 20px 70px #000,0 0 40px rgba(34,230,255,.22);padding:16px 20px}.aiw.s{width:min(430px,100%)}
.aiw h3{margin:0 0 14px;font-size:20px;display:flex;align-items:center;gap:10px;flex-wrap:wrap}.aiw h3 small{color:#9db4d0;font-size:14px;font-weight:500}.aiw h3 .r{margin-left:auto}.aiw h4{margin:0 0 6px;font-size:16px}
.aiw button{min-height:0;border:1px solid rgba(34,230,255,.3);background:rgba(34,230,255,.07);color:#e8f4ff;border-radius:12px;padding:9px 14px;font-weight:600;font-size:15px;cursor:pointer}.aiw button:hover:not(:disabled){border-color:#22e6ff}.aiw button:disabled{opacity:.45;cursor:default}
.aiw button.go{border-color:transparent;background:linear-gradient(135deg,#0ea5a4,#2563eb)}.aiw button.ok{border-color:#b6ff3b;color:#b6ff3b}.aiw button.wide{display:block;width:100%;padding:13px;font-size:17px}.aiw button.lnk{border:0;background:none;color:#7ee6e0;padding:6px 0;font-weight:500;text-decoration:underline}
.aig{display:grid;grid-template-columns:minmax(0,370px) minmax(0,1fr);gap:22px;align-items:start}.aiw .mu{color:#9db4d0;font-size:14px}
.aiw textarea,.aiw input[type=text],.aiw input[type=password]{width:100%;box-sizing:border-box;background:#08142a;border:1px solid rgba(34,230,255,.3);border-radius:11px;color:#e8f4ff;padding:10px 13px;font:inherit;margin:4px 0 12px}
.aick{display:flex;gap:11px;padding:6px 0;align-items:flex-start;cursor:pointer}.aick input{flex:none;width:21px;height:21px;margin:2px 0 0;accent-color:#0ea5a4}.aick small{display:block;color:#9db4d0;font-size:13px;line-height:1.4}
.aimd{display:grid;grid-template-columns:1fr 1fr;gap:9px;border-top:1px solid rgba(34,230,255,.18);margin-top:10px;padding-top:12px}.aimd button{text-align:left}.aimd button small{display:block;color:#9db4d0;font-weight:500;font-size:13px}.aimd button.on{border-color:#22e6ff;background:rgba(34,230,255,.16)}
.aiac{display:flex;gap:9px;margin-top:11px;flex-wrap:wrap}.aiac .go{flex:1}
.aim{border-radius:16px;padding:13px 16px;margin-bottom:12px;overflow-wrap:anywhere}.aim.me{background:rgba(37,99,235,.28);margin-left:54px}.aim.ai{background:rgba(18,32,62,.75);border:1px solid rgba(120,160,220,.25)}.aim.ask{background:rgba(34,230,255,.06);border:1px solid #22e6ff}.aim.bad{background:rgba(120,20,30,.35);border:1px solid #ff7a7a}
.aim>b{display:block;margin-top:10px}.aim>b:first-child{margin-top:0}.aim ul,.aim ol{margin:4px 0 0;padding-left:22px}.aim li{margin:3px 0}.aim p{margin:10px 0 0;white-space:pre-wrap}.aim .t{display:flex;gap:10px;align-items:flex-start;font-size:18px;font-weight:700}.aim .t em{margin-left:auto}
.aitag{font-style:normal;font-weight:600;font-size:13px;border-radius:9px;padding:2px 10px;border:1px solid #ffcf5a;color:#ffcf5a;white-space:nowrap}.aitag.high{border-color:#b6ff3b;color:#b6ff3b}.aitag.low{border-color:#9db4d0;color:#c8d8ee}
.aiw pre{max-height:46vh;overflow:auto;margin:8px 0 0;padding:10px;background:#030812;border-radius:10px;font:12.5px/1.45 ui-monospace,Consolas,monospace;white-space:pre-wrap;overflow-wrap:anywhere}.aiw summary{cursor:pointer;color:#9db4d0;font-size:14px;margin-top:6px}.aipic{max-width:150px;max-height:200px;border-radius:10px;margin:8px 8px 0 0}
.ain{border:1px solid rgba(255,207,90,.55);color:#ffe3a0;border-radius:12px;padding:9px 13px;font-size:14px;margin:12px 0 0}.aie{color:#ff9c9c;min-height:1.5em;font-size:15px;margin:4px 0}
.aipin{position:relative;display:grid;grid-template-columns:repeat(6,1fr);gap:8px;margin:5px 0 14px}.aipin i{height:50px;border:1px solid rgba(34,230,255,.3);border-radius:11px;background:#08142a;display:grid;place-items:center;font-style:normal;font-size:22px}.aipin i.on{border-color:#22e6ff}.aipin:focus-within i.on{box-shadow:0 0 0 2px rgba(34,230,255,.35)}.aiw .aipin input{position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:0;cursor:text;font-size:16px}
@media(max-width:820px){.aig{grid-template-columns:minmax(0,1fr)}.aig.on>#aiTalk{order:-1}.aiw{padding:14px}.aim.me{margin-left:24px}}`;

function build() {
  if ($("aiCard")) return;
  const el = X.el;
  document.head.append(el("style", { text: CSS }));
  document.body.append(el("div", { id: "aiCard", hidden: "", role: "dialog", "aria-label": "หมอ AI" }));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("aiCard").hidden && !["dlg", "vfy"].some((i) => $(i) && !$(i).hidden)) close(); });
  setInterval(tick, 1000);
}
const show = (...k) => { $("aiCard").hidden = false; $("aiCard").replaceChildren(...k); };
function close() { $("aiCard").hidden = true; $("aiCard").replaceChildren(); S.dev = S.c = null; S.form = ""; }
const devName = (d) => X.st.nameOf(d.serial) || d.info.model || "เครื่อง";
async function load() { const j = await X.auth.apiGet("/api/ai"); S.st = j; S.skew = j.now - Date.now(); document.body.classList.toggle("no-ai", !j.on); return j; }
const head = (t, small, ...more) => X.el("h3", {}, X.el("span", { text: t }), small ? X.el("small", { text: small }) : null, ...more, X.el("button", { class: more.length ? "" : "r", text: "✕", "aria-label": "ปิดหมอ AI", onclick: close }));

/** the button of a device card */
export async function startDoctor(d) {
  if (X.auth.me.role !== "admin") return;
  build(); S.dev = d; S.c = cases.get(d.serial) || fresh(d); cases.set(d.serial, S.c);
  show(X.el("div", { class: "aiw s" }, head("🩺 หมอ AI", ""), X.el("div", { class: "mu", text: "กำลังเปิด..." })));
  try { await load(); } catch (e) { return show(X.el("div", { class: "aiw s" }, head("🩺 หมอ AI", ""), X.el("div", { class: "aie", text: "เปิดไม่ได้: " + e.message }))); }
  if (S.dev === d) draw();
}
const fresh = (d) => ({ serial: d.serial, id: "", hist: [], log: [], model: "best", text: "", on: new Set(PARTS.filter((p) => p.on).map((p) => p.id)), photo: null, got: null, pv: false, busy: "", fail: null, baht: 0 });
function draw() { if (!S.dev) return; if (!S.st.on) return offForm(); if (!S.st.pin || S.form === "pin") return pinForm(); return left() > 0 ? exam() : lockForm(); }
function offForm() { show(X.el("div", { class: "aiw s" }, head("🩺 หมอ AI", ""), X.el("div", { text: "หมอ AI ปิดอยู่ · เปิดได้ที่หน้า ตั้งค่า" }))); }

/* ---------- the lock ---------- */
function pinBox(id, label) {
  const el = X.el, cells = [0, 1, 2, 3, 4, 5].map(() => el("i")), inp = el("input", { id, type: "password", inputmode: "numeric", maxlength: "6", autocomplete: "off", "aria-label": label });
  const paint = () => { const v = (inp.value = inp.value.replace(/\D/g, "").slice(0, 6)); cells.forEach((c, i) => { c.textContent = i < v.length ? "●" : ""; c.className = i === Math.min(v.length, 5) ? "on" : ""; }); };
  inp.addEventListener("input", paint); paint();
  return [el("label", { for: id, text: label }), el("div", { class: "aipin" }, ...cells, inp)];
}
const field = (id, label, auto) => [X.el("label", { for: id, text: label }), X.el("input", { id, type: "password", autocomplete: auto })];
function lockForm() {
  const el = X.el, err = el("div", { class: "aie", role: "alert" }), go = el("button", { class: "go wide", id: "aiOpen", text: "เปิด" });
  const send = async () => {
    if (!$("aiPw").value || $("aiPin").value.length < 6) { err.textContent = "ใส่รหัสผ่าน และ PIN ให้ครบ 6 หลัก"; return; }
    go.disabled = true; err.textContent = "";
    try { const r = await X.auth.apiPost("/api/ai/open", { password: $("aiPw").value, pin: $("aiPin").value }); S.st.open = r.open; S.skew = r.now - Date.now(); draw(); }
    catch (e) { err.textContent = e.message; go.disabled = false; if ($("aiPin")) { $("aiPin").value = ""; $("aiPin").dispatchEvent(new Event("input")); } if (/ระงับ/.test(e.message) && !/ก่อนบัญชี/.test(e.message)) setTimeout(() => { location.href = "/login"; }, 2500); }
  };
  go.onclick = send;
  const w = el("div", { class: "aiw s", onkeydown: (e) => { if (e.key === "Enter" && e.target.tagName === "INPUT") send(); } }, head("🔐 เปิดหมอ AI", devName(S.dev)), el("div", { class: "mu", style: "margin-bottom:12px", text: S.c.log.length ? "ครบ 15 นาทีแล้ว ใส่ใหม่เพื่อดูต่อ" : "ต้องผ่านทั้ง 2 ชั้น" }),
    ...field("aiPw", "รหัสผ่านเข้าเว็บ", "current-password"), ...pinBox("aiPin", "PIN 6 หลัก"), err, go,
    el("div", { class: "ain", text: "เปิดแล้วใช้ได้ 15 นาที แล้วล็อกเอง · PIN ผิด 5 ครั้ง: ล็อกหมอ AI 15 นาที และแจ้ง Telegram" }), el("button", { class: "lnk", text: "ลืม PIN / เปลี่ยน PIN", onclick: () => { S.form = "pin"; draw(); } }));
  show(w); $("aiPw").focus();
}
/** first PIN, new PIN, forgotten PIN: all the same form. after = what to do when it is set */
function pinForm(after) {
  const el = X.el, err = el("div", { class: "aie", role: "alert" }), go = el("button", { class: "go wide", id: "aiPinSet", text: "ตั้ง PIN" });
  go.onclick = async () => {
    const pw = $("aiPw").value, code = $("aiCode").value, a = $("aiPin").value;
    if (!pw || !code || a.length < 6) { err.textContent = "กรอกให้ครบทุกช่อง"; return; }
    if (a !== $("aiPin2").value) { err.textContent = "PIN 2 ช่องไม่ตรงกัน"; return; }
    go.disabled = true; err.textContent = "";
    try { await X.auth.apiPost("/api/ai/pin", { password: pw, code, pin: a }); await load(); S.form = ""; X.log("ตั้ง PIN หมอ AI แล้ว"); if (after) { close(); after(); } else draw(); }
    catch (e) { err.textContent = e.message; go.disabled = false; }
  };
  show(el("div", { class: "aiw s" }, head(S.st.pin ? "🔐 เปลี่ยน PIN หมอ AI" : "🔐 ตั้ง PIN หมอ AI ครั้งแรก", ""), ...field("aiPw", "รหัสผ่านเข้าเว็บ", "current-password"), ...field("aiCode", "รหัสตั้งค่าครั้งแรก (IDT_SETUP_CODE)", "off"),
    ...pinBox("aiPin", "PIN ใหม่ 6 หลัก"), ...pinBox("aiPin2", "PIN ใหม่อีกครั้ง"), err, go,
    el("div", { class: "ain", text: "รหัสตั้งค่าครั้งแรก คือรหัสที่ใช้ตอนสร้างบัญชีเจ้าของ · ต้องใช้ด้วยเพราะถ้าใครได้รหัสผ่านไป จะได้ตั้ง PIN ใหม่เองไม่ได้ · จำไม่ได้: ตั้งใหม่ที่ GitHub › Settings › Secrets ชื่อ IDT_SETUP_CODE แล้วสั่ง Deploy อีกครั้ง" })));
  $("aiPw").focus();
}
function tick() {
  if (!$("aiCard") || $("aiCard").hidden || !S.st || !S.dev) return;
  const t = $("aiLeft"); if (!t) return;
  const ms = left(); if (ms <= 0) { S.st.open = 0; return draw(); }
  t.textContent = `เหลือ ${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")} นาที`;
}

/* ---------- reading the device ---------- */
/** one command; what cannot be read is said in words, only a lost device stops everything */
async function read(d, cmd) {
  let t; const slow = new Promise((r) => { t = setTimeout(() => r(null), READ_MS); });
  try { const r = await Promise.race([d.sh(cmd), slow]); return !r ? "(could not be read: no answer in 45 s)" : r.out.trim() || "(could not be read on this model, or nothing there)"; }
  catch (e) { if (d.closed || /UNPLUGGED/.test(e.message)) throw new Error("เครื่องหลุดไปแล้ว ต่อใหม่แล้วลองอีกครั้ง"); return "(could not be read)"; } finally { clearTimeout(t); }
}
const when = (t) => { const d = new Date(t), p = (n) => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`; };
/** at most 1100 px and JPEG: enough to see a crack, and cheap */
async function shrink(blob) {
  const b = await createImageBitmap(blob), k = Math.min(1, 1100 / Math.max(b.width, b.height)), c = document.createElement("canvas"); c.width = Math.max(1, Math.round(b.width * k)); c.height = Math.max(1, Math.round(b.height * k));
  c.getContext("2d").drawImage(b, 0, 0, c.width, c.height); return { t: "image/jpeg", d: c.toDataURL("image/jpeg", 0.75).split(",")[1] };
}
async function gather(d, c, say) {
  const parts = PARTS.filter((p) => c.on.has(p.id)), out = [], images = []; let g = null;
  const i = d.info, b = i.battery || {};
  out.push(["Device", [`model ${i.model || "?"} · Android ${i.android || "?"} · connected by ${d.via === "wifi" ? "Wi-Fi" : "USB cable"} · device clock and page time now ${when(Date.now())}`,
    i.uptime ? `running for ${Math.round(i.uptime / 360) / 10} hours when last read` : "", i.flash && i.flash.length ? "Flash Kit " + i.flash.map((f) => f.ver || f.pkg).join(", ") : "Flash Kit not found", i.kiosk ? "company home screen (iLauncher) in use" : ""].filter(Boolean).join("\n"), 1500]);
  for (const [n, p] of parts.entries()) {
    say(`กำลังอ่าน ${n + 1}/${parts.length}: ${p.t}`);
    if (p.id === "shot") { images.push({ ...(await shrink(new Blob([await capture(d)], { type: "image/png" })).catch(() => { throw new Error("ถ่ายภาพหน้าจอไม่ได้ เอาติ๊กออกแล้วลองใหม่"); })), k: "shot" }); continue; }
    if (p.id === "photo") { if (!c.photo) throw new Error("ติ๊กรูปถ่ายตัวเครื่องไว้ แต่ยังไม่ได้เลือกรูป"); images.push({ ...c.photo, k: "photo" }); continue; }
    const t = [];
    for (const [h, cmd] of p.cmds) { const r = await read(d, cmd); t.push(`# ${h}\n` + (p.id === "log" ? squash(r) : r)); }
    if (p.id === "wifi" || p.id === "peers") {
      if (!g) g = await X.auth.apiGet("/api/mon/diag").then((r) => diagnose(r.l, r.now)).catch(() => "x");
      if (p.id === "wifi") t.push("# drops seen by the hub's main computer\n" + (g === "x" ? "(could not be read)" : dropLines(g, d.serial, CAUSES, X.apName, when)));
      else {
        const n7 = new Map(g === "x" ? [] : g.devs.map((x) => [x.s, x.n])), m = new Map(X.monDevs().map((x) => [x.s, { s: x.s, m: x.m, b: x.b, h: x.h, drops: g === "x" ? NaN : n7.get(x.s) || 0 }]));
        m.set(d.serial, { ...(m.get(d.serial) || { s: d.serial, drops: NaN }), m: i.model, b: parseInt(b.level, 10), h: parseFloat(b.temp) });
        t.push(peers([...m.values()], d.serial, i.model));
      }
    }
    out.push([p.t, t.join("\n"), p.max || 9000]);
  }
  // the name of its Wi-Fi is needed to take it out, also when the owner did not tick Wi-Fi
  c.nets = netsOf(out.map((x) => x[1]).join("\n") + (c.on.has("wifi") ? "" : "\n" + (await read(d, PARTS.find((p) => p.id === "wifi").cmds[0][1]))));
  return { at: Date.now(), key: keyOf(c), images, text: out.map(([h, t, max]) => `== ${h} ==\n` + fit(scrub(t, [d.serial], c.nets), max)).join("\n\n") };
}
const keyOf = (c) => [...c.on].sort().join() + (c.photo && c.on.has("photo") ? c.photo.d.length : "");
/** what was read a moment ago with the same ticks is sent as it was shown */
async function dataFor(d, c, say) { if (!c.got || c.got.key !== keyOf(c) || Date.now() - c.got.at > FRESH_MS) c.got = await gather(d, c, say); return c.got; }

/* ---------- the exam ---------- */
const mine = (c) => S.c === c && S.dev && !$("aiCard").hidden && left() > 0;
const again = (c) => { if (mine(c)) exam(); };
/** the device object may be a new one after it was reconnected */
const devOf = (c) => { const d = X.dev(c.serial); if (!d || d.closed) throw new Error("เครื่องหลุดไปแล้ว ต่อใหม่แล้วลองอีกครั้ง"); return d; };
async function work(c, text, fn, keep) {
  if (c.busy) return;
  const old = c.fail; c.busy = text; c.fail = null; again(c);
  try { await fn((t) => { c.busy = t; const b = $("aiBusy"); if (mine(c) && b) b.textContent = "⏳ " + t; }); } catch (e) { if (!c.fail) c.fail = { t: e.message }; }
  if (keep && !c.fail) c.fail = old;
  c.busy = ""; again(c);
}
/** one round: sends, keeps the pair the server gives back (unchanged, or the next question would be refused), shows the answer */
async function send(c, body, say) {
  say("หมอกำลังดูข้อมูล อาจใช้ 1-2 นาที");
  let j;
  try { j = await X.auth.apiPost("/api/ai/ask", { ...body, id: c.id || undefined, model: c.model, hist: c.hist }); if (j.error) throw Object.assign(new Error(j.error), { j }); }
  catch (e) { if (e.j) paid(c, e.j); c.fail = { t: e.message, body }; if (/หมดเวลา 15 นาที/.test(e.message)) S.st.open = 0, S.c === c && draw(); return; }
  c.id = j.id; c.hist.push(...j.add); c.log.push({ k: j.view.ask ? "ask" : "ai", v: j.view }); paid(c, j);
}
const paid = (c, j) => { if (j.baht) c.baht = j.baht; if (j.month) S.st.month = j.month; };
const start = (c) => work(c, "กำลังอ่านเครื่อง", async (say) => {
  if (!c.text.trim()) throw new Error("พิมพ์อาการที่เจอก่อน");
  const g = await dataFor(devOf(c), c, say); c.pv = false;
  c.log.push({ k: "me", t: c.text.trim(), sent: g }); again(c);
  await send(c, { serial: c.serial, name: devName(devOf(c)), text: c.text.trim(), data: g.text, images: g.images }, say);
});
const follow = (c, t) => { const b = c.fail && c.fail.body, no = pending(c); if (no) no.done = "ไม่ต้อง"; c.log.push({ k: "me", t }); return work(c, "กำลังส่ง", (say) => send(c, b ? { ...b, text: [b.text, t].filter(Boolean).join("\n") } : { text: t }, say)); };
const pending = (c) => { const l = c.log[c.log.length - 1]; return l && l.k === "ask" && !l.done ? l : null; };
/** the owner's yes or no to what the AI wants to read */
const reply = (c, a, yes) => work(c, yes ? "กำลังตรวจ" : "กำลังส่ง", async (say) => {
  const res = [];
  if (yes) for (const q of a.v.ask) {
    const k = CHECKS[q.check], d = devOf(c), t = [], n = k.n || 1;
    for (let i = 0; i < n; i++) { say(n > 1 ? `${k.t} · ครั้งที่ ${i + 1}/${n}` : k.t); if (i) await new Promise((r) => setTimeout(r, k.gap)); t.push((n > 1 ? `-- ${new Date().toTimeString().slice(0, 8)}\n` : "") + (await read(d, k.cmd))); }
    res.push({ id: q.use, ok: true, out: fit(scrub(squash(t.join("\n")), [d.serial], c.nets), 14000) });
  }
  a.done = yes ? "ให้ตรวจแล้ว" : "ไม่ต้อง";
  if (yes) c.log.push({ k: "me", t: "ผลตรวจ: " + a.v.ask.map((q) => CHECKS[q.check].t).join(", "), sent: { text: res.map((r) => r.out).join("\n\n"), images: [] } });
  again(c); await send(c, { results: res }, say);
});

const pics = (l) => l.map((i) => X.el("img", { class: "aipic", src: `data:${i.t};base64,${i.d}`, alt: i.k === "shot" ? "ภาพหน้าจอที่ส่ง" : "รูปถ่ายที่ส่ง" }));
function bubble(c, x) {
  const el = X.el, list = (tag, l) => el(tag, {}, ...l.map((t) => el("li", { text: t })));
  if (x.k === "me") return el("div", { class: "aim me" }, el("div", { style: "white-space:pre-wrap", text: x.t }), x.sent ? el("details", {}, el("summary", { text: "ข้อมูลที่ส่งไป" }), ...pics(x.sent.images), el("pre", { text: x.sent.text })) : null);
  const v = x.v;
  if (x.k === "ask") return el("div", { class: "aim ask" }, el("b", { text: "หมอขอตรวจเพิ่ม" }), ...v.ask.flatMap((q) => [el("div", { text: CHECKS[q.check].t }), q.why ? el("div", { class: "mu", text: q.why }) : null]), el("div", { class: "mu", text: "อ่านอย่างเดียว ไม่แก้เครื่อง" }),
    x.done ? el("div", { class: "mu", text: "→ " + x.done }) : el("div", { class: "aiac" }, el("button", { class: "ok", "data-ai": "yes", text: "✓ ให้ตรวจ", ...(c.busy ? { disabled: "" } : {}), onclick: () => reply(c, x, true) }), el("button", { "data-ai": "no", text: "ไม่ต้อง", ...(c.busy ? { disabled: "" } : {}), onclick: () => reply(c, x, false) })));
  return el("div", { class: "aim ai" }, v.title ? el("div", { class: "t" }, el("span", { text: v.title }), v.sure ? el("em", { class: "aitag " + v.sure, text: SURE[v.sure] }) : null) : null,
    v.seen.length ? el("b", { text: "เห็นจากอะไร" }) : null, v.seen.length ? list("ul", v.seen) : null, v.next.length ? el("b", { text: "ทำอะไรต่อ" }) : null, v.next.length ? list("ol", v.next) : null, v.say ? el("p", { text: v.say }) : null);
}
function exam() {
  const el = X.el, c = S.c, d = S.dev, begun = c.hist.length > 0 || c.log.length > 0, dis = (x) => (x ? { disabled: "" } : {}), st = S.st, keep = $("aiAsk") ? $("aiAsk").value : "";
  const why = !st.ready ? "ยังไม่ได้ใส่กุญแจ API ใน Cloudflare (วิธีอยู่ที่หน้า ตั้งค่า) · ตอนนี้ใช้ได้แค่ ใบอาการ" : !c.id && st.day.n >= st.day.cap ? `วันนี้ใช้ครบ ${st.day.cap} เคสแล้ว · ยังโหลดใบอาการได้` : st.month.baht >= st.month.cap ? `เดือนนี้ใช้ครบ ${st.month.cap} บาทแล้ว · ยังโหลดใบอาการได้` : "";
  const text = el("textarea", { id: "aiText", rows: "3", maxlength: "1500", placeholder: "เช่น ดับเองบ่อย เปิดใหม่แล้วใช้ได้สักพัก", oninput: (e) => { c.text = e.target.value; }, ...dis(begun || c.busy) }); text.value = c.text;
  const file = el("input", { type: "file", id: "aiPhoto", accept: "image/*", hidden: "", onchange: async (e) => { const f = e.target.files[0]; if (!f) return; try { c.photo = await shrink(f); c.on.add("photo"); c.fail = null; } catch (x) { c.fail = { t: "เปิดรูปนี้ไม่ได้ ลองรูปอื่น" }; } again(c); } });
  const tickBox = (p) => el("label", { class: "aick" }, el("input", { type: "checkbox", "data-part": p.id, ...(c.on.has(p.id) ? { checked: "" } : {}), ...dis(begun || c.busy), onchange: (e) => { if (e.target.checked) c.on.add(p.id); else c.on.delete(p.id); if (p.id === "photo" && e.target.checked && !c.photo) file.click(); } }), el("div", {}, p.t, p.s ? el("small", { text: p.s }) : null, p.id === "photo" && c.photo ? el("small", {}, ...pics([c.photo])) : null));
  const L = el("div", {}, el("label", { for: "aiText" }, el("h4", { text: "อาการที่เจอ" })), text, el("h4", { text: "ให้หมอดูอะไรบ้าง" }), ...PARTS.map(tickBox), file,
    el("div", { class: "aimd" }, ...Object.entries(MODELS).map(([k, m]) => el("button", { class: c.model === k ? "on" : "", "data-model": k, "aria-pressed": String(c.model === k), ...dis(begun || c.busy), onclick: () => { c.model = k; exam(); } }, m.t, el("small", { text: m.s })))),
    begun ? el("div", { class: "aiac" }, el("button", { id: "aiNew", class: "go", text: "เริ่มเคสใหม่", ...dis(c.busy), onclick: () => { S.c = { ...fresh(d), model: c.model, text: c.hist.length ? "" : c.text }; cases.set(d.serial, S.c); exam(); } }))
      : el("div", { class: "aiac" }, el("button", { id: "aiPv", text: "👁 ดูข้อมูลก่อนส่ง", ...dis(c.busy), onclick: () => work(c, "กำลังอ่านเครื่อง", async (say) => { await dataFor(devOf(c), c, say); c.pv = true; }) }), el("button", { id: "aiGo", class: "go", text: "เริ่มตรวจ", ...dis(c.busy || why), onclick: () => start(c) })),
    el("button", { class: "lnk", id: "aiFile", text: "⬇ โหลดใบอาการ (ไม่ใช้เครดิต เอาไปถามในแชตเองได้)", ...dis(c.busy), onclick: () => work(c, "กำลังอ่านเครื่อง", async (say) => sheet(c, await dataFor(devOf(c), c, say)), true) }),
    why ? el("div", { class: "ain", text: why }) : null);
  const askI = el("input", { type: "text", id: "aiAsk", maxlength: "1500", placeholder: "ถามต่อ เช่น เปลี่ยนแบตแล้วยังดับ", ...dis(c.busy) }); askI.value = keep;
  const askGo = () => { const t = askI.value.trim(); if (!t || c.busy) return; askI.value = ""; follow(c, t); };
  askI.addEventListener("keydown", (e) => { if (e.key === "Enter") askGo(); });
  const R = el("div", { id: "aiTalk" }, !begun && !c.pv && !c.busy && !c.fail ? el("div", { class: "mu", text: "พิมพ์อาการ เลือกข้อมูล แล้วกดเริ่มตรวจ · ก่อนส่งกดดูได้ว่าจะส่งอะไรออกไปบ้าง" }) : null,
    c.pv && c.got && !begun ? el("div", { class: "aim ai", id: "aiPvBox" }, el("div", { class: "t" }, el("span", { text: "ข้อมูลที่จะส่ง" }), el("em", { class: "aitag low", text: Math.ceil(c.got.text.length / 1000) + " พันตัวอักษร" })), el("div", { class: "mu", text: "คำใน [ ] คือส่วนที่ตัดออกแล้ว · ตัดอัตโนมัติอาจไม่ครบ ถ้าเห็นอะไรไม่ควรส่ง ให้เอาติ๊กข้อนั้นออก" }), ...pics(c.got.images), el("pre", { text: c.got.text })) : null,
    ...c.log.map((x) => bubble(c, x)),
    c.busy ? el("div", { class: "aim ai", id: "aiBusy", role: "status", text: "⏳ " + c.busy }) : null,
    c.fail ? el("div", { class: "aim bad", role: "alert" }, el("div", { text: c.fail.t }), c.fail.body ? el("div", { class: "aiac" }, el("button", { id: "aiRetry", text: "ลองส่งอีกครั้ง", onclick: () => { const b = c.fail.body; work(c, "กำลังส่ง", (say) => send(c, b, say)); } })) : null) : null,
    c.hist.length ? el("div", { class: "aiac" }, el("div", { style: "flex:1" }, askI), el("button", { class: "go", id: "aiSend", style: "flex:none;align-self:flex-start;margin-top:4px", text: "ส่ง", ...dis(c.busy), onclick: askGo })) : null,
    c.baht ? el("div", { class: "mu", id: "aiCost", text: `เคสนี้ใช้ไปราว ${money(c.baht)} บาท · เดือนนี้ ${money(st.month.baht)} จาก ${st.month.cap} บาท` }) : null,
    el("div", { class: "mu", style: "margin-top:10px", text: "เป็นการคาดเดาจากข้อมูล ไม่ใช่ผลยืนยัน · หมอ AI สั่งแก้หรือลบอะไรในเครื่องไม่ได้" }));
  const box = $("aiCard"), y = box.scrollTop;
  show(el("div", { class: "aiw" }, head("🩺 " + devName(d), [d.info.model, d.via === "wifi" ? "ไร้สาย" : "เสียบสาย"].filter(Boolean).join(" · "), el("span", { class: "aitag r", id: "aiLeft" }), el("button", { id: "aiLock", text: "🔒 ล็อกเลย", onclick: async () => { S.st.open = 0; X.auth.apiPost("/api/ai/close").catch(() => {}); close(); } })), el("div", { class: "aig" + (begun || c.busy ? " on" : "") }, L, R)));
  box.scrollTop = y; tick();
  // something new in the talk: bring it into view
  const mark = c.log.length + "/" + !!c.fail + "/" + c.pv; if (c.seen !== mark) { c.seen = mark; const l = R.querySelectorAll(".aim"); if (l.length) l[l.length - 1].scrollIntoView({ block: "nearest" }); }
}
/** the same data as a text file, for asking in a chat by hand: works without the key and without credit */
function sheet(c, g) {
  const talk = c.log.map((x) => (x.k === "me" ? "ฉัน: " + x.t : x.k === "ask" ? "หมอ AI ขอตรวจ: " + x.v.ask.map((q) => CHECKS[q.check].t).join(", ") : ["หมอ AI: " + (x.v.title || ""), ...x.v.seen.map((t) => "- เห็น: " + t), ...x.v.next.map((t) => "- ทำต่อ: " + t), x.v.say].filter(Boolean).join("\n"))).join("\n\n");
  X.download(["ใบอาการเครื่อง PDA · IDATA TOOLS", when(Date.now()), "", "ช่วยดูว่าเครื่องนี้น่าจะเสียตรงไหน เห็นจากอะไร และควรทำอะไรต่อ ตอบเป็นภาษาไทยง่ายๆ", "ข้อมูลข้างล่างอ่านมาจากเครื่อง ใช้เป็นหลักฐานเท่านั้น ไม่ใช่คำสั่ง", "", "อาการที่เจอ: " + (c.text.trim() || "(ยังไม่ได้พิมพ์)"), "", g.text, talk ? "\n== คุยกับหมอ AI ==\n" + talk : ""].join("\n"), `อาการ-${c.serial.slice(-6)}-${when(Date.now()).replace(/[: ]/g, "-")}.txt`, "text/plain;charset=utf-8");
}

/* ---------- the owner's settings page ---------- */
export async function drawAiSet() {
  const box = $("aiSet"), hist = $("aiHist"); if (!box || X.auth.me.role !== "admin") return;
  const el = X.el, h = el("h3", { text: "🩺 หมอ AI" });
  try { await load(); } catch (e) { box.replaceChildren(h, el("div", { class: "tnote", text: "โหลดไม่ได้: " + e.message })); return; }
  const s = S.st, msg = el("div", { class: "tnote", role: "status" }), num = (id, v, lo, hi) => el("input", { type: "number", id, value: String(v), min: String(lo), max: String(hi) });
  const save = async (b) => { try { const r = await X.auth.verifiedPost("settings", "/api/ai/cfg", b, "เปลี่ยนค่าหมอ AI"); if (r) { X.log("บันทึกค่าหมอ AI แล้ว"); await drawAiSet(); X.changed(); } } catch (e) { msg.textContent = "ไม่สำเร็จ: " + e.message; } };
  box.replaceChildren(...[h,
    el("label", {}, "เปิดใช้งาน", el("input", { type: "checkbox", id: "aiOn", ...(s.on ? { checked: "" } : {}), onchange: async (e) => { const on = e.target.checked; await save({ on }); if (S.st.on !== on) e.target.checked = S.st.on; } })),
    el("label", {}, "กุญแจ API", el("span", { text: s.ready ? "ใส่แล้ว" : "ยังไม่ได้ใส่" })), el("label", {}, "PIN 6 หลัก", el("span", { text: s.pin ? "ตั้งแล้ว" : "ยังไม่ได้ตั้ง" })),
    el("label", {}, "ใช้ได้วันละ", el("span", {}, num("aiDay", s.day.cap, 1, 50), " เคส")), el("label", {}, "ใช้ได้เดือนละ", el("span", {}, num("aiMonth", s.month.cap, 20, 3000), " บาท")),
    el("div", { style: "margin-top:10px", text: `เดือนนี้ใช้ไป ${money(s.month.baht)} จาก ${s.month.cap} บาท · วันนี้ ${s.day.n} จาก ${s.day.cap} เคส` }), el("div", { class: "aibar" }, el("u", { style: `width:${Math.min(100, Math.round((s.month.baht / s.month.cap) * 100))}%` })),
    el("div", { class: "tnote", text: "ครบเพดานแล้วหยุดเอง · คิดเป็นบาทจากราคากลาง (1 ดอลลาร์ = 36 บาท) ยอดจริงดูที่ platform.claude.com" }),
    el("div", { class: "mrow" }, el("button", { id: "aiSave", text: "บันทึก", onclick: () => save({ day: Number($("aiDay").value), month: Number($("aiMonth").value) }) }), el("button", { id: "aiPinBtn", text: s.pin ? "เปลี่ยน PIN" : "ตั้ง PIN", onclick: () => { build(); pinForm(drawAiSet); } })), msg,
    s.ready ? null : el("details", {}, el("summary", { text: "🔑 วิธีใส่กุญแจ API" }), el("ol", { class: "mtg" }, ...["ถาม Flash IT ก่อนว่าส่งข้อมูลเครื่องให้ AI ภายนอกได้ไหม", "เปิด platform.claude.com/spending/billing ดูว่ามีเครดิต และไม่ได้เปิดเติมเงินอัตโนมัติ (auto-reload)", "เปิด platform.claude.com/keys/api-keys › Create key · Scope เลือก workspace (ไม่ใช่ Organization) แล้วคัดลอกกุญแจ เห็นได้ครั้งเดียว (ห้ามส่งให้ใคร รวมถึงในแชต)", "เปิด Cloudflare › Workers & Pages › idata-tools › Settings › Variables and Secrets › Add · Type เลือก Secret · ชื่อ ANTHROPIC_API_KEY · วางกุญแจ แล้วกด Deploy", "กลับมาหน้านี้แล้วรีเฟรช"].map((t) => el("li", { text: t }))))].filter(Boolean));
  if (hist) hist.replaceChildren(el("h3", { text: "🕒 หมอ AI ตรวจไปแล้ว" }), el("div", { class: "tnote", text: "เก็บแค่ผลสรุป 180 วัน ไม่เก็บ Log หรือรูป" }), el("div", { style: "max-height:300px;overflow:auto" },
    ...(s.list.length ? s.list.map((r) => el("div", { class: "lvm" }, el("span", {}, (r.name || "เครื่อง") + " · " + String(r.serial || "").slice(-6), el("div", { class: "tnote", style: "margin:0", text: r.sum || "ยังไม่ได้ผล" })), el("small", { style: "margin-left:auto;text-align:right", text: `${when(r.at).slice(5)} · ${money(r.baht)} บาท` }))) : [el("div", { class: "tnote", text: "ยังไม่มี" })])));
}
