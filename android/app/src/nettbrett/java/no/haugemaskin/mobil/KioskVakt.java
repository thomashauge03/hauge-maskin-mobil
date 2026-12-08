package no.haugemaskin.mobil;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.util.Log;

/**
 * Låser nettbrettet igjen når de 15 minuttene er ute, også om admin har gått
 * fra det inne i Innstillinger.
 *
 * En tidtaker inne i appen holder ikke: Android fryser apper som ligger i
 * bakgrunnen, og da går den aldri av. En alarm i systemet vekker denne
 * mottakeren, som henter appen fram som hjem-skjerm – og KioskPlugin låser
 * når den kommer fram. Som enhetseier får appen starte en skjerm fra
 * bakgrunnen.
 */
public class KioskVakt extends BroadcastReceiver {

    private static final String TAG = "HmKiosk";

    @Override
    public void onReceive(Context ctx, Intent intent) {
        try {
            Intent h = new Intent(Intent.ACTION_MAIN);
            h.addCategory(Intent.CATEGORY_HOME);
            h.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(h);
        } catch (Exception e) {
            // Da låses det neste gang noen trykker Hjem
            Log.w(TAG, "vakt", e);
        }
    }

    /** Vekk oss ved naarMs (klokketid). Et halvt minutts slingringsmonn. */
    static void planlegg(Context ctx, long naarMs) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am != null) am.setWindow(AlarmManager.RTC_WAKEUP, naarMs, 30_000L, vekker(ctx));
    }

    static void avlys(Context ctx) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am != null) am.cancel(vekker(ctx));
    }

    private static PendingIntent vekker(Context ctx) {
        Intent i = new Intent(ctx, KioskVakt.class);
        return PendingIntent.getBroadcast(ctx, 0, i,
            PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }
}
