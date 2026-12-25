/**
 * IDATA beacon: a small program the web puts on a lost device and runs over ADB, nothing is installed
 * (docs/ideas/find-mode.md). It sends one Bluetooth LE signal carrying the code of this search, so a phone can tell
 * how near the device is, and rings on request. Built by scripts/build-beacon.sh into src/beacon.dex.
 *
 *   CLASSPATH=/data/local/tmp/idata-beacon.dex app_process / Beacon <uuid> <seconds> <folder>
 *
 * It ends by itself after <seconds>, or when the file <folder>/idata-find no longer holds <uuid>. On the way out it
 * stops the signal, puts the volume back and turns Bluetooth off again if it was off before.
 * What happens is written to <folder>/idata-find.log, one word per line first: BT, SENDING, RING, QUIET, END, FAIL why.
 */
import android.app.Application;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.le.AdvertiseCallback;
import android.bluetooth.le.AdvertiseData;
import android.bluetooth.le.AdvertiseSettings;
import android.bluetooth.le.BluetoothLeAdvertiser;
import android.content.AttributionSource;
import android.content.Context;
import android.content.ContextWrapper;
import android.content.pm.ApplicationInfo;
import android.media.AudioAttributes;
import android.media.AudioFormat;
import android.media.AudioTrack;
import android.os.Build;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.Looper;
import android.os.ParcelUuid;
import android.os.Process;
import java.io.BufferedReader;
import java.io.File;
import java.io.FileReader;
import java.io.FileWriter;
import java.io.InputStreamReader;
import java.lang.reflect.Constructor;
import java.lang.reflect.Field;
import java.util.UUID;

public final class Beacon {
  static File log, flag;
  static FileWriter out;
  static AudioTrack track;
  static int volume = -1;
  static BluetoothLeAdvertiser adv;
  static AdvertiseCallback cb;

  static synchronized void say(String s) {
    System.out.println(s);
    // kept open: when the next search has already removed this log, late words must not end up in the new one
    try { if (out == null) out = new FileWriter(log, true); out.write(s + "\n"); out.flush(); } catch (Exception e) { /* the folder is full or gone */ }
  }
  static String why(Throwable t) {
    t.printStackTrace(System.out);
    while (t.getCause() != null) t = t.getCause();
    return t.getClass().getSimpleName() + ": " + String.valueOf(t.getMessage()).replace('\n', ' ');
  }
  static String sh(String cmd) {
    StringBuilder b = new StringBuilder();
    try {
      java.lang.Process p = new ProcessBuilder("sh", "-c", cmd).redirectErrorStream(true).start();
      try (BufferedReader r = new BufferedReader(new InputStreamReader(p.getInputStream()))) { for (String l; (l = r.readLine()) != null; ) b.append(l).append('\n'); }
      p.waitFor();
    } catch (Exception e) { b.append(why(e)); }
    return b.toString().trim();
  }

  /** what the system is told about who asks: the ADB shell itself, nothing else */
  static final class Shell extends ContextWrapper {
    Shell(Context base) { super(base); }
    @Override public String getPackageName() { return "com.android.shell"; }
    @Override public String getOpPackageName() { return "com.android.shell"; }
    @Override public Context getApplicationContext() { return this; }
    @Override public AttributionSource getAttributionSource() { return new AttributionSource.Builder(Process.myUid()).setPackageName("com.android.shell").build(); }
  }
  /** a program started this way has no app behind it, and from Android 12 on the Bluetooth and sound calls ask for its name */
  static void prepare() {
    try {
      Class<?> at = Class.forName("android.app.ActivityThread");
      Constructor<?> c = at.getDeclaredConstructor(); c.setAccessible(true);
      Object thread = c.newInstance();
      Field cur = at.getDeclaredField("sCurrentActivityThread"); cur.setAccessible(true); cur.set(null, thread);
      ApplicationInfo info = new ApplicationInfo(); info.packageName = "com.android.shell"; info.uid = Process.myUid();
      Class<?> bind = Class.forName("android.app.ActivityThread$AppBindData");
      Constructor<?> bc = bind.getDeclaredConstructor(); bc.setAccessible(true);
      Object bound = bc.newInstance();
      Field ai = bind.getDeclaredField("appInfo"); ai.setAccessible(true); ai.set(bound, info);
      Field mb = at.getDeclaredField("mBoundApplication"); mb.setAccessible(true); mb.set(thread, bound);
      Application app = new Application();
      Field base = ContextWrapper.class.getDeclaredField("mBase"); base.setAccessible(true);
      base.set(app, new Shell((Context) at.getDeclaredMethod("getSystemContext").invoke(thread)));
      Field first = at.getDeclaredField("mInitialApplication"); first.setAccessible(true); first.set(thread, app);
    } catch (Throwable t) { say("NOTE " + why(t)); }
    // Android 13 and newer: the Bluetooth part has to be set up first
    if (Build.VERSION.SDK_INT >= 33) try {
      Class<?> init = Class.forName("android.bluetooth.BluetoothFrameworkInitializer"), man = Class.forName("android.os.BluetoothServiceManager");
      init.getMethod("setBluetoothServiceManager", man).invoke(null, man.getConstructor().newInstance());
    } catch (Throwable t) { say("NOTE " + why(t)); }
  }

