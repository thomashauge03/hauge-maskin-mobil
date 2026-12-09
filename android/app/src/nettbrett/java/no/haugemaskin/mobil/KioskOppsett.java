package no.haugemaskin.mobil;

import android.app.Activity;
import android.app.admin.DevicePolicyManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.os.Bundle;
import android.util.Log;

/**
 * Oppsett med QR-kode: et nytt eller tilbakestilt nettbrett trykkes seks
 * ganger på velkomstskjermen, skanner koden fra docs/nettbrett.md og henter
 * appen selv. Ingen PC, kabel eller adb.
 *
 * Fra Android 10 spør oppsettet appen om to ting, og uten svar stopper det:
 *  - GET_PROVISIONING_MODE: hva slags oppsett? Svar: hele nettbrettet
 *    (fully managed), så appen blir enhetseier.
 *  - ADMIN_POLICY_COMPLIANCE: er appen klar? Da er den alt enhetseier, og
 *    gjør appen til fast hjem-skjerm, så nettbrettet starter rett i den når
 *    oppsettet er ferdig. Låsen selv tar KioskPlugin seg av ved første start.
 *
 * Bare Android-oppsettet når denne skjermen: den krever BIND_DEVICE_ADMIN.
 */
public class KioskOppsett extends Activity {

    private static final String TAG = "HmKiosk";
    private static final String HENT_MODUS = "android.app.action.GET_PROVISIONING_MODE";
    private static final String EKSTRA_MODUS = "android.app.extra.PROVISIONING_MODE";
    private static final int HELE_ENHETEN = 1; // PROVISIONING_MODE_FULLY_MANAGED_DEVICE

    @Override
    protected void onCreate(Bundle lagret) {
        super.onCreate(lagret);
        if (HENT_MODUS.equals(getIntent().getAction())) {
            Intent svar = new Intent();
            svar.putExtra(EKSTRA_MODUS, HELE_ENHETEN);
            setResult(RESULT_OK, svar);
        } else {
            gjorTilHjem(this);
            setResult(RESULT_OK);
        }
        finish();
    }

    /** Appen som fast hjem-skjerm. Kalles også fra KioskAdmin på eldre Android. */
    static void gjorTilHjem(Context ctx) {
        try {
            DevicePolicyManager dpm = (DevicePolicyManager) ctx.getSystemService(Context.DEVICE_POLICY_SERVICE);
            if (dpm == null || !dpm.isDeviceOwnerApp(ctx.getPackageName())) return;
            IntentFilter hjem = new IntentFilter(Intent.ACTION_MAIN);
            hjem.addCategory(Intent.CATEGORY_HOME);
            hjem.addCategory(Intent.CATEGORY_DEFAULT);
            dpm.addPersistentPreferredActivity(KioskAdmin.navn(ctx), hjem,
                new ComponentName(ctx, MainActivity.class));
        } catch (Exception e) {
            // Da blir den hjem-skjerm første gang appen åpnes, som før
            Log.w(TAG, "oppsett: hjem", e);
        }
    }
}
