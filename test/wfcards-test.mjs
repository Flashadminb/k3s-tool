// The cards of the wireless page with many devices: grey ones and the view switch, a drop after the power button was held,
// a card dragged into the big card, and its history list. Run after test/build-test.mjs: node test/wfcards-test.mjs (SHOT=path: pictures)
import { createRequire } from "node:module"; import { readFileSync } from "node:fs"; import http from "node:http";
import { merge, pressed } from "../src/wfhist.js";
const { chromium } = createRequire(import.meta.url)("playwright");
let fails = 0; const ok = (c, m) => { console.log((c ? "  ok  " : "  FAIL ") + m); if (!c) fails++; };
{
  const T = 1e12, far = [{ at: T, k: "down" }, { at: T - 20e3, k: "pwr" }, { at: T - 9e6, k: "down" }], near = [{ at: T + 5e3, k: "down", t: "x" }, { at: T - 5e6, k: "del", t: "y" }, { at: T - 6e6, k: "up", t: "z" }];
  ok(merge(far, near, true).map((e) => e.k).join() === "down,pwr,del,down" && merge(far, near, false).map((e) => e.k).join() === "down,pwr,del,up,down", "two lists in one: nothing twice; this page's own view of a drop only where the main computer does not watch");
  ok(pressed(far, 0) === 20 && pressed(far, 2) === 0, "a drop 20 s after the power button was held is told from one without");
}
const html = readFileSync(new URL("../dist/test.html", import.meta.url)), acts = [], N = 30, S = (i) => "CARDSERIAL" + String(i).padStart(3, "0"), names = Object.fromEntries(Array.from({ length: N }, (_, i) => [S(i + 1), "ทดสอบ " + String(i + 1).padStart(2, "0")]));
const srv = http.createServer((q, r) => { let b = ""; q.on("data", (d) => (b += d)); q.on("end", () => {
  const u = q.url.split("?")[0], J = (o, c = 200) => { r.writeHead(c, { "content-type": "application/json" }); r.end(JSON.stringify(o)); };
  if (u === "/api/me") return J({ role: "admin", name: "เจ้าของ", username: "boss", live: true });
  if (u === "/api/settings") return J({});
  if (u === "/api/mon/act") { acts.push(JSON.parse(b)); return J({ ok: true }); }
  if (u === "/api/mon/hist") return J({ l: [{ at: Date.now() - 36e5, k: "chg", v: { b: 50 } }, { at: Date.now() - 72e5, k: "down", v: { b: 40 } }, { at: Date.now() - 72e5 - 9000, k: "pwr", v: {} }] });
  if (u.startsWith("/api/")) return J({ error: "not in this test" }, 500);
  r.writeHead(200, { "content-type": "text/html" }); r.end(html); }); });
await new Promise((d) => srv.listen(0, d));
const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 1505, height: 900 } }), errs = []; page.on("pageerror", (e) => errs.push(e.stack));
await page.addInitScript((names) => { try { if (!localStorage.getItem("k3s-tool:fxV2")) { localStorage.setItem("k3s-tool:fx", '"eco"'); localStorage.setItem("k3s-tool:fxV2", "1"); localStorage.setItem("k3s-tool:names", JSON.stringify(names)); } } catch (e) {}
  window.__bridge = true; window.__wifi = Object.keys(names).map((s, i) => ({ serial: `10.0.0.${i + 1}:5555`, state: "device", model: "K3S" })); window.__wifiMap = Object.fromEntries(Object.keys(names).map((s, i) => [`10.0.0.${i + 1}:5555`, s]));
  window.__pl = {}; window.__listen = (s, c, on) => { window.__pl[s] = on; on("PWR ON 1 0 0 100"); on("LIVE"); return { stop() {} }; }; }, names);
