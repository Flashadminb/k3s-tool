// Low battery (src/battwarn.js), warning and block: the watchman really runs (dash, a minute is 0.2 s here), then the box that picks the devices.
import { createRequire } from "node:module"; import { readFileSync, writeFileSync, existsSync, mkdtempSync, mkdirSync, chmodSync, unlinkSync } from "node:fs"; import { execFile } from "node:child_process"; import { tmpdir } from "node:os"; import { join } from "node:path"; import http from "node:http";
import { start, stop, tryNow, tryBlock, free, state, startCmd, cleanLevel, cleanBlock, readState, stateText } from "../src/battwarn.js";
const { chromium } = createRequire(import.meta.url)("playwright");
let pass = 0, fail = 0; const ok = (c, m) => { if (c) { pass++; console.log("  ok  " + m); } else { fail++; console.log("  FAIL " + m); } }, wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms = 8000) => { for (const t = Date.now(); Date.now() - t < ms; await wait(40)) if (await f()) return true; return false; };
const ROOT = mkdtempSync(join(tmpdir(), "batt-")), BIN = join(ROOT, "bin"); mkdirSync(BIN);
const stub = (n, b) => { writeFileSync(join(BIN, n), "#!/bin/sh\n" + b + "\n"); chmodSync(join(BIN, n), 0o755); };
stub("sleep", `[ "$1" = 60 ] && exec /bin/sleep 0.2; exec /bin/sleep 0.02`);      // not faster: every round starts programs, and the other suites run at the same time
stub("dumpsys", `if [ "$1" = power ]; then [ -f "$DEV/lit" ] && echo "  mWakefulness=Awake" || echo "  mWakefulness=Asleep"; else cat "$DEV/bat" 2>/dev/null; fi`);
stub("app_process", `echo "say $3 · rings \${5:-0}" >> "$DEV/log"; [ -f "$DEV/silent" ] && echo "NONE refused" || echo SAID; [ "\${5:-0}" = 0 ] || { [ -f "$DEV/silent" ] && echo "NORING refused" || echo RANG; }`);
stub("cmd", `[ -f "$DEV/old" ] && { echo "cmd: not found" >&2; exit 127; }; echo "cmd $*" >> "$DEV/log"; [ "$1" = notification ] && [ -f "$DEV/mute" ] && { echo "Unknown command: post"; exit 0; }; echo "posting:"`);
stub("settings", `echo "settings $*" >> "$DEV/log"; [ "$1" = get ] && case "$4$3" in *_mode) echo 1;; *) echo 88;; esac; true`);
stub("input", `echo "input $*" >> "$DEV/log"; case "$2" in 224) : > "$DEV/lit";; 223) rm -f "$DEV/lit";; esac`);
/** a pretend device: its own folder, battery, log */
function make(s) {
  const D = join(ROOT, s); mkdirSync(join(D, "tmp"), { recursive: true }); writeFileSync(join(D, "log"), "");
  const run = (c) => new Promise((r) => execFile("dash", ["-c", c.replaceAll("/data/local/tmp", join(D, "tmp"))], { env: { ...process.env, DEV: D, PATH: BIN + ":" + process.env.PATH } }, (e, out, err) => r({ out, err, code: e ? e.code || 1 : 0 })));
  const x = { sh: run, push: async (u, p) => writeFileSync(p.replace("/data/local/tmp", join(D, "tmp")), u), lit: () => existsSync(join(D, "lit")), wake: () => writeFileSync(join(D, "lit"), ""), bat: (l, chg) => writeFileSync(join(D, "bat"), l == null ? "" : `Current Battery Service state:\n  AC powered: false\n  USB powered: ${!!chg}\n  Max charging current: 500000\n  status: ${chg ? 2 : 3}\n  level: ${l}\n  scale: 100\n  temperature: 312\n`),
    log: () => readFileSync(join(D, "log"), "utf8"), clear: () => writeFileSync(join(D, "log"), ""), told: () => (x.log().match(/notification post/g) || []).length, pid: () => +readFileSync(join(D, "tmp/idata-batt.on"), "utf8").split(" ")[0], file: (n) => join(D, n) };
  x.bat(76); return x;
}
const alive = (p) => { try { process.kill(p, 0); return true; } catch (e) { return false; } };

