/**
 * Puts the power menu back on a device where this site once switched it off (a try-out until 2026-12-30: the owner tried it and it did not
 * help, src/pwralarm.js took its place). The value from before is on the device itself (idata_pwr_prev). Returns "ok", "fail" or "none" (never changed).
 */
export async function powerMenuBack(dev) {
  const get = async (k) => { const v = (await dev.sh("settings get global " + k)).out.trim(); return v === "null" ? "" : v; };
  const KEY = "power_button_long_press", prev = await get("idata_pwr_prev");
  if (!prev) return "none";      // never changed by this site: leave whatever the maker or the company set
  const back = /^\d+$/.test(prev) ? prev : "";
  await dev.sh(back ? `settings put global ${KEY} ${back}` : `settings delete global ${KEY}`);
  if ((await get(KEY)) !== back) return "fail";
  await dev.sh("settings delete global idata_pwr_prev");
  return "ok";
}
