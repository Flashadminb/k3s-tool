// Device history: the rules on the server side (worker/monitor.js, pure functions) and the watching half of the bridge
// (tools/adb-bridge.mjs startMonitor) against a fake adb server and a fake web site. Run: node test/monitor-test.mjs
import net from "node:net";
import http from "node:http";
import { applyReport, applyOdd, statusOf, cleanCfg, DEV_EVENTS } from "../worker/monitor.js";
import crypto from "node:crypto";
import { startMonitor, parseRead, newHub } from "../tools/adb-bridge.mjs";
import { fakeAdbd } from "./fake-adbd.mjs";
import { diagnose, CAUSES } from "../src/diag.js";
import { readWhy, whyText, WHY_CMD } from "../src/dropwhy.js";

let fails = 0;
const ok = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) fails++; };
/* why a device dropped, from its own log (invented lines in Android's format) */
{
  const pw = (sl, wk) => `mWakefulness=Awake\nmLastWakeTime=900000 (${wk} ms ago)\nmLastSleepTime=800000 (${sl} ms ago)`, con = "12-22 14:00:00.000 I/wpa_supplicant( 900): wlan0: CTRL-EVENT-CONNECTED - Connection to 02:00:00:00:00:01 completed";
  const cut = "12-22 15:14:10.100 I/wpa_supplicant( 900): wlan0: CTRL-EVENT-DISCONNECTED bssid=02:00:00:00:00:01 reason=3 locally_generated=1", first = "12-22 13:00:00.000 D/x( 1): y";
  const say = (o) => ["12-22 15:16:00", o.up || "90000.1 1.0", o.pw || pw(300000, 5000), o.first || first, o.ev || "", o.ev2 || ""].join("\n@@\n"), at = 60000;
  const a = readWhy(say({ ev: con + "\n" + cut }), at), b = readWhy(say({ ev: con, pw: pw(300000, 200000) }), at), c = readWhy(say({ ev: con, first: "12-22 15:15:30.000 D/x( 1): y" }), at), d = readWhy(say({ up: "30.5 1.0", ev: cut }), at);
  ok(a.k === "wifi" && a.n === 1 && a.own && a.reason === "3" && a.screen === "off" && /หลุดจริง 1 ครั้ง · เครื่องตัดเอง \(รหัส 3\) · ตอนนั้นจอดับ/.test(whyText(a)), "the device's own log: its Wi-Fi broke off, by itself, screen off");
  ok(b.k === "path" && b.screen === "on" && c.k === "none" && d.k === "boot", "Wi-Fi stayed up = the way in between; a log too short says so; a restart is a restart " + [b.k, b.screen, c.k, d.k]);
  ok(readWhy(say({ ev: con + "\n" + cut.replace("15:14", "15:01") }), at).k === "path" && readWhy(say({ ev2: "rec[3]: time=12-22 15:15:20.000 what=NETWORK_DISCONNECTION_EVENT" }), at).k === "wifi" && readWhy("", at).k === "none", "an older break does not count; the other place it is written counts; nothing readable = unknown");
  ok(!/settings put|svc |pm |setprop|rm /.test(WHY_CMD), "asking why only reads");
}
const until = async (f, ms = 8000) => { const e = Date.now() + ms; while (Date.now() < e) { if (f()) return true; await new Promise((r) => setTimeout(r, 25)); } return false; };

