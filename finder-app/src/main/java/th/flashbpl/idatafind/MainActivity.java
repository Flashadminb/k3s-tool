package th.flashbpl.idatafind;

import android.Manifest;
import android.app.Activity;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothManager;
import android.bluetooth.le.BluetoothLeScanner;
import android.bluetooth.le.ScanCallback;
import android.bluetooth.le.ScanFilter;
import android.bluetooth.le.ScanResult;
import android.bluetooth.le.ScanSettings;
import android.content.Context;
import android.content.Intent;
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
    @JavascriptInterface public void stop() { ui.post(MainActivity.this::quit); }
  }
  void js(String code) { web.evaluateJavascript("window.__find&&__find." + code, null); }
  void tell(String s) { if (!s.equals(told)) { told = s; js("state('" + s + "')"); } }

  String[] perms() { return Build.VERSION.SDK_INT >= 31 ? new String[] { Manifest.permission.BLUETOOTH_SCAN } : new String[] { Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION }; }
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
    if (want == null || !front) return;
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
  void quit() { want = null; told = ""; ui.removeCallbacks(look); halt(); }

  @Override public void onRequestPermissionsResult(int c, String[] p, int[] g) { listen(); }
  @Override protected void onResume() { super.onResume(); front = true; web.onResume(); listen(); }
  @Override protected void onPause() { front = false; halt(); ui.removeCallbacks(look); web.onPause(); super.onPause(); }
  @Override protected void onDestroy() { quit(); web.destroy(); super.onDestroy(); }
}
