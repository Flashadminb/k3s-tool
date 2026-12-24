// Login + shared settings + command verification, when the page is served by the login server (worker/index.js).
// Opened any other way (a saved file, tests) there is no server: role "local", everything allowed.
// The session itself is an HttpOnly cookie: this file never sees or stores a token.
import * as st from "./store.js";

// Settings shared by every computer and phone: the owner's copy lives on the server
export const SYNC_KEYS = ["profiles", "banned", "std", "flash", "wifi", "fieldLock", "gEmail", "names", "wallLearn", "portal", "usbIds", "appKeep", "ilPw", "ilTeach"];
export let me = { role: "local", name: "" };
export const ACT_LABEL = { delete: "ลบข้อมูล", unlock: "ปลดล็อกแอป", reset: "รีเซ็ตเครื่อง (Factory Reset)", recovery: "เข้าเมนู Recovery", uninstall: "ถอนแอป", autodelete: "เปิดลบอัตโนมัติ", settings: "เปลี่ยนค่าหลังบ้าน", adbkey: "นำเข้ากุญแจ ADB" };

/**
 * A confirm word (RESET, YES) typed with the Thai keyboard layout still on comes out as Thai letters
 * (RESET -> พำหำะ). Read it back as the keys that were pressed, so it is accepted either way.
 */
const TH_KEYS = { "ๆ": "q", "ไ": "w", "ำ": "e", "พ": "r", "ะ": "t", "ั": "y", "ี": "u", "ร": "i", "น": "o", "ย": "p", "ฟ": "a", "ห": "s", "ก": "d", "ด": "f", "เ": "g", "้": "h", "่": "j", "า": "k", "ส": "l", "ผ": "z", "ป": "x", "แ": "c", "อ": "v", "ิ": "b", "ื": "n", "ท": "m",
  "๐": "q", "ฎ": "e", "ฑ": "r", "ธ": "t", "ํ": "y", "๊": "u", "ณ": "i", "ฯ": "o", "ญ": "p", "ฤ": "a", "ฆ": "s", "ฏ": "d", "โ": "f", "ฌ": "g", "็": "h", "๋": "j", "ษ": "k", "ศ": "l", "ฉ": "c", "ฮ": "v", "ฺ": "b", "์": "n" };
export const confirmWord = (typed) => [...String(typed || "").trim()].map((ch) => TH_KEYS[ch] || ch).join("").toUpperCase();

