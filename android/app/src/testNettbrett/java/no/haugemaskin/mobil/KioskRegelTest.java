package no.haugemaskin.mobil;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotEquals;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class KioskRegelTest {

    @Test
    public void pinErFireTilAatteSifre() {
        assertTrue(KioskRegel.gyldigPin("1234"));
        assertTrue(KioskRegel.gyldigPin("12345678"));
        assertFalse(KioskRegel.gyldigPin("123"));
        assertFalse(KioskRegel.gyldigPin("123456789"));
        assertFalse(KioskRegel.gyldigPin("12a4"));
        assertFalse(KioskRegel.gyldigPin(" 1234"));
        assertFalse(KioskRegel.gyldigPin(""));
        assertFalse(KioskRegel.gyldigPin(null));
    }

    @Test
    public void sperresForstEtterFemFeil() {
        assertEquals(0L, KioskRegel.sperretTil(0, 1000));
        assertEquals(0L, KioskRegel.sperretTil(4, 1000));
        assertEquals(1000 + KioskRegel.SPERRE_MS, KioskRegel.sperretTil(5, 1000));
        assertEquals(1000 + KioskRegel.SPERRE_MS, KioskRegel.sperretTil(9, 1000));
    }

    @Test
    public void hashenAvhengerAvSaltOgPin() {
        String a = KioskRegel.hash("1234", "salt-a");
        assertEquals(a, KioskRegel.hash("1234", "salt-a"));
        assertNotEquals(a, KioskRegel.hash("1234", "salt-b"));
        assertNotEquals(a, KioskRegel.hash("1235", "salt-a"));
        assertFalse(a.contains("1234"));
        assertEquals(64, a.length());
    }

    @Test
    public void likSammenligner() {
        assertTrue(KioskRegel.lik("abc", "abc"));
        assertFalse(KioskRegel.lik("abc", "abd"));
        assertFalse(KioskRegel.lik(null, "abc"));
    }
}
