package app.kathrika.editor;

import android.content.Intent;
import android.net.Uri;
import android.webkit.MimeTypeMap;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient.FileChooserParams;
import android.webkit.WebView;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeWebChromeClient;
import java.util.ArrayList;
import java.util.List;

/**
 * What opens when the page asks for files.
 *
 * Photos and videos come from the phone's own gallery, or from its file browser when the page says so: see Gallery.
 * For everything else Android's file picker opens. It only knows kinds of files, not endings. For an ending it has never heard of (.cube, .lrc) it
 * would grey out the very files that are wanted, or none would be left to ask for, which closes the app. Then all files are offered, and the page
 * checks what it gets.
 * What was chosen is also kept for the page to ask for: see chosen() in KathrikaPlugin.
 */
class FilePicker extends BridgeWebChromeClient {

    FilePicker(Bridge bridge) {
        super(bridge);
    }

    @Override
    public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> page, FileChooserParams asked) {
        ValueCallback<Uri[]> answer = (files) -> {
            KathrikaPlugin.chose(files);
            page.onReceiveValue(files);
        };
        boolean images = false, videos = false, more = false, files = false, picker = false;
        for (String kind : asked.getAcceptTypes()) {
            if (kind.equals(Gallery.FILES)) files = true;
            else if (kind.equals(Gallery.PICKER)) picker = true;
            else if (kind.startsWith("image/")) images = true;
            else if (kind.startsWith("video/")) videos = true;
            else if (!kind.isEmpty()) more = true;
        }
        if (!more && (images || videos) && !asked.isCaptureEnabled()) {
            Intent to = picker ? null : files ? Gallery.files(images, videos) : Gallery.request(view.getContext(), images, videos);
            if (to != null) {
                try {
                    return super.onShowFileChooser(view, answer, new From(asked, to));
                } catch (RuntimeException e) {
                    // a gallery that answered and does not let itself be opened after all. Android's own picker is always there
                    Gallery.failed(e);
                }
            }
            return super.onShowFileChooser(view, answer, new From(asked, asked.createIntent()));
        }
        for (String kind : asked.getAcceptTypes()) {
            if (kind.startsWith(".") && MimeTypeMap.getSingleton().getMimeTypeFromExtension(kind.substring(1)) == null) return super.onShowFileChooser(view, answer, new From(asked, asked.createIntent().setType("*/*"), "*/*"));
        }
        return super.onShowFileChooser(view, answer, asked);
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
