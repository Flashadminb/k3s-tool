// The cable layer (src/adb.js + the real WebUSB classes) against a simulated USB port with one device on it: opened twice at the
// same moment, a first packet that gets lost, "Allow", a hub key. Run: node test/usb-test.mjs
import crypto from "node:crypto";
import { setMaxListeners } from "node:events";
import { build } from "esbuild";
let fails = 0;
const ok = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) fails++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const usbEvents = new EventTarget(); setMaxListeners(0, usbEvents);
globalThis.navigator ?? Object.defineProperty(globalThis, "navigator", { value: {} });
Object.defineProperty(globalThis.navigator, "usb", { value: usbEvents, configurable: true });
// this browser's own keys: none yet, new ones are kept in memory
{ const kept = [], req = (f) => { const r = {}; setTimeout(() => { r.result = f(); r.onsuccess && r.onsuccess(); }); return r; };
  globalThis.indexedDB = { open: () => req(() => ({ close() {}, transaction: () => ({ objectStore: () => ({ getAll: () => req(() => kept), add: (k) => req(() => kept.push(k)) }) }) })) };
  globalThis.location = { hostname: "test" }; }
process.on("unhandledRejection", () => {});      // a stream of the library whose cable was closed: only a line in the browser's console
const src = (await build({ stdin: { contents: 'export * from "./src/adb.js"; export { AdbDaemonWebUsbDevice } from "@yume-chan/adb-daemon-webusb";', resolveDir: process.cwd() }, bundle: true, format: "esm", write: false, target: "node20" })).outputFiles[0].text;
const adb = await import("data:text/javascript;base64," + Buffer.from(src).toString("base64"));
const SHA1 = Buffer.from("3021300906052b0e03021a05000414", "hex");
const pair = () => crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
const hub = pair(), pkcs8 = new Uint8Array(hub.privateKey.export({ type: "pkcs8", format: "der" }));

/** one USB device: answers wait in one queue for whoever reads next, as on a real port. o: { deaf: first packets that get lost, trust } */
function plug(o = {}) {
  const itf = { interfaceNumber: 0, claimed: false, alternate: null, alternates: [] };
  const alt = { alternateSetting: 0, interfaceClass: 255, interfaceSubclass: 66, interfaceProtocol: 1, endpoints: [{ endpointNumber: 1, direction: "in", type: "bulk", packetSize: 512 }, { endpointNumber: 2, direction: "out", type: "bulk", packetSize: 512 }] };
  itf.alternate = alt; itf.alternates = [alt];
  const st = { opens: 0, closes: 0, hello: 0, allow: 0 }; let ready = [], readers = [], buf = Buffer.alloc(0), token = null, deaf = o.deaf || 0;
  const give = () => { while (ready.length && readers.length) { const b = ready.shift(); readers.shift().ok({ data: new DataView(new Uint8Array(b).buffer), status: "ok" }); } };
  const send = (cmd, a0, a1, body = Buffer.alloc(0)) => {
    const h = Buffer.alloc(24); h.write(cmd, 0, "latin1"); h.writeUInt32LE(a0, 4); h.writeUInt32LE(a1, 8); h.writeUInt32LE(body.length, 12);
    h.writeUInt32LE(body.reduce((x, y) => x + y, 0), 16); h.writeUInt32LE((h.readUInt32LE(0) ^ 0xffffffff) >>> 0, 20);
    ready.push(h); if (body.length) ready.push(body); setTimeout(give, 2);
  };
  const ask = () => { token = crypto.randomBytes(20); send("AUTH", 1, 0, token); }, hi = () => send("CNXN", 0x01000001, 4096, Buffer.from("device::ro.product.model=K3S;features=cmd,shell_v2\0"));
  const raw = {
    vendorId: 1, productId: 2, serialNumber: o.serial || "USB1", productName: "K3S", opened: false, configuration: { configurationValue: 1, interfaces: [itf] }, configurations: [],
    async open() { if (raw.gone) throw new DOMException("The device was disconnected.", "NotFoundError"); raw.opened = true; st.opens++; },
    async close() { raw.opened = false; itf.claimed = false; st.closes++; ready = []; buf = Buffer.alloc(0); for (const r of readers.splice(0)) r.bad(new DOMException("The transfer was cancelled.", "AbortError")); },
    async selectConfiguration() {}, async selectAlternateInterface() {},
    async claimInterface() { await sleep(1); itf.claimed = true; },
    transferIn() { return new Promise((ok, bad) => { if (!raw.opened) return bad(new DOMException("closed", "InvalidStateError")); readers.push({ ok, bad }); give(); }); },
    async transferOut(ep, d) {
      if (!raw.opened) throw new DOMException("closed", "InvalidStateError");
      buf = Buffer.concat([buf, Buffer.from(d.buffer ? new Uint8Array(d.buffer, d.byteOffset, d.byteLength) : d)]);
      while (buf.length >= 24 && buf.length >= 24 + buf.readUInt32LE(12)) {
        const cmd = buf.toString("latin1", 0, 4), a0 = buf.readUInt32LE(4), n = buf.readUInt32LE(12), body = buf.subarray(24, 24 + n); buf = buf.subarray(24 + n);
        if (cmd === "CNXN") { st.hello++; if (deaf-- > 0) continue; ask(); }
        else if (cmd === "AUTH" && a0 === 2) { let good = false; try { good = !!o.trust && crypto.publicDecrypt({ key: o.trust, padding: crypto.constants.RSA_PKCS1_PADDING }, body).equals(Buffer.concat([SHA1, token])); } catch (e) {} good ? hi() : ask(); }
        else if (cmd === "AUTH" && a0 === 3) { st.allow++; if (o.allowMs) setTimeout(hi, o.allowMs); }
      }
      return { bytesWritten: d.byteLength, status: "ok" };
    }
  };
  return { raw, st, dev: () => new adb.AdbDaemonWebUsbDevice(raw, { configuration: raw.configuration, interface_: itf, alternate: alt }, usbEvents) };
}
const end = (p, ms) => Promise.race([p.then((d) => (d && d.serial ? "in" : "?"), (e) => e.message), sleep(ms).then(() => "still waiting")]);
adb.setSharedKeys([pkcs8]);

