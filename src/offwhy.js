// The history of a device in plain words: did it drop because it was switched off, or only because the network broke?
// Put together from what is in the list already: "shut" = the device noted that its menu was used (src/pwralarm.js), "why" = what Android
// said when it was back on (src/bootwhy.js, its time = when it was on again), "pwr" = the power button was held. Pure: test/bootwhy-test.mjs
import { BOOT, bootTone } from "./bootwhy.js";
const MIN = 60000, NEAR = 3 * MIN, SURE = 10 * MIN;
// these come back by themselves, so the device is on again within minutes: a drop long before was something else
const FAST = ["re", "pc", "mdm", "key", "hang", "upd"];
export const MENU = { user: "ถูกปิดเครื่อง (สั่งจากเมนู)", re: "ถูกรีสตาร์ต (สั่งจากเมนู)" };
export const whyLine = (r) => [{ bad: "bad", warn: "warn" }[bootTone({ k: r })] || "", "เปิดกลับมา · ก่อนหน้านี้ดับเพราะ: " + (BOOT[r] || BOOT.unk)];
/**
 * l = the events of one device, newest first · i = a drop in it · up = its time since boot is known, so a restart would have been seen.
 * -> { k: "off" | "net", t: text, sec: seconds between the button and the drop } or null when nothing is known about it
 */
export function offWhy(l, i, up, now = Date.now()) {
  const d = l[i]; if (!d || d.k !== "down") return null;
  const before = l.slice(i + 1).filter((e) => d.at - e.at < NEAR), p = before.find((e) => e.k === "pwr"), sec = p ? Math.max(1, Math.round((d.at - p.at) / 1000)) : 0;
  const after = []; for (let j = i - 1; j >= 0 && l[j].k !== "down"; j--) after.push(l[j]);
  const back = after.find((e) => e.k === "up"), end = back ? back.at + NEAR : Infinity;
  const near = [...before, ...after.filter((e) => e.at - d.at < NEAR)], shut = near.find((e) => e.k === "shut" && e.v && MENU[e.v.r]);
  const why = [...after, ...before].find((e) => e.k === "why" && e.at <= end && !(FAST.includes(e.v && e.v.r) && e.at - d.at > SURE));
  if (shut) return { k: "off", t: MENU[shut.v.r], sec };
  if (why && BOOT[why.v.r]) return { k: "off", t: "เครื่องดับ · " + BOOT[why.v.r], sec };
  if (sec) return { k: "off", t: `เครื่องดับ หลังมีคนกดปุ่มปิดเครื่อง ${sec} วินาที`, sec: 0 };
  if (!back) return null;
  if ([...after, ...before].some((e) => e.k === "boot" && e.at <= end)) return { k: "off", t: "เครื่องดับหรือรีสตาร์ต · ไม่รู้ว่าเพราะอะไร", sec: 0 };
  return up && now - back.at > 2 * MIN ? { k: "net", t: "เน็ต/สายหลุด · เครื่องไม่ได้ดับ", sec: 0 } : null;
}
