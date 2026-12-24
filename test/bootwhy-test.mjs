// what a device wrote down about its last shutdown, in the words Android uses (AOSP bootstat)
import { BOOT_CMD, readBoot, bootText, BOOT } from "../src/bootwhy.js";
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
ok(/น่าจะ/.test(BOOT.cut) && !/น่าจะ/.test(BOOT.user + BOOT.low) && !/;\s*(set|rm|reboot)/.test(BOOT_CMD) && BOOT_CMD.split("getprop ").length === 5, "a guess is called a guess, and the question only reads");
console.log(`bootwhy: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
