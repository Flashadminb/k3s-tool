package th.flashbpl.idatatracker;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Typeface;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/**
 * One screen: what the app is doing. The web opens it once at install with the server address and this device's
 * key (am start ... --es url ... --es key ...); after that nobody needs to open it.
 */
public class MainActivity extends Activity {
  private final Handler h = new Handler(Looper.getMainLooper());
  private TextView info;
  private boolean fromInstall;

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    LinearLayout root = new LinearLayout(this);
    root.setOrientation(LinearLayout.VERTICAL);
    int pad = (int) (16 * getResources().getDisplayMetrics().density);
    root.setPadding(pad, pad, pad, pad);
    TextView title = new TextView(this);
    title.setText("IDATA Tracker");
    title.setTextSize(22);
    title.setTypeface(Typeface.DEFAULT_BOLD);
    root.addView(title);
    TextView sub = new TextView(this);
    sub.setText("ส่งว่าเครื่องเกาะ Wi-Fi ตัวไหน ให้ฮับตามหาเครื่องได้ · ไม่เก็บ GPS หรือข้อมูลส่วนตัว");
    root.addView(sub);
    info = new TextView(this);
    info.setTextSize(16);
    info.setPadding(0, pad, 0, pad);
    root.addView(info);
    Button send = new Button(this);
    send.setText("ส่งเดี๋ยวนี้");
    send.setOnClickListener(v -> TrackerService.start(this, "manual"));
    root.addView(send);
    Button close = new Button(this);
    close.setText("ปิดหน้านี้ (แอปยังทำงานอยู่)");
    close.setOnClickListener(v -> finish());
    root.addView(close);
    root.setGravity(Gravity.TOP);
    ScrollView sv = new ScrollView(this);
    sv.addView(root);
    setContentView(sv);
    take(getIntent());
  }

  @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); take(i); }

  private void take(Intent i) {
    String url = i == null ? null : i.getStringExtra("url");
    String key = i == null ? null : i.getStringExtra("key");
    if (url != null && key != null && url.startsWith("https://") && key.length() >= 20) {
      Cfg.setServer(this, url.replaceAll("/+$", ""), key);
      Cfg.setQueue(this, new org.json.JSONArray());
      fromInstall = true;
      TrackerService.start(this, "install");
      h.postDelayed(this::finish, 6000);    // set up from the web: show the result briefly, then get out of the way
    } else TrackerService.start(this, "open");
  }

  private final Runnable tick = new Runnable() {
    @Override public void run() {
      SimpleDateFormat f = new SimpleDateFormat("dd/MM HH:mm:ss", Locale.ROOT);
      String b = Reporter.bssid(MainActivity.this);
      long ok = Cfg.lastOk(MainActivity.this);
      StringBuilder s = new StringBuilder();
      s.append(Cfg.ready(MainActivity.this) ? "✓ ลงทะเบียนแล้ว" : "✗ ยังไม่ได้ลงทะเบียน (ลงแอปผ่านเว็บ IDATA TOOLS)").append('\n');
      s.append("Location: ").append(Reporter.locationOn(MainActivity.this) ? "เปิด" : "ปิด (ต้องเปิด ไม่งั้นอ่าน AP ไม่ได้)").append('\n');
      s.append("AP ตอนนี้: ").append(b.isEmpty() ? "ไม่ได้ต่อ Wi-Fi" : b.equals(Reporter.NO_MAC) ? "อ่านไม่ได้ (Location ปิด/ไม่มีสิทธิ์)" : b).append('\n');
      s.append("ส่งสำเร็จล่าสุด: ").append(ok == 0 ? "-" : f.format(new Date(ok))).append('\n');
      long at = Cfg.statusAt(MainActivity.this);
      s.append("ล่าสุด: ").append(at == 0 ? "-" : f.format(new Date(at)) + " " + Cfg.status(MainActivity.this)).append('\n');
      s.append("รอส่ง: ").append(Cfg.queue(MainActivity.this).length()).append(" · ส่งทุก ").append(Cfg.interval(MainActivity.this) / 60.0).append(" นาที");
      if (fromInstall) s.append("\n\nตั้งค่าจากเว็บแล้ว หน้านี้จะปิดเอง");
      info.setText(s);
      h.postDelayed(this, 2000);
    }
  };

  @Override protected void onResume() { super.onResume(); tick.run(); }
  @Override protected void onPause() { h.removeCallbacks(tick); super.onPause(); }
}
