import { build } from "esbuild";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { createHash } from "node:crypto";
// One bundle, two pages: the main space layout (src/index.html) and the older plain layout kept as a fallback
const r = await build({ entryPoints: ["src/app.js"], bundle: true, loader: { ".dex": "binary" }, format: "iife", minify: true, banner: { js: "/*! IDATA TOOLS · created by THANAWAT PHUTTARIT */" }, target: "chrome100", write: false });
const js = r.outputFiles[0].text.replace(/<\/script>/g, "<\\/script>");
mkdirSync("dist", { recursive: true });
// the cartoon hub of the status centre: its own file, fetched only when that view opens (src/wall.js)
await build({ entryPoints: ["src/toon.js"], bundle: true, format: "esm", minify: true, target: "chrome100", outfile: "dist/toon.js" });
const pages = [["src/index.html", "dist/k3s-tool.html"], ["src/classic.html", "dist/classic.html"]];
// one number for this very code: an open page compares it with the one online (src/newver.js)
const id = pages.reduce((h, [src]) => h.update(readFileSync(src)), createHash("sha256").update(js).update(readFileSync("dist/toon.js"))).digest("hex").slice(0, 12);
for (const [src, out] of pages) {
  const html = readFileSync(src, "utf8").replace("__BUILD__", id).replace("/*__BUNDLE__*/", () => js);
  writeFileSync(out, html);
  console.log("built " + out, Math.round(html.length / 1024) + " KB");
}
