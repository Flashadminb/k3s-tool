// The page test (run.mjs) cut at its headings into parts that run at the same time: own browser, own fake devices, own temp
// folder each. Every section runs in exactly one part (the ones in SETUP also open the other parts). "node test/run.mjs" still runs it whole.
import { readFileSync, writeFileSync, unlinkSync } from "node:fs";
import { spawn } from "node:child_process";
const here = new URL(".", import.meta.url).pathname;
const bits = readFileSync(here + "run.mjs", "utf8").split(/^(?=console\.log\("[^\\])/m), head = bits.shift(), last = bits.pop();
const cutAt = last.search(/^ok\(errors\.length === 0/m), tail = last.slice(cutAt), secs = [...bits, last.slice(0, cutAt)];
const at = (t) => { const i = secs.findIndex((s) => s.startsWith('console.log("' + t)); if (i < 0) throw new Error("no section: " + t); return i; };
const SETUP = ["first visit", "connect + counts", "delete all on a fresh device", "second device + group"];
// first section of part 2, 3, ... and what it needs from earlier sections besides SETUP
const CUTS = [["wallpaper to the group"], ["Wi-Fi\")"], ["repair: apps", "screen off: wake", "Flash Kit check", "apps", "field lock", "settings", "Wi-Fi\")"], ["mobile width", "Flash Kit check"], ["Wireless: a 95W"], ["Wireless: deleting on"]];
const from = CUTS.map((c) => at(c[0]));
const parts = [0, ...from].map((a, i) => {
  const own = secs.map((_, k) => k).slice(a, from[i] ?? secs.length), need = i ? [...SETUP, ...CUTS[i - 1].slice(1)].map(at) : [];
  // the wallpaper section ends with the group cleared: parts that start after it begin the same way (Wi-Fi sections are run on one device)
  const body = need.sort((x, y) => x - y).map((k) => secs[k] + (i > 1 && secs[k] === secs[at("second device + group")] ? 'await page.click("#dcGroup button");\n' : ""));
  return [...body, ...own.map((k) => secs[k])];
});
const run = (list, i) => new Promise((done) => {
  const f = `${here}_part${i + 1}-${process.pid}.mjs`; let out = ""; const t0 = Date.now();
  writeFileSync(f, head + list.join("") + tail);
  const p = spawn(process.execPath, [f], { env: process.env }); p.stdout.on("data", (d) => (out += d)); p.stderr.on("data", (d) => (out += d));
  p.on("close", (code) => { unlinkSync(f); console.log(`\n=== page test, part ${i + 1} of ${parts.length} (${Math.round((Date.now() - t0) / 1000)} s)\n${out}`); done(code); });
});
const one = +process.env.PART;      // PART=3: only that part, while working on it
const codes = await Promise.all(parts.map((p, i) => (one && one !== i + 1 ? 0 : run(p, i))));
console.log(codes.every((c) => c === 0) ? "page test: all parts passed" : "page test: FAILED in part " + codes.map((c, i) => c === 0 ? 0 : i + 1).filter(Boolean).join(", "));
process.exit(codes.every((c) => c === 0) ? 0 : 1);