{ const u = plug({ trust: hub.publicKey }); ok(await end(adb.openUsb(u.dev(), null, { noPrompt: true }), 3000) === "in" && u.st.allow === 0, "a device that knows the hub's key comes in without Allow"); }
{ // the page connects by itself, and "choose device" is pressed before that is through
  const u = plug({ trust: hub.publicKey, deaf: 1 }), a = end(adb.openUsb(u.dev(), null, { noPrompt: true }), 5000); await sleep(150);
  const b = await end(adb.openUsb(u.dev(), () => {}), 5000);
  ok(b === "in", "opened twice at once: the second one gets in (" + b + ")"); ok(await a === "TAKEN", "and the first one ends at once (" + await a + ")"); }
{ const u = plug({ trust: hub.publicKey }), r = await Promise.all([1, 2, 3].map(() => end(adb.openUsb(u.dev(), () => {}), 5000)));
  ok(r.filter((x) => x === "in").length === 1 && r.filter((x) => x === "TAKEN").length === 2, "pressed three times: one connection, nobody hangs (" + r.join(", ") + ")"); }
// (1.5 s, not 0.3 s: all suites run at the same time, and an answer held up by a busy computer must not count as a second lost packet. The page itself waits 6 s)
{ const u = plug({ trust: hub.publicKey, deaf: 1 }), n = [], r = await end(adb.openUsb(u.dev(), null, { noPrompt: true, muteMs: 1500, onMute: (i) => n.push(i) }), 9000);
  ok(r === "in" && n.length === 1 && u.st.hello === 2, `the first packet got lost: called again by itself, the page is told (${r}, told ${n.length}, called ${u.st.hello})`); }
{ const u = plug({ deaf: 99 }), t = Date.now(); const r = await end(adb.openUsb(u.dev(), null, { muteMs: 200 }), 6000); ok(r === "USB_MUTE" && u.st.hello === 3 && !u.raw.opened, `a device that never answers: three tries, then it says so (${r}, ${Date.now() - t} ms)`); }
{ const u = plug({ allowMs: 2200 }); let asked = 0; ok(await end(adb.openUsb(u.dev(), () => asked++, { muteMs: 1500 }), 6000) === "in" && asked === 1 && u.st.allow === 1 && u.st.hello === 1, "Allow may take as long as it likes: asked once, never called again"); }
{ const u = plug(); ok(await end(adb.openUsb(u.dev(), null, { noPrompt: true }), 3000) === "NEEDS_ALLOW" && u.st.allow === 0, "by itself: a new device is not asked for Allow"); }
{ const u = plug(), p = end(adb.openUsb(u.dev(), () => {}), 4000); await sleep(300); await adb.cancelWait("USB1"); ok(await p === "CANCELLED", "a wait for Allow can be ended (" + await p + ")"); }
// two cables at the same moment: which key each one took is counted per device (a shared count once called a hub device "this computer only")
{ const x = plug({ trust: hub.publicKey, serial: "TWO1" }), y = plug({ allowMs: 300, serial: "TWO2" }), r = await Promise.all([x, y].map((u) => end(adb.openUsb(u.dev(), () => {}), 5000)));
  const a = adb.authTrace.get("TWO1"), b = adb.authTrace.get("TWO2");
  ok(r.join() === "in,in" && a.shared === 1 && !a.local && !a.prompted && b.prompted, "two at once: each has its own count of keys (" + JSON.stringify([a, b]) + ")"); }
console.log(fails ? fails + " failed" : "all passed");
process.exit(fails ? 1 : 0);
