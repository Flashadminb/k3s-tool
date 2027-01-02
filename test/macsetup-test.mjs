// The Mac installer (tools/idata-bridge-setup-mac.sh) run for real in bash, with stand-ins for the programs only macOS has.
// It proves the steps, the update and the refusals; a real Mac is still needed for the app and the idata-bridge:// link.
import { spawnSync, execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, statSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
let bad = 0; const ok = (c, t) => { console.log((c ? "  ok  " : " FAIL ") + t); if (!c) bad++; };
const T = mkdtempSync(join(tmpdir(), "mac set-")), bin = join(T, "bin"), home = join(T, "home"), port = 20000 + Math.floor(Math.random() * 20000);
mkdirSync(bin); mkdirSync(home);
const sh = (n, t) => writeFileSync(join(bin, n), "#!/bin/bash\n" + t + "\n", { mode: 0o755 });
const src = readFileSync("tools/idata-bridge-setup-mac.sh", "utf8"), mjs = readFileSync("tools/adb-bridge.mjs");
const VER = /^VER='(.+)'/m.exec(src)[1], ARM = /^SHA_ARM='(\w{64})'/m.exec(src)[1], X64 = /^SHA_X64='(\w{64})'/m.exec(src)[1];
// "Node.js" in the package: says the pinned version, otherwise runs the real one on a free port
const pk = (a) => { const d = join(T, "pk", `node-${VER}-darwin-${a}`, "bin"); mkdirSync(d, { recursive: true }); writeFileSync(join(d, "node"), `#!/bin/bash\n[ "$1" = --version ] && { echo ${VER}; exit; }\nBRIDGE_PORT=${port} exec -a "$0" "${process.execPath}" "$@"\n`, { mode: 0o755 }); execFileSync("tar", ["-czf", join(T, a + ".tgz"), "-C", join(T, "pk"), `node-${VER}-darwin-${a}`]); };
pk("arm64"); pk("x64");
sh("uname", "echo ${T_OS:-Darwin}"); sh("id", "echo 501"); sh("sw_vers", "echo ${T_VER:-15.2}"); sh("sysctl", "echo ${T_ARM:-1}");
sh("curl", `echo "$*" >> "${T}/curl.log"; case "$*" in *darwin-arm64.tar.gz*) f=arm64;; *darwin-x64.tar.gz*) f=x64;; *) exit 22;; esac; cp "${T}/$f.tgz" "\${@: -1}"`);
sh("shasum", `[ -n "\${T_BADSHA:-}" ] && { echo "0000  x"; exit; }; if [ "\${T_ARM:-1}" = 1 ]; then echo "${ARM}  x"; else echo "${X64}  x"; fi`);
sh("base64", "exec /usr/bin/base64 -d");      // macOS spells it -D
sh("nc", `(exec 3<>/dev/tcp/127.0.0.1/${port}) 2>/dev/null`);
sh("open", `echo "$*" >> "${T}/open.log"; setsid "\${@: -1}" > "${T}/term.log" 2>&1 < /dev/null &`);
sh("osacompile", `[ -n "\${T_NOAPP:-}" ] && exit 1; mkdir -p "$2/Contents"; echo plist > "$2/Contents/Info.plist"; printf '%s\\n' "$@" > "$2/script"`);
for (const n of ["plutil", "xattr", "codesign"]) sh(n, `echo "${n} $*" >> "${T}/app.log"`);
const f = join(T, "idata-MAC-setup.sh"); writeFileSync(f, src.replace("__MJS__", mjs.toString("base64")).replace("/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister", "true"));
const run = (env = {}, file = f) => { const r = spawnSync("bash", [file], { env: { ...process.env, HOME: home, PATH: bin + ":" + process.env.PATH, ...env }, encoding: "utf8", timeout: 60000, input: "" }); return { code: r.status, out: r.stdout + r.stderr }; };
const dir = join(home, "Library/Application Support/iData-Bridge"), lines = (n) => existsSync(join(T, n)) ? readFileSync(join(T, n), "utf8").trim().split("\n") : [];
const hello = () => new Promise((done) => { const w = new WebSocket(`ws://127.0.0.1:${port}/hub`, { headers: { origin: "https://idata-tools.flashbplbhub.workers.dev" } }); const t = setTimeout(() => done(null), 4000); w.onmessage = (e) => { clearTimeout(t); w.close(); done(JSON.parse(typeof e.data === "string" ? e.data : "null")); }; w.onerror = () => { clearTimeout(t); done(null); }; });
try {
  ok(run({ T_OS: "Linux" }).code === 1 && run({ T_VER: "10.15.7" }).out.includes("macOS 11") && run({}, "tools/idata-bridge-setup-mac.sh").out.includes("ไม่สมบูรณ์") && !existsSync(dir), "not a Mac, too old, or a file without the bridge: says why and leaves nothing behind");
  const b = run({ T_BADSHA: "1" }); ok(b.code === 1 && b.out.includes("ไม่ตรงกับต้นฉบับ") && !existsSync(join(dir, "node")) && !existsSync(join(dir, "node.tar.gz")), "a changed Node.js download is refused and removed");
  const a = run(); ok(a.code === 0 && a.out.includes("DONE"), "installs to the end " + (a.code ? a.out : ""));
  ok(lines("curl.log").at(-1).includes(`https://nodejs.org/dist/${VER}/node-${VER}-darwin-arm64.tar.gz`), "Apple chip: the arm64 package");
  ok(readFileSync(join(dir, "adb-bridge.mjs")).equals(mjs) && (statSync(join(dir, "adb-bridge.command")).mode & 0o111), "the bridge is the same as ours, its starter can be run");
  const h = await hello(); ok(h && h.app === true && h.v === 2, "the bridge answers, and says an installer put it there (so the page opens it next time) " + JSON.stringify(h));
  const app = lines("app.log").join("\n"); ok(app.includes('"idata-bridge"') && /codesign .*iData Bridge\.app/.test(app) && readFileSync(join(home, "Applications/iData Bridge.app/script"), "utf8").includes("on open location u"), "the app takes idata-bridge:// links and is signed after the change");
  const n = lines("curl.log").length, u = run(); ok(u.code === 0 && lines("curl.log").length === n && lines("open.log").length === 2 && !!(await hello()), "again = an update: stops the old one, no second download, opens the new one " + (u.code ? u.out : ""));
  rmSync(join(dir, "node")); const i = run({ T_ARM: "0", T_NOAPP: "1" });
  ok(i.code === 0 && lines("curl.log").at(-1).includes("darwin-x64") && i.out.includes("adb-bridge.command") && i.out.includes("DONE"), "Intel: the x64 package; no app possible: the setup still ends and names the file to open " + (i.code ? i.out : ""));
} finally { spawnSync("pkill", ["-f", dir + "/node"]); rmSync(T, { recursive: true, force: true }); }
console.log(bad ? bad + " FAILED" : "all ok"); process.exit(bad ? 1 : 0);
