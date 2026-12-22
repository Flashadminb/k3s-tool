// Why did a wireless device drop? Asked from the device itself as soon as it is back: its own Wi-Fi log says whether its Wi-Fi
// really broke off (and who ended it), and its power record says whether the screen was off. Read only. Pure functions: test/monitor-test.mjs
const T = "logcat -d -v time 2>/dev/null";
export const WHY_CMD = [`date "+%m-%d %H:%M:%S"`, "cat /proc/uptime", `dumpsys power 2>/dev/null | grep -iE "mWakefulness=|LastWakeTime=|LastSleepTime="`,
  `${T} | grep -v "^-" | head -n 1`, `${T} | grep -E "CTRL-EVENT-(DISCONNECTED|CONNECTED)" | tail -n 30`,
  `dumpsys wifi 2>/dev/null | grep "NETWORK_DISCONNECTION_EVENT" | tail -n 5`].join("; echo @@; ");
const at = (t) => { const m = /(\d\d)-(\d\d) (\d\d):(\d\d):(\d\d)/.exec(t || ""); return m ? Date.UTC(2024, m[1] - 1, +m[2], +m[3], +m[4], +m[5]) : NaN; };
const YEAR = 366 * 86400e3, SLACK = 120e3;      // the page notices a drop up to 2 minutes late
/** out = the answer of WHY_CMD, ago = how long ago (ms) the page saw the device drop */
export function readWhy(out, ago) {
  const [d, u, p, first, ev, ev2] = String(out || "").split("@@").map((x) => x.trim()), now = at(d);
  const age = (l) => { const x = now - at(l); return x < -60e3 ? x + YEAR : x; };
  const near = (l) => { const a = age(l); return a >= -60e3 && a <= ago + SLACK; };
  const lines = (t) => (t || "").split("\n").filter(Boolean);
  const wpa = lines(ev).filter((l) => /DISCONNECTED/.test(l) && near(l)), cuts = wpa.length ? wpa : lines(ev2).filter(near), last = cuts[cuts.length - 1] || "";
  // screen: the last change before the drop decides
  const ms = (k) => { const m = new RegExp(k + "=-?\\d+ \\((-?\\d+) ?ms ago", "i").exec(p || ""); return m ? Math.abs(+m[1]) : null; };
  const moves = [["off", ms("LastSleepTime")], ["on", ms("LastWakeTime")]].filter((x) => x[1] !== null).sort((a, b) => a[1] - b[1]);
  const before = moves.find((x) => x[1] >= ago), oldest = moves[moves.length - 1];
  const screen = before ? before[0] : oldest ? (oldest[0] === "off" ? "on" : "off") : "";
  const up = parseFloat(u) * 1000, r = { screen, n: cuts.length, reason: (/reason=(\d+)/.exec(last) || [])[1] || "", own: /locally_generated=1/.test(last), raw: last.slice(0, 160) };
  if (up > 0 && up < ago) return { ...r, k: "boot" };
  if (cuts.length) return { ...r, k: "wifi" };
  // the log must reach back to before the drop, and show Wi-Fi lines at all, before its silence means anything
  return { ...r, k: age(first) >= ago + SLACK && lines(ev).length ? "path" : "none" };
}
export const WHY = { boot: "เครื่องดับหรือรีสตาร์ต", wifi: "Wi-Fi ที่เครื่องหลุดจริง", path: "Wi-Fi ที่เครื่องไม่ได้หลุด · สะดุดระหว่างทางมาคอม", none: "เครื่องไม่ได้จดไว้พอจะบอก" };
export const whyText = (r) => WHY[r.k] + (r.k === "wifi" ? ` ${r.n} ครั้ง · ${r.own ? "เครื่องตัดเอง" : "ฝั่ง Wi-Fi ตัด หรือสัญญาณขาด"}${r.reason ? " (รหัส " + r.reason + ")" : ""}` : "") + (r.screen ? " · ตอนนั้นจอ" + (r.screen === "off" ? "ดับ" : "เปิด") : "");
