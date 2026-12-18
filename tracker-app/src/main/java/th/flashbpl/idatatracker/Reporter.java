package th.flashbpl.idatatracker;

import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.location.LocationManager;
import android.net.wifi.WifiInfo;
import android.net.wifi.WifiManager;
import android.os.BatteryManager;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import android.net.wifi.ScanResult;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Reads what the server needs (Wi-Fi access point, signal, battery, charging, screen) and sends it.
 * Nothing else is read: no GPS position, no apps, no user data, no Wi-Fi password.
 */
final class Reporter {
  static final String NO_MAC = "02:00:00:00:00:00";   // what Android gives when location is off or not allowed

  /** The access point the device is on now ("" = none / cannot read). */
  static String bssid(Context c) {
    try {
      WifiManager wm = (WifiManager) c.getApplicationContext().getSystemService(Context.WIFI_SERVICE);
      if (wm == null || !wm.isWifiEnabled()) return "";
      WifiInfo wi = wm.getConnectionInfo();
      String b = wi == null ? null : wi.getBSSID();
      if (b == null) return "";
      b = b.toUpperCase(Locale.ROOT);
      return b.equals(NO_MAC) ? NO_MAC : b;
    } catch (Exception e) { return ""; }
  }

  static JSONObject snapshot(Context c, String ev) {
    JSONObject o = new JSONObject();
    try {
      o.put("t", System.currentTimeMillis());
      o.put("ev", ev);
      WifiManager wm = (WifiManager) c.getApplicationContext().getSystemService(Context.WIFI_SERVICE);
      boolean wifiOn = wm != null && wm.isWifiEnabled();
      o.put("wifi", wifiOn ? 1 : 0);
      String b = bssid(c);
      o.put("bssid", b);
      if (wifiOn && !b.isEmpty() && !b.equals(NO_MAC)) {
        WifiInfo wi = wm.getConnectionInfo();
        if (wi != null) o.put("rssi", wi.getRssi());
      }
      o.put("loc", locationOn(c) ? 1 : 0);
      if (wifiOn) { JSONArray nr = near(wm, b); if (nr.length() > 0) o.put("near", nr); }
      Intent bat = c.registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
      if (bat != null) {
        int level = bat.getIntExtra(BatteryManager.EXTRA_LEVEL, -1), scale = bat.getIntExtra(BatteryManager.EXTRA_SCALE, 100);
        if (level >= 0 && scale > 0) o.put("bat", Math.round(level * 100f / scale));
        o.put("chg", bat.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) != 0 ? 1 : 0);
      }
      PowerManager pm = (PowerManager) c.getSystemService(Context.POWER_SERVICE);
      if (pm != null) o.put("scr", (Build.VERSION.SDK_INT >= 20 ? pm.isInteractive() : pm.isScreenOn()) ? 1 : 0);
    } catch (Exception ignored) {}
    return o;
  }

  /** The strongest other access points heard in the last scan (cached result, no new scan): helps tell a device standing between two zones. */
  static JSONArray near(WifiManager wm, String mine) {
    JSONArray out = new JSONArray();
    try {
      List<ScanResult> all = wm.getScanResults();
      if (all == null) return out;
      List<ScanResult> l = new ArrayList<ScanResult>(all);
      Collections.sort(l, new Comparator<ScanResult>() { public int compare(ScanResult a, ScanResult b) { return b.level - a.level; } });
      int n = 0;
      for (ScanResult r : l) {
        if (r.BSSID == null || r.level < -88) continue;
        String b = r.BSSID.toUpperCase(Locale.ROOT);
        if (b.equals(mine)) continue;
        JSONObject x = new JSONObject();
        x.put("b", b); x.put("r", r.level);
        out.put(x);
        if (++n >= 4) break;
      }
    } catch (Exception ignored) {}
    return out;
  }

  static boolean locationOn(Context c) {
    try {
      if (Build.VERSION.SDK_INT >= 28) {
        LocationManager lm = (LocationManager) c.getSystemService(Context.LOCATION_SERVICE);
        return lm != null && lm.isLocationEnabled();
      }
      return Settings.Secure.getInt(c.getContentResolver(), Settings.Secure.LOCATION_MODE, 0) != 0;
    } catch (Exception e) { return false; }
  }

  /**
   * Sends this report plus any that waited (no network). Blocking: call off the main thread.
   * Returns true when the server took them; otherwise the report waits in the queue for the next try.
   */
  static synchronized boolean send(Context c, JSONObject item, int timeoutMs) {
    if (!Cfg.ready(c)) { Cfg.setStatus(c, System.currentTimeMillis(), "ยังไม่ได้ลงทะเบียน (ลงแอปผ่านเว็บ IDATA TOOLS)"); return false; }
    JSONArray q = Cfg.queue(c);
    if (item != null) q.put(item);
    if (q.length() == 0) return true;
    HttpURLConnection h = null;
    try {
      JSONObject body = new JSONObject();
      body.put("key", Cfg.key(c));
      body.put("v", BuildConfigVersion.name(c));
      body.put("items", q);
      byte[] data = body.toString().getBytes("UTF-8");
      h = (HttpURLConnection) new URL(Cfg.url(c) + "/api/t/report").openConnection();
      h.setConnectTimeout(timeoutMs);
      h.setReadTimeout(timeoutMs);
      h.setRequestMethod("POST");
      h.setDoOutput(true);
      h.setRequestProperty("content-type", "application/json");
      h.setFixedLengthStreamingMode(data.length);
      try (OutputStream os = h.getOutputStream()) { os.write(data); }
      int code = h.getResponseCode();
      String resp = read(code < 400 ? h.getInputStream() : h.getErrorStream());
      if (code == 200) {
        Cfg.setQueue(c, new JSONArray());
        Cfg.setLastOk(c, System.currentTimeMillis());
        try { int next = new JSONObject(resp).optInt("next", 0); if (next > 0) Cfg.setInterval(c, next); } catch (Exception ignored) {}
        Cfg.setStatus(c, System.currentTimeMillis(), "ส่งแล้ว" + (q.length() > 1 ? " (" + q.length() + " รายการ)" : ""));
        return true;
      }
      // 404/401 = this key is not known any more (device re-enrolled elsewhere): do not pile reports up
      if (code == 401 || code == 404) Cfg.setQueue(c, new JSONArray());
      else Cfg.setQueue(c, q);
      Cfg.setStatus(c, System.currentTimeMillis(), "เซิร์ฟเวอร์ตอบ " + code + (code == 401 || code == 404 ? " (กุญแจใช้ไม่ได้ ลงแอปผ่านเว็บใหม่)" : ""));
      return false;
    } catch (Exception e) {
      Cfg.setQueue(c, q);
      Cfg.setStatus(c, System.currentTimeMillis(), "ส่งไม่ได้ (รอส่งใหม่ " + q.length() + " รายการ): " + e.getClass().getSimpleName());
      return false;
    } finally { if (h != null) h.disconnect(); }
  }

  private static String read(InputStream in) {
    if (in == null) return "";
    try (InputStream is = in) {
      byte[] buf = new byte[4096]; int n; StringBuilder sb = new StringBuilder();
      while ((n = is.read(buf)) > 0 && sb.length() < 8192) sb.append(new String(buf, 0, n, "UTF-8"));
      return sb.toString();
    } catch (Exception e) { return ""; }
  }
}