console.log("the watchman on the device");
const a = make("A"); ok((await state(a)).k === "off", "never switched on: off");
await start(a, 20); const s1 = await state(a); ok(s1.k === "on" && s1.v === 20, "switched on, and it says at which level");
await wait(700); ok(a.told() === 0, "76%: quiet"); a.bat(21); await wait(700); ok(a.told() === 0, "21%: still quiet");
a.bat(20); ok(await until(() => a.told() === 1) && a.log().includes("แบตเหลือ 20%") && a.log().includes("vibrator vibrate"), "20%: vibrates and shows the message with the level");
a.bat(17); await wait(600); ok(a.told() === 1, "lower: not again and again");
a.bat(17, true); await wait(700); a.bat(18); ok(await until(() => a.told() === 2), "charged a little and pulled out below the level: warns again");
a.bat(12, true); await wait(700); ok(a.told() === 2, "charging: quiet"); a.bat(null); await wait(700); ok(a.told() === 2 && (await state(a)).k === "on", "a battery that cannot be read never warns"); a.bat(76); await wait(600);
const p1 = a.pid(); await start(a, 30); ok(await until(() => !alive(p1)) && (await state(a)).v === 30, "a new level replaces the old watchman"); a.bat(28); ok(await until(() => a.told() === 3), "and is the one that counts"); await wait(700); ok(a.told() === 3, "only one of them warns");
const p2 = a.pid(); process.kill(p2); await until(() => !alive(p2)); const s2 = await state(a); ok(s2.k === "dead" && s2.v === 30, "gone after a restart: the page can tell");
writeFileSync(a.file("tmp/idata-batt.on"), process.pid + " " + readFileSync(a.file("tmp/idata-batt"), "utf8").split(" ")[1]); ok((await state(a)).k === "dead", "its number belongs to something else now: not taken for the watchman"); await stop(a); ok(alive(process.pid) && (await state(a)).k === "off", "and stopping does not end that other program");
await start(a, 20); const p3 = a.pid(); await stop(a); ok(await until(() => !alive(p3)) && !existsSync(a.file("tmp/idata-batt")) && !existsSync(a.file("tmp/idata-batt.on")), "switched off: ends at once, nothing left behind");
ok(!/pm (suspend|disable|hide)|force-stop|svc |reboot|keyevent 26/.test(startCmd(20, "x", 10)), "it never suspends, closes or switches off anything");
a.clear(); const y = await tryNow(a), L = a.log(), pos = (x) => L.indexOf(x); ok(y.note && y.buzz && y.text && a.told() === 1 && /say ⚠️ แบตเหลือ 28%/.test(L), "try now: warns at once, with the text on top of the screen"); writeFileSync(a.file("silent"), ""); const y2 = await tryNow(a, true); ok(!y2.text && !y2.sound && y2.note, "a device that shows no text on top and makes no sound: the page can tell"); unlinkSync(a.file("silent"));
ok(pos("input keyevent 224") >= 0 && pos("input keyevent 224") < pos("notification post") && pos("notification post") < pos("expand-notifications") && pos("expand-notifications") < pos("brightness 255") && pos("brightness 255") < pos("statusbar collapse") && L.lastIndexOf("screen_brightness 88") > L.lastIndexOf("screen_brightness 3\n"), "wakes the screen, opens the message, flashes, puts the brightness back, closes the list");
a.clear(); a.bat(76); await start(a, 20); a.bat(10); await until(() => a.log().includes("brightness 255")); await stop(a); await wait(500); ok(a.log().trim().endsWith("settings put system screen_brightness 88\nsettings put system screen_brightness_mode 1"), "stopped in the middle of flashing: the brightness still comes back"); a.bat(76);
for (const f of ["old", "mute"]) { writeFileSync(a.file(f), ""); a.clear(); ok(!(await tryNow(a)).note && !a.log().includes("expand") && /brightness 255/.test(a.log()) && a.log().trim().endsWith("settings put system screen_brightness 88\nsettings put system screen_brightness_mode 1"), "cannot show a message (" + f + "): flashes and puts the brightness back"); unlinkSync(a.file(f)); }
ok(!y.sound && L.includes("· rings 0"), "silent when the sound is off"); a.clear(); ok((await tryNow(a, true)).sound && a.log().includes("· rings 4"), "with the sound: it rings");
a.clear(); a.bat(76); await start(a, 20, 0, { sound: true }); const sl = await state(a); a.bat(9); ok(sl.s && /20% 🔊/.test(stateText(sl)) && await until(() => a.log().includes("แบตเหลือ 9% · กรุณานำเครื่องไปชาร์จ · rings 4")), "the watchman sounds too, and the page shows that"); await stop(a); a.bat(28);
console.log("the block");
const k = make("K"), st1 = async () => (await state(k)).h, fast = { grace: 2 }, quiet = async () => { k.wake(); await wait(900); return k.lit(); }; k.wake();
await start(k, 20); k.bat(5); await until(() => k.told() === 1); ok(await quiet() && !k.log().includes("keyevent 223"), "only the warning chosen: an empty battery never darkens the screen"); k.bat(76);
await start(k, 20, 10, fast); const b1 = await state(k); ok(b1.v === 20 && b1.c === 10 && /ห้ามใช้ที่ 10%/.test(stateText(b1)), "both levels are shown"); k.clear(); k.bat(15); ok(await until(() => k.told() === 1) && await quiet(), "15%: the warning only");
k.bat(10); ok(await until(async () => await st1() === "soon") && k.lit(), "10%: first it says so"); ok(await until(() => k.log().includes("จอจะดับใน 1 นาที")) && !k.log().includes("keyevent 223"), "with a minute to finish the work, screen still on");
ok(await until(() => !k.lit()) && await st1() === "block", "then the screen goes dark"); for (const n of [1, 2]) { k.wake(); ok(await until(() => !k.lit()), "woken again: dark again, " + n); } ok(k.log().includes("เสียบชาร์จก่อน"), "and says why");
k.bat(12); k.wake(); ok(await until(() => !k.lit()), "a level that jumps up a little does not end it"); k.bat(10, true); ok(await until(async () => await st1() === "on") && await quiet() && k.log().includes("ใช้งานได้แล้ว"), "charger in: usable at once, at the same 10%");
k.clear(); k.bat(12); ok(await until(async () => await st1() === "soon") && await until(() => !k.lit()), "pulled out too early: a new minute, then dark"); await free(k); ok(await until(async () => await st1() === "free") && await quiet(), "let go for a while from the page: usable");
writeFileSync(k.file("tmp/idata-batt.free"), "1\n"); ok(await until(async () => await st1() === "block", 12000) && await until(() => !k.lit()), "that time is over: dark again"); k.bat(null); ok(await until(async () => await st1() === "on") && await quiet(), "a battery that cannot be read never blocks");
k.bat(8); await until(async () => await st1() === "block", 12000); k.bat(16); ok(await until(async () => await st1() === "on") && await quiet(), "15% and more: over, also without a charger"); k.bat(8); await until(async () => await st1() === "block", 12000);
const pk = k.pid(); await stop(k); ok(await until(() => !alive(pk)) && await quiet() && !["", ".on", ".free", ".jar", ".say"].some((x) => existsSync(k.file("tmp/idata-batt" + x))), "stopped from the page: usable at once, nothing left behind");
let no = ""; await free(k).catch((e) => (no = e.message)); ok(no.includes("ไม่ได้เปิด") && !existsSync(k.file("tmp/idata-batt.free")), "nothing to let go: says so"); await start(k, 20, 10, fast); k.bat(8); await until(async () => await st1() === "block", 12000); const pd = k.pid(); process.kill(pd); await until(() => !alive(pd)); ok(await quiet() && (await state(k)).k === "dead", "a restart ends the block");
await stop(k); k.bat(76, true); k.clear(); const tb = tryBlock(k, 3); await until(() => !k.lit()); k.wake(); const times = await tb; ok(times >= 2 && k.lit() && k.log().trim().includes("จบการลอง"), "try-out: dark whenever it is woken, whatever the battery says, and usable again by itself: " + times);
ok(cleanBlock("10", 20) === 10 && !cleanBlock("20", 20) && !cleanBlock("2", 20) && !cleanBlock("", 20), "the block has to be below the warning");
ok(cleanLevel("20") === 20 && !cleanLevel("4") && !cleanLevel("51") && !cleanLevel("") && readState("") === null, "levels outside 5 to 50 are refused");