await page.exposeFunction("__sh", (s, c) => { const i = +s.slice(-3); return { out: /getprop ro.product.model/.test(c) ? "K3S" : /ro.build.version.release/.test(c) ? "11" : /version.sdk/.test(c) ? "30" : /^dumpsys battery/.test(c) ? `  USB powered: ${i % 5 === 0}\n  status: ${i % 5 === 0 ? 2 : 3}\n  health: 2\n  level: ${i === 7 ? 9 : 30 + i * 2}\n  voltage: 3712\n  temperature: 300\n` : "", err: "", code: 0 }; });
await page.exposeFunction("__push", () => {}); await page.exposeFunction("__pull", () => []);
const shot = async (n) => { if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-${n}.png` }); }, card = (i) => `#wfList .wfdev[data-serial="${S(i)}"]`, gone = (sel) => page.waitForSelector(sel, { state: "hidden", timeout: 5000 }).then(() => true, () => false), is = (sel) => page.waitForSelector(sel, { timeout: 8000 }).then(() => true, () => false);
await page.goto(`http://localhost:${srv.address().port}/`); await page.waitForSelector("#who:not([hidden])");
await page.evaluate(() => document.querySelector("#modeSw button[data-mode=wifi]").click());
ok(await page.waitForFunction((n) => document.querySelectorAll("#wfList .wfdev:not(.off)").length === n, N, { timeout: 40000 }).then(() => true, () => false), N + " devices, one card each");
await page.waitForTimeout(1500); await shot("many");
const cut = () => page.evaluate(() => { const w = document.getElementById("wfWrap"); return [...document.querySelectorAll("#wfList .wfdev")].filter((c) => { const r = c.getBoundingClientRect(); return [...c.children].some((x) => { const q = x.getBoundingClientRect(); return q.height && (q.bottom > r.bottom + 1 || q.right > r.right + 1); }); }).length + (w.scrollWidth > w.clientWidth + 1 ? 100 : 0); });
ok((await cut()) === 0, "nothing sticks out of a card: " + (await cut()));

console.log("at work");
await page.evaluate(([a, b, c, e]) => { const w = window.__wdevs; Object.assign(w[a], { busy: "ลบรูปที่ส่งแล้ว", status: { title: "กำลังลบ", big: "1,204", ring: 63 } }); Object.assign(w[b], { busy: "ล็อกออกงาน", status: { title: "กำลังล็อก", ring: 40 } }); Object.assign(w[c].info, { kiosk: true, ban: true }); Object.assign(w[e].info, { ilOwner: "x", ban: false }); }, [S(10), S(12), S(14), S(15)]);
ok((await is(card(10) + ".del .bin")) && await page.waitForFunction((c) => /กำลังลบ 63%.*เหลือ 1,204/.test(document.querySelector(c).textContent), card(10), { timeout: 5000 }).then(() => true, () => false) && (await is(card(12) + ".lock")), "deleting: how far and how many are left; locking in its own colour"); ok((await is(card(14) + " .wfneed.in svg")) && (await is(card(15) + " .wfneed.out svg")), "padlock: closed inside iLauncher, open outside"); ok((await cut()) === 0, "nothing cut off while they work"); await shot("work");
await page.evaluate(([a, b]) => { for (const s of [a, b]) Object.assign(window.__wdevs[s], { busy: "", status: null }); }, [S(10), S(12)]); ok(await is(card(10) + ".done .wfdone"), "then it says that it is done");

console.log("the power button, then gone");
await page.evaluate((s) => window.__pl[s]("1767000000 P"), S(3)); ok(await is(card(3) + ".pwr.loud .pwrx"), "the card says that somebody is switching it off"); ok((await cut()) === 0, "and its buttons fit"); await shot("press");
await page.evaluate(([a, b, c]) => { const d = window.__wdevs; for (const s of [a, b, c]) { window.__wifi = window.__wifi.filter((x) => window.__wifiMap[x.serial] !== s); d[s].close(); } }, [S(3), S(5), S(7)]);
ok(await is(card(3) + ".off.shut"), "gone after that: dark red"); ok(/ดับใน \d+ วิ/.test(await page.textContent(card(3))) && /กดปิด \d/.test(await page.textContent(card(3))), "with the time of the press and how long it took: " + (await page.textContent(card(3))));
ok((await page.textContent(card(5))).includes("หลุด ไม่มีเตือนก่อน") && (await page.textContent(card(7))).includes("แบตหมด") && !(await page.$(card(5) + ".shut")), "without a press it says so; with 9 % left it is probably the battery");
await page.waitForTimeout(1200); ok((await cut()) === 0, "grey cards: nothing cut off"); await shot("gone");
const order = await page.$$eval("#wfList .wfdev", (l) => l.map((x) => x.dataset.serial).join()); ok(order === Object.keys(names).join(), "grey ones keep their place by name");

console.log("the view switch");
const seg = (i) => page.click(`#wfSeg button:nth-child(${i})`), count = () => page.$$eval("#wfList .wfdev", (l) => [l.length, l.filter((x) => x.classList.contains("off")).length].join());
ok((await page.$$eval("#wfSeg b", (l) => l.map((x) => x.textContent).join())) === "27,30,3", "how many now / all / gone"); await seg(1); ok((await count()) === "28,1", "now: the connected ones, and the one somebody switched off until it is seen: " + (await count()));
await page.click(card(3) + " .ack"); ok((await gone(card(3))) && !(await page.isVisible("#wfDetail")), "รับทราบ: it leaves the list, and no card opens"); await seg(3); ok((await count()) === "3,3", "gone: only those"); await shot("lost"); await seg(2); ok((await count()) === "30,3", "all again");
await page.evaluate((s) => { window.__wifi.push({ serial: "10.0.0.5:5555", state: "device", model: "K3S" }); }, S(5)); ok(await page.waitForSelector(card(5) + ":not(.off)", { timeout: 40000 }).then(() => true, () => false), "back: in colour again, in the same place"); await page.waitForTimeout(350); await shot("zap");

console.log("the big card");
await page.hover(card(1)); const mid = async (i) => { const b = await (await page.$(card(i))).boundingBox(); return [b.x + b.width / 2, b.y + 12]; };
{ const [x, y] = await mid(9); await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 25, y + 10, { steps: 4 }); await shot("drag1"); ok(await page.isVisible("#wfDetail"), "held and pulled: the card comes along"); await page.mouse.up(); ok(await gone("#wfDetail"), "let go too soon: it goes back to its place"); }
{ const [x, y] = await mid(9); await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 90, y + 40, { steps: 6 }); const w1 = (await (await page.$("#wfDetail")).boundingBox()).width; await page.mouse.move(x + 260, y + 120, { steps: 8 }); await page.mouse.up(); await page.waitForTimeout(400);
  const b = await (await page.$("#wfDetail")).boundingBox(); ok(w1 > 250 && w1 < b.width && b.width > 1000 && b.x >= 0 && b.y >= 0 && b.x + b.width <= 1505 && b.y + b.height <= 900, "pulled further it grows, and stays whole on the screen: " + [Math.round(w1), b.width, b.height].join(" ")); }
