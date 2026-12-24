// Camera of a device, seen through the live screen, to look for a device nobody can find (owner's order 2026-12-24).
// Agreed: only the owner; the device always vibrates and shows a message; who opened it is written down, never a picture;
// it closes by itself after a minute. That minute is counted on the device, so the camera also closes when this computer is gone.
const q = (s) => "'" + String(s).replace(/'/g, "'\\''") + "'", wait = (ms) => new Promise((r) => setTimeout(r, ms));
export const CAM_MS = 60000, SIDE = { back: "กล้องหลัง", front: "กล้องหน้า" };
const FILE = "/data/local/tmp/idata-cam", SHOOT = "android.media.action.STILL_IMAGE_CAMERA", TICKS = CAM_MS / 2000 + 1;
const NOTE_ON = "📷 ฮับเปิดกล้องเพื่อหาเครื่อง · ปิดเองใน 1 นาที", NOTE_OFF = "ปิดกล้องแล้ว (ฮับเปิดเพื่อหาเครื่อง)";
const note = (t) => `cmd notification post -S bigtext -t ${q("IDATA TOOLS · ฮับ")} idata-cam ${q(t)}`;
// an app that is not known by name is left with the Home key: a camera app gives the camera back when it leaves the screen
const shut = (pkg) => (/^[\w.]+$/.test(pkg || "") ? "am force-stop " + pkg : "input keyevent 3");
const hold = (k, token) => `echo "${k} ${token}" > ${FILE}.n && mv ${FILE}.n ${FILE}`;

/** the watchman left on the device: closes the camera `ticks` x 2 s after the last "keep open"; ends quietly when the file is gone or belongs to a newer one */
export const guard = (token, pkg, ticks = TICKS) => `n=0; l=; echo ${token} > ${FILE}.on; while read k t < ${FILE} && [ "$t" = ${token} ]; do [ "$k" = "$l" ] || { l=$k; n=0; }; [ $n -ge ${ticks} ] && { rm -f ${FILE} ${FILE}.on; ${shut(pkg)}; ${note(NOTE_OFF)}; break; }; sleep 2; n=$((n+1)); done`;
/** starts the watchman and answers GUARD only when it really runs */
export const guardUp = (token, pkg, ticks) => `rm -f ${FILE}.on; ${hold(1, token)}; S=$(command -v setsid || command -v nohup); $S sh -c ${q(guard(token, pkg, ticks))} </dev/null >/dev/null 2>&1 & i=0; while [ $i -lt 12 ]; do [ "$(cat ${FILE}.on 2>/dev/null)" = ${token} ] && { echo GUARD; break; }; sleep 0.2 2>/dev/null || sleep 1; i=$((i+1)); done`;

/** what `dumpsys media.camera` (Android 6 to 13) and `pm list features` say: how many cameras, which way each looks, which one is open and by whom */
export function readCams(out) {
  const r = { n: -1, face: {}, open: "", by: "", feat: [] }; let id = "";
  for (const l of String(out || "").split("\n")) {
    let m;
    if ((m = l.match(/Number of camera devices: (\d+)/))) r.n = +m[1];
    else if ((m = l.match(/Camera HAL device \S*\/(\d+) /) || l.match(/Camera (\d+) static information/) || l.match(/Camera device (\d+) dynamic/))) id = m[1];
    else if ((m = l.match(/Facing: *(back|front)/i))) { if (id) r.face[id] = m[1].toLowerCase(); }
    else if ((m = l.match(/Device (\d+)? ?is open/))) r.open = m[1] || id || "0";
    else if ((m = l.match(/Client package: *([\w.]+)/i))) r.by = m[1];
    else if ((m = l.match(/feature:android\.hardware\.camera(\.front)?\s*$/))) r.feat.push(m[1] ? "front" : "back");
  }
  return r;
}
/** has it a camera on that side? null = the device does not say, so it may be tried */
export const hasCam = (r, side) => { const f = Object.values(r.face); return f.length ? f.includes(side) : r.n === 0 ? false : r.feat.length ? r.feat.includes(side) : null; };
const faceOf = (r) => r.face[r.open] || (r.open === "0" ? "back" : r.open === "1" ? "front" : "");
const DUMP = "dumpsys media.camera 2>/dev/null | grep -E 'Number of camera devices|^== Camera |static information|Facing:|is open|Client package'";
export const lookCams = async (d, feat) => readCams((await d.sh(DUMP + (feat ? "; pm list features 2>/dev/null | grep hardware.camera" : "") + "; true")).out);

/** which app takes the picture: { pkg, comp }, {} = not known (Android 6), null = there is none */
export function pickApp(out) {
  const [one = "", all = ""] = String(out || "").split("==="), act = (t) => (t.match(/^\s*[\w.]+\/[\w.$]+\s*$/gm) || []).map((x) => x.trim()), as = (c) => ({ pkg: c.split("/")[0], comp: c });
  const a = act(one).pop(); if (a && !/ResolverActivity/.test(a)) return as(a);
  const l = act(all).filter((x) => !/ResolverActivity/.test(x)); if (l.length) return as(l.find((x) => /camera/i.test(x)) || l[0]);
  return /No activit/i.test(one + all) ? null : {};
}
/** the button in the camera app that changes sides (not the one that changes to video) */
export const pickSwitch = (nodes) => nodes.find((n) => { const t = `${n.id.split("/").pop()} ${n.desc} ${n.text}`; return n.w > 0 && !/video|mode|วิดีโอ|โหมด/i.test(t) && /camera[ _-]?(switch|toggle|flip|facing|picker)|(switch|toggle|flip|change|rotate)\w*[ _-](\w+[ _-]){0,3}(camera|lens|facing)|(สลับ|เปลี่ยน).*กล้อง|(front|back|rear)[ _-](facing[ _-])?camera/i.test(t); }) || null;

export async function closeCam(d, c) { await d.sh(`rm -f ${FILE} ${FILE}.on; ${shut(c.pkg)}; ${note(NOTE_OFF)} >/dev/null 2>&1; true`); }
/** one more minute; false = it had closed already */
export async function keepCam(d, c) { return /KEPT/.test((await d.sh(`read k t < ${FILE} && [ "$t" = ${c.token} ] && ${hold(++c.k, c.token)} && echo KEPT`)).out); }

/**
 * Tells the people around the device, starts the watchman, opens the camera and checks which one really is open.
 * o: signal(d) = screen flashes (for a device that cannot show a message), screen(d) = what is on it, alive() = the window is still open
 * -> { c, side, say } · null when the window was closed meanwhile (the camera is closed again)
 */
export async function openCam(d, side, o) {
  const front = side === "front", c = { token: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), pkg: "", k: 1 };
  const t = await d.sh(`input keyevent 224; wm dismiss-keyguard >/dev/null 2>&1; (cmd vibrator vibrate 1500 idata 2>/dev/null || cmd vibrator_manager synced oneshot 1500 2>/dev/null) >/dev/null 2>&1; ${note(NOTE_ON)} 2>&1; echo "__NOTE:$?"`);
  const told = /__NOTE:0/.test(t.out) && !/unknown|usage|not found|error/i.test(t.out);
  if (!told) await o.signal(d);      // never without a sign: when this fails too, the camera stays closed
  const a = pickApp((await d.sh(`cmd package resolve-activity --brief -a ${SHOOT} 2>/dev/null; echo ===; cmd package query-activities --brief -a ${SHOOT} 2>/dev/null; true`)).out);
  if (!a) throw new Error("เครื่องนี้ไม่มีแอปกล้อง หรือถูกปิดไว้");
  c.pkg = a.pkg || "";
  if (!o.alive()) return null;
  try {
    if (!/GUARD/.test((await d.sh(guardUp(c.token, c.pkg))).out)) throw new Error("ตั้งเวลาปิดกล้องในเครื่องไม่ได้ เลยไม่เปิดกล้อง");
    const s = await d.sh(`am start -S -a ${SHOOT} ${a.comp ? "-n " + q(a.comp) : ""} --ei android.intent.extras.CAMERA_FACING ${front ? 1 : 0} --ei android.intent.extras.LENS_FACING_FRONT ${front ? 1 : 0} --ez android.intent.extra.USE_FRONT_CAMERA ${front} 2>&1`);
    if (s.code || /Error|Exception|unable to resolve/i.test(s.out)) throw new Error("เครื่องไม่ยอมเปิดแอปกล้อง");
    let r = await see(d, c, o.alive);
    if (r && r.open && faceOf(r) && faceOf(r) !== side && hasCam(r, side) !== false) {
      const b = pickSwitch(await o.screen(d).catch(() => []));
      if (b && o.alive()) { await d.sh(`input tap ${b.x} ${b.y}`); await wait(1200); r = await see(d, c, o.alive); }
    }
    if (!o.alive()) { await closeCam(d, c); return null; }
    if (!c.pkg && r.by) c.pkg = r.by;
    const now = r.open ? faceOf(r) : "", sign = told ? "" : " · รุ่นนี้ขึ้นข้อความไม่ได้ จอกะพริบบอกแทน";
    if (!r.open && r.n >= 0) return { c, side: "", say: "เปิดแอปกล้องแล้ว แต่กล้องยังไม่ทำงาน ดูที่ภาพ อาจมีหน้าต่างให้กดอนุญาต" + sign };
    if (now && now !== side) return { c, side: now, say: `ได้${SIDE[now]} เว็บสลับให้ไม่ได้ ลองแตะปุ่มสลับกล้องในภาพ` + sign };
    return { c, side: now || side, say: (now ? "" : "เครื่องนี้ไม่บอกว่าเป็นกล้องไหน ดูที่ภาพ") + sign };
  } catch (e) { if (!d.closed) await closeCam(d, c).catch(() => {}); throw e; }
}
async function see(d, c, alive) {
  let r = readCams("");
  for (let i = 0; i < 8 && alive(); i++) { await wait(600); r = await lookCams(d); if (r.n < 0 && !r.open) { if (i > 1) break; } else if (r.open && (!c.pkg || !r.by || r.by === c.pkg)) return r; else r.open = ""; }
  return r;
}
