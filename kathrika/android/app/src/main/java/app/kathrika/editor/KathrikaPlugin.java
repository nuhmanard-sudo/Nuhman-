package app.kathrika.editor;

import android.Manifest;
import android.app.ActivityManager;
import android.app.ApplicationExitInfo;
import android.content.ClipData;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import android.system.ErrnoException;
import android.system.OsConstants;
import android.util.Base64;
import android.view.HapticFeedbackConstants;
import android.view.WindowManager;
import android.webkit.MimeTypeMap;
import androidx.annotation.RequiresApi;
import androidx.core.content.FileProvider;
import androidx.core.content.IntentCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Random;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * The phone's side of src/platform/index.ts: a light tick under the finger, finished files on their way to the gallery or to another app, and files
 * that another app hands over.
 *
 * A file arrives in pieces (begin, append, append, …) and is put together in the app's cache. Only files that begin itself has made are ever
 * written, saved, shared or deleted. Every other path is turned down, whatever the page asks for.
 */
@CapacitorPlugin(name = "Kathrika", permissions = {
    @Permission(alias = "storage", strings = { Manifest.permission.WRITE_EXTERNAL_STORAGE }),
    @Permission(alias = "messages", strings = { Manifest.permission.POST_NOTIFICATIONS })
})
public class KathrikaPlugin extends Plugin {

    /** Files are handled one after the other, away from the page and the screen. One for the whole app, so that saving goes on when the screen is made anew. */
    private static final ExecutorService FILES = Executors.newSingleThreadExecutor();
    private static final int HOUR = 3_600_000;
    /** Bytes that are put aside, and how many have to be free for that. */
    private static final long RESERVE = 16L << 20, PLENTY = 1_000_000_000L;

    private final Map<String, File> made = new ConcurrentHashMap<>();
    /** What another app has handed over and the page has not asked for yet. */
    private final List<Uri> handed = new ArrayList<>();
    /** What was chosen last in the phone's own picker. */
    private static volatile Uri[] chosen = {};
    /** When the phone has last stopped the page while the app itself went on, and whether that was a crash. */
    private static volatile long lost;
    private static volatile boolean lostInCrash;
    /** Android's reasons, by their numbers (ApplicationExitInfo). */
    private static final String[] WHY = {
        "unknown reason", "closed itself", "stopped by a signal", "too little memory on the phone", "crash", "crash in native code", "did not answer", "could not start", "a permission was changed",
        "used too much", "closed by the person or by an update", "stopped by the person", "something it needs was closed", "other reason", "did not wake up again", "the app was changed", "the app was updated"
    };

    private interface Job {
        void run() throws Exception;
    }

    private static class Problem extends Exception {

        final String code;

        Problem(String code, String message) {
            super(message);
            this.code = code;
        }
    }

    @Override
    public void load() {
        FILES.execute(() -> {
            delete(folder("making")); // from the last time, when the app was stopped halfway
            File photos = getContext().getExternalFilesDir(Environment.DIRECTORY_PICTURES); // the app's own folder, where the phone's camera app put photos for the page
            if (photos != null) delete(photos);
            tidy();
        });
    }

    static void pageLost(boolean crashed) {
        lost = System.currentTimeMillis();
        lostInCrash = crashed;
    }

