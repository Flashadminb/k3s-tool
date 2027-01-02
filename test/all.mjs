// npm test: builds the test page, then runs every suite at the same time (random ports, own temp folders). Prints each suite's output when it ends.
import { spawn, execFileSync } from "node:child_process";
const NODE_PATH = [process.env.NODE_PATH, execFileSync("npm", ["root", "-g"]).toString().trim()].filter(Boolean).join(":");
const run = (f) => new Promise((done) => {
  let out = ""; const p = spawn(process.execPath, ["test/" + f + ".mjs"], { env: { ...process.env, NODE_PATH } });
  p.stdout.on("data", (d) => (out += d)); p.stderr.on("data", (d) => (out += d)); p.on("close", (code) => { console.log(`\n##### ${f}\n${out}`); done([f, code]); });
});
if ((await run("build-test"))[1]) process.exit(1);
const bad = (await Promise.all(["applan-test", "wfside-test", "wfwhy-test", "bootwhy-test", "doctor-test", "cam-test", "battwarn-test", "pwralarm-test", "newver-test", "wall-test", "tgask-test", "monitor-test", "store-test", "telegram-test", "bridge-test", "macsetup-test", "usb-test", "find-test", "wfcards-test", "run-parts"].map(run))).filter(([, c]) => c !== 0);
console.log(bad.length ? "FAILED: " + bad.map(([f]) => f).join(", ") : "ALL SUITES PASSED");
process.exit(bad.length ? 1 : 0);
