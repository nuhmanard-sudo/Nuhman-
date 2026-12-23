package androidx.activity.result.contract;

import android.content.Context;
import android.content.Intent;
import androidx.activity.result.ActivityResult;

/** The one rule of AndroidX's that FilePicker.java uses: a request goes out as it is, and the answer comes back as it is. */
public final class ActivityResultContracts {

    private ActivityResultContracts() {}

    public static final class StartActivityForResult extends ActivityResultContract<Intent, ActivityResult> {

        @Override
        public Intent createIntent(Context context, Intent input) {
            return input;
        }

        @Override
        public ActivityResult parseResult(int resultCode, Intent intent) {
            return new ActivityResult(resultCode, intent);
        }
    }
}
