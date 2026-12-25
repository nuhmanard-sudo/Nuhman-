package app.kathrika.editor;

import android.app.ActivityManager;
import android.content.ContentProvider;
import android.content.ContentProviderClient;
import android.content.ContentValues;
import android.content.Context;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.Process;
import android.os.SystemClock;
import android.util.Log;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.IOException;
import java.io.RandomAccessFile;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

/**
 * Keeps the projects on a phone that is nearly full.
 *
 * The page keeps everything (projects, clips, fonts) in the web view's own storage. When less than about 2 GB of a phone are free, a web view clears
 * what pages have stored: all of it at once, without a word, and even while the app is open. Only what is marked as "to be kept" stays. In a browser
 * the page asks for that mark (keepStorage in src/lib/db.ts), but a web view has nobody to ask and always says no. So the app sets it: it is one
 * number in the small database in which the web view lists what pages have stored.
 *
 * That list may only be touched while no web view runs in this process, which is before the screen is made. At the very first start it does not exist
 * yet, because the web view makes it with the first page that stores something. Then another process of the app (FirstPage) opens a tiny page with the
 * same address, and is ended. That takes a second or two, once.
 *
 * How the list looks is the web view's own business and may change. So whatever is not as expected is left alone, only a changed copy that is
 * sound takes the place of the list, and nothing here keeps the app from starting.
 */
public final class Keep {

    /** The page's address, as the list has it. */
    private static final String PAGE = "https://localhost/";
    /** What somebody waits for at the very first start at most. */
    private static final int PATIENCE = 4000;
    private static final int ONE_BY_ONE = 0x0101;
    /** What the page stores under. Its name changed: "default" up to the ninth form of the list (web view 113 has that one), "_default" from the tenth on. */
    private static final String OURS = "storage_key = ? AND name IN ('_default', 'default')", NOTHING = "nothing listed", KEPT = "kept";

    private static boolean looked;
    private static volatile boolean kept;
    private static volatile String how = "not looked at";

    private Keep() {}

    /** Whether the web view leaves the projects alone, and how that came about, for "Report a problem". */
    static boolean kept() {
        return kept;
    }

    static String how() {
        return how;
    }

    /** Has to run before the first web view of this process. */
    static void projects(Context app) {
        if (looked) return;
        looked = true;
        long from = SystemClock.elapsedRealtime();
        try {
            File list = new File(app.getDir("webview", Context.MODE_PRIVATE), "Default/WebStorage/QuotaManager");
            String found = mark(app, list);
            if (found.equals(NOTHING) && again(app)) found = firstPage(app) ? mark(app, list) + ", with a first page" : "no first page";
            kept = found.startsWith(KEPT);
            how = found + ", " + (SystemClock.elapsedRealtime() - from) + " ms";
        } catch (Exception | LinkageError e) {
            how = String.valueOf(e);
            Log.w("Kathrika", "The projects could not be marked as to be kept", e);
        }
    }

    private static String mark(Context app, File list) throws IOException {
        if (!list.exists()) return NOTHING;
        if (wayOfWriting(list) != ONE_BY_ONE) return "listed in another way"; // then what belongs together lies in other files
        File copy = new File(app.getCacheDir(), "list");
        SQLiteDatabase.deleteDatabase(copy); // what may be left of a try that was cut short
        try {
            // Android stops an app without a word, so the web view was mostly in the middle of something. Its notes about that are copied too: with them
            // SQLite goes back to the last state that was complete
            if (journal(list).length() > 0) Files.copy(journal(list).toPath(), journal(copy).toPath());
            Files.copy(list.toPath(), copy.toPath());
            try (SQLiteDatabase db = open(copy)) {
                String[] page = { PAGE };
                try (Cursor row = db.rawQuery("SELECT persistent FROM buckets WHERE " + OURS, page)) {
                    if (!row.moveToFirst()) return NOTHING;
                    if (row.getInt(0) == 1) return KEPT;
                }
                ContentValues yes = new ContentValues();
                yes.put("persistent", 1);
                if (db.update("buckets", yes, OURS, page) != 1) throw new IOException("the mark could not be set");
                // some versions of Android switch every database that they open to another way of writing, and the file remembers that
                try (Cursor now = db.rawQuery("PRAGMA journal_mode = DELETE", null)) {
                    now.moveToFirst();
                }
                if (!db.isDatabaseIntegrityOk()) throw new IOException("the copy is not sound");
            }
            if (wayOfWriting(copy) != ONE_BY_ONE || journal(copy).length() > 0) throw new IOException("the copy is not as expected");
            if (!copy.renameTo(list)) throw new IOException("the copy cannot take its place");
            if (journal(list).exists() && !journal(list).delete()) throw new IOException("the old notes are still there");
            return KEPT + " from now on";
        } finally {
            SQLiteDatabase.deleteDatabase(copy);
        }
    }

