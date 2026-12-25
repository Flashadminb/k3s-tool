// Find mode with Bluetooth (docs/ideas/find-mode.md): the commands on the lost device (really run, with dash and a stand-in
// for the signal program), the computer's window with pretend devices and a pretend server, and the walking page of the phone.
import { createRequire } from "node:module"; import { readFileSync, writeFileSync, existsSync, mkdtempSync, mkdirSync, chmodSync } from "node:fs"; import { execFile } from "node:child_process"; import { tmpdir } from "node:os"; import { join } from "node:path"; import http from "node:http";
import * as plan from "../src/applan.js";
import { startCmd, ringCmd, stopCmd, lookCmd, readLog, readScan, areaOf } from "../src/beacon.js";
const { chromium } = createRequire(import.meta.url)("playwright");
let pass = 0, fail = 0; const ok = (c, m) => { if (c) { pass++; console.log("  ok  " + m); } else { fail++; console.log("  FAIL " + m); } }, wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms = 8000) => { for (const t = Date.now(); Date.now() - t < ms; await wait(40)) if (await f()) return true; return false; };

console.log("which part of the hub");
const M = (b) => (/^AP/.test(b) ? { ap: { name: "21AP " + b.slice(2) } } : null), at = (l) => areaOf(l.map(([bssid, rssi]) => ({ bssid, rssi })), M, plan, 5);
ok(at([["AP15", -50], ["AP16", -54], ["AP3", -51], ["??", -30]]).t === "AP 15 - AP 16" && at([["AP16", -50], ["AP15", -54]]).go === "AP 15 - 16", "between two neighbours that are nearly as strong, whichever is first");
ok(at([["AP15", -50], ["AP16", -70]]).t === "AP 15" && at([["AP15", -50], ["AP9", -51]]).t === "AP 15" && at([["AP15", -80], ["AP15", -60], ["AP16", -58]]).t === "AP 15 - AP 16", "one that is far weaker, or far away on the plan, does not count");
ok(at([["??", -30]]) === null && areaOf([{ bssid: "x", rssi: -1 }], () => ({ ap: { name: "MEETING" } }), plan).t && at([["AP15", -50]]).dots.filter((d) => d[3]).length === 1, "unknown access points: no area is made up");
const scan = readScan("    BSSID              Frequency      RSSI           Age(sec)     SSID                                 Flags\n  aa:bb:cc:00:00:07       5180    -61               0.5    Flash Hub  [WPA2-PSK-CCMP][RSN-PSK-CCMP][ESS]\n  aa:bb:cc:00:00:08       2412    -80(0:-83/1:-88)               0.5      [ESS]\nrubbish\n");
ok(scan.length === 2 && scan[0].bssid === "AA:BB:CC:00:00:07" && scan[1].rssi === -80, "the device's list of access points is read, hidden names too");