await page.waitForFunction(() => document.querySelectorAll("#wfDetail .ev").length >= 3); const log = await page.textContent("#wfDetail .lg"); ok(log.includes("เครื่องดับ หลังมีคนกดปุ่มปิดเครื่อง 9 วินาที") && /\d\d:\d\d:\d\d/.test(log), "history to the second, the press and the drop told together"); await shot("big");
await page.click('#wfDetail .lgt button:has-text("แบต")'); ok((await page.$$("#wfDetail .ev")).length === 1, "a tab shows only its kind");
{ const h = await (await page.$("#wfDetail h3")).boundingBox(), a = await (await page.$("#wfDetail")).boundingBox(); await page.mouse.move(h.x + 500, h.y + 10); await page.mouse.down(); await page.mouse.move(h.x + 380, h.y + 30, { steps: 4 }); await page.mouse.up(); const b = await (await page.$("#wfDetail")).boundingBox(); ok(Math.abs(b.x - a.x) > 50 && b.width === a.width, "moved by its title"); }
await page.keyboard.press("Escape"); ok(await gone("#wfDetail"), "Esc closes it"); await page.click(card(9)); ok(await is("#wfDetail .wftools"), "a click opens it too"); await page.click("#wfDetail .wfx2"); ok(await gone("#wfDetail"), "and the cross closes it");
await page.click(card(7)); ok((await is("#wfDetail .wfcard.gone")) && (await is("#wfDetail .lg .ev")), "a grey one opens as well, with its history"); await shot("biggone"); await page.keyboard.press("Escape");
{ // the last place: this page's own reading or the main computer's, whichever is newer
  const place = async (own, main) => { await page.evaluate(([s, own, main]) => { const k = "k3s-tool:registry", r = JSON.parse(localStorage.getItem(k) || "{}"), now = Date.now(); r[s] = { ...r[s], apBssid: own ? "AA:AA:AA:00:00:08" : undefined, apAt: own ? now - own * 60000 : undefined }; localStorage.setItem(k, JSON.stringify(r));
      window.__setMon(main ? { now, at: now, cfg: {}, jobs: [], base: {}, devs: [{ s, m: "K3S", st: "lost", up: 0, t: now - main * 60000, b: 9, a: "BB:BB:BB:00:00:07", r: -69, at: now - main * 60000, fl: 0, w: [], od: [], e: "off" }] } : null); }, [S(7), own, main]);
    await page.click(card(7)); await is("#wfDetail .wfcard.gone"); const t = await page.$$eval("#wfDetail .kv span", (l) => l.find((x) => x.textContent === "ตำแหน่งล่าสุด").nextElementSibling.textContent); await page.keyboard.press("Escape"); await gone("#wfDetail"); return t; };
  const a = await place(110, 15), b = await place(5, 15), c = await place(0, 15), d = await place(0, 0);
  ok(a.includes("BB:BB:BB:00:00:07") && b.includes("AA:AA:AA:00:00:08") && c.includes("BB:BB:BB:00:00:07") && d === "ยังไม่รู้", "last place = the newest reading, its own or the main computer's: " + [a, b, c, d].join(" | ")); }
await page.click("#wfFeed button"); ok(await is("#wfDetail .wfcard"), "the strip at the bottom opens the device"); await page.keyboard.press("Escape");

console.log("phone");
await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(700); ok((await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)) && (await cut()) === 0, "the cards fit a phone"); await page.evaluate(() => document.getElementById("wfStage").scrollIntoView()); await shot("phone");
await page.click(card(2)); await is("#wfDetail .wfcard"); ok(await page.evaluate(() => { const c = document.querySelector("#wfDetail .wfcard"); return c.scrollWidth <= c.clientWidth + 1 && c.scrollHeight > c.clientHeight; }), "so does the big card, as one long column"); await page.waitForTimeout(300); await shot("phonebig");
ok(!errs.length, "no page errors " + errs.join("\n"));
await browser.close(); srv.close(); console.log(fails ? `\n${fails} failed` : "\nall passed"); process.exit(fails ? 1 : 0);
