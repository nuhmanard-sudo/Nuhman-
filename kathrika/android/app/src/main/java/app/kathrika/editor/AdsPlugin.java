package app.kathrika.editor;

import android.app.Activity;
import android.content.pm.PackageManager;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import androidx.annotation.NonNull;
import androidx.coordinatorlayout.widget.CoordinatorLayout;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.libraries.ads.mobile.sdk.MobileAds;
import com.google.android.libraries.ads.mobile.sdk.banner.AdSize;
import com.google.android.libraries.ads.mobile.sdk.banner.AdView;
import com.google.android.libraries.ads.mobile.sdk.banner.BannerAd;
import com.google.android.libraries.ads.mobile.sdk.banner.BannerAdRequest;
import com.google.android.libraries.ads.mobile.sdk.common.AdLoadCallback;
import com.google.android.libraries.ads.mobile.sdk.common.AdRequest;
import com.google.android.libraries.ads.mobile.sdk.common.FullScreenContentError;
import com.google.android.libraries.ads.mobile.sdk.common.LoadAdError;
import com.google.android.libraries.ads.mobile.sdk.common.RequestConfiguration;
import com.google.android.libraries.ads.mobile.sdk.initialization.InitializationConfig;
import com.google.android.libraries.ads.mobile.sdk.interstitial.InterstitialAd;
import com.google.android.libraries.ads.mobile.sdk.interstitial.InterstitialAdEventCallback;
import com.google.android.ump.ConsentInformation;
import com.google.android.ump.ConsentRequestParameters;
import com.google.android.ump.FormError;
import com.google.android.ump.UserMessagingPlatform;

/**
 * The phone's side of src/ui/ads.tsx: Google's banner, in the room that the page keeps free for it, and an ad over the whole screen.
 *
 * Where and when there may be one is the page's business. The numbers of the ads come from ads.xcconfig (app/build.gradle puts them into the manifest).
 * A build without numbers has no ads, and a test build always shows Google's test ads.
 *
 * Everything below is only touched on the screen's thread. Google answers on others.
 */
@CapacitorPlugin(name = "KathrikaAds")
public class AdsPlugin extends Plugin {

    private static final String APP = "com.google.android.gms.ads.APPLICATION_ID", BANNER = "app.kathrika.ads.BANNER", FULL = "app.kathrika.ads.FULL";
    /** Google takes no money for a full-screen ad that is older than an hour. */
    private static final int STALE = 55 * 60_000;
    /** Google's part is ready. It belongs to the app, not to one opening of its screen. */
    private static volatile boolean begun;

    private FrameLayout room;
    private AdView strip;
    private int wide;
    private InterstitialAd full;
    private long since;
    /** Goes up with every full-screen ad that is asked for or no longer wanted, so that a late one is not kept. */
    private int asked;

    private interface Job {
        void run() throws Exception;
    }

    /** Whether this build has ads at all, whether the person has to be asked first (only in some countries), and whether they can change their answer. */
    @PluginMethod
    public void look(PluginCall call) {
        if (number(APP).isEmpty() || (number(BANNER).isEmpty() && number(FULL).isEmpty())) {
            call.resolve(new JSObject().put("has", false));
            return;
        }
        onScreen(call, () -> rights().requestConsentInfoUpdate(getActivity(), new ConsentRequestParameters.Builder().build(), () -> call.resolve(state(null)), (e) -> call.resolve(state(e))));
    }

    /** Google's own questions about privacy, with the answers going to Google. */
    @PluginMethod
    public void ask(PluginCall call) {
        onScreen(call, () -> UserMessagingPlatform.loadAndShowConsentFormIfRequired(getActivity(), (e) -> call.resolve(state(e))));
    }

    /** The same questions once more, from the settings. */
    @PluginMethod
    public void choices(PluginCall call) {
        onScreen(call, () -> UserMessagingPlatform.showPrivacyOptionsForm(getActivity(), (e) -> call.resolve(state(e))));
    }

    private ConsentInformation rights() {
        return UserMessagingPlatform.getConsentInformation(getContext());
    }

    private JSObject state(FormError problem) {
        ConsentInformation rights = rights();
        JSObject says = new JSObject()
            .put("has", true)
            .put("small", !number(BANNER).isEmpty()) // without its number there is no small ad, and the page keeps no room for one
            .put("ask", rights.getConsentStatus() == ConsentInformation.ConsentStatus.REQUIRED && rights.isConsentFormAvailable())
            .put("may", rights.canRequestAds())
            .put("choices", rights.getPrivacyOptionsRequirementStatus() == ConsentInformation.PrivacyOptionsRequirementStatus.REQUIRED);
        return problem == null ? says : says.put("why", problem.getMessage());
    }

    /** Wakes Google's part. That takes a moment, so it happens away from the screen. */
    @PluginMethod
    public void begin(PluginCall call) {
        if (begun) {
            call.resolve();
            return;
        }
        new Thread(() -> {
            try {
                // only ads that are fit for everybody
                RequestConfiguration rules = new RequestConfiguration.Builder().setMaxAdContentRating(RequestConfiguration.MaxAdContentRating.MAX_AD_CONTENT_RATING_G).build();
                MobileAds.initialize(getContext(), new InitializationConfig.Builder(number(APP)).setRequestConfiguration(rules).build(), (status) -> {
                    begun = true;
                    call.resolve();
                });
            } catch (Exception e) {
                call.reject("Google's ads did not start: " + e.getMessage(), e);
            }
        }).start();
    }

    /** How high a banner of this width gets. The page keeps that much room before the ad is there. */
    @PluginMethod
    public void size(PluginCall call) {
        onScreen(call, () -> call.resolve(new JSObject().put("h", sizeFor(call.getInt("w", 320)).getHeight())));
    }

