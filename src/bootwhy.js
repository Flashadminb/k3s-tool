// Why was a device off the last time? Android writes it down itself (Android 9 and newer): who asked for the shutdown is kept
// through the power-off, and a device that simply lost its power (battery taken out) has nothing kept. Read only.
// Names: AOSP system/core/bootstat/bootstat.cpp. Pure functions: test/bootwhy-test.mjs
export const BOOT_CMD = ["sys.boot.reason.last", "sys.boot.reason", "ro.boot.bootreason", "persist.sys.boot.reason.history"].map((p) => "getprop " + p).join("; echo @@; ");
const KINDS = [
  ["hot", /^shutdown,.*thermal|^thermal/], ["low", /^shutdown,battery/], ["user", /^shutdown,userrequested/], ["off", /^shutdown/],
  ["re", /^reboot,userrequested/], ["pc", /^reboot,(adb|shell)/], ["mdm", /^reboot,deviceowner/], ["key", /^reboot,(longkey|by_key)/],
  ["hang", /^(kernel_panic|watchdog|reboot,(wdt|rescueparty))/], ["upd", /^(recovery|bootloader|reboot,(recovery|bootloader|ota|factory_reset))/],
  ["cut", /^(reboot,(powerloss|undervoltage)|cold|hard)/]];
const kindOf = (t) => (t ? (KINDS.find((k) => k[1].test(t)) || ["unk"])[0] : "");
export const BOOT = { user: "มีคนกดปิดเครื่อง", re: "มีคนกดรีสตาร์ต", low: "แบตหมด เครื่องดับเอง", hot: "เครื่องร้อนเกิน ดับเอง", off: "ถูกสั่งปิด (เครื่องไม่ได้จดว่าใครสั่ง)", pc: "สั่งรีสตาร์ตจากคอม",
  mdm: "ระบบบริษัทสั่งรีสตาร์ต", key: "กดปุ่มเปิดปิดค้างจนเครื่องรีเซ็ต", hang: "ระบบค้าง รีสตาร์ตเอง", upd: "รีสตาร์ตเพื่ออัปเดตหรือรีเซ็ต",
  cut: "ไม่มีบันทึกการปิด · น่าจะถอดแบตหรือไฟขาด", unk: "เครื่องไม่ได้บอกสาเหตุ", none: "เครื่องรุ่นนี้ไม่ได้จดไว้" };
/** out = the answer of BOOT_CMD → { k, raw, hist: [{ why, at }] }, or null when the link broke half way */
export function readBoot(out) {
  const p = String(out || "").split("@@"); if (p.length < 4) return null;
  const [last, sys, rom] = p.map((x) => x.trim().replace(/[^\w.,:-]+/g, " ").slice(0, 60)), a = kindOf(last), b = kindOf(sys);
  // "last" knows who asked for it; the other one only counts when "last" has nothing to say
  const k = (["", "cut", "unk"].includes(a) && !["", "cut", "unk"].includes(b) ? b : a || b) || "none";
  const hist = p[3].trim().split("\n").map((l) => /^([\w.,:-]+),(\d{9,11})$/.exec(l.trim())).filter(Boolean).map((m) => ({ why: m[1].slice(0, 40), at: m[2] * 1000 }));
  return { k, raw: [last, sys, rom].map((x) => x || "-").join(" | "), hist };
}
export const bootText = (r) => (r ? BOOT[r.k] : "");
// for a list of many devices: a colour (red = it lost its power or was forced, yellow = switched off or empty, blue = a restart, grey = not known) and a few words
const SHORT = { user: ["warn", "กดปิด"], low: ["warn", "แบตหมด"], off: ["warn", "ถูกสั่งปิด"], re: ["re", "กดรีสตาร์ต"], pc: ["re", "รีสตาร์ตจากคอม"], mdm: ["re", "บริษัทสั่งรีสตาร์ต"], upd: ["re", "อัปเดต/รีเซ็ต"],
  key: ["bad", "กดปุ่มค้าง"], cut: ["bad", "น่าจะถอดแบต/ไฟขาด"], hang: ["bad", "ระบบค้าง"], hot: ["bad", "ร้อนเกิน"] };
export const bootTone = (r) => (r && SHORT[r.k] ? SHORT[r.k][0] : "mut"), bootShort = (r) => (r && SHORT[r.k] ? SHORT[r.k][1] : "");
