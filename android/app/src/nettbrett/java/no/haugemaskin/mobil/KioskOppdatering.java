package no.haugemaskin.mobil;

import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.os.Build;
import android.util.Log;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Arrays;

/**
 * «Last ned» på nettbrettet: appen henter den nye APK-en selv og installerer
 * den over seg selv, uten nettleser og uten spørsmål.
 *
 * Før 1.19.6 åpnet knappen nedlastingen i nettleseren, slik telefonappen gjør.
 * På Galaxy-nettbrettet (Samsung Internet som standard) skjedde det ingenting,
 * og oppdateringen måtte inn med kabel. Som enhetseier kan appen installere
 * uten at noen trykker «Installer», så det er tryggere og enklere å gjøre det
 * her. Til gjengjeld må den være streng på HVA den installerer:
 *  - bare fra våre nettbrett-utgivelser (KioskRegel.gyldigOppdatering),
 *  - bare samme app, signert med samme nøkkel, og nyere enn den som kjører.
 *
 * Når installasjonen er ferdig, avslutter Android prosessen. Appen er fast
 * hjem-skjerm, så den kommer fram igjen av seg selv – og låser seg, slik den
 * gjør etter en omstart (med mindre admin har valgt Hold åpen).
 *
 * Svaret fra installasjonen kommer til onReceive her.
 */
public class KioskOppdatering extends BroadcastReceiver {

    private static final String TAG = "HmKiosk";
    private static final long MAKS_BYTES = 100L * 1024 * 1024;

    /** Siste feil, så JavaScript kan vise den. */
    interface Svar {
        void feil(String melding);
    }

    static volatile Svar lytter;

    /** Kjøres utenfor UI-tråden. Kaster med en melding til admin. */
    static void hentOgInstaller(Context ctx, String url) throws Exception {
        if (!KioskRegel.gyldigOppdatering(url)) {
            throw new IllegalArgumentException("Adressen er ikke en nettbrett-utgivelse fra Hauge Maskin.");
        }
        File apk = new File(ctx.getCacheDir(), "oppdatering.apk");
        try {
            last(url, apk);
        } catch (java.io.IOException e) {
            // «Unable to resolve host …» sier ingenting til den som står der
            throw new IllegalStateException("Får ikke kontakt med nettet. Sjekk wifi og prøv igjen.", e);
        }
        sjekk(ctx, apk);
        installer(ctx, apk);
    }

    private static void last(String url, File til) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        // GitHub sender videre til en annen https-vert; det følger den selv
        c.setInstanceFollowRedirects(true);
        c.setConnectTimeout(20_000);
        c.setReadTimeout(60_000);
        try {
            int kode = c.getResponseCode();
            if (kode != 200) throw new IllegalStateException("Fikk ikke hentet den nye versjonen (svar " + kode + ").");
            long sum = 0;
            try (InputStream inn = c.getInputStream(); OutputStream ut = new FileOutputStream(til)) {
                byte[] buf = new byte[64 * 1024];
                int n;
                while ((n = inn.read(buf)) > 0) {
                    sum += n;
                    if (sum > MAKS_BYTES) throw new IllegalStateException("Fila er for stor.");
                    ut.write(buf, 0, n);
                }
            }
        } finally {
            c.disconnect();
        }
    }

    /** Samme app, samme nøkkel, nyere versjon. Ellers ingen installasjon. */
    @SuppressWarnings("deprecation")
    private static void sjekk(Context ctx, File apk) throws Exception {
        PackageManager pm = ctx.getPackageManager();
        int flagg = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
            ? PackageManager.GET_SIGNING_CERTIFICATES
            : PackageManager.GET_SIGNATURES;
        PackageInfo ny = pm.getPackageArchiveInfo(apk.getPath(), flagg);
        PackageInfo naa = pm.getPackageInfo(ctx.getPackageName(), flagg);
        if (ny == null) throw new IllegalStateException("Fila er ikke en app.");
        if (!ctx.getPackageName().equals(ny.packageName)) {
            throw new IllegalStateException("Fila er en annen app enn Hauge Maskin Nettbrett.");
        }
        if (versjon(ny) <= versjon(naa)) {
            throw new IllegalStateException("Du har allerede denne versjonen eller en nyere.");
        }
        Signature[] a = signaturer(ny);
        Signature[] b = signaturer(naa);
        // Android sjekker nøkkelen selv også, men da med en feil ingen forstår
        if (a != null && b != null && !Arrays.equals(a, b)) {
            throw new IllegalStateException("Fila er ikke signert av Hauge Maskin.");
        }
    }

    @SuppressWarnings("deprecation")
    private static long versjon(PackageInfo p) {
        return Build.VERSION.SDK_INT >= Build.VERSION_CODES.P ? p.getLongVersionCode() : p.versionCode;
    }

    @SuppressWarnings("deprecation")
    private static Signature[] signaturer(PackageInfo p) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            return p.signingInfo == null ? null : p.signingInfo.getApkContentsSigners();
        }
        return p.signatures;
    }

    private static void installer(Context ctx, File apk) throws Exception {
        PackageInstaller pi = ctx.getPackageManager().getPackageInstaller();
        PackageInstaller.SessionParams param =
            new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        param.setAppPackageName(ctx.getPackageName());
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            param.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED);
        }
        int id = pi.createSession(param);
        try (PackageInstaller.Session s = pi.openSession(id)) {
            try (InputStream inn = new FileInputStream(apk);
                 OutputStream ut = s.openWrite("app.apk", 0, apk.length())) {
                byte[] buf = new byte[64 * 1024];
                int n;
                while ((n = inn.read(buf)) > 0) ut.write(buf, 0, n);
                s.fsync(ut);
            }
            Intent svar = new Intent(ctx, KioskOppdatering.class);
            // MUTABLE: Android legger svaret inn i denne intensjonen
            int fl = PendingIntent.FLAG_UPDATE_CURRENT
                | (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S ? PendingIntent.FLAG_MUTABLE : 0);
            PendingIntent pi2 = PendingIntent.getBroadcast(ctx, 7, svar, fl);
            s.commit(pi2.getIntentSender());
        }
    }

    @Override
    public void onReceive(Context ctx, Intent intent) {
        int status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
        if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            // Skjer bare om appen ikke er enhetseier likevel: la Android spørre
            Intent spor = intent.getParcelableExtra(Intent.EXTRA_INTENT);
            if (spor != null) {
                spor.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(spor);
            }
            return;
        }
        if (status == PackageInstaller.STATUS_SUCCESS) return; // prosessen byttes ut
        String melding = intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE);
        Log.w(TAG, "oppdatering: " + status + " " + melding);
        Svar l = lytter;
        if (l != null) l.feil("Installasjonen feilet" + (melding != null ? ": " + melding : "."));
    }
}
