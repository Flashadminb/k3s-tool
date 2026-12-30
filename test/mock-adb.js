// Test double for src/adb.js: shell commands go to window.__sh (provided by the Playwright test),
// which runs them with a real POSIX sh against a fake /sdcard folder.
export const q = (s) => "'" + String(s).replace(/'/g, "'\\''") + "'";
export const hasWebUsb = () => true;
export class Device {
  constructor(serial) { this.serial = serial; this.used = Date.now(); this.info = {}; this.closed = false; this.disconnected = new Promise((r) => (this._bye = r)).then(() => { this.closed = true; }); }
  async rest() { if (!this._again || this.closed || this.resting) return false; this.resting = true; window.__rests = (window.__rests || 0) + 1; return true; }
  async sh(cmd) { this.used = Date.now(); if (this.resting) { window.__wakes = (window.__wakes || 0) + 1; this.resting = false; if (!(window.__direct || {})[this.addr]) { this._bye(); throw new Error("UNPLUGGED"); } } if (this.stopped) throw new Error("STOPPED"); if (window.__noAnswer && !this.via && !/mWakefulness/.test(cmd)) return new Promise(() => {}); if (window.__slowWifi && !this.via && /dumpsys wifi/.test(cmd)) return new Promise(() => {}); if (window.__safe && /ro\.sys\.safemode/.test(cmd)) return { out: "1\n", err: "", code: 0 }; return await window.__sh(this.serial, cmd); }
  async stop() { this.stopped = true; window.__stops = (window.__stops || 0) + 1; }
  async shStream(cmd, onLine) {
    const r = await this.sh(cmd);
    for (const l of r.out.split("\n")) { if (!l) continue; if (window.__lineDelay) await new Promise((res) => setTimeout(res, window.__lineDelay)); if (this.stopped) throw new Error("STOPPED"); onLine(l); }
    return r;
  }
  // a test hands the lines over: window.__listen(serial, cmd, onLine, onEnd) -> { stop }
  async listen(cmd, onLine, onEnd = () => {}) { if (window.__listen) return window.__listen(this.serial, cmd, onLine, onEnd); onEnd(); return { stop() {} }; }
  async shOk(cmd) { const r = await this.sh(cmd); if (r.code) throw new Error((r.err || r.out).trim()); return r.out; }
  async push(blob, path, onProgress) { const b = blob instanceof Uint8Array ? blob : new Uint8Array(await blob.arrayBuffer()); await window.__push(this.serial, path, Array.from(b)); onProgress && onProgress(1); }
  async pull(path) { return new Uint8Array(await window.__pull(this.serial, path)); }
  async pullMany(paths, cb) { for (let i = 0; i < paths.length; i++) await cb(paths[i], await this.pull(paths[i]), i); }
  async reboot() { this._bye(); }
  async rebootRecovery() { window.__recovery = this.serial; this._bye(); }
  async close() { this._bye(); }
}
let n = 0;
const cancelled = new Set();
// window.__pick (test only) makes the browser popup return a given serial once, e.g. a device already connected
export async function requestUsb() {
  if (window.__pick) { const s = window.__pick; window.__pick = null; if (s === "none") throw new Error("NO_DEVICE_SELECTED"); return { serial: s }; }
  n++; return { serial: (window.__serials && window.__serials[n - 1]) || "TESTSERIAL00" + n };
}
export async function openUsb(u, onAuth) {
  window.__opens = (window.__opens || 0) + 1;
  onAuth && onAuth(u.serial);
  const until = Date.now() + (window.__authDelay || 0);
  while (Date.now() < until) { if (cancelled.has(u.serial)) { cancelled.delete(u.serial); throw new Error("CANCELLED"); } await new Promise((r) => setTimeout(r, 50)); }
  return new Device(u.serial);
}
export async function requestAndOpen(onAuth) { return openUsb(await requestUsb(), onAuth); }
export async function cancelWait(serial) { cancelled.add(serial); }
// window.__known (test only): serials this browser was allowed before and that are plugged in
export async function knownDevices() { return (window.__known || []).map((serial) => ({ serial })); }
// shared ADB keys (login server): nothing to do in the simulation
export const setSharedKeys = () => {};
export async function localKeys() { return []; }
export const b64u = (u8) => btoa(String.fromCharCode(...u8)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export const unb64u = (t) => Uint8Array.from(atob(t.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
export const authTrace = new Map();
export const sharedKeyCount = () => 0;
export async function makeKey() { return ""; }

// Wi-Fi (bridge) layer: window.__wifi = [{ serial, state, model }] is what the computer's adb server "sees";
// window.__wifiMap[serial] is the real serial the device reports (ro.serialno)
export async function bridgeUp() { return window.__bridge !== false; }
export async function mdnsConnect() { return 0; }
export async function wifiDevices() { return (window.__wifi || []).map((x) => ({ transportId: 1, ...x })); }
export async function openWifi(addr) { const d = new Device((window.__wifiMap || {})[addr] || addr); d.via = "wifi"; d.addr = addr; (window.__wdevs = window.__wdevs || {})[d.serial] = d; return d; }
export async function pairWifi(addr, code) { window.__paired = [addr, code]; }
export async function connectWifi(addr) { window.__connected = addr; }
export async function stopServer() { window.__stopped = (window.__stopped || 0) + 1; }

export async function portPeers() { return ["10.0.0.77"]; }
export async function enableWifiPort(dev, port, say, force) { window.__wport = (window.__wport || 0) + 1; if (force) window.__forced = true; if (window.__noIp) return { ip: "", port, restarted: false }; return { ip: (window.__ips || {})[dev.serial] || "10.0.0.9", port: 5555, restarted: false }; }

export const WIFI_INFO = "(dumpsys wifi </dev/null 2>/dev/null &) | grep -m1 mWifiInfo";
export async function wifiAp(dev) { if (window.__slowWifi && !dev.via) return new Promise(() => {}); if (window.__ssid && !dev.via) return { bssid: "AA:BB:CC:00:00:07", rssi: -58, ssid: window.__ssid }; return { bssid: "AA:BB:CC:00:00:07", rssi: -58, ssid: "Hub" }; }

export async function keepAwake(dev, on) { window.__awake = on ? 1 : 0; return on ? { stay: "0", ws: "null" } : null; }

// the bridge that goes straight to the devices: window.__hub = { mon, key }; window.__direct["ip:port"] = serial, or "DENY"
export async function bridgeHello(give) { const h = window.__hub; if (h === "late") return undefined; if (!h) return null; if (h.mon && (give || !h.key)) { h.key = true; h.given = (h.given || 0) + 1; } return { v: 2, ...h }; }
export async function openDirect(addr) { let s = (window.__direct || {})[addr]; if (/^HELD:/.test(s || "")) { if (!window.__forced) throw new Error("TIMEOUT"); s = s.slice(5); } if (s === "HANG") return new Promise((r, bad) => setTimeout(() => bad(new Error("TIMEOUT")), 12000)); if (!s || /^MS:/.test(s)) throw Object.assign(new Error("NO_BRIDGE"), { far: true, ms: s ? +s.slice(3) : 2400 }); if (s === "DENY") throw new Error("NEEDS_ALLOW"); const d = await openWifi(addr); d.serial = s; d._again = true; window.__wdevs[s] = d; return d; }
export async function wifiPortOpen(dev) { return !!(window.__wopen || {})[dev.serial]; }