  /** turned on the way the settings page does it; a device whose company forbids Bluetooth stays off, and that is said */
  static boolean turnOn(BluetoothAdapter a, String id) throws Exception {
    if (a.isEnabled()) return true;
    String out = "";
    try { if (!a.enable()) out = "refused"; } catch (Throwable t) { out = why(t); }
    for (int i = 0; i < 100; i++) {
      if (a.isEnabled()) return true;
      if (!mine(id)) return false;                  // called off meanwhile
      // asked again the other way: some makers only listen to this one
      if (i == 16) out += " " + sh(Build.VERSION.SDK_INT >= 33 ? "cmd bluetooth_manager enable" : "svc bluetooth enable 2>&1 | head -3");
      Thread.sleep(250);
    }
    say("FAIL off " + out.replace('\n', ' '));
    return false;
  }
  static void turnOff(BluetoothAdapter a) {
    try { a.disable(); Thread.sleep(500); } catch (Throwable t) { /* stays on: harmless */ }
  }

  static final int RATE = 22050;
  /** two high tones after each other and a short pause, for as long as the ring is on */
  static short[] siren() {
    short[] s = new short[RATE];
    for (int i = 0; i < s.length; i++) {
      double t = i / (double) RATE, f = t < .35 ? 2300 : 3100;
      double v = t < .7 ? Math.sin(2 * Math.PI * f * t) : 0;
      s[i] = (short) (Math.signum(v) * Math.pow(Math.abs(v), .5) * 30000);
    }
    return s;
  }
  static int num(String out, String word) {
    java.util.regex.Matcher m = java.util.regex.Pattern.compile(word + "\\D{0,3}(\\d+)").matcher(out);
    return m.find() ? Integer.parseInt(m.group(1)) : -1;
  }
  static void ring() {
    if (track != null) return;
    try {
      // the alarm volume: heard even when the device is on silent
      String now = sh("cmd media_session volume --stream 4 --get 2>/dev/null || media volume --stream 4 --get");
      volume = num(now, "volume is");
      java.util.regex.Matcher m = java.util.regex.Pattern.compile("\\[\\d+\\.\\.(\\d+)\\]").matcher(now);
      sh("V=" + (m.find() ? m.group(1) : "7") + "; cmd media_session volume --stream 4 --set $V 2>/dev/null || media volume --stream 4 --set $V");
      short[] s = siren();
      AudioTrack t = new AudioTrack(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build(),
        new AudioFormat.Builder().setSampleRate(RATE).setEncoding(AudioFormat.ENCODING_PCM_16BIT).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build(), s.length * 2, AudioTrack.MODE_STATIC, 0);
      t.write(s, 0, s.length);
      t.setLoopPoints(0, s.length, -1);
      t.play();
      track = t;
      say("RING");
    } catch (Throwable t) { quiet(); say("NORING " + why(t)); }
  }
  static void quiet() {
    if (track != null) { try { track.stop(); track.release(); } catch (Throwable t) { /* gone already */ } track = null; say("QUIET"); }
    if (volume >= 0) { sh("cmd media_session volume --stream 4 --set " + volume + " 2>/dev/null || media volume --stream 4 --set " + volume); volume = -1; }
  }

