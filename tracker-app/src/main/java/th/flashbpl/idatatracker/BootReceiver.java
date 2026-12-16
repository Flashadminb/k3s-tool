package th.flashbpl.idatatracker;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Starts reporting again after the device restarts or the app is updated. */
public class BootReceiver extends BroadcastReceiver {
  @Override public void onReceive(Context c, Intent i) {
    String a = i.getAction();
    TrackerService.start(c, Intent.ACTION_MY_PACKAGE_REPLACED.equals(a) ? "update" : "boot");
  }
}
