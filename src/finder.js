// Find mode: an iData device takes the place of the phone (docs/ideas/find-mode.md). The finder app (/f/app.apk) is put on a
// device that is connected to this page, the usual way, and opened on the running search; afterwards it is taken off again
// and Bluetooth goes back to what it was. When the device or the company's system refuses the app, that is said and left so.
import { btSet, numOf } from "./beacon.js";
/** goes up when the app itself changes in a way that matters: a device with an older one is offered the new one */
export const APP = 3;
export const PKG = "th.flashbpl.idatafind";
const TMP = "/data/local/tmp/idata-find.apk", TOK = /^[\w-]{22}$/;
export const openCmd = (tok) => { if (!TOK.test(tok)) throw new Error("ลิงก์ไม่ถูกต้อง"); return `input keyevent KEYCODE_WAKEUP; am start -a android.intent.action.VIEW -d 'idatafind://f/${tok}' -n ${PKG}/.MainActivity 2>&1`; };
/** -g = the permissions the app asks for are given with it; a device that does not know that gets the plain way and asks on its screen */
export const putCmd = `R=$(pm install -r -g ${TMP} 2>&1); case "$R" in *Success*) ;; *) R=$(pm install -r ${TMP} 2>&1);; esac; rm -f ${TMP}; echo "$R"`;
async function apk() {
  const r = await fetch("/f/app.apk", { cache: "no-store" }), b = r.ok ? await r.blob() : null;
  if (!b || b.size < 5000 || /html/.test(b.type)) throw new Error("ยังไม่มีไฟล์แอปบนเว็บ ลองใหม่ภายหลัง");
  return new File([b], "idata-find.apk", { type: "application/vnd.android.package-archive" });
}
/** puts the app on · returns true when Bluetooth was off and has been switched on for it */
export async function putFinder(d, say) {
  say("กำลังโหลดแอป ..."); const f = await apk();
  await d.push(f, TMP, (p) => say(`ส่งแอปเข้าเครื่อง ${Math.round(p * 100)}%`));
  say("กำลังติดตั้ง ..."); const out = (await d.sh(putCmd)).out.trim();
  if (!/Success/i.test(out)) throw new Error("เครื่องไม่ยอมให้ลงแอป ถ้าเป็นระบบบริษัทให้ถาม Flash IT (" + out.slice(0, 120) + ")");
  say("กำลังเปิดบลูทูธ ..."); let was = true;
  try { was = (await numOf(d)).on; if (!was) await btSet(d, true); } catch (e) { /* the app says it when Bluetooth is off */ }
  return !was;
}
/** opens this search on the device · false = the app is not there any more */
export async function openFinder(d, tok) { const r = await d.sh(openCmd(tok)); return !/Error|does not exist/i.test(r.out + (r.err || "")); }
export async function dropFinder(d, btOff) {
  const r = await d.sh(`am force-stop ${PKG} 2>/dev/null; pm uninstall ${PKG} 2>&1`), gone = /Success|not installed|Unknown package|DELETE_FAILED_INTERNAL_ERROR/i.test(r.out);
  if (!gone) throw new Error(r.out.trim().slice(0, 120) || "ถอนไม่ได้");
  if (btOff) await btSet(d, false).catch(() => {});
}
