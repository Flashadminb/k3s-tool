package th.flashbpl.idatatracker;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONObject;

/**
 * Runs all the time with a small notification ("IDATA Tracker กำลังทำงาน") so Android does not stop it.
 * Sends a heartbeat every few minutes (alarm that also fires in battery-saving idle), and at once when the
 * access point changes, the battery gets low or the device is being switched off.
 */
public class TrackerService extends Service {
  static final String EXTRA_EV = "ev";
  private static final String CH = "tracker";
  private static final int NOTE_ID = 1;
  private final ExecutorService io = Executors.newSingleThreadExecutor();
  private final Handler main = new Handler(Looper.getMainLooper());
  private long lastApSend = 0;

  static void start(Context c, String ev) {
    Intent i = new Intent(c, TrackerService.class).putExtra(EXTRA_EV, ev);
    try {
      if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(i); else c.startService(i);
    } catch (Exception ignored) {}
  }

  private final BroadcastReceiver events = new BroadcastReceiver() {
    @Override public void onReceive(Context c, Intent i) {
      String a = i.getAction();
      if (a == null) return;
      if (a.equals(Intent.ACTION_SHUTDOWN)) {
        // the device is switching off: one quick try, so the web can say "someone switched it off"
        final JSONObject item = Reporter.snapshot(c, "off");
        Thread t = new Thread(() -> Reporter.send(getApplicationContext(), item, 2500));
        t.start();
        try { t.join(3000); } catch (InterruptedException ignored) {}
      } else if (a.equals(WifiManager.NETWORK_STATE_CHANGED_ACTION)) {
        // Wi-Fi changes come in bursts: look again a few seconds later
        main.removeCallbacks(apCheck);
        main.postDelayed(apCheck, 5000);
      } else if (a.equals(Intent.ACTION_BATTERY_LOW)) {
        work("low");
      } else if (a.equals(Intent.ACTION_POWER_CONNECTED) || a.equals(Intent.ACTION_POWER_DISCONNECTED)) {
        work(a.equals(Intent.ACTION_POWER_CONNECTED) ? "plug" : "unplug");
      }
    }
  };

  private final Runnable apCheck = () -> {
    String b = Reporter.bssid(this);
    if (b.isEmpty() || b.equals(Reporter.NO_MAC) || b.equals(Cfg.lastBssid(this))) return;
    if (SystemClock.elapsedRealtime() - lastApSend < 15000) { main.postDelayed(this.apCheck2, 15000); return; }
    lastApSend = SystemClock.elapsedRealtime();
    work("ap");
  };
  private final Runnable apCheck2 = () -> apCheck.run();

  @Override public void onCreate() {
    super.onCreate();
    if (Build.VERSION.SDK_INT >= 26) {
      NotificationChannel ch = new NotificationChannel(CH, "IDATA Tracker", NotificationManager.IMPORTANCE_LOW);
      ch.setShowBadge(false);
      NotificationManager nm = getSystemService(NotificationManager.class);
      if (nm != null) nm.createNotificationChannel(ch);
    }
    startForeground(NOTE_ID, note("กำลังทำงาน"));
    IntentFilter f = new IntentFilter();
    f.addAction(Intent.ACTION_SHUTDOWN);
    f.addAction(WifiManager.NETWORK_STATE_CHANGED_ACTION);
    f.addAction(Intent.ACTION_BATTERY_LOW);
    f.addAction(Intent.ACTION_POWER_CONNECTED);
    f.addAction(Intent.ACTION_POWER_DISCONNECTED);
    registerReceiver(events, f);
  }

  @Override public int onStartCommand(Intent intent, int flags, int startId) {
    startForeground(NOTE_ID, note(lastText()));
    String ev = intent == null ? "restart" : intent.getStringExtra(EXTRA_EV);
    work(ev == null ? "beat" : ev);
    return START_STICKY;
  }

  /** send one report (off the main thread) and set the next heartbeat */
  private void work(final String ev) {
    schedule();
    final PowerManager.WakeLock wl = wakeLock();
    io.execute(() -> {
      try {
        if (Cfg.interval(this) < 60) {   // being watched live: ask for a fresh Wi-Fi scan so the access point list is current
          try { ((WifiManager) getApplicationContext().getSystemService(Context.WIFI_SERVICE)).startScan(); } catch (Exception ignored) {}
        }
        JSONObject item = Reporter.snapshot(this, ev);
        int bat = item.optInt("bat", 100);
        boolean chg = item.optInt("chg", 0) == 1;
        String evNow = ev;
        if (bat <= 10 && !chg && !Cfg.lowSent(this)) { evNow = "low"; Cfg.setLowSent(this, true); }
        else if (chg || bat > 15) Cfg.setLowSent(this, false);
        try { item.put("ev", evNow); } catch (Exception ignored) {}
        Reporter.send(this, item, 15000);
        String b = item.optString("bssid", "");
        if (!b.isEmpty() && !b.equals(Reporter.NO_MAC)) Cfg.setLastBssid(this, b);
        main.post(() -> {
          NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
          if (nm != null) nm.notify(NOTE_ID, note(lastText()));
        });
      } finally { if (wl != null && wl.isHeld()) wl.release(); }
    });
  }

  private PowerManager.WakeLock wakeLock() {
    try {
      PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
      PowerManager.WakeLock wl = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "idatatracker:send");
      wl.acquire(40000);
      return wl;
    } catch (Exception e) { return null; }
  }

  private void schedule() {
    AlarmManager am = (AlarmManager) getSystemService(Context.ALARM_SERVICE);
    if (am == null) return;
    Intent i = new Intent(this, TrackerService.class).putExtra(EXTRA_EV, "beat");
    PendingIntent pi = Build.VERSION.SDK_INT >= 26
        ? PendingIntent.getForegroundService(this, 1, i, PendingIntent.FLAG_UPDATE_CURRENT)
        : PendingIntent.getService(this, 1, i, PendingIntent.FLAG_UPDATE_CURRENT);
    long at = System.currentTimeMillis() + Cfg.interval(this) * 1000L;
    if (Build.VERSION.SDK_INT >= 23) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
    else am.setExact(AlarmManager.RTC_WAKEUP, at, pi);
  }

  private String lastText() {
    if (!Cfg.ready(this)) return "ยังไม่ได้ลงทะเบียน";
    if (!Reporter.locationOn(this)) return "ตำแหน่ง (Location) ปิดอยู่ อ่าน AP ไม่ได้";
    long ok = Cfg.lastOk(this);
    return ok == 0 ? "กำลังทำงาน" : "ส่งล่าสุด " + new SimpleDateFormat("HH:mm", Locale.ROOT).format(new Date(ok));
  }

  private Notification note(String text) {
    Intent open = new Intent(this, MainActivity.class);
    PendingIntent pi = PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_UPDATE_CURRENT);
    Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, CH) : new Notification.Builder(this);
    b.setSmallIcon(android.R.drawable.ic_menu_mylocation)
        .setContentTitle("IDATA Tracker")
        .setContentText(text)
        .setOngoing(true)
        .setContentIntent(pi);
    if (Build.VERSION.SDK_INT < 26) b.setPriority(Notification.PRIORITY_LOW);
    return b.build();
  }

  @Override public void onDestroy() {
    try { unregisterReceiver(events); } catch (Exception ignored) {}
    main.removeCallbacksAndMessages(null);
    super.onDestroy();
  }

  @Override public IBinder onBind(Intent intent) { return null; }
}
