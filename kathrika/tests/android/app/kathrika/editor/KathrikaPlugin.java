package app.kathrika.editor;

import android.net.Uri;

/** Stands in for the app's plugin, which needs Capacitor: FilePicker.java tells it what was chosen, and the test reads that here. */
final class KathrikaPlugin {

    static Uri[] chosen = {};

    private KathrikaPlugin() {}

    static void chose(Uri[] files) {
        chosen = files == null ? new Uri[0] : files;
    }

    /** For Shown.java. No played phone makes a photo anew. */
    static String safe(String name) {
        return name;
    }
}
