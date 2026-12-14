package no.haugemaskin.mobil;

import android.app.Activity;
import android.app.ActivityManager;
import android.app.admin.DevicePolicyManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.provider.MediaStore;
import android.provider.Settings;
import android.util.Log;
import android.view.WindowManager;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.List;

/**
 * Kiosk-låsen i Hauge Maskin Nettbrett.
 *
 * Alt her virker bare når appen er ENHETSEIER på nettbrettet. Det blir den
 * bare på et nettbrett som er tilbakestilt uten Google-konto og satt opp med
 * adb – se docs/nettbrett.md. Ellers svarer status() enhetseier: false, og
 * ingenting blir låst.
 *
 * Som enhetseier:
 *  - låser appen seg fast (Lock Task Mode): ingen statuslinje, ingen Hjem
 *    eller oversikt, bare appen og Chrome (som viser systemene).
 *  - er appen fast hjem-skjerm, så den kommer fram etter en omstart.
 *  - er skjermlåsen av, så nettbrettet våkner rett i appen.
 *
 * Admin låser opp med PIN-en. Etter 15 minutter låser nettbrettet seg igjen
 * (se KioskVakt)
 * av seg selv, og etter en omstart er det alltid låst.
 *
 * Unntaket er «Hold åpen»: da står nettbrettet åpent til admin trykker
 * «Lås nå», også gjennom en omstart. Appen beholder enhetseier-rollen, så
 * låsen kan slås på igjen uten PC. Det er det admin skal bruke i stedet for
 * «Fjern lås», som gir fra seg rollen for godt.
 */
@CapacitorPlugin(name = "Kiosk")
public class KioskPlugin extends Plugin {

    private static final String TAG = "HmKiosk";
    private static final String LAGER = "kiosk";

    /** Når nettbrettet låser seg igjen. 0 = låst. Bare i minnet: en omstart låser. */
    private static long opplastTil = 0L;

    private final Handler hand = new Handler(Looper.getMainLooper());

    // ---------- Fra JavaScript ----------

    @PluginMethod
    public void status(PluginCall call) {
        call.resolve(status());
    }

    /** Første gang, eller når nettbrettet er låst opp: velg ny PIN. */
    @PluginMethod
    public void settPin(PluginCall call) {
        String pin = call.getString("pin");
        if (!KioskRegel.gyldigPin(pin)) {
            call.reject("PIN-en må være 4 til 8 sifre.");
            return;
        }
        if (harPin() && !erOpplast()) {
            call.reject("Lås opp med den gamle PIN-en først.");
            return;
        }
        String salt = nyttSalt();
        lager().edit()
            .putString("salt", salt)
            .putString("pin", KioskRegel.hash(pin, salt))
            .putInt("feil", 0)
            .putLong("sperretTil", 0L)
            .apply();
        call.resolve(status());
    }