  /** what the web wants now: "<uuid> <ring 0|1> <change number>" · another search or no file = stop */
  static String[] order() {
    // an empty file is one that is being written this very moment: look again before taking it for "stop"
    for (int i = 0; i < 20; i++) {
      try (BufferedReader r = new BufferedReader(new FileReader(flag))) { String l = r.readLine(); if (l != null && !l.trim().isEmpty()) return l.trim().split("\\s+"); }
      catch (Exception e) { break; }
      try { Thread.sleep(50); } catch (InterruptedException e) { break; }
    }
    return new String[0];
  }

  static boolean mine(String id) { String[] o = order(); return o.length > 0 && o[0].equals(id); }

  public static void main(String[] a) {
    final String id = a[0];
    final long end = System.nanoTime() + Long.parseLong(a[1]) * 1000000000L;
    log = new File(a[2], "idata-find.log"); flag = new File(a[2], "idata-find");
    if (Looper.getMainLooper() == null) Looper.prepareMainLooper();
    prepare();
    HandlerThread th = new HandlerThread("find");
    th.start();
    new Handler(th.getLooper()).post(() -> run(id, end));
    Looper.loop();
  }

  static void run(String id, long end) {
    BluetoothAdapter bt = null;
    boolean was = true, up = false;
    try {
      bt = BluetoothAdapter.getDefaultAdapter();
      if (bt == null) say("FAIL none");
      else {
        was = bt.isEnabled();
        say("BT " + (was ? "on" : "off"));
        if (turnOn(bt, id)) { up = true; send(bt, id); }
      }
    } catch (Throwable t) { say("FAIL error " + why(t)); }
    // the ring works on its own, so the program stays even when the signal could not start
    long rang = 0;
    for (int n = 1; System.nanoTime() < end; n++) {
      String[] o = order();
      if (o.length == 0 || !o[0].equals(id)) break;
      boolean want = o.length > 1 && o[1].equals("1");
      if (want && rang == 0) { rang = System.nanoTime(); ring(); }
      if (!want) { rang = 0; quiet(); }
      if (rang != 0 && track != null && System.nanoTime() - rang > 60000000000L) quiet();      // never louder than a minute at a time
      // Bluetooth that came on late sends after all; switched off by somebody: said, and sent again when it is back
      if (bt != null && n % 5 == 0) try {
        boolean on = bt.isEnabled();
        if (on && !up) send(bt, id); else if (!on && up) say("FAIL lost");
        up = on;
      } catch (Throwable t) { up = true; say("FAIL error " + why(t)); }
      try { Thread.sleep(400); } catch (InterruptedException e) { break; }
    }
    quiet();
    try { if (adv != null) adv.stopAdvertising(cb); } catch (Throwable t) { /* Bluetooth was turned off meanwhile */ }
    if (bt != null && !was) turnOff(bt);
    say("END");
    System.exit(0);
  }

  static void send(BluetoothAdapter bt, String id) {
    for (int i = 0; i < 12 && (adv = bt.getBluetoothLeAdvertiser()) == null; i++) try { Thread.sleep(250); } catch (InterruptedException e) { return; }
    if (adv == null) { say("FAIL cannot"); return; }
    cb = new AdvertiseCallback() {
      @Override public void onStartSuccess(AdvertiseSettings s) { say("SENDING"); }
      @Override public void onStartFailure(int e) { say("FAIL start " + e); }
    };
    adv.startAdvertising(new AdvertiseSettings.Builder().setAdvertiseMode(AdvertiseSettings.ADVERTISE_MODE_LOW_LATENCY).setTxPowerLevel(AdvertiseSettings.ADVERTISE_TX_POWER_HIGH).setConnectable(false).setTimeout(0).build(),
      new AdvertiseData.Builder().setIncludeDeviceName(false).setIncludeTxPowerLevel(false).addServiceUuid(new ParcelUuid(UUID.fromString(id))).build(), cb);
  }
}
