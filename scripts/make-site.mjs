// Collect what the site serves into site/: the built pages plus the PWA files in public/
import { mkdirSync, copyFileSync, readdirSync, existsSync, readFileSync, writeFileSync } from "node:fs";
mkdirSync("site", { recursive: true });
copyFileSync("dist/k3s-tool.html", "site/index.html");
copyFileSync("dist/classic.html", "site/classic.html");
copyFileSync("dist/toon.js", "site/toon.js");
// what is online now: open pages look here whether they are still the newest (src/newver.js)
writeFileSync("site/version.txt", readFileSync("dist/k3s-tool.html", "utf8").match(/<meta name="idt-build" content="([0-9a-f]{12})">/)[1] + "\n");
if (existsSync("dist/preview.html")) copyFileSync("dist/preview.html", "site/preview.html");
for (const f of readdirSync("public")) copyFileSync("public/" + f, "site/" + f);
// the Wi-Fi bridge the 📶 Wi-Fi page asks the computer to run (served behind the login like everything else)
mkdirSync("site/wifi", { recursive: true });
for (const f of ["adb-bridge.mjs", "adb-bridge.cmd", "idata-bridge-setup.cmd", "idata-bridge-setup-mac.sh"]) copyFileSync("tools/" + f, "site/wifi/" + f);
console.log("site/ ready");
