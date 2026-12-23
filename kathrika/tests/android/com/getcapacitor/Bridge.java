package com.getcapacitor;

import androidx.activity.result.ActivityResultCallback;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContract;

/** Capacitor's bridge, as far as FilePicker.java uses it. Capacitor is not there without Gradle. The test plays the phone behind it. */
public abstract class Bridge {
    public abstract <I, O> ActivityResultLauncher<I> registerForActivityResult(ActivityResultContract<I, O> contract, ActivityResultCallback<O> callback);
}
