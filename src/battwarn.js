// Low battery on the device itself, without an app (owner's orders 2026-12-29, docs/ideas/battery-guard.md).
// A small watchman (shell loop) is left on the device over the cable or Wi-Fi; it needs no computer afterwards. Two levels:
//   warn   at this level and not charging: the screen wakes and flashes, it vibrates, sounds (unless the owner takes that off) and shows the text. Once until it is charged
//   block  (only when the owner ticks it) at this lower level: a minute to finish, then the screen is put to sleep again and again
// Plugging in the charger ends the block at once. Nothing is locked, suspended or switched off, so nothing can stay behind: a restart
// ends all of it, and so does a battery that cannot be read. After a restart the file is still there, so the page can say so.
import { SAY_JAR } from "./sayjar.js";
import { VOICE_WARN, VOICE_BLOCK } from "./voice.js";
const q = (s) => "'" + String(s).replace(/'/g, "'\\''") + "'";
const FILE = "/data/local/tmp/idata-batt";
// any level can be chosen (owner's order 2026-12-30): a high one is how it is tried on a device whose battery is not low
export const LEVEL = { def: 20, min: 2, max: 100 }, BLOCK = { def: 10, min: 1, up: 5 }, FREE_MIN = 30, TRY_S = 30, TIMES = 2;
export const cleanLevel = (v) => { const n = Math.round(Number(v)); return n >= LEVEL.min && n <= LEVEL.max ? n : 0; };
/** the block has to come after the warning */
export const cleanBlock = (v, level) => { const n = Math.round(Number(v)); return n >= BLOCK.min && n < level ? n : 0; };

// Seen on real K3S (2026-12-29): a message alone stays silent in the list, a dark screen stays dark, and the iLauncher shows neither the list
// nor the message. So every warning wakes the screen, flashes, opens the list for some seconds and shows the text as a "toast" on top of
// whatever is there, with two bells and English speech (tools/say/Say.java, voice.py; the text from Android 11 on; no 🪫 in it: Android 12 has no picture for that one). The brightness is put back, also when the watchman is ended meanwhile
const BACK = "settings put system screen_brightness $b; settings put system screen_brightness_mode $m";
const FLASH = `b=$(settings get system screen_brightness); m=$(settings get system screen_brightness_mode); case "$b" in ""|*[!0-9]*) b=150;; esac; case "$m" in ""|*[!0-9]*) m=1;; esac; trap "${BACK}; exit" TERM; settings put system screen_brightness_mode 0; for i in 1 2 3 4 5; do settings put system screen_brightness 255; sleep 0.35 2>/dev/null || sleep 1; settings put system screen_brightness 3; sleep 0.35 2>/dev/null || sleep 1; done; ${BACK}; trap - TERM`;
const FN = [
  // say TEXT SECONDS [TIMES SOUND]: the text on top of everything, and the sound
  `say() { [ -f ${FILE}.jar ] && CLASSPATH=${FILE}.jar app_process / Say "$1" $2 $3 $4 > ${FILE}.say 2>&1; }`,
  // tell TITLE TEXT SHORT SOUND: the whole warning; SHORT is what lies over the screen (two lines at most). $a = how often it speaks. r, z = message and vibration accepted
  `tell() { input keyevent 224; say "$3" 10 \${a:-0} ${FILE}.$4 & if { cmd vibrator vibrate 1500 idata 2>/dev/null || cmd vibrator_manager synced oneshot 1500 2>/dev/null; } >/dev/null 2>&1; then z=ok; else z=no; fi; if r=$(cmd notification post -S bigtext -t "$1" idata-batt "$2 · IDATA TOOLS" 2>&1); then case "$r" in *nknown*|*sage:*|*"not found"*|*rror*|*xception*) r=no;; *) r=ok;; esac; else r=no; fi; [ $r = ok ] && cmd statusbar expand-notifications >/dev/null 2>&1; ${FLASH}; [ $r = ok ] && { sleep 4; cmd statusbar collapse >/dev/null 2>&1; }; }`,
  // batt: l = level (empty = not known), p = 1 on the charger · now: u = seconds since the device was started · awake: is the screen on
  `batt() { o=$(dumpsys battery 2>/dev/null); l=\${o#*"  level: "}; l=\${l%%[!0-9]*}; case "$o" in *"powered: true"*) p=1;; *) p=0;; esac; }`,
  `now() { read u x < /proc/uptime; u=\${u%%.*}; }`,
  `awake() { case "$(dumpsys power 2>/dev/null)" in *mWakefulness=Awake*) return 0;; esac; return 1; }`,
  // shut TEXT: somebody woke the screen: says why, and puts it to sleep unless the charger came meanwhile or the battery
  // cannot be read ($2 = a try-out: whatever the battery says)
  `shut() { say "$1" 3 & sleep 4; batt; { [ $p = 1 ] || [ -z "$l" ]; } && [ -z "$2" ] || input keyevent 223; }`
].join("; ");

/** the watchman: ends when its file is gone or belongs to a newer one. File: warn level, token, block level (0 = only warn), how often it speaks (0 = silent). $e = from this level on the block is over, a full battery always is. o.grace: seconds before the first block */
export const watcher = (token, { grace = 60 } = {}) => `${FN}
h=; w=0; k=0; g=0; ph() { [ "$h" = "$1" ] || { h=$1; echo "$$ ${token} $1" > ${FILE}.on; }; }; ph on
while read v t c a < ${FILE} && [ "$t" = ${token} ]; do e=$((c+${BLOCK.up})); [ $e -gt 100 ] && e=100; batt; now; n=60; s=0; f=0; [ -f ${FILE}.free ] && read f x < ${FILE}.free
if [ -n "$l" ] && [ $p = 0 ] && [ $c -gt 0 ]; then if [ $l -le $c ] || { [ $k = 1 ] && [ $l -lt $e ]; }; then s=1; fi; fi
if [ $s = 1 ] && [ $u -lt $f ]; then ph free; g=0; n=20
elif [ $s = 1 ]; then w=1
  if [ $g = 0 ]; then g=$((u+${grace})); ph soon; tell "⛔ แบตเหลือ $l% จอจะดับใน 1 นาที" "เก็บงานแล้วเสียบชาร์จ เสียบแล้วใช้ต่อได้ทันที" "⛔ แบตเหลือ $l% จอจะดับใน 1 นาที · เสียบชาร์จก่อน" block; n=1
  elif [ $u -lt $g ]; then n=3
  else ph block; k=1; n=2; awake && shut "⛔ แบตเหลือ $l% เสียบชาร์จก่อน ถึงใช้ต่อได้"; fi
else
  [ "$h" = block ] && [ $p = 1 ] && say "⚡ กำลังชาร์จ ใช้งานได้แล้ว" 6 &
  ph on; g=0
  if [ -n "$l" ]; then [ $l -ge $e ] && k=0
    if [ $p = 1 ] || [ $l -gt $((v+2)) ]; then w=0; elif [ $l -le $v ] && [ $w = 0 ]; then w=1; tell "⚠️ แบตเหลือ $l%" "กรุณานำเครื่องไปชาร์จ" "⚠️ แบตเหลือ $l% · กรุณานำเครื่องไปชาร์จ" warn; fi; fi
fi; sleep $n; done`;
// only a process that really is the watchman is ended: after a restart its number may belong to something else
const MINE = `read p u h < ${FILE}.on 2>/dev/null && grep -q idata-batt /proc/$p/cmdline 2>/dev/null`;
const END = `{ ${MINE} && kill $p; rm -f ${FILE} ${FILE}.on ${FILE}.free ${FILE}.say; } 2>/dev/null`;

/** starts it (instead of an older one) and answers WATCH only when it really runs */
export const startCmd = (level, token, block = 0, o) => `${END}; echo "${level} ${token} ${block} ${o && o.sound ? TIMES : 0}" > ${FILE}; S=$(command -v setsid || command -v nohup); $S sh -c ${q(watcher(token, o))} </dev/null >/dev/null 2>&1 & i=0; while [ $i -lt 12 ]; do read p u h < ${FILE}.on 2>/dev/null && [ "$u" = ${token} ] && { echo WATCH; break; }; sleep 0.2 2>/dev/null || sleep 1; i=$((i+1)); done`;
export const stopCmd = `${END}; rm -f ${FILE}.jar ${FILE}.warn ${FILE}.block; [ -f ${FILE} ] && echo LEFT || echo GONE`;
export const tryCmd = (sound) => `${FN}; rm -f ${FILE}.say; a=${sound ? TIMES : 0}; batt; tell "⚠️ แบตเหลือ \${l:-?}%" "กรุณานำเครื่องไปชาร์จ" "⚠️ แบตเหลือ \${l:-?}% · กรุณานำเครื่องไปชาร์จ" warn; wait; j=no; grep -q SAID ${FILE}.say 2>/dev/null && j=ok; k=no; grep -q RANG ${FILE}.say 2>/dev/null && k=beep; grep -q SPOKE ${FILE}.say 2>/dev/null && k=voice; echo "TRIED $r $z $j $k"`;
/** the block for half a minute whatever the battery says, to see it. It ends by itself, also when the connection breaks */
export const tryBlockCmd = (s = TRY_S) => `${FN}; now; e=$((u+${s})); a=0; input keyevent 224; while [ $u -lt $e ]; do if awake; then shut "⛔ ลองโหมดห้ามใช้ ${s} วินาที" 1; a=$((a+1)); fi; sleep 1; now; done; input keyevent 224; say "✅ จบการลอง ใช้งานได้ปกติ" 4 & echo "SHUT $a"`;
/** some minutes without the block, for work that cannot wait */
export const freeCmd = (min = FREE_MIN) => `read v t c a < ${FILE} 2>/dev/null; if ${MINE} && [ "\${c:-0}" -gt 0 ]; then read u x < /proc/uptime; echo $((\${u%%.*}+${min * 60})) > ${FILE}.free; input keyevent 224; echo FREED; fi`;
export const stateCmd = `v=; t=; c=; a=; read v t c a < ${FILE} 2>/dev/null; if [ -z "$t" ]; then echo "BATT OFF"; elif ${MINE} && [ "$u" = "$t" ]; then echo "BATT ON $v \${c:-0} \${h:-on} \${a:-0}"; else echo "BATT DEAD $v \${c:-0}"; fi`;

/** { k: "on" | "off" | "dead", v: warn level, c: block level (0 = none), h: "on" | "soon" | "block" | "free", s: sounds } · null = the device gave no answer */
export function readState(out) { const m = String(out || "").match(/BATT (ON|OFF|DEAD) ?(\d*) ?(\d*) ?(\w*) ?(\d*)/); return m ? { k: m[1].toLowerCase(), v: +m[2] || 0, c: +m[3] || 0, h: m[4] || "", s: +m[5] > 0 } : null; }
export const stateText = (s) => (!s ? "อ่านสถานะไม่ได้" : s.k === "off" ? "⚪ ยังไม่ได้เปิด" : s.k === "dead" ? "⚠️ หยุดแล้ว (เครื่องรีสตาร์ต) เปิดใหม่ได้เลย"
  : s.h === "block" ? "⛔ ห้ามใช้อยู่ รอเสียบชาร์จ" : s.h === "soon" ? "⏳ กำลังจะดับจอ" : s.h === "free" ? "🔓 ปลดชั่วคราวอยู่" : `🟢 เตือนที่ ${s.v}%${s.s ? " 🔊" : ""}` + (s.c ? ` · ห้ามใช้ที่ ${s.c}%` : ""));

export const bytes = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
/** the browser unpacks the MP3: the device gets bare samples (16 bit, 22050 a second), which every Android can play */
export async function samples(b64) {
  const x = (await new OfflineAudioContext(1, 1, 22050).decodeAudioData(bytes(b64).buffer)).getChannelData(0);
  return new Uint8Array(Int16Array.from(x, (v) => Math.max(-1, Math.min(1, v)) * 32767).buffer);
}
let clips;
/** the helper for text and sound. Without the speech it beeps; a device that takes no files at all still flashes and vibrates */
async function helper(d, sound) {
  await d.push(bytes(SAY_JAR), FILE + ".jar").catch(() => {});
  if (!sound) return;
  clips = clips || Promise.all([samples(VOICE_WARN), samples(VOICE_BLOCK)]);
  try { const [w, b] = await clips; await d.push(w, FILE + ".warn"); await d.push(b, FILE + ".block"); } catch (e) { clips = null; }
}
/** block: a level, 0 = only warn. o.sound: with the alarm */
export async function start(d, level, block = 0, o) {
  const token = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  await helper(d, o && o.sound);
  if (!/WATCH/.test((await d.sh(startCmd(level, token, block, o))).out)) { await d.sh(stopCmd).catch(() => {}); throw new Error("เครื่องไม่ยอมให้เฝ้าแบต"); }
}
export async function stop(d) { if (!/GONE/.test((await d.sh(stopCmd)).out)) throw new Error("เครื่องไม่ยอมให้หยุด"); }
/** warns right now, to see what it looks like. -> what the device accepted: { note, buzz, text, sound: "voice" | "beep" | "" } (the screen always wakes and flashes) */
export async function tryNow(d, sound) { await helper(d, sound); const m = (await d.sh(tryCmd(sound))).out.match(/TRIED (\w+) (\w+) (\w+) (\w+)/); if (!m) throw new Error("เครื่องไม่ตอบ"); return { note: m[1] === "ok", buzz: m[2] === "ok", text: m[3] === "ok", sound: m[4] === "no" ? "" : m[4] }; }
/** -> how many times the screen was put to sleep */
export async function tryBlock(d, s) { await helper(d); const m = (await d.sh(tryBlockCmd(s))).out.match(/SHUT (\d+)/); if (!m) throw new Error("เครื่องไม่ตอบ"); return +m[1]; }
export async function free(d) { if (!/FREED/.test((await d.sh(freeCmd())).out)) throw new Error("เครื่องนี้ไม่ได้เปิดโหมดห้ามใช้"); }
export const state = async (d) => readState((await d.sh(stateCmd)).out);
