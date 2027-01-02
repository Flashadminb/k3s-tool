// Runs the login server (worker/index.js) locally with a local D1 database and checks the account system:
// first owner, invitations (link + code, single use), login + remember me, 3-strike lock, owner management,
// command verification (8 h / once / RESET), shared settings, protected files, and the page in a browser.
import { unstable_dev } from "wrangler";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { rmSync, readFileSync } from "node:fs";
const require0 = createRequire(import.meta.url);

execFileSync("node", ["build.mjs"], { stdio: "ignore" });
execFileSync("node", ["scripts/make-site.mjs"], { stdio: "ignore" });
rmSync(".wrangler/state", { recursive: true, force: true });

const SETUP = "first-owner-code-123", MONT = "monitor-token-".padEnd(40, "x");
// a small fake Telegram
const tgSent = [], tgSrv = require0("node:http").createServer((q, r) => { let b = ""; q.on("data", (d) => (b += d)); q.on("end", () => { const m = q.url.split("/").pop(); if (m === "sendMessage") tgSent.push(JSON.parse(b)); r.end(JSON.stringify({ ok: true, result: m === "getUpdates" ? [{ my_chat_member: { chat: { id: -77, type: "group", title: "ทีมฮับ" }, new_chat_member: { status: "member" } } }] : { username: "hub_bot" } })); }); });
await new Promise((r) => tgSrv.listen(0, "localhost", r));
// a small fake Claude: answers from a list, keeps what it was asked
const aiAsked = [], aiNext = [], aiSrv = require0("node:http").createServer((q, r) => { let b = ""; q.on("data", (d) => (b += d)); q.on("end", () => {
  aiAsked.push({ url: q.url, head: q.headers, b: JSON.parse(b) }); const n = aiNext.shift() || { status: 500, body: { type: "error", error: { type: "api_error", message: "nothing left" } } };
  setTimeout(() => { r.writeHead(n.status || 200, { "content-type": "application/json", "x-should-retry": "false" }); r.end(JSON.stringify(n.body)); }, n.wait || 0); }); });
await new Promise((r) => aiSrv.listen(0, "localhost", r));
const w = await unstable_dev("worker/index.js", { config: "wrangler.toml", vars: { SETUP_CODE: SETUP, PBKDF2_ITER: "10000", MON_TOKEN: MONT, TG_TOKEN: "123456789:" + "A".repeat(35), TG_API: `http://localhost:${tgSrv.address().port}`, ANTHROPIC_API_KEY: "sk-ant-test-key", AI_API: `http://localhost:${aiSrv.address().port}` }, ip: "localhost", experimental: { disableExperimentalWarning: true }, logLevel: "warn" });
const base = `http://localhost:${w.port}`;

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log("  ok  " + m); } else { fail++; console.log("  FAIL " + m); } };
const req = async (path, { method = "GET", body, cookie, type = "application/json", headers = {} } = {}) => {
  const r = await fetch(base + path, { method, redirect: "manual", headers: { ...(body !== undefined ? { "content-type": type } : {}), ...(cookie ? { cookie } : {}), ...headers }, body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body) });
  const text = await r.text();
  let j = null; try { j = JSON.parse(text); } catch (e) {}
  const sc = r.headers.get("set-cookie") || "";
  const c = sc.match(/idt=([^;]+)/);
  return { status: r.status, j, text, cookie: c && c[1] ? "idt=" + c[1] : "", setCookie: sc, loc: r.headers.get("location") || "" };
};
const post = (path, body, cookie, headers) => req(path, { method: "POST", body, cookie, headers });
const prof = (u, pw = "employee-pass-1") => ({ first: "สมชาย", last: "ใจดี", nick: "ชาย", username: u, password: pw, confirm: pw });

