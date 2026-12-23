package app.kathrika.editor;

import android.content.Context;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import java.util.List;
import java.util.Locale;

/**
 * Where photos and videos come from on the phone.
 *
 * A page that asks for pictures gets Android's own photo picker. It looks like Google Photos and shows only a few of the phone's folders, so that clips
 * from WhatsApp or from another app are hard to find there. People look for their clips in the gallery that came with the phone, so the app asks that
 * one. Where a phone has none (those with Google Photos alone, for one), Android's own way stays: its picker is lighter than Google's app, and never
 * asks anybody to sign in first. Where a phone has several galleries and none can be told to be its own, Android asks which.
 * "Files" is the other door: Android's file browser, with every folder of the phone. And who likes Android's picker better says so in the settings.
 */
final class Gallery {

    /** In the list of kinds that a page asks for (see chooseFiles in src/ui/files.ts): not the gallery, but the file browser. */
    static final String FILES = ".files";
    /** The same, for Android's own picker. */
    static final String PICKER = ".picker";

    private static final String GOOGLE_PHOTOS = "com.google.android.apps.photos";
    /** Galleries whose names do not say what they are: Huawei's, Honor's, and Google's small one on phones with little memory. */
    private static final String[] ALSO = { "com.huawei.photos", "com.hihonor.photos", "com.google.android.apps.photosgo" };

    private Gallery() {}

    /** The request for the phone's gallery, or null when this phone has none to ask. */
    static Intent request(Context context, boolean images, boolean videos) {
        return find(context, images, videos).to;
    }

    /** Where photos and videos come from on this phone, in words, for the report of a problem. */
    static String describe(Context context) {
        return find(context, true, true).says;
    }

    /** The request for Android's file browser. */
    static Intent files(boolean images, boolean videos) {
        return new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(images && videos ? "*/*" : videos ? "video/*" : "image/*");
    }

    private static final class Found {

        final Intent to;
        final String says;

        Found(Intent to, String says) {
            this.to = to;
            this.says = says;
        }
    }

    private static Found find(Context context, boolean images, boolean videos) {
        // "image/* video/*" is no kind that Android knows, but galleries do: they show both, and Android takes it to whoever shows pictures
        String kind = images && videos ? "image/* video/*" : videos ? "video/*" : "image/*";
        Intent pick = new Intent(Intent.ACTION_PICK).setType(kind).putExtra(Intent.EXTRA_LOCAL_ONLY, true);
        PackageManager apps = context.getPackageManager();
        List<ResolveInfo> all = apps.queryIntentActivities(pick, PackageManager.MATCH_DEFAULT_ONLY);
        String[] names = new String[all.size()];
        boolean[] cameWithPhone = new boolean[all.size()];
        for (int i = 0; i < names.length; i++) {
            names[i] = all.get(i).activityInfo.packageName;
            cameWithPhone[i] = (all.get(i).activityInfo.applicationInfo.flags & ApplicationInfo.FLAG_SYSTEM) != 0;
        }
        String own = choose(names, cameWithPhone), answer = String.join(", ", names);
        if (galleries(names) == 0) return new Found(null, "no gallery of its own on this phone" + (names.length == 0 ? "" : " (only " + answer + ")") + ", so Android's picker");
        // several, and none is the phone's own: Android asks, or takes the one that the person has chosen for good
        if (own == null) return new Found(pick, "whichever Android takes of " + answer);
        // the usual way to ask for several files at once, which galleries know best
        Intent get = new Intent(Intent.ACTION_GET_CONTENT).setType(images && videos ? "*/*" : kind).putExtra(Intent.EXTRA_LOCAL_ONLY, true).setPackage(own);
        boolean usual = !apps.queryIntentActivities(get, PackageManager.MATCH_DEFAULT_ONLY).isEmpty();
        return new Found(usual ? get : pick.setPackage(own), own + (usual ? ", asked for files" : ", asked to pick") + (names.length > 1 ? "; of " + answer : ""));
    }

    /** Which of the apps that answer is the phone's own gallery. null when that cannot be said. */
    static String choose(String[] names, boolean[] cameWithPhone) {
        String any = null, own = null;
        int all = 0, owns = 0;
        for (int i = 0; i < names.length; i++) {
            if (!isGallery(names[i])) continue;
            all++;
            any = names[i];
            if (cameWithPhone[i]) {
                owns++;
                own = names[i];
            }
        }
        return owns == 1 ? own : all == 1 ? any : null;
    }

    /** How many of the apps that answer are galleries. */
    static int galleries(String[] names) {
        int n = 0;
        for (String name : names) if (isGallery(name)) n++;
        return n;
    }

    private static boolean isGallery(String name) {
        if (GOOGLE_PHOTOS.equals(name)) return false;
        for (String also : ALSO) if (also.equals(name)) return true;
        String low = name.toLowerCase(Locale.ROOT);
        return low.contains("gallery") || low.contains("album");
    }
}
