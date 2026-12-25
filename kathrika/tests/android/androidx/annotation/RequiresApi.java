package androidx.annotation;

/** AndroidX's mark for what only newer versions of Android know, as far as Shown.java uses it. Only Android's own checker reads it. */
public @interface RequiresApi {
    int value();
}
