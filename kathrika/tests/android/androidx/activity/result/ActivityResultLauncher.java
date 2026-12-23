package androidx.activity.result;

/** AndroidX's way to open another app and get its answer. */
public abstract class ActivityResultLauncher<I> {
    public abstract void launch(I input);
}
