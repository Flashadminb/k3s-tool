// Builds dist/test.html: the real app with the USB layer swapped for mock-adb.js
import { build } from "esbuild";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
const mock = fileURLToPath(new URL("./mock-adb.js", import.meta.url));
const r = await build({
  entryPoints: ["src/app.js"], bundle: true, loader: { ".dex": "binary" }, format: "iife", write: false, target: "chrome100",
  plugins: [{ name: "mock", setup(b) {
    b.onResolve({ filter: /^\.\/adb\.js$/ }, () => ({ path: mock }));
    // handles for the page test only (never in the real build): what the main computer reports, extra devices, the log file
    const more = (f, code) => b.onLoad({ filter: f }, (a) => ({ contents: readFileSync(a.path, "utf8") + "\n" + code, loader: "js" }));
    more(/src\/monitor\.js$/, "window.__setMon = (x) => { data = x; err = ''; };");
    more(/src\/app\.js$/, "window.__find1 = (s) => find.openFind(devices.get(s)); window.__mayFind = find.mayFind; window.__call1 = find.openCall; window.__mayCall = find.mayCall; window.__devs = devices; window.__wfPop = (s) => { wifi.pop = s; }; window.__bt = async (s) => { await find.btSwitch(devices.get(s)); return find.btOn(s); }; window.__open = (a) => wfOpen(a); window.__logFile = logFile; window.__il = renderIl; window.__fresh = (x) => { for (const m of [wifi.fails, wifi.whyS, wifi.shut, wifi.lost]) m.delete(x); wifiAllDraw(); }; window.__devs = (l) => { for (const k of [...devices.keys()]) if (/^FAKE/.test(k)) devices.delete(k); for (const d of l || []) devices.set(d.serial, d); };");
  } }]
});
writeFileSync("dist/test.html", readFileSync("src/index.html", "utf8").replace("/*__BUNDLE__*/", () => r.outputFiles[0].text.replace(/<\/script>/g, "<\\/script>")));
console.log("built dist/test.html");