console.log("on the lost device");
const ROOT = mkdtempSync(join(tmpdir(), "find-")), BIN = join(ROOT, "bin"), TMP = join(ROOT, "tmp"), F = (n) => join(TMP, n); mkdirSync(BIN); mkdirSync(TMP);
const mode = (s) => writeFileSync(join(ROOT, "mode"), s), rd = (n) => (existsSync(F(n)) ? readFileSync(F(n), "utf8") : ""); mode("ok");
// the stand-in keeps the program's promises: follows the file, writes the same words, puts Bluetooth back
writeFileSync(join(BIN, "app_process"), `#!/bin/sh
id=$3; dir=$5; L=$dir/idata-find.log; [ "$2" = Beacon ] || exit 1; [ -f "$CLASSPATH" ] || exit 1; echo "BT off" >> $L; m=$(cat ${ROOT}/mode)
case $m in ok) echo on > ${ROOT}/bt; echo SENDING >> $L;; mute) sleep 100;; *) echo "FAIL $m" >> $L;; esac; was=0
while :; do read f r < $dir/idata-find 2>/dev/null || break; [ "$f" = "$id" ] || break; [ "$r" = "$was" ] || { [ "$r" = 1 ] && echo RING >> $L || echo QUIET >> $L; was=$r; }; sleep 0.05; done
sleep 0.4; echo "off by $id" > ${ROOT}/bt; echo END >> $L\n`); chmodSync(join(BIN, "app_process"), 0o755);
const run = (c) => new Promise((r) => execFile("dash", ["-c", c.replaceAll("/data/local/tmp", TMP)], { env: { ...process.env, PATH: BIN + ":" + process.env.PATH } }, (e, out, err) => r({ out, err, code: e ? e.code || 1 : 0 })));
const A = crypto.randomUUID(), B = crypto.randomUUID(), look = async (id) => readLog((await run(lookCmd(id))).out), bt = () => readFileSync(join(ROOT, "bt"), "utf8").trim(); writeFileSync(F("idata-beacon.dex"), "x");
ok((await run(startCmd(A))).out.includes("UP") && await until(async () => (await look(A)).st === "send") && bt() === "on", "started, and it says that it sends");
ok((await run(ringCmd(A, true))).out.includes("OK") && await until(async () => (await look(A)).ring) && (await run(ringCmd(A, false))).code === 0 && await until(async () => !(await look(A)).ring), "rings and stops ringing");
ok(!(await run(ringCmd(B, true))).out.includes("OK") && (await look(B)).st === "stop" && (await run(stopCmd(B))).code === 0 && (await look(A)).st === "send", "another search cannot touch it");
await run(startCmd(B)); ok(await until(async () => (await look(B)).st === "send") && bt() === "on" && (await look(A)).st === "stop", "a new search takes over: the older one ends first, so Bluetooth stays on for the new one");
await run(stopCmd(B)); ok(await until(async () => (await look(B)).st === "stop") && await until(() => bt() === "off by " + B) && !existsSync(F("idata-find")), "stopped: it ends and Bluetooth goes back to off");
await run(startCmd(A)); await until(async () => (await look(A)).st === "send"); await run(stopCmd(A)); await run(startCmd(B)); await until(async () => (await look(B)).st === "send"); await wait(900);
ok((await look(B)).st === "send" && bt() === "on", "stopped and looked for again at once: the old one does not switch the new one off"); await run(stopCmd(B));
for (const [m, re] of [["off NullPointer", /Flash IT/], ["off SecurityException: Need BLUETOOTH ADMIN permission", /Android 12/], ["none", /ไม่มีบลูทูธ/], ["lost", /ถูกปิดระหว่างหา/], ["cannot", /ส่งสัญญาณแบบนี้ไม่ได้/], ["start 2", /ไม่ยอมส่ง/]]) { mode(m); await run(startCmd(A)); await until(async () => (await look(A)).st === "fail"); const r = await look(A); ok(r.st === "fail" && re.test(r.why), `"${m.slice(0, 30)}" is said plainly: ${r.why}`); await run(stopCmd(A)); }
let threw = 0; for (const f of [() => startCmd("x; reboot"), () => ringCmd("$(id)", 1), () => stopCmd("")]) try { f(); } catch (e) { threw++; } ok(threw === 3, "only a real code ever reaches the device's shell");
mode("ok");

const browser = await chromium.launch(), SHOT = process.env.SHOT, errs = [];
console.log("the computer's window");
const html = readFileSync(new URL("../dist/test.html", import.meta.url)), WALK = readFileSync(new URL("../worker/find.html", import.meta.url), "utf8"), asked = []; let role = "admin", srvS = {}, n = 0;
const srv = http.createServer((q, r) => { let b = ""; q.on("data", (d) => (b += d)); q.on("end", () => {
  const J = (o, s = 200) => { r.writeHead(s, { "content-type": "application/json" }); r.end(JSON.stringify(o)); }, u = q.url.split("?")[0], body = b ? JSON.parse(b) : {};
  if (u === "/api/me") return J({ role, name: "ทดสอบ", username: "boss", live: true }); if (u === "/api/settings") return J({});
  if (u === "/api/tracker/map") return J({ zones: [], alias: {}, aps: [{ name: "21AP 15", mac: "AA:BB:CC:00:00:07", zone: 1 }, { name: "21AP 16", mac: "AA:BB:CC:10:00:08", zone: 1 }] });
  if (u.startsWith("/api/find/")) { asked.push([u.slice(10), body]); const s = srvS[body.id];
    if (u.endsWith("start")) { n++; const id = "f" + n; srvS[id] = { open: true, found: 0, ring: false, look: null }; return J({ id, token: "tok" + n + "x".repeat(18), uuid: n === 1 ? A : B, end: Date.now() + 36e5 }); }
    if (u.endsWith("ring")) { s.ring = body.on; return J({ ok: true }); } if (u.endsWith("beat")) return J({ ...s, end: Date.now() + 36e5 }); return J({ ok: true }); }
  if (u.startsWith("/api/")) return J({ error: "not in this test" }, 500); r.setHeader("content-type", "text/html; charset=utf-8"); r.end(html); }); }).listen(0);
