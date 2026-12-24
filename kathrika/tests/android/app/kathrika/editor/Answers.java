package app.kathrika.editor;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Intent;
import android.net.Uri;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient.FileChooserParams;
import androidx.activity.result.ActivityResultCallback;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContract;
import com.getcapacitor.Bridge;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import libcore.content.type.MimeMap;

/**
 * FilePicker.java with galleries that answer as Android's own picker never does, and with ones that cannot be opened. The gallery of the simulated
 * phone always answers well, so the others are played here: the page asks, the phone opens something or refuses to, and an answer comes back. A page
 * can only ask again after it has its answer, so every question has to get exactly one. Capacitor and AndroidX are not there without Gradle: small
 * classes in tests/android stand in for what FilePicker.java uses of them, and KathrikaPlugin.java beside this file for the app's plugin.
 * Run: sh tests/android/run.sh <android-all.jar>. Not a part of the app.
 */
public class Answers {

    /** The phone behind the app: what it opened, what it refuses to open, and the answer of the app that is open. */
    static final class Phone extends Bridge {
        final List<Intent> opened = new ArrayList<>(); RuntimeException noBrowser, noPicker, noGallery; Way<?, ?> way;
        @Override public <I, O> ActivityResultLauncher<I> registerForActivityResult(ActivityResultContract<I, O> contract, ActivityResultCallback<O> callback) { Way<I, O> w = new Way<>(this, contract, callback); way = w; return w; }
        void open(Intent to) {
            // a request that names its screen goes to the gallery that the search found
            RuntimeException no = to.getComponent() != null ? noGallery : Intent.ACTION_GET_CONTENT.equals(to.getAction()) ? noPicker : noBrowser;
            if (no != null) throw no;
            opened.add(to);
        }
        void answers(int code, Intent with) { way.back(code, with); }
    }
    /** The way to another app and back, as AndroidX keeps it for whoever registered. */
    static final class Way<I, O> extends ActivityResultLauncher<I> {
        final Phone phone; final ActivityResultContract<I, O> contract; final ActivityResultCallback<O> callback;
        Way(Phone phone, ActivityResultContract<I, O> contract, ActivityResultCallback<O> callback) { this.phone = phone; this.contract = contract; this.callback = callback; }
        @Override public void launch(I input) { phone.open(contract.createIntent(null, input)); }
        void back(int code, Intent with) { callback.onActivityResult(contract.parseResult(code, with)); }
    }
    /** What a page asks for, as the web view tells it. Its own request is Android's: for files of the first kind that the page named. */
    static final class Asked extends FileChooserParams {
        final boolean several, camera; final String[] kinds;
        Asked(boolean several, boolean camera, String... kinds) { this.several = several; this.camera = camera; this.kinds = kinds; }
        @Override public int getMode() { return several ? MODE_OPEN_MULTIPLE : MODE_OPEN; }
        @Override public String[] getAcceptTypes() { return kinds; }
        @Override public boolean isCaptureEnabled() { return camera; }
        @Override public CharSequence getTitle() { return null; }
        @Override public String getFilenameHint() { return null; }
        @Override public Intent createIntent() { return new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType(kinds[0]); }
    }
    /** The page, and what it hears back. */
    static final class Page implements ValueCallback<Uri[]> {
        int answers; Uri[] got;
        @Override public void onReceiveValue(Uri[] files) { answers++; got = files; }
        String heard() { return answers == 0 ? "nothing yet" : answers > 1 ? answers + " answers" : got == null ? "no files" : Arrays.toString(got); }
    }
    /** One question of a page to a phone. There is no web view without a phone, so the picker gets none. */
    static final class Asks {
        final Phone phone = new Phone(); final Page page = new Page(); Gallery.Phone has;
        /** With a played phone (`has`) its galleries are found; without one the search fails, as it does for want of a web view. */
        final FilePicker picker = new FilePicker(phone) { @Override Intent gallery(android.webkit.WebView view, boolean images, boolean videos) { return has == null ? super.gallery(view, images, videos) : Gallery.request(has, images, videos); } };
        Asks(Gallery.Phone has, RuntimeException noGallery, boolean several, String... kinds) { this(has, noGallery, null, null, several, false, kinds); }
        Asks(RuntimeException noBrowser, RuntimeException noPicker, boolean several, boolean camera, String... kinds) { this(null, null, noBrowser, noPicker, several, camera, kinds); }
        Asks(Gallery.Phone has, RuntimeException noGallery, RuntimeException noBrowser, RuntimeException noPicker, boolean several, boolean camera, String... kinds) {
            this.has = has; phone.noGallery = noGallery; phone.noBrowser = noBrowser; phone.noPicker = noPicker;
            if (!picker.onShowFileChooser(null, page, new Asked(several, camera, kinds))) throw new AssertionError("the question is left to the web view, which answers it a second time");
        }
        Asks(boolean several, String... kinds) { this(null, null, several, false, kinds); }
        /** The request that went out, in the words of the simulated phone's gallery (tests/phones/gallery/Pick.java). */
        String opened() {
            if (phone.opened.size() != 1) return phone.opened.size() + " apps";
            Intent to = phone.opened.get(0);
            return to.getAction().replace("android.intent.action.", "") + ", kind " + to.getType() + ", several " + to.getBooleanExtra(Intent.EXTRA_ALLOW_MULTIPLE, false) + ", kinds " + Arrays.toString(to.getStringArrayExtra(Intent.EXTRA_MIME_TYPES));
        }
        Asks answered(int code, Intent with) { phone.answers(code, with); return this; }
    }

