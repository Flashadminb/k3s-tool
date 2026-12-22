// Collect what the site serves into site/: the built pages plus the PWA files in public/
import { mkdirSync, copyFileSync, readdirSync, existsSync } from "node:fs";
mkdirSync("site", { recursive: true });
copyFileSync("dist/k3s-tool.html", "site/index.html");
copyFileSync("dist/classic.html", "site/classic.html");
copyFileSync("dist/toon.js", "site/toon.js");
if (existsSync("dist/preview.html")) copyFileSync("dist/preview.html", "site/preview.html");
for (const f of readdirSync("public")) copyFileSync("public/" + f, "site/" + f);
// the Wi-Fi bridge the 📶 Wi-Fi page asks the computer to run (served behind the login like everything else)
mkdirSync("site/wifi", { recursive: true });
for (const f of ["adb-bridge.mjs", "adb-bridge.cmd", "idata-bridge-setup.cmd"]) copyFileSync("tools/" + f, "site/wifi/" + f);
console.log("site/ ready");
