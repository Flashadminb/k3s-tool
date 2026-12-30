package th.flashbpl.idatafind;

import android.Manifest;
import android.app.Activity;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothManager;
import android.bluetooth.BluetoothSocket;
import android.bluetooth.le.BluetoothLeScanner;
import android.bluetooth.le.ScanCallback;
import android.bluetooth.le.ScanFilter;
import android.bluetooth.le.ScanResult;
import android.bluetooth.le.ScanSettings;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.location.LocationManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.ParcelUuid;
import android.os.SystemClock;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Shows /f/<code> of our own site and nothing else; the page asks it to listen for one signal code and gets the strength back. */
public class MainActivity extends Activity {
  static final String SITE = "https://idata-tools.flashbplbhub.workers.dev";
  static final Pattern LINK = Pattern.compile("^idatafind://f/([\\w-]{22})/?$");
  static final long AGAIN = 20 * 60000;          // Android turns a scan older than 30 minutes down: start it anew before that
  final Handler ui = new Handler(Looper.getMainLooper());
  WebView web;
  UUID want;                                     // the code being listened for, null = not listening
  BluetoothLeScanner scanner;
  boolean front, asked;
  static long gone;                              // when the phone last ended the page by itself
  String told = "";

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    web = new WebView(this);
    web.setBackgroundColor(0xff030812);
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setMediaPlaybackRequiresUserGesture(false);
    s.setAllowFileAccess(false);
    s.setAllowContentAccess(false);
    web.addJavascriptInterface(new Bridge(), "IdataFind");
    web.setWebViewClient(new WebViewClient() {
      // our own search page stays here; anything else opens in the phone's browser
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
        if (r.getUrl().toString().startsWith(SITE + "/f/")) return false;
        try { startActivity(new Intent(Intent.ACTION_VIEW, r.getUrl())); } catch (Exception e) { /* nothing can open it */ }
        return true;
      }
      // the phone was short of memory and ended the page: open the same search again instead of closing the app
      @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
        quit(); long now = SystemClock.elapsedRealtime(); boolean twice = gone > 0 && now - gone < 30000; gone = now;
        if (twice) finish(); else ui.post(MainActivity.this::recreate);      // twice in a row: this phone cannot show it, do not go round in circles
        return true;
      }
      @Override public void onPageStarted(WebView v, String u, android.graphics.Bitmap i) { quit(); }
    });
    setContentView(web);
    open(getIntent());
  }
  @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); setIntent(i); open(i); }

  void open(Intent i) {
    Uri u = i == null ? null : i.getData();
    Matcher m = LINK.matcher(u == null ? "" : u.toString());
    if (m.matches()) web.loadUrl(SITE + "/f/" + m.group(1));
    else if (web.getUrl() == null) web.loadDataWithBaseURL(null, "<!doctype html><meta name=viewport content='width=device-width'><body style='background:#030812;color:#eaf4ff;font:18px/1.6 sans-serif;padding:28px 22px'><h2 style='color:#22e6ff'>IDATA ตามหา</h2><p>ใช้กล้องมือถือสแกน QR ที่หน้าคอม แล้วกด <b>เปิดในแอป</b></p>", "text/html", "utf-8", null);
  }

  /** what the page may ask for. Only a code goes in; only strengths and one word about the phone's Bluetooth come out */
  class Bridge {
    @JavascriptInterface public void start(String uuid) {
      final UUID u; try { u = UUID.fromString(uuid); } catch (Exception e) { return; }
      ui.post(() -> { quit(); want = u; asked = false; listen(); });
    }
    @JavascriptInterface public void call(String addr) {
      if (addr == null || !BluetoothAdapter.checkBluetoothAddress(addr)) return;
      ui.post(() -> { hangUp(); number = addr; askedCall = false; dial(); });
    }
    @JavascriptInterface public void hang() { ui.post(MainActivity.this::hangUp); }
    @JavascriptInterface public void stop() { ui.post(MainActivity.this::quit); }
  }
  void js(String code) { web.evaluateJavascript("window.__find&&__find." + code, null); }
  void tell(String s) { if (!s.equals(told)) { told = s; js("state('" + s + "')"); } }

  String[] perms() { return Build.VERSION.SDK_INT >= 31 ? new String[] { Manifest.permission.BLUETOOTH_SCAN, Manifest.permission.BLUETOOTH_CONNECT } : new String[] { Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION }; }
  boolean allowed() { return checkSelfPermission(perms()[0]) == PackageManager.PERMISSION_GRANTED; }
  boolean locationOn() {
    if (Build.VERSION.SDK_INT >= 31) return true;
    LocationManager l = (LocationManager) getSystemService(Context.LOCATION_SERVICE);
    try { return l.isProviderEnabled(LocationManager.GPS_PROVIDER) || l.isProviderEnabled(LocationManager.NETWORK_PROVIDER); } catch (Exception e) { return true; }
  }

  final Runnable look = this::listen, renew = () -> { halt(); listen(); };
  /** starts listening as soon as the phone allows it, and keeps an eye on what stops it (Bluetooth switched off, no permission) */
  void listen() {
    ui.removeCallbacks(look);
    if (want == null || !front || ringing) return;
    BluetoothManager bm = (BluetoothManager) getSystemService(Context.BLUETOOTH_SERVICE);
    BluetoothAdapter a = bm == null ? null : bm.getAdapter();
    if (a == null || !getPackageManager().hasSystemFeature(PackageManager.FEATURE_BLUETOOTH_LE)) { tell("none"); return; }
    if (!allowed()) { tell("perm"); if (!asked) { asked = true; requestPermissions(perms(), 1); } }
    else if (!a.isEnabled()) { halt(); tell("off"); }
    else if (!locationOn()) { halt(); tell("loc"); }
    else if (scanner == null) {
      BluetoothLeScanner s = a.getBluetoothLeScanner();
      if (s != null) try {
        List<ScanFilter> f = new ArrayList<>(Collections.singletonList(new ScanFilter.Builder().setServiceUuid(new ParcelUuid(want)).build()));
        s.startScan(f, new ScanSettings.Builder().setScanMode(ScanSettings.SCAN_MODE_LOW_LATENCY).setCallbackType(ScanSettings.CALLBACK_TYPE_ALL_MATCHES).setMatchMode(ScanSettings.MATCH_MODE_AGGRESSIVE).setReportDelay(0).build(), hear);
        scanner = s; ui.postDelayed(renew, AGAIN); tell("ok");
      } catch (SecurityException e) { tell("perm"); }
    }
    ui.postDelayed(look, 2000);
  }
  final ScanCallback hear = new ScanCallback() {
    @Override public void onScanResult(int type, ScanResult r) { final int v = r.getRssi(); ui.post(() -> js("adv(" + v + ")")); }
    @Override public void onScanFailed(int e) { ui.post(() -> { scanner = null; tell("scan " + e); }); }
  };
  void halt() {
    ui.removeCallbacks(renew);
    if (scanner != null) try { scanner.stopScan(hear); } catch (Exception e) { /* Bluetooth is off already */ }
    scanner = null;
  }

  /* ---- calling a device by its number, the way a car looks for its phone: it shows nothing on the device. A link that comes
     up is the answer; there is no strength to be had. Two ways by turns: asking which services it has, and knocking at one of
     them. The listening for a signal rests meanwhile: both use the same radio, and it leaves the call hardly any time ---- */
  static final long RING = 10000, REST = 5000;
  static final UUID DOOR = UUID.fromString("00001101-0000-1000-8000-00805f9b34fb");
  String number, how = "", notes = "";           // whom to call, null = nobody
  boolean linked, ringing, askedCall, listening;
  int turn;
  long since;
  BluetoothDevice there;
  final Runnable dialAgain = this::dial, noAnswer = () -> done(false), peek = this::peek;
  void dial() {
    ui.removeCallbacks(dialAgain);
    if (number == null || !front || ringing) return;
    BluetoothManager bm = (BluetoothManager) getSystemService(Context.BLUETOOTH_SERVICE);
    BluetoothAdapter a = bm == null ? null : bm.getAdapter();
    if (Build.VERSION.SDK_INT >= 31 && checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT) != PackageManager.PERMISSION_GRANTED) {
      js("called(-1)");
      if (!askedCall) { askedCall = true; requestPermissions(perms(), 1); }
    } else if (a != null && a.isEnabled()) try {
      if (!listening) {
        IntentFilter f = new IntentFilter(BluetoothDevice.ACTION_ACL_CONNECTED); f.addAction(BluetoothDevice.ACTION_ACL_DISCONNECTED); f.addAction(BluetoothDevice.ACTION_UUID);
        // only the system can send these three; they come from its Bluetooth part, which a closed receiver would not hear
        if (Build.VERSION.SDK_INT >= 33) registerReceiver(line, f, Context.RECEIVER_EXPORTED); else registerReceiver(line, f);
        listening = true;
      }
      try { a.cancelDiscovery(); } catch (SecurityException e) { /* not allowed to look around: nothing to stop then */ }
      halt();
      there = a.getRemoteDevice(number); notes = ""; since = SystemClock.elapsedRealtime();
      boolean ask = turn++ % 2 == 0; how = ask ? "A" : "B";
      if (!ask) knock(there); else if (!there.fetchUuidsWithSdp()) { js("called(-2)"); ui.postDelayed(dialAgain, REST); listen(); return; }
      ringing = true; ui.postDelayed(noAnswer, RING); peek();
      return;
    } catch (SecurityException e) { js("called(-1)"); }
    ui.postDelayed(dialAgain, REST);
  }
  void note(String s) { notes += " " + s + "@" + (SystemClock.elapsedRealtime() - since) / 100 / 10f; }
  /** no pairing is asked for; that nothing opens is expected, only the link on the way there counts */
  void knock(BluetoothDevice d) {
    new Thread(() -> {
      String end = "open";
      try (BluetoothSocket s = d.createInsecureRfcommSocketToServiceRecord(DOOR)) { s.connect(); }
      catch (Exception e) { end = String.valueOf(e.getMessage()); }
      final String w = end;
      ui.post(() -> { if (d != there || !ringing || !"B".equals(how)) return; note(w.length() > 34 ? w.substring(0, 34) : w); if (w.equals("open")) done(true); });
    }).start();
  }
  /** asks the system too whether the link is up, should its message not reach us */
  void peek() {
    ui.removeCallbacks(peek);
    if (!ringing || there == null) return;
    try { if (Boolean.TRUE.equals(BluetoothDevice.class.getMethod("isConnected").invoke(there))) { note("up"); done(true); return; } } catch (Exception e) { /* not told on this Android */ }
    ui.postDelayed(peek, 400);
  }
  /** one call is over: told to the page with what happened, and the next one follows after a pause in which the signal is listened for */
  void done(boolean yes) {
    if (!ringing) return;
    ringing = false; ui.removeCallbacks(noAnswer); ui.removeCallbacks(peek);
    String bond = "?"; try { bond = there.getBondState() == BluetoothDevice.BOND_BONDED ? "1" : "0"; } catch (SecurityException e) { /* shown as unknown */ }
    js("called(" + (yes ? 1 : 0) + ",'" + (how + " pair" + bond + notes).replaceAll("[^\\w .,:;@()\\-]", "") + "')");
    ui.removeCallbacks(dialAgain); ui.postDelayed(dialAgain, yes ? REST * 2 : REST); listen();
  }
  final BroadcastReceiver line = new BroadcastReceiver() {
    @Override public void onReceive(Context c, Intent i) {
      BluetoothDevice d = i.getParcelableExtra(BluetoothDevice.EXTRA_DEVICE);
      if (d == null || number == null || !number.equalsIgnoreCase(d.getAddress())) return;
      String s = i.getAction();
      if (BluetoothDevice.ACTION_ACL_CONNECTED.equals(s)) { linked = true; note("link"); done(true); }
      else if (BluetoothDevice.ACTION_ACL_DISCONNECTED.equals(s)) { linked = false; note("cut"); }
      // the phone may give an old list when nobody answered: only the link itself counts, and it may still come
      else if (BluetoothDevice.ACTION_UUID.equals(s)) { android.os.Parcelable[] l = i.getParcelableArrayExtra(BluetoothDevice.EXTRA_UUID); note("list" + (l == null ? 0 : l.length)); }
    }
  };
  void hush() {
    ringing = false; linked = false; ui.removeCallbacks(dialAgain); ui.removeCallbacks(noAnswer); ui.removeCallbacks(peek); there = null;
    if (listening) { listening = false; try { unregisterReceiver(line); } catch (Exception e) { /* gone already */ } }
  }
  /** not called hang(): inside Bridge that name is the page's own order, which runs a moment later and ended every call at once */
  void hangUp() { number = null; turn = 0; hush(); listen(); }

  void quit() { want = null; hangUp(); told = ""; ui.removeCallbacks(look); halt(); }

  @Override public void onRequestPermissionsResult(int c, String[] p, int[] g) { listen(); dial(); }
  @Override protected void onResume() { super.onResume(); front = true; web.onResume(); listen(); dial(); }
  @Override protected void onPause() { front = false; halt(); hush(); ui.removeCallbacks(look); web.onPause(); super.onPause(); }
  @Override protected void onDestroy() { quit(); web.destroy(); super.onDestroy(); }
}