console.log("the box");
const S = ["TESTSERIAL001", "TESTSERIAL002", "TESTSERIAL003"], dev = Object.fromEntries(S.map((s) => [s, make(s)]));
const html = readFileSync(new URL("../dist/test.html", import.meta.url)), srv = http.createServer((q, r) => { if (q.url.startsWith("/api/")) { r.writeHead(404); return r.end(); } r.setHeader("content-type", "text/html; charset=utf-8"); r.end(html); }).listen(0);
const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: process.env.SHOT ? 2 : 1 }), errs = []; page.on("pageerror", (e) => errs.push(e.stack));
await page.addInitScript(() => { try { localStorage.setItem("k3s-tool:fx", '"eco"'); localStorage.setItem("k3s-tool:fxV2", "1"); } catch (e) {} });
await page.exposeFunction("__sh", async (s, c) => (/idata-batt/.test(c) ? dev[s].sh(c) : { out: /getprop ro.product.model/.test(c) ? "K3S" : /ro.build.version.release/.test(c) ? "12" : /version.sdk/.test(c) ? "31" : "", err: "", code: 0 }));
await page.exposeFunction("__push", () => {}); await page.exposeFunction("__pull", () => []);
const shot = async (n) => { if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-${n}.png` }); }, act = (k) => page.evaluate((x) => document.querySelector(`button[data-act=${x}]`).click(), k);
await page.goto(`http://localhost:${srv.address().port}/`);
for (let i = 1; i <= 3; i++) { await act("connect"); await page.waitForFunction((n) => document.body.innerText.includes(`เชื่อมต่อ ${n} เครื่อง`), i, { timeout: 60000 }); await wait(1500); }      // really connected: under load this takes longer
const open = async () => { await act("battWarn"); await page.waitForSelector("#battOn"); await page.waitForFunction(() => !/กำลังอ่าน/.test(document.getElementById("dlgList").textContent)); }, st = async () => (await Promise.all(S.map((s) => state(dev[s])))).map((x) => x.k).join(), rows = () => page.$$eval(".battrows label", (l) => l.map((x) => x.textContent));
await open(); ok((await rows()).length === 3 && (await rows()).every((t) => t.includes("ยังไม่ได้เปิด")), "lists every connected device with what it does now");
ok(await page.$$eval(".battrows input:checked", (l) => l.length) === 1, "only the chosen device is ticked"); await page.click("#battAll"); await page.click(`[data-s=${S[2]}]`); ok((await page.textContent(".battall b")).includes("เลือก 2 จาก 3"), "all, then one taken out"); await shot("batt-1");
await page.fill("#battLevel", "80"); await page.click("#battOn"); ok((await page.textContent("#dlgErr")).includes("5 ถึง 50") && await st() === "off,off,off", "a level that makes no sense is refused");
await page.fill("#battLevel", "25"); await page.click("#battOn"); ok(await until(async () => await st() === "on,on,off"), "only the ticked devices get it"); ok((await state(dev[S[0]])).s, "with sound, unless it is taken off"); ok((await state(dev[S[0]])).v === 25, "with the chosen level");
await wait(800); await open(); const t2 = await rows(); ok(t2.filter((t) => t.includes("เตือนที่ 25%")).length === 2 && await page.inputValue("#battLevel") === "25", "opened again: shows who has it, the level is remembered"); await shot("batt-2");
await page.$$eval(".battrows input", (l) => l.forEach((c) => { if (c.checked) c.click(); })); await page.click("#battOff"); ok((await page.textContent("#dlgErr")).includes("ติ๊กเครื่อง"), "nothing ticked: says so");
ok(await page.isDisabled("#battCut") && (await state(dev[S[0]])).c === 0, "the block is off unless ticked"); await page.click("#battCutOn"); await page.fill("#battCut", "25"); await page.click(`[data-s=${S[1]}]`); await page.click("#battOn"); ok((await page.textContent("#dlgErr")).includes("3 ถึง 24"), "a block at the level of the warning is refused");
await page.fill("#battCut", "12"); await page.click("#battLoud"); await shot("batt-4"); await page.click("#battOn"); ok(await until(async () => (await state(dev[S[1]])).c === 12) && (await state(dev[S[0]])).c === 0, "the block goes to the ticked device only"); await wait(800); await open(); ok((await rows())[1].includes("ห้ามใช้ที่ 12%") && !await page.isChecked("#battCutOn"), "and is shown there"); ok(!(await state(dev[S[1]])).s && !await page.isChecked("#battLoud"), "sound taken off: silent on that device, and remembered here"); await page.$$eval(".battrows input", (l) => l.forEach((c) => { if (c.checked) c.click(); }));
await page.click(`[data-s=${S[1]}]`); await page.click("#battFree"); ok(await until(() => existsSync(dev[S[1]].file("tmp/idata-batt.free"))), "let go for a while from the box"); await wait(800); await open(); await page.$$eval(".battrows input", (l) => l.forEach((c) => { if (c.checked) c.click(); }));
await page.click(`[data-s=${S[1]}]`); await page.click("#battOff"); ok(await until(async () => await st() === "on,off,off"), "stopped on one device, the other keeps it");
await wait(800); await open(); await page.click("#dlgNo"); await wait(300); ok(await st() === "on,off,off" && await page.isHidden("#dlg"), "cancelled: nothing changes");
ok(await page.evaluate(() => !document.getElementById("dlgOk").hidden), "the next question has its OK button back");
await page.setViewportSize({ width: 390, height: 844 }); await open(); ok(await page.evaluate(() => { const b = document.querySelector(".dlgbox"), r = b.getBoundingClientRect(); return b.scrollWidth <= b.clientWidth + 1 && r.top >= 0 && r.bottom <= innerHeight; }), "fits a phone screen"); await shot("batt-3");
ok(errs.length === 0, "no page errors " + errs.join(" | "));
for (const s of S) await stop(dev[s]); await browser.close(); srv.close(); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
