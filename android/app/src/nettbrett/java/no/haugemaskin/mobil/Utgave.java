package no.haugemaskin.mobil;

import com.getcapacitor.Plugin;

import java.util.Collections;
import java.util.List;

/** Hauge Maskin Nettbrett: kiosk-låsen. Se docs/nettbrett.md. */
final class Utgave {

    private Utgave() {}

    static List<Class<? extends Plugin>> plugins() {
        return Collections.singletonList(KioskPlugin.class);
    }
}
