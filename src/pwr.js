/**
 * Stop a long press on the power button from opening the power menu (Android's own global setting), or put it back.
 * The value found first is kept on the device itself (idata_pwr_prev), so any computer can put it back.
 * Holding the button long enough still forces the device off: that is the hardware. Returns "ok", "fail" or "none" (never changed).
 */
export async function powerMenu(dev, block) {
  const get = async (k) => { const v = (await dev.sh("settings get global " + k)).out.trim(); return v === "null" ? "" : v; };
  const KEY = "power_button_long_press", prev = await get("idata_pwr_prev");
  if (block) {
    if (!prev) { const was = await get(KEY); await dev.sh("settings put global idata_pwr_prev " + (/^\d+$/.test(was) ? was : "none")); }
    await dev.sh(`settings put global ${KEY} 0`);
    return (await get(KEY)) === "0" ? "ok" : "fail";
  }
  if (!prev) return "none";      // never changed by this site: leave whatever the maker or the company set
  const back = /^\d+$/.test(prev) ? prev : "";
  await dev.sh(back ? `settings put global ${KEY} ${back}` : `settings delete global ${KEY}`);
  if ((await get(KEY)) !== back) return "fail";
  await dev.sh("settings delete global idata_pwr_prev");
  return "ok";
}
