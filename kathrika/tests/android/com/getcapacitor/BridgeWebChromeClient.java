package com.getcapacitor;

import android.net.Uri;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebView;

/** Capacitor's own answer to a page that asks for files, as far as FilePicker.java uses it: here it only notes what was passed on to it. */
public class BridgeWebChromeClient extends WebChromeClient {

    public FileChooserParams passedOn;
    public ValueCallback<Uri[]> answer;

    public BridgeWebChromeClient(Bridge bridge) {}

    @Override
    public boolean onShowFileChooser(WebView webView, ValueCallback<Uri[]> filePathCallback, FileChooserParams fileChooserParams) {
        passedOn = fileChooserParams;
        answer = filePathCallback;
        return true;
    }
}