    private AdSize sizeFor(int width) {
        return AdSize.getCurrentOrientationAnchoredAdaptiveBannerAdSize(getContext(), width);
    }

    /**
     * on: false takes the banner away, seen: false hides it for a while. Otherwise it goes to where the page has made room (x, y, w, h as the page counts them,
     * which is also how Android counts), and is fetched if there is none yet.
     */
    @PluginMethod
    public void banner(PluginCall call) {
        onScreen(call, () -> {
            boolean seen = call.getBoolean("seen", true);
            int w = call.getInt("w", 0);
            if (!call.getBoolean("on", false) || (seen && w != wide)) takeAway(); // another width: the phone was turned
            if (call.getBoolean("on", false) && seen && !number(BANNER).isEmpty()) {
                if (strip == null) fetchBanner(w);
                CoordinatorLayout.LayoutParams at = new CoordinatorLayout.LayoutParams(dots(w), dots(call.getInt("h", 0)));
                at.setMargins(dots(call.getInt("x", 0)), dots(call.getInt("y", 0)), 0, 0);
                room.setLayoutParams(at);
            }
            if (room != null) room.setVisibility(seen ? View.VISIBLE : View.GONE);
            call.resolve();
        });
    }

    private void fetchBanner(int width) {
        AdView view = new AdView(getActivity());
        AdSize size = sizeFor(width);
        strip = view;
        wide = width;
        room = new FrameLayout(getActivity());
        room.addView(view, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.CENTER));
        ((ViewGroup) bridge.getWebView().getParent()).addView(room);
        view.loadAd(new BannerAdRequest.Builder(number(BANNER), size).build(), new AdLoadCallback<BannerAd>() {
            @Override
            public void onAdLoaded(@NonNull BannerAd ad) {
                tell(view, null);
            }

            @Override
            public void onAdFailedToLoad(@NonNull LoadAdError error) {
                tell(view, error.getMessage());
            }
        });
    }

    private void tell(AdView view, String problem) {
        bridge.executeOnMainThread(() -> {
            if (view != strip) return; // no longer wanted
            if (problem != null) takeAway();
            notifyListeners("banner", new JSObject().put("here", problem == null).put("why", problem == null ? "" : problem));
        });
    }

    private void takeAway() {
        if (strip == null) return;
        ((ViewGroup) room.getParent()).removeView(room);
        room.removeView(strip);
        strip.destroy();
        strip = null;
        room = null;
        wide = 0;
    }

    private int dots(int page) {
        return Math.round(page * getContext().getResources().getDisplayMetrics().density);
    }

    /** Gets the ad for the whole screen, for a moment later. */
    @PluginMethod
    public void fetchFull(PluginCall call) {
        onScreen(call, () -> {
            if (number(FULL).isEmpty() || fresh() != null) {
                call.resolve(new JSObject().put("ready", fresh() != null));
                return;
            }
            int mine = ++asked;
            InterstitialAd.load(new AdRequest.Builder(number(FULL)).build(), new AdLoadCallback<InterstitialAd>() {
                @Override
                public void onAdLoaded(@NonNull InterstitialAd ad) {
                    bridge.executeOnMainThread(() -> {
                        if (mine == asked) {
                            full = ad;
                            since = SystemClock.elapsedRealtime();
                        }
                        call.resolve(new JSObject().put("ready", mine == asked));
                    });
                }

                @Override
                public void onAdFailedToLoad(@NonNull LoadAdError error) {
                    call.resolve(new JSObject().put("ready", false).put("why", error.getMessage()));
                }
            });
        });
    }

    /** Nobody waits for it any more. While somebody edits, no ad is kept. */
    @PluginMethod
    public void dropFull(PluginCall call) {
        onScreen(call, () -> {
            asked++;
            full = null;
            call.resolve();
        });
    }

    private InterstitialAd fresh() {
        return full != null && SystemClock.elapsedRealtime() - since < STALE ? full : null;
    }

    /** Shows it, and answers when the person has closed it, or at once if there is none. */
    @PluginMethod
    public void showFull(PluginCall call) {
        onScreen(call, () -> {
            InterstitialAd ad = fresh();
            full = null;
            if (ad == null || !bridge.getApp().isActive()) {
                call.resolve(new JSObject().put("shown", false));
                return;
            }
            ad.setAdEventCallback(new InterstitialAdEventCallback() {
                @Override
                public void onAdDismissedFullScreenContent() {
                    call.resolve(new JSObject().put("shown", true));
                }

                @Override
                public void onAdFailedToShowFullScreenContent(@NonNull FullScreenContentError error) {
                    call.resolve(new JSObject().put("shown", false).put("why", error.getMessage()));
                }
            });
            ad.setImmersiveMode(false); // else Android lays a message about leaving the full screen over the first one, and nobody finds the way out
            ad.show(getActivity());
        });
    }

    /** One of the three numbers of this build. Empty when there is none. */
    private String number(String name) {
        try {
            Bundle all = getContext().getPackageManager().getApplicationInfo(getContext().getPackageName(), PackageManager.GET_META_DATA).metaData;
            return all == null ? "" : all.getString(name, "").trim();
        } catch (PackageManager.NameNotFoundException e) {
            return ""; // cannot be: this is the app itself
        }
    }

    private void onScreen(PluginCall call, Job job) {
        Activity screen = getActivity();
        if (screen == null || screen.isFinishing() || screen.isDestroyed()) {
            call.reject("The app is not on the screen");
            return;
        }
        screen.runOnUiThread(() -> {
            try {
                job.run();
            } catch (Exception e) {
                call.reject("The ad did not work: " + e.getMessage(), e);
            }
        });
    }

    @Override
    protected void handleOnDestroy() {
        takeAway();
        full = null;
    }
}