    static int checks = 0;
    static void is(String what, String got, String want) { checks++; if (!got.equals(want)) throw new AssertionError(what + ": " + got + "\n   and not: " + want); }

    static final Uri A = Uri.parse("content://media/external/video/media/7"), B = Uri.parse("content://media/external/images/media/8");
    static final String[] FILES = { "image/*", "video/*", Gallery.FILES };
    static final String PICKER = "GET_CONTENT, kind image/*, several true, kinds [image/*, video/*]";
    static Intent one(Uri file) { return new Intent().setData(file); }
    /** Several files in a list, as galleries hand them over. An entry of null is one without an address. */
    static Intent list(Uri... files) {
        ClipData list = null;
        for (Uri file : files) {
            ClipData.Item entry = file == null ? new ClipData.Item("no address") : new ClipData.Item(file);
            if (list == null) list = new ClipData("files", new String[] { "video/mp4" }, entry); else list.addItem(entry);
        }
        Intent with = new Intent();
        with.setClipData(list);
        return with;
    }
    /** "Files" asked, and the file browser answered. Its door stands in for the gallery's: both go the same way through FilePicker.java. */
    static String heard(int code, Intent with) { return new Asks(true, FILES).answered(code, with).page.heard(); }
    static String says() { return Gallery.describe(Phones.phone(Phones.google())); }

