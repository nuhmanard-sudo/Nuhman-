package app.kathrika.editor;

import android.Manifest;
import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Matrix;
import android.net.Uri;
import android.os.Build;
import android.provider.MediaStore;
import android.provider.Settings;
import android.util.Base64;
import android.util.Log;
import android.util.Size;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.ByteArrayOutputStream;
import java.io.FileNotFoundException;
import java.io.IOException;
import java.io.InputStream;
import java.util.Arrays;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * The phone's side of the app's own gallery (src/ui/gallery.tsx): whether the app may see the phone's photos and videos, which there are, and small pictures of them.
 *
 * What somebody chooses there does not come this way. The page asks for files as ever and names the chosen ones, and FilePicker answers with them: so a film of gigabytes
 * is read from where it lies, and nothing is copied.
 */
@CapacitorPlugin(name = "KathrikaPhotos", permissions = {
    // Android 8 to 12, 13 and later, and since 14 the choice to show the app single ones only
    @Permission(alias = "files", strings = { Manifest.permission.READ_EXTERNAL_STORAGE }),
    @Permission(alias = "media", strings = { Manifest.permission.READ_MEDIA_IMAGES, Manifest.permission.READ_MEDIA_VIDEO }),
    @Permission(alias = "picked", strings = { Manifest.permission.READ_MEDIA_VISUAL_USER_SELECTED })
})
public class PhotosPlugin extends Plugin {

    /** The list is asked for one after the other, small pictures by three at once: a cheap phone has to make many of them first. */
    private static final ExecutorService LIST = Executors.newSingleThreadExecutor(), PICTURES = Executors.newFixedThreadPool(3);

    private interface Job {
        void run() throws Exception;
    }

    private void work(ExecutorService who, PluginCall call, Job job) {
        who.execute(() -> {
            try {
                job.run();
            } catch (Throwable e) { // anything that got out of here would close the app: a damaged photo, a right that was taken back, a picture too large for the memory
                call.reject("The phone's photos and videos: " + e, "FAILED", new Exception(e));
            }
        });
    }

    /** What the app may see now. Its owner is not asked anything. */
    @PluginMethod
    public void access(PluginCall call) {
        work(LIST, call, () -> call.resolve(new JSObject().put("access", now())));
    }

    private String now() {
        Context context = getContext();
        boolean named = false;
        try {
            PackageInfo own = context.getPackageManager().getPackageInfo(context.getPackageName(), PackageManager.GET_PERMISSIONS);
            named = own.requestedPermissions != null && Arrays.asList(own.requestedPermissions).contains(Manifest.permission.READ_MEDIA_VIDEO);
        } catch (PackageManager.NameNotFoundException | RuntimeException e) {
            Log.w("Kathrika", "The app's own rights cannot be read", e); // then the phone's gallery is used, as without them
        }
        return Photos.access(Build.VERSION.SDK_INT, named, (right) -> ContextCompat.checkSelfPermission(context, right) == PackageManager.PERMISSION_GRANTED);
    }

    /** The phone asks its owner. When only single photos were picked for the app before, this is also the way to pick others. */
    @PluginMethod
    public void ask(PluginCall call) {
        if (Photos.NONE.equals(now())) {
            call.resolve(new JSObject().put("access", Photos.NONE));
            return;
        }
        int android = Build.VERSION.SDK_INT;
        String[] which = android >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE ? new String[] { "media", "picked" } : new String[] { android >= Build.VERSION_CODES.TIRAMISU ? "media" : "files" };
        requestPermissionForAliases(which, call, "answered");
    }

    @PermissionCallback
    private void answered(PluginCall call) {
        if (call == null) return; // the app or its screen was made anew while the phone was asking, and nobody waits for the answer
        String access = now();
        // Refused, and Android would not even say why the app asks: it does not show the question again. Before the first time it says the same, but this comes after it
        boolean never = Photos.NO.equals(access);
        for (String right : Photos.rights(Build.VERSION.SDK_INT)) never &= !ActivityCompat.shouldShowRequestPermissionRationale(getActivity(), right);
        call.resolve(new JSObject().put("access", access).put("never", never).put("name", never ? named() : ""));
    }

    /** What the phone's settings call this right, in the phone's own words and language. Android 8 to 12 have no such thing as "Photos and videos". */
    private String named() {
        PackageManager phone = getContext().getPackageManager();
        try {
            return phone.getPermissionGroupInfo(Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU ? Manifest.permission_group.READ_MEDIA_VISUAL : Manifest.permission_group.STORAGE, 0).loadLabel(phone).toString();
        } catch (PackageManager.NameNotFoundException | RuntimeException e) {
            return ""; // then the page says what it is called on most phones
        }
    }

    /** The app's page in the phone's settings, where a right that was refused for good can still be given. */
    @PluginMethod
    public void settings(PluginCall call) {
        try {
            getActivity().startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", getContext().getPackageName(), null)));
            call.resolve();
        } catch (RuntimeException e) {
            call.reject("The phone's settings cannot be opened: " + e, "FAILED");
        }
    }

    private Cursor query(Uri where, String[] columns, String which, String[] with, String order) {
        return getContext().getContentResolver().query(where, columns, which, with, order);
    }

