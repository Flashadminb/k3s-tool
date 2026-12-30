// Find mode, the part on the lost device (docs/ideas/find-mode.md): a small program (beacon-app/Beacon.java, kept built as
// src/beacon.dex) is put in /data/local/tmp and run over ADB. Nothing is installed. It sends one Bluetooth signal with the
// code of this search, rings on request, and ends by itself: after LIMIT seconds, or as soon as its file is gone or holds
// another code, even when this page and the computer are gone. It puts Bluetooth and the volume back the way they were.
const q = (s) => "'" + String(s).replace(/'/g, "'\\''") + "'";
const DIR = "/data/local/tmp", FLAG = DIR + "/idata-find", DEX = DIR + "/idata-beacon.dex";
export const LIMIT = 3600;
const BOOT = "/proc/sys/kernel/random/boot_id";
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const own = (id) => `[ "$(cut -d' ' -f1 ${FLAG} 2>/dev/null)" = ${id} ]`;
const safe = (id) => { if (!UUID.test(id)) throw new Error("รหัสสัญญาณไม่ถูกต้อง"); return id; };

/** an older search on the same device is told to stop first and gets time to put Bluetooth back, else it would switch ours off.
    Also when it was stopped just now: until its log says END it is still busy */
export const startCmd = (id, secs = LIMIT) => `cd ${DIR} || exit 1; rm -f ${FLAG}; if [ -f ${FLAG}.log ]; then i=0; while [ $i -lt 20 ] && ! grep -q ^END ${FLAG}.log; do sleep 0.25 2>/dev/null || sleep 1; i=$((i+1)); done; fi; rm -f ${FLAG}.log; cat ${BOOT} > ${FLAG}.boot 2>/dev/null; echo ${q(safe(id) + " 0")} > ${FLAG}; S=$(command -v setsid || command -v nohup); CLASSPATH=${DEX} $S app_process / Beacon ${id} ${+secs} ${DIR} </dev/null >/dev/null 2>&1 & echo UP`;
export const ringCmd = (id, on) => `${own(safe(id))} && echo ${q(id + (on ? " 1" : " 0"))} > ${FLAG}.new && mv -f ${FLAG}.new ${FLAG} && echo OK`;
export const stopCmd = (id) => `${own(safe(id))} && rm -f ${FLAG}; true`;
/** the files outlive a restart of the device, the program does not: another boot than the one it was started in = it is gone */
export const lookCmd = (id) => `${own(safe(id))} && echo MINE; B=$(cat ${BOOT} 2>/dev/null); [ -n "$B" ] && [ -s ${FLAG}.boot ] && [ "$B" != "$(cat ${FLAG}.boot)" ] && echo REBOOT; cat ${FLAG}.log 2>/dev/null; true`;

const WHY = [
  [/^FAIL lost/m, "บลูทูธของเครื่องถูกปิดระหว่างหา เปิดกลับเมื่อไหร่จะส่งต่อเอง"],
  [/^FAIL none/m, "เครื่องนี้ไม่มีบลูทูธ"],
  [/^FAIL (off|error).*(SecurityException|permission|not allowed)/im, "Android รุ่นนี้ไม่ให้สิทธิ์สั่งบลูทูธ (ต้อง Android 12 ขึ้นไป)"],
  [/^FAIL off/m, "เปิดบลูทูธไม่ได้ อาจถูกปิดไว้โดยระบบบริษัท ให้ถาม Flash IT"],
  [/^FAIL (cannot|start 5)/m, "บลูทูธของเครื่องนี้ส่งสัญญาณแบบนี้ไม่ได้"],
  [/^FAIL start (\d+)/m, "เครื่องไม่ยอมส่งสัญญาณ"],
  [/^FAIL/m, "ส่งสัญญาณไม่สำเร็จ"]
];
/** what the device's own log says: { st: "start" | "send" | "fail" | "stop", why, ring, raw } */
export function readLog(out) {
  const t = String(out || ""), mine = /^MINE$/m.test(t), l = t.split("\n").map((x) => x.trim()).filter((x) => x && x !== "MINE"), raw = l.join(" · ").slice(0, 400);
  const last = (re) => { for (let i = l.length - 1; i >= 0; i--) if (re.test(l[i])) return l[i]; return ""; };
  const ring = last(/^(RING|QUIET|NORING)/).startsWith("RING");
  if (l.includes("REBOOT")) return { st: "stop", why: "", ring: false, reboot: true, raw };
  if (l.includes("END") || (!mine && l.length)) return { st: "stop", why: "", ring: false, raw };
  const f = last(/^(SENDING|FAIL)/);
  if (f === "SENDING") return { st: "send", why: "", ring, raw };
  if (f) return { st: "fail", why: (WHY.find((w) => w[0].test(f)) || [0, "ส่งสัญญาณไม่สำเร็จ"])[1], ring, raw };
  return { st: mine ? "start" : "stop", why: "", ring, raw };
}
export async function startBeacon(d, dex, id, secs = LIMIT) {
  await d.push(dex, DEX);
  if (!/UP/.test((await d.sh(startCmd(id, secs))).out)) throw new Error("รันตัวส่งสัญญาณในเครื่องไม่ได้");
}
export const lookBeacon = async (d, id) => readLog((await d.sh(lookCmd(id))).out);
export const ringBeacon = async (d, id, on) => /OK/.test((await d.sh(ringCmd(id, on))).out);
export const stopBeacon = (d, id) => d.sh(stopCmd(id));

/* ---- the device's own Bluetooth number: with it a phone can call the device, also when it has been restarted and is not
   on Wi-Fi any more. It has to be read while the device is still connected ---- */
export const numCmd = "settings get secure bluetooth_address 2>/dev/null; dumpsys bluetooth_manager 2>/dev/null | grep -i -m 3 address; echo ON=$(settings get global bluetooth_on 2>/dev/null)";
/** { addr, on } · addr "" = the device does not tell it (hidden, or the stand-in 02:00:00:00:00:00) */
export function readNum(out) {
  const t = String(out || ""), l = (t.match(/\b[0-9a-f]{2}(?::[0-9a-f]{2}){5}\b/gi) || []).map((x) => x.toUpperCase()).filter((x) => !/^(02|00|FF)(:00|:FF){5}$/.test(x));
  return { addr: l[0] || "", on: /^ON=[1-9]/m.test(t) };
}
/** the system's own switch, the same as in the quick settings; then waits until the device itself says it changed (or 8 s) */
export const btCmd = (on) => { const w = on ? "enable" : "disable"; return `if [ "$(getprop ro.build.version.sdk)" -ge 33 ] 2>/dev/null; then cmd bluetooth_manager ${w}; else svc bluetooth ${w}; fi >/dev/null 2>&1; i=0; while [ $i -lt 8 ]; do sleep 1; case "$(settings get global bluetooth_on 2>/dev/null)" in ${on ? "[1-9]*" : "0*"}) break;; esac; i=$((i+1)); done; ` + numCmd; };
export const btSet = async (d, on) => readNum((await d.sh(btCmd(on))).out);
export const numOf = async (d) => readNum((await d.sh(numCmd)).out);

/* ---- which part of the hub: from the access points the device hears ---- */
export function readScan(out) {
  const l = [];
  for (const line of String(out || "").split("\n")) { const m = line.match(/^\s*([0-9a-f]{2}(?::[0-9a-f]{2}){5})\s+\d+\s+(-?\d+)/i); if (m) l.push({ bssid: m[1].toUpperCase(), rssi: +m[2] }); }
  return l;
}
/** heard: [{ bssid, rssi }] · match(bssid) -> { ap: { name } } · plan = src/applan.js. null = none of them is known */
export function areaOf(heard, match, plan, now = Date.now()) {
  const best = new Map();
  for (const h of heard) { const m = match(h.bssid); if (m && m.ap && (!best.has(m.ap.name) || best.get(m.ap.name) < h.rssi)) best.set(m.ap.name, h.rssi); }
  const l = [...best].sort((a, b) => b[1] - a[1]); if (!l.length) return null;
  const on = (name) => plan.parseAps(name)[0] || null, a = on(l[0][0]);
  if (!a) return { t: l[0][0], n: "", go: l[0][0], at: now, dots: [] };
  // nearly as strong and hanging next to it: the device is between the two
  const two = l.slice(1).find(([n, r]) => { const b = on(n); return b && b !== a && l[0][1] - r <= 8 && plan.nearest(a, 5).includes(b); }), b = two ? on(two[0]) : null;
  const pair = (b ? [a, b] : [a]).sort((x, y) => x.x - y.x || x.y - y.y), num = pair.every((p) => /^\d+$/.test(p.id));
  const go = num ? "AP " + pair.map((p) => p.id).join(" - ") : pair.map(plan.apTitle).join(" - ");
  return { t: pair.map(plan.apTitle).join(" - "), n: a.note || a.g, go, at: now, dots: [...pair, ...plan.nearest(a, 5).filter((x) => !pair.includes(x))].map((p) => [plan.apDot(p), p.x, p.y, pair.includes(p) ? 1 : 0]) };
}
/** asks the device what it hears; an old Android has no scan command, then only the access point it is on counts */
export async function readArea(d, wifiAp, match, plan) {
  const r = await d.sh("cmd wifi start-scan >/dev/null 2>&1; sleep 3; cmd wifi list-scan-results 2>/dev/null; true").catch(() => ({ out: "" }));
  const a = areaOf(readScan(r.out), match, plan); if (a) return a;
  const w = await wifiAp(d).catch(() => null); return w ? areaOf([w], match, plan) : null;
}