/* ---------- 1) rules ---------- */
const MIN = 60e3, T0 = Date.UTC(2026, 0, 5, 3), AP1 = "AA:00:00:00:00:01", AP2 = "AA:00:00:00:00:02";
const cfg = cleanCfg({});
ok(cfg.lost === 5 && cfg.low === 15 && cfg.keep === 30 && cfg.app && cleanCfg({ lost: 999, read: 1, keep: "x" }).lost === 240 && cleanCfg({ read: 1 }).read === 15 && cleanCfg({ keep: "x" }).keep === 30, "settings: defaults, limits, nonsense ignored");
let st = { d: {} }, t = T0;
const dev = (o = {}) => ({ s: "A1", m: "K3S", up: 1, b: 60, c: 0, h: 30, f: 50, u: T0 - 3600e3, a: AP1, r: -50, at: t, tr: [], ...o });
const rep = (d, extra = {}) => applyReport(st, { now: t, d: d ? [].concat(d) : [], ...extra }, cfg, t);
const kinds = (e) => e.map((x) => x[2]).join();
ok(kinds(rep(dev())) === "new" && st.d.A1.a === AP1 && st.d.A1.b === 60, "a new device starts its history");
ok(kinds(rep({ s: "OFF9", up: 0 })) === "down" && !st.d.OFF9, "a device never seen connected is not listed; one missing from the report counts as gone");
t += MIN; ok(kinds(rep(dev())) === "up" && statusOf(st.d.A1, cfg, t) === "flap", "back after a short time: yellow, not red");
t += MIN; ok(rep(dev()).length === 0, "nothing changed = nothing written");
t += MIN; let e = rep(dev({ a: AP2, aT: t - 20e3, c: 1 }));
ok(kinds(e) === "chg,ap" && e[1][3].a === AP1 && e[1][3].b === AP2 && e[1][1] === t - 20e3, "charging and a move to another access point are kept with the real time");
t += MIN; e = rep(dev({ a: AP2, c: 0, b: 12 })); ok(kinds(e) === "unchg,low", "unplugged + low battery");
t += MIN; ok(rep(dev({ a: AP2, b: 11 })).length === 0, "low battery is written once");
t += MIN; rep(dev({ a: AP2, b: 60 })); t += MIN; ok(kinds(rep(dev({ a: AP2, b: 14, h: 46, f: 5 }))) === "low,hot,full", "warns again after it recovered; hot and storage too");
// down, 4 minutes, 6 minutes
t += MIN; const off = t - 30e3; e = rep(dev({ a: AP2, up: 0, tr: [[off, 0]] }));
ok(kinds(e) === "down" && e[0][1] === off && e[0][3].a === AP2, "drop kept with the time the bridge saw it, battery and place");
t = off + 4 * MIN; ok(rep(dev({ up: 0, at: 0 })).length === 0 && statusOf(st.d.A1, cfg, t) === "flap", "4 minutes away: not red yet");
t = off + 6 * MIN; rep(dev({ up: 0, at: 0 })); ok(statusOf(st.d.A1, cfg, t) === "lost", "6 minutes away: red");
ok(statusOf(st.d.A1, cfg, t, true) === "unk", "the bridge silent: no device is called lost");
t += 2 * 3600e3; e = rep(dev({ a: AP2, b: 60, h: 30, f: 50, u: t - 2 * MIN }));
ok(e.some((x) => x[0] === "" && x[2] === "gap") && kinds(e).includes("up") && kinds(e).includes("boot") && e.find((x) => x[2] === "boot")[1] === t - 2 * MIN, "bridge gap, return and restart are in the history");
ok(statusOf(st.d.A1, cfg, t) === "ok", "a long absence is not counted as flapping");
// quick flaps between two reports are not lost; a clock that is an hour off is corrected
t += MIN; e = applyReport(st, { now: t + 3600e3, d: [dev({ a: AP2, u: t - 3 * MIN + 3600e3, at: t + 3600e3, tr: [[t + 3600e3 - 20e3, 0], [t + 3600e3 - 5e3, 1]] })] }, cfg, t);
ok(kinds(e) === "down,up" && e[0][1] === t - 20e3 && e[1][3].ms === 15e3 && st.d.A1.at === t, "drop and return inside one minute, wrong computer clock corrected");
let n = 0; for (let i = 0; i < 400; i++) { t += 1000; n += rep(dev({ a: i % 2 ? AP1 : AP2, u: st.d.A1.u })).length; }
ok(n <= DEV_EVENTS && st.d.A1.a === AP1, "a device jumping between two access points stops at the daily limit (" + n + "), its place stays current");
st = { d: {} }; rep(dev());
ok(applyOdd(st, { A1: ["com.game"] }, t).length === 1 && applyOdd(st, { A1: ["com.game"] }, t).length === 0 && applyOdd(st, { A1: [] }, t).length === 0 && !st.d.A1.od.length, "a strange app is reported once and goes away when allowed");
ok(applyReport(st, { d: [null, 5, { s: "bad serial!", up: 1 }, { s: "Z", up: 1, tr: "x", b: "<b>", a: 1, g: "<script>" }] }, cfg, t).length >= 1 && !st.d["bad serial!"] && st.d.Z.b === undefined, "broken input is dropped");

{ const s2 = { d: {} }, one = (tr, up) => applyReport(s2, { now: T0 + 5 * MIN, d: [{ s: "A1", up, at: T0 + 5 * MIN, tr }] }, cfg, T0 + 5 * MIN); applyReport(s2, { now: T0, d: [{ s: "A1", up: 1, tr: [] }] }, cfg, T0);
  const same = [[T0 + 2 * MIN, 0, "mute"], [T0 + 3 * MIN, 1]], a1 = kinds(one(same, 1)), a2 = one(same, 1).length, a3 = kinds(one([...same, [T0 + 4 * MIN, 0, "cut"]], 0));
  ok(a1 === "down,up" && a2 === 0 && a3 === "down", "the same drops sent again (our answer got lost) count once, new ones still count " + a1 + "|" + a2 + "|" + a3); }

