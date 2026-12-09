package no.haugemaskin.mobil;

import android.app.admin.DeviceAdminReceiver;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;

/**
 * Mottakeren som gjør appen til enhetseier. Nettbrettet settes opp enten med
 * QR-koden i docs/nettbrett.md (se KioskOppsett), eller med
 *
 *   adb shell dpm set-device-owner no.haugemaskin.nettbrett/no.haugemaskin.mobil.KioskAdmin
 *
 * Deretter er det KioskPlugin som låser nettbrettet.
 */
public class KioskAdmin extends DeviceAdminReceiver {

    static ComponentName navn(Context ctx) {
        return new ComponentName(ctx, KioskAdmin.class);
    }

    /** QR-oppsettet er ferdig. På eldre Android, der KioskOppsett ikke blir spurt, er det her appen blir hjem-skjerm. */
    @Override
    public void onProfileProvisioningComplete(Context ctx, Intent intent) {
        KioskOppsett.gjorTilHjem(ctx);
    }
}