    @PluginMethod
    public void lasOpp(PluginCall call) {
        if (!erEier()) { call.reject("Nettbrettet er ikke satt opp som kiosk."); return; }
        String feil = sjekkPin(call.getString("pin"));
        if (feil != null) { call.reject(feil); return; }

        long varighet = KioskRegel.OPPLAST_MS;
        // Bare i testbygg: kortere tid, så selvlåsingen kan prøves uten å vente
        boolean testbygg = (getContext().getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0;
        // getInt, ikke getLong: Capacitor gir null for tall som ikke er Long
        Integer testMs = call.getInt("testMs");
        if (testbygg && testMs != null && testMs > 0) varighet = testMs;

        opplastTil = System.currentTimeMillis() + varighet;
        planleggLas(varighet);
        paaUi(() -> {
            slipp();
            svarEtterpaa(call);
        });
    }

    /**
     * Holder nettbrettet åpent til admin låser – ingen 15 minutter, og det
     * overlever en omstart. Bare mens det allerede er låst opp med PIN-en.
     */
    @PluginMethod
    public void holdApen(PluginCall call) {
        if (!erEier()) { call.reject("Nettbrettet er ikke satt opp som kiosk."); return; }
        if (!erOpplast()) { call.reject("Lås opp først."); return; }
        lager().edit().putBoolean("holdApen", true).commit();
        opplastTil = 0L;
        avlysLas();
        paaUi(() -> {
            slipp();
            svarEtterpaa(call);
        });
    }

    @PluginMethod
    public void las(PluginCall call) {
        lager().edit().remove("holdApen").commit();
        opplastTil = 0L;
        avlysLas();
        paaUi(() -> {
            las();
            svarEtterpaa(call);
        });
    }

    /**
     * Henter og installerer en ny versjon (se KioskOppdatering). Svarer når
     * installasjonen er satt i gang; går den bra, starter appen på nytt.
     * Bare mens nettbrettet er låst opp – det er da admin ser knappen.
     */
    @PluginMethod
    public void oppdater(PluginCall call) {
        if (!erEier()) { call.reject("Nettbrettet er ikke satt opp som kiosk."); return; }
        if (!erOpplast()) { call.reject("Lås opp først."); return; }
        String url = call.getString("url");
        Context ctx = getContext().getApplicationContext();
        new Thread(() -> {
            try {
                KioskOppdatering.hentOgInstaller(ctx, url);
                call.resolve();
            } catch (Exception e) {
                Log.w(TAG, "oppdater", e);
                String m = e.getMessage();
                call.reject(m != null && !m.isEmpty() ? m : "Fikk ikke oppdatert. Sjekk nettet og prøv igjen.");
            }
        }, "hm-oppdatering").start();
    }

    /** Bare mens nettbrettet er låst opp. */
    @PluginMethod
    public void apneInnstillinger(PluginCall call) {
        if (!erOpplast()) { call.reject("Lås opp først."); return; }
        Intent i = new Intent(Settings.ACTION_SETTINGS);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(i);
        call.resolve();
    }

    /**
     * Gjør nettbrettet til et vanlig nettbrett igjen, uten tilbakestilling.
     * Etterpå kan appen avinstalleres som en hvilken som helst app.
     */
    @PluginMethod
    public void fjern(PluginCall call) {
        if (!erEier()) { call.reject("Nettbrettet er ikke satt opp som kiosk."); return; }
        if (harPin()) {
            String feil = sjekkPin(call.getString("pin"));
            if (feil != null) { call.reject(feil); return; }
        }
        opplastTil = 0L;
        avlysLas();
        paaUi(() -> {
            Context ctx = getContext();
            DevicePolicyManager dpm = dpm();
            ComponentName admin = KioskAdmin.navn(ctx);
            try {
                slipp();
                dpm.clearPackagePersistentPreferredActivities(admin, ctx.getPackageName());
                dpm.setKeyguardDisabled(admin, false);
                dpm.setLockTaskPackages(admin, new String[0]);
                giSkjermtidenTilbake(dpm, admin);
                tillatKamera(dpm, admin, DevicePolicyManager.PERMISSION_GRANT_STATE_DEFAULT);
                dpm.clearDeviceOwnerApp(ctx.getPackageName());
                // Ellers står appen igjen som enhetsadministrator, og Android
                // nekter å avinstallere den (DELETE_FAILED_DEVICE_POLICY_MANAGER)
                dpm.removeActiveAdmin(admin);
                lager().edit().clear().apply();
                call.resolve(status());
            } catch (Exception e) {
                Log.w(TAG, "fjern", e);
                call.reject("Fikk ikke fjernet kiosk-oppsettet: " + e.getMessage());
            }
        });
    }

    // ---------- Livsløp ----------

    @Override
    public void load() {
        // Feil fra installasjonen kommer etter at oppdater() har svart
        KioskOppdatering.lytter = (melding) -> {
            JSObject o = new JSObject();
            o.put("feil", melding);
            notifyListeners("oppdatering", o);
        };
    }

    @Override
    protected void handleOnResume() {
        if (!erEier()) return;
        // Skjermen står på også mens admin har låst opp, ikke bare når låst
        Activity a = getActivity();
        holdSkjermenPaa(a, dpm(), KioskAdmin.navn(getContext()));
        // Hver gang appen kommer fram – også etter en omstart, siden den er
        // hjem-skjerm – låses den, med mindre admin har låst opp.
        if (!erOpplast()) las();
    }

    // ---------- Låsen ----------

    private void las() {
        if (!erEier()) return;
        Activity a = getActivity();
        Context ctx = getContext();
        DevicePolicyManager dpm = dpm();
        ComponentName admin = KioskAdmin.navn(ctx);
        try {
            // Chrome må slippe gjennom: det er der systemene åpnes
            List<String> pakker = new ArrayList<>();
            pakker.add(ctx.getPackageName());
            pakker.addAll(NokkelRegel.CHROME);
            // Kamera-appen, når et system ber om et bilde (skjema med «Ta bilde»)
            pakker.addAll(kameraPakker(ctx));
            dpm.setLockTaskPackages(admin, pakker.toArray(new String[0]));

            tillatKamera(dpm, admin, DevicePolicyManager.PERMISSION_GRANT_STATE_GRANTED);

            // Av/på-menyen, så nettbrettet kan startes på nytt. Ingen vei ut.
            // Statuslinja med klokke og batteri: uten den vises den tom. Varslene
            // kan fortsatt ikke dras ned (det ville vært LOCK_TASK_FEATURE_NOTIFICATIONS).
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                dpm.setLockTaskFeatures(admin,
                    DevicePolicyManager.LOCK_TASK_FEATURE_GLOBAL_ACTIONS
                        | DevicePolicyManager.LOCK_TASK_FEATURE_SYSTEM_INFO);
            }

            holdSkjermenPaa(a, dpm, admin);

            IntentFilter hjem = new IntentFilter(Intent.ACTION_MAIN);
            hjem.addCategory(Intent.CATEGORY_HOME);
            hjem.addCategory(Intent.CATEGORY_DEFAULT);
            dpm.addPersistentPreferredActivity(admin, hjem, new ComponentName(ctx, MainActivity.class));

            dpm.setKeyguardDisabled(admin, true);

            /* Appen skal kjøre som hjem-skjerm, ikke som en vanlig app ved
               siden av. Ellers lager Android en kopi i en egen hjem-oppgave
               første gang Hjem trykkes eller låsen slippes – og appen laster
               på nytt midt i det admin holder på med. Én gang per oppstart,
               så det aldri kan gå i ring. */
            if (a != null && !erHjem(a) && !flyttet) {
                flyttet = true;
                a.startActivity(hjemIntent());
                a.finishAndRemoveTask();
                return;
            }

            if (a != null && !iLaas()) a.startLockTask();
        } catch (Exception e) {
            Log.w(TAG, "las", e);
        }
        varsle();
    }