// why it is away, and what the link looked like
{ st = { d: {} }; t = T0; rep(dev({ r: -80, g: "com.flash.kit" })); t += MIN; e = applyReport(st, { now: t, d: [{ s: "A1", up: 0, tr: [[t - 9e3, 0, "cut"]] }], x: [["A1", "ref"], ["NOPE", "off"], 5, ["A1x"]] }, cfg, t);
  ok(kinds(e) === "down" && e[0][3].r === -80 && e[0][3].y === "cut" && e[0][3].g === "com.flash.kit" && st.d.A1.e === "ref" && !st.d.NOPE, "a drop keeps signal, app and how the link ended; the bridge says why it cannot be reached");
  t += MIN; applyReport(st, { now: t, d: [], x: [["A1", "<b>"]] }, cfg, t); ok(st.d.A1.e === "ref", "an unknown reason is ignored");
  t += MIN; e = rep(dev({ a: AP2 })); ok(kinds(e).startsWith("up") && e[0][3].e === "ref" && e[0][3].a === AP2 && st.d.A1.e === undefined, "the return says where it came back, the reason is cleared"); }
{ const H = 3600e3, N = T0 + 9 * H, ev = [], D = (s, at, v, ms, u = {}) => { ev.push({ s, at, k: "down", v: { b: 60, c: 0, a: AP1, r: -55, ...v } }); if (ms) ev.push({ s, at: at + ms, k: "up", v: { ms, a: AP1, ...u } }); };
  D("low", T0, { b: 5 }, H); D("weak", T0 + H, { r: -82 }, MIN); D("nap", T0 + 2 * H, {}, MIN); D("walk", T0 + 3 * H, {}, MIN, { a: AP2 }); D("ref", T0 + 4 * H, {}, H, { e: "ref" }); D("gone", T0 + 5 * H, {}, 0);
  D("re", T0 + 5.5 * H, {}, 3 * MIN); ev.push({ s: "re", at: T0 + 5.5 * H + 2 * MIN, k: "boot", v: {} });
  for (let i = 0; i < 5; i++) { D("ap" + i, T0 + 6 * H + i * 1e3, {}, MIN); D("net" + i, T0 + 7 * H + i * 1e3, { a: "AA:00:00:00:01:0" + i }, MIN); D("pc" + i, T0 + 8 * H, {}, MIN); }
  ev.push({ s: "", at: T0 + 8 * H, k: "gap", v: { ms: 20 * MIN } });
  const g = diagnose(ev, N), why = (s) => g.drops.find((x) => x.s === s).why;
  ok(["low", "weak", "nap", "walk", "ref", "gone", "re", "ap0", "net4", "pc1"].map(why).join() === "low,weak,sleep,move,off,away,boot,ap,net,pc" && g.by.pc === 5 && !g.devs.some((x) => x.s.startsWith("pc")) && g.drops.every((x) => CAUSES[x.why]) && !g.drops.find((x) => x.s === "gone").back, "the reasons for a drop are told apart; a silent computer is not blamed on a device");
  ok(diagnose([], N).drops.length === 0, "nothing kept yet: an empty answer"); }

/* ---------- 2) reading a device ---------- */
const answer = (d) => [d.s, d.m || "K3S", `Current Battery Service state:\n  AC powered: false\n  USB powered: ${!!d.c}\n  status: 2\n  level: ${d.b ?? 80}\n  temperature: 312`,
  `mWifiInfo SSID: "x", BSSID: ${(d.a || AP1).toLowerCase()}, MAC: 02:00:00:00:00:00, RSSI: -51, Link`, "3600.55 1000.0", "/dev/block/dm-5 1000000 750000 250000 75% /data", "  mCurrentFocus=Window{1a u0 com.flash.kit/com.flash.kit.Main}"].join("\n@@\n") + "\n@@\n";
const P = parseRead(answer({ s: "S1", c: 1 }), 10_000_000);
ok(P.s === "S1" && P.m === "K3S" && P.b === 80 && P.c === 1 && P.h === 31 && P.a === AP1 && P.r === -51 && P.f === 25 && P.g === "com.flash.kit" && P.u === 10_000_000 - 3600550, "one command gives battery, charging, heat, access point, uptime, space, app " + JSON.stringify(P));
ok(parseRead("S1\n@@\nK3S\n@@\n") === null && parseRead(["S1", "95W", "", "", "", "", ""].join("\n@@\n") + "\n@@\n").b === null, "a cut-off answer is refused; missing parts stay empty");