const page = await browser.newPage({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: SHOT ? 2 : 1 }); page.on("pageerror", (e) => errs.push(e.stack));
await page.addInitScript(() => { try { localStorage.setItem("k3s-tool:fx", '"eco"'); localStorage.setItem("k3s-tool:fxV2", "1"); } catch (e) {} });
await page.exposeFunction("__sh", async (s, c) => (/idata-find/.test(c) ? run(c) : { out: /list-scan-results/.test(c) ? "aa:bb:cc:00:00:07 5180 -52 0.5 Hub [ESS]\naa:bb:cc:10:00:08 5180 -55 0.5 Hub [ESS]\n" : /getprop ro.product.model/.test(c) ? "K3S" : /ro.build.version.release/.test(c) ? "12" : "", err: "", code: 0 }));
const pushed = []; await page.exposeFunction("__push", (s, p, b) => { pushed.push([p, b.length]); writeFileSync(p.replace("/data/local/tmp", TMP), Buffer.from(b)); }); await page.exposeFunction("__pull", () => []);
const T = (s, p = page) => p.textContent(s), has = (s, re, p = page, ms = 12000) => p.waitForFunction(([x, y]) => { const e = document.querySelector(x); return e && new RegExp(y).test(e.textContent); }, [s, re], { timeout: ms }).then(() => true, () => false), shot = (p, k) => (SHOT ? p.screenshot({ path: `${SHOT}-${k}.png` }) : null);
const B64 = `http://localhost:${srv.address().port}/`;
await page.goto(B64); await page.waitForSelector("#who:not([hidden])"); await page.evaluate(() => { window.__wifi = [{ serial: "10.0.0.5:5555", state: "device", model: "K3S" }, { serial: "10.0.0.6:5555", state: "device", model: "K3S" }]; window.__wifiMap = { "10.0.0.5:5555": "KLOST00001", "10.0.0.6:5555": "KLOST00002" }; });
const find = (i) => page.evaluate((k) => window.__find1(k), i);
await page.evaluate(async () => { for (const a of ["10.0.0.5:5555", "10.0.0.6:5555"]) await window.__open(a); });
await find("KLOST00001"); ok(await has("#fdSend b", "กำลังส่งอยู่") && pushed.some(([p, l]) => p.endsWith("idata-beacon.dex") && l > 5000), "one press: the program goes to the device and it sends");
ok(await has("#fdArea b", "AP 15 - AP 16") && await until(() => asked.some(([k, b]) => k === "beat" && b.st === "send" && b.area && b.area.t === "AP 15 - AP 16")), "the area comes from what the device hears, and goes to the phone's page");
srvS.f1.look = { lv: 4 }; ok(await has("#fdLook b", "แรง 4 จาก 10"), "shows that a phone hears it");
const qrOk = await page.evaluate(() => { const p = document.querySelector("#fdQr path"); return !!p && p.getAttribute("d").length > 2000; }); ok(qrOk, "a QR code for the phone"); await shot(page, "pc");
srvS.f1.ring = true; ok(await until(() => rd("idata-find").includes(" 1")) && await has("#fdRing", "หยุดร้อง"), "the phone asked for the ring: the device rings"); await page.click("#fdRing"); ok(await until(() => rd("idata-find").trim().endsWith(" 0")), "stopped from the computer");
await page.keyboard.press("Escape"); ok(await page.isHidden("#findCard") && (await look(A)).st === "send", "closing the window leaves the search running");
srvS.f1.found = Date.now(); ok(await until(async () => (await look(A)).st === "stop"), "'found' on the phone stops the device"); await find("KLOST00001"); ok(await has("#fdSend b", "กำลังส่งอยู่") && n === 2, "looking for it again is a new search with a new code");
const two = await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem("k3s-tool:finds"))).length); ok(two === 1, "a running search is remembered in this browser");
await page.click("#fdStop"); ok(await has("#fdSend b", "เลิกหาแล้ว") && await until(async () => (await look(B)).st === "stop") && asked.some(([k]) => k === "stop") && await has("#fdQr", "จบแล้ว"), "given up: stopped on the device and on the server");
await page.close(); role = "staff"; const p2 = await browser.newPage(); await p2.goto(B64); await p2.waitForSelector("#who:not([hidden])"); ok(await p2.evaluate(() => window.__find1 && !window.__mayFind()), "a member does not get it while it is being tried"); await p2.close();

