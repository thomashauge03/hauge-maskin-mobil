package no.haugemaskin.mobil;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;

/**
 * Reglene for admin-PIN-en, uten Android, så de kan testes for seg – se
 * KioskRegelTest.
 */
final class KioskRegel {

    private KioskRegel() {}

    /** Hvor lenge nettbrettet står ulåst før det låser seg selv. */
    static final long OPPLAST_MS = 15 * 60_000L;

    /** Feil på rad før PIN-en sperres, og hvor lenge. */
    static final int FEIL_FOR_SPERRE = 5;
    static final long SPERRE_MS = 60_000L;

    /** 4 til 8 sifre. */
    static boolean gyldigPin(String pin) {
        return pin != null && pin.matches("[0-9]{4,8}");
    }

    /**
     * Når PIN-en er sperret til etter `feil` gale forsøk på rad, eller 0.
     * Fra og med det femte blir hvert nye feil et minutts venting – nok til at
     * ingen prøver seg gjennom 10 000 koder, lite nok til at en admin som
     * bommer ikke står lenge og venter.
     */
    static long sperretTil(int feil, long naa) {
        return feil >= FEIL_FOR_SPERRE ? naa + SPERRE_MS : 0L;
    }

    /**
     * PIN-en lagres aldri som den er. Saltet er tilfeldig per nettbrett, og
     * hashen gjentas så et uttrekk av lagringen ikke gir koden på et blunk.
     */
    static String hash(String pin, String salt) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] h = (salt + ":" + pin).getBytes(StandardCharsets.UTF_8);
            for (int i = 0; i < 20_000; i++) {
                md.reset();
                md.update(salt.getBytes(StandardCharsets.UTF_8));
                h = md.digest(h);
            }
            StringBuilder sb = new StringBuilder();
            for (byte b : h) sb.append(String.format("%02x", b));
            return sb.toString();
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    /**
     * Bare APK-er fra våre egne nettbrett-utgivelser på GitHub kan installeres
     * med «Last ned». Appen er enhetseier og installerer uten å spørre noen,
     * så en adresse fra et annet sted skal aldri slippe gjennom – heller ikke
     * om versjon.json skulle peke dit.
     */
    static boolean gyldigOppdatering(String url) {
        return url != null
            && url.matches("https://github\\.com/thomashauge03/hauge-maskin-mobil/releases/download/"
                + "nettbrett-v[0-9][0-9.]*/[A-Za-z0-9._-]+\\.apk");
    }

    /** Sammenligner uten å lekke hvor tidlig de skilte seg. */
    static boolean lik(String a, String b) {
        if (a == null || b == null) return false;
        return MessageDigest.isEqual(
            a.getBytes(StandardCharsets.UTF_8),
            b.getBytes(StandardCharsets.UTF_8)
        );
    }
}
