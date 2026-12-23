package app.kathrika.test.gallery;

import android.app.Activity;
import android.content.ClipData;
import android.content.ContentUris;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Bundle;
import android.provider.MediaStore;
import android.util.Log;
import android.view.Gravity;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.util.Arrays;

/**
 * A gallery for the simulated phone, which has none of a phone maker's. Kathrika asks the gallery that came with a phone for photos and videos
 * (Gallery.java in the app), and this one stands in for it in the phone test: it shows the test's clip, and hands it over when "Done" is tapped, as a
 * gallery does. How it was asked goes into the phone's log, where the test reads it.
 */
public class Pick extends Activity {

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        Intent asked = getIntent();
        boolean several = asked.getBooleanExtra(Intent.EXTRA_ALLOW_MULTIPLE, false);
        Log.i("KathrikaGallery", "asked with " + asked.getAction() + ", kind " + asked.getType() + ", several " + several + ", kinds " + Arrays.toString(asked.getStringArrayExtra(Intent.EXTRA_MIME_TYPES)));

        // the clip of the test, or else the newest video on the phone
        Uri found = null;
        String name = "no video on this phone";
        String[] wanted = { MediaStore.Video.Media._ID, MediaStore.Video.Media.DISPLAY_NAME };
        try (Cursor all = getContentResolver().query(MediaStore.Video.Media.EXTERNAL_CONTENT_URI, wanted, null, null, MediaStore.Video.Media._ID + " DESC")) {
            while (all != null && all.moveToNext()) {
                if (found != null && !"clip.mp4".equals(all.getString(1))) continue;
                found = ContentUris.withAppendedId(MediaStore.Video.Media.EXTERNAL_CONTENT_URI, all.getLong(0));
                name = all.getString(1);
                if ("clip.mp4".equals(name)) break;
            }
        } catch (RuntimeException e) {
            name = "the videos cannot be read: " + e.getMessage();
            Log.w("KathrikaGallery", name);
        }
        final Uri clip = found;

        LinearLayout page = new LinearLayout(this);
        page.setOrientation(LinearLayout.VERTICAL);
        page.setGravity(Gravity.CENTER);
        page.setPadding(60, 200, 60, 200);
        TextView title = new TextView(this);
        title.setText("Test gallery");
        title.setTextSize(24);
        Button video = new Button(this), done = new Button(this);
        video.setText(name);
        video.setContentDescription("Video " + name);
        done.setText("Done");
        done.setEnabled(false);
        video.setOnClickListener((view) -> done.setEnabled(clip != null));
        done.setOnClickListener((view) -> {
            Intent answer = new Intent().addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            // as galleries do: one file as it is, several in a list
            if (several) answer.setClipData(ClipData.newUri(getContentResolver(), "video", clip));
            else answer.setData(clip);
            Log.i("KathrikaGallery", "hands over " + clip);
            setResult(RESULT_OK, answer);
            finish();
        });
        page.addView(title);
        page.addView(video);
        page.addView(done);
        setContentView(page);
    }
}
