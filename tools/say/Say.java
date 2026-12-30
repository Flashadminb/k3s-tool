import android.app.Application;
import android.content.AttributionSource;
import android.content.Context;
import android.content.ContextWrapper;
import android.content.pm.ApplicationInfo;
import android.media.AudioAttributes;
import android.media.AudioFormat;
import android.media.AudioTrack;
import android.os.Binder;
import android.os.Build;
import android.os.IBinder;
import android.os.Looper;
import android.os.Process;
import java.io.BufferedReader;
import java.io.File;
import java.io.FileReader;
import java.io.InputStreamReader;
import java.io.RandomAccessFile;
import java.lang.reflect.Constructor;
import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Shows a short text on top of whatever is on the screen (Android's own "toast") and sounds an alarm. Not an app: nothing is installed. The
 * low-battery watchman (src/battwarn.js) and the one of the power button (src/pwralarm.js) run it as the shell user:
 *   CLASSPATH=/data/local/tmp/idata-batt.jar app_process / Say TEXT SECONDS [TIMES [SOUND [RING]]]
 * SOUND is a file with bare 16-bit samples, 22050 a second, one channel; without a readable one it beeps.
 * RING is a file that says when: while it is empty everything is made ready but nothing is seen or heard, once something is in it the
 * alarm starts, and when it is gone the alarm ends, though never within its first 3 seconds. Gone before the start: nothing happens at all.
 * What is in it: "go", or "go 40" for 40% as loud, which may change while it sounds; "stop" ends it at once (from the web page).
 * A message in the notification list is not seen on a device whose home app hides that list. This leaves the home app as it is and asks the
 * notification service in the ordinary way, which says no when messages of the shell are switched off. Prints one line for each:
 *   SAID, or NONE and why (Android 10 and older: only a real app can show one)
 *   RANG (its own beeps) or SPOKE (the file), or NORING and why. The alarm volume goes up for these seconds and is put back
 */
public class Say {
    public static void main(final String[] a) {
        Looper.prepareMainLooper();
        final int times = a.length > 2 ? Integer.parseInt(a[2]) : 0;
        if (a.length > 4) ring = new File(a[4]);
        Thread t = new Thread(new Runnable() { @Override public void run() { ring(times, a.length > 3 ? a[3] : ""); } });
        if (times > 0) t.start();
        try {
            if (!go()) System.exit(0);      // the volume has not been touched yet
            long end = System.currentTimeMillis() + Integer.parseInt(a[1]) * 1000L;
            show(a[0]);
            line("SAID");
            // one stays for 3.5 s; the next one follows it
            while (System.currentTimeMillis() + 3500 < end) { for (int i = 0; i < 34 && !over(); i++) Thread.sleep(100); if (over()) break; show(a[0]); }
        } catch (Throwable e) { line("NONE " + why(e)); }
        // a device whose sound system hangs does not keep this program, nor the loud volume
        try { t.join(30000); if (t.isAlive()) line("NORING stuck"); } catch (InterruptedException e) { /* ends below */ }
        if (back != null) try { volume(back); } catch (Exception e) { /* it stays loud */ }
        System.exit(0);
    }

    static File ring;
    static volatile long began;
    /** waits for the start. false = called off */
    static boolean go() throws Exception {
        while (ring != null && ring.length() == 0) { if (!ring.exists()) return false; Thread.sleep(20); }
        if (began == 0) began = System.currentTimeMillis();
        return true;
    }
    static volatile boolean stop;
    /** how loud (1 = full). Also sees the word that ends it */
    static float loud(float now) {
        if (ring != null && ring.exists()) try {
            BufferedReader r = new BufferedReader(new FileReader(ring));
            String l = r.readLine();
            r.close();
            if (l != null && l.startsWith("stop")) stop = true;
            if (l != null && l.startsWith("go ")) return Integer.parseInt(l.substring(3).trim()) / 100f;
        } catch (Exception e) { /* being written just now */ }
        return now;
    }
    static boolean over() { return stop || ring != null && began > 0 && System.currentTimeMillis() - began > 3000 && !ring.exists(); }

    static synchronized void line(String s) { System.out.println(s); }

    static String why(Throwable e) {
        while (e.getCause() != null) e = e.getCause();
        return String.valueOf(e).replace('\n', ' ');
    }

    static void show(String text) throws Exception {
        IBinder b = (IBinder) Class.forName("android.os.ServiceManager").getMethod("getService", String.class).invoke(null, "notification");
        Object svc = Class.forName("android.app.INotificationManager$Stub").getMethod("asInterface", IBinder.class).invoke(null, b);
        for (Method m : svc.getClass().getMethods()) {
            if (!m.getName().equals("enqueueTextToast")) continue;
            // the arguments are told apart by their type: newer versions have more of them
            Class<?>[] t = m.getParameterTypes();
            Object[] v = new Object[t.length];
            int ints = 0;
            for (int i = 0; i < t.length; i++) {
                if (t[i] == String.class) v[i] = "com.android.shell";
                else if (t[i] == IBinder.class) v[i] = new Binder();
                else if (t[i] == CharSequence.class) v[i] = text;
                else if (t[i] == int.class) v[i] = ints++ == 0 ? 1 : 0;      // long, on the main screen
                else if (t[i] == boolean.class) v[i] = false;
                else v[i] = null;                                            // nobody to call back
            }
            if (Boolean.FALSE.equals(m.invoke(svc, v))) throw new Exception("refused");
            return;
        }
        throw new Exception("this Android has no such way");
    }

    static String sh(String cmd) throws Exception {
        StringBuilder b = new StringBuilder();
        java.lang.Process p = new ProcessBuilder("sh", "-c", cmd).redirectErrorStream(true).start();
        BufferedReader r = new BufferedReader(new InputStreamReader(p.getInputStream()));
        for (String l; (l = r.readLine()) != null; ) b.append(l).append('\n');
        p.waitFor();
        return b.toString();
    }
    static void volume(String v) throws Exception { sh("cmd media_session volume --stream 4 --set " + v + " 2>/dev/null || media volume --stream 4 --set " + v); }

    static final int RATE = 22050;
    /** the alarm volume from before */
    static volatile String back;
    static short[] load(String file) {
        try {
            RandomAccessFile f = new RandomAccessFile(file, "r");
            byte[] b = new byte[(int) f.length()];
            f.readFully(b);
            f.close();
            short[] s = new short[b.length / 2];
            ByteBuffer.wrap(b).order(ByteOrder.LITTLE_ENDIAN).asShortBuffer().get(s);
            return s;
        } catch (Throwable e) { return new short[0]; }
    }
    /** two times three short high tones: another sound than the one of a lost device */
    static short[] beeps() {
        short[] s = new short[RATE * 28 / 10];
        for (int i = 0; i < s.length; i++) {
            double t = i / (double) RATE % 1.4, v = t < .9 && t % .3 < .2 ? Math.sin(2 * Math.PI * 2700 * t) : 0;
            s[i] = (short) (Math.signum(v) * Math.pow(Math.abs(v), .5) * 30000);
        }
        return s;
    }

    /** the sound n times, as an alarm: heard also when the device is on silent */
    static void ring(int n, String file) {
        try {
            Looper.prepare();
            if (Build.VERSION.SDK_INT >= 31) name();
            short[] s = load(file);
            boolean own = s.length < RATE / 10;
            if (own) s = beeps();
            AudioTrack t = new AudioTrack(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build(),
                new AudioFormat.Builder().setSampleRate(RATE).setEncoding(AudioFormat.ENCODING_PCM_16BIT).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build(), Math.max(RATE, 2 * AudioTrack.getMinBufferSize(RATE, AudioFormat.CHANNEL_OUT_MONO, AudioFormat.ENCODING_PCM_16BIT)), AudioTrack.MODE_STREAM, 0);
            String now = sh("cmd media_session volume --stream 4 --get 2>/dev/null || media volume --stream 4 --get");
            Matcher is = Pattern.compile("volume is (\\d+) in range \\[\\d+\\.\\.(\\d+)\\]").matcher(now);
            final String max = is.find() ? is.group(2) : null;
            if (!go()) return;
            if (max != null) back = is.group(1);
            Thread up = null;
            if (max != null && ring == null) volume(max);
            float g = loud(1);
            if (g != 1) t.setVolume(g);
            t.play();
            for (int i = 0; i < n && !over(); i++) {
                // it does not wait for the volume, and somebody holding the volume button down does not keep it low
                if (max != null && ring != null) { up = new Thread(new Runnable() { @Override public void run() { try { volume(max); } catch (Exception e) { /* as loud as it was */ } } }); up.start(); }
                for (int at = 0; at < s.length && !over(); ) { float h = loud(g); if (h != g) t.setVolume(g = h); int w = t.write(s, at, Math.min(RATE / 10, s.length - at)); if (w <= 0) throw new Exception("not played"); at += w; }
                if (i == 0) line(own ? "RANG" : "SPOKE");
            }
            if (up != null) up.join(5000);      // else it could turn the volume up again after it was put back
            if (over()) { t.pause(); t.flush(); } else { t.stop(); Thread.sleep(1200); }      // stop: what is written already still plays
            t.release();
        } catch (Throwable e) { line("NORING " + why(e)); }
    }

    /** from Android 12 on the sound calls ask who is playing. A program started this way has no app behind it: it is the ADB shell, and says so */
    static void name() throws Exception {
        Class<?> at = Class.forName("android.app.ActivityThread"), bind = Class.forName("android.app.ActivityThread$AppBindData");
        Constructor<?> c = at.getDeclaredConstructor(), bc = bind.getDeclaredConstructor();
        c.setAccessible(true); bc.setAccessible(true);
        Object thread = c.newInstance(), bound = bc.newInstance();
        set(at, "sCurrentActivityThread", null, thread);
        ApplicationInfo info = new ApplicationInfo();
        info.packageName = "com.android.shell"; info.uid = Process.myUid();
        set(bind, "appInfo", bound, info);
        set(at, "mBoundApplication", thread, bound);
        Application app = new Application();
        set(ContextWrapper.class, "mBase", app, new Shell((Context) at.getDeclaredMethod("getSystemContext").invoke(thread)));
        set(at, "mInitialApplication", thread, app);
    }
    static void set(Class<?> c, String field, Object on, Object v) throws Exception { Field f = c.getDeclaredField(field); f.setAccessible(true); f.set(on, v); }

    static final class Shell extends ContextWrapper {
        Shell(Context base) { super(base); }
        @Override public String getPackageName() { return "com.android.shell"; }
        @Override public String getOpPackageName() { return "com.android.shell"; }
        @Override public Context getApplicationContext() { return this; }
        @Override public AttributionSource getAttributionSource() { return new AttributionSource.Builder(Process.myUid()).setPackageName("com.android.shell").build(); }
    }
}