/* ---------- 3) the watcher with a fake adb server ---------- */
const h4 = (x) => x.length.toString(16).padStart(4, "0") + x;
const phones = new Map([["10.0.0.1:5555", { s: "S1" }], ["10.0.0.2:5555", { s: "S2" }]]), dials = [], trackers = new Set();
let commands = [];
const listTxt = () => h4([...phones].filter(([, p]) => !p.gone).map(([a]) => a + "\tdevice\n").join(""));
const push = () => trackers.forEach((s) => s.write(listTxt()));
const socks = new Set();
const serve = (s) => {
  socks.add(s); s.on("close", () => { socks.delete(s); trackers.delete(s); }); s.on("error", () => {});
  let b = "", phone = null;
  s.on("data", (d) => { b += d; while (b.length >= 4 && b.length >= 4 + parseInt(b.slice(0, 4), 16)) {
    const k = parseInt(b.slice(0, 4), 16), c = b.slice(4, 4 + k); b = b.slice(4 + k);
    if (c === "host:track-devices") { s.write("OKAY" + listTxt()); trackers.add(s); }
    else if (c === "host:mdns:services") s.write("OKAY" + h4("adb-S3-abc\t_adb-tls-connect._tcp\t10.0.0.3:41000\n"));
    else if (c.startsWith("host:connect:")) { const a = c.slice(13); dials.push(a); if (a === "10.0.0.3:41000" && !phones.has(a)) { phones.set(a, { s: "S3" }); push(); } s.write("OKAY" + h4("connected")); }
    else if (c.startsWith("host:transport:")) { phone = phones.get(c.slice(15)); s.write(phone && !phone.gone ? "OKAY" : "FAIL" + h4("no device")); }
    else if (c.startsWith("shell:")) { commands.push(c); if (phone.dead) return; s.write("OKAY"); s.end(c.includes("pm list") ? (phone.pk || ["a.b", "c.d", "e.f", "g.h", "i.j", "k.l"]).map((x) => "package:" + x).join("\r\n") + "\r\n" : answer(phone)); }
  } });
};
const listen = (srv, port = 0) => new Promise((r) => srv.listen(port, "127.0.0.1", () => r(srv.address().port)));
let fake = net.createServer(serve); const adbPort = await listen(fake);
const got = []; let down = false, auth = "";
const site = http.createServer((q, r) => { let b = ""; q.on("data", (d) => (b += d)); q.on("end", () => { auth = q.headers.authorization; if (down) { r.writeHead(500); return r.end("{}"); } const j = JSON.parse(b); got.push(j); r.writeHead(200, { "content-type": "application/json" }); r.end(JSON.stringify({ ok: true, read: 30, took: j.pk.map((x) => x.s) })); }); });
const sport = await listen(site);
let woke = 0;
const mon = startMonitor({ url: "http://127.0.0.1:" + sport, token: "t".repeat(30), adbPort, say: () => {}, reportMs: 100, graceMs: 300, readMs: 60, appsMs: 200, dialMs: 200, startAdb: () => { woke++; } });
const last = () => got[got.length - 1], D = (s) => last() && last().d.find((x) => x.s === s);
ok(await until(() => D("S1") && D("S2") && D("S3") && D("S1").a), "finds the listed devices and the one that announces itself; reads them");
ok(auth === "Bearer " + "t".repeat(30) && got[0].d.length === 3, "the token goes with it; the first report waits until the devices are back");
ok(await until(() => got.flatMap((x) => x.pk).filter((x) => x.s === "S1").length === 1), "app list sent");
await new Promise((r) => setTimeout(r, 500));
ok(got.flatMap((x) => x.pk).filter((x) => x.s === "S1").length === 1, "the same app list is not sent again");
phones.get("10.0.0.1:5555").pk = ["a.b", "c.d", "e.f", "g.h", "i.j", "k.l", "new.game"];
ok(await until(() => got.some((x) => x.pk.some((y) => y.s === "S1" && y.pk.includes("new.game")))), "a newly installed app is sent");
phones.get("10.0.0.1:5555").a = AP2; ok(await until(() => D("S1").a === AP2), "a move to another access point is seen");
{ const real = { d: {} }; applyReport(real, last(), cfg, Date.now()); const d = real.d.S1; ok(d.up && d.a === AP2 && d.b === 80 && d.h === 31 && d.f === 25 && d.g === "com.flash.kit" && Math.abs(Date.now() - d.u - 3600550) < 5000, "what the bridge sends is what the server side understands"); }
down = true; phones.get("10.0.0.2:5555").gone = true; push(); await new Promise((r) => setTimeout(r, 300)); phones.get("10.0.0.2:5555").gone = false; push(); await new Promise((r) => setTimeout(r, 300)); down = false;
const n0 = got.length;
ok(await until(() => got.length > n0) && JSON.stringify(got[n0].d.find((x) => x.s === "S2").tr.map((x) => x[1])) === "[0,1]", "web site away: the drop and return are kept and sent later");
ok(await until(() => D("S2").tr.length === 0), "and sent only once");
// adb still lists it but it does not answer any more (battery pulled)
phones.get("10.0.0.3:41000").dead = true;
await new Promise((r) => setTimeout(r, 400));      // a reading that was already on its way still succeeds and starts the count again
const two = () => mon.links.forEach((l) => { if (l.s === "S3" && l.fails < 2) { l.fails = 2; l.failAt = Date.now(); } });      // again and again: on a busy computer that last reading can come later
ok(await until(() => { two(); return D("S3").up === 0; }, 16000), "a device that stops answering counts as gone although adb still lists it");
// adb stops: nobody is reported lost, the watcher waits and carries on
const n1 = got.length; await new Promise((r) => { fake.close(r); socks.forEach((s) => s.destroy()); });
await new Promise((r) => setTimeout(r, 500));
ok(woke >= 1 && got.slice(n1 + 1).length === 0 && mon.devs.get("S1").up, "adb stopped: started again, no report, nobody marked as lost");
fake = net.createServer(serve); await listen(fake, adbPort);
ok(await until(() => got.length > n1 + 2 && D("S1").up === 1 && D("S1").tr.length === 0, 9000), "adb back: carries on without a false drop");
ok(commands.every((c) => /^shell:(getprop ro\.serialno|pm list packages$)/.test(c) && !/\b(rm|settings put|reboot|input|am |pm (un)?install|pm disable)/.test(c)), "only reading commands are ever sent to a device");
mon.stop();