    /** The last few times that the phone has closed the app, for "Report a problem". Android tells since version 11. */
    @PluginMethod
    public void ends(PluginCall call) {
        JSArray list = new JSArray();
        if (lost > 0) list.put(new JSObject().put("at", lost).put("why", lostInCrash ? "crash" : WHY[3]).put("part", "the page"));
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            ActivityManager phone = (ActivityManager) getContext().getSystemService(Context.ACTIVITY_SERVICE);
            int told = 0;
            for (ApplicationExitInfo end : phone.getHistoricalProcessExitReasons(null, 0, 24)) {
                int why = end.getReason();
                String part = end.getProcessName().contains(":") ? end.getProcessName().replaceAll("^[^:]*:|:.*", "") : "", words = end.getDescription();
                // the parts that draw the page come and go. Only what went wrong with them is worth telling
                if (part.equals("keep") || (!part.isEmpty() && (why < ApplicationExitInfo.REASON_SIGNALED || why > ApplicationExitInfo.REASON_EXCESSIVE_RESOURCE_USAGE))) continue;
                if (++told > 6) break;
                list.put(new JSObject().put("at", end.getTimestamp()).put("why", why >= 0 && why < WHY.length ? WHY[why] : "reason " + why).put("mb", end.getRss() / 1024).put("part", part).put("text", words == null ? "" : words));
            }
        }
        call.resolve(new JSObject().put("ends", list));
    }

    /** How much of the phone is free, and whether the projects are left alone when that gets short (Keep). */
    @PluginMethod
    public void room(PluginCall call) {
        File here = getContext().getFilesDir();
        call.resolve(new JSObject().put("free", here.getUsableSpace()).put("all", here.getTotalSpace()).put("kept", Keep.kept()).put("how", Keep.how()));
    }

    /** Puts some room aside while the phone has plenty. With `use` it goes, so that the last changes still fit on a phone that is full. */
    @PluginMethod
    public void reserve(PluginCall call) {
        boolean use = call.getBoolean("use", false);
        work(call, () -> {
            File file = new File(getContext().getNoBackupFilesDir(), "reserve");
            boolean freed = use && file.length() > 0 && file.delete();
            if (!use && file.length() < RESERVE && file.getParentFile().getUsableSpace() > PLENTY) {
                byte[] some = new byte[1 << 20];
                new Random().nextBytes(some); // nothing that takes less room than it is long
                try (OutputStream out = new FileOutputStream(file)) {
                    for (long n = 0; n < RESERVE; n += some.length) out.write(some);
                }
            }
            call.resolve(new JSObject().put("freed", freed));
        });
    }

    @PluginMethod
    public void tick(PluginCall call) {
        int ms = call.getInt("ms", 10);
        // The phone's own touch feedback, from light to firm. It stays quiet when the owner has switched that off.
        int feel = ms < 8 ? HapticFeedbackConstants.CLOCK_TICK : ms < 14 ? HapticFeedbackConstants.CONTEXT_CLICK : HapticFeedbackConstants.KEYBOARD_TAP;
        getActivity().runOnUiThread(() -> bridge.getWebView().performHapticFeedback(feel));
        call.resolve();
    }

    @PluginMethod
    public void begin(PluginCall call) {
        work(call, () -> {
            tidy();
            File dir = new File(folder("making"), UUID.randomUUID().toString()), file = new File(dir, safe(call.getString("name")));
            if (!dir.mkdirs() || !file.createNewFile()) throw new IOException("No file could be made in the app's cache");
            made.put(file.getPath(), file);
            call.resolve(new JSObject().put("path", file.getPath()));
        });
    }

    @PluginMethod
    public void append(PluginCall call) {
        work(call, () -> {
            File file = own(call);
            try (OutputStream out = new FileOutputStream(file, true)) {
                out.write(Base64.decode(call.getString("data", ""), Base64.DEFAULT));
            } catch (Exception e) {
                drop(file); // a file with a hole in it is of no use, and its space may be needed
                throw e;
            }
            call.resolve();
        });
    }

    @PluginMethod
    public void saveToGallery(PluginCall call) {
        // Since Android 10 an app may add to the gallery without asking. Before that it needs the storage permission.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q || getPermissionState("storage") == PermissionState.GRANTED) save(call);
        else requestPermissionForAlias("storage", call, "storageAnswered");
    }

    @PermissionCallback
    private void storageAnswered(PluginCall call) {
        if (getPermissionState("storage") == PermissionState.GRANTED) save(call);
        else work(call, () -> {
            drop(own(call));
            throw new Problem("DENIED", "Kathrika was not allowed to save files on this phone. That can be changed in the phone's settings.");
        });
    }

    private void save(PluginCall call) {
        work(call, () -> {
            File file = own(call);
            Uri uri;
            try {
                if (file.length() == 0) throw new Problem("EMPTY", "There is nothing in this file");
                long free = Environment.getExternalStorageDirectory().getUsableSpace(); // 0: the phone does not say
                if (free > 0 && free < file.length()) throw new Problem("NO_SPACE", "There is not enough free space on this phone");
                String name = safe(call.getString("name", file.getName())), type = typeOf(name, call.getString("mime"));
                uri = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q ? publish(file, name, type) : publishOnOldPhones(file, name, type);
            } finally {
                drop(file);
            }
            call.resolve(new JSObject().put("uri", uri.toString()));
        });
    }

    /** Android 10 and later: the media library makes the file, and shows it to nobody until it is complete. */
    @RequiresApi(Build.VERSION_CODES.Q)
    private Uri publish(File file, String name, String type) throws IOException {
        String kind = type.substring(0, type.indexOf('/')), phone = MediaStore.VOLUME_EXTERNAL_PRIMARY;
        Uri library = kind.equals("video") ? MediaStore.Video.Media.getContentUri(phone)
            : kind.equals("image") ? MediaStore.Images.Media.getContentUri(phone)
            : kind.equals("audio") ? MediaStore.Audio.Media.getContentUri(phone)
            : MediaStore.Downloads.getContentUri(phone);
        ContentResolver resolver = getContext().getContentResolver();
        ContentValues entry = new ContentValues();
        entry.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
        entry.put(MediaStore.MediaColumns.MIME_TYPE, type);
        entry.put(MediaStore.MediaColumns.RELATIVE_PATH, publicFolder(type) + "/Kathrika");
        entry.put(MediaStore.MediaColumns.IS_PENDING, 1);
        Uri uri = resolver.insert(library, entry);
        if (uri == null) throw new IOException("The phone's gallery did not take the file");
        try {
            try (InputStream in = new FileInputStream(file); OutputStream out = resolver.openOutputStream(uri, "w")) {
                copy(in, out);
            }
            entry.clear();
            entry.put(MediaStore.MediaColumns.IS_PENDING, 0);
            resolver.update(uri, entry, null, null);
            return uri;
        } catch (IOException | RuntimeException e) {
            resolver.delete(uri, null, null);
            throw e;
        }
    }

    /** Android 8 and 9: a plain file in the public folder, and a word to the gallery that it is there. */
    @SuppressWarnings("deprecation")
    private Uri publishOnOldPhones(File file, String name, String type) throws IOException {
        File dir = new File(Environment.getExternalStoragePublicDirectory(publicFolder(type)), "Kathrika");
        if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException("The folder " + dir + " could not be made");
        String end = ending(name), start = name.substring(0, name.length() - end.length());
        File to = new File(dir, name);
        for (int n = 1; !to.createNewFile(); n++) to = new File(dir, start + " (" + n + ")" + end);
        try (InputStream in = new FileInputStream(file); OutputStream out = new FileOutputStream(to)) {
            copy(in, out);
        } catch (IOException | RuntimeException e) {
            to.delete();
            throw e;
        }
        MediaScannerConnection.scanFile(getContext(), new String[] { to.getPath() }, new String[] { type }, null);
        return Uri.fromFile(to);
    }

    private static String publicFolder(String type) {
        return type.startsWith("video/") ? Environment.DIRECTORY_MOVIES
            : type.startsWith("image/") ? Environment.DIRECTORY_PICTURES
            : type.startsWith("audio/") ? Environment.DIRECTORY_MUSIC
            : Environment.DIRECTORY_DOWNLOADS;
    }

    @PluginMethod
    public void share(PluginCall call) {
        work(call, () -> {
            File file = own(call);
            // The other app reads the file in its own time, maybe long after this. So it moves to the folder that tidy() leaves alone for an hour.
            File dir = new File(folder("shared"), UUID.randomUUID().toString()), out = new File(dir, file.getName());
            boolean moved = dir.mkdirs() && file.renameTo(out);
            drop(file);
            if (!moved) throw new IOException("The file could not be made ready for sharing");
            Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", out);
            Intent send = new Intent(Intent.ACTION_SEND);
            send.setType(typeOf(out.getName(), call.getString("mime")));
            send.putExtra(Intent.EXTRA_STREAM, uri);
            send.setClipData(ClipData.newUri(getContext().getContentResolver(), out.getName(), uri)); // gives the chosen app the right to read, and the sheet a preview
            send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            getActivity().runOnUiThread(() -> {
                try {
                    getActivity().startActivity(Intent.createChooser(send, null));
                    call.resolve(); // the sheet is open; Android does not tell what comes of it
                } catch (RuntimeException e) {
                    call.reject("The share sheet did not open", "FAILED", e);
                }
            });
        });
    }

    /** "Share" in the gallery or another app, or "Open with", with Kathrika chosen. This comes at the start of the app and while it runs. */
    @Override
    protected void handleOnNewIntent(Intent intent) {
        List<Uri> files = new ArrayList<>();
        try {
            if (Intent.ACTION_SEND.equals(intent.getAction())) {
                files.add(IntentCompat.getParcelableExtra(intent, Intent.EXTRA_STREAM, Uri.class));
            } else if (Intent.ACTION_SEND_MULTIPLE.equals(intent.getAction())) {
                List<Uri> several = IntentCompat.getParcelableArrayListExtra(intent, Intent.EXTRA_STREAM, Uri.class);
                if (several != null) files.addAll(several);
            } else if (Intent.ACTION_VIEW.equals(intent.getAction())) {
                files.add(intent.getData());
            }
        } catch (RuntimeException e) {
            return; // whatever that app has put in there, it is no file
        }
        // Only what the other app itself lends: a "file:" address could point into this app's own folders.
        files.removeIf((uri) -> uri == null || !ContentResolver.SCHEME_CONTENT.equals(uri.getScheme()));
        if (files.isEmpty()) return;
        synchronized (handed) {
            handed.addAll(files);
        }
        notifyListeners("given", new JSObject());
    }

    /** The addresses of those files. Each is given out once. */
    @PluginMethod
    public void given(PluginCall call) {
        work(call, () -> {
            List<Uri> list;
            synchronized (handed) {
                list = new ArrayList<>(handed);
                handed.clear();
            }
            call.resolve(new JSObject().put("files", about(list)));
        });
    }

    static void chose(Uri[] files) {
        chosen = files == null ? new Uri[0] : files;
    }

    /** Some web views cannot read what they get from the phone's photo picker. The app can, so the page asks for the addresses of those files. */
    @PluginMethod
    public void chosen(PluginCall call) {
        work(call, () -> call.resolve(new JSObject().put("files", about(Arrays.asList(chosen)))));
    }

    private JSArray about(List<Uri> list) {
        ContentResolver phone = getContext().getContentResolver();
        JSArray files = new JSArray();
        for (Uri uri : list) {
            String name = null, type = null;
            try {
                type = phone.getType(uri);
                try (Cursor c = phone.query(uri, new String[] { OpenableColumns.DISPLAY_NAME }, null, null, null)) {
                    if (c != null && c.moveToFirst()) name = c.getString(0);
                }
            } catch (RuntimeException e) {
                // Some apps tell neither. The page finds out from the file itself what it is.
            }
            files.put(new JSObject().put("url", uri.toString()).put("name", name == null ? "" : name).put("type", type == null ? "" : type));
        }
        return files;
    }

    /** Keeps the screen on while a long video is made. */
    @PluginMethod
    public void awake(PluginCall call) {
        boolean on = call.getBoolean("on", false);
        getActivity().runOnUiThread(() -> {
            if (on) getActivity().getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            else getActivity().getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        });
        call.resolve();
    }

    /** An export begins, has got further, or is over. ExportService keeps it going while another app is on the screen. */
    @PluginMethod
    public void working(PluginCall call) {
        Context app = getContext().getApplicationContext();
        Integer percent = call.getInt("percent");
        if (!call.getBoolean("on", false)) ExportService.stop(app, bridge.getApp().isActive() ? null : call.getString("title"), call.getString("text", ""));
        else if (percent == null) ExportService.start(app, call.getString("title", ""), call.getString("text", ""));
        else ExportService.tell(app, percent);
        call.resolve();
    }

    /** Since Android 13 the owner is asked whether an app may show messages. This asks once; the export does not depend on the answer. */
    @PluginMethod
    public void messages(PluginCall call) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && getPermissionState("messages") == PermissionState.PROMPT) requestPermissionForAlias("messages", call, "messagesAnswered");
        else call.resolve();
    }

    @PermissionCallback
    private void messagesAnswered(PluginCall call) {
        call.resolve();
    }

    @Override
    protected void handleOnResume() {
        ExportService.seen(getContext());
    }

    /** The page is closed, and what it was making with it. */
    @Override
    protected void handleOnDestroy() {
        ExportService.stop(getContext().getApplicationContext(), null, null);
    }

    /** For the back button (MainActivity): the page has nothing left to close. The app steps aside and keeps the work open. */
    @PluginMethod
    public void leave(PluginCall call) {
        getActivity().runOnUiThread(() -> getActivity().moveTaskToBack(true));
        call.resolve();
    }

    private void work(PluginCall call, Job job) {
        FILES.execute(() -> {
            try {
                job.run();
            } catch (Problem e) {
                call.reject(e.getMessage(), e.code);
            } catch (Throwable e) { // anything that got out of here would close the app
                boolean full = e.getCause() instanceof ErrnoException && ((ErrnoException) e.getCause()).errno == OsConstants.ENOSPC;
                if (full) call.reject("There is not enough free space on this phone", "NO_SPACE", new Exception(e));
                else call.reject("The file could not be handled: " + e.getMessage(), "FAILED", new Exception(e));
            }
        });
    }

    /** The file behind a path, if begin gave out exactly this path and the file is not finished yet. */
    private File own(PluginCall call) throws Problem {
        String path = call.getString("path");
        File file = path == null ? null : made.get(path);
        if (file == null) throw new Problem("UNKNOWN_FILE", "This is not a file that Kathrika is working on");
        return file;
    }

    private void drop(File file) {
        made.remove(file.getPath());
        delete(file.getParentFile());
    }

    private File folder(String name) {
        return new File(getContext().getCacheDir(), "kathrika/" + name);
    }

    /** Removes what was shared more than an hour ago, or ten minutes when the phone is nearly full. */
    private void tidy() {
        File[] shared = folder("shared").listFiles();
        if (shared == null) return;
        int keep = getContext().getCacheDir().getUsableSpace() < 3L << 30 ? HOUR / 6 : HOUR;
        for (File dir : shared) if (System.currentTimeMillis() - dir.lastModified() > keep) delete(dir);
    }

    private static void delete(File file) {
        File[] inside = file.listFiles();
        if (inside != null) for (File f : inside) delete(f);
        file.delete();
    }

    private static void copy(InputStream in, OutputStream out) throws IOException {
        if (out == null) throw new IOException("The new file cannot be written");
        byte[] piece = new byte[1 << 20];
        for (int n; (n = in.read(piece)) > 0; ) out.write(piece, 0, n);
    }

    /** ".mp4" of "Onam.mp4", or nothing. */
    private static String ending(String name) {
        int dot = name.lastIndexOf('.');
        return dot > 0 && name.length() - dot <= 12 ? name.substring(dot) : "";
    }

    /** A file name that every phone takes: no folders, no control characters, not too long (a Malayalam letter counts three bytes). The ending stays. */
    static String safe(String wish) {
        String name = (wish == null ? "" : wish).replaceAll("[\\\\/:*?\"<>|\\x00-\\x1f\\x7f]", "_").replaceAll("^[.\\s]+|\\s+$", "");
        if (name.isEmpty()) return "Kathrika";
        String end = ending(name), start = name.substring(0, name.length() - end.length());
        while (start.getBytes(StandardCharsets.UTF_8).length > 180) start = start.substring(0, start.offsetByCodePoints(start.length(), -1));
        return start + end;
    }

    /** What the phone itself calls files with this ending, if that agrees with what the page says: with any other type, Android puts a second ending behind the name. */
    static String typeOf(String name, String said) {
        String end = ending(name), type = said == null ? "" : said.replaceAll(";.*", "").trim().toLowerCase(Locale.ROOT);
        String known = end.isEmpty() ? null : MimeTypeMap.getSingleton().getMimeTypeFromExtension(end.substring(1).toLowerCase(Locale.ROOT));
        if (known != null && (!type.contains("/") || known.startsWith(type.substring(0, type.indexOf('/') + 1)))) return known;
        if (type.matches("(video|image|audio)/.+") || (end.isEmpty() && type.contains("/"))) return type;
        return known != null ? known : "application/octet-stream";
    }
}