/** fetch JSON; 401 = the session is gone -> login page */
async function raw(method, path, body, headers = {}) {
  const r = await fetch(path, { method, credentials: "same-origin", headers: { ...(body ? { "content-type": "application/json" } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401) { location.href = "/login"; throw new Error("LOGIN"); }
  return { ok: r.ok, status: r.status, j };
}
async function call(method, path, body) {
  const r = await raw(method, path, body);
  if (!r.ok) throw new Error(r.j.error || "HTTP " + r.status);
  return r.j;
}
export const apiGet = (p) => call("GET", p);
export const apiPost = (p, b) => call("POST", p, b || {});
export const apiDel = (p) => call("DELETE", p);

export async function initAuth() {
  let r;
  try { r = await fetch("/api/me", { credentials: "same-origin" }); } catch (e) { return me; }
  if (r.status === 401) { location.href = "/login"; await new Promise(() => {}); }
  if (!r.ok || !(r.headers.get("content-type") || "").includes("json")) return me;   // no login server here
  me = await r.json();
  // fresh computer or phone: settings come from the server, so it is ready to use right after login
  try {
    const s = await apiGet("/api/settings");
    for (const k of SYNC_KEYS) if (k in s) st.save(k, s[k]); else unsent.add(k);
  } catch (e) {}
  st.onSave((k) => { if (quiet || !SYNC_KEYS.includes(k)) return; saves++; if (me.role === "admin") { mine.add(k); pushSoon(); } });
  return me;
}
// Only what was changed on this page is sent. (Before, a page left open sent its old copy of everything with any small change,
// and so put back old values over newer ones from another computer: e.g. last week's iLauncher codes)
const mine = new Set(), unsent = new Set();      // unsent: the server has no such setting yet, it goes along with the next change
let quiet = false, saves = 0, sending = 0;
/** the newest value of one shared setting from the server. A change made here that is still on its way wins */
export async function pull(k) {
  if (me.role === "local" || mine.has(k) || sending) return;
  const at = saves, s = await apiGet("/api/settings");
  if (at !== saves || !(k in s)) return;
  unsent.delete(k); quiet = true; try { st.save(k, s[k]); } finally { quiet = false; }
}

let pushT = null;
function pushSoon() {
  clearTimeout(pushT);
  pushT = setTimeout(pushNow, 1200);
}
async function pushNow(ticket) {
  const out = {}, sent = [...new Set([...mine, ...unsent])];
  for (const k of sent) { const v = st.load(k, undefined); if (v !== undefined) out[k] = v; }
  const own = [...mine]; mine.clear(); let ok = false; sending++;
  try {
    const r = await raw("PUT", "/api/settings", out, ticket ? { "x-idt-ticket": ticket } : {});
    if (r.ok) { ok = true; unsent.clear(); return; }
    own.forEach((k) => mine.add(k));
    if (r.j.verify) {
      // an important back-office change: confirm the password first
      const v = await verifyDialog({ action: "settings", text: "บันทึกค่าหลังบ้านที่แก้ไว้ขึ้นระบบ (ทุกเครื่องจะได้ค่านี้)" });
      if (v) { ok = true; return pushNow(v.ticket); }
      notice("ยังไม่ได้บันทึกค่าหลังบ้านขึ้นระบบ: ค่าที่แก้ใช้ได้แค่คอมนี้ จนกว่าจะยืนยันรหัสผ่าน");
      return;
    }
    notice("บันทึกค่าหลังบ้านไม่สำเร็จ: " + (r.j.error || r.status));
  } catch (e) { if (e.message !== "LOGIN") notice("บันทึกค่าหลังบ้านไม่สำเร็จ: " + e.message); }
  finally { sending--; if (!ok) own.forEach((k) => mine.add(k)); }
}
let noticeFn = (t) => console.warn(t);
export const onNotice = (fn) => { noticeFn = fn; };
const notice = (t) => noticeFn(t);

/** POST that may need the password first (server answers verify:true): asks once, then sends again with the ticket */
export async function verifiedPost(action, path, body, text) {
  let r = await raw("POST", path, body);
  if (!r.ok && r.j.verify) {
    const v = await verifyDialog({ action, text });
    if (!v) return null;
    r = await raw("POST", path, body, v.ticket ? { "x-idt-ticket": v.ticket } : {});
  }
  if (!r.ok) throw new Error(r.j.error || "HTTP " + r.status);
  return r.j;
}
export async function logout() { try { await apiPost("/api/logout"); } catch (e) {} location.href = "/login"; }

/**
 * Ask the server before a risky command. Inside the 8-hour window it just says yes (and records it);
 * otherwise the Energy Shield window asks for the password. Factory reset always asks for the word RESET too.
 * Resolves true = go ahead, false = cancelled. Without the login server: always true.
 */
export async function guard(action, detail) {
  if (me.role === "local") return true;
  // factory reset: the word RESET was already typed in the page's own confirm box, so it is not asked again here
  const confirm = action === "reset" ? "RESET" : undefined;
  const r = await raw("POST", "/api/authorize", { action, detail, confirm });
  if (r.ok) return true;
  if (!r.j.verify) throw new Error(r.j.error || "ไม่อนุญาต");
  return !!(await verifyDialog({ action, detail }));
}

/** Always ask for the password, even inside the 8-hour window (used before wiping everything). true = confirmed */
export async function askPassword(action, detail) {
  if (me.role === "local") return true;
  return !!(await verifyDialog({ action, detail, text: "ยืนยันรหัสผ่านก่อน: คำสั่งนี้ลบข้อมูลทั้งหมดในเครื่อง" }));
}

/* ---------- Energy Shield verification window (markup in index.html: #vfy) ---------- */
const $ = (id) => document.getElementById(id);
function verifyDialog({ action, detail, text }) {
  return new Promise(async (resolve) => {
    const isReset = action === "reset";
    let inWindow = false;    // guard() only opens this window when the password is needed
    const box = $("vfy"), sh = $("vfyShield"), err = $("vfyErr"), pw = $("vfyPw"), rs = $("vfyReset"), okB = $("vfyOk");
    $("vfyWhat").textContent = (ACT_LABEL[action] || action) + (detail ? " · " + detail : "");
    $("vfyText").textContent = text || (isReset ? "ขั้นสุดท้าย: ใส่รหัสผ่านของคุณเพื่อรีเซ็ตเครื่อง" : "คำสั่งนี้ต้องยืนยันตัวตนด้วยรหัสผ่านของคุณ");
    $("vfyPwRow").hidden = inWindow; $("vfyModes").hidden = inWindow;
    rs.parentElement.hidden = true;
    pw.value = ""; rs.value = ""; err.textContent = ""; err.className = "";
    $("vfyOnce").checked = true;
    sh.className = "shield"; box.hidden = false; box.classList.remove("out");
    pw.focus();
    const state = (s, m, good) => { sh.className = "shield " + (s || ""); err.textContent = m || ""; err.className = good ? "good" : ""; };
    const close = (v) => { box.classList.add("out"); setTimeout(() => { box.hidden = true; }, 220); okB.onclick = $("vfyNo").onclick = box.onkeydown = null; resolve(v); };
    const submit = async () => {
      if (!inWindow && !pw.value) { state("bad", "ใส่รหัสผ่าน"); pw.focus(); return; }
      okB.disabled = true; state("busy", "กำลังตรวจสอบตัวตน...");
      const t0 = Date.now();
      let r;
      try {
        r = inWindow ? await raw("POST", "/api/authorize", { action, detail, confirm: "RESET" })
          : await raw("POST", "/api/verify", { action, detail, password: pw.value, remember: $("vfyRemember").checked, confirm: isReset ? "RESET" : undefined });
      } catch (e) { okB.disabled = false; state("bad", e.message === "LOGIN" ? "" : "ติดต่อระบบไม่ได้"); return; }
      await new Promise((x) => setTimeout(x, Math.max(0, 650 - (Date.now() - t0))));
      okB.disabled = false;
      if (r.ok) {
        if (r.j.verifiedUntil) me.verifiedUntil = r.j.verifiedUntil;
        state("ok", r.j.verifiedUntil ? "ยืนยันแล้ว ใช้คำสั่งสำคัญได้ถึง " + new Date(r.j.verifiedUntil).toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" }) : "ยืนยันตัวตนแล้ว", true);
        setTimeout(() => close({ ticket: r.j.ticket || "" }), 700);
        return;
      }
      if (r.j.locked) { state("bad", r.j.error); setTimeout(() => { location.href = "/login"; }, 2500); return; }
      if (r.j.verify && inWindow) { inWindow = false; $("vfyPwRow").hidden = false; $("vfyModes").hidden = false; state("bad", "การยืนยันหมดอายุแล้ว ใส่รหัสผ่านอีกครั้ง"); pw.focus(); return; }
      state("bad", r.j.error || "ไม่สำเร็จ"); pw.value = ""; pw.focus();
    };
    okB.onclick = submit;
    $("vfyNo").onclick = () => close(null);
    box.onkeydown = (e) => { if (e.key === "Enter") submit(); if (e.key === "Escape") close(null); };
  });
}