try {
  console.log("protected site");
  let r = await req("/");
  ok(r.status === 302 && r.loc.endsWith("/login"), "tool page needs login");
  for (const f of ["/index.html", "/classic.html", "/preview.html"]) ok((await req(f)).status === 302, `${f} not served without login`);
  ok((await req("/api/settings")).status === 401 && (await req("/api/users")).status === 401, "internal APIs refuse anonymous calls");
  ok((await req("/manifest.webmanifest")).status === 200, "install-as-app files stay public");
  const ver = await req("/version.txt"); ok(ver.status === 200 && /^[0-9a-f]{12}\n$/.test(ver.text) && readFileSync("dist/k3s-tool.html", "utf8").includes(`content="${ver.text.trim()}"`) && readFileSync("dist/classic.html", "utf8").includes(`content="${ver.text.trim()}"`), "the number of the page online is public, says nothing else, and is the one in both pages");

  console.log("first owner");
  ok((await req("/login")).text.includes("สร้างบัญชีเจ้าของระบบ"), "first visit offers owner setup");
  ok((await post("/api/setup", { code: "wrong-code-0000", ...prof("boss", "owner-pass-1") })).status === 403, "setup needs the setup code");
  r = await post("/api/setup", { code: SETUP, ...prof("boss", "owner-pass-1"), nick: "Best" });
  const owner = r.cookie;
  ok(r.status === 200 && owner, "owner account created and logged in");
  ok((await post("/api/setup", { code: SETUP, ...prof("boss2", "owner-pass-2") })).status === 409, "a second owner cannot be set up");
  ok((await req("/login")).text.includes("จำฉันไว้"), "login page has username, password and remember me");
  r = await req("/", { cookie: owner });
  ok(r.status === 200 && r.text.includes("IDATA TOOLS"), "owner gets the tool");
  ok((await req("/api/me", { cookie: owner })).j.role === "admin", "owner role");
  ok((await req("/api/login", { method: "POST", body: "username=boss&password=x", type: "application/x-www-form-urlencoded" })).status === 415, "form posts from other sites refused");
  ok((await post("/api/login", { username: "boss", password: "owner-pass-1" }, null, { origin: "https://evil.example" })).status === 403, "requests from another origin refused");

  console.log("invitations");
  r = await post("/api/invites", { first: "สมชาย", nick: "ชาย", message: "ยินดีต้อนรับสู่ทีม", days: 3 }, owner);
  const inv1 = r.j;
  ok(r.status === 200 && /\/invite\/[\w-]{40,}$/.test(inv1.link) && /^[A-Z2-9]{5}-[A-Z2-9]{5}$/.test(inv1.code), "owner creates a personal link and a code");
  const token = inv1.link.split("/invite/")[1];
  r = await req("/invite/" + token);
  ok(r.status === 200 && r.text.includes("ยินดีต้อนรับสู่ทีม") && r.text.includes('value="สมชาย"'), "invite link opens with the owner's message and pre-filled name");
  ok((await req("/invite/" + token)).text.includes("สมัครและเข้าใช้งาน"), "opening the link does not use it up");
  const list0 = (await req("/api/invites", { cookie: owner })).j;
  ok(list0[0].status === "pending" && list0[0].opened_at && !("token_hash" in list0[0]), "invite list shows opened, never the secret");
  ok((await post("/api/invite/accept", { token, ...prof("somchai"), confirm: "different-1" })).status === 400, "password and confirm must match");
  r = await post("/api/invite/accept", { token, ...prof("SomChai") });
  const emp = r.cookie;
  ok(r.status === 200 && emp, "employee signs up and is in at once (no approval)");
  ok((await req("/api/me", { cookie: emp })).j.name === "ชาย" && (await req("/api/me", { cookie: emp })).j.role === "staff", "nickname shown, employee role");
  ok((await post("/api/invite/accept", { token, ...prof("other1") })).status === 410, "used link cannot sign up another account");
  ok((await post("/api/invite/accept", { code: inv1.code, ...prof("other2") })).status === 410, "its code is dead too");
  ok((await req("/invite/" + token)).text.includes("ใช้ไม่ได้แล้ว"), "used link page says it is no longer valid");
  // code route
  const inv2 = (await post("/api/invites", { nick: "นก" }, owner)).j;
  ok((await post("/api/invite/check", { code: inv2.code.toLowerCase().replace("-", " ") })).j.nickname === "นก", "invite code accepted (any case / spacing)");
  ok((await post("/api/invite/accept", { code: inv2.code, ...prof("somchai") })).status === 409, "username already taken refused (invite kept)");
  r = await post("/api/invite/accept", { code: inv2.code, ...prof("nok", "nok-pass-12") });
  ok(r.status === 200, "sign up with the code");
  ok((await post("/api/invite/check", { code: inv2.code })).status === 410, "code single use");
  // two people racing for one invitation
  const inv3 = (await post("/api/invites", {}, owner)).j;
  const t3 = inv3.link.split("/invite/")[1];
  const race = await Promise.all([post("/api/invite/accept", { token: t3, ...prof("race1") }), post("/api/invite/accept", { token: t3, ...prof("race2") })]);
  ok(race.filter((x) => x.status === 200).length === 1, "only one sign-up wins an invitation");
  const inv4 = (await post("/api/invites", {}, owner)).j;
  ok((await post("/api/invites/revoke", { id: inv4.id }, owner)).status === 200 && (await post("/api/invite/check", { code: inv4.code })).status === 410, "owner can cancel an invitation");
  ok((await post("/api/invites", {}, emp)).status === 403, "employees cannot invite");

  console.log("login, remember me, logout");
  r = await post("/api/login", { username: "somchai", password: "employee-pass-1", remember: false });
  ok(r.status === 200 && !/Max-Age/i.test(r.setCookie) && /HttpOnly/.test(r.setCookie) && /Secure/.test(r.setCookie) && /SameSite=Strict/.test(r.setCookie), "without remember me: browser-session cookie, HttpOnly Secure SameSite");
  r = await post("/api/login", { username: "somchai", password: "employee-pass-1", remember: true });
  const empRemember = r.cookie;
  ok(/Max-Age=3456/.test(r.setCookie), "remember me: long-lived cookie");
  ok((await post("/api/logout", {}, empRemember)).status === 200 && (await req("/api/me", { cookie: empRemember })).status === 401, "logout ends that session on the server");

  console.log("3 wrong passwords lock the account (counted on the server)");
  r = await post("/api/login", { username: "nok", password: "wrong-1" });
  ok(r.status === 401 && r.j.error.includes("เหลืออีก 2"), "wrong password shows tries left");
  await post("/api/login", { username: "nok", password: "wrong-2" }, null, { "user-agent": "other browser" });
  r = await post("/api/login", { username: "nok", password: "wrong-3" });
  ok(r.status === 403 && r.j.error === "บัญชีถูกระงับ กรุณาติดต่อเจ้าของระบบ", "third wrong try (from another browser too) locks");
  ok((await post("/api/login", { username: "nok", password: "nok-pass-12" })).status === 403, "right password no longer gets in");
  let users = (await req("/api/users", { cookie: owner })).j;
  const nok = users.find((u) => u.username === "nok");
  ok(nok.locked_at, "owner sees the lock");
  const ev = (await req("/api/events?user=" + nok.id, { cookie: owner })).j;
  ok(ev.some((e) => e.type === "locked") && ev.filter((e) => e.type === "login_fail").length === 3, "lock recorded with the failed tries");
  ok((await post("/api/users/unlock", { id: nok.id }, owner)).status === 200 && (await post("/api/login", { username: "nok", password: "nok-pass-12" })).status === 200, "owner unlocks, the person gets in again");
  ok((await req("/api/events?user=" + nok.id, { cookie: owner })).j.some((e) => e.type === "unlocked"), "unlock recorded");

  console.log("owner manages members");
  users = (await req("/api/users", { cookie: owner })).j;
  ok(users.every((u) => !("pw_hash" in u)) && !JSON.stringify(users).includes("pbkdf2"), "member list never contains passwords or hashes");
  const som = users.find((u) => u.username === "somchai");
  ok((await post("/api/users/update", { id: som.id, username: "somchai.j", first: "สมชาย", last: "ใจดีมาก", nick: "ชายJ" }, owner)).status === 200, "owner edits a member and changes the username");
  ok((await post("/api/login", { username: "somchai.j", password: "employee-pass-1" })).status === 200, "new username works");
  r = await post("/api/users/password", { id: som.id, generate: true }, owner);
  ok(r.status === 200 && /^[A-Z2-9]{10}$/.test(r.j.password), "owner sets a new password (shown once)");
  ok((await req("/api/me", { cookie: emp })).status === 401, "password reset ends the member's sessions");
  r = await post("/api/login", { username: "somchai.j", password: r.j.password });
  const emp2 = r.cookie;
  ok(r.status === 200, "member logs in with the new password");
  ok((await post("/api/users/revoke", { id: som.id }, owner)).j.revoked >= 1 && (await req("/api/me", { cookie: emp2 })).status === 401, "owner ends all the member's sessions");
  ok((await post("/api/users/status", { id: som.id, active: false }, owner)).status === 200 && (await post("/api/login", { username: "somchai.j", password: "x" })).j.error === "บัญชีถูกระงับ กรุณาติดต่อเจ้าของระบบ", "disabled account cannot log in");
  await post("/api/users/status", { id: som.id, active: true }, owner);
  ok((await post("/api/users", { username: "direct", first: "ก", last: "ข", nick: "ค", password: "direct-pass-1" }, owner)).status === 200, "owner adds an account directly");
  const direct = (await req("/api/users", { cookie: owner })).j.find((u) => u.username === "direct");
  ok((await req("/api/users?id=" + direct.id, { method: "DELETE", cookie: owner })).status === 200 && (await post("/api/login", { username: "direct", password: "direct-pass-1" })).status === 401, "owner deletes an account");
  ok((await req("/api/users", { cookie: (await post("/api/login", { username: "nok", password: "nok-pass-12" })).cookie })).status === 403, "employees cannot see members");

  console.log("own profile and password");
  let nokC = (await post("/api/login", { username: "nok", password: "nok-pass-12" })).cookie;
  const nokOther = (await post("/api/login", { username: "nok", password: "nok-pass-12" })).cookie;
  ok((await post("/api/me/profile", { first: "นกน้อย", last: "บินได้", nick: "นกๆ" }, nokC)).status === 200 && (await req("/api/me", { cookie: nokC })).j.name === "นกๆ", "employee edits own profile");
  ok((await post("/api/me/password", { old: "nok-pass-12", password: "nok-pass-34" }, nokC)).status === 200, "employee changes own password");
  ok((await req("/api/me", { cookie: nokOther })).status === 401 && (await req("/api/me", { cookie: nokC })).status === 200, "other devices logged out, this one stays");

  console.log("command verification");
  r = await post("/api/authorize", { action: "unlock" }, nokC);
  ok(r.status === 403 && r.j.verify, "risky command without verification refused by the server");
  r = await post("/api/verify", { action: "unlock", password: "wrong-pass", remember: true }, nokC);
  ok(r.status === 422 && r.j.error.includes("เหลืออีก 2"), "wrong password on verification counts too");
  r = await post("/api/verify", { action: "unlock", password: "nok-pass-34", remember: false }, nokC);
  ok(r.status === 200 && !r.j.verifiedUntil, "verify this time only");
  ok((await post("/api/authorize", { action: "delete" }, nokC)).status === 403, "'this time only' does not open later commands");
  r = await post("/api/verify", { action: "delete", password: "nok-pass-34", remember: true }, nokC);
  ok(r.status === 200 && Math.abs(r.j.verifiedUntil - Date.now() - 8 * 3600e3) < 60e3, "remember for 8 hours");
  ok((await post("/api/authorize", { action: "unlock" }, nokC)).status === 200, "inside 8 h: no password needed");
  ok((await post("/api/authorize", { action: "reset" }, nokC)).j.needReset && (await post("/api/authorize", { action: "reset", confirm: "RESET" }, nokC)).status === 200, "factory reset still needs RESET typed");
  const nokSame = nokC;
  const fresh = (await post("/api/login", { username: "nok", password: "nok-pass-34" })).cookie;
  ok((await post("/api/authorize", { action: "unlock" }, fresh)).status === 403, "verification belongs to its session, not the account");
  await post("/api/logout", {}, nokSame);
  nokC = (await post("/api/login", { username: "nok", password: "nok-pass-34" })).cookie;
  ok((await post("/api/authorize", { action: "unlock" }, nokC)).status === 403, "logout ends the verification");
  await post("/api/verify", { action: "unlock", password: "nok-pass-34", remember: true }, nokC);
  await post("/api/me/password", { old: "nok-pass-34", password: "nok-pass-56" }, nokC);
  ok((await post("/api/authorize", { action: "unlock" }, nokC)).status === 403, "password change ends the verification");
  ok((await post("/api/authorize", { action: "settings" }, nokC)).status === 403 && (await post("/api/verify", { action: "settings", password: "nok-pass-56" }, nokC)).status === 403, "employees cannot verify for back-office settings");
  const actEv = (await req("/api/events?user=" + nok.id, { cookie: owner })).j;
  ok(actEv.some((e) => e.type === "action" && e.detail.includes("ปลดล็อกแอป")), "authorized commands are recorded");

  console.log("shared settings");
  r = await req("/api/settings", { method: "PUT", cookie: owner, body: { wifi: [{ ssid: "Hub", pass: "secret12", sec: "wpa2" }] } });
  ok(r.status === 403 && r.j.verify, "important settings change needs verification");
  ok((await req("/api/settings", { method: "PUT", cookie: owner, body: { names: { A1: "Desk-1" } } })).status === 200, "device nicknames save without a password");
  r = await post("/api/verify", { action: "settings", password: "owner-pass-1", remember: false }, owner);
  ok(r.status === 200 && r.j.ticket, "one-time ticket for one settings save");
  ok((await req("/api/settings", { method: "PUT", cookie: owner, body: { wifi: [{ ssid: "Hub", pass: "secret12", sec: "wpa2" }] }, headers: { "x-idt-ticket": r.j.ticket } })).status === 200, "settings saved with the ticket");
  ok((await req("/api/settings", { method: "PUT", cookie: owner, body: { wifi: [] }, headers: { "x-idt-ticket": r.j.ticket } })).status === 403, "ticket works once");
  ok((await req("/api/settings", { cookie: nokC })).j.wifi[0].ssid === "Hub", "members get the shared settings on any computer");
  ok((await req("/api/settings", { method: "PUT", cookie: nokC, body: {} })).status === 403, "members cannot change shared settings");

  console.log("shared ADB keys");
  const fakeKey = "A".repeat(1600), fakeKey2 = "B".repeat(1600);
  r = await post("/api/adbkeys", { keys: [fakeKey] }, nokC);
  ok(r.status === 403 && r.j.verify, "importing ADB keys needs the password");
  r = await post("/api/verify", { action: "adbkey", password: "nok-pass-56", remember: false }, nokC);
  ok((await post("/api/adbkeys", { keys: [fakeKey, fakeKey, fakeKey2], label: "old site" }, nokC, { "x-idt-ticket": r.j.ticket })).j.added === 2, "keys imported once each with the one-time ticket");
  ok((await req("/api/adbkeys", { cookie: owner })).j.length === 2 && (await req("/api/adbkeys", { cookie: nokC })).j[0].k === fakeKey, "every member's browser gets the shared keys");
  ok((await req("/api/adbkeys")).status === 401, "keys never served without login");
  ok((await post("/api/adbkeys/primary", { k: "P".repeat(1600) }, nokC)).j.created && !(await post("/api/adbkeys/primary", { k: "Q".repeat(1600) }, owner)).j.created, "hub main key made once only");
  ok((await req("/api/adbkeys", { cookie: nokC })).j[0].id === "primary", "main key comes first (it is the one a device is asked to allow)");

  console.log("hub-wide device register");
  ok((await post("/api/devices", { serial: "K3S0001", name: "BG 07", model: "K3S", android: "12", hubKey: false }, nokC)).status === 200, "a member's browser reports a device");
  ok((await post("/api/devices", { serial: "K3S0001", battery: "80%", hubKey: null }, owner)).status === 200, "another browser updates it");
  let dv = (await req("/api/devices", { cookie: nokC })).j;
  ok(dv.length === 1 && dv[0].name === "BG 07" && dv[0].battery === "80%" && dv[0].hub_key === 0 && dv[0].last_user === "boss", "fields merged, unknown key status keeps the old one, last user kept");
  await post("/api/devices", { serial: "K3S0001", hubKey: true }, nokC);
  ok((await req("/api/devices", { cookie: owner })).j[0].hub_key === 1, "key status updated when known");
  // Wi-Fi MAC (made-up numbers): kept, the "used to connect" one moves to the history when it changes, an older read never wins
  await post("/api/devices", { serial: "K3S0001", wifiMac: "a0:b1:c2:00:00:01", wifiMacUsed: "DA:00:00:00:00:01", macSeenAt: 1000 }, nokC);
  dv = (await req("/api/devices", { cookie: owner })).j[0];
  ok(dv.wifi_mac === "A0:B1:C2:00:00:01" && dv.wifi_mac_used === "DA:00:00:00:00:01" && dv.mac_seen_at === 1000, "Wi-Fi MAC kept in capitals");
  await post("/api/devices", { serial: "K3S0001", battery: "70%" }, owner);
  ok((await req("/api/devices", { cookie: owner })).j[0].wifi_mac === "A0:B1:C2:00:00:01", "an update without MAC keeps it");
  await post("/api/devices", { serial: "K3S0001", wifiMac: "A0:B1:C2:00:00:01", wifiMacUsed: "DE:00:00:00:00:02", macSeenAt: 2000 }, nokC);
  dv = (await req("/api/devices", { cookie: owner })).j[0];
  ok(dv.wifi_mac_used === "DE:00:00:00:00:02" && JSON.parse(dv.mac_hist)[0].mac === "DA:00:00:00:00:01", "changed connect MAC: old one kept in history");
  await post("/api/devices", { serial: "K3S0001", wifiMacUsed: "DA:00:00:00:00:01", macSeenAt: 1500 }, owner);
  ok((await req("/api/devices", { cookie: owner })).j[0].wifi_mac_used === "DE:00:00:00:00:02", "an older read does not put back an old number");
  await post("/api/devices", { serial: "K3S0001", wifiMac: "02:00:00:00:00:00", wifiMacUsed: "nonsense", macSeenAt: 3000 }, owner);
  ok((await req("/api/devices", { cookie: owner })).j[0].wifi_mac === "A0:B1:C2:00:00:01", "hidden/bad MAC values are not stored");
  await post("/api/devices", { serial: "K3S0001", wifiAddr: "10.1.2.3:5555", wifiAddrAt: 5000 }, nokC);
  await post("/api/devices", { serial: "K3S0001", wifiAddr: "10.1.2.9:5555", wifiAddrAt: 4000 }, owner);
  await post("/api/devices", { serial: "K3S0001", wifiAddr: "8.8.8.8:5555", wifiAddrAt: 9000 }, owner);
  await post("/api/devices", { serial: "K3S0001", wifiAddr: "10.1.2.4:22", wifiAddrAt: 9000 }, owner);
  dv = (await req("/api/devices", { cookie: owner })).j[0];
  ok(dv.wifi_addr === "10.1.2.3:5555" && dv.wifi_since === 5000, "wireless address shared with every computer: newest wins, only own-network device ports");
  await post("/api/devices", { serial: "K3S0001", wifiAddr: "10.1.2.7:5555", wifiAddrAt: 6000 }, owner);
  dv = (await req("/api/devices", { cookie: nokC })).j[0];
  ok(dv.wifi_addr === "10.1.2.7:5555" && dv.wifi_since === 5000, "a new address keeps the time it was first added (NEW mark)");
  ok((await post("/api/mon/job", { serial: "K3S0001", kind: "install" }, nokC)).status === 200 && (await req("/api/mon", { cookie: owner })).j.jobs[0].k === "install", "a running job shows to everybody");
  await post("/api/mon/job", { serial: "K3S0001", kind: "" }, nokC);
  { const t = Math.floor(Date.now() / 1000) * 1000 - 60000, seen = async () => (await req("/api/mon/hist?serial=PWR1", { cookie: owner })).j.l.filter((x) => x.k === "pwr").map((x) => x.at).join();
    await post("/api/mon/pwr", { serial: "PWR1", at: [t, t - 5000, 5, "x", t + 9e9] }, nokC); await post("/api/mon/pwr", { serial: "PWR1", at: [t] }, owner); ok(await seen() === [t, t - 5000].join(), "a long press on the power button is in the history once, whoever sends it; impossible times are left out");
    ok((await post("/api/mon/pwr", { serial: "a b", at: [t] }, nokC)).status === 400 && (await post("/api/mon/pwr", { serial: "PWR1", at: [t] }, "")).status === 401, "a wrong device or no login: refused");
    const all = async () => (await req("/api/mon/hist?serial=PWR2", { cookie: owner })).j.l.map((x) => [x.k, x.at, x.v.r]); await post("/api/mon/pwr", { serial: "PWR2", at: [], off: [[t, "user"], [t + 1000, "re"], [t, "x"], ["y", "re"], 5] }, nokC);
    for (const [at, r] of [[t + 60000, "user"], [t + 61500, "user"], [t + 30000, "none"], [5, "user"]]) await post("/api/mon/pwr", { serial: "PWR2", why: { at, r } }, nokC);
    ok(JSON.stringify(await all()) === JSON.stringify([["why", t + 60000, "user"], ["shut", t + 1000, "re"], ["shut", t, "user"]]), "switched off in the menu, and why it was off: each once, nonsense left out: " + JSON.stringify(await all())); }
  { const seen = async () => (await req("/api/mon/hist?serial=ACT1", { cookie: owner })).j.l; await post("/api/mon/act", { serial: "ACT1", kind: "ilout" }, nokC); await post("/api/mon/act", { serial: "ACT1", kind: "del", n: 42, by: "x" }, nokC); const l = await seen();
    ok(l.length === 2 && l.some((x) => x.k === "ilout") && l.find((x) => x.k === "del").v.n === 42 && !!l[0].v.by && l[0].v.by !== "x", "what is done from a page is in the history of the device, with the name of who did it: " + JSON.stringify(l.map((x) => [x.k, x.v.n])));
    ok((await post("/api/mon/act", { serial: "ACT1", kind: "down" }, nokC)).status === 400 && (await post("/api/mon/act", { serial: "a b", kind: "del" }, nokC)).status === 400 && (await post("/api/mon/act", { serial: "ACT1", kind: "del" }, "")).status === 401 && (await seen()).length === 2, "another kind, a wrong device or no login: refused"); }
  ok((await req("/api/mon", { cookie: owner })).j.jobs.length === 0 && (await post("/api/mon/job", { serial: "K3S0001", kind: "rm" }, nokC)).status === 400, "job done: gone again; unknown kinds refused");
  ok((await post("/api/devices", { serial: "bad serial!" }, nokC)).status === 400, "bad serial refused");
  ok((await req("/api/devices")).status === 401, "register not served without login");
  ok((await req("/api/devices?serial=K3S0001", { method: "DELETE", cookie: nokC })).status === 403, "members cannot delete from the register");

  console.log("device tracker (made-up access point numbers)");
  ok((await post("/api/tracker/enroll", { serial: "K3S0001" })).status === 401, "enrolling needs login");
  r = await post("/api/tracker/enroll", { serial: "K3S0001" }, nokC);
  const tk1 = r.j && r.j.key;
  ok(r.status === 200 && tk1 && tk1.length >= 40 && /^http/.test(r.j.url), "a member's browser gets a key for the device");
  ok((await post("/api/t/report", { key: "x".repeat(40), items: [{ ev: "beat" }] })).status === 404, "an unknown key is refused");
  ok((await req("/api/t/report", { method: "POST", body: "key=" + tk1, type: "application/x-www-form-urlencoded" })).status === 415, "reports must be JSON");
  r = await post("/api/t/report", { key: tk1, v: "0.1.1", items: [{ t: Date.now() - 1000, ev: "install", bssid: "aa:00:00:00:00:10", rssi: -55, bat: 80, chg: 0, scr: 1, wifi: 1, loc: 1, near: [{ b: "ab:00:00:00:00:11", r: -70 }, { b: "bad", r: -60 }, { b: "AA:00:00:00:00:12", r: -200 }] }] });
  ok(r.status === 200 && r.j.next === 180, "the app reports without a login and is told every 3 minutes");
  let tr = (await req("/api/tracker", { cookie: owner })).j;
  ok(tr.length === 1 && tr[0].serial === "K3S0001" && tr[0].bssid === "AA:00:00:00:00:10" && tr[0].battery === 80 && tr[0].name === "BG 07" && tr[0].app_ver === "0.1.1" && !("key_hash" in tr[0]), "latest position shown with the device name, key not shown");
  ok(tr[0].near === '[["AB:00:00:00:00:11",-70]]', "other access points heard are kept (bad MAC and impossible signal dropped)");
  await post("/api/t/report", { key: tk1, items: [{ t: Date.now() - 500, ev: "beat", bssid: "AA:00:00:00:00:10", bat: 79 }] });
  await post("/api/t/report", { key: tk1, items: [{ t: Date.now() - 400, ev: "beat", bssid: "02:00:00:00:00:00", bat: 78, loc: 0 }, { t: Date.now() - 300, ev: "ap", bssid: "AA:00:00:00:00:22", bat: 78 }, { t: Date.now() - 200, ev: "off", bat: 77 }] });
  tr = (await req("/api/tracker", { cookie: nokC })).j[0];
  ok(tr.bssid === "AA:00:00:00:00:22" && tr.ev === "off" && tr.battery === 77, "queued reports: newest wins, last event kept, hidden AP number ignored");
  const hist = (await req("/api/tracker/hist?serial=K3S0001", { cookie: nokC })).j;
  ok(hist.length === 3 && hist.map((h) => h.ev).join() === "off,ap,install", "history keeps changes only, not plain heartbeats");
  ok((await req("/api/tracker/hist?serial=K3S0001&since=" + (Date.now() + 5000), { cookie: nokC })).j.length === 0 && (await req("/api/tracker", { cookie: nokC })).j[0].near === null, "history can be cut by time; near is cleared when the newest report has none");
  // live screen: owner decides who, every opening is written down
  {
    const st = (c) => post("/api/live/start", { serial: "K3S0001", name: "ทดสอบ" }, c), who = async () => (await req("/api/live", { cookie: owner })).j;
    ok((await st(nokC)).status === 403 && (await req("/api/me", { cookie: nokC })).j.live === false && (await req("/api/live", { cookie: nokC })).status === 403, "live screen: a member may not open it at first, nor see the record");
    const u = (await who()).users.find((x) => !x.live), all = (await req("/api/users", { cookie: owner })).j, nid = all.find((x) => x.username === "nok").id;
    ok(u && (await post("/api/live/allow", { id: nid, on: true }, nokC)).status === 403, "a member cannot allow himself");
    await post("/api/live/allow", { id: nid, on: true }, owner);
    const a = await st(nokC), b = await st(owner); await post("/api/live/end", { id: b.j.id }, nokC); await post("/api/live/end", { id: a.j.id }, nokC);
    const l = (await who()).log; ok((await req("/api/me", { cookie: nokC })).j.live === true && l.length === 2 && l.filter((x) => x.end_at).length === 1, "allowed by the owner: opened and closed are written down, nobody ends another's");
    { const cam = (id, k, c) => post("/api/live/cam", { id, cam: k }, c), m = await st(nokC), o = await st(owner), no = await cam(m.j.id, "back", nokC), a1 = await cam(o.j.id, "back", owner), a2 = await cam(o.j.id, "front", owner), a3 = await cam(o.j.id, "front", owner), odd = await cam(o.j.id, "x", owner), theirs = await cam(m.j.id, "back", owner);
      await post("/api/live/end", { id: o.j.id }, owner); const late = await cam(o.j.id, "back", owner), l2 = (await who()).log;
      ok(no.status === 403 && a1.status === 200 && a2.status === 200 && a3.status === 200 && odd.status === 400 && theirs.status === 409 && late.status === 409, "camera: the owner only, on the owner's own open window");
      ok(l2.filter((x) => x.cam).length === 1 && l2.find((x) => x.cam).cam === "back,front", "which cameras were opened is written in the same line"); }
    await post("/api/live/allow", { id: nid, on: false }, owner); ok((await st(nokC)).status === 403, "taken back: refused at once");
  }
  // find mode: the owner's computer starts a search, a phone without login walks with its token (worker/find.js)
  {
    const start = (serial, c = owner) => post("/api/find/start", { serial, name: "ทดสอบ " + serial }, c), beat = (id, b, c = owner) => post("/api/find/beat", { id, link: true, ...b }, c), F = (tok, act, b = {}, h) => post(`/f/${tok}/${act}`, b, null, h);
    ok((await start("K3S0001", nokC)).status === 403 && (await start("K3S0001", null)).status === 401 && (await req("/api/find", { cookie: nokC })).status === 403, "find: only the owner starts a search");
    const a = (await start("K3S0001")).j, b = (await start("K3S0002")).j, page = await req("/f/" + a.token);
    ok(/^[\w-]{22}$/.test(a.token) && a.uuid !== b.uuid && a.token !== b.token && a.end > Date.now() + 55 * 60e3, "two searches at once, each with its own code");
    ok(page.status === 200 && page.text.includes("เดินหาเครื่อง") && !page.text.includes("K3S0001") && !page.text.includes(a.uuid) && !page.setCookie, "the phone's page opens without login and says nothing by itself");
    ok((await F(a.token, "s")).j.st === "start", "the phone sees that the device is being told");
    const area = { t: "AP 15 - AP 16", n: "แถวล่าง", go: "AP 15 - 16", at: Date.now(), dots: [["15", 347, 421, 1], ["<b>", "x", 1e9, 0]], secret: "x" };
    await beat(a.id, { st: "send", area });
    const s1 = (await F(a.token, "s", { lv: 4 })).j, s2 = (await F(b.token, "s")).j;
    ok(s1.open && s1.st === "send" && s1.uuid === a.uuid && s1.area.t === "AP 15 - AP 16" && s1.link && s1.pc && s2.uuid === b.uuid && s2.area === null, "each phone gets its own device: name, area, signal code");
    ok(!JSON.stringify(s1).includes("K3S0001".toLowerCase()) && !("serial" in s1) && !("id" in s1) && !("secret" in s1.area) && s1.area.dots[1][1] === 0 && s1.area.dots[1][2] === 2000, "no serial, no inner id, and the area holds only what belongs there");
    ok((await beat(a.id, { st: "send" })).j.look.lv === 4 && (await beat(b.id, { st: "start" })).j.look === null, "the computer sees that a phone is listening and how strong it is");
    ok((await F(a.token, "ring", { on: true })).j.ring === 30000 && (await beat(a.id, {})).j.ring && (await F(b.token, "ring", { on: true })).status === 200 && !(await beat(a.id, {})).j.ring && (await beat(b.id, {})).j.ring && (await F(b.token, "s")).j.ring > 25000, "a phone can make its device ring; one rings at a time");
    await F(b.token, "ring", { on: false }); ok(!(await beat(b.id, {})).j.ring, "and stop it");
    await beat(b.id, { st: "fail", why: "เปิดบลูทูธไม่ได้", link: false }); const s3 = (await F(b.token, "s")).j; ok(s3.st === "fail" && s3.why === "เปิดบลูทูธไม่ได้" && !s3.link, "a device that cannot send is not called 'out of range'");
    ok((await F(a.token, "found")).status === 200 && (await F(a.token, "s")).j.found > 0 && !(await F(a.token, "s")).j.uuid && (await beat(a.id, { st: "send" })).j.found > 0 && (await F(b.token, "s")).j.open, "found: closed on every screen, the other search goes on");
    ok((await F(a.token, "ring", { on: true })).status === 410, "a closed search takes no more orders");
    const c2 = (await start("K3S0002")).j; ok(!(await F(b.token, "s")).j.open && (await F(c2.token, "s")).j.open, "a new search for the same device closes the older one");
    ok((await post("/api/find/stop", { id: c2.id }, owner)).status === 200 && !(await F(c2.token, "s")).j.open && !(await F(c2.token, "s")).j.found, "stopped by the owner");
    ok((await F("x".repeat(22), "s")).status === 404 && (await F("short", "s")).status === 404 && (await req("/f/" + c2.token + "/s")).status === 404 && (await req("/api/settings")).status === 401 && (await F(c2.token, "s", {}, { origin: "https://evil.example" })).status === 403, "a wrong token opens nothing, and a token opens nothing else");
    ok((await req("/f/app.apk")).status === 404 && (await req("/find/idata-find.apk")).status === 302, "no app file built here: said plainly");
    { const num = (b, c = owner) => post("/api/find/num", b, c), N = "C4:12:AB:00:11:22"; ok((await num({ serial: "K3S0007", addr: N, on: true }, nokC)).status === 403 && (await num({ serial: "K3S0007", addr: "x" })).status === 400 && (await post("/api/find/start", { serial: "K3S0007", name: "x", call: true }, owner)).status === 409, "Bluetooth numbers: owner only, real ones only, none known = no call");
      await num({ serial: "K3S0007", addr: N.toLowerCase(), on: true }); await num({ serial: "K3S0007", addr: N, on: false }); const l = (await req("/api/find/num", { cookie: owner })).j.list, c = (await post("/api/find/start", { serial: "K3S0007", name: "x", call: true }, owner)).j, s = (await F(c.token, "s", { lv: 0 })).j; ok(l.length === 1 && l[0].bt === 0 && !l[0].addr && s.st === "call" && s.addr === N && !s.link && (await beat(c.id, { st: "call", link: false })).j.look.lv === 0, "a lost device is called by its number"); await post("/api/find/stop", { id: c.id }, owner); }
    let m429; for (let i = 0; i < 62; i++) m429 = await F("y".repeat(22), "s"); const d = (await start("K3S0003")).j; ok(m429.status === 429, "guessing tokens is stopped"); await post("/api/find/stop", { id: d.id }, owner);
  }
  // live follow: normally 3 minutes; while someone watches the device it is told 15 s
  const rep0 = (await post("/api/t/report", { key: tk1, items: [{ ev: "beat", bat: 80 }] })).j;
  await post("/api/tracker/live", { serial: "K3S0001" }, nokC);
  const rep1 = (await post("/api/t/report", { key: tk1, items: [{ ev: "beat", bat: 80 }] })).j;
  ok(rep0.next === 180 && rep1.next === 15, "a device being watched is told to report every 15 s");
  const tk2 = (await post("/api/tracker/enroll", { serial: "K3S0001" }, owner)).j.key;
  ok((await post("/api/t/report", { key: tk1, items: [{ ev: "beat" }] })).status === 404 && (await post("/api/t/report", { key: tk2, items: [{ ev: "beat" }] })).status === 200, "installing again replaces the key");
  ok((await req("/api/tracker/map", { cookie: nokC })).j === null, "no zone map yet");
  ok((await post("/api/tracker/map", { zones: [{ n: 1, name: "A", x: 1, y: 2, w: 30, h: 20 }] }, nokC)).status === 403, "members cannot change zones");
  r = await post("/api/tracker/map", { zones: [{ n: 1, name: "Bulky", x: 1, y: 2, w: 30, h: 20, door: false }, { n: 1, name: "dup" }, { n: 2, name: "ประตู", x: 150, y: -5, w: 10, h: 10, door: true, office: true }],
    aps: [{ name: "BPL_AP-01", mac: "aa:00:00:00:00:10", zone: 1 }, { name: "BPL_AP-02", mac: "bad", zone: 2 }, { name: "BPL_AP-22", mac: "AA:00:00:00:00:22", zone: 2, x: 40.2, y: 120 }],
    alias: { "AB:00:00:00:00:99": "BPL_AP-22", "CC:00:00:00:00:01": "nobody" } }, owner);
  ok(r.status === 200 && r.j.zones === 2 && r.j.aps === 2, "owner saves zones and the AP table (bad rows dropped)");
  const mp = (await req("/api/tracker/map", { cookie: nokC })).j;
  ok(mp.zones[1].x === 100 && mp.zones[1].y === 0 && mp.zones[1].door === true && mp.zones[1].office === true && mp.zones[0].office === false && mp.aps[1].x === 40.2 && mp.aps[1].y === 100 && mp.aps[0].x === undefined && mp.aps[0].mac === "AA:00:00:00:00:10" && mp.alias["AB:00:00:00:00:99"] === "BPL_AP-22" && !mp.alias["CC:00:00:00:00:01"], "members read the map; values clamped, MAC in capitals, bad matches dropped");
  ok(!("trkMap" in (await req("/api/settings", { cookie: owner })).j), "the zone map is not mixed into the shared settings");
  ok((await req("/api/tracker?serial=K3S0001", { method: "DELETE", cookie: nokC })).status === 403, "members cannot remove a tracked device");
  ok((await req("/api/tracker?serial=K3S0001", { method: "DELETE", cookie: owner })).status === 200 && (await req("/api/tracker", { cookie: owner })).j.length === 0, "owner removes it");
  ok((await req("/api/devices?serial=K3S0001", { method: "DELETE", cookie: owner })).status === 200 && (await req("/api/devices", { cookie: owner })).j.length === 0, "owner deletes from the register");

  console.log("device history from the always-on bridge");
  {
    const A = "AA:00:00:00:00:30", B = "AA:00:00:00:00:60", apps = ["com.flash.kit", "com.android.settings", "com.scan.tool"], H = { authorization: "Bearer " + MONT };
    const dev = (s, o = {}) => ({ s, m: "K3S", up: 1, b: 74, c: 0, h: 31, f: 40, u: Date.now() - 3 * 86400e3, a: A, r: -55, at: Date.now(), tr: [], ...o });
    const send = (d, pk = [], id = "pc1", h = H) => post("/api/mon/report", { id, now: Date.now(), d, pk }, null, h);
    const mon = async (c = owner) => (await req("/api/mon", { cookie: c })).j, one = async (s) => (await mon()).devs.find((x) => x.s === s);
    ok((await send([], [], "pc1", {})).status === 401 && (await send([], [], "pc1", { authorization: "Bearer " + "y".repeat(40) })).status === 401, "a report without the right token is refused");
    ok((await req("/api/mon")).status === 401 && (await req("/api/mon/hist?serial=M1")).status === 401, "history needs login");
    r = await send([dev("M1"), dev("M2"), dev("M3", { b: 9 }), dev("M4")], [{ s: "M1", pk: apps }, { s: "M2", pk: [...apps, "com.odd.chat"] }]);
    ok(r.status === 200 && r.j.read === 30 && r.j.took.join() === "M1,M2", "the bridge reports and gets the reading interval back");
    ok((await send([dev("M1")], [], "pc2")).status === 409, "a second bridge is refused while the first is working");
    let v = await mon(nokC);
    ok(v.ready && !v.silent && v.devs.length === 4 && v.devs.every((x) => x.st === "ok" && !x.od.length) && v.devs.find((x) => x.s === "M3").w.join() === "low", "members see every device; no app warning before a list is locked");
    const t0 = Date.now();
    await send([dev("M1", { a: B, aT: t0 - 5, c: 1 }), dev("M2", { up: 0, at: 0 }), dev("M3", { b: 9 }), dev("M4")]);
    let hs = (await req("/api/mon/hist?serial=M1", { cookie: nokC })).j.l;
    ok(hs.map((x) => x.k).sort().join() === "ap,chg,new" && hs.find((x) => x.k === "ap").v.b === B, "the move and the charger are in the history of that device");
    ok((await one("M2")).st === "flap" && (await req("/api/mon/hist?serial=M2", { cookie: nokC })).j.l[0].k === "down", "a drop is kept, not red at once");
    ok((await post("/api/mon/cfg", { lost: 3 }, nokC)).status === 403 && (await post("/api/mon/base", { model: "K3S", pk: apps }, nokC)).status === 403 && (await post("/api/mon/allow", { pkg: "com.odd.chat" }, nokC)).status === 403 && (await req("/api/mon?serial=M2", { method: "DELETE", cookie: nokC })).status === 403, "members cannot change alert settings, app lists or devices");
    ok((await post("/api/mon/cfg", { lost: 3, low: 20, read: 60, app: true }, owner)).j.cfg.lost === 3 && (await mon()).cfg.read === 60, "owner changes the alert settings");
    const ap = (await req("/api/mon/apps?model=K3S", { cookie: owner })).j;
    ok(ap.total === 2 && ap.base === null && ap.apps[0].p === "com.odd.chat" && ap.apps[0].n === 1 && ap.apps[0].s === "M2" && ap.apps[1].n === 2, "apps to look through before locking: the rare ones first, with the device");
    await post("/api/mon/base", { model: "K3S", pk: apps }, owner);
    const all4 = () => [dev("M1", { a: B, c: 1 }), dev("M2"), dev("M3", { b: 9 }), dev("M4")];
    r = await send(all4()); ok(r.j.read === 60 && (await one("M2")).od.join() === "com.odd.chat" && !(await one("M1")).od.length, "after locking, the app left out is reported on the device that has it");
    await send(all4(), [{ s: "M1", pk: [...apps, "com.new.game"] }]);
    ok((await one("M1")).od.join() === "com.new.game" && (await req("/api/mon/hist?serial=M1", { cookie: owner })).j.l.some((x) => x.k === "app" && x.v.p[0] === "com.new.game"), "a newly installed app is reported");
    await post("/api/mon/allow", { pkg: "com.odd.chat" }, owner); await post("/api/mon/ban", { pkg: "com.scan.tool" }, owner);
    await send(all4());
    ok(!(await one("M2")).od.includes("com.odd.chat") && (await one("M2")).od.join() === "com.scan.tool", "allowed app goes quiet; a banned one is reported although it was in the list");
    ok((await req("/api/mon?serial=M4", { method: "DELETE", cookie: owner })).status === 400, "a connected device cannot be dropped from the watch");
    await send(all4().slice(0, 3));
    ok((await req("/api/mon?serial=M4", { method: "DELETE", cookie: owner })).status === 200 && !(await one("M4")) && !(await req("/api/mon/hist?serial=M4", { cookie: owner })).j.l.length, "owner drops a device that is no longer used, history included");
    ok(!("state" in (await req("/api/settings", { cookie: owner })).j), "the shared settings stay as they were");
    // in the wireless system but never reached by the watcher: named as gone all the same, until it is reached or dropped
    await post("/api/devices", { serial: "OLDWIFI1", name: "Area 02", model: "K3S", wifiAddr: "10.0.0.9:5555", wifiAddrAt: Date.now() }, nokC);
    await post("/api/mon/report", { id: "pc1", now: Date.now(), d: all4().slice(0, 3), pk: [], x: [["OLDWIFI1", "ref"]] }, null, H);
    const ow = await one("OLDWIFI1");
    ok(ow && ow.up === 0 && ow.nm === "Area 02" && ow.e === "ref" && ["lost", "flap"].includes(ow.st), "a wireless device this watcher never reached is listed as gone, with the reason");
    ok((await req("/api/mon?serial=OLDWIFI1", { method: "DELETE", cookie: owner })).status === 200, "the owner drops it");
    await send(all4().slice(0, 3)); ok(!(await one("OLDWIFI1")), "and it does not come back by itself");
    // taken out of the wireless list only: not watched, history kept, an old address cannot bring it back, adding it again does
    const oldAt = Date.now() - 60000, w1 = { serial: "OUTW1", name: "Out 1", model: "K3S", wifiAddr: "10.0.0.8:5555" }, inW = [...all4().slice(0, 3), { ...all4()[0], s: "OUTW1", ip: "10.0.0.8:5555" }];
    await post("/api/devices", { ...w1, wifiAddrAt: oldAt }, nokC); await send(inW); const had = (await req("/api/mon/hist?serial=OUTW1", { cookie: owner })).j.l.length;
    ok((await req("/api/mon?keep=1&serial=OUTW1", { method: "DELETE", cookie: nokC })).status === 403 && (await req("/api/mon?keep=1&serial=NOPE1", { method: "DELETE", cookie: owner })).status === 404 && !!(await one("OUTW1")), "only the owner takes a device out of the wireless list");
    ok((await req("/api/mon?keep=1&serial=OUTW1", { method: "DELETE", cookie: owner })).status === 200, "the owner takes it out, connected or not");
    await post("/api/devices", { ...w1, wifiAddrAt: oldAt }, nokC); await send(inW);
    ok(!(await one("OUTW1")) && !(await req("/api/devices", { cookie: owner })).j.find((x) => x.serial === "OUTW1").wifi_addr, "the watcher and another computer's old address do not bring it back");
    ok(had > 0 && (await req("/api/mon/hist?serial=OUTW1", { cookie: owner })).j.l.length === had, "its history is still there");
    await post("/api/devices", { ...w1, wifiAddrAt: Date.now() + 1000 }, nokC); await send(all4().slice(0, 3)); await send(inW);
    ok(!!(await one("OUTW1")), "added again: watched again"); await send(all4().slice(0, 3)); await req("/api/mon?serial=OUTW1", { method: "DELETE", cookie: owner });
    // 150 devices at once, as in the hub
    r = await send([...all4().slice(0, 3), ...Array.from({ length: 147 }, (_, i) => dev("BULK" + i))]);
    ok(r.status === 200 && (await mon()).devs.length === 150, "150 devices in one report");
  }

  console.log("owner recovery");
  for (const pw of ["x1", "x2", "x3"]) await post("/api/login", { username: "boss", password: pw });
  ok((await post("/api/login", { username: "boss", password: "owner-pass-1" })).status === 403, "owner locked after 3 wrong");
  ok((await post("/api/recover", { code: "nope-nope-nope", username: "boss", password: "owner-pass-9" })).status === 403, "recovery needs the setup code");
  ok((await post("/api/recover", { code: SETUP, username: "boss", password: "owner-pass-9" })).status === 200, "recovery with the setup code");
  r = await post("/api/login", { username: "boss", password: "owner-pass-9" });
  const owner2 = r.cookie;
  ok(r.status === 200, "owner back in");

  console.log("browser");
  const require = createRequire(import.meta.url);
  process.env.NODE_PATH = execFileSync("npm", ["root", "-g"], { encoding: "utf8" }).trim();
  require("module").Module._initPaths();
  const { chromium } = require("playwright");
  const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--ignore-gpu-blocklist"] });   // the cartoon hub needs WebGL
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addCookies([{ name: "idt", value: owner2.slice(4), url: base }]);
  const page = await ctx.newPage();
  const errs = []; page.on("pageerror", (e) => errs.push(e.message));
  await page.goto(base + "/");
  await page.waitForSelector("#who:not([hidden])", { timeout: 15000 });
  ok((await page.textContent("#who")).includes("เจ้าของ"), "owner sees their name in the header");
  await page.click("button[data-tab=wifi]");
  ok((await page.textContent("#wifiSaved")).includes("Hub"), "Wi-Fi list arrives from the server on a fresh browser");
  // the device register shows devices connected from other computers, with their name and whether any computer can reach them
  await post("/api/devices", { serial: "K3S0042", name: "BG 07", model: "K3S", android: "12", hubKey: false, wifiMac: "A0:B1:C2:00:00:42", macSeenAt: 5000 }, nokC);
  const tk3 = (await post("/api/tracker/enroll", { serial: "K3S0042" }, nokC)).j.key;
  await post("/api/t/report", { key: tk3, items: [{ ev: "install", bssid: "AA:00:00:00:00:33", rssi: -52, bat: 64, chg: 1, near: [{ b: "AA:00:00:00:00:60", r: -70 }] }] });
  // saved through the page's own owner session (the earlier owner cookie ended with the recovery test)
  ok(await page.evaluate(async () => (await fetch("/api/tracker/map", { method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ zones: [{ n: 5, name: "Bulky", x: 10, y: 10, w: 30, h: 30 }, { n: 12, name: "", x: 10, y: 60, w: 30, h: 30, door: true }], aps: [{ name: "21AP9", mac: "AA:00:00:00:00:30", zone: 5 }, { name: "21AP14", mac: "AA:00:00:00:00:60", zone: 12 }] }) })).ok), "owner saves the zone map from the page");
  ok(await page.isVisible("#modeSw"), "the header has the 🛠 / 📍 switch for logged-in people");
  await page.click("#modeSw button[data-mode=trk]");
  ok(!(await page.isVisible(".stage")) && !(await page.isVisible("#tabs")) && (await page.isVisible("#trkApp")), "Tracker is its own page: the tools menu steps aside");
  // the device+MAC list for IT is the default view; the full tracker (map, zones, app install) is hidden but still works — reveal it to test
  await page.waitForSelector("#trkReg", { state: "visible", timeout: 5000 }).catch(() => {});      // empty (no height) until the list has arrived
  ok(await page.isVisible("#trkReg") && !(await page.isVisible("#tMap")), "Tracker opens on the device + MAC list, with the map hidden");
  await page.$$eval("#tSub button", (bs) => bs.forEach((b) => (b.hidden = false)));
  await page.click("#tSub button[data-ts=map]");
  await page.waitForFunction(() => document.getElementById("tMap").textContent.includes("Bulky"), null, { timeout: 10000 });
  ok((await page.textContent("#tKpis")).includes("ทั้งหมด"), "Tracker shows the totals");
  ok(!(await page.textContent("#tAlerts")).includes("null") && !(await page.textContent("#tPanel")).includes("null"), "no stray \"null\" text in the side boxes");
  // the same box sending another Wi-Fi name (first and 4th parts differ, last two the same) is still that AP
  const tk4 = (await post("/api/tracker/enroll", { serial: "K3S0043" }, nokC)).j.key;
  await post("/api/t/report", { key: tk4, items: [{ ev: "install", bssid: "BA:00:00:07:00:30", bat: 50 }] });
  await page.click("#tChips button[data-act=trkLoad]"); await page.waitForTimeout(1200);
  await page.fill("#tQ", "0043"); await page.press("#tQ", "Enter");
  await page.waitForFunction(() => document.getElementById("tPanel").textContent.includes("โซน 5"), null, { timeout: 10000 });
  ok((await page.textContent("#tPanel")).includes("โซน 5 · Bulky"), "another Wi-Fi name sent by the same AP box is matched to that AP");
  await page.fill("#tQ", "");
  await page.fill("#tQ", "0042"); await page.press("#tQ", "Enter");
  await page.waitForFunction(() => document.getElementById("tPanel").textContent.includes("BG 07"), null, { timeout: 10000 });
  const hitTxt = await page.textContent("#tPanel");
  ok(hitTxt.includes("โซน 5 · Bulky") && hitTxt.includes("21AP9") && hitTxt.includes("⚡"), "search shows the zone, AP name and state");
  ok(hitTxt.includes("สัญญาณอ่อนติดมา") && hitTxt.includes("โซน 12") && (await page.$$(".tz.weak")).length === 1 && (await page.$$(".tz.hit")).length === 1, "a weak signal from another zone is shown beside the strong one");
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + "-search.png" });
  await page.click('#tChips [data-o="route"]');
  await page.waitForFunction(() => /เส้นทาง/.test(document.getElementById("tPanel").textContent) && document.getElementById("tPanel").textContent.includes("โซน 5"), null, { timeout: 10000 });
  ok((await page.$$("#tRoute .rn")).length >= 1, "route chip draws the device's places on the map");
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + "-route.png" });
  await page.click('#tChips [data-o="route"]');
  ok((await page.$$("#tRoute .rn")).length === 0, "route chip off clears the line");
  await page.click("#tSub button[data-ts=list]");
  const trkTxt = await page.$eval("#trkTable", (e) => e.textContent);
  ok(trkTxt.includes("BG 07") && trkTxt.includes("64%") && trkTxt.includes("ลงแอป"), "device list: name, battery, last event");
  // the Wi-Fi MAC read over USB (BG 07 was registered with one) shows in the device list to copy to IT
  ok(trkTxt.includes("A0:B1:C2:00:00:42"), "device list shows the Wi-Fi MAC for IT to search");
  // the default Tracker view: every registered device with its MAC, to hand to IT (does not need the tracker app)
  await page.click("#tSub button[data-ts=reg]");
  await page.waitForFunction(() => document.getElementById("trkReg").textContent.includes("BG 07"), null, { timeout: 10000 });
  const regTxt = await page.$eval("#trkReg", (e) => e.textContent);
  ok(regTxt.includes("BG 07") && regTxt.includes("A0:B1:C2:00:00:42"), "IT list: device name and Wi-Fi MAC from the register");
  ok((await page.textContent("#tRegSum")).includes("เครื่อง") && (await page.textContent("#tRegSum")).includes("มี MAC"), "IT list shows the device count and how many have a MAC");
  ok(await page.isVisible("#tSub button[data-ts=edit]"), "owner sees the zone / AP editor tab");
  await page.click("#tSub button[data-ts=edit]");
  ok(await page.isVisible("#tEditMap") && (await page.$$("#tEditMap .tap")).length === 2, "editor shows zones and a draggable square per AP");
  await page.fill("#feImport", "TEST-AP-99 AA:11:22:33:44:55"); await page.click("button[data-act=findImport]");
  ok(await page.isVisible("#tDirty") && (await page.textContent("#feAps")).includes("TEST-AP-99"), "after a paste the editor says the change is not saved yet");
  await page.click("#tSub button[data-ts=map]");
  await page.waitForSelector("#dlg:not([hidden])", { timeout: 5000 });
  ok((await page.textContent("#dlgText")).includes("ยังไม่ได้กด") && await page.isVisible("#tEditMap"), "leaving with unsaved changes asks first and stays on the editor");
  await page.click("#dlgNo");
  await page.click("button[data-act=findCancel]");
  await page.click("#tSub button[data-ts=map]");
  await page.click('#tChips [data-o="ap"]');
  ok(await page.isVisible("#apOv") && (await page.textContent("#apList")).includes("21AP14"), "AP map opens as a pop-up with the AP list");
  await page.click("#apX");
  await page.click("#modeSw button[data-mode=tools]");
  ok(await page.isVisible("#tabs") && !(await page.isVisible("#trkApp")), "back to the tools");
  await page.click("button[data-tab=records]");
  await page.waitForFunction(() => document.getElementById("regList").textContent.includes("BG 07"), null, { timeout: 10000 });
  const reg = await page.textContent("#regList");
  ok(reg.includes("K3S0042") && reg.includes("คอมเดียว") && reg.includes("ในระบบ") && reg.includes("โดย nok"), "register lists cloud devices: name, key status, who connected last");
  ok(await page.$eval(".regname", (e) => parseFloat(getComputedStyle(e).fontSize) >= 18), "device name stands out");
  await page.click("#modeSw button[data-mode=set]");
  await page.waitForFunction(() => document.getElementById("memberList").textContent.includes("nok"), null, { timeout: 10000 });
  ok(await page.isVisible("#usersCard"), "owner sees member management");
  await page.waitForSelector("#liveSet [data-live]", { timeout: 10000 });
  ok((await page.textContent("#liveLog")).includes("ทดสอบ · S0001") || (await page.textContent("#liveLog")).includes("ทดสอบ"), "owner sees who opened the live screen");
  if (process.env.SHOT) await page.locator("#liveSet").screenshot({ path: process.env.SHOT + "-liveset.png" });
  { const c = page.locator("#liveSet label:has-text('นก') input").first(); await c.click(); await page.waitForFunction(() => document.getElementById("log").textContent.includes("เปิดจอสดให้"), null, { timeout: 10000 });
    await c.click(); await page.waitForFunction(() => document.getElementById("log").textContent.includes("ปิดจอสดให้"), null, { timeout: 10000 }); ok(true, "ticking a member is saved"); }
  await page.fill("#ivNick", "ใหม่"); await page.click("button[data-act=inviteCreate]");
  await page.waitForFunction(() => /\/invite\//.test(document.getElementById("ivOut").textContent), null, { timeout: 10000 });
  ok(/[A-Z2-9]{5}-[A-Z2-9]{5}/.test(await page.textContent("#ivOut")), "invite link and code shown after creating");
  // coming from the old site with this browser's keys in the link: asks the password once, then the keys are shared
  await page.goto("about:blank"); await page.goto(base + "/#adbkeys=" + "C".repeat(1600));
  await page.waitForSelector("#vfy:not([hidden])", { timeout: 15000 });
  await page.fill("#vfyPw", "owner-pass-9"); await page.click("#vfyOk");
  await page.waitForSelector("#vfy", { state: "hidden", timeout: 10000 });
  await page.waitForTimeout(800);
  ok((await req("/api/adbkeys", { cookie: owner2 })).j.some((k) => k.k === "C".repeat(1600)) && !(await page.evaluate(() => location.hash)), "keys from the old site link imported, link cleaned");
  // device history: red bar on Tracker and Wi-Fi, the tab, one device's timeline, app list
  await page.route("**/api/mon", async (route) => {
    const res = await route.fetch(), j = await res.json(), set = (s, o) => Object.assign(j.devs.find((x) => x.s === s), o);
    j.devs = j.devs.slice(0, 24); j.silent = !!globalThis.__silent;
    j.devs.forEach((d) => { d.st = "ok"; d.up = 1; d.fl = 0; }); if (globalThis.__ip) j.devs.forEach((d, i) => { d.ip = "127.0.0.1:55" + (61 + i); });
    const T = globalThis.__t0 || j.now; set("M2", { st: "lost", up: 0, t: T - 47 * 60e3, b: 6, c: 0 }); if (globalThis.__need) set("M3", { e: "ref" }); set("M3", { st: "lost", up: 0, t: T - 12 * 60e3, a: "AA:00:00:00:00:60", b: 81 }); set("BULK1", { st: "flap", fl: 4 }); if (globalThis.__more) set("BULK4", { st: "lost", up: 0, t: T - 9 * 60e3, b: 70 }); set("BULK5", { fl: 2, c: 1, t: j.now - 60e3 }); set("BULK6", { fl: 2, c: 0, t: j.now - 21 * 60e3 });
    await route.fulfill({ response: res, json: j }).catch((e) => { if (!/already handled/.test(e.message)) throw e; });      // the answer came while the page was already being left
  });
  await page.click("#modeSw button[data-mode=trk]");
  await page.waitForSelector("#trkApp .malert.r", { timeout: 10000 });
  ok((await page.textContent("#trkApp .monbar")).includes("2 เครื่องหลุดไป ยังไม่กลับมา"), "Tracker shows the red bar");
  // the same bar on every page, split by what has to be done
  globalThis.__need = true;
  const bars = [];
  for (const [m, box] of [["tools", "#usbBar"], ["wifi", "#wifiApp"], ["wall", "#wallApp"], ["set", "#setApp"], ["trk", "#trkApp"]]) {
    await page.evaluate(() => window.dispatchEvent(new Event("x"))); await page.click(`#modeSw button[data-mode=${m}]`); await page.waitForTimeout(500);
    const l = page.locator(box + " .malert.r"); bars.push((await l.count()) > 0 && (await l.first().isVisible()));
    if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + "-bar-" + m + ".png" });
  }
  await page.click("#modeSw button[data-mode=tools]"); await page.waitForTimeout(200);
  ok(await page.evaluate(() => document.querySelector(".top").offsetHeight < 150), "cable page: the menu stays on one line under the header");
  await page.click("#modeSw button[data-mode=trk]"); await page.waitForTimeout(300);
  const split = await page.textContent("#trkApp .monbar");
  ok(bars.every(Boolean) && split.includes("1 เครื่องต้องเสียบสายเชื่อมใหม่") && split.includes("1 เครื่องหลุดไป"), "every page shows who dropped, and who needs the cable again " + JSON.stringify(bars));
  globalThis.__need = false; await page.click("#modeSw button[data-mode=wifi]"); await page.click("#modeSw button[data-mode=trk]"); await page.waitForTimeout(500);
  { // each bar can be made small or closed; a closed one covers the devices it named, not the ones that drop afterwards
    const again = async () => { await page.click("#modeSw button[data-mode=wifi]"); await page.click("#modeSw button[data-mode=trk]"); await page.waitForTimeout(500); }, red = () => page.$$eval("#trkApp .malert.r", (l) => l.map((x) => x.textContent)), pills = () => page.$$eval("#trkApp .mbp", (l) => l.map((x) => x.textContent));
    globalThis.__need = true; globalThis.__t0 = Date.now();      /* the time of a drop does not move */ await again(); if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + "-bars.png" });
    await page.click("#trkApp .malert.r:has-text('ต้องเสียบสาย') .mn"); let r = await red(), p = await pills();
    ok(r.length === 1 && p.length === 1 && p[0].includes("1 เครื่องต้องเสียบสายเชื่อมใหม่"), "made small: a label with the number, the other bar stays " + JSON.stringify([r, p]));
    await page.click("#trkApp .malert.r .x"); r = await red(); if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + "-bars-small.png" }); await page.reload(); await page.waitForSelector("#modeSw"); await page.click("#modeSw button[data-mode=trk]"); await page.waitForSelector("#trkApp .mbp.r", { timeout: 10000 });
    ok(!r.length && !(await red()).length && (await pills()).length === 1, "closed and small are remembered on this computer after a reload");
    globalThis.__more = true; await again(); r = await red();
    ok(r.length === 1 && r[0].includes("1 เครื่องหลุดไป") && r[0].includes("ไม่นับ 1 เครื่องที่กดปิดไปแล้ว"), "another device drops: the bar is back with that one only " + JSON.stringify(r));
    globalThis.__more = false; globalThis.__need = false; globalThis.__t0 = 0; await page.click("#trkApp .mbp.r"); await page.evaluate(() => localStorage.removeItem("k3s-tool:barSeen")); await again();
    ok((await red()).join().includes("2 เครื่องหลุดไป") && !(await pills()).length, "opened again from the label");
  }
  await page.click("#trkApp .malert.r button");
  await page.waitForSelector("#monTb tr", { timeout: 10000 });
  let mt = await page.textContent("#monTb");
  ok((await page.$$("#monTb tr")).length === 2 && mt.includes("47 นาที") && mt.includes("น่าจะแบตหมด") && mt.includes("อาจออกไปกับรถ") && mt.includes("21AP14"), "the bar opens the list of lost devices, with the last place and a guess");
  await page.click("#monChips button:has-text('ทั้งหมด')");
  ok((await page.$$("#monTb tr")).length === 24 && (await page.textContent("#monTb")).includes("หลุดแล้วกลับ 4 ครั้ง"), "every device is listed");
  await page.click("#monTb tr:has-text('· M1')");
  await page.waitForSelector("#monDev .mev", { timeout: 10000 });
  mt = await page.textContent("#monDev");
  ok(!(await page.textContent("#monPane")).includes("null"), "no stray \"null\" text in the history tab");
  ok(mt.includes("ย้าย 21AP9 → 21AP14") && mt.includes("เริ่มชาร์จ") && mt.includes("com.new.game") && (await page.$$("#monDev .mmap polyline")).length === 1, "timeline with access point names, new app and today's way");
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + "-mon.png" });
  if (process.env.SHOT) await page.locator("#monPane").screenshot({ path: process.env.SHOT + "-monfull.png" });
  // it takes the call, but nothing was read from it for 20 minutes: not simply "connected"
  { let who = ""; const old = async (r) => { const q = await r.fetch(), j = await q.json(), d = (j.devs || []).find((x) => x.up && x.st === "ok" && x.at); if (d) { who = d.s; d.at = j.now - 20 * 60000; } await r.fulfill({ response: q, json: j }); };
    const on = (u) => u.pathname === "/api/mon"; await page.route(on, old); await page.evaluate(() => document.querySelector("#modeSw button[data-mode=wifi]").click()); await page.evaluate(() => document.querySelector("#modeSw button[data-mode=trk]").click());
    ok(await page.waitForFunction(() => /เจอแต่ไม่ตอบ/.test(document.querySelector("#monPane").textContent) && /อ่านค่าไม่ได้มา 20 นาที/.test(document.querySelector("#monPane").textContent), null, { timeout: 8000 }).then(() => true, () => false), "a device that takes the call but gives no reading is not shown as connected (" + who + ")");
    await page.unroute(on); await page.evaluate(() => document.querySelector("#modeSw button[data-mode=wifi]").click()); await page.evaluate(() => document.querySelector("#modeSw button[data-mode=trk]").click()); await page.waitForTimeout(400); }
  ok(!(await page.$("#monPane #monCfg")) && !(await page.isVisible("#monCfg")), "no settings left in the history tab");
  await page.click("#modeSw button[data-mode=set]");
  if (process.env.SHOT) { await page.waitForTimeout(500); await page.screenshot({ path: process.env.SHOT + "-set.png" }); }
  // iLauncher codes, a line per day: reach the server without a password, and a page that was open for long does not put old values back
  { const onServer = async () => (await req("/api/settings", { cookie: owner2 })).j.ilPw || {}, days = await page.$$eval("#setIlRows input", (l) => l.map((i) => i.dataset.day));
    ok(await page.isVisible("#setIl") && days.length === 7, "settings: the iLauncher codes of seven days");
    await page.fill(`#setIlRows [data-day="${days[1]}"]`, "invent-1"); await page.keyboard.press("Enter"); await page.waitForTimeout(2500);
    ok((await onServer())[days[1]] === "invent-1" && !(await page.isVisible("#vfy")), "a typed code is on the server for every computer, no password asked");
    // another computer adds a day meanwhile
    await req("/api/settings", { method: "PUT", cookie: owner2, body: { ilPw: { ...(await onServer()), [days[2]]: "invent-2" } } });
    await page.evaluate(() => document.activeElement && document.activeElement.blur());
    await page.fill(`#setIlRows [data-day="${days[3]}"]`, "invent-3"); await page.click("[data-act=ilSetSave]"); await page.waitForTimeout(2500);
    const all = await onServer(); ok([1, 2, 3].every((n) => all[days[n]] === "invent-" + n) && await page.inputValue(`#setIlRows [data-day="${days[2]}"]`) === "invent-2", "two computers adding codes: nobody's code is lost, and the line of the other one appears: " + JSON.stringify(all));
    if (process.env.SHOT) await page.locator("#setIl").screenshot({ path: process.env.SHOT + "-setil.png" }); }
  await page.click("#monApps button:has-text('ถ่ายฐานใหม่')");
  await page.waitForSelector("#monApps .mrev", { timeout: 10000 });
  ok(!(await page.isChecked('#monApps input[value="com.new.game"]')) && (await page.isChecked('#monApps input[value="com.flash.kit"]')), "taking a new list: what was not allowed before starts unticked");
  if (process.env.SHOT) await page.locator("#monApps").screenshot({ path: process.env.SHOT + "-monapps.png" });
  await page.click("#monLock"); await page.waitForSelector("#monApps .mrev", { state: "detached", timeout: 10000 });
  ok((await page.textContent("#monApps")).includes("ล็อกแล้ว"), "the list is locked from the page");
  await page.fill('#monCfg [data-k="lost"]', "7"); await page.click("#monCfgSave");
  await page.waitForFunction(() => document.querySelector('#monCfg [data-k="lost"]').value === "7" && document.getElementById("log").textContent.includes("บันทึกค่าเตือนแล้ว"), null, { timeout: 10000 });
  ok(true, "alert settings saved from the page");
  // Telegram: find the group, pick it, a first message arrives, the switches appear
  await page.click("#monTgFind"); await page.click("#monTgL button:has-text('ทีมฮับ')");
  await page.waitForSelector("#monTgOn:has-text('ปิดแจ้งเตือน')", { timeout: 10000 });
  ok(tgSent.length === 1 && tgSent[0].chat_id === -77 && tgSent[0].text.includes("เริ่มแจ้งเตือน") && (await page.textContent("#monTgS")).includes("เปิด · ทีมฮับ"), "Telegram group set up from the page");
  { // the way in for Telegram: open without a login, but only with the word made from the token
    const word = require0("node:crypto").createHash("sha256").update("idata-hook:123456789:" + "A".repeat(35)).digest("hex"), ask = (h, text) => fetch(base + "/api/tg", { method: "POST", headers: { "content-type": "application/json", ...h }, body: JSON.stringify({ message: { message_id: 3, chat: { id: -77, type: "group" }, from: { id: 1 }, text } }) });
    const n = tgSent.length, no = await ask({}, "/all"), yes = await ask({ "x-telegram-bot-api-secret-token": word }, "/all"), a = tgSent.at(-1), talk = await ask({ "x-telegram-bot-api-secret-token": word }, "ไปกินข้าวกัน");
    ok(no.status === 403 && yes.status === 200 && talk.status === 200 && tgSent.length === n + 1 && a.text.includes("ทั้งหมด") && a.reply_markup.inline_keyboard[0].length === 3, "a question from the Telegram group is answered, one without the secret word is refused");
    await page.waitForSelector("#monTgAsk", { timeout: 10000 }); ok((await page.textContent("#monTgAsk")).includes("ถามบอท @hub_bot ได้แล้ว"), "the settings page says how to ask the bot"); }
  await page.click('#monTg [data-tk="low"]');
  await page.waitForFunction(() => document.getElementById("log").textContent.includes("บันทึก Telegram แล้ว"), null, { timeout: 10000 });
  ok((await req("/api/mon", { cookie: owner2 })).j.tg.k.low === false && !(await req("/api/mon", { cookie: owner2 })).text.includes("AAAAAAAAAA") && !("tg" in (await req("/api/mon", { cookie: nokC })).j), "a kind switched off is saved; the token never leaves the server; members get nothing");
  ok((await page.textContent("#setMsg")).includes("บันทึก Telegram แล้ว"), "the settings page says what was saved");
  if (process.env.SHOT) await page.locator("#monCfg").screenshot({ path: process.env.SHOT + "-tg.png" });
  const [dl] = await Promise.all([page.waitForEvent("download"), page.click("#monManual summary").then(() => page.click("#monTok"))]);
  ok(dl.suggestedFilename() === "adb-bridge.token" && !(await page.textContent("body")).includes(require("fs").readFileSync(await dl.path(), "utf8")), "the token is made as a file and never shown on the page");
  await page.fill("#monPc", "คอมลอง");
  const [one] = await Promise.all([page.waitForEvent("download"), page.click("#monOne")]);
  const inst = require("fs").readFileSync(await one.path(), "utf8"), tk = (inst.match(/idb_[\w-]{43}/) || [])[0];
  if (process.env.INST) require("fs").writeFileSync(process.env.INST, inst);
  ok(one.suggestedFilename() === "idata-MAIN-setup.cmd" && tk && !/__(MJS|CMD|TOKEN)__/.test(inst) && !/[^\r]\n/.test(inst) && Buffer.from(inst.match(/\$MJS = '([^']+)'/)[1], "base64").equals(require("fs").readFileSync("tools/adb-bridge.mjs")), "one file holds the installer, the bridge and its own token");
  await page.waitForSelector("#monKeys .mapp:has-text('คอมลอง')", { timeout: 8000 }).catch(() => {});      // the list may already hold the computer set up by hand
  ok((await page.textContent("#monKeys")).includes("คอมลอง") && !(await page.textContent("body")).includes(tk), "the computer is listed, its token is not shown");
  const rep = (t) => post("/api/mon/report", { id: "never", now: Date.now(), d: [], pk: [] }, null, { authorization: "Bearer " + t });
  ok((await rep(tk)).status !== 401 && (await rep("idb_" + "A".repeat(43))).status === 401, "its token is accepted, an invented one is not");
  ok((await req("/api/mon/key", { cookie: nokC })).status === 403 && (await post("/api/mon/key", {}, nokC)).status === 403, "members cannot get an installer");
  if (process.env.SHOT) await page.locator("#monSetup").screenshot({ path: process.env.SHOT + "-monsetup.png" });
  const [two] = await Promise.all([page.waitForEvent("download"), page.click("#monTwo")]), twot = require("fs").readFileSync(await two.path(), "utf8");
  ok(two.suggestedFilename() === "idata-NORMAL-setup.cmd" && !/idb_[\w-]{43}/.test(twot) && twot.includes("$TOKEN = 'none'"), "the other computers' file has its own button and name, and no token");
  { // the same button on a Mac: a file for Terminal, the command to run it and the steps
    const c = await browser.newContext({ viewport: { width: 1440, height: 900 }, storageState: await ctx.storageState(), permissions: ["clipboard-read", "clipboard-write"], userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36" }), m = await c.newPage();
    await m.goto(base + "/#wifi"); await m.waitForSelector("#wfGate:not([hidden]) .wfgo", { timeout: 15000 });
    ok((await m.textContent("#wfGate")).includes("Terminal"), "on a Mac the wireless page speaks of Terminal, not of a double click");
    if (process.env.SHOT) await m.screenshot({ path: process.env.SHOT + "-macgate.png" });
    const [d] = await Promise.all([m.waitForEvent("download"), m.click("#wfGate button:has-text('โหลดโปรแกรม')")]), t = require("fs").readFileSync(await d.path(), "utf8"); await m.waitForSelector("#dlg:not([hidden])");
    const clip = await m.evaluate(() => navigator.clipboard.readText());
    ok(d.suggestedFilename() === "idata-MAC-setup.sh" && !t.includes("\r") && !/idb_[\w-]{43}/.test(t) && Buffer.from(t.match(/^MJS='([^']+)'/m)[1], "base64").equals(require("fs").readFileSync("tools/adb-bridge.mjs")), "a Mac gets its own file with the bridge inside and no token");
    ok(clip.startsWith("bash ") && clip.includes("idata-MAC-setup*.sh") && (await m.textContent("#dlgText")).includes(clip), "the command is copied and shown with the steps");
    if (process.env.SHOT) await m.screenshot({ path: process.env.SHOT + "-macsteps.png" });
    await m.click("#dlgOk"); await c.close(); }
  if (process.env.SHOT) { await page.locator("#monSetup").scrollIntoViewIfNeeded(); await page.locator("#monSetup").screenshot({ path: process.env.SHOT + "-pcs.png" }); }
  // why devices drop: counted from what was kept
  await page.click("#monDiagGo"); await page.waitForSelector("#monDiagFile");
  const [dg] = await Promise.all([page.waitForEvent("download"), page.click("#monDiagFile")]), dgt = require("fs").readFileSync(await dg.path(), "utf8");
  ok(/หลุด [1-9]\d* ครั้ง/.test(await page.textContent("#monDiag")) && /\.csv$/.test(dg.suggestedFilename()) && dgt.includes('"M2"') && dgt.split("\r\n").length > 1, "the owner sees why devices drop and can take the file");
  if (process.env.SHOT) { await page.locator("#monDiag").scrollIntoViewIfNeeded(); await page.screenshot({ path: process.env.SHOT + "-diag.png" }); }
  ok((await req("/api/mon/diag", { cookie: nokC })).status === 403, "members cannot read the summary of drops");
  // the owner chooses which computer is the main one: it takes the work back from another one, but only once it reaches a device
  const rep2 = (t, id, d) => post("/api/mon/report", { id, now: Date.now(), d, pk: [] }, null, { authorization: "Bearer " + t }), one1 = [{ s: "M1", m: "K3S", up: 1, b: 74, c: 0, at: Date.now(), tr: [] }];
  await rep2(MONT, "pc1", one1);
  const wait1 = await rep2(tk, "spare", one1);
  ok(wait1.status === 409 && Array.isArray(wait1.j.addrs), "a spare computer stands by and still gets the addresses");
  await page.click("#monKeys .mapp:has-text('คอมลอง') [data-main]"); await page.waitForFunction(() => /คอมหลัก/.test((document.querySelector("#monKeys .mpc") || {}).textContent || ""));
  ok((await rep2(tk, "spare", [])).status === 409 && (await rep2(tk, "spare", one1)).status === 200 && (await rep2(MONT, "pc1", one1)).status === 409, "chosen as the main one: takes over at once when it reaches a device, the other stands by");
  const kl = (await req("/api/mon/key", { cookie: owner2 })).j;
  ok(kl.length === 1 && kl[0].main && kl[0].on && (await post("/api/mon/main", { id: kl[0].id }, nokC)).status === 403 && (await post("/api/mon/main", { id: "nope" }, owner2)).status === 404, "the list says which is main and working; members cannot choose");
  await page.click("#monKeys .mapp:has-text('คอมลอง') [data-del]"); await page.click("#dlgOk"); await page.waitForSelector("#monKeys .mapp", { state: "detached" });
  ok((await rep(tk)).status === 401, "a cancelled computer can no longer report");
  // status centre: problems pinned on top, the rest turns page by page, the picked device blinks on the small map
  await page.click("#modeSw button[data-mode=wall]");
  // the usual look: every device is a cartoon animal
  await page.waitForSelector("#wToon .nm[data-s]", { state: "attached", timeout: 20000 });
  // asked at once: without a graphics card it steps down by itself a few seconds later
  ok(await page.evaluate(() => document.querySelector('#wMove [aria-pressed="true"]').dataset.m === "full" && localStorage.getItem("wallMotion") === null), "full movement is the usual one");
  await page.waitForFunction(() => document.querySelector('#wToon .nm[data-s="M3"]').style.opacity === "1", null, { timeout: 20000 });
  const tn = await page.evaluate(() => ({ n: document.querySelectorAll("#wToon .nm[data-s]").length, zones: document.querySelector("#wToon canvas").getAttribute("aria-label"), aps: [...document.querySelectorAll("#wToon .ap")].map((e) => e.textContent).join(), lost: document.querySelector('#wToon .nm[data-s="M3"]').textContent, dots: getComputedStyle(document.querySelector(".wdots")).display, pin: [...document.querySelectorAll("#wT1 tr[data-s]")].slice(0, 2).map((x) => x.dataset.s).sort().join(), all: document.getElementById("wallApp").textContent }));
  ok(tn.n === 24 && tn.zones.includes("5, 12") && /21AP9\d+/.test(tn.aps) && tn.lost.includes("อาจไปกับรถฝั่งล่าง") && tn.dots === "none", "cartoon hub: every device, the owner's zones and access points " + JSON.stringify([tn.n, tn.zones, tn.aps, tn.lost]));
  const both = await page.evaluate(() => ["BULK5", "BULK6"].map((s) => document.querySelector(`#wToon .nm[data-s="${s}"] i`).textContent));
  ok(both[0].includes("กำลังชาร์จ · หลุดๆ ติดๆ") && !both[1].includes("หลุด"), "charging and dropping show together; steady for 21 minutes = no longer dizzy " + both);
  ok(tn.pin === "M2,M3" && !/null|undefined|NaN/.test(tn.all), "problems stay pinned beside it");
  const when = await page.evaluate(() => [...document.querySelectorAll("#wT1 tr[data-s]")].map((x) => x.dataset.s + ":" + (x.querySelector(".when") || {}).textContent + ":" + (x.querySelector(".wnd").scrollWidth <= x.querySelector(".wnd").clientWidth)));
  ok(when.some((t) => /^M3:หลุดตั้งแต่.*\d\d:\d\d น\.12 นาทีแล้ว:true$/.test(t)) && when.some((t) => /^M1:ยังต่ออยู่:true$/.test(t)), "what needs a look says since what time it is lost and for how long " + when);
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + "-toon.png", timeout: 60000 });
  await page.evaluate(() => document.querySelector('#wT1 tr[data-s="M2"]').click());
  ok(await page.evaluate(() => document.getElementById("wNow").textContent.includes("น่าจะแบตหมด") && document.getElementById("wClr").textContent.includes("1 เครื่อง") && localStorage.getItem("wallSel") === "M2" && document.body.classList.contains("mode-wall")), "a click looks closer at one device and stays on this page");
  const dt = await page.evaluate(() => ({ on: document.querySelectorAll("#wNow .wcell i.on").length, all: document.querySelectorAll("#wNow .wcell i").length, sf: [...document.querySelectorAll("#wNow .sf b")].map((e) => e.textContent).join(), t: document.getElementById("wNow").textContent }));
  ok(dt.on === 1 && dt.all === 10 && dt.sf === "S,F" && dt.t.includes("6%") && dt.t.includes("พื้นที่") && !/undefined|NaN|null/.test(dt.t), "its card: battery cells, room left, S and F " + JSON.stringify(dt));
  if (process.env.SHOT) { await page.waitForTimeout(4000); await page.screenshot({ path: process.env.SHOT + "-toon1.png", timeout: 60000 }); }
  await page.click("#wNow .wgo .wf");
  ok(await page.evaluate(() => document.body.classList.contains("mode-wifi")), "the card's other button goes to the wireless page");
  await page.click("#modeSw button[data-mode=wall]"); await page.waitForSelector("#wNow .wgo .wf", { timeout: 10000 });
  await page.evaluate(() => document.getElementById("wClr").click());
  const find = (t) => page.evaluate((v) => { const q = document.getElementById("wQ"); q.value = v; q.dispatchEvent(new Event("input")); return [document.querySelectorAll("#wallApp tr[data-s]").length, document.getElementById("wPg").textContent, document.getElementById("wNone").hidden]; }, t);
  const f1 = await find("21ap14"), f2 = await find("BULK3"), f3 = await find("ไม่มีแน่"); await find("");
  ok(await page.evaluate(() => !!document.querySelector(".wlist #wNow") && !document.querySelector(".wmapb #wNow")), "the detail card sits in the list, never over the hub");
  ok(f1[0] >= 2 && f2[0] === 1 && f3[0] === 0 && f3[2] === false && (await page.isHidden("#wNow")), "search by access point, by serial number, and nothing found " + JSON.stringify([f1, f2, f3]));
  // signs and words can be put away; the piles and the device that is looked at stay
  const lit = (q) => page.evaluate((q) => [...document.querySelectorAll(q)].filter((e) => e.style.opacity === "1").length, q), press = (id) => page.evaluate((id) => document.querySelector(id).click(), id);
  await page.waitForFunction(() => [...document.querySelectorAll("#wToon .ap")].some((e) => e.style.opacity === "1"), null, { timeout: 15000 });
  await press("#wApOn"); await page.waitForFunction(() => ![...document.querySelectorAll("#wToon .ap")].some((e) => e.style.opacity === "1"), null, { timeout: 15000 });
  ok(await lit('#wToon .nm[data-s="M3"]') === 1, "one button hides the access point signs, the states stay");
  await press("#wWords"); await page.waitForFunction(() => ![...document.querySelectorAll("#wToon .nm, #wToon .den.s")].some((e) => e.style.opacity === "1"), null, { timeout: 15000 });
  ok(await page.evaluate(() => localStorage.getItem("wallAp") === "0" && localStorage.getItem("wallWords") === "0" && document.getElementById("wNames").hidden), "another hides the states over the heads; both are remembered");
  await page.evaluate(() => document.querySelector('#wT1 tr[data-s="M3"]').click()); await page.waitForFunction(() => document.querySelector('#wToon .nm[data-s="M3"]').style.opacity === "1", null, { timeout: 15000 });
  ok(true, "a chosen device still tells its state"); await press("#wClr"); await press("#wApOn"); await press("#wWords");
  // full movement until somebody chooses the light one; the whole screen moves fully, and the list stands beside the map
  const pressed = () => page.evaluate(() => document.querySelector('#wMove [aria-pressed="true"]').dataset.m);
  await page.click('#wMove [data-m="light"]'); ok(await pressed() === "light" && (await page.evaluate(() => localStorage.getItem("wallMotion"))) === "light", "the light one is remembered once somebody chooses it");
  await page.click("#wBig"); await page.waitForTimeout(700);
  const fs = await page.evaluate(() => { const b = (q) => document.querySelector(q).getBoundingClientRect(), m = b("#wToon"), l = b(".wlist"), a = b("#wallApp"); return { m: m.right, l: l.left, lr: l.right, top: Math.abs(m.top - l.top), a: [a.width - innerWidth, a.height - innerHeight], share: m.width / innerWidth, low: Math.max(m.bottom, l.bottom) - innerHeight, rows: document.querySelectorAll(".wlist tr[data-s]").length, w: innerWidth }; });
  ok(await pressed() === "full" && fs.m <= fs.l && fs.lr <= fs.w && fs.a.every((v) => Math.abs(v) < 2) && fs.share > .6 && fs.low <= 0 && fs.rows > 5, "whole screen: full movement, the list on the right and never over the map " + JSON.stringify(fs));
  if (process.env.SHOT) { await page.waitForTimeout(4000); await page.screenshot({ path: process.env.SHOT + "-toonfull.png", timeout: 60000 }); }
  await page.evaluate(() => (document.fullscreenElement ? document.exitFullscreen() : document.getElementById("wBig").click())); await page.waitForFunction(() => !document.body.classList.contains("wall-full"), null, { timeout: 15000 });
  ok(await pressed() === "light", "leaving it goes back to the light movement that was chosen");
  await page.evaluate(() => { document.getElementById("wHelp").open = true; }); await page.waitForSelector("#wPose figure", { timeout: 15000 });
  ok((await page.$$("#wPose figure")).length === 13, "the sheet explains 13 poses");
  if (process.env.SHOT) await page.locator("#wHelp").screenshot({ path: process.env.SHOT + "-toonhelp.png", timeout: 60000 });
  await page.evaluate(() => { document.getElementById("wHelp").open = false; });
  await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(300);
  ok(await page.evaluate(() => document.documentElement.scrollWidth <= 392), "cartoon hub fits a phone");
  if (process.env.SHOT) { await page.waitForTimeout(1500); await page.screenshot({ path: process.env.SHOT + "-toonphone.png", timeout: 60000 }); }
  // the switch to the plain dots, remembered on this computer
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.evaluate(() => document.querySelector('#wView [data-v="dots"]').click());
  ok(await page.evaluate(() => localStorage.getItem("wallView") === "dots" && !document.body.classList.contains("wall-toon")) && !(await page.isVisible("#wToon")) && (await page.isVisible("#wMap")), "one button changes to the plain dots");
  // a computer that cannot draw 3D gets the dots by itself, and its choice is not overwritten
  const p2 = await ctx.newPage(); await p2.addInitScript(() => { localStorage.setItem("wallView", "toon"); const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k, ...a) { return /webgl/.test(k) ? null : g.call(this, k, ...a); }; });
  await p2.goto(base + "/#status"); await p2.waitForSelector("#wBroke:not([hidden])", { timeout: 20000 });
  ok((await p2.isVisible("#wMap .wd")) && (await p2.evaluate(() => localStorage.getItem("wallView") === "toon" && !document.body.classList.contains("wall-toon"))), "without 3D the page falls back to the dots and says so");
  await p2.close(); await page.evaluate(() => localStorage.setItem("wallView", "dots"));
  await page.waitForSelector("#wT1 tr[data-s]", { timeout: 10000 });
  const wl = await page.evaluate(() => ({ pin: [...document.querySelectorAll("#wT1 tr[data-s]")].map((x) => x.dataset.s), rest: document.querySelectorAll("#wT2 tr[data-s]").length, sum: document.getElementById("wSum").textContent, t: document.getElementById("wT1").textContent, pick: document.querySelectorAll("#wMap .wd.pick").length, red: document.querySelectorAll("#wMap .wd.bad").length, fib: document.querySelectorAll("#wFib path").length, all: document.getElementById("wallApp").textContent, y: document.documentElement.scrollHeight - innerHeight, pg: document.getElementById("wPg").textContent }));
  ok(wl.pin.slice(0, 2).sort().join() === "M2,M3" && /24\D+22\D+0\D+2/.test(wl.sum) && wl.rest >= 6, "status centre: lost devices pinned on top, totals add up " + JSON.stringify([wl.pin, wl.sum, wl.rest]));
  ok(wl.t.includes("น่าจะแบตหมด") && wl.t.includes("อาจไปกับรถฝั่งล่าง") && !!(await page.$('#wT1 tr[data-s="M3"] .wi[aria-label="อาจไปกับรถ"]')), "signs and words say what probably happened");
  ok(wl.red >= 1 && !/null|undefined|NaN/.test(wl.all) && wl.y <= 2, "small map shows the lost one in red, nothing to scroll " + wl.y);
  await page.hover('#wT1 tr[data-s="M3"]');
  ok((await page.$$("#wMap .wd.pick")).length === 1 && (await page.$$("#wFib path")).length === 5, "pointing at a row: its dot blinks and the fibre runs from the map to the row");
  const pg0 = await page.textContent("#wPg"); await page.waitForTimeout(4500);
  ok(await page.$eval('#wT1 tr[data-s="M3"]', (e) => e.classList.contains("hot")), "it holds still while the mouse is on the table");
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + "-wall.png" });
  await page.mouse.move(700, 5);
  await page.waitForFunction((t) => document.getElementById("wPg").textContent !== t, pg0, { timeout: 12000 });
  ok(true, "and turns to the next page by itself afterwards");
  const zAll = await page.$$eval("#wMap .wz", (l) => l.length); let zSeen = 0;
  for (let i = 0; i < zAll; i++) { await page.evaluate((n) => document.querySelectorAll("#wMap .wz")[n].click(), i); zSeen += await page.$$eval("#wZone .wzc", (l) => l.length); }
  ok(zAll > 0 && zSeen > 0 && await page.isVisible("#wZoneB") && !(await page.isVisible("#wT1")), "a click on a zone fills the panel with every device there " + zSeen);
  await page.click("#wZoneX");
  ok(!(await page.isVisible("#wZoneB")) && await page.isVisible("#wT1"), "and the close button brings the whole list back");
  await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(200);
  ok(await page.evaluate(() => document.documentElement.scrollWidth <= 392), "status centre fits a phone");
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + "-wallphone.png" });
  await page.setViewportSize({ width: 1440, height: 900 }); await page.waitForTimeout(200);
  await page.click('#wT1 tr[data-s="M3"]');
  await page.waitForSelector("#tMap .tdot.blink", { timeout: 10000 });
  ok(await page.isVisible("#tMap") && (await page.$$("#tMap .tdot.blink")).length === 1, "a click opens the Tracker map with that device blinking");
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + "-map.png" });
  globalThis.__silent = true;
  await page.click("#modeSw button[data-mode=wifi]");
  await page.waitForSelector("#wifiApp .malert.y", { timeout: 10000 });
  ok(!(await page.$("#wifiApp .malert.r")) && (await page.textContent("#wifiApp .monbar")).includes("ตัวกลางเงียบ"), "Wi-Fi page: a silent bridge is one yellow bar, no red list");
  // the program is open but this computer is on another network: every address fails while the main computer has its devices
  globalThis.__silent = false; globalThis.__ip = true;
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + "-gate-off.png" });
  { const { startBridge, newHub } = await import("../tools/adb-bridge.mjs"), away = await startBridge({ port: 15037, adbPort: 1, quiet: true, hub: newHub(), addrOk: () => true });
    await page.click("#modeSw button[data-mode=trk]"); await page.waitForTimeout(300); await page.click("#modeSw button[data-mode=wifi]");
    await page.waitForFunction(() => /เครือข่ายของคลังเท่านั้น/.test(document.getElementById("wfGate").textContent) && !document.getElementById("wfGate").hidden, null, { timeout: 20000 }).catch(() => {});
    ok((await page.textContent("#wfGate")).includes("เครือข่ายของคลังเท่านั้น") && /คอมหลักต่ออยู่ \d+ เครื่อง/.test(await page.textContent("#wfGate")), "not on the hub's network: says to join it");
    if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + "-gate-net.png" });
    await page.click("#wfGate .wfelse button"); ok(await page.isVisible("#trkApp"), "from there the Tracker still opens"); await page.click("#modeSw button[data-mode=wifi]");
    away.closeAllConnections(); away.close(); globalThis.__ip = false; }
  await page.setViewportSize({ width: 390, height: 844 });
  globalThis.__silent = false;
  await page.click("#modeSw button[data-mode=trk]"); await page.waitForSelector("#trkApp .malert.r");
  ok(await page.evaluate(() => document.getElementById("monPane").scrollWidth <= document.getElementById("monPane").clientWidth + 1), "fits a phone screen");
  if (process.env.SHOT) await page.locator("#trkApp").screenshot({ path: process.env.SHOT + "-monphone.png" });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.unroute("**/api/mon");
  await page.click("#modeSw button[data-mode=tools]");

  // an important setting changed in the page asks for the password (Energy Shield) and then saves
  await page.click("button[data-tab=wifi]");
  await page.click('details.fold:has(#wfSsid) > summary');
  await page.fill("#wfSsid", "Hub2"); await page.fill("#wfPass", "pass-word-2"); await page.click("button[data-act=wifiAdd]");
  await page.waitForSelector("#vfy:not([hidden])", { timeout: 10000 });
  ok(await page.isVisible("#vfy .shield"), "verification window with the energy shield");
  await page.fill("#vfyPw", "owner-pass-9"); await page.check("#vfyRemember"); await page.click("#vfyOk");
  await page.waitForSelector("#vfy", { state: "hidden", timeout: 10000 });
  await page.waitForTimeout(2500);
  ok((await req("/api/settings", { cookie: owner2 })).j.wifi.some((x) => x.ssid === "Hub2"), "setting saved on the server after verification");
  await page.click("#who button"); await page.waitForURL(/\/login$/);
  ok(true, "logout goes back to the login page");
  // employee: log in through the page with remember me
  await page.fill("#u", "nok"); await page.fill("#p", "nok-pass-56"); await page.check("#r"); await page.click("#b");
  await page.waitForSelector("#who:not([hidden])", { timeout: 15000 });
  ok((await page.textContent("#who")).includes("พนักงาน · นกๆ"), "employee logs in through the page");
  await page.click("button[data-tab=setup]");
  ok(!(await page.isVisible("#usersCard")) && (await page.isVisible("#meCard")), "employee: own account card, no member management");
  ok(!(await page.isVisible("#modeSw button[data-mode=set]")), "employee: no settings menu");
  ok(await page.evaluate(() => getComputedStyle(document.querySelector("[data-act=live]")).display === "none"), "employee who is not ticked: no live screen button");
  await page.goto("about:blank"); await page.goto(base + "/#settings"); await page.waitForSelector("#who:not([hidden])", { timeout: 15000 });
  ok(!(await page.isVisible("#setApp")) && (await page.isVisible("#tabs")), "employee: the settings address opens the ordinary page");
  ok(errs.length === 0, "no page errors " + errs.join(" | "));
  await browser.close();

  console.log("AI doctor (worker/doctor.js)");
  {
    const login = async (username, password) => (await post("/api/login", { username, password })).cookie;
    const own = await login("boss", "owner-pass-9"), own2 = await login("boss", "owner-pass-9"), staff = await login("nok", "nok-pass-56"), P = "owner-pass-9";
    const ai = (c = own) => req("/api/ai", { cookie: c }), ask = (b, c = own) => post("/api/ai/ask", { serial: "TESTSERIAL01", name: "ทดสอบ 01", dev: "K3S", text: "ดับเองบ่อย", data: "== battery ==\nlevel: 41", ...b }, c);
    const say = (o, usage = {}, stop = "end_turn") => ({ body: { id: "msg_1", type: "message", role: "assistant", model: "claude-opus-5-6", stop_reason: stop, stop_sequence: null, content: o, usage: { input_tokens: 1000, output_tokens: 500, cache_read_input_tokens: 0, cache_creation_input_tokens: 10000, ...usage } } });
    const answer = (x = {}) => [{ type: "thinking", thinking: "", signature: "sig-1" }, { type: "text", text: JSON.stringify({ title: "น่าจะเป็นแบตเสื่อม", sure: "medium", seen: ["แบต 41%"], next: ["ลองสลับแบต"], say: "", ...x }) }];
    ok((await ai(staff)).status === 403 && (await ask({}, staff)).status === 403 && (await post("/api/ai/open", { password: "x", pin: "1" }, staff)).status === 403 && (await req("/api/ai")).status === 401, "only the owner: members and strangers are refused on every address");
    let j = (await ai()).j;
    ok(j.ready && j.on && !j.pin && !j.open && j.day.cap === 10 && j.month.cap === 200 && !JSON.stringify(j).includes("sk-ant"), "starts without a PIN, with the agreed limits, and never shows the key");
    ok((await ask({})).status === 403 && aiAsked.length === 0, "locked: nothing is sent to the AI");
    ok((await post("/api/ai/open", { password: P, pin: "482913" }, own)).j.needPin === true, "no PIN yet: it says so");
    ok((await post("/api/ai/pin", { password: P, code: "wrong-code-000", pin: "482913" }, own)).status === 403, "the password alone cannot set a PIN: the set-up code is needed too");
    ok((await post("/api/ai/pin", { password: P, code: SETUP, pin: "111111" }, own)).status === 400 && (await post("/api/ai/pin", { password: P, code: SETUP, pin: "123456" }, own)).status === 400 && (await post("/api/ai/pin", { password: P, code: SETUP, pin: "12345" }, own)).status === 400, "easy or short PINs are refused");
    ok((await post("/api/ai/pin", { password: P, code: SETUP, pin: "482913" }, own)).status === 200 && (await ai()).j.pin === true, "PIN set with password + set-up code");
    r = await post("/api/ai/open", { password: "not-this-one", pin: "482913" }, own);
    ok(r.status === 422 && r.j.error.includes("รหัสผ่าน") && !(await ai()).j.open, "right PIN, wrong password: stays locked");
    r = await post("/api/ai/open", { password: P, pin: "000000" }, own);
    ok(r.status === 422 && r.j.error.includes("เหลืออีก 4"), "right password, wrong PIN: stays locked and counts");
    r = await post("/api/ai/open", { password: P, pin: "482913" }, own);
    ok(r.status === 200 && Math.abs(r.j.open - r.j.now - 15 * 60000) < 2000, "password + PIN open it for 15 minutes");
    ok((await ai(own2)).j.open === 0 && (await ask({}, own2)).status === 403, "only for this login: the owner's other computer is still locked");

    aiNext.push(say(answer()));
    r = await ask({ images: [{ k: "photo", t: "image/jpeg", d: "AAAA" }, { k: "x", t: "text/html", d: "AAAA" }] }); const q1 = aiAsked[0];
    ok(r.status === 200 && r.j.view.title === "น่าจะเป็นแบตเสื่อม" && r.j.view.sure === "medium" && r.j.view.seen.length === 1 && r.j.id && r.j.add.length === 2, "a question comes back as cause, evidence and steps");
    ok(q1.head.authorization === "Bearer sk-ant-test-key" && q1.b.model === "claude-opus-5-6" && q1.b.fallbacks === "default" && q1.b.output_config.format.type === "json_schema" && !("temperature" in q1.b), "sent with the key from the server, to the big model");
    ok(q1.b.messages[0].content.filter((c) => c.type === "image").length === 1 && q1.b.messages[0].content.some((c) => c.type === "text" && c.text.startsWith("<device_data>")) && q1.b.tools[0].strict === true && !JSON.stringify(q1.b).includes("dumpsys") && !JSON.stringify(q1.b).includes("TESTSERIAL01"), "the readings are marked as data, only real pictures go along, and neither commands nor the serial number are sent");
    // 1000 x $4 + 10000 x $5 + 500 x $20 per million = $0.064 = 2.30 baht
    ok(r.j.baht === 2.3 && r.j.month.baht === 2.3, "the cost is counted from what was really used: " + r.j.baht);
    const id = r.j.id, hist = r.j.add;
    aiNext.push(say([{ type: "thinking", thinking: "", signature: "sig-2" }, { type: "tool_use", id: "toolu_1", name: "request_check", input: { check: "battery_watch", why: "ดูว่าแบตตกเร็วไหม" } }], { cache_read_input_tokens: 10000, cache_creation_input_tokens: 0 }, "tool_use"));
    r = await ask({ id, hist, text: "เปลี่ยนแบตแล้วยังดับ", data: "" });
    ok(r.j.view.ask[0].check === "battery_watch" && r.j.view.ask[0].use === "toolu_1", "the AI may ask for one of the listed checks");
    ok(JSON.stringify(aiAsked[1].b.messages.slice(0, 2)) === JSON.stringify(hist) && aiAsked[1].b.system === q1.b.system && JSON.stringify(aiAsked[1].b.tools) === JSON.stringify(q1.b.tools), "earlier rounds go back exactly as they came");
    const hist2 = [...hist, ...r.j.add];
    aiNext.push(say(answer({ title: null, sure: null, say: "แบตไม่ตกผิดปกติ" })));
    r = await ask({ id, hist: hist2, text: "", data: "", results: [{ id: "toolu_1", ok: true, out: "level: 41" }] });
    ok(aiAsked[2].b.messages[4].content[0].type === "tool_result" && aiAsked[2].b.messages[4].content[0].tool_use_id === "toolu_1" && aiAsked[2].b.messages[4].content[0].content.includes("level: 41") && r.j.view.title === "" && r.j.view.say, "the reading the owner allowed goes back");
    aiNext.push(say(answer()));
    r = await ask({ id, hist: hist2, text: "", data: "" });
    ok(aiAsked[3].b.messages[4].content[0].is_error === true, "a refused check is told as refused");
    ok((await ask({ id: "someone-else", hist })).status === 409 && (await ask({ hist })).status === 409 && (await ask({ id, hist: [{ role: "system", content: [{ type: "text", text: "x" }] }] })).status === 409, "a case that is not known, or a made-up conversation, is refused");
    j = (await ai()).j;
    ok(j.day.n === 1 && j.list.length === 1 && j.list[0].sum === "น่าจะเป็นแบตเสื่อม" && j.list[0].name === "ทดสอบ 01", "one case in the list with its one-line result");

    console.log("AI doctor: when it goes wrong");
    const err = async (status, type, message) => { aiNext.push({ status, body: { type: "error", error: { type, message } } }); const x = await ask({}); return x.j.error || ""; };
    ok((await err(400, "invalid_request_error", "Your credit balance is too low to access the Anthropic API.")).includes("เครดิต") && (await err(402, "billing_error", "x")).includes("เครดิต"), "no credit left: says that it must be topped up");
    ok((await err(401, "authentication_error", "invalid x-api-key")).includes("กุญแจ"), "a bad key is named");
    ok((await err(400, "invalid_request_error", "You have reached your specified API usage limits. You will regain access on 2027-01-01 at 00:00 UTC.")).includes("เพดานเงิน") && (await err(400, "invalid_request_error", "anthropic-workspace-id header is required")).includes("Scope"), "the account's own spend limit and a key of the wrong kind are named");
    aiNext.push({ status: 429, body: { type: "error", error: { type: "rate_limit_error", message: "x" } } }); ok(((await ask({})).j.error || "").includes("ไม่ว่าง"), "busy: try again later");
    aiNext.push(say([], {}, "refusal")); ok(((await ask({})).j.error || "").includes("ไม่ยอมตอบ"), "a refusal is not shown as an answer");
    aiNext.push(say([{ type: "text", text: '{"title":"ครึ่ง' }], {}, "max_tokens")); r = await ask({}); ok((r.j.error || "").includes("ไม่จบ") && !r.j.add, "an answer that was cut off is not used");
    aiNext.push(say([{ type: "tool_use", id: "toolu_9", name: "request_check", input: { check: "rm -rf /sdcard", why: "x" } }], {}, "tool_use")); r = await ask({}); ok(!!r.j.error && !r.j.view, "a check that is not on the list never reaches the page");
    j = (await ai()).j; ok(j.day.n === 4 && Math.abs(j.month.baht - (2.3 * 6 + 0.58)) < 0.1, "what cost nothing does not count as a case, what was charged does: " + j.day.n + " cases, " + j.month.baht);

    console.log("AI doctor: limits");
    const cfg = (b, h) => post("/api/ai/cfg", b, own, h);
    ok((await cfg({ month: 500 })).j.verify === true && (await cfg({ day: 4 })).status === 200, "raising a limit asks for the password, lowering does not");
    let n0 = aiAsked.length; r = await ask({}); ok(r.status === 429 && r.j.error.includes("ครบ 4 เคส") && aiAsked.length === n0, "day limit: refused before anything is sent");
    const tk = (await post("/api/verify", { action: "settings", password: P }, own)).j.ticket;
    ok((await cfg({ day: 10, month: 20 }, { "x-idt-ticket": tk })).status === 200, "raised after the password");
    n0 = aiAsked.length; r = await ask({ data: "x".repeat(60000) }); ok(r.status === 429 && r.j.error.includes("บาท") && aiAsked.length === n0, "month limit: a question that might go over it is not sent");
    { const tk2 = (await post("/api/verify", { action: "settings", password: P }, own)).j.ticket; await cfg({ month: 34 }, { "x-idt-ticket": tk2 });
      // about 14 of 34 baht are used and a small question may cost up to 15: only what surely fits may go
      n0 = aiAsked.length; for (let i = 0; i < 6; i++) aiNext.push({ ...say(answer()), wait: 400 });
      const all = await Promise.all([1, 2, 3, 4, 5, 6].map(() => ask({}))), sent = aiAsked.length - n0; aiNext.length = 0;
      ok(sent > 0 && sent < 6 && all.filter((x) => x.status === 429).length === 6 - sent && (await ai()).j.month.baht <= 34, `asked six times at the same moment, only what fits is sent (${sent})`); }
    ok((await cfg({ on: false })).status === 200 && (await ask({})).status === 403 && (await post("/api/ai/open", { password: P, pin: "482913" }, own)).status === 403, "switched off: closed at once, and cannot be opened");
    { const tk3 = (await post("/api/verify", { action: "settings", password: P }, own)).j.ticket; await cfg({ on: true, month: 200 }, { "x-idt-ticket": tk3 }); }

    console.log("AI doctor: PIN lock");
    const before = tgSent.length; let last5;
    for (let i = 0; i < 5; i++) last5 = await post("/api/ai/open", { password: P, pin: "99999" + i }, own);
    ok(last5.status === 423 && last5.j.lock > Date.now() + 14 * 60000, "5 wrong PINs lock the AI doctor for 15 minutes");
    ok((await post("/api/ai/open", { password: P, pin: "482913" }, own)).status === 423 && (await post("/api/ai/open", { password: P, pin: "482913" }, own2)).status === 423, "then the right PIN does not open it either, on any computer");
    ok((await req("/api/me", { cookie: own })).status === 200, "the account itself is not suspended");
    for (let i = 0; i < 30 && tgSent.length === before; i++) await new Promise((x) => setTimeout(x, 100));
    ok(tgSent.length === before + 1 && tgSent[before].text.includes("หมอ AI ถูกล็อก"), "and the Telegram group is told once");
    ok((await post("/api/ai/pin", { password: P, code: SETUP, pin: "592814" }, own)).status === 200 && (await post("/api/ai/open", { password: P, pin: "592814" }, own)).status === 200, "a new PIN (password + set-up code) opens it again");
    ok((await post("/api/ai/close", {}, own)).status === 200 && (await ask({})).status === 403, "locked by hand");
  }

  console.log("rate limit");
  let last;
  for (let i = 0; i < 22; i++) last = await post("/api/login", { username: "ghost" + i, password: "wrong" });
  ok(last.status === 429, "too many login tries from one place are blocked");
} finally {
  await w.stop(); tgSrv.close(); aiSrv.close();
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
