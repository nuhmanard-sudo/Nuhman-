package androidx.core.content;

import android.content.Context;
import android.net.Uri;
import java.io.File;

/** AndroidX's way to lend a file of the app, as far as Shown.java uses it. AndroidX is not there without Gradle, and no played phone gets that far. */
public class FileProvider {
    public static Uri getUriForFile(Context context, String authority, File file) {
        return Uri.parse("content://" + authority + "/shared/" + file.getName());
    }
}
