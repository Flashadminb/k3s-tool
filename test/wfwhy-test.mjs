// why a device cannot be reached over Wi-Fi: "restarted, needs the cable" and "off or out of the Wi-Fi" must not be mixed up
import { whyKind, WHY, SAY } from "../src/wfwhy.js";
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL: " + m); } };
const e = (message, x) => Object.assign(new Error(message), x), at = (ms) => whyKind(e("NO_BRIDGE", { far: true, ms }));
// times from the hub's own log files (Windows): devices that had just restarted, and devices that were switched off
ok([2132, 2292, 2477, 2844, 3126, 3326, 4020, 4207].every((ms) => at(ms) === "shut"), "said no within 2 - 4.5 s: the wireless port is closed");
ok([6006, 6009, 6014, 6376, 7500, 10500].every((ms) => at(ms) === "away"), "no answer at all for 6 s: off, or not in the Wi-Fi");
ok(at(3) === "shut", "a computer that hears the no at once");
ok(whyKind(e("NO_BRIDGE")) === "hub" && whyKind(e("NO_BRIDGE", { ms: 2000 })) === "hub", "the program on this computer does not answer: says nothing about the device");
ok(whyKind(e("TIMEOUT")) === "mute" && whyKind(e("UNPLUGGED")) === "mute" && whyKind(e("NEEDS_ALLOW")) === "deny" && whyKind(e("OTHER")) === "" && whyKind(null) === "", "the other answers");
ok(!/Wi-Fi/.test(WHY.shut + SAY.shut) && /เสียบสาย/.test(WHY.shut) && /เสียบสาย/.test(SAY.shut) && !/เสียบสาย/.test(WHY.away + SAY.away), "only a closed port asks for the cable, and does not blame the Wi-Fi");
console.log(`wfwhy: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