console.log("the phone's page");
const state = { open: true, name: "ทดสอบ 01", uuid: A, st: "send", why: "", link: true, pc: true, area: { t: "AP 15 - AP 16", n: "แถวล่าง", go: "AP 15 - 16", at: 1, dots: [["15", 347, 421, 1], ["16", 485, 421, 1], ["14", 222, 420, 0], ["17", 622, 421, 0]] }, ring: 0, left: 3e6 };
const walkSrv = http.createServer((q, r) => { let b = ""; q.on("data", (d) => (b += d)); q.on("end", () => { const act = q.url.split("/")[3], S = st.get(q.url.split("/")[2]); if (!act) { r.setHeader("content-type", "text/html; charset=utf-8"); return r.end(WALK); } S.got.push([act, JSON.parse(b || "{}")]); if (act === "ring") S.s.ring = JSON.parse(b).on ? 30000 : 0; if (act === "found") S.s = { open: false, found: 1, name: S.s.name }; r.writeHead(200, { "content-type": "application/json" }); r.end(JSON.stringify(act === "s" ? S.s : { ok: true, ring: S.s.ring })); }); }).listen(0), st = new Map();
const AND = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36", IPH = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";
const phone = async (key, { ua = AND, kind = "", w = 390, h = 760, s = {} } = {}) => {
  st.set(key, { s: { ...state, ...s }, got: [] }); const c = await browser.newContext({ userAgent: ua, viewport: { width: w, height: h }, hasTouch: true, isMobile: true, deviceScaleFactor: SHOT ? 2 : 1 }), p = await c.newPage(); p.on("pageerror", (e) => errs.push(key + " " + e.stack));
  await p.addInitScript((k) => { window.__asked = []; if (k === "app") window.IdataFind = { start: (u) => { window.__asked.push(u); }, stop: () => { window.__asked.push("stop"); } }; else {
    const L = []; const bt = { addEventListener: (t, f) => L.push(f), watchAdvertisements: async (o) => { if (k === "deny") throw new Error("Bluetooth is off"); window.__asked.push(o); } }; Object.defineProperty(navigator, "bluetooth", { configurable: true, value: k ? bt : undefined }); window.__fire = (uuids, rssi, id = "a") => L.forEach((f) => f({ uuids, rssi, device: { id } })); } }, kind);
  await p.goto(`http://localhost:${walkSrv.address().port}/f/${key}`); await p.waitForFunction(() => !/กำลังโหลด/.test(document.getElementById("sheetIn").textContent)); return p; };
