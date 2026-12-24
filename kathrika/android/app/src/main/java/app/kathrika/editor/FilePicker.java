package app.kathrika.editor;

import android.app.Activity;
import android.content.ClipData;
import android.content.Intent;
import android.net.Uri;
import android.webkit.MimeTypeMap;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient.FileChooserParams;
import android.webkit.WebView;
import androidx.activity.result.ActivityResult;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeWebChromeClient;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * What opens when the page asks for files.
 *
 * Photos and videos come from the phone's own gallery, or from its file browser when the page says so: see Gallery. This class opens those itself
 * and reads what they answer. Capacitor reads an answer as Android's own picker gives it: with a gallery that says all went well and sends nothing
 * along, or a list with an entry that has no address, the app would close there. And a gallery that cannot be opened would count as nothing chosen.
 * For everything else Android's file picker opens. It only knows kinds of files, not endings. For an ending it has never heard of (.cube, .lrc) it
 * would grey out the very files that are wanted, or none would be left to ask for, which closes the app. Then all files are offered, and the page
 * checks what it gets.
 * What was chosen in the app's own gallery comes with the question, and is the answer to it: see PhotosPlugin.
 * What was chosen is also kept for the page to ask for: see chosen() in KathrikaPlugin.
 */
class FilePicker extends BridgeWebChromeClient {

    /** Opens the gallery, the file browser or Android's picker, and brings back its answer. */
    private final ActivityResultLauncher<Intent> opener;
    /** The page's question that this answer is for. */
    private ValueCallback<Uri[]> waiting;
    /** Looks at what was chosen before the page gets it (Shown). One after the other, and away from the screen. */
    private static final ExecutorService READY = Executors.newSingleThreadExecutor();

    FilePicker(Bridge bridge) {
        super(bridge);
        // here, as Capacitor does it for its own: Android has to know who takes the answers before the screen is up
        opener = bridge.registerForActivityResult(new ActivityResultContracts.StartActivityForResult(), (said) -> {
            ValueCallback<Uri[]> answer = waiting;
            waiting = null;
            // nobody waits when Android has started the app anew while the gallery was open: that page is gone
            if (answer != null) answer.onReceiveValue(read(said));
        });
    }