    public static void main(String[] a) {
        String both = "[" + A + ", " + B + "]", only = "[" + A + "]", pixel = "no gallery of its own on this phone (only com.google.android.apps.photos), so Android's picker";

        Asks files = new Asks(true, FILES);
        is("\"Files\" opens the file browser, asked as the gallery is: for several, and with each kind", files.opened(), "OPEN_DOCUMENT, kind */*, several true, kinds [image/*, video/*]");
        is("the page waits while it is open", files.page.heard(), "nothing yet");
        is("several files arrive in their order", files.answered(Activity.RESULT_OK, list(A, B)).page.heard(), both);
        is("and are kept for the page to ask for", Arrays.toString(KathrikaPlugin.chosen), both);
        is("an answer that nobody waits for is left alone", files.answered(Activity.RESULT_OK, one(B)).page.heard(), both);
        // Android may start the app anew while the gallery is open. Its answer then meets a page that never asked
        Phone anew = new Phone();
        new FilePicker(anew);
        anew.answers(Activity.RESULT_OK, one(B));
        is("so is an answer for a page that is gone", Arrays.toString(KathrikaPlugin.chosen), both);
        is("one file as it is", heard(Activity.RESULT_OK, one(A)), only);
        is("a list counts before the file beside it", heard(Activity.RESULT_OK, list(A, B).setData(A)), both);
        is("nothing chosen", heard(Activity.RESULT_CANCELED, null), "no files");
        is("nothing chosen, whatever comes along", heard(Activity.RESULT_CANCELED, one(A)), "no files");

        // what Android's own picker never answers, but a gallery may
        is("a gallery that says all went well and sends nothing", heard(Activity.RESULT_OK, null), "no files");
        is("then nothing is kept for the page either", String.valueOf(KathrikaPlugin.chosen.length), "0");
        is("a gallery that sends an empty answer", heard(Activity.RESULT_OK, new Intent()), "no files");
        is("a list with an entry that has no address", heard(Activity.RESULT_OK, list(A, null, B)), both);
        is("a list without any address", heard(Activity.RESULT_OK, list(null, null)), "no files");
        is("a list without any address beside a file", heard(Activity.RESULT_OK, list((Uri) null).setData(A)), only);

        Asks set = new Asks(true, "image/*", "video/*", Gallery.PICKER);
        is("who has chosen Android's picker in the settings gets it", set.opened(), PICKER);
        is("one photo from the file browser", new Asks(false, "image/*", Gallery.FILES).opened(), "OPEN_DOCUMENT, kind image/*, several false, kinds null");
        is("a word that says where to look is no kind, also when it comes first", new Asks(false, Gallery.PICKER, "image/*").opened(), "GET_CONTENT, kind image/*, several false, kinds [image/*]");
        is("nothing went wrong so far", says(), pixel);

        // the file browser cannot be opened after all: Android's picker, and a note for the report
        Asks gone = new Asks(new ActivityNotFoundException("No Activity found to handle Intent"), null, true, false, FILES);
        is("a file browser that is not there after all: Android's picker", gone.opened(), PICKER);
        is("the page waits for that one", gone.page.heard(), "nothing yet");
        is("and gets its file from there", gone.answered(Activity.RESULT_OK, one(A)).page.heard(), only);
        is("the report tells it", says(), pixel + "; once the file browser could not be opened (ActivityNotFoundException: No Activity found to handle Intent), so Android's picker");
        Asks shut = new Asks(new SecurityException("Permission Denial: starting Intent"), null, true, false, FILES);
        is("a file browser that refuses: Android's picker", shut.opened(), PICKER);
        is("the report tells that too", says(), pixel + "; once the file browser could not be opened (SecurityException: Permission Denial: starting Intent), so Android's picker");
        Asks nothing = new Asks(new SecurityException("no"), new ActivityNotFoundException("none"), true, false, FILES);
        is("when nothing opens at all", nothing.opened(), "0 apps");
        is("the page hears so at once, or it could never ask again", nothing.page.heard(), "no files");
        // without a word the phone's gallery is looked for, which needs the web view of a phone. Here the search fails for want of one
        is("when the search for the gallery fails: Android's picker", new Asks(true, "image/*", "video/*").opened(), PICKER);
        is("and the report tells that it was the search", String.valueOf(says().startsWith(pixel + "; once the gallery could not be looked for (NullPointerException")), "true");
        // a gallery that the search found and that does not let itself be opened after all
        Gallery.Phone samsung = Phones.phone(Phones.google(), Phones.files(), Phones.screen("com.sec.android.gallery3d", "app.GalleryActivity", true, Phones.to(Phones.PICK, Phones.I, Phones.V), Phones.to(Phones.GET, Phones.I, Phones.V)));
        is("where the phone has a gallery of its own, that one opens", new Asks(samsung, null, true, "image/*", "video/*").opened(), "GET_CONTENT, kind */*, several true, kinds [image/*, video/*]");
        Asks refused = new Asks(samsung, new SecurityException("Permission Denial: starting Intent"), true, "image/*", "video/*");
        is("a gallery that was found and refuses: Android's picker", refused.opened(), PICKER);
        is("and the report tells that it was the gallery", says(), pixel + "; once the gallery could not be opened (SecurityException: Permission Denial: starting Intent), so Android's picker");

        // songs and all other files come from Android's picker, and go the same way
        Asks sound = new Asks(false, "audio/*");
        is("a song is asked for in Android's picker", sound.opened() + ", Capacitor " + (sound.picker.passedOn != null), "GET_CONTENT, kind audio/*, several false, kinds null, Capacitor false");
        is("and its answer reaches the page", sound.answered(Activity.RESULT_OK, one(A)).page.heard(), only);
        is("and is kept for the page to ask for", Arrays.toString(KathrikaPlugin.chosen), only);
        is("an app for songs that says all went well and sends nothing", new Asks(false, "audio/*").answered(Activity.RESULT_OK, null).page.heard(), "no files");
        is("sounds and videos together", new Asks(true, "audio/*", "video/*").opened(), "GET_CONTENT, kind audio/*, several true, kinds [audio/*, video/*]");
        // the kind that belongs to an ending stands in a file of the phone, which is not here
        MimeMap.setDefaultSupplier(() -> MimeMap.builder().addMimeMapping("application/zip", "zip").addMimeMapping("audio/mpeg", "mp3").build());
        is("a kind and an ending that says the same", new Asks(false, "audio/*", ".mp3").opened(), "GET_CONTENT, kind audio/*, several false, kinds [audio/*, audio/mpeg]");
        is("an ending in place of a kind", new Asks(false, ".zip").opened(), "GET_CONTENT, kind application/zip, several false, kinds [application/zip]");
        is("an ending that Android has never heard of: all files", new Asks(false, ".cube", ".zip").opened(), "GET_CONTENT, kind */*, several false, kinds null");
        is("a page that names nothing", new Asks(false, "").opened(), "GET_CONTENT, kind , several false, kinds null");
        Asks none = new Asks(null, new ActivityNotFoundException("none"), false, false, "audio/*");
        is("a phone that opens nothing for a song", none.opened() + ", " + none.page.heard(), "0 apps, no files");

        // a double tap: two pickers lie on top of each other, and both answer
        Asks twice = new Asks(false, "audio/*");
        Page second = new Page();
        twice.picker.onShowFileChooser(null, second, new Asked(false, false, "audio/*"));
        twice.answered(Activity.RESULT_OK, one(A)).answered(Activity.RESULT_CANCELED, null);
        is("after a double tap no question hears two answers", twice.page.heard() + ", " + second.heard(), "nothing yet, " + only);

        Asks camera = new Asks(null, null, false, true, "image/*");
        is("the camera is opened by Capacitor", (camera.picker.passedOn != null) + ", " + camera.phone.opened.size(), "true, 0");
        camera.picker.answer.onReceiveValue(new Uri[] { B });
        camera.picker.answer.onReceiveValue(null);
        is("and its answer reaches the page once", camera.page.heard(), "[" + B + "]");
        System.out.println("every question of the page gets its answer, whatever a gallery says: " + checks + " checks");
    }
}