    private static File journal(File database) {
        return new File(database.getPath() + "-journal");
    }

    /** Without the table that Android would add for itself, and without its habit of deleting a database that it finds broken. */
    private static SQLiteDatabase open(File file) {
        return SQLiteDatabase.openDatabase(file.getPath(), null, SQLiteDatabase.OPEN_READWRITE | SQLiteDatabase.NO_LOCALIZED_COLLATORS, (broken) -> Log.w("Kathrika", "broken: " + broken.getPath()));
    }

    /** The two numbers in the head of the file that say how it is written to: straight into the file, with notes beside it (1), or into a second file first (2). */
    private static int wayOfWriting(File file) throws IOException {
        try (RandomAccessFile f = new RandomAccessFile(file, "r")) {
            f.seek(18);
            return f.readUnsignedShort();
        }
    }

    /** Whether to try with a first page: not again and again on a phone where that does not work. */
    private static boolean again(Context app) {
        SharedPreferences notes = app.getSharedPreferences("keep", Context.MODE_PRIVATE);
        int tries = notes.getInt("first", 0);
        if (tries < 2) notes.edit().putInt("first", tries + 1).commit();
        return tries < 2;
    }

    private static boolean firstPage(Context app) throws InterruptedException {
        boolean[] done = { false };
        Thread asks = new Thread(() -> {
            // "unstable": otherwise Android would close the app together with the other process
            try (ContentProviderClient other = app.getContentResolver().acquireUnstableContentProviderClient(app.getPackageName() + ".keep")) {
                Bundle said = other == null ? null : other.call("open", null, null);
                done[0] = said != null && said.getBoolean("done");
            } catch (Exception e) {
                Log.w("Kathrika", "The first page could not be opened", e);
            }
        });
        asks.start();
        asks.join(PATIENCE);
        end(app); // two processes may not use the web view's storage at the same time
        return done[0];
    }

    private static void end(Context app) {
        ActivityManager phone = (ActivityManager) app.getSystemService(Context.ACTIVITY_SERVICE);
        List<ActivityManager.RunningAppProcessInfo> ours = phone.getRunningAppProcesses();
        if (ours == null) return;
        for (ActivityManager.RunningAppProcessInfo p : ours) {
            if (!p.processName.endsWith(":keep")) continue;
            Process.killProcess(p.pid);
            for (int i = 0; i < 100 && new File("/proc/" + p.pid).exists(); i++) SystemClock.sleep(10);
        }
    }

    /** The other process: a provider, because that is the one part of an app that another can call and wait for. */
    public static class FirstPage extends ContentProvider {

        private WebView page;

        @Override
        public Bundle call(String what, String argument, Bundle more) {
            Bundle said = new Bundle();
            CountDownLatch done = new CountDownLatch(1);
            new Handler(Looper.getMainLooper()).post(() -> {
                try {
                    page = new WebView(getContext());
                    page.getSettings().setJavaScriptEnabled(true);
                    page.setWebViewClient(new WebViewClient() {
                        @Override
                        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest asked) {
                            // storing something is what puts a page on the list; the list is written before the answer comes
                            String first = "<script>var r = indexedDB.open('first'); r.onsuccess = function () { r.result.close(); indexedDB.deleteDatabase('first').onsuccess = function () { document.title = 'stored'; }; };</script>";
                            return new WebResourceResponse("text/html", "utf-8", new ByteArrayInputStream(first.getBytes(StandardCharsets.UTF_8)));
                        }
                    });
                    page.setWebChromeClient(new WebChromeClient() {
                        @Override
                        public void onReceivedTitle(WebView view, String title) {
                            if (!"stored".equals(title)) return;
                            said.putBoolean("done", true);
                            done.countDown();
                        }
                    });
                    page.loadUrl(PAGE);
                } catch (Throwable e) { // a phone without a web view, or one that is being updated
                    Log.w("Kathrika", "No first page", e);
                    done.countDown();
                }
            });
            try {
                done.await(PATIENCE, TimeUnit.MILLISECONDS);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
            return said;
        }

        @Override
        public boolean onCreate() {
            return true;
        }

        @Override
        public Cursor query(Uri uri, String[] columns, String where, String[] values, String order) {
            return null;
        }

        @Override
        public String getType(Uri uri) {
            return null;
        }

        @Override
        public Uri insert(Uri uri, ContentValues values) {
            return null;
        }

        @Override
        public int delete(Uri uri, String where, String[] values) {
            return 0;
        }

        @Override
        public int update(Uri uri, ContentValues values, String where, String[] more) {
            return 0;
        }
    }
}
