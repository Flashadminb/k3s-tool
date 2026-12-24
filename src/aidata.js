// AI doctor (docs/ideas/ai-doctor.md): what may be read from a device, and how it is cleaned before it leaves the page.
// The server (worker/doctor.js) takes only the names of CHECKS from here: the AI picks a name, it can never write a command.
// Every command only reads (test/doctor-test.mjs checks that). Seen on a real K3S (Android 12, Wi-Fi, 2026-12-25); not yet on Q9, 95W, CT48.
const G = "2>/dev/null";
// who plays sound now or did a moment ago (Android numbers the apps, so their names follow), and how loud
const SOUND = `dumpsys audio ${G} | grep AudioPlaybackConfiguration | tail -n 14; echo --; dumpsys audio ${G} | grep "player piid" | tail -n 16; echo --; for u in $(dumpsys audio ${G} | grep -oE "pid:[0-9]+/" | grep -oE "[0-9]+" | sort -u); do pm list packages --uid $u ${G}; done; dumpsys audio ${G} | grep -E "^- STREAM_|streamVolume" | head -n 26`;
// what the page's own reading leaves in the log: cut-off dumps and files the shell may not open. On the first real case it was 84% of the text
const OWN = `FastPrintWriter:S ${G} | grep -v "scontext=u:r:shell:s0"`;
const crash = ["data_app_crash", "system_app_crash", "data_app_anr", "system_app_anr", "system_server_crash", "system_server_watchdog", "SYSTEM_TOMBSTONE"];

/** the ticks of the exam window: id, name, small print, on from the start, [heading, command] read for it */
export const PARTS = [
  { id: "bat", t: "แบตและความร้อน", on: true, cmds: [["battery", "dumpsys battery"],
    ["battery hardware", `for f in status health capacity cycle_count charge_full charge_full_design voltage_now current_now temp; do echo "$f=$(cat /sys/class/power_supply/battery/$f ${G})"; done`],
    ["thermal", `dumpsys thermalservice ${G} | head -n 40`]] },
  { id: "boot", t: "ประวัติดับ รีสตาร์ต แอปเด้ง", s: "ที่เครื่องจดไว้เอง", on: true, cmds: [["uptime", "uptime"],
    ["boot reasons", `getprop sys.boot.reason.last; echo --; getprop sys.boot.reason; echo --; getprop ro.boot.bootreason; echo --; getprop persist.sys.boot.reason.history`],
    ["crashes, restarts and freezes Android kept (newest last)", `dumpsys dropbox ${G} | tail -n 80`]] },
  { id: "mem", t: "ความจำ RAM แอปที่กินเครื่อง", on: true, max: 14000, cmds: [["memory", `head -n 5 /proc/meminfo; cat /proc/loadavg`], ["storage", `df /data /sdcard ${G}`],
    ["busy processes", `{ top -b -n 1 -m 12 ${G} || top -n 1 -m 12 ${G}; } | head -n 24`], ["cpu", `dumpsys cpuinfo ${G} | head -n 16`], ["sound: who plays it", SOUND]] },
  { id: "wifi", t: "Wi-Fi และการหลุด 7 วัน", on: true, cmds: [["Wi-Fi now", `dumpsys wifi ${G} | grep -m 1 mWifiInfo`],
    ["Wi-Fi drops in the log", `logcat -d -v time ${G} | grep -E "CTRL-EVENT-(DISCONNECTED|CONNECTED)" | tail -n 30`], ["Wi-Fi drops Android kept", `dumpsys wifi ${G} | grep NETWORK_DISCONNECTION_EVENT | tail -n 8`]] },
  { id: "peers", t: "เทียบกับเครื่องรุ่นเดียวกัน", on: true, cmds: [] },
  { id: "log", t: "Log ของระบบ", s: "ตัดรหัส เบอร์โทร เลขพัสดุออกก่อนส่ง", on: true, max: 26000, cmds: [["app crashes", `logcat -d -b crash -v time ${G} | tail -n 50`],
    ["app and battery events", `logcat -d -b events -v time ${G} | grep -E "am_(crash|anr|low_memory|proc_died)|battery_(level|status)" | tail -n 40`], ["warnings and errors", `logcat -d -v time "*:W" ${OWN} | tail -n 900`]] },
  { id: "shot", t: "ภาพหน้าจอตอนนี้", s: "ปิดไว้ก่อน · อาจเห็นข้อมูลลูกค้า", on: false, img: true },
  { id: "photo", t: "รูปถ่ายตัวเครื่อง", s: "จอแตก แบตบวม พอร์ตหลวม", on: false, img: true }
];

