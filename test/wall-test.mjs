// The helper that sets the wallpaper without a screen (tools/wall/Wall.java): what is built into the page is made from this very source
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { WALL_JAR, WALL_SRC } from "../src/walljar.js";
let bad = 0; const ok = (v, t) => { console.log((v ? "  ok  " : "  FAIL  ") + t); if (!v) bad++; };
const jar = Buffer.from(WALL_JAR, "base64");
ok(createHash("sha256").update(readFileSync(new URL("../tools/wall/Wall.java", import.meta.url))).digest("hex") === WALL_SRC, "src/walljar.js was built from the current Wall.java (else run tools/wall/build.sh)");
ok(jar.subarray(0, 4).toString("hex") === "504b0304" && jar.includes("classes.dex") && jar.length < 20000, "it is a small jar with Android code in it: " + jar.length + " bytes");
console.log(bad ? "FAILED" : "wall: all passed"); process.exit(bad ? 1 : 0);
