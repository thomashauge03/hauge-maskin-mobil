package no.haugemaskin.mobil;

import com.getcapacitor.Plugin;

import java.util.Collections;
import java.util.List;

/** Vanlig-appen: ingen ekstra plugins. Nettbrett-utgaven har kiosk-låsen. */
final class Utgave {

    private Utgave() {}

    static List<Class<? extends Plugin>> plugins() {
        return Collections.emptyList();
    }
}