/** what the AI may ask for in addition, one press of the owner each: name for the owner, meaning for the AI, command. n / gap: read n times, gap ms apart */
export const CHECKS = {
  battery_watch: { t: "วัดแบตทุก 10 วินาที นาน 2 นาที", d: "Battery level, voltage and temperature, read 12 times, 10 seconds apart. For a battery that sags, jumps or heats up.", cmd: `dumpsys battery | grep -E "level|voltage|temperature|status|powered: true"`, n: 12, gap: 10000 },
  battery_use: { t: "ดูแอปที่กินแบต", d: "Android's own estimate of what used the battery since the last charge.", cmd: `dumpsys batterystats ${G} | grep -A 32 "Estimated power use" | head -n 40` },
  crash_detail: { t: "อ่านรายละเอียดแอปเด้ง / ระบบค้าง", d: "Full text of the latest app crashes, freezes and system crashes Android kept.", cmd: crash.map((t) => `dumpsys dropbox --print ${t} ${G} | tail -n 45`).join("; ") },
  flash_log: { t: "อ่าน Log เฉพาะแอป Flash", d: "The last log lines that mention the Flash work app (Flash Kit).", cmd: `logcat -d -v time ${G} | grep -i flash | tail -n 180` },
  memory_apps: { t: "ดู RAM ของแต่ละแอป", d: "Memory used per app.", cmd: `dumpsys meminfo ${G} | head -n 45` },
  storage_detail: { t: "ดูที่เก็บข้อมูลละเอียด", d: "Free space of every partition and disk speed.", cmd: `df ${G}; dumpsys diskstats ${G} | head -n 10` },
  sound: { t: "ดูว่าแอปไหนกำลังเล่นเสียง", d: "Which app plays sound right now or did a moment ago, and the volume. For noises, beeps, or a loudspeaker that will not stop. Best read while the noise can be heard.", cmd: SOUND },
  touch_keys: { t: "ดูจอสัมผัสและปุ่มที่ระบบมองเห็น", d: "Input devices Android sees: touch screen, side keys, scan trigger.", cmd: `dumpsys input ${G} | head -n 130` },
  sensors: { t: "ดูเซนเซอร์ที่ระบบมองเห็น", d: "Sensors Android sees.", cmd: `dumpsys sensorservice ${G} | head -n 60` },
  usb_port: { t: "ดูพอร์ต USB", d: "USB port state: connected, role, power.", cmd: `dumpsys usb ${G} | head -n 70` },
  screen_power: { t: "ดูการเปิดปิดจอและการพักเครื่อง", d: "Screen on/off, sleep and wake locks.", cmd: `dumpsys power ${G} | head -n 90` },
  wifi_detail: { t: "ดูสัญญาณ Wi-Fi ละเอียด", d: "Signal strength, link speed and network score of the current Wi-Fi link.", cmd: `dumpsys wifi ${G} | grep -iE "mWifiInfo|rssi|link ?speed|score" | tail -n 40` },
  wifi_ping: { t: "วัดเวลาตอบของ Wi-Fi 10 ครั้ง", d: "10 pings from the device to its own router: loss and delay on the Wi-Fi link.", cmd: `set -- $(ip route show table all ${G} | grep -m 1 "^default via"); if [ -n "$3" ]; then ping -c 10 -W 2 "$3" 2>&1 | tail -n 14; else echo "no router found"; fi` },
  apps: { t: "ดูแอปที่ลงเพิ่ม", d: "Apps installed on top of the system.", cmd: `pm list packages -3 ${G}` }
};

/** prices: baht for one US dollar as counted here, and the two models the owner can choose (estimates, shown before sending) */
export const THB = 36;
export const MODELS = { best: { t: "รุ่นเก่ง", s: "ราว 5-10 บาท/เคส" }, lite: { t: "รุ่นประหยัด", s: "ไม่ถึง 1 บาท/เคส" } };
export const OPEN_MS = 15 * 60000;
export const SURE = { low: "ยังไม่แน่ใจ", medium: "มั่นใจปานกลาง", high: "มั่นใจมาก" };

