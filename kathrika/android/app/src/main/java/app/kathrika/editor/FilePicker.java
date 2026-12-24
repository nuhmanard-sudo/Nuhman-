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
import java.util.Arrays;
import java.util.List;

/**
 * What opens when the page asks for files.
 *
 * Photos and videos come from the phone's own gallery, or from its file browser when the page says so: see Gallery. For everything else Android's
 * file picker opens. This class opens all of them itself and reads what they answer; only the phone's camera is left to Capacitor. Capacitor reads
 * an answer as Android's own picker gives it: with an app that says all went well and sends nothing along, or a list with an entry that has no
 * address, the app would close there. After a double tap two pickers lie on top of each other, Capacitor gives both answers to the second question,
 * and the web view closes an app that answers twice. And a gallery that cannot be opened would count as nothing chosen.
 * Android's picker only knows kinds of files, not endings. For an ending it has never heard of (.cube, .lrc) it would grey out the very files that
 * are wanted, or none would be left to ask for. Then all files are offered, and the page checks what it gets.
 * What was chosen in the app's own gallery comes with the question, and is the answer to it: see PhotosPlugin. Whoever wants to look elsewhere as
 * well gets both together, and has lost nothing when they come back without having chosen anything there.
 * What was chosen is also kept for the page to ask for: see chosen() in KathrikaPlugin.
 */
class FilePicker extends BridgeWebChromeClient {

    /** Opens the gallery, the file browser or Android's picker, and brings back its answer. */
    private final ActivityResultLauncher<Intent> opener;
    /** The page's question that this answer is for. */
    private ValueCallback<Uri[]> waiting;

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
        boolean images = false, videos = false, more = false, files = false, picker = false, and = false;
        List<Uri> here = new ArrayList<>();
        for (String kind : asked.getAcceptTypes()) {
            if (kind.startsWith(Gallery.HERE)) here.add(Photos.at(kind.substring(Gallery.HERE.length())));
            else if (kind.equals(Gallery.FILES)) files = true;
            else if (kind.equals(Gallery.PICKER)) picker = true;
            else if (kind.equals(Gallery.AND)) and = true;
            else if (kind.startsWith("image/")) images = true;
            else if (kind.startsWith("video/")) videos = true;
            else if (!kind.isEmpty()) more = true;
        }
        // a list may hold an entry without an address, whoever read the answer: the page gets only what it can open, and gets it once
        boolean[] told = { false };
        ValueCallback<Uri[]> answer = (got) -> {
            if (told[0]) return;
            told[0] = true;
            Uri[] real = usable(here, got);
            KathrikaPlugin.chose(real);
            page.onReceiveValue(real);
        };
        if (!here.isEmpty() && !files && !picker && !and) {
            answer.onReceiveValue(new Uri[0]);
            return true;
        }
        if (asked.isCaptureEnabled()) return super.onShowFileChooser(view, answer, asked);
        if (!more && (images || videos)) {
            String what = files ? "the file browser could not be opened" : "the gallery could not be looked for";
            try {
                Intent to = picker ? null : files ? Gallery.files(images, videos) : gallery(view, images, videos);
                if (!files) what = "the gallery could not be opened";
                if (to != null) return open(answer, new From(asked, to));
            } catch (RuntimeException e) {
                // the gallery or the file browser does not let itself be opened after all, or the search for the gallery failed. Android's own picker is always there
                Gallery.failed(what, e);
            }
        }
        try {
            String[] kinds = known(From.real(asked.getAcceptTypes()));
            return open(answer, kinds != null ? new From(asked, asked.createIntent(), kinds) : new From(asked, asked.createIntent().setType("*/*"), "*/*"));
        } catch (RuntimeException e) {
            // not even that one opens. The page has to hear it: as long as a question of its is open, it cannot ask another
            answer.onReceiveValue(null);
            return true;
        }
    }

    /** The kinds of files that a page named, with the kind in place of an ending. null when Android has never heard of one of the endings. */
    private static String[] known(String[] named) {
        List<String> kinds = new ArrayList<>();
        for (String one : named) {
            String kind = one.startsWith(".") ? MimeTypeMap.getSingleton().getMimeTypeFromExtension(one.substring(1)) : one;
            if (kind == null) return null;
            if (!kind.isEmpty() && !kinds.contains(kind)) kinds.add(kind);
        }
        return kinds.toArray(new String[0]);
    }

    /** The request for the phone's gallery, or null when this phone has none to ask. A step of its own, so that the played phones of tests/android can answer in place of a web view's. */
    Intent gallery(WebView view, boolean images, boolean videos) {
        return Gallery.request(view.getContext(), images, videos);
    }

    /** Takes a request to its app. On it goes what Capacitor puts on it: that several files may be chosen, and each kind when the page named more than one. */
    private boolean open(ValueCallback<Uri[]> answer, FileChooserParams asked) {
        Intent to = asked.createIntent();
        String[] kinds = asked.getAcceptTypes();
        // Android's own request takes the page's first word for the kind, also when that one is an ending or only says where to look
        boolean word = to.getType() != null && to.getType().startsWith(".");
        if (asked.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE) to.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
        if (kinds.length > 1 || word) to.putExtra(Intent.EXTRA_MIME_TYPES, kinds);
        if (word) to.setType(kinds.length > 0 ? kinds[0] : "*/*");
        opener.launch(to);
        waiting = answer;
        return true;
    }

    /** What was chosen before and behind it the files of an answer, without empty entries. null when there is no answer, or nothing in it to be used. */
    private static Uri[] usable(List<Uri> before, Uri[] files) {
        if (files == null) return null;
        List<Uri> real = new ArrayList<>(before);
        real.addAll(Arrays.asList(files));
        real.removeIf((one) -> one == null);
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
            for (String kind : named) if (!kind.equals(Gallery.FILES) && !kind.equals(Gallery.PICKER) && !kind.equals(Gallery.AND) && !kind.startsWith(Gallery.HERE)) kinds.add(kind);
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