    /**
     * Skjermen slukker aldri av seg selv, bare med av/på-knappen. To lag:
     *  - tidsavbruddet for hele nettbrettet settes til «aldri» (Samsung går
     *    ellers ikke over ti minutter), så det gjelder også når et system er
     *    åpent i Chrome. Det gamle tidsavbruddet huskes til «Fjern lås».
     *  - vinduet til appen holder skjermen på, i tilfelle innstillingen ikke
     *    tar (eldre Android, eller en produsent som overstyrer den).
     */
    private void holdSkjermenPaa(Activity a, DevicePolicyManager dpm, ComponentName admin) {
        if (a != null) a.getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P) return;
        try {
            String naa = Settings.System.getString(getContext().getContentResolver(),
                Settings.System.SCREEN_OFF_TIMEOUT);
            if (!lager().contains("skjermtidFor") && naa != null && !ALDRI.equals(naa)) {
                lager().edit().putString("skjermtidFor", naa).apply();
            }
            if (!ALDRI.equals(naa)) {
                dpm.setSystemSetting(admin, Settings.System.SCREEN_OFF_TIMEOUT, ALDRI);
            }
        } catch (Exception e) {
            Log.w(TAG, "skjermtid", e);
        }
    }

    /** Ved «Fjern lås»: nettbrettet får tidsavbruddet det hadde før kiosken. */
    private void giSkjermtidenTilbake(DevicePolicyManager dpm, ComponentName admin) {
        Activity a = getActivity();
        if (a != null) a.getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P) return;
        try {
            dpm.setSystemSetting(admin, Settings.System.SCREEN_OFF_TIMEOUT,
                lager().getString("skjermtidFor", "60000"));
        } catch (Exception e) {
            Log.w(TAG, "skjermtid tilbake", e);
        }
    }

    /**
     * Kameraet i systemene. Uten dette spør Android «Tillate Chrome å ta
     * bilder?» første gang et system vil bruke kameraet, og trykker en ansatt
     * «Ikke tillat», er kameraet borte til admin retter det i Innstillinger.
     * Som enhetseier gir appen Chrome tilgangen på forhånd (GRANTED), og gir
     * valget tilbake til den som bruker nettbrettet ved «Fjern lås» (DEFAULT).
     * Nettsiden selv spør fortsatt én gang i Chrome; det svaret huskes per side.
     */
    private void tillatKamera(DevicePolicyManager dpm, ComponentName admin, int tilstand) {
        for (String p : NokkelRegel.CHROME) {
            try {
                dpm.setPermissionGrantState(admin, p, android.Manifest.permission.CAMERA, tilstand);
            } catch (Exception e) {
                // Den Chrome-utgaven er ikke installert
            }
        }
    }

    /**
     * Systemappene som tar bilde for andre (ACTION_IMAGE_CAPTURE). På
     * emulatoren åpner kamera-appen seg inne i Chromes oppgave og slipper
     * gjennom låsen uansett, men en produsent kan åpne den i en egen oppgave –
     * og da må den stå på lista. Bare systemapper: ingen nedlastet app skal
     * komme gjennom låsen ved å si at den tar bilder.
     */
    private static List<String> kameraPakker(Context ctx) {
        List<String> ut = new ArrayList<>();
        try {
            PackageManager pm = ctx.getPackageManager();
            for (ResolveInfo r : pm.queryIntentActivities(new Intent(MediaStore.ACTION_IMAGE_CAPTURE), 0)) {
                ApplicationInfo ai = r.activityInfo.applicationInfo;
                if ((ai.flags & ApplicationInfo.FLAG_SYSTEM) != 0 && !ut.contains(ai.packageName)) {
                    ut.add(ai.packageName);
                }
            }
        } catch (Exception e) {
            Log.w(TAG, "kamera", e);
        }
        return ut;
    }

    /** «Aldri» for tidsavbruddet: det største tallet innstillingen tar. */
    private static final String ALDRI = String.valueOf(Integer.MAX_VALUE);

    /**
     * Slipper låsen. Bare stopLockTask: å ta appen ut av lista over tillatte
     * pakker mens den er låst, får Android til å AVSLUTTE oppgaven, og da
     * laster appen på nytt. stopLockTask slipper bare oppgaven den kalles fra,
     * men las() sørger for at det bare finnes én – hjem-oppgaven.
     */
    private void slipp() {
        try {
            Activity a = getActivity();
            if (a != null && iLaas()) a.stopLockTask();
        } catch (Exception e) {
            Log.w(TAG, "slipp: stopLockTask", e);
        }
    }

    /**
     * Låser igjen når tida er ute. To veier, fordi ingen av dem alene er nok:
     *  - tidtakeren her går på sekundet, men bare så lenge prosessen lever
     *    (som hjem-skjerm blir den ikke frosset i bakgrunnen).
     *  - alarmen i systemet (KioskVakt) overlever at prosessen blir drept, men
     *    Android kan skyve den inntil ti minutter.
     * Begge henter appen fram som hjem-skjerm; handleOnResume låser.
     */
    private void planleggLas(long varighet) {
        hand.removeCallbacks(hentFram);
        hand.postDelayed(hentFram, varighet);
        KioskVakt.planlegg(getContext(), System.currentTimeMillis() + varighet);
    }

    private void avlysLas() {
        hand.removeCallbacks(hentFram);
        KioskVakt.avlys(getContext());
    }

    private final Runnable hentFram = () -> {
        Activity a = getActivity();
        if (a != null && a.hasWindowFocus()) {
            // Står allerede framme: ingen grunn til å gå via Hjem
            las();
            return;
        }
        try {
            getContext().startActivity(hjemIntent());
        } catch (Exception e) {
            Log.w(TAG, "hentFram", e); // da tar alarmen det
        }
    };

    /** Ble denne skjermen startet som hjem-skjerm? */
    private static boolean erHjem(Activity a) {
        Intent i = a.getIntent();
        return i != null && i.hasCategory(Intent.CATEGORY_HOME);
    }

    private static Intent hjemIntent() {
        Intent h = new Intent(Intent.ACTION_MAIN);
        h.addCategory(Intent.CATEGORY_HOME);
        h.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return h;
    }

    /** Flyttet til hjem-oppgaven i denne prosessen. Se las(). */
    private static boolean flyttet = false;

    // ---------- PIN ----------

    /** null = riktig PIN. Ellers meldingen til admin. */
    private String sjekkPin(String pin) {
        SharedPreferences p = lager();
        long naa = System.currentTimeMillis();
        long sperret = p.getLong("sperretTil", 0L);
        if (sperret > naa) {
            long sek = (sperret - naa + 999) / 1000;
            return "For mange feil. Prøv igjen om " + sek + " sekunder.";
        }
        if (!harPin()) return "Ingen PIN er valgt ennå.";

        String riktig = p.getString("pin", null);
        String salt = p.getString("salt", "");
        if (pin != null && KioskRegel.lik(KioskRegel.hash(pin, salt), riktig)) {
            p.edit().putInt("feil", 0).putLong("sperretTil", 0L).apply();
            return null;
        }
        int feil = p.getInt("feil", 0) + 1;
        p.edit().putInt("feil", feil).putLong("sperretTil", KioskRegel.sperretTil(feil, naa)).apply();
        return "Feil PIN.";
    }

    private boolean harPin() {
        return lager().getString("pin", null) != null;
    }

    private static String nyttSalt() {
        byte[] b = new byte[16];
        new SecureRandom().nextBytes(b);
        StringBuilder sb = new StringBuilder();
        for (byte x : b) sb.append(String.format("%02x", x));
        return sb.toString();
    }

    // ---------- Hjelpere ----------

    private JSObject status() {
        JSObject o = new JSObject();
        o.put("enhetseier", erEier());
        o.put("laast", iLaas());
        o.put("harPin", harPin());
        o.put("holdApen", holdesApen());
        o.put("opplastTil", opplastTil > System.currentTimeMillis() ? opplastTil : 0L);
        o.put("sperretTil", lager().getLong("sperretTil", 0L));
        return o;
    }

    private void varsle() {
        notifyListeners("endret", status());
    }

    /** Svarer når låsen faktisk har skiftet – startLockTask tar et øyeblikk. */
    private void svarEtterpaa(PluginCall call) {
        hand.postDelayed(() -> {
            varsle();
            call.resolve(status());
        }, 400);
    }

    private boolean erEier() {
        try {
            return dpm().isDeviceOwnerApp(getContext().getPackageName());
        } catch (Exception e) {
            return false;
        }
    }

    /** Låst opp: de 15 minuttene går, eller admin har valgt «Hold åpen». */
    private boolean erOpplast() {
        return opplastTil > System.currentTimeMillis() || holdesApen();
    }

    private boolean holdesApen() {
        return lager().getBoolean("holdApen", false);
    }

    private boolean iLaas() {
        ActivityManager am = (ActivityManager) getContext().getSystemService(Context.ACTIVITY_SERVICE);
        return am != null && am.getLockTaskModeState() != ActivityManager.LOCK_TASK_MODE_NONE;
    }

    private DevicePolicyManager dpm() {
        return (DevicePolicyManager) getContext().getSystemService(Context.DEVICE_POLICY_SERVICE);
    }

    private SharedPreferences lager() {
        return getContext().getSharedPreferences(LAGER, Context.MODE_PRIVATE);
    }

    private void paaUi(Runnable r) {
        Activity a = getActivity();
        if (a != null) a.runOnUiThread(r);
        else hand.post(r);
    }
}
