package no.haugemaskin.mobil;

import android.app.admin.DeviceAdminReceiver;
import android.content.ComponentName;
import android.content.Context;

/**
 * Mottakeren som gjør appen til enhetseier. Den gjør ingenting selv – det er
 * at den finnes, og at nettbrettet er satt opp med
 *
 *   adb shell dpm set-device-owner no.haugemaskin.nettbrett/no.haugemaskin.mobil.KioskAdmin
 *
 * som lar KioskPlugin låse nettbrettet. Se docs/nettbrett.md.
 */
public class KioskAdmin extends DeviceAdminReceiver {

    static ComponentName navn(Context ctx) {
        return new ComponentName(ctx, KioskAdmin.class);
    }
}
