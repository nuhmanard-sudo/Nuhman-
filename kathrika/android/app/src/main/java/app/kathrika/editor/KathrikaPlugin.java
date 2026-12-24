package app.kathrika.editor;

import android.Manifest;
import android.app.ActivityManager;
import android.app.ApplicationExitInfo;
import android.content.ClipData;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.BatteryManager;
import android.os.Build;
import android.os.Environment;
import android.os.ParcelFileDescriptor;
import android.os.PowerManager;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import android.system.ErrnoException;
import android.system.OsConstants;
import android.util.Base64;
import android.view.HapticFeedbackConstants;
import android.view.WindowManager;
import android.webkit.MimeTypeMap;
import androidx.annotation.ChecksSdkIntAtLeast;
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
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * The phone's side of src/platform/index.ts: a light tick under the finger, finished files on their way to the gallery or to another app, and files
 * that another app hands over.
 *
 * A file arrives in pieces (begin, append, append, …) and is put together in the app's cache, or straight in the gallery when it is to be saved, so that a
 * long video does not need its space twice. Only files that begin itself has made are ever written, saved, shared or deleted. Every other path is turned
 * down, whatever the page asks for.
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

    private final Map<String, Making> made = new ConcurrentHashMap<>();
    /** What this page has put into the gallery. */
    private final Set<String> saved = ConcurrentHashMap.newKeySet();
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

    /** A file that the page is filling. */
    private static class Making {

        /** In the app's cache… */
        final File file;
        /** …or an entry in the gallery, which nobody sees before it is complete. */
        final Uri entry;
        final OutputStream out;
        long size;

        Making(File file, Uri entry, OutputStream out) {
            this.file = file;
            this.entry = entry;
            this.out = out;
        }

        String path() {
            return entry == null ? file.getPath() : entry.toString();
        }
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
            // from the last time, when the app was stopped halfway
            delete(folder("making"));
            for (String entry : unfinished().getAll().keySet()) unlist(Uri.parse(entry));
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

    /** How much of the phone is free, how often a film is on it while it is being saved, and whether the projects are left alone when room gets short (Keep). */
    @PluginMethod
    public void room(PluginCall call) {
        File here = getContext().getFilesDir();
        call.resolve(new JSObject().put("free", here.getUsableSpace()).put("all", here.getTotalSpace()).put("copies", straight() ? 2 : 3).put("kept", Keep.kept()).put("how", Keep.how()));
    }

    /** Where photos and videos come from on this phone: which app is its gallery, for the report of a problem. */
    @PluginMethod
    public void pictures(PluginCall call) {
        String says;
        try {
            says = Gallery.describe(getContext());
        } catch (RuntimeException e) {
            // the phone's list of apps can fail. That must not close the app, least of all while somebody reports a problem
            says = "cannot be told: " + e;
        }
        call.resolve(new JSObject().put("says", says));
    }

    /** How the phone feels, for "Test this phone": the battery's degrees, what the phone says about its warmth (0 is fine, from 3 on it slows down), how full the battery is, and the memory. */
    @PluginMethod
    public void condition(PluginCall call) {
        Context context = getContext();
        JSObject says = new JSObject();
        Intent battery = context.registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED)); // nobody listens: this only reads what was said last
        if (battery != null) {
            int tenths = battery.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, Integer.MIN_VALUE), level = battery.getIntExtra(BatteryManager.EXTRA_LEVEL, -1), full = battery.getIntExtra(BatteryManager.EXTRA_SCALE, -1);
            if (tenths != Integer.MIN_VALUE) says.put("battery", tenths / 10.0);
            if (level >= 0 && full > 0) says.put("level", Math.round(level * 100f / full));
            says.put("plugged", battery.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) != 0);
        }
        PowerManager power = (PowerManager) context.getSystemService(Context.POWER_SERVICE);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q && power != null) says.put("heat", power.getCurrentThermalStatus());
        ActivityManager.MemoryInfo memory = new ActivityManager.MemoryInfo();
        ActivityManager apps = (ActivityManager) context.getSystemService(Context.ACTIVITY_SERVICE);
        if (apps != null) {
            apps.getMemoryInfo(memory);
            says.put("free", memory.availMem).put("memory", memory.totalMem);
        }
        call.resolve(says);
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
            String name = safe(call.getString("name"));
            Making m;
            if (call.getBoolean("save", false) && straight()) {
                long free = Environment.getExternalStorageDirectory().getUsableSpace(); // 0: the phone does not say
                if (free > 0 && free < call.getData().optLong("size")) throw new Problem("NO_SPACE", "There is not enough free space on this phone");
                Uri entry = list(name, typeOf(name, call.getString("mime")));
                OutputStream out = null;
                try {
                    out = getContext().getContentResolver().openOutputStream(entry, "w");
                } finally {
                    if (out == null) unlist(entry);
                }
                if (out == null) throw new IOException("The phone's gallery did not open the new file");
                m = new Making(null, entry, out);
            } else {
                File dir = new File(folder("making"), UUID.randomUUID().toString()), file = new File(dir, name);
                if (!dir.mkdirs()) throw new IOException("No file could be made in the app's cache");
                m = new Making(file, null, new FileOutputStream(file));
            }
            made.put(m.path(), m);
            call.resolve(new JSObject().put("path", m.path()));
        });
    }

    /** Since Android 10 an app may add to the gallery without asking, and fill the new file bit by bit. */
    @ChecksSdkIntAtLeast(api = Build.VERSION_CODES.Q)
    private static boolean straight() {
        return Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q;
    }

    @PluginMethod
    public void append(PluginCall call) {
        work(call, () -> {
            Making m = own(call);
            try {
                byte[] piece = Base64.decode(call.getString("data", ""), Base64.DEFAULT);
                m.out.write(piece);
                m.size += piece.length;
            } catch (Exception e) {
                drop(m); // a file with a hole in it is of no use, and its space may be needed
                throw e;
            }
            call.resolve();
        });
    }

    /** The page has given up on a file. */
    @PluginMethod
    public void forget(PluginCall call) {
        work(call, () -> {
            drop(own(call));
            call.resolve();
        });
    }

    @PluginMethod
    public void saveToGallery(PluginCall call) {
        if (straight() || getPermissionState("storage") == PermissionState.GRANTED) save(call);
        else requestPermissionForAlias("storage", call, "storageAnswered");
    }

    @PermissionCallback
    private void storageAnswered(PluginCall call) {
        if (call == null) return; // the app or its screen was made anew while the phone was asking: the page that wanted to save is gone, and load() has cleared its file away
        if (getPermissionState("storage") == PermissionState.GRANTED) save(call);
        else work(call, () -> {
            drop(own(call));
            throw new Problem("DENIED", "Kathrika was not allowed to save files on this phone. That can be changed in the phone's settings.");
        });
    }

    private void save(PluginCall call) {
        work(call, () -> {
            Making m = own(call);
            try {
                if (m.size == 0) throw new Problem("EMPTY", "There is nothing in this file");
                m.out.close();
                if (straight() && m.entry != null) {
                    show(m);
                    call.resolve(new JSObject().put("uri", m.path()));
                } else {
                    long free = Environment.getExternalStorageDirectory().getUsableSpace(); // 0: the phone does not say
                    if (free > 0 && free < m.size) throw new Problem("NO_SPACE", "There is not enough free space on this phone");
                    String name = safe(call.getString("name", m.file.getName()));
                    publishOnOldPhones(m.file, name, typeOf(name, call.getString("mime")));
                    call.resolve();
                }
            } finally {
                drop(m);
            }
        });
    }

    /** Android 10 and later: the media library makes the file, and shows it to nobody until it is complete. */
    @RequiresApi(Build.VERSION_CODES.Q)
    private Uri list(String name, String type) throws IOException {
        String kind = type.substring(0, type.indexOf('/')), phone = MediaStore.VOLUME_EXTERNAL_PRIMARY;
        Uri library = kind.equals("video") ? MediaStore.Video.Media.getContentUri(phone)
            : kind.equals("image") ? MediaStore.Images.Media.getContentUri(phone)
            : kind.equals("audio") ? MediaStore.Audio.Media.getContentUri(phone)
            : MediaStore.Downloads.getContentUri(phone);
        ContentValues entry = new ContentValues();
        entry.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
        entry.put(MediaStore.MediaColumns.MIME_TYPE, type);
        entry.put(MediaStore.MediaColumns.RELATIVE_PATH, publicFolder(type) + "/Kathrika");
        entry.put(MediaStore.MediaColumns.IS_PENDING, 1);
        Uri uri = getContext().getContentResolver().insert(library, entry);
        if (uri == null) throw new IOException("The phone's gallery did not take the file");
        unfinished().edit().putBoolean(uri.toString(), true).commit();
        return uri;
    }

    /** It is complete, and everybody may see it. */
    @RequiresApi(Build.VERSION_CODES.Q)
    private void show(Making m) throws IOException {
        ContentResolver phone = getContext().getContentResolver();
        try (ParcelFileDescriptor file = phone.openFileDescriptor(m.entry, "r")) {
            if (file == null || file.getStatSize() != m.size) throw new IOException("The file did not arrive in the gallery as a whole");
        }
        ContentValues entry = new ContentValues();
        entry.put(MediaStore.MediaColumns.IS_PENDING, 0);
        if (phone.update(m.entry, entry, null, null) < 1) throw new IOException("The phone's gallery did not take the file");
        made.remove(m.path());
        saved.add(m.path());
        unfinished().edit().remove(m.path()).apply();
    }

    /** Entries in the gallery that are not complete yet. Written down, so that they can be taken out when the app was closed in the middle of it. */
    private SharedPreferences unfinished() {
        return getContext().getSharedPreferences("unfinished", Context.MODE_PRIVATE);
    }

    private void unlist(Uri entry) {
        try {
            getContext().getContentResolver().delete(entry, null, null);
        } catch (RuntimeException e) {
            // it is not there any more, or no longer this app's
        }
        unfinished().edit().remove(entry.toString()).apply();
    }

    /** Android 8 and 9: a plain file in the public folder, and a word to the gallery that it is there. */
    @SuppressWarnings("deprecation")
    private void publishOnOldPhones(File file, String name, String type) throws IOException {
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
            String kept = call.getString("uri"), name;
            Uri uri;
            if (kept != null) { // it is in the gallery already, so nothing has to be copied
                if (!saved.contains(kept)) throw new Problem("UNKNOWN_FILE", "This is not a file that Kathrika has saved");
                uri = Uri.parse(kept);
                name = safe(call.getString("name"));
                try (InputStream in = getContext().getContentResolver().openInputStream(uri)) {
                    if (in == null || in.read() < 0) throw new IOException("nothing in it");
                } catch (IOException | RuntimeException e) {
                    throw new Problem("GONE", "This file is not in the gallery any more");
                }
            } else {
                Making m = own(call);
                // The other app reads the file in its own time, maybe long after this. So it moves to the folder that tidy() leaves alone for an hour.
                name = m.file == null ? "" : m.file.getName();
                File dir = new File(folder("shared"), UUID.randomUUID().toString()), out = new File(dir, name);
                boolean moved;
                try {
                    m.out.close();
                    moved = m.file != null && dir.mkdirs() && m.file.renameTo(out);
                } finally {
                    drop(m);
                }
                if (!moved) throw new IOException("The file could not be made ready for sharing");
                uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", out);
            }
            Intent send = new Intent(Intent.ACTION_SEND);
            send.setType(typeOf(name, call.getString("mime")));
            send.putExtra(Intent.EXTRA_STREAM, uri);
            send.setClipData(ClipData.newUri(getContext().getContentResolver(), name, uri)); // gives the chosen app the right to read, and the sheet a preview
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

    /** A photo of a kind that no web view shows, as a JPEG file. Nothing comes for a file that is none. */
    @PluginMethod
    public void shown(PluginCall call) {
        work(call, () -> {
            Uri made = Shown.jpeg(getContext(), Uri.parse(call.getString("url", "")));
            call.resolve(new JSObject().put("files", about(made == null ? new ArrayList<>() : Arrays.asList(made))));
        });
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
        if (call != null) call.resolve(); // without one, the app or its screen was made anew while the phone was asking, and nobody waits for the answer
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
    private Making own(PluginCall call) throws Problem {
        String path = call.getString("path");
        Making m = path == null ? null : made.get(path);
        if (m == null) throw new Problem("UNKNOWN_FILE", "This is not a file that Kathrika is working on");
        return m;
    }

    /** Away with it, unless it is in the gallery by now. */
    private void drop(Making m) {
        try {
            m.out.close();
        } catch (IOException e) {
            // it goes anyway
        }
        if (made.remove(m.path()) == null) return;
        if (m.entry != null) unlist(m.entry);
        else delete(m.file.getParentFile());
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
