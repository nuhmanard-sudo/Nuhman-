package androidx.activity.result;

/** AndroidX's listener for the answer of another app. */
public interface ActivityResultCallback<O> {
    void onActivityResult(O result);
}