/**
 * Takes out what a stranger must not read. Not perfect (nobody can list every form a secret has): that is why the page shows the text before it is sent.
 * own: words of this device that go too, e.g. its serial number · nets: names of its Wi-Fi, which logs also write in web form (%23 for #)
 */
export function scrub(text, own = [], nets = []) {
  let t = String(text || "").replace(/\u0000/g, "");
  for (const w of own) if (w && String(w).length > 3) t = t.split(String(w)).join("[เลขเครื่อง]");
  for (const n of nets) if (n && n.length > 2) for (const w of new Set([n, encodeURIComponent(n)])) t = t.split(w).join("[ชื่อ Wi-Fi]");
  return t
    .replace(/-----BEGIN[\s\S]*?(?:-----END[^\n]*|$)/g, "[กุญแจ]")
    .replace(/<\/?device_data[^>]*>/gi, "[แท็ก]")
    .replace(/\b(https?:\/\/[^\s?#"'<>]+)[?#][^\s"'<>]*/gi, "$1?[ตัดออก]")
    .replace(/\b(bearer|basic)\s+[\w.~+/=-]{8,}/gi, "$1 [รหัส]")
    .replace(/((?:pass(?:word|wd|phrase|code)|(?<![a-z])(?:pass|pwd|psk|pin|otp)|secret|token|api[_-]?key|access[_-]?key|private[_-]?key|session(?:[_-]?id)?|cookie|authorization|signature|credential)s?["']?\s*[=:]\s*)(?:"[^"\n]*"|'[^'\n]*'|[^\s,;&)}\]]+)/gi, "$1[รหัส]")
    .replace(/(\bSSID\s*[=:]\s*)("[^"\n]*"|'[^'\n]*'|[^,\s]+)/g, "$1[ชื่อ Wi-Fi]")
    .replace(/(\bSSID\s+)("[^"\n]*"|'[^'\n]*')/g, "$1[ชื่อ Wi-Fi]").replace(/(\bid_str=)[^\s\]]+/g, "$1[ชื่อ Wi-Fi]").replace(/"[^"\n]{1,64}"(?=-?(?:WPA|WEP|SAE|OWE|NONE\b))/g, "[ชื่อ Wi-Fi]")
    .replace(/(Account\s*\{\s*name=)[^,}]*/gi, "$1[บัญชี]")
    .replace(/[\w.+-]+@(?!\d+\.\d+(?:[^.\d]|$))[\w-]+(\.[\w-]+)+/g, "[อีเมล]")   // not Android's own parts, "...thermal@2.0-service"
    .replace(/\beyJ[\w-]{8,}\.[\w-]+(?:\.[\w-]+)?/g, "[รหัส]")
    .replace(/\b(?:[0-9a-f]{2}:){3}((?:[0-9a-f]{2}:){2}[0-9a-f]{2})\b/gi, "xx:xx:xx:$1")
    .replace(/-?\b\d{1,2}\.\d{4,}\s*,\s*-?\d{2,3}\.\d{4,}/g, "[ตำแหน่ง]")
    .replace(/(^|[^\d.])(?:(?:\+66[ -]?|0)[2-9]\d?[ -]?\d{3}[ -]?\d{3,4}|66[2-9]\d{7,8})(?![\d.])/g, "$1[เบอร์โทร]")
    .replace(/(^|[^\d])\d{15}(?!\d)/g, "$1[เลข 15 หลัก]")
    .replace(/(^|[^\d])\d(?:-\d{4}-\d{5}-\d{2}-\d|\d{12})(?!\d)/g, "$1[เลข 13 หลัก]")
    .replace(/\b(?:(?=[A-Z0-9]*\d{6})[A-Z]{2,6}\d[A-Z0-9]{8,}|TH(?=(?:[A-Z]*\d){4})[A-Z0-9]{9,})\b/g, "[เลขพัสดุ]")
    .replace(/\b[0-9a-f]{32,}\b/gi, "[รหัสยาว]")
    .replace(/(^|[^\w/+.-])(?=[A-Za-z0-9+/_-]*\d)(?=[A-Za-z0-9+/_-]*[a-z])(?=[A-Za-z0-9+/_-]*[A-Z])[A-Za-z0-9+/_-]{40,}={0,2}/g, "$1[รหัสยาว]");
}
/** the Wi-Fi names in what the device said about its link, to take them out everywhere else too */
export const netsOf = (t) => [...new Set([...String(t || "").matchAll(/\bSSID\s*[=:]\s*(?:"([^"\n]+)"|([^"<,\n]+), BSSID)/g)].map((m) => m[1] || m[2]))];
/** log lines that come again and again (more than 3 times, numbers aside) become the last one with how often and since when: more of the log fits, and a rhythm shows */
export function squash(text) {
  const by = new Map(), out = [];
  for (const l of String(text || "").replace(/\r/g, "").split("\n")) {
    const m = l.match(/^\d\d-\d\d (\d\d:\d\d:\d\d)\.\d+ ([A-Z]\/.*)$/); if (!m) { out.push({ l }); continue; }
    const k = m[2].replace(/\d+/g, "#"), x = { l, at: m[1], k }; out.push(x); by.set(k, [...(by.get(k) || []), x]);
  }
  return out.filter((x) => !x.k || by.get(x.k).length < 4 || by.get(x.k).at(-1) === x).map((x) => (x.k && by.get(x.k).length > 3 ? `${x.l}  [${by.get(x.k).length} times since ${by.get(x.k)[0].at}]` : x.l)).join("\n");
}
/** keeps the end (the newest lines) when there is too much, and no line longer than 300 letters */
export function fit(text, max) {
  const l = String(text || "").replace(/\r/g, "").split("\n").map((x) => (x.length > 300 ? x.slice(0, 300) + "…" : x).trimEnd()).filter((x, i, a) => x || (i && a[i - 1])), out = [];
  let n = 0;
  for (let i = l.length - 1; i >= 0; i--) { n += l[i].length + 1; if (n > max) { out.push("… (ตัดส่วนที่เก่ากว่านี้ออก)"); break; } out.push(l[i]); }
  return out.reverse().join("\n").trim();
}
const mid = (l) => { const s = l.filter((x) => Number.isFinite(x)).sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : null; };
/** this device next to the others of its model. devs: [{ s, m, b: battery %, h: heat °C, drops }] */
export function peers(devs, serial, model) {
  const l = devs.filter((d) => d.m && d.m === model && d.s !== serial), me = devs.find((d) => d.s === serial);
  if (!l.length) return "ไม่มีเครื่องรุ่นเดียวกันให้เทียบ";
  const row = (name, k, u) => { const v = l.map((d) => d[k]).filter((x) => Number.isFinite(x)); return v.length ? `${name}: this device ${me && Number.isFinite(me[k]) ? me[k] + u : "unknown"} · others: middle ${mid(v)}${u}, lowest ${Math.min(...v)}${u}, highest ${Math.max(...v)}${u} (${v.length} devices)` : ""; };
  return [`${l.length} other devices of model ${model}`, row("battery", "b", "%"), row("battery temperature", "h", "°C"), row("Wi-Fi drops in 7 days", "drops", "")].filter(Boolean).join("\n");
}
/** the drops of one device out of diagnose() (src/diag.js), as lines */
export function dropLines(g, serial, causes, apName = (x) => x, when = (t) => new Date(t).toISOString()) {
  const l = g.drops.filter((d) => d.s === serial); if (!l.length) return "ไม่พบการหลุดใน 7 วัน (จากคอมหลัก)";
  const by = {}; for (const d of l) by[d.why] = (by[d.why] || 0) + 1;
  return [`หลุด ${l.length} ครั้งใน 7 วัน · สาเหตุที่เว็บเดา: ` + Object.entries(by).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${causes[k][0]} ${n}`).join(", "),
    ...l.slice(0, 15).map((d) => [when(d.at), `หาย ${Math.max(1, Math.round(d.ms / 60000))} นาที`, d.a ? "AP " + apName(d.a) : "", d.r != null ? `สัญญาณ ${d.r} dBm` : "", d.b != null ? `แบต ${d.b}%${d.c ? " ชาร์จอยู่" : ""}` : "", d.boot ? "เครื่องรีสตาร์ต" : "", causes[d.why][0]].filter(Boolean).join(" · "))].join("\n");
}
