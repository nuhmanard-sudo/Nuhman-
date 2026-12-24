package app.kathrika.editor;

import android.content.ContentResolver;
import android.content.Context;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.ImageDecoder;
import android.net.Uri;
import android.os.Build;
import android.provider.OpenableColumns;
import android.util.Log;
import androidx.core.content.FileProvider;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

/**
 * Photos of a kind that no web view can show, made JPEG files for the page: HEIC, which some phones' cameras make and every iPhone's, and what cameras call RAW. The phone
 * itself can read them. Everything else goes to the page as it is, and a film is never touched.
 */
final class Shown {

    private static final List<String> BY_THE_PAGE = Arrays.asList("image/jpeg", "image/jpg", "image/png", "image/webp", "image/gif", "image/bmp", "image/x-ms-bmp", "image/avif", "image/svg+xml", "image/x-icon", "image/*");
    /** The longest side of such a photo. More than this no film needs, and a camera of 200 megapixels makes more than a phone's memory holds. */
    private static final int MOST = 6144;

    private Shown() {}

    /** Whether it is a photo that the page cannot show by itself. */
    static boolean strange(String type) {
        String kind = type == null ? "" : type.toLowerCase(Locale.ROOT);
        return kind.startsWith("image/") && !BY_THE_PAGE.contains(kind);
    }

    /** The files as the page can show them. Takes a moment for each photo that has to be made anew, so it is no work for the thread that draws the screen. */
    static Uri[] all(Context context, Uri[] files) {
        Uri[] ready = files.clone();
        for (int i = 0; i < files.length; i++) {
            try {
                if (strange(context.getContentResolver().getType(files[i])) && Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) ready[i] = jpeg(context, files[i]);
            } catch (IOException | RuntimeException | OutOfMemoryError e) {
                Log.w("Kathrika", "A photo stays as it is: " + files[i], e); // the page then says that it cannot be read
            }
        }
        return ready;
    }

    private static Uri jpeg(Context context, Uri photo) throws IOException {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P) return photo;
        ContentResolver phone = context.getContentResolver();
        Bitmap picture = ImageDecoder.decodeBitmap(ImageDecoder.createSource(phone, photo), (decoder, info, source) -> {
            int w = info.getSize().getWidth(), h = info.getSize().getHeight();
            double by = Math.min(1, MOST / (double) Math.max(w, h));
            if (by < 1) decoder.setTargetSize(Math.max(1, (int) Math.round(w * by)), Math.max(1, (int) Math.round(h * by)));
            decoder.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE); // one that lies in the graphics chip cannot be made a file
        });
        // where shared files lie: KathrikaPlugin clears that folder after an hour, and the page has its own copy long before
        File folder = new File(context.getCacheDir(), "kathrika/shared/" + UUID.randomUUID());
        if (!folder.mkdirs()) throw new IOException("No folder could be made in the app's cache");
        File file = new File(folder, KathrikaPlugin.safe(name(phone, photo)).replaceAll("\\.[^.]{1,5}$", "") + ".jpg");
        try (OutputStream out = new FileOutputStream(file)) {
            if (!picture.compress(Bitmap.CompressFormat.JPEG, 95, out)) throw new IOException("The photo could not be made a JPEG file");
        } finally {
            picture.recycle();
        }
        return FileProvider.getUriForFile(context, context.getPackageName() + ".fileprovider", file);
    }

    private static String name(ContentResolver phone, Uri photo) {
        try (Cursor c = phone.query(photo, new String[] { OpenableColumns.DISPLAY_NAME }, null, null, null)) {
            String name = c != null && c.moveToFirst() ? c.getString(0) : null;
            return name == null ? "photo" : name;
        } catch (RuntimeException e) {
            return "photo"; // an app that does not tell its name
        }
    }
}
