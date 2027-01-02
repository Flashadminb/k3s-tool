// what a device wrote down about its last shutdown, in the words Android uses (AOSP bootstat)
import { BOOT_CMD, readBoot, bootText, bootTone, bootShort, BOOT } from "../src/bootwhy.js";
import { offWhy } from "../src/offwhy.js";
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL: " + m); } };
const k = (last, sys = "", rom = "", hist = "") => readBoot([last, sys, rom, hist].join("\n@@\n") + "\n").k;
ok(k("shutdown,userrequested", "cold,powerkey", "power_key") === "user", "switched off by hand, then on with the key");
ok(k("shutdown,battery", "cold,charger", "usb") === "low" && k("shutdown,thermal,battery", "cold") === "hot" && k("shutdown,thermal") === "hot", "battery empty, too hot");
ok(k("reboot,userrequested", "reboot") === "re" && k("reboot,adb") === "pc" && k("reboot,shell") === "pc" && k("reboot,deviceowner") === "mdm", "restarted: by hand, by the computer, by the company's system");
ok(["cold,powerkey", "cold", "hard,hw_reset", "reboot,powerloss", "reboot,undervoltage"].every((x) => k(x, x) === "cut"), "nothing kept about a shutdown: the power was gone");
ok(k("kernel_panic,oops", "kernel_panic,oops") === "hang" && k("watchdog", "watchdog") === "hang" && k("reboot,longkey", "reboot,longkey") === "key", "hung up, key held down");
ok(k("cold", "shutdown,battery") === "low" && k("", "shutdown,userrequested") === "user" && k("", "cold,powerkey") === "cut", "Android 9 has only the second one");
ok(k("reboot", "reboot") === "unk" && k("warm", "warm") === "unk" && k("shutdown", "cold") === "off", "says too little: no guess");
ok(k("", "", "") === "none" && readBoot("") === null && readBoot("cold\n@@\ncold") === null && bootText(null) === "", "an old device, and a link that broke half way");
{ const r = readBoot("cold\n@@\ncold\n@@\n\n@@\ncold,powerkey,1766600000\nreboot,userrequested,1766500000\nrubbish\n");
  ok(r.hist.length === 2 && r.hist[0].why === "cold,powerkey" && r.hist[0].at === 1766600000000 && r.raw === "cold | cold | -", "the last starts with their times"); }
ok(Object.keys(BOOT).every((k) => (["unk", "none"].includes(k) ? bootTone({ k }) === "mut" && !bootShort({ k }) : ["bad", "warn", "re"].includes(bootTone({ k })) && bootShort({ k }))) && /น่าจะ/.test(bootShort({ k: "cut" })), "every reason has its colour and its few words; not known stays grey");
ok(/น่าจะ/.test(BOOT.cut) && !/น่าจะ/.test(BOOT.user + BOOT.low) && !/;\s*(set|rm|reboot)/.test(BOOT_CMD) && BOOT_CMD.split("getprop ").length === 5, "a guess is called a guess, and the question only reads");
{ // the history: switched off, or only the network? (newest first, minutes after the drop)
  const M = 60000, T = 1e12, why = (...e) => { const l = [[0, "down"], ...e].map(([m, k, r]) => ({ at: T + m * M, k, v: r ? { r } : {} })).sort((a, b) => b.at - a.at); return offWhy(l, l.findIndex((x) => x.at === T && x.k === "down"), true, T + 999 * M); }, t = (...e) => (why(...e) || { t: "" }).t;
  ok(why([5, "up"]).k === "net" && /เครื่องไม่ได้ดับ/.test(t([5, "up"])), "back without a start in between: only the network");
  ok(offWhy([{ at: T + M, k: "up", v: {} }, { at: T, k: "down", v: {} }], 1, false, T + 99 * M) === null && offWhy([{ at: T + M, k: "up", v: {} }, { at: T, k: "down", v: {} }], 1, true, T + 2 * M) === null && why() === null, "nothing is claimed when its starts are not known, too early, or while it is still gone");
  ok(t([5, "up"], [4, "boot"]).includes("ไม่รู้ว่าเพราะอะไร") && t([300, "up"], [299, "boot"], [299, "why", "user"]) === "เครื่องดับ · " + BOOT.user && t([1, "why", "key"], [-0.2, "pwr"]) === "เครื่องดับ · " + BOOT.key && why([1, "why", "key"], [-0.2, "pwr"]).sec === 12, "with a start: what Android said, also hours later");
  ok(t([-0.1, "shut", "user"]) === "ถูกปิดเครื่อง (สั่งจากเมนู)" && t([-0.1, "shut", "re"], [2, "up"]).includes("รีสตาร์ต") && /กดปุ่มปิดเครื่อง 12 วินาที/.test(t([-0.2, "pwr"])), "known from the device before it was gone");
  ok(why([300, "why", "re"]) === null && why([5, "up"], [60, "why", "user"]).k === "net" && why([30, "down"], [40, "why", "cut"]) === null, "a restart hours later, or a later drop, does not explain this one"); }
console.log(`bootwhy: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
