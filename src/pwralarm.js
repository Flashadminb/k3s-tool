// Alarm while the power button is held down (owner's order 2026-12-30, a try-out). Nothing is installed: a small watchman (shell) is left on
// the device over the cable or Wi-Fi and needs no computer afterwards. It reads the buttons only (/dev/input, what Android lets the shell read).
//   held down for the chosen time: a siren and English speech at full volume, a text on top of the screen, vibration
//   it goes on after the button is let go, for 3 rounds (about 13 seconds) or until the volume-down button, though never less than 3 seconds
// After every hold of the button it also looks for 45 seconds whether Android begins to switch off (the menu opens by holding the button): it writes
// down "S0" = power off, "S1" = restart, chosen in the menu. That is the exact time, and a connected page hears it before the link dies.
// It cannot stop the device from going off: holding the button long enough is the hardware's own doing. A restart ends the watchman,
// and so does the restart of Android's own ADB service, which happens when the device is added to the wireless page (seen on Android 12, emulated).
// The time of every alarm is written on the device and is still there after a restart, also when the watchman is stopped; the page follows that
// list while it is connected (src/pwrlive.js): the card blinks, the sound can be stopped or made softer from there, the history gets the time.
// No flashing here, unlike the low battery: a device that goes off in the middle of it would come back with a dark screen.
import { SAY_JAR } from "./sayjar.js";
import { VOICE_POWER } from "./voicepwr.js";
import { bytes, samples } from "./battwarn.js";
const q = (s) => "'" + String(s).replace(/'/g, "'\\''") + "'";
const FILE = "/data/local/tmp/idata-pwr";
// Android's own menu comes after half a second: someone who uses it lets go soon after, so a longer time only catches who holds on
// Below half a second is the owner's wish (2026-12-30): an ordinary press to switch the screen on or off takes 0.1 to 0.3 seconds, so it sounds too.
export const SECS = [0.1, 0.15, 0.2, 0.3, 0.4, 0.5, 1, 2, 3], DEF = 1, ROUNDS = 3, QUICK = 0.5;
/** how loud, in % */
export const VOLS = [[100, "ดังสุด"], [40, "กลาง"], [15, "เบา"]];
const EARLY = 0.3;      // the program that sounds takes about a second to get ready, so it begins before the time is up

/** the devices the buttons come from: [{ dev, power, down }] from `getevent -lp`. A touch screen that also knows a power key is left out: every touch would wake the watchman */
export function keyDevs(out) {
  return String(out || "").split(/(?=add device)/).map((b) => ({ dev: (b.match(/^add device \d+:\s*(\/dev\/input\/event\d+)\s*$/m) || [])[1], power: /\bKEY_POWER\b/.test(b), down: /\bKEY_VOLUMEDOWN\b/.test(b), touch: /ABS_MT_POSITION_X/.test(b) }))
    .filter((x) => x.dev && !x.touch && (x.power || x.down)).map(({ dev, power, down }) => ({ dev, power, down }));
}

const say = (rounds, ring) => `CLASSPATH=${FILE}.jar app_process / Say "$T" ${rounds * 4} ${rounds} ${FILE}.snd ${ring} </dev/null >${FILE}.say 2>&1`;
const text = (down) => `T=${q("⛔ ห้ามปิดเครื่อง! ปล่อยปุ่มพาวเวอร์" + (down ? " · กดปุ่มลดเสียงเพื่อปิดเสียง" : ""))}`;
const BUZZ = "{ cmd vibrator vibrate 1500 idata || cmd vibrator_manager synced oneshot 1500; } </dev/null >/dev/null 2>&1";

/**
 * The watchman. .down holds the number of the press while the button is down. .ring.N belongs to the sound of press N: empty = get ready,
 * filled = sound, gone = stop (Say.java). A record from the buttons is 24 bytes (16 on 32-bit): time, type, code, value. They are
 * taken one by one (dd waits for a full block, so a bigger one never comes). A button that repeats itself 30 times a second is faster than
 * that, so at a repeat (value 2) and at a letting go, which may be an old one, the button itself is asked whether it is down (seen on Android 12, emulated).
 */
export const watcher = (token, secs, devs, wide, vol = 100) => { const early = Math.min(EARLY, secs), rest = +(secs - early).toFixed(2);
const [t, c, v] = wide ? [9, 10, 11] : [5, 6, 7], down = devs.some((d) => d.down); return `${text(down)}; F=${FILE}
nap() { sleep $1 2>/dev/null || sleep $2; }
held() { x=; read x < $F.down; [ "$x" = $1 ]; } 2>/dev/null
hold() { nap ${early} ${rest ? 0 : 1}; held $1 || return; r=$F.ring.$1; : > $r; ${say(ROUNDS, "$r")} &${rest ? ` nap ${rest} ${Math.max(1, Math.round(secs))}` : ""}
if held $1 && [ -f $r ]; then echo "go ${vol}" > $r; echo "$(date +%s) P" >> $F.log; input keyevent 224 </dev/null >/dev/null 2>&1 & ${BUZZ} & sync; wait; echo "$(date +%s) Q" >> $F.log; else rm -f $r; wait; fi; rm -f $r; }
gone() { nap 0.4 1; held $1 || return; echo $1 > $F.off; i=0; while [ $i -lt 45 ]; do x=; read x < $F.off; [ "$x" = $1 ] || return; k=; case "$(getprop sys.shutdown.requested)" in 0*) k=S0;; 1*) k=S1;; esac
[ -n "$k" ] && { echo "$(date +%s) $k" >> $F.log; rm -f $F.off; sync; return; }; sleep 1; i=$((i+1)); done; rm -f $F.off; } 2>/dev/null
quiet() { for r in $F.ring.*; do [ -s "$r" ] || rm -f "$r"; done; }
pressed() { for i in ${devs.filter((d) => d.power).map((d) => d.dev).join(" ")}; do getevent -lp $i 2>/dev/null | grep -q 'KEY_POWER[*]' && return 0; done; return 1; }
loud() { for r in $F.ring.*; do [ -s "$r" ] && return 0; done; return 1; }
{ p=; ${devs.map((d) => `cat ${d.dev} & p="$p $!"; `).join("")}echo "${token} ${secs} ${vol} $p" > $F.on; wait; } | { n=0; while :; do
set -- $(dd bs=${wide ? 24 : 16} count=1 2>/dev/null | od -An -v -tu2); [ $# -ge ${v} ] || break
case "$${t < 10 ? t : `{${t}}`} \${${c}} \${${v}}" in
"1 116 1") loud || { n=$((n+1)); echo $n > $F.down; hold $n </dev/null & gone $n </dev/null & };;
"1 114 1") rm -f $F.ring.*;;
"1 116 0"|"1 116 2") [ ! -f $F.down ] || pressed || { rm -f $F.down; quiet; };;
esac; done; }`; };

// .on: token, seconds, how loud, the numbers of the readers. Without them the watchman ends by itself. Only a process that really reads the buttons is ended: after a restart the number may belong to something else
const MINE = `grep -q dev/input /proc/$p/cmdline 2>/dev/null`;
const END = `if read t s o l < ${FILE}.on; then for p in $l; do ${MINE} && kill $p; done; fi 2>/dev/null; rm -f ${FILE}.on ${FILE}.off ${FILE}.down ${FILE}.ring.* ${FILE}.say`;
/** starts it (instead of an older one) and answers WATCH only when it really runs */
export const startCmd = (token, secs, devs, wide, vol = 100) => `${END}; [ -f ${FILE}.log ] && tail -n 60 ${FILE}.log > ${FILE}.say && cat ${FILE}.say > ${FILE}.log; S=$(command -v setsid || command -v nohup); $S sh -c ${q(watcher(token, secs, devs, wide, vol))} </dev/null >/dev/null 2>&1 & i=0; while [ $i -lt 12 ]; do read t s o l < ${FILE}.on 2>/dev/null && [ "$t" = ${token} ] && break; sleep 0.2 2>/dev/null || sleep 1; i=$((i+1)); done; sleep 0.3 2>/dev/null || sleep 1; ${stateCmd()}`;
export const stopCmd = `${END}; rm -f ${FILE}.jar ${FILE}.snd; [ -f ${FILE}.on ] && echo LEFT || echo GONE`;
/** one round right now, without holding anything */
export const tryCmd = (down, vol = 100) => `${text(down)}; echo "go ${vol}" > ${FILE}.ring.0; ${BUZZ} & input keyevent 224; ${say(1, FILE + ".ring.0")}; rm -f ${FILE}.ring.0; j=no; grep -q SAID ${FILE}.say && j=ok; k=no; grep -q RANG ${FILE}.say && k=beep; grep -q SPOKE ${FILE}.say && k=voice; echo "TRIED $j $k"`;
/** PWR ON|OFF|DEAD seconds, how many alarms, the time of the last one (by the device's own clock), how loud. .log: "time P" = the alarm began, "time Q" = it is quiet again */
export function stateCmd() { return `t=; s=; o=; l=; read t s o l < ${FILE}.on 2>/dev/null; k=OFF; [ -n "$t" ] && { k=ON; for p in $l; do ${MINE} || k=DEAD; done; }; n=0; e=0; if [ -f ${FILE}.log ]; then while read x y; do case "$x$y" in *[!0-9P]*|P|"") ;; *) n=$((n+1)); e=$x;; esac; done < ${FILE}.log; fi; echo "PWR $k \${s:-0} $n $e \${o:-0}"`; }
/** for a page that stays connected: the state, the list so far, LIVE, then every new line as it is written (and the last few once more: nothing is missed in between; "-n 0" gives the whole list on Android 12). Ends by itself when nothing is on, and when the page is gone: Android 12 ends the shell itself then (so tail has to be that shell), others only close its input */
export const followCmd = () => `${stateCmd()}; [ -f ${FILE}.log ] || : >> ${FILE}.log; cat ${FILE}.log; echo LIVE; [ $k = ON ] && { exec 3<&0; { cat <&3; grep -q tail /proc/$$/cmdline && kill $$; } >/dev/null 2>&1 & exec tail -n 3 -f ${FILE}.log; }`;
// written beside it and moved over it: an empty file for a moment would be taken away by the letting go of the button (quiet), and the alarm would end
const SET = `> ${FILE}.set; mv -f ${FILE}.set $r`, RINGS = `for r in ${FILE}.ring.*; do [ -s "$r" ] || continue`;
export const hushCmd = `${RINGS}; echo stop ${SET}; echo DONE; done`;
/** one step softer, only for the alarm that sounds now */
export const softCmd = `${RINGS}; read g v < $r; [ "\${v:-100}" -gt 40 ] && v=40 || v=15; echo "go $v" ${SET}; echo DONE; done`;
/** a line of the list -> { at, on } or null · off = "user" / "re": switched off / restarted from the menu */
export function readLine(l) { const m = String(l).match(/^(\d{9,11}) ([PQ]|S[01])\s*$/); return m ? { at: +m[1] * 1000, on: m[2] === "P", ...(m[2] === "S0" ? { off: "user" } : m[2] === "S1" ? { off: "re" } : {}) } : null; }

/** { k: "on" | "off" | "dead", secs, n: alarms so far, at: the last one (ms) or 0, vol } · null = no answer */
export function readState(out) { const m = String(out || "").match(/PWR (ON|OFF|DEAD) ([\d.]+) (\d+) (\d+) (\d+)/); return m ? { k: m[1].toLowerCase(), secs: +m[2], n: +m[3], at: +m[4] * 1000, vol: +m[5] } : null; }
export const when = (ms) => { const d = new Date(ms), z = (n) => String(n).padStart(2, "0"); return `${d.getDate()}/${d.getMonth() + 1} ${z(d.getHours())}:${z(d.getMinutes())}`; };
export const stateText = (s) => (!s ? "อ่านสถานะไม่ได้" : (s.k === "off" ? "⚪ ยังไม่ได้เปิด" : s.k === "dead" ? "⚠️ หยุดแล้ว (เครื่องรีสตาร์ต หรือเพิ่งเพิ่มเข้าไร้สาย) เปิดใหม่ได้เลย" : `🟢 กดค้าง ${s.secs} วิ เสียง${(VOLS.find((v) => v[0] === s.vol) || VOLS[0])[1]}`) + (s.n ? ` · มีคนกดค้าง ${s.n} ครั้ง ล่าสุด ${when(s.at)}` : ""));

let clip;
/** the program that sounds has to arrive; without the speech it beeps */
async function helper(d) {
  await d.push(bytes(SAY_JAR), FILE + ".jar");
  clip = clip || samples(VOICE_POWER);
  try { await d.push(await clip, FILE + ".snd"); } catch (e) { clip = null; }
}
const buttons = async (d) => keyDevs((await d.sh("getevent -lp 2>/dev/null")).out);
const cleanVol = (v) => (VOLS.some((x) => x[0] === +v) ? +v : VOLS[0][0]);
export async function start(d, secs, vol) {
  const devs = await buttons(d);
  if (!devs.some((x) => x.power)) throw new Error("อ่านปุ่มพาวเวอร์ของรุ่นนี้ไม่ได้");
  const wide = /64/.test((await d.sh("getprop ro.product.cpu.abi")).out), token = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  await helper(d);
  const s = readState((await d.sh(startCmd(token, SECS.includes(+secs) ? +secs : DEF, devs, wide, cleanVol(vol)))).out);
  if (!s || s.k !== "on") { await d.sh(END).catch(() => {}); throw new Error("เครื่องไม่ยอมให้เฝ้าปุ่มพาวเวอร์"); }
}
export async function stop(d) { if (!/GONE/.test((await d.sh(stopCmd)).out)) throw new Error("เครื่องไม่ยอมให้หยุด"); }
/** -> { text: shown on top of the screen, sound: "voice" | "beep" | "" } */
export async function tryNow(d, vol) { const devs = await buttons(d); await helper(d); const m = (await d.sh(tryCmd(devs.some((x) => x.down), cleanVol(vol)))).out.match(/TRIED (\w+) (\w+)/); if (!m) throw new Error("เครื่องไม่ตอบ"); return { text: m[1] === "ok", sound: m[2] === "no" ? "" : m[2] }; }
/** while it sounds: quiet at once · a step softer. false = nothing sounds any more */
export const hush = async (d) => /DONE/.test((await d.sh(hushCmd)).out);
export const soften = async (d) => /DONE/.test((await d.sh(softCmd)).out);
export const state = async (d) => readState((await d.sh(stateCmd())).out);
