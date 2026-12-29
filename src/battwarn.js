// Low-battery warning on the device itself, without an app (owner's order 2026-12-29, docs/ideas/battery-guard.md).
// A small watchman (shell loop) is left on the device over the cable or Wi-Fi. It reads the battery once a minute; at the chosen level and
// not charging it vibrates and shows a message, once until the device is charged. It needs no computer afterwards, and it only warns:
// nothing is locked or switched off. A restart of the device ends it (the file stays, so the page can say so).
const q = (s) => "'" + String(s).replace(/'/g, "'\\''") + "'";
const FILE = "/data/local/tmp/idata-batt";
export const LEVEL = { def: 20, min: 5, max: 50 };
export const cleanLevel = (v) => { const n = Math.round(Number(v)); return n >= LEVEL.min && n <= LEVEL.max ? n : 0; };

// $l = the level now. Seen on a real K3S (2026-12-29): a message alone stays silent in the list and a dark screen stays dark. So every warning wakes
// the screen, opens the list of messages for some seconds and flashes; the brightness is put back, also when the watchman is ended meanwhile
const BACK = "settings put system screen_brightness $b; settings put system screen_brightness_mode $m";
const FLASH = `b=$(settings get system screen_brightness); m=$(settings get system screen_brightness_mode); case "$b" in ""|*[!0-9]*) b=150;; esac; case "$m" in ""|*[!0-9]*) m=1;; esac; trap "${BACK}; exit" TERM; settings put system screen_brightness_mode 0; for i in 1 2 3 4 5; do settings put system screen_brightness 255; sleep 0.35 2>/dev/null || sleep 1; settings put system screen_brightness 3; sleep 0.35 2>/dev/null || sleep 1; done; ${BACK}; trap - TERM`;
const WARN = `input keyevent 224; if { cmd vibrator vibrate 1500 idata 2>/dev/null || cmd vibrator_manager synced oneshot 1500 2>/dev/null; } >/dev/null 2>&1; then z=ok; else z=no; fi; if r=$(cmd notification post -S bigtext -t "🪫 แบตเหลือ $l%" idata-batt "กรุณานำเครื่องไปชาร์จ · IDATA TOOLS" 2>&1); then case "$r" in *nknown*|*sage:*|*"not found"*|*rror*|*xception*) r=no;; *) r=ok;; esac; else r=no; fi; [ $r = ok ] && cmd statusbar expand-notifications >/dev/null 2>&1; ${FLASH}; [ $r = ok ] && { sleep 4; cmd statusbar collapse >/dev/null 2>&1; }`;
const READ = `o=$(dumpsys battery 2>/dev/null); l=\${o#*"  level: "}; l=\${l%%[!0-9]*}`;

/** the watchman: ends when its file is gone or belongs to a newer one. An unreadable battery never warns */
export const watcher = (token) => `echo "$$ ${token}" > ${FILE}.on; w=0; while read v t < ${FILE} && [ "$t" = ${token} ]; do ${READ}; case "$l" in "") ;; *) case "$o" in *"powered: true"*) w=0;; *) if [ $l -gt $((v+2)) ]; then w=0; elif [ $l -le $v ] && [ $w = 0 ]; then w=1; ${WARN}; fi;; esac;; esac; sleep 60; done`;
// only a process that really is the watchman is ended: after a restart its number may belong to something else
const MINE = `read p u < ${FILE}.on 2>/dev/null && grep -q idata-batt /proc/$p/cmdline 2>/dev/null`;
const END = `{ ${MINE} && kill $p; rm -f ${FILE} ${FILE}.on; } 2>/dev/null`;

/** starts it (instead of an older one) and answers WATCH only when it really runs */
export const startCmd = (level, token) => `${END}; echo "${level} ${token}" > ${FILE}; S=$(command -v setsid || command -v nohup); $S sh -c ${q(watcher(token))} </dev/null >/dev/null 2>&1 & i=0; while [ $i -lt 12 ]; do read p u < ${FILE}.on 2>/dev/null && [ "$u" = ${token} ] && { echo WATCH; break; }; sleep 0.2 2>/dev/null || sleep 1; i=$((i+1)); done`;
export const stopCmd = `${END}; [ -f ${FILE} ] && echo LEFT || echo GONE`;
export const tryCmd = `${READ}; [ -n "$l" ] || l="?"; ${WARN}; echo "TRIED $r $z"`;
export const stateCmd = `v=; t=; read v t < ${FILE} 2>/dev/null; if [ -z "$t" ]; then echo "BATT OFF"; elif ${MINE} && [ "$u" = "$t" ]; then echo "BATT ON $v"; else echo "BATT DEAD $v"; fi`;

/** { k: "on" | "off" | "dead", v: level } · null = the device gave no answer */
export function readState(out) { const m = String(out || "").match(/BATT (ON|OFF|DEAD) ?(\d*)/); return m ? { k: m[1].toLowerCase(), v: +m[2] || 0 } : null; }
export const stateText = (s) => (!s ? "อ่านสถานะไม่ได้" : s.k === "on" ? `🟢 เปิดเตือนอยู่ที่ ${s.v}%` : s.k === "dead" ? "⚠️ หยุดแล้ว (เครื่องรีสตาร์ต) เปิดใหม่ได้เลย" : "⚪ ยังไม่ได้เปิด");

export async function start(d, level) {
  const token = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  if (!/WATCH/.test((await d.sh(startCmd(level, token))).out)) { await d.sh(stopCmd).catch(() => {}); throw new Error("เครื่องไม่ยอมให้เฝ้าแบต"); }
}
export async function stop(d) { if (!/GONE/.test((await d.sh(stopCmd)).out)) throw new Error("เครื่องไม่ยอมให้หยุด"); }
/** warns right now, to see what it looks like. -> what the device accepted: { note, buzz } (the screen always wakes and flashes) */
export async function tryNow(d) { const m = (await d.sh(tryCmd)).out.match(/TRIED (\w+) (\w+)/); if (!m) throw new Error("เครื่องไม่ตอบ"); return { note: m[1] === "ok", buzz: m[2] === "ok" }; }
export const state = async (d) => readState((await d.sh(stateCmd)).out);