    @PluginMethod
    public void list(PluginCall call) {
        work(LIST, call, () -> {
            Photos.Lot lot = Photos.list(this::query, call.getString("kinds", "all"), call.getString("folder", ""), call.getInt("from", 0), Math.max(1, call.getInt("count", 300)));
            call.resolve(new JSObject().put("all", lot.all).put("ids", new JSArray(lot.ids)).put("secs", new JSArray(lot.secs)).put("at", new JSArray(lot.at)));
        });
    }

    @PluginMethod
    public void folders(PluginCall call) {
        work(LIST, call, () -> {
            JSArray list = new JSArray();
            for (Photos.Folder f : Photos.folders(this::query, call.getString("kinds", "all"))) list.put(new JSObject().put("id", f.id).put("name", f.name).put("n", f.n).put("cover", f.cover));
            call.resolve(new JSObject().put("folders", list));
        });
    }

    /** A small square of it, as a JPEG file. Android has small pictures of all photos and videos, or makes one now. */
    @PluginMethod
    public void small(PluginCall call) {
        work(PICTURES, call, () -> {
            String id = call.getString("id");
            int side = Math.min(512, Math.max(64, call.getInt("side", 256)));
            call.resolve(new JSObject().put("data", jpeg(square(thumbnail(real(id), id, side), side), 82)));
        });
    }

    /** A photo as large as the screen can show it. The page itself cannot show every kind that a phone's camera makes. */
    @PluginMethod
    public void large(PluginCall call) {
        work(PICTURES, call, () -> {
            String id = call.getString("id");
            call.resolve(new JSObject().put("data", jpeg(picture(real(id), Math.min(2048, Math.max(256, call.getInt("side", 1600)))), 88)));
        });
    }

    private static Uri real(String id) throws FileNotFoundException {
        Uri uri = Photos.at(id);
        if (uri == null) throw new FileNotFoundException(id + " is no photo or video");
        return uri;
    }

    private Bitmap thumbnail(Uri uri, String id, int side) throws IOException {
        ContentResolver phone = getContext().getContentResolver();
        // twice the side: Android fits the whole picture into that, and of a tall or a wide one the middle is needed
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) return phone.loadThumbnail(uri, new Size(side * 2, side * 2), null);
        long number = Long.parseLong(id.substring(1));
        if (Photos.isVideo(id)) return MediaStore.Video.Thumbnails.getThumbnail(phone, number, MediaStore.Video.Thumbnails.MINI_KIND, null);
        Bitmap small = MediaStore.Images.Thumbnails.getThumbnail(phone, number, MediaStore.Images.Thumbnails.MINI_KIND, null);
        return small == null ? null : turned(small, turnOf(uri));
    }

    /** By how many degrees a photo has to be turned. Only the older Androids need to be told: they hand it over as the camera's chip saw it. */
    private int turnOf(Uri uri) {
        try (Cursor c = getContext().getContentResolver().query(uri, new String[] { MediaStore.Images.ImageColumns.ORIENTATION }, null, null, null)) {
            return c != null && c.moveToFirst() ? c.getInt(0) : 0;
        } catch (RuntimeException e) {
            return 0;
        }
    }

    private static Bitmap turned(Bitmap from, int by) {
        if (by % 360 == 0) return from;
        Matrix turn = new Matrix();
        turn.postRotate(by);
        return Bitmap.createBitmap(from, 0, 0, from.getWidth(), from.getHeight(), turn, true);
    }

    private Bitmap picture(Uri uri, int side) throws IOException {
        ContentResolver phone = getContext().getContentResolver();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) return Shown.picture(phone, uri, side);
        BitmapFactory.Options how = new BitmapFactory.Options();
        how.inJustDecodeBounds = true;
        try (InputStream in = phone.openInputStream(uri)) {
            BitmapFactory.decodeStream(in, null, how);
        }
        for (how.inSampleSize = 1; Math.max(how.outWidth, how.outHeight) / (how.inSampleSize * 2) >= side; ) how.inSampleSize *= 2;
        how.inJustDecodeBounds = false;
        try (InputStream in = phone.openInputStream(uri)) {
            Bitmap picture = BitmapFactory.decodeStream(in, null, how);
            return picture == null ? null : turned(picture, turnOf(uri));
        }
    }

    /** The middle of it. */
    private static Bitmap square(Bitmap from, int side) throws IOException {
        if (from == null) throw new IOException("Android has no small picture of it");
        int short_ = Math.min(from.getWidth(), from.getHeight());
        Matrix fit = new Matrix();
        if (short_ > side) fit.setScale(side / (float) short_, side / (float) short_);
        return Bitmap.createBitmap(from, (from.getWidth() - short_) / 2, (from.getHeight() - short_) / 2, short_, short_, fit, true);
    }

    private static String jpeg(Bitmap picture, int quality) throws IOException {
        if (picture == null) throw new IOException("The picture cannot be read");
        ByteArrayOutputStream out = new ByteArrayOutputStream(1 << 15);
        if (!picture.compress(Bitmap.CompressFormat.JPEG, quality, out)) throw new IOException("The picture cannot be made a file");
        return Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP);
    }
}
