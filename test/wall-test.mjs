// The helpers that set the wallpaper without a screen (tools/wall/Wall.java) and show a text on top of everything (tools/say/Say.java): what is built into the page is made from this very source
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { WALL_JAR, WALL_SRC } from "../src/walljar.js";
import { SAY_JAR, SAY_SRC } from "../src/sayjar.js";
let bad = 0; const ok = (v, t) => { console.log((v ? "  ok  " : "  FAIL  ") + t); if (!v) bad++; };
for (const [n, src, made] of [["wall/Wall.java", WALL_SRC, WALL_JAR], ["say/Say.java", SAY_SRC, SAY_JAR]]) {
  const jar = Buffer.from(made, "base64"), [dir, file] = n.split("/");
  ok(createHash("sha256").update(readFileSync(new URL("../tools/" + n, import.meta.url))).digest("hex") === src, `the page holds what was built from the current ${file} (else run tools/${dir}/build.sh)`);
  ok(jar.subarray(0, 4).toString("hex") === "504b0304" && jar.includes("classes.dex") && jar.length < 20000, "it is a small jar with Android code in it: " + jar.length + " bytes");
}
console.log(bad ? "FAILED" : "wall: all passed"); process.exit(bad ? 1 : 0);
