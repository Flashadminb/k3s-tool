import android.graphics.Rect;
import android.os.Binder;
import android.os.Bundle;
import android.os.IBinder;
import android.os.IInterface;
import android.os.Parcel;
import android.os.ParcelFileDescriptor;
import java.io.FileInputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.lang.reflect.InvocationHandler;
import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

/**
 * Sets a picture as the wallpaper (home + lock screen) without opening any screen. Not an app: nothing is installed. The page puts it in
 * /data/local/tmp, runs it once as the shell user and removes it:
 *   CLASSPATH=/data/local/tmp/idata-wall.jar app_process / Wall PICTURE
 * It asks Android's own wallpaper service, with the permission the shell user has from Android 10 on (SET_WALLPAPER). The service itself says no
 * when the company forbids changing the wallpaper (no_set_wallpaper). Prints one line: SET, LATE (handed over, not confirmed in time), DENIED
 * (forbidden by a rule) or ERR and why (Android 9 and older: no permission).
 */
public class Wall {
    public static void main(String[] a) {
        String say;
        try { say = set(a[0]); } catch (InvocationTargetException e) { say = "ERR " + e.getCause(); } catch (Throwable e) { say = "ERR " + e; }
        System.out.println(say.replace('\n', ' '));
        System.exit(0);
    }

    static String set(String file) throws Exception {
        IBinder b = (IBinder) Class.forName("android.os.ServiceManager").getMethod("getService", String.class).invoke(null, "wallpaper");
        Object svc = Class.forName("android.app.IWallpaperManager$Stub").getMethod("asInterface", IBinder.class).invoke(null, b);
        final CountDownLatch done = new CountDownLatch(1);
        for (Method m : svc.getClass().getMethods()) {
            if (!m.getName().equals("setWallpaper")) continue;
            // the arguments are told apart by their type: older versions have fewer of them
            Class<?>[] t = m.getParameterTypes();
            Object[] v = new Object[t.length];
            int strings = 0, ints = 0;
            for (int i = 0; i < t.length; i++) {
                if (t[i] == String.class) v[i] = strings++ == 0 ? null : "com.android.shell";
                else if (t[i] == int.class) v[i] = ints++ == 0 ? 3 : 0;      // home + lock screen, then user 0
                else if (t[i] == boolean.class) v[i] = true;
                else if (t[i] == Bundle.class) v[i] = new Bundle();
                else if (t[i] == Rect.class) v[i] = null;                    // the whole picture
                else v[i] = told(t[i], done);
            }
            ParcelFileDescriptor fd = (ParcelFileDescriptor) m.invoke(svc, v);
            if (fd == null) return "DENIED";
            try (InputStream in = new FileInputStream(file); OutputStream out = new ParcelFileDescriptor.AutoCloseOutputStream(fd)) {
                byte[] buf = new byte[65536];
                for (int n; (n = in.read(buf)) > 0; ) out.write(buf, 0, n);
            }
            return done.await(15, TimeUnit.SECONDS) ? "SET" : "LATE";
        }
        return "ERR no setWallpaper";
    }

    /** The service's "it has changed" call: the first message of its callback */
    static Object told(Class<?> type, final CountDownLatch done) {
        final Binder me = new Binder() {
            @Override protected boolean onTransact(int code, Parcel data, Parcel reply, int flags) {
                if (code == IBinder.FIRST_CALL_TRANSACTION) done.countDown();
                return true;
            }
        };
        return Proxy.newProxyInstance(Wall.class.getClassLoader(), new Class<?>[] { type, IInterface.class }, new InvocationHandler() {
            @Override public Object invoke(Object p, Method m, Object[] args) { return m.getName().equals("asBinder") ? me : null; }
        });
    }
}
