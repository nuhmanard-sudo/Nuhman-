package app.kathrika.editor;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.os.SystemClock;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import androidx.activity.SystemBarStyle;
import androidx.appcompat.app.AlertDialog;
import androidx.core.splashscreen.SplashScreen;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public class MainActivity extends BridgeActivity {

    /** The page is built for Chrome 111 and later (build.target in vite.config.ts). */
    private static final int OLDEST_WEBVIEW = 111;

    /**
     * What the back button does: the same as in a browser. The page answers in its popstate handler (src/main.tsx): it closes the sheet or screen on
     * top, or it calls history.back() because nothing is left to close. Only then the app steps aside, with the page's entry put back for next time.
     * (WebView.goBack() cannot be used: it skips entries that were made without a tap.)
     */
    private static final String BACK = """
        (function (h) {
          var app = window.Capacitor && Capacitor.Plugins && Capacitor.Plugins.Kathrika, was = h.state, leave = false, timer;
          if (!app || !was) return false;
          if (Object.prototype.hasOwnProperty.call(h, 'back')) return true;
          function done() {
            clearTimeout(timer); removeEventListener('popstate', done); delete h.back;
            if (leave) { h.pushState(was, ''); app.leave(); }
          }
          h.back = function () { leave = true; };
          addEventListener('popstate', done);
          timer = setTimeout(function () { leave = true; done(); }, 700);
          History.prototype.back.call(h);
          return true;
        })(history)""";

    private static long lastLoss = -60_000;
    private boolean drawn;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        SplashScreen splash = SplashScreen.installSplashScreen(this);
        Keep.projects(this); // before the first web view
        registerPlugin(KathrikaPlugin.class);
        registerPlugin(AdsPlugin.class);
        registerPlugin(PhotosPlugin.class);
        // Opened again by Android itself or from the list of recent apps: what was shared back then has been taken in already.
        if (savedInstanceState != null || (getIntent().getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) setIntent(new Intent(Intent.ACTION_MAIN));
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this, SystemBarStyle.dark(Color.TRANSPARENT), SystemBarStyle.dark(Color.TRANSPARENT));
        if (bridge == null) return; // a phone without a WebView: Capacitor says so on the screen

        WebView page = bridge.getWebView();
        splash.setKeepOnScreenCondition(() -> !drawn);
        page.postDelayed(() -> drawn = true, 6000);
        bridge.addWebViewListener(new WebViewListener() {
            @Override
            public void onPageLoaded(WebView view) {
                view.postVisualStateCallback(0, new WebView.VisualStateCallback() {
                    @Override
                    public void onComplete(long id) {
                        drawn = true;
                    }
                });
            }

            @Override
            public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                // The page runs in a process of its own, which a phone short of memory may stop. Then the page is opened again and finds its drafts.
                // Not when nobody is looking or when it has only just happened: then the app closes, as Android would do without this.
                long now = SystemClock.elapsedRealtime();
                if (!bridge.getApp().isActive() || now - lastLoss < 10_000) return false;
                lastLoss = now;
                KathrikaPlugin.pageLost(detail.didCrash());
                recreate();
                return true;
            }
        });
        page.setWebChromeClient(new FilePicker(bridge));
        // The editor's screens leave room for somewhat larger letters, but not for the largest that a phone can be set to.
        page.getSettings().setTextZoom(Math.min(page.getSettings().getTextZoom(), 115));

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                page.evaluateJavascript(BACK, (heard) -> {
                    if (!"true".equals(heard)) moveTaskToBack(true); // the page is not up yet
                });
            }
        });
        checkWebView(page);
    }

    /**
     * On a phone that has not been updated for long, the page would stay empty without a word. The web view is asked for the version of Chrome that it
     * is made from, as every page hears it: the number of its package is the same one only when it comes from Google. Huawei counts its own.
     */
    private void checkWebView(WebView page) {
        PackageInfo web = WebView.getCurrentWebViewPackage();
        Matcher made = Pattern.compile("Chrome/(\\d{1,4})\\.").matcher(String.valueOf(page.getSettings().getUserAgentString()));
        if (web == null || !made.find() || Integer.parseInt(made.group(1)) >= OLDEST_WEBVIEW) return;
        new AlertDialog.Builder(this)
            .setMessage(getString(R.string.old_webview, web.applicationInfo.loadLabel(getPackageManager())))
            .setNegativeButton(android.R.string.cancel, null)
            .setPositiveButton(R.string.update, (dialog, button) -> {
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("https://play.google.com/store/apps/details?id=" + web.packageName)));
                } catch (ActivityNotFoundException e) {
                    dialog.dismiss();
                }
            })
            .show();
    }
}
