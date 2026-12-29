import android.os.Binder;
import android.os.IBinder;
import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Method;

/**
 * Shows a short text on top of whatever is on the screen: Android's own "toast". Not an app: nothing is installed. The low-battery watchman
 * (src/battwarn.js) runs it as the shell user:
 *   CLASSPATH=/data/local/tmp/idata-batt.jar app_process / Say TEXT SECONDS
 * A message in the notification list is not seen on a device whose home app hides that list. This leaves the home app as it is and asks the
 * notification service in the ordinary way, which says no when messages of the shell are switched off. Prints SAID, or NONE and why
 * (Android 10 and older: only a real app can show one).
 */
public class Say {
    public static void main(String[] a) {
        String say;
        try {
            long end = System.currentTimeMillis() + Integer.parseInt(a[1]) * 1000L;
            say = show(a[0]);
            System.out.println(say);
            // one stays for 3.5 s; the next one follows it
            while (say.equals("SAID") && System.currentTimeMillis() + 3500 < end) { Thread.sleep(3400); say = show(a[0]); }
        } catch (InvocationTargetException e) { System.out.println(("NONE " + e.getCause()).replace('\n', ' ')); } catch (Throwable e) { System.out.println(("NONE " + e).replace('\n', ' ')); }
        System.exit(0);
    }

    static String show(String text) throws Exception {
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
            Object r = m.invoke(svc, v);
            return Boolean.FALSE.equals(r) ? "NONE refused" : "SAID";
        }
        return "NONE this Android has no such way";
    }
}
