// Why a device cannot be reached over Wi-Fi, in words that say what to do (the wireless page, its log and the log file).
// The bridge only says "not reached"; the time it took tells the two cases apart. Measured in the logs of 23-25 Dec 2026:
//  - switched off, no battery or out of the Wi-Fi: nobody answers, the bridge gives up after its 6 s
//  - on and in the Wi-Fi, but the wireless port is closed (it closes by itself when the device restarts): the device says no.
//    Windows asks three times before it believes that, so it takes 2 - 4.5 s, not an instant. Until 2026-12-25 only "under 1.5 s" counted, so
//    every restarted device was called "check the Wi-Fi"
export const SHUT_MS = 5000;
/** e: the error of openDirect (far: the bridge itself said "not reached", ms: how long that took) -> shut / away / hub / mute / deny / "" = something else */
export function whyKind(e) {
  const m = String((e && e.message) || "");
  if (m === "NEEDS_ALLOW") return "deny";
  if (m === "NO_BRIDGE") return !e.far ? "hub" : e.ms < SHUT_MS ? "shut" : "away";
  return m === "TIMEOUT" || m === "UNPLUGGED" ? "mute" : "";
}
/** in the list, under the state (short) */
export const WHY = {
  shut: "มักเกิดหลังปิดเปิดเครื่องหรือถอดแบต · เสียบสายเพิ่มใหม่ 1 ครั้ง",
  away: "ติดต่อไม่ได้เลย · เครื่องปิดอยู่ แบตหมด หรือ Wi-Fi หลุด",
  hub: "ตัวกลางบนคอมนี้ไม่ตอบ",
  mute: "เจอเครื่องแต่ไม่ตอบ"
};
/** in the log and as the answer to "try now" */
export const SAY = {
  shut: "โหมดไร้สายที่เครื่องปิดอยู่ (มักเกิดหลังปิดเปิดเครื่องหรือถอดแบต) · เสียบสายเพิ่มใหม่ที่ ＋ เพิ่มเครื่อง",
  away: "ติดต่อไม่ได้เลย (เครื่องปิดอยู่ แบตหมด Wi-Fi หลุด หรือ IP เปลี่ยน)",
  hub: "ตัวกลางบนคอมนี้ไม่ตอบ",
  mute: "เจอเครื่องแต่เครื่องไม่ตอบ (อาจมีคอมอื่นใช้อยู่ รุ่น 95W ต่อได้ทีละคอม)"
};