const send = (p, db, ms, how = "adv") => p.evaluate(([v, t, k, u]) => new Promise((done) => { const end = performance.now() + t, i = setInterval(() => { const x = v + Math.random() * 6 - 3; k === "adv" ? window.__find.adv(Math.round(x)) : window.__fire([u], Math.round(x)); if (performance.now() > end) { clearInterval(i); done(); } }, 100); }), [db, ms, how, A]);
await Promise.all([
  (async () => { const p = await phone("ios", { ua: IPH }), t = await T("#sheetIn", p); ok(/Bluefy/.test(t) && /Enable BLE Advertisements/.test(t) && await p.isHidden("#go").catch(() => true), "iPhone in Safari: told to open it in Bluefy"); await shot(p, "ios");
// Bluefy 3.9.3: only a list to choose from; the first time nothing is near, then it is there but cannot be listened to, then all is well
    await p.evaluate(() => { let n = 0; Object.defineProperty(navigator, "bluetooth", { configurable: true, value: { requestDevice: async (o) => { window.__pick = o; if (++n === 1) throw new DOMException("User cancelled", "NotFoundError"); return n === 2 ? { gatt: 1 } : (() => { let f, busy = null; return { id: "d1", addEventListener: (t, g) => (f = g), watchAdvertisements: async (o) => { window.__w = (window.__w || 0) + 1; if (busy && !busy.aborted) return; busy = o.signal; if (!window.__mute) setTimeout(() => { window.__said = (window.__said || 0) + 1; f({ rssi: -66 }); }, 150); } }; })(); } } }); });
    ok(await has("#sheetIn", "แตะเครื่องที่ขึ้นในรายการ", p, 6000) && /AP 15 - 16/.test(await T("#sheetIn", p)) && /requestDevice/.test(await T("#probe", p)), "Bluefy with only a list: choose the device, no install steps"); await shot(p, "pick");
    await p.click("#go"); ok(await has("#why", "ยังไม่อยู่ในบริเวณ", p) && (await p.evaluate(() => window.__pick.filters[0].services[0])) === A, "an empty list: not in the area yet; only this search's signal is asked for");
    await p.click("#go"); ok(await has("#why", "ปิด Bluefy ให้สนิท", p) && /gatt/.test(await T("#probe", p)), "cannot listen to it: restart Bluefy, and what the device offers is shown");
    await p.click("#go"); await p.waitForFunction(() => document.getElementById("sheet").hidden); await wait(9000); ok(/ใกล้/.test(await T("#word", p)) && (await p.evaluate(() => window.__said)) >= 6 && await p.isHidden("#lost"), "an iPhone tells it once per listening: begun again all the time, the wave stays (" + (await p.evaluate(() => window.__said)) + " in 9 s)");
    await p.evaluate(() => { window.__mute = 1; }); ok(await has("#word", "ยังไม่อยู่", p, 12000) && await p.isVisible("#pick") && await p.isVisible("#rep"), "really silent: choose again, and the check code"); await shot(p, "lost"); await p.evaluate(() => { window.__mute = 0; }); await p.click("#pick"); ok(await has("#word", "ใกล้", p, 5000) && await p.isHidden("#lost"), "chosen again: the wave is back"); await p.close();
    const p2 = await phone("late", { ua: IPH });
    await p2.evaluate(() => Object.defineProperty(navigator, "bluetooth", { configurable: true, value: { requestDevice() {}, watchAdvertisements: async () => {} } })); ok(await has("#sheetIn", "เริ่มเดินหา", p2, 6000), "Bluetooth that is ready late: the start button comes by itself"); await p2.click("#go"); await p2.waitForFunction(() => document.getElementById("sheet").hidden); await p2.close(); })(),
  (async () => { const p = await phone("droid"), h = await p.getAttribute("#inapp", "href"); ok(h === "intent://f/droid#Intent;scheme=idatafind;package=th.flashbpl.idatafind;end" && /โหลดแอป/.test(await T("#sheetIn", p)), "Android in Chrome: the app, and the same search opens in it"); await shot(p, "android"); await p.close(); })(),
  (async () => { const p = await phone("over", { kind: "app", s: { open: false, found: 0 } }); ok(/จบแล้ว/.test(await T("#sheetIn", p)), "an old QR code: the search is over"); await p.close(); })(),
  (async () => { const p = await phone("deny", { ua: IPH, kind: "deny" }); await p.click("#go"); ok(await has("#why", "Bluetooth is off", p) && await p.isVisible("#go"), "the phone refuses to listen: said, and it can be tried again"); await p.close(); })(),
  (async () => {      // the walk with the Android app
    const p = await phone("app", { kind: "app" }); await p.click("#go"); ok((await p.evaluate(() => window.__asked[0])) === A && await p.isHidden("#sheet"), "in the app: listens for the code of this search only");
    ok(await has("#word", "ยังไม่อยู่", p) && await has("#trend", "เดินไปแถว AP 15 - 16 ก่อน", p) && (await T("#at", p)) === "AP 15 - AP 16" && !(await p.evaluate(() => window.__beeps)), "no signal: 'not in the area yet', where to go, and no sound"); await shot(p, "walk-none");
    await send(p, -90, 3000); const b1 = await p.evaluate(() => window.__beeps); ok(/ยังไกล/.test(await T("#word", p)) && b1 >= 1 && b1 <= 6, `far away: a slow beep (${b1} in 3 s)`); await shot(p, "walk-far");
    await send(p, -76, 3000); ok(/ใกล้เข้ามา/.test(await T("#word", p)) , "nearer: " + await T("#word", p)); await shot(p, "walk-mid"); await send(p, -50, 3200); const b2 = await p.evaluate(() => window.__beeps); await send(p, -50, 2000); const b3 = await p.evaluate(() => window.__beeps); ok(/อยู่ตรงนี้/.test(await T("#word", p)) && (b3 - b2) / 2 > 5 && /dBm/.test(await T("#raw", p)), `beside it: a fast beep (${((b3 - b2) / 2).toFixed(1)} a second)`); await shot(p, "walk-here");
    ok(st.get("app").got.some(([a, b]) => a === "s" && b.lv >= 8), "the strength goes back to the computer");
    await p.click("#snd"); const m = await p.evaluate(() => window.__beeps); await send(p, -50, 700); ok((await p.evaluate(() => window.__beeps)) === m, "the sound can be switched off"); await p.click("#snd");
    await wait(3000); ok(/อยู่ตรงนี้|ใกล้/.test(await T("#word", p)), "a gap of 3 seconds changes nothing"); ok(await has("#word", "ยังไม่อยู่", p, 4000) && await has("#trend", "เดินกลับทางเดิม", p, 2000), "longer: the signal is lost, walk back"); const q = await p.evaluate(() => window.__beeps); await wait(800); ok((await p.evaluate(() => window.__beeps)) === q, "and it is quiet");
    await p.evaluate(() => window.__find.state("off")); ok(await has("#word", "บลูทูธ", p, 3000), "Bluetooth of the phone is off: said, not 'out of range'"); await p.evaluate(() => window.__find.state("ok"));
    await p.click("#ring"); ok(await has("#ring", "หยุดร้อง", p) && st.get("app").got.some(([a, b]) => a === "ring" && b.on), "asks the device to ring");
    st.get("app").s = { ...state, st: "fail", why: "เปิดบลูทูธไม่ได้", link: false }; ok(await has("#word", "ไม่ได้", p, 6000) && /เห็นล่าสุดที่/.test(await T("#near", p)) && await p.isDisabled("#ring"), "the device cannot send: 'not sending', and the last place"); await shot(p, "walk-dead"); await send(p, -70, 1500); ok(/ใกล้/.test(await T("#word", p)), "a signal that is heard always shows, whatever the computer says");
    st.get("app").s = { ...state }; await p.click("#found"); ok(!st.get("app").got.some(([a]) => a === "found"), "'found' is asked twice"); await p.click("#found"); ok(await has("#sheetIn", "เจอ ทดสอบ 01 แล้ว", p) && (await p.evaluate(() => window.__asked.at(-1))) === "stop", "found: the page closes and the app stops listening"); await p.close(); })(),
  (async () => {      // Bluefy on an iPhone
    const p = await phone("bluefy", { ua: IPH, kind: "bt", w: 360, h: 600 }); await p.click("#go"); await p.evaluate((o) => { window.__fire(["0000feaa-0000-1000-8000-00805f9b34fb"], -40, "x"); window.__fire([o], -40, "y"); }, B); await wait(1200); ok(/ยังไม่อยู่/.test(await T("#word", p)) && /อื่น 2 ตัว/.test(await T("#raw", p)), "Bluefy: other devices, and the signal of another search, do not count");
    await p.evaluate((u) => { window.__t = setInterval(() => window.__fire([u.toUpperCase()], -66, "z"), 120); }, A); ok(await has("#word", "ใกล้", p, 4000), "and the right one shows"); const box = await p.evaluate(() => { const r = document.getElementById("found").getBoundingClientRect(); return r.bottom <= innerHeight && document.documentElement.scrollWidth <= innerWidth; }); ok(box, "a small phone shows everything without scrolling"); await shot(p, "walk-small"); await p.close(); })()
]);
ok(errs.length === 0, "no page errors " + errs.join("\n").slice(0, 600));
await browser.close(); srv.close(); walkSrv.close();
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
