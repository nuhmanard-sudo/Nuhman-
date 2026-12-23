package androidx.activity.result.contract;

import android.content.Context;
import android.content.Intent;

/** AndroidX's rule for what goes to another app and what its answer becomes. */
public abstract class ActivityResultContract<I, O> {
    public abstract Intent createIntent(Context context, I input);

    public abstract O parseResult(int resultCode, Intent intent);
}
