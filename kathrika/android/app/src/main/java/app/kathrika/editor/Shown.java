package app.kathrika.editor;

import android.content.ContentResolver;
import android.content.Context;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.ImageDecoder;
import android.net.Uri;
import android.os.Build;
import android.provider.OpenableColumns;
import androidx.annotation.RequiresApi;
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

    private static File last;

    private Shown() {}

    /** Whether it is a photo that the page cannot show by itself. */
    static boolean strange(String type) {
        String kind = type == null ? "" : type.toLowerCase(Locale.ROOT);
        return kind.startsWith("image/") && !BY_THE_PAGE.contains(kind);
    }

    /**
     * Whether nobody has said what it is. Some apps do not tell, and Android itself waits only three seconds for whoever has the file: on a phone that is busy it then says
     * nothing, whatever the photo is.
     */
    static boolean unsaid(String type) {
        return type == null || type.isEmpty() || type.equals("image/*") || type.equals("*/*") || type.equals("application/octet-stream");
    }

    /** A photo with at most so many points on its longer side, the right way up. From Android 9 on. It is not in PhotosPlugin: Capacitor looks at every method of a plugin at the start, and Android 8 does not know this decoder. */
    @RequiresApi(Build.VERSION_CODES.P)
    static Bitmap picture(ContentResolver phone, Uri photo, int most) throws IOException {
        return ImageDecoder.decodeBitmap(ImageDecoder.createSource(phone, photo), (decoder, info, source) -> {
            int w = info.getSize().getWidth(), h = info.getSize().getHeight();
            double by = Math.min(1, most / (double) Math.max(w, h));
            if (by < 1) decoder.setTargetSize(Math.max(1, (int) Math.round(w * by)), Math.max(1, (int) Math.round(h * by)));
            decoder.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE); // one that lies in the graphics chip cannot be made a file
        });
    }

    /** Such a photo as a JPEG file, or null for everything that the page can show by itself, and for what is no photo. Android 8 cannot read them either. */
    static Uri jpeg(Context context, Uri photo) throws IOException {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P) return null;
        ContentResolver phone = context.getContentResolver();
        String type = phone.getType(photo);
        if (!strange(type) && !unsaid(type)) return null;
        Bitmap picture;
        try {
            picture = picture(phone, photo, MOST);
        } catch (IOException e) {
            if (strange(type)) throw e;
            return null; // it was none, then
        }
        // where shared files lie: KathrikaPlugin clears that folder after an hour, and the page has its own copy long before
        File folder = new File(context.getCacheDir(), "kathrika/shared/" + UUID.randomUUID());
        if (last != null) { // the page takes one after the other, and has read this one before it asks for the next
            last.delete();
            last.getParentFile().delete();
        }
        if (!folder.mkdirs()) throw new IOException("No folder could be made in the app's cache");
        File file = last = new File(folder, KathrikaPlugin.safe(name(phone, photo)).replaceAll("\\.[^.]{1,5}$", "") + ".jpg");
        try (OutputStream out = new FileOutputStream(file)) {
            if (!picture.compress(Bitmap.CompressFormat.JPEG, 95, out)) {
                out.write(new byte[1 << 16]); // Android does not tell why. A phone without any room says so here once more
                throw new IOException("The photo could not be made a JPEG file");
            }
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
