package th.flashbpl.idatatracker;

import android.content.Context;
import android.content.SharedPreferences;
import org.json.JSONArray;
import org.json.JSONObject;

/** Settings given by the web at install (server url + this device's key) and what the app last did. */
final class Cfg {
  static final int DEFAULT_INTERVAL = 180;          // seconds between heartbeats (agreed: every 3 minutes)
  static final int MAX_QUEUE = 60;                  // reports kept while the server cannot be reached

  private static SharedPreferences p(Context c) { return c.getSharedPreferences("cfg", Context.MODE_PRIVATE); }

  static String url(Context c) { return p(c).getString("url", ""); }
  static String key(Context c) { return p(c).getString("key", ""); }
  static boolean ready(Context c) { return url(c).startsWith("https://") && key(c).length() >= 20; }
  static void setServer(Context c, String url, String key) { p(c).edit().putString("url", url).putString("key", key).apply(); }

  static int interval(Context c) { return Math.max(10, Math.min(1800, p(c).getInt("interval", DEFAULT_INTERVAL))); }
  static void setInterval(Context c, int s) { p(c).edit().putInt("interval", s).apply(); }

  static String lastBssid(Context c) { return p(c).getString("lastBssid", ""); }
  static void setLastBssid(Context c, String b) { p(c).edit().putString("lastBssid", b == null ? "" : b).apply(); }
  static boolean lowSent(Context c) { return p(c).getBoolean("lowSent", false); }
  static void setLowSent(Context c, boolean v) { p(c).edit().putBoolean("lowSent", v).apply(); }

  static void setStatus(Context c, long at, String text) { p(c).edit().putLong("statusAt", at).putString("status", text).apply(); }
  static long statusAt(Context c) { return p(c).getLong("statusAt", 0); }
  static String status(Context c) { return p(c).getString("status", ""); }
  static void setLastOk(Context c, long at) { p(c).edit().putLong("lastOk", at).apply(); }
  static long lastOk(Context c) { return p(c).getLong("lastOk", 0); }

  static synchronized JSONArray queue(Context c) {
    try { return new JSONArray(p(c).getString("queue", "[]")); } catch (Exception e) { return new JSONArray(); }
  }
  static synchronized void setQueue(Context c, JSONArray q) {
    JSONArray out = new JSONArray();
    for (int i = Math.max(0, q.length() - MAX_QUEUE); i < q.length(); i++) out.put(q.opt(i));
    p(c).edit().putString("queue", out.toString()).apply();
  }
  static synchronized void enqueue(Context c, JSONObject item) { JSONArray q = queue(c); q.put(item); setQueue(c, q); }
}