    @Override
    public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> page, FileChooserParams asked) {
        // a list may hold an entry without an address, whoever read the answer: the page gets only what it can open
        ValueCallback<Uri[]> answer = (files) -> give(view, usable(files), page);
        boolean images = false, videos = false, more = false, files = false, picker = false;
        List<Uri> here = new ArrayList<>();
        for (String kind : asked.getAcceptTypes()) {
            if (kind.startsWith(Gallery.HERE)) here.add(Photos.at(kind.substring(Gallery.HERE.length())));
            else if (kind.equals(Gallery.FILES)) files = true;
            else if (kind.equals(Gallery.PICKER)) picker = true;
            else if (kind.startsWith("image/")) images = true;
            else if (kind.startsWith("video/")) videos = true;
            else if (!kind.isEmpty()) more = true;
        }
        if (!here.isEmpty()) {
            answer.onReceiveValue(here.toArray(new Uri[0]));
            return true;
        }
        if (!more && (images || videos) && !asked.isCaptureEnabled()) {
            String what = files ? "the file browser could not be opened" : "the gallery could not be looked for";
            try {
                Intent to = picker ? null : files ? Gallery.files(images, videos) : gallery(view, images, videos);
                if (!files) what = "the gallery could not be opened";
                if (to != null) return open(answer, new From(asked, to));
            } catch (RuntimeException e) {
                // the gallery or the file browser does not let itself be opened after all, or the search for the gallery failed. Android's own picker is always there
                Gallery.failed(what, e);
            }
            try {
                return open(answer, new From(asked, asked.createIntent()));
            } catch (RuntimeException e) {
                // not even that one opens. The page has to hear it: as long as a question of its is open, it cannot ask another
                answer.onReceiveValue(null);
                return true;
            }
        }
        for (String kind : asked.getAcceptTypes()) {
            if (kind.startsWith(".") && MimeTypeMap.getSingleton().getMimeTypeFromExtension(kind.substring(1)) == null) return super.onShowFileChooser(view, answer, new From(asked, asked.createIntent().setType("*/*"), "*/*"));
        }
        return super.onShowFileChooser(view, answer, asked);
    }

    /** The page gets its files, once they are what it can show. There is no web view in tests/android, and nothing to look at. */
    private static void give(WebView view, Uri[] files, ValueCallback<Uri[]> page) {
        if (view == null || files == null) {
            KathrikaPlugin.chose(files);
            page.onReceiveValue(files);
            return;
        }
        READY.execute(() -> {
            Uri[] ready = Shown.all(view.getContext().getApplicationContext(), files);
            view.post(() -> {
                KathrikaPlugin.chose(ready);
                page.onReceiveValue(ready);
            });
        });
    }

    /** The request for the phone's gallery, or null when this phone has none to ask. A step of its own, so that the played phones of tests/android can answer in place of a web view's. */
    Intent gallery(WebView view, boolean images, boolean videos) {
        return Gallery.request(view.getContext(), images, videos);
    }

    /** Takes a request to its app. On it goes what Capacitor puts on it: that several files may be chosen, and each kind when the page named more than one. */
    private boolean open(ValueCallback<Uri[]> answer, FileChooserParams asked) {
        Intent to = asked.createIntent();
        String[] kinds = asked.getAcceptTypes();
        // Android's own request takes the page's first word for the kind, also when that one only says where to look
        boolean word = to.getType() != null && to.getType().startsWith(".");
        if (asked.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE) to.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
        if (kinds.length > 1 || word) to.putExtra(Intent.EXTRA_MIME_TYPES, kinds);
        if (word) to.setType(kinds[0]);
        opener.launch(to);
        waiting = answer;
        return true;
    }

    /** A list without its empty entries, or null when nothing is left. */
    private static Uri[] usable(Uri[] files) {
        if (files == null) return null;
        List<Uri> real = new ArrayList<>();
        for (Uri one : files) if (one != null) real.add(one);
        return real.isEmpty() ? null : real.toArray(new Uri[0]);
    }

    /** The files in an answer. null when nothing was chosen or nothing of it can be used: an answer may come without anything in it, and a list with an entry that has no address. */
    private static Uri[] read(ActivityResult said) {
        Intent with = said.getResultCode() == Activity.RESULT_OK ? said.getData() : null;
        if (with == null) return null;
        List<Uri> files = new ArrayList<>();
        ClipData several = with.getClipData();
        for (int i = 0; several != null && i < several.getItemCount(); i++) {
            Uri one = several.getItemAt(i).getUri();
            if (one != null) files.add(one);
        }
        if (files.isEmpty() && with.getData() != null) files.add(with.getData());
        return files.isEmpty() ? null : files.toArray(new Uri[0]);
    }

    /** What the page asked for, taken to another place than Android would take it to. */
    private static class From extends FileChooserParams {

        private final FileChooserParams asked;
        private final Intent to;
        private final String[] kinds;

        /** The kinds stay as the page named them, without the words that only say where to look. */
        From(FileChooserParams asked, Intent to) {
            this(asked, to, real(asked.getAcceptTypes()));
        }

        From(FileChooserParams asked, Intent to, String... kinds) {
            this.asked = asked;
            this.to = to;
            this.kinds = kinds;
        }

        private static String[] real(String[] named) {
            List<String> kinds = new ArrayList<>();
            for (String kind : named) if (!kind.equals(Gallery.FILES) && !kind.equals(Gallery.PICKER)) kinds.add(kind);
            return kinds.toArray(new String[0]);
        }

        @Override
        public String[] getAcceptTypes() {
            return kinds;
        }

        @Override
        public Intent createIntent() {
            return to;
        }

        @Override
        public int getMode() {
            return asked.getMode();
        }

        @Override
        public boolean isCaptureEnabled() {
            return false;
        }

        @Override
        public CharSequence getTitle() {
            return asked.getTitle();
        }

        @Override
        public String getFilenameHint() {
            return asked.getFilenameHint();
        }
    }
}
