import { Adb, AdbDaemonTransport, AdbServerClient, AdbPacket, AdbPacketSerializeStream } from "@yume-chan/adb";
import { wsConnector, BRIDGE_URL } from "./wsconn.js";
import { AdbDaemonWebUsbDeviceManager } from "@yume-chan/adb-daemon-webusb";
import AdbWebCredentialStore from "@yume-chan/adb-credential-web";
import { ReadableStream, ConcatBufferStream, ConcatStringStream, TextDecoderStream, StructDeserializeStream } from "@yume-chan/stream-extra";

const webStore = new AdbWebCredentialStore("K3S Tool");
// Keys shared through the login server (imported from the old site / other computers): a device that allowed any
// of them connects without asking again. This browser's own key is tried first; new keys are still made here.
let sharedKeys = [];
export const setSharedKeys = (list) => { sharedKeys = list; };
// what the last connection of each device tried: serial -> counts. One per device: several cables open at the same moment
export const authTrace = new Map();
const newTrace = () => ({ local: 0, shared: 0, prompted: false });
const store = {
  generateKey: () => webStore.generateKey(),
  async *iterateKeys(t = newTrace()) {
    // shared keys first: the first one is the hub's main key, and a device that asks for "Allow" is shown the
    // first key tried, so allowing once works from every computer and phone logged in to the site
    const seen = new Set();
    for (const b of sharedKeys) { seen.add(b64u(b)); t.shared++; yield { buffer: b, name: "IDATA-TOOLS-HUB" }; }
    for await (const k of webStore.iterateKeys()) { if (seen.has(b64u(k.buffer))) continue; t.local++; yield k; }
  }
};
export const sharedKeyCount = () => sharedKeys.length;
/** a new ADB key (PKCS#8, base64url) made in this browser, for the hub's main key */
export async function makeKey() {
  const { privateKey } = await crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-1" }, true, ["sign", "verify"]);
  return b64u(new Uint8Array(await crypto.subtle.exportKey("pkcs8", privateKey)));
}
/** this browser's own ADB keys (PKCS#8), as base64url text */
export async function localKeys() {
  const out = [];
  try { for await (const k of webStore.iterateKeys()) out.push(b64u(k.buffer)); } catch (e) {}
  return out;
}
export const b64u = (u8) => { let s = ""; for (const x of u8) s += String.fromCharCode(x); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
export const unb64u = (t) => Uint8Array.from(atob(t.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const mgr = AdbDaemonWebUsbDeviceManager.BROWSER;

export const hasWebUsb = () => !!mgr;

// Quote a value for the device shell: a'b -> 'a'\''b'
export const q = (s) => "'" + String(s).replace(/'/g, "'\\''") + "'";

/** said when a resting device is in use by another computer (a 95W serves one at a time) */
export const TAKEN = "คอมอื่นกำลังใช้เครื่องนี้อยู่ · รอสักครู่แล้วสั่งใหม่";
/** One connected Android device. Errors thrown with HELP codes are mapped to guides in app.js */
export class Device {
  constructor(adb, serial) {
    this.serial = serial;
    this.resting = false;   // the link is put down for now (see rest); the next command calls the device again
    this.used = Date.now(); this._n = 0;
    this.info = {};       // filled by app: model, profile, storage...
    this.closed = false;
    this.stopped = false;   // set by stop(): every further command of the current job fails at once
    this._procs = new Set();
    this._waits = new Set();
    // a link that breaks (cable, Wi-Fi, the device restarting its adb) ends in an error here, not in a clean end: both mean gone
    this.disconnected = new Promise((r) => { this._gone = () => { this.closed = true; for (const f of [...this._waits]) f(); this._waits.clear(); r(); }; });
    this._link(adb);
  }
  _link(adb) {
    this.adb = adb;
    const end = () => { if (this.adb === adb && !this.resting) this._gone(); };
    adb.disconnected.then(end, end);
  }
  /** Put the link down without losing the device, so that another computer can have it (a 95W serves one at a time).
   *  Only for a device with its own way back (openDirect sets _again) and nothing running. true = resting now */
  async rest() {
    if (!this._again || this.closed || this.resting || this._n) return false;
    this.resting = true;
    try { await this.adb.close(); } catch (e) {}
    return true;
  }
  /** every command goes through here: calls the device again first when it rests; not reached = gone, like any broken link */
  async _use(work) {
    if (this.closed) throw new Error("UNPLUGGED");
    this._n++; this.used = Date.now();
    try {
      if (this.resting) {
        if (!this._waking) this._waking = this._again().then((adb) => {
          if (this.closed) { adb.close().catch(() => {}); throw new Error("UNPLUGGED"); }
          this.resting = false; this.taken = 0; this._link(adb);
        }).catch((e) => {
          // it took every call but said nothing: another computer is on it. Not gone: it goes on resting, and the next command asks again
          if (!this.closed && e.message === "TIMEOUT") { this.taken = Date.now(); throw new Error(TAKEN); }
          this.resting = false; this._gone(); throw new Error("UNPLUGGED");
        }).finally(() => { this._waking = null; });
        await this._waking;
      }
      return await work();
    } finally { this._n--; this.used = Date.now(); }
  }
  /** a command sent into a link that is just breaking never gets an answer: fail as soon as the link is gone instead of waiting for ever */
  _alive(work) {
    return new Promise((ok, bad) => {
      const gone = () => bad(new Error("UNPLUGGED"));
      if (this.closed) return gone();
      this._waits.add(gone);
      work.then(ok, bad).finally(() => this._waits.delete(gone));
    });
  }

  /** Run a shell command. Returns { out, err, code } */
  async sh(cmd) {
    if (this.closed) throw new Error("UNPLUGGED");
    if (this.stopped) throw new Error("STOPPED");
    try { return await this._use(() => { if (this.stopped) throw new Error("STOPPED"); return this._alive(this._sh(cmd)); }); }
    catch (e) { if (this.stopped) throw new Error("STOPPED"); if (this.closed || /disconnect|closed|transfer|NetworkError|NotFoundError/i.test(String(e && (e.name + " " + e.message)))) throw new Error("UNPLUGGED"); throw e; }
  }
  async _sh(cmd) {
    const p = this.adb.subprocess.shellProtocol;
    const text = (s) => s.pipeThrough(new TextDecoderStream()).pipeThrough(new ConcatStringStream());
    if (p) {
      const proc = await p.spawn(cmd);
      this._procs.add(proc);   // kept so stop() can end it on the device
      try {
        const [out, err, code] = await Promise.all([text(proc.stdout), text(proc.stderr), proc.exited]);
        return { out, err, code };
      } finally { this._procs.delete(proc); }
    }
    // Old devices without shell v2: stdout/stderr are mixed and there is no exit code, so echo it ourselves
    const proc = await this.adb.subprocess.noneProtocol.spawn(`sh -c ${q(cmd)}; echo __EXIT:$?`);
    this._procs.add(proc);
    let raw;
    try { raw = await text(proc.output); } finally { this._procs.delete(proc); }
    const m = raw.match(/__EXIT:(\d+)\s*$/);
    return { out: m ? raw.slice(0, m.index) : raw, err: "", code: m ? +m[1] : 0 };
  }

  /** A command that stays open and speaks by itself. It is not a job: nothing waits for it, stop() leaves it alone and rest() may cut it.
   *  -> { stop() }; onEnd() when it is over, whatever the reason */
  async listen(cmd, onLine, onEnd = () => {}) {
    if (this.closed || this.resting) throw new Error("UNPLUGGED");
    const p = this.adb.subprocess.shellProtocol, proc = await this._alive(p ? p.spawn(cmd) : this.adb.subprocess.noneProtocol.spawn(cmd));
    if (p) proc.stderr.pipeTo(new WritableStream()).catch(() => {});
    (async () => {
      const reader = (p ? proc.stdout : proc.output).getReader(), dec = new TextDecoder(); let buf = "";
      for (;;) {
        const { value, done } = await reader.read(); if (done) break;
        buf += dec.decode(value, { stream: true });
        for (let i; (i = buf.indexOf("\n")) >= 0; ) { const l = buf.slice(0, i); buf = buf.slice(i + 1); if (l) onLine(l); }
      }
    })().catch(() => {}).finally(onEnd);
    return { stop: () => { Promise.resolve(proc.kill()).catch(() => {}); } };
  }

  /** Like sh(), but hands each output line to onLine as soon as the device prints it (for live progress) */
  async shStream(cmd, onLine) { return this._use(() => this._shStream(cmd, onLine)); }
  async _shStream(cmd, onLine) {
    if (this.closed) throw new Error("UNPLUGGED");
    if (this.stopped) throw new Error("STOPPED");
    const p = this.adb.subprocess.shellProtocol;
    if (!p) { const r = await this.sh(cmd); r.out.split("\n").forEach((l) => l && onLine(l)); return r; }
    try {
      const proc = await this._alive(p.spawn(cmd));
      this._procs.add(proc);
      proc.exited.finally(() => this._procs.delete(proc)).catch(() => {});
      const errText = proc.stderr.pipeThrough(new TextDecoderStream()).pipeThrough(new ConcatStringStream());
      const reader = proc.stdout.getReader();
      const dec = new TextDecoder();
      let buf = "", out = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        const t = dec.decode(value, { stream: true });
        out += t; buf += t;
        let i;
        while ((i = buf.indexOf("\n")) >= 0) { const line = buf.slice(0, i); buf = buf.slice(i + 1); if (line) onLine(line); }
      }
      if (buf) onLine(buf);
      const [err, code] = await Promise.all([errText, proc.exited]);
      return { out, err, code };
    } catch (e) {
      if (this.stopped) throw new Error("STOPPED");
      if (this.closed || /disconnect|closed|transfer|NetworkError|NotFoundError/i.test(String(e && (e.name + " " + e.message)))) throw new Error("UNPLUGGED");
      throw e;
    }
  }

  /**
   * Stop whatever this device is doing: end the running shell commands (closing the stream ends the process on
   * the device) and make the job's next commands fail with STOPPED. The page clears the flag when the job ends.
   */
  async stop() {
    this.stopped = true;
    const procs = [...this._procs]; this._procs.clear();
    await Promise.all(procs.map((p) => Promise.resolve(p.kill()).catch(() => {})));
    // belt and braces: anything our shell user still has running from a delete or a scan
    if (!this.resting) await this._sh("pkill -x find; pkill -x xargs; pkill -x uiautomator; pkill -x screenrecord; pkill -x getevent; true").catch(() => {});
  }

  /** Shell command, throws if exit code != 0 */
  async shOk(cmd) {
    const r = await this.sh(cmd);
    if (r.code) throw new Error((r.err || r.out || "command failed").trim());
    return r.out;
  }

  async push(blobOrBytes, remotePath, onProgress) { return this._use(() => this._push(blobOrBytes, remotePath, onProgress)); }
  async _push(blobOrBytes, remotePath, onProgress) {
    if (this.stopped) throw new Error("STOPPED");
    const buf = blobOrBytes instanceof Uint8Array ? blobOrBytes : new Uint8Array(await blobOrBytes.arrayBuffer());
    const sync = await this.adb.sync();
    try {
      const CH = 256 * 1024;
      let sent = 0;
      const stream = new ReadableStream({
        pull(c) {
          if (sent >= buf.length) { c.close(); return; }
          c.enqueue(buf.subarray(sent, sent + CH));
          sent = Math.min(buf.length, sent + CH);
          onProgress && onProgress(sent / buf.length);
        }
      });
      await sync.write({ filename: remotePath, file: stream, permission: 0o644 });
    } finally { await sync.dispose(); }
  }

  /** Read one file from the device into memory */
  async pull(remotePath) { return this._use(() => this._pull(remotePath)); }
  async _pull(remotePath) {
    const sync = await this.adb.sync();
    try { return await readAll(sync.read(remotePath)); }
    finally { await sync.dispose(); }
  }

  /** Read many files over one sync session. cb(path, bytes, index) is awaited for each */
  async pullMany(paths, cb) { return this._use(() => this._pullMany(paths, cb)); }
  async _pullMany(paths, cb) {
    const sync = await this.adb.sync();
    try {
      for (let i = 0; i < paths.length; i++) await cb(paths[i], await readAll(sync.read(paths[i])), i);
    } finally { await sync.dispose(); }
  }

  async reboot() { await this._use(() => this.adb.power.reboot()); }
  async rebootRecovery() { await this._use(() => this.adb.power.recovery()); }
  async close() { const r = this.resting; try { await this.adb.close(); } catch (e) {} this.closed = true; if (r) this._gone(); }
}

async function readAll(stream) {
  return await stream.pipeThrough(new ConcatBufferStream());
}

// Connections still waiting for "Allow", so the page can cancel a wait that will never finish
const waiting = new Map();   // serial -> raw USBDevice

// One cable, one opener. Two connections on the same USB device read each other's answers, and then both wait for ever
// (log 2026-12-24: the page connecting by itself + "choose device" pressed at the same moment). A later call takes over.
const opening = new Map();   // serial -> { stop, done, taken }
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function open(usbDev, onAuth, opts = {}) {
  const s = usbDev.serial;
  while (opening.has(s)) await opening.get(s).stop();
  let over;
  const me = { taken: false, done: new Promise((r) => (over = r)) };
  me.stop = async () => { me.taken = true; await hangUp(usbDev); await Promise.race([me.done, wait(2000)]); if (opening.get(s) === me) opening.delete(s); };
  opening.set(s, me);
  try {
    for (let i = 1; ; i++) {
      try { return await openOnce(usbDev, onAuth, opts); }
      catch (e) {
        if (me.taken && e.message !== "CANCELLED") throw new Error("TAKEN");
        if (e.message !== "USB_MUTE" || i >= 3) throw e;
        if (opts.onMute) opts.onMute(i);
        await wait(700);
        if (me.taken) throw new Error("TAKEN");
      }
    }
  } finally { if (opening.get(s) === me) opening.delete(s); over(); }
}
const hangUp = async (usbDev) => { try { await Promise.race([usbDev.raw.close(), wait(1500)]); } catch (e) {} };

async function openOnce(usbDev, onAuth, opts) {
  let conn;
  const tryConnect = () => usbDev.connect();
  try { conn = await tryConnect(); }
  catch (e) {
    const msg = String(e && (e.name + " " + e.message));
    // A connection left open by this page (device switched ADB off and back on, e.g. iLauncher): close it and retry once
    if (/InvalidState|already|claim/i.test(msg) && usbDev.raw) {
      try { await usbDev.raw.close(); } catch (e2) {}
      try { conn = await tryConnect(); }
      catch (e3) { if (/busy|claim|access denied|in use/i.test(String(e3 && (e3.name + " " + e3.message)))) throw new Error("BUSY"); throw e3; }
    } else if (/busy|access denied|in use/i.test(msg)) throw new Error("BUSY");
    else throw e;
  }
  // The keys are tried first (signatures); only when none is accepted does the library go over them again to send
  // a public key, and that is when the device shows "Allow USB debugging?". Tell the page then, not before.
  // Not one word from the device before that (or after a signature) = the first packet was lost: close and call again (USB_MUTE).
  // Once "Allow" is on its screen there is no limit
  const trace = newTrace(); authTrace.set(usbDev.serial, trace);
  let rounds = 0, timer = 0, mute = false, fail;
  const silent = new Promise((ok, no) => { fail = no; });
  const arm = () => { clearTimeout(timer); if (rounds < 2) timer = setTimeout(async () => { mute = true; await hangUp(usbDev); fail(new Error("USB_MUTE")); }, opts.muteMs || 6000); };
  const connStore = {
    generateKey: () => store.generateKey(),
    iterateKeys() {
      ++rounds; arm();
      if (rounds === 2) {
        // noPrompt (plug-in auto-connect): a device that knows none of our keys is new; leave the first "Allow"
        // to the + add-device button instead of popping it up on its screen
        if (opts.noPrompt) return (async function* () { throw new Error("NEEDS_ALLOW"); })();
        trace.prompted = true;   // the device was shown the first key (the hub's main key when it is loaded)
        if (onAuth) onAuth(usbDev.serial);
      }
      return store.iterateKeys(trace);
    }
  };
  waiting.set(usbDev.serial, usbDev.raw);
  try {
    arm();
    const transport = await Promise.race([AdbDaemonTransport.authenticate({ serial: usbDev.serial, connection: conn, credentialStore: connStore }), silent]);
    const dev = new Device(new Adb(transport), usbDev.serial);
    if (usbDev.raw) dev.usbIds = { vid: usbDev.raw.vendorId, pid: usbDev.raw.productId };
    return dev;
  } catch (e) {
    if (waiting.get(usbDev.serial) === "cancelled") throw new Error("CANCELLED");
    if (mute) throw new Error("USB_MUTE");
    if (/NEEDS_ALLOW/.test(String(e && e.message))) { try { await usbDev.raw.close(); } catch (e2) {} throw new Error("NEEDS_ALLOW"); }
    throw e;
  } finally { clearTimeout(timer); waiting.delete(usbDev.serial); }
}

/** Stop waiting for "Allow" on a device (closes that USB connection; the device can be connected again) */
export async function cancelWait(serial) {
  const raw = waiting.get(serial);
  if (!raw || raw === "cancelled") return;
  waiting.set(serial, "cancelled");
  try { await raw.close(); } catch (e) {}
}

/** Ask the user to pick a device in the browser popup (not connected yet) */
export async function requestUsb() {
  if (!mgr) throw new Error("NO_WEBUSB");
  let dev;
  try { dev = await mgr.requestDevice(); }
  catch (e) { throw new Error("NO_DEVICE_SELECTED"); }
  if (!dev) throw new Error("NO_DEVICE_SELECTED");
  return dev;
}
export async function requestAndOpen(onAuth) { return open(await requestUsb(), onAuth); }

/** Devices this browser was already allowed to use (no popup needed) */
export async function knownDevices() {
  if (!mgr) return [];
  try { return await mgr.getDevices(); } catch (e) { return []; }
}
export { open as openUsb };

/* ---------- Wi-Fi: devices the computer's own adb server can reach (through the local bridge) ---------- */
let serverClient = null;
const server = () => serverClient || (serverClient = new AdbServerClient(wsConnector()));
/** Say hello to the bridge on this computer: { mon, key } (mon = it keeps the device history and needs the shared key, which
 *  is handed over here and stays in its memory), or null = no bridge, or one from before 2026-12-22 that only knows adb. */
let hubWs = null;      // the one line kept open to the bridge: { ws, last, wait: Set }
export function bridgeHello(give) {
  // undefined = no answer in time, so nothing is known (a browser opens one WebSocket at a time to the bridge: this one may be in line)
  return new Promise((done) => {
    let h = hubWs;
    if (!h) {
      h = { last: null, wait: new Set() };
      try { h.ws = new WebSocket(BRIDGE_URL + "/hub"); } catch (e) { return done(null); }
      hubWs = h;
      const off = () => { if (hubWs === h) hubWs = null; for (const f of [...h.wait]) f(null); try { h.ws.close(); } catch (e) {} };
      h.off = off; h.ws.onerror = h.ws.onclose = off;
      h.ws.onmessage = (e) => {
        let j; try { j = JSON.parse(e.data); } catch (x) { return off(); }
        if (!j || j.v !== 2) return off();
        h.last = j; for (const f of [...h.wait]) f(j);
      };
    } else if (h.ws.readyState === 1 && h.last) h.ws.send(JSON.stringify({ keys: [] }));      // still there? it answers with its state
    let sent = false;
    const fin = (v) => { clearTimeout(t); h.wait.delete(got); done(v); };
    const got = (j) => {
      if (j && !sent && j.mon && sharedKeys.length && (give || !j.key)) { sent = true; h.ws.send(JSON.stringify({ keys: sharedKeys.map(b64u) })); } else fin(j);
    };
    const t = setTimeout(() => {
      if (h.ws.readyState === 0) return fin(undefined);
      const v = h.last ? undefined : null; h.off(); fin(v);      // open but silent: never said hello = a bridge that only knows adb
    }, 2500);
    h.wait.add(got);
  });
}
/** One device over Wi-Fi, straight to its fixed port (the bridge only passes the bytes on), signed with the hub's shared key
 *  like the cable: allowed once = works on every computer somebody is logged in on. Never pops up "Allow" on the device. */
export async function openDirect(addr, ms = 12000) {
  const c = await wsConnector(BRIDGE_URL + "/dev?a=" + encodeURIComponent(addr), Math.min(9000, ms)).connect();
  const t0 = Date.now(), out = new AdbPacketSerializeStream();
  out.readable.pipeTo(c.writable).catch(() => {});
  let rounds = 0;
  const keys = { generateKey: () => { throw new Error("NEEDS_ALLOW"); }, async *iterateKeys() {
    if (++rounds > 1) throw new Error("NEEDS_ALLOW");
    if (sharedKeys.length) for (const b of sharedKeys) yield { buffer: b, name: "IDATA-TOOLS-HUB" }; else yield* webStore.iterateKeys();
  } };
  let tm; const late = new Promise((r, bad) => { tm = setTimeout(() => bad(new Error("TIMEOUT")), ms); }); late.catch(() => {});
  try {
    const transport = await Promise.race([
      AdbDaemonTransport.authenticate({ serial: addr, connection: { readable: c.readable.pipeThrough(new StructDeserializeStream(AdbPacket)), writable: out.writable }, credentialStore: keys }),
      c.closed.then(() => { throw new Error("UNPLUGGED"); }), late]);
    const dev = new Device(new Adb(transport), addr);
    dev.via = "wifi"; dev.addr = addr;
    dev.serial = (await Promise.race([dev.sh("getprop ro.serialno"), late])).out.trim() || addr;
    // back after a rest: the address may belong to another device by now, so the serial is checked before anything is sent to it.
    // Taken but silent = another computer is on it: the main one reads for a moment, a page lets go after 30 s without work. So keep trying for longer than that
    dev._again = async () => {
      let x; for (let i = 1; !x; i++) try { x = await openDirect(addr); } catch (e) { if (i > 2 || !/TIMEOUT|UNPLUGGED/.test(e.message)) throw e; await new Promise((r) => setTimeout(r, 1500)); }
      if (x.serial !== dev.serial) { await x.close(); throw new Error("OTHER"); }
      return x.adb;
    };
    return dev;
  } catch (e) {
    c.close(); if (c.code() === 4502) throw Object.assign(new Error("NO_BRIDGE"), { far: true, ms: Date.now() - t0 });      // the bridge could not reach the device: how long that took says why (wfwhy.js)
    throw /NEEDS_ALLOW/.test(String(e && e.message)) ? new Error("NEEDS_ALLOW") : e; }
  finally { clearTimeout(tm); }
}
/** is the fixed Wi-Fi port open on this device now? (it closes when the device restarts) */
export async function wifiPortOpen(dev) {
  const r = await dev.sh("getprop service.adb.tcp.port; getprop persist.adb.tcp.port");
  return r.out.split(/\s+/).some((x) => +x > 0);
}
/** true when the bridge and the adb server answer */
export async function bridgeUp() {
  try { await server().getVersion(); return true; } catch (e) { return false; }
}
/** Wi-Fi devices only (adb names them "ip:port" or "adb-<serial>-xxxx._adb-tls-connect._tcp"); USB ones stay with WebUSB */
export async function wifiDevices() {
  const list = await server().getDevices(["device", "offline", "unauthorized"]);
  return list.filter((x) => /:\d+$|^adb-.*_adb-tls/.test(x.serial)).map((x) => ({ serial: x.serial, state: x.state, model: x.model || "", transportId: x.transportId }));
}
/** open one Wi-Fi device; its real serial (ro.serialno) replaces the network name so USB and Wi-Fi are the same device */
export async function openWifi(serial) {
  let adb;
  try { adb = await server().createAdb({ serial }); }
  catch (e) { if (/unauthorized/i.test(String(e && e.message))) throw new Error("NEEDS_ALLOW"); throw e; }
  const dev = new Device(adb, serial);
  dev.via = "wifi"; dev.addr = serial;
  try { const r = await dev.sh("getprop ro.serialno"); const s = r.out.trim(); if (s) dev.serial = s; } catch (e) { await dev.close().catch(() => {}); throw e; }
  return dev;
}
/** pair with the 6-digit code shown on the device (Wireless debugging > Pair device with pairing code) */
export async function pairWifi(addr, code) { await server().wireless.pair(addr, code); }
export async function connectWifi(addr) { await server().wireless.connect(addr); }
/** devices that announce themselves on the network (Wireless debugging switched on and already paired with this computer): connect them */
export async function mdnsConnect(skipIps = new Set()) {
  let n = 0;
  try {
    for (const x of await server().mDns.getServices()) {
      if (!/_adb-tls-connect/.test(x.service)) continue;
      if (skipIps.has(String(x.address).replace(/:\d+$/, ""))) continue;   // that device is already connected another way: a second link to the same device makes adb drop one of them
      try { await server().wireless.connect(x.address); n++; } catch (e) { /* already connected or gone */ }
    }
  } catch (e) { /* adb server without mDNS */ }
  return n;
}
/** stop the computer's adb server: it keeps every USB device claimed, so the cable can only be used by the page after this */
export async function stopServer() { try { await server().killServer(); } catch (e) { /* not running */ } }

/** Fixed Wi-Fi port for a device plugged by USB (adb tcpip): the Wi-Fi page can then reconnect without pairing codes or reading a new port.
 *  Returns { ip, port, restarted }; restarted = adbd was restarted, so the USB link drops for a moment and comes back. The setting lasts until the device reboots. */
/** who is on the device's wireless port right now (read over the cable): IP addresses. A 95W serves one computer at a time */
export async function portPeers(dev, port = 5555) {
  const hex = port.toString(16).toUpperCase().padStart(4, "0"), out = new Set();
  const r = await dev.sh("cat /proc/net/tcp /proc/net/tcp6 2>/dev/null");
  for (const l of r.out.split("\n")) {
    const m = /^\s*\d+:\s+[0-9A-F]+:([0-9A-F]{4})\s+([0-9A-F]+):[0-9A-F]{4}\s+01\s/i.exec(l);      // 01 = connected
    if (!m || m[1].toUpperCase() !== hex) continue;
    const h = m[2].slice(-8); out.add([6, 4, 2, 0].map((i) => parseInt(h.substr(i, 2), 16)).join("."));
  }
  return [...out];
}
export async function enableWifiPort(dev, port = 5555, say = () => {}, force = false) {
  let ip = "";
  try { const r = await dev.sh("ip -f inet addr show wlan0"); const m = /inet (\d+\.\d+\.\d+\.\d+)/.exec(r.out); if (m) ip = m[1]; } catch (e) { /* no wlan0 */ }
  if (!ip) return { ip: "", port, restarted: false };
  let cur = {};
  try { cur = await dev.adb.tcpip.getListenAddresses(); } catch (e) { /* older adbd */ }
  const have = cur.servicePort || cur.persistPort || 0;
  if (have && !force) return { ip, port: have, restarted: false };      // force: restart it anyway, which throws off whoever holds it
  if (have) port = have;
  say("กำลังเปิดโหมดไร้สายที่เครื่อง (สายหลุดแวบเดียวเป็นปกติ)");
  // the device restarts its adb at once, so its answer may be cut off or never come: the try over Wi-Fi afterwards tells for sure
  let tm;
  try { await Promise.race([dev._alive(dev.adb.tcpip.setPort(port)), new Promise((r) => { tm = setTimeout(r, 5000); })]); }
  catch (e) { if (e.message && e.message !== "UNPLUGGED" && !dev.closed) throw e; }
  finally { clearTimeout(tm); }
  return { ip, port, restarted: true };
}

/** the device's Wi-Fi link in one line, handed over as soon as it is written: the report goes on for long after it (over 10 s on a 95W, Android 6), and nobody waits for its end */
export const WIFI_INFO = "(dumpsys wifi </dev/null 2>/dev/null &) | grep -m1 mWifiInfo";
/** which access point the device is on right now (its BSSID), read from the device itself */
export async function wifiAp(dev) {
  let out = "";
  try { out = (await dev.sh(WIFI_INFO)).out; } catch (e) { /* ignore */ }
  if (!/BSSID/.test(out)) { try { out = (await dev.sh("cmd wifi status")).out; } catch (e) { /* ignore */ } }
  const b = /BSSID: ?([0-9a-fA-F]{2}(?::[0-9a-fA-F]{2}){5})/.exec(out), r = /RSSI: ?(-?\d+)/.exec(out), n = /SSID: ?"?([^",\n]+)"?/.exec(out);
  if (!b || /^02:00:00:00:00:00$/i.test(b[1])) return null;
  return { bssid: b[1].toUpperCase(), rssi: r ? +r[1] : null, ssid: n ? n[1].trim() : "" };
}

/** keep the screen on (and Wi-Fi at full power) so a Wi-Fi link does not fall asleep; on: returns the values to put back. Android only keeps the screen on while the device is charging. */
export async function keepAwake(dev, on, prev) {
  if (on) {
    const stay = (await dev.sh("settings get global stay_on_while_plugged_in")).out.trim();
    const ws = (await dev.sh("settings get global wifi_sleep_policy")).out.trim();
    await dev.sh("settings put global stay_on_while_plugged_in 7; settings put global wifi_sleep_policy 2; cmd wifi force-hi-perf-mode enabled 2>/dev/null; input keyevent KEYCODE_WAKEUP");
    return { stay, ws };
  }
  const p = prev || {}, put = (k, v) => (v && v !== "null" ? `settings put global ${k} ${v}` : `settings delete global ${k}`);
  await dev.sh([put("stay_on_while_plugged_in", p.stay || "0"), put("wifi_sleep_policy", p.ws), "cmd wifi force-hi-perf-mode disabled 2>/dev/null"].join("; "));
  return null;
}