/* ---------- 4) with the hub's shared key: straight to the devices, no adb ---------- */
{
  const pair = () => crypto.generateKeyPairSync("rsa", { modulusLength: 2048 }), good = pair(), other = pair();
  const hub = newHub(), sh = (s) => (c) => (c.startsWith("pm list") ? ["a.b", "c.d", "e.f", "g.h", "i.j", "k.l"].map((x) => "package:" + x).join("\n") + "\n" : answer({ s }));
  const A = fakeAdbd({ trust: [good.publicKey], shell: sh("D1") }), B = fakeAdbd({ trust: [other.publicKey], shell: sh("D2") }), C = fakeAdbd({ trust: [good.publicKey], shell: sh("D3") });
  const pa = await listen(A.srv), pb = await listen(B.srv), pc = await listen(C.srv), at = (p) => "127.0.0.1:" + p;
  let reports = [], opened = 0, killed = 0, listed = [[at(pa), "D1"], [at(pb), "D2"]];
  const site2 = http.createServer((q, r) => { let b = ""; q.on("data", (d) => (b += d)); q.on("end", () => { reports.push(JSON.parse(b)); r.end(JSON.stringify({ ok: true, took: [], addrs: listed })); }); }), sp = await listen(site2);
  const adb = net.createServer((s) => { s.on("error", () => {}); s.on("data", (d) => { const c = d.toString().slice(4); if (c === "host:kill") { killed++; s.destroy(); } else if (c === "host:track-devices") s.write("OKAY0000"); else s.write("OKAY0000"); }); }), ap = await listen(adb);
  const m = startMonitor({ url: "http://127.0.0.1:" + sp, token: "t".repeat(30), adbPort: ap, say: () => {}, reportMs: 80, graceMs: 200, readMs: 60, appsMs: 5000, dialMs: 100, hub, addrOk: () => true, open: () => opened++, startAdb: () => { woke += 100; } });
  ok(hub.mon && await until(() => reports.length > 0), "before the key: works through adb as before");
  const w0 = woke; hub.keys = [crypto.createPrivateKey(other.privateKey.export({ type: "pkcs8", format: "pem" })), good.privateKey]; hub.keys = [good.privateKey]; hub.on();
  const L = (s) => { const x = reports[reports.length - 1]; return x && x.d.find((y) => y.s === s); };
  ok(await until(() => L("D1") && L("D1").b === 80 && L("D1").ip === at(pa)), "with the key: reads the device straight, and says where it is reached");
  ok(killed === 1 && woke === w0, "lets go of adb (the USB cable is free) and does not start it again");
  ok(A.log.signed >= 1 && B.log.signed === 0 && A.log.asked + B.log.asked === 0 && !L("D2"), "a device that does not know the shared key is left alone: no Allow window pops up");
  listed.push([at(pc), "D3"]); ok(await until(() => L("D3") && L("D3").up), "a device added on another computer is picked up by itself");
  A.log.live.forEach((s) => s.destroy()); await new Promise((r) => A.srv.close(r)); ok(await until(() => L("D1").up === 0), "a device that goes away is reported as gone");
  const X = (s) => ((reports[reports.length - 1].x || []).find((y) => y[0] === s) || [])[1];
  ok(await until(() => X("D1") === "ref") && X("D2") === "key" && reports.some((q) => q.d.some((y) => y.s === "D1" && y.tr.some((z) => z[1] === 0 && z[2] === "cut"))), "and why: Wi-Fi debugging is off, or it does not know the key");
  await listen(A.srv, pa); ok(await until(() => L("D1").up === 1), "and found again when it is back");
  ok(await until(() => !X("D1")), "the reason goes away with it");
  ok([...A.log.cmds, ...C.log.cmds].every((c) => /^shell:(getprop ro\.serialno|pm list packages$)/.test(c)), "still only reading commands");
  m.stop();
  const f = "/tmp/idt-mon-" + process.pid + ".json"; (await import("node:fs")).writeFileSync(f, JSON.stringify({ direct: true, addrs: { [at(pa)]: ["D1", Date.now()] } }));
  const n = reports.length, h2 = newHub(), m2 = startMonitor({ url: "http://127.0.0.1:" + sp, token: "t".repeat(30), adbPort: ap, file: f, say: () => {}, reportMs: 60, graceMs: 100, readMs: 60, dialMs: 60, hub: h2, addrOk: () => true, open: () => opened++, startAdb: () => { woke += 100; } });
  await new Promise((r) => setTimeout(r, 400));
  ok(reports.length === n && opened === 1 && woke === w0 && killed === 1, "computer restarted: waits for the key, opens the page once, sends nothing, does not fall back to adb");
  h2.keys = [good.privateKey]; h2.on(); ok(await until(() => reports.length > n && L("D1")), "carries on once somebody is logged in");
  ok(!(await import("node:fs")).readFileSync(f, "utf8").includes("PRIVATE") && !/key/i.test((await import("node:fs")).readFileSync(f, "utf8")), "the shared key is never written to disk");
  m2.stop(); (await import("node:fs")).unlinkSync(f); A.srv.close(); B.srv.close(); C.srv.close(); site2.close(); adb.close(); [A, B, C].forEach((x) => x.log.live.forEach((s) => s.destroy()));
}
/* ---------- 4b) bad Wi-Fi for a moment is not a drop, and does not turn a K3S into a one-computer model ---------- */
{
  const key = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 }), K = fakeAdbd({ trust: [key.publicKey], shell: (c) => (c.startsWith("pm list") ? "" : answer({ s: "K1" })) }), pk = await listen(K.srv);
  let mode = "ok"; const open = new Set(), cutAll = () => { for (const s of open) s.destroy(); open.clear(); };
  const air = net.createServer((s) => { s.on("error", () => {}); open.add(s); if (mode === "slam") return s.destroy(); if (mode === "hush") return s.resume(); const t = net.connect(pk, "127.0.0.1"); t.on("error", () => {}); s.pipe(t).pipe(s); s.on("close", () => t.destroy()); t.on("close", () => s.destroy()); }), a = "127.0.0.1:" + await listen(air);
  const got = [], srv = http.createServer((q, r) => { let b = ""; q.on("data", (d) => (b += d)); q.on("end", () => { got.push(JSON.parse(b)); r.end(JSON.stringify({ ok: true, took: [], addrs: [[a, "K1"]] })); }); }), hub = newHub(); hub.keys = [key.privateKey];
  const m = startMonitor({ url: "http://127.0.0.1:" + await listen(srv), token: "t".repeat(30), adbPort: 1, say: () => {}, reportMs: 60, graceMs: 50, readMs: 100, dialMs: 60000, blipMs: 1500, hub, addrOk: () => true, startAdb: () => {} }); hub.on();
  const tick = setInterval(() => { if (!m.links.size && !got.some((r) => r.d.length)) hub.on(); }, 100), downs = () => got.flatMap((r) => r.d).flatMap((d) => d.tr).filter((x) => x[1] === 0), k1 = () => (got[got.length - 1] || { d: [] }).d.find((d) => d.s === "K1"), steady = () => [...m.links.values()].some((l) => l.s === "K1" && l.dev && !l.solo && l.tried);
  ok(await until(() => k1() && k1().up && steady()), "a K3S is held on one link"); clearInterval(tick);
  mode = "slam"; cutAll(); await new Promise((r) => setTimeout(r, 500)); mode = "ok";
  ok(await until(steady, 3000) && downs().length === 0 && k1().up === 1, "its Wi-Fi breaks for half a second: called back at once, no drop is written down");
  mode = "slam"; const t0 = Date.now(); cutAll();
  ok(await until(() => k1().up === 0, 4000) && downs().length === 1 && Math.abs(downs()[0][0] - t0) < 400 && Date.now() - t0 >= 1400, "it stays away: written down as gone, from the moment it broke");
  mode = "hush"; hub.on(); await until(() => [...m.links.values()].some((l) => l.solo), 12000); mode = "ok"; cutAll();
  ok(await until(steady, 8000), "silent for one call: afterwards it is held again, not visited like a 95W");
  m.stop(); clearInterval(tick); cutAll(); air.close(); srv.close(); K.srv.close(); K.log.live.forEach((s) => s.destroy());
}
/* ---------- 4d) what changes is told within moments, not at the next full minute (reports and calls every 60 s here) ---------- */
{
  const key = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 }); let ap = AP1; const AP9 = "AA:BB:CC:DD:EE:99";
  const K = fakeAdbd({ trust: [key.publicKey], shell: (c) => (c.startsWith("pm list") ? "" : answer({ s: "Q1", a: ap })) }), pk = await listen(K.srv);
  let off = false, stand = false; const open = new Set(), air = net.createServer((s) => { s.on("error", () => {}); if (off) return s.destroy(); open.add(s); const t = net.connect(pk, "127.0.0.1"); t.on("error", () => {}); s.pipe(t).pipe(s); s.on("close", () => t.destroy()); t.on("close", () => s.destroy()); }), a = "127.0.0.1:" + await listen(air);
  const got = [], srv = http.createServer((q, r) => { let b = ""; q.on("data", (d) => (b += d)); q.on("end", () => { got.push(JSON.parse(b)); r.statusCode = stand ? 409 : 200; r.end(JSON.stringify({ ok: true, took: [], addrs: [[a, "Q1"]] })); }); }), hub = newHub(); hub.keys = [key.privateKey];
  const m = startMonitor({ url: "http://127.0.0.1:" + await listen(srv), token: "t".repeat(30), adbPort: 1, say: () => {}, reportMs: 60000, graceMs: 50, readMs: 200, dialMs: 60000, blipMs: 400, soonMs: 50, gapMs: 150, apMs: 50, nearMs: 200, hub, addrOk: () => true, startAdb: () => {} });
  hub.on(); await new Promise((r) => setTimeout(r, 120)); m.report();
  const q1 = () => (got[got.length - 1] || { d: [] }).d.find((d) => d.s === "Q1");
  ok(await until(() => q1() && q1().up === 1 && q1().a === AP1, 4000), "a new address from the server is called at once, and that it is there is told at once");
  ap = AP9; ok(await until(() => q1().a === AP9, 3000), "moved to another access point: told at once (two readings, the second right after the first)");
  off = true; open.forEach((s) => s.destroy()); ok(await until(() => q1().up === 0, 4000), "gone: told as soon as it is sure");
  off = false; ok(await until(() => q1().up === 1, 4000), "back again: called and told within moments");
  await new Promise((r) => setTimeout(r, 600)); const n = got.length; await new Promise((r) => setTimeout(r, 800)); ok(got.length === n, "nothing changes: nothing is sent (" + (got.length - n) + ")");
  stand = true; await m.report(); const n2 = got.length; off = true; open.forEach((s) => s.destroy()); await new Promise((r) => setTimeout(r, 1500)); ok(got.length === n2, "a computer standing by sends nothing extra");
  m.stop(); air.close(); srv.close(); K.srv.close(); K.log.live.forEach((s) => s.destroy()); open.forEach((s) => s.destroy());
}
/* ---------- 4c) a 95W is let go right after reading: a page must always be able to get in ---------- */
{
  const key = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 }), W = fakeAdbd({ solo: true, trust: [key.publicKey], shell: (c) => (c.startsWith("pm list") ? "" : answer({ s: "W9", m: "95W Series" })) }), a = "127.0.0.1:" + await listen(W.srv);
  const srv = http.createServer((q, r) => { q.resume(); q.on("end", () => r.end(JSON.stringify({ ok: true, took: [], addrs: [[a, "W9"]] }))); }), hub = newHub(); hub.keys = [key.privateKey];
  const m = startMonitor({ url: "http://127.0.0.1:" + await listen(srv), token: "t".repeat(30), adbPort: 1, say: () => {}, reportMs: 60, graceMs: 50, readMs: 5000, dialMs: 100, hub, addrOk: () => true, startAdb: () => {} }); hub.on();
  ok(await until(() => [...m.links.values()].some((l) => l.s === "W9" && l.solo && !l.dev) && W.log.live.size === 0, 2500), "a 95W is known by its model: read, then let go at once");
  m.stop(); srv.close(); W.srv.close(); W.log.live.forEach((s) => s.destroy());
}
/* ---------- 4e) a spare computer does not visit a 95W; it does once it takes over ---------- */
{
  const key = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 }), W = fakeAdbd({ solo: true, trust: [key.publicKey], shell: (c) => (c.startsWith("pm list") ? "" : answer({ s: "W8", m: "95W Series" })) }), a = "127.0.0.1:" + await listen(W.srv); let stand = true;
  const srv = http.createServer((q, r) => { q.resume(); q.on("end", () => { r.statusCode = stand ? 409 : 200; r.end(JSON.stringify({ ok: true, took: [], addrs: [[a, "W8"]] })); }); }), hub = newHub(); hub.keys = [key.privateKey];
  const m = startMonitor({ url: "http://127.0.0.1:" + await listen(srv), token: "t".repeat(30), adbPort: 1, say: () => {}, reportMs: 200, graceMs: 50, readMs: 100, dialMs: 100, hub, addrOk: () => true, startAdb: () => {} }); hub.on();
  await until(() => [...m.links.values()].some((l) => l.s === "W8" && l.solo && !l.busy), 4000); await new Promise((r) => setTimeout(r, 500));
  const n = W.log.cmds.length; await new Promise((r) => setTimeout(r, 1200)); ok(n > 0 && W.log.cmds.length === n, "a spare computer leaves a 95W alone (" + (W.log.cmds.length - n) + " visits)");
  stand = false; ok(await until(() => W.log.cmds.length > n + 2, 4000), "it takes over as the main computer: reads it again");
  m.stop(); srv.close(); W.srv.close(); W.log.live.forEach((s) => s.destroy());
}
/* ---------- 5) a model that serves one computer at a time (95W), two computers in the hub ---------- */
{
  const key = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 }), W = fakeAdbd({ solo: true, trust: [key.publicKey], shell: (c) => (c.startsWith("pm list") ? "" : answer({ s: "W1", m: "X1" })) }), pw = await listen(W.srv), a = "127.0.0.1:" + pw;
  const start = async (id) => { const got = [], srv = http.createServer((q, r) => { let b = ""; q.on("data", (d) => (b += d)); q.on("end", () => { got.push(JSON.parse(b)); r.end(JSON.stringify({ ok: true, took: [], addrs: [[a, "W1"]] })); }); }), p = await listen(srv), hub = newHub(); hub.keys = [key.privateKey];
    const m = startMonitor({ url: "http://127.0.0.1:" + p, token: "t".repeat(30), adbPort: 1, say: () => {}, reportMs: 100, graceMs: 100, readMs: 400, dialMs: 150, hub, addrOk: () => true, startAdb: () => {} }); hub.on(); const w = () => { const x = got[got.length - 1]; return x && x.d.find((y) => y.s === "W1"); }; return { m, w, got, srv }; };
  const one = await start(); ok(await until(() => one.w() && one.w().b === 80), "one computer reads it");
  ok(await until(() => [...one.m.links.values()].some((l) => l.solo), 16000), "it finds out that the device serves one computer at a time");
  const two = await start(); ok(await until(() => two.w() && two.w().b === 80, 12000), "a second computer gets its turn");
  const n1 = one.got.length, at1 = one.w().at; await until(() => one.w().at > at1 + 1000 && two.w().at > at1 + 1000, 12000);
  ok(one.w().at > at1 && one.got.slice(n1).every((r) => r.d.find((y) => y.s === "W1").up === 1), "both go on reading, neither calls it lost");
  two.m.stop();
  // a page on another computer stays on it
  const hold = net.connect(pw, "127.0.0.1"); hold.on("error", () => {}); await new Promise((r) => setTimeout(r, 9500));
  ok(one.w().up === 1, "somebody else is on it: still there, not lost");
  const three = await start(); ok(await until(() => three.w() && three.w().up === 1, 14000) && three.w().b === undefined, "a computer that starts meanwhile knows that it is there");
  hold.destroy(); ok(await until(() => three.w().b === 80, 14000), "and reads it once it is free");
  W.srv.close(); W.log.live.forEach((s) => s.destroy()); ok(await until(() => one.w().up === 0, 9000), "switched off: gone");
  [one, three].forEach((x) => x.m.stop()); [one, two, three].forEach((x) => x.srv.close());
}
fake.close(); socks.forEach((s) => s.destroy()); site.close();
console.log(fails ? fails + " FAILED" : "all passed");
process.exit(fails ? 1 : 0);
