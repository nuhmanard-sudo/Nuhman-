package app.kathrika.editor;

import android.content.Context;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Where photos and videos come from on the phone.
 *
 * A page that asks for pictures gets Android's own photo picker. It looks like Google Photos and shows only a few of the phone's folders, so that clips
 * from WhatsApp or from another app are hard to find there. People look for their clips in the gallery that came with the phone, so the app asks that
 * one. Where a phone has none (those with Google Photos alone, for one), Android's own way stays: its picker is lighter than Google's app, and never
 * asks anybody to sign in first. Where a phone has several galleries and none can be told to be its own, Android asks which when photos alone or
 * videos alone are wanted and one of them lets itself be asked to pick. Otherwise, and for both together, its picker opens: both could only be
 * asked for with a made-up kind, which some galleries take for photos alone.
 * "Files" is the other door: Android's file browser, with every folder of the phone. And who likes Android's picker better says so in the settings.
 *
 * All of this is the way without a permission. Where the phone's owner allows the app to see the photos and videos, its own gallery shows them (Photos).
 */
final class Gallery {

    /** In the list of kinds that a page asks for (see chooseFiles in src/ui/files.ts): not the gallery, but the file browser. */
    static final String FILES = ".files";
    /** The same, for Android's own picker. */
    static final String PICKER = ".picker";
    /** The same with the name of a photo or a video behind it (Photos.at): it was chosen in the app's own gallery, and nothing has to be opened. */
    static final String HERE = ".here-";
    /** The phone's gallery has to be opened all the same, and what is chosen there comes behind those. With FILES or PICKER it is the same. */
    static final String AND = ".gallery";

    private static final String GOOGLE_PHOTOS = "com.google.android.apps.photos";
    /** Galleries whose names do not say what they are: Huawei's, Honor's, and Google's small one on phones with little memory. */
    private static final String[] ALSO = { "com.huawei.photos", "com.hihonor.photos", "com.google.android.apps.photosgo" };

    private Gallery() {}

    /** Which screens of which apps answer a request, as the phone tells it. */
    interface Phone {
        List<ResolveInfo> answers(Intent to);
    }

    private static Phone phone(Context context) {
        PackageManager apps = context.getPackageManager();
        return (to) -> apps.queryIntentActivities(to, PackageManager.MATCH_DEFAULT_ONLY);
    }

    /** The request for the phone's gallery, or null when this phone has none to ask. */
    static Intent request(Context context, boolean images, boolean videos) {
        return request(phone(context), images, videos);
    }

    static Intent request(Phone phone, boolean images, boolean videos) {
        return find(phone, images, videos).to;
    }

    /** Where photos and videos come from on this phone, in words, for the report of a problem. */
    static String describe(Context context) {
        return describe(phone(context));
    }

    static String describe(Phone phone) {
        return find(phone, true, true).says + trouble;
    }

    /** The gallery or the file browser did not let itself be opened, or the phone's galleries could not be looked for. Android's picker was asked in its place. */
    static void failed(String what, RuntimeException why) {
        trouble = "; once " + what + " (" + why.getClass().getSimpleName() + (why.getMessage() == null ? "" : ": " + why.getMessage()) + "), so Android's picker";
    }

    private static volatile String trouble = "";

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

    private static Found find(Phone apps, boolean images, boolean videos) {
        // "image/* video/*" is no kind that Android knows, and Android takes it to whoever shows pictures. Many galleries show both for it, but some
        // take it for photos alone. So it only goes to a gallery that cannot be asked in the usual way
        String kind = images && videos ? "image/* video/*" : videos ? "video/*" : "image/*";
        Intent pick = new Intent(Intent.ACTION_PICK).setType(kind).putExtra(Intent.EXTRA_LOCAL_ONLY, true);
        // an app that answers with two of its screens is one app all the same
        Map<String, Boolean> answers = new LinkedHashMap<>();
        for (ResolveInfo one : open(apps, pick)) {
            answers.put(one.activityInfo.packageName, (one.activityInfo.applicationInfo.flags & ApplicationInfo.FLAG_SYSTEM) != 0);
        }
        boolean pickable = galleries(answers.keySet().toArray(new String[0])) > 0;
        // some galleries only answer when they are asked for files, as many other apps do: of those, only the galleries count
        for (ResolveInfo one : open(apps, new Intent(Intent.ACTION_GET_CONTENT).setType(images ? "image/*" : "video/*"))) {
            String name = one.activityInfo.packageName;
            if (isGallery(name) && !answers.containsKey(name)) answers.put(name, (one.activityInfo.applicationInfo.flags & ApplicationInfo.FLAG_SYSTEM) != 0);
        }
        String[] names = answers.keySet().toArray(new String[0]);
        boolean[] cameWithPhone = new boolean[names.length];
        for (int i = 0; i < names.length; i++) cameWithPhone[i] = answers.get(names[i]);
        String own = choose(names, cameWithPhone), answer = String.join(", ", names);
        if (galleries(names) == 0) return new Found(null, "no gallery of its own on this phone" + (names.length == 0 ? "" : " (only " + answer + ")") + ", so Android's picker");
        // several, and none is the phone's own: Android asks, or takes the one that the person has chosen for good. Not for photos and videos together:
        // nobody can tell which gallery Android goes to, and one that takes the made-up kind for photos alone would show no video
        if (own == null) return pickable && !(images && videos) ? new Found(pick, "whichever Android takes of " + answer) : new Found(null, "several galleries and none of them the phone's own (" + answer + "), so Android's picker" + (pickable ? " for photos and videos together" : ""));
        // the usual way to ask for several files at once, which galleries know best
        Intent get = new Intent(Intent.ACTION_GET_CONTENT).setType(images && videos ? "*/*" : kind).putExtra(Intent.EXTRA_LOCAL_ONLY, true).setPackage(own);
        List<ResolveInfo> forFiles = open(apps, get), toPick = open(apps, pick.setPackage(own));
        boolean usual = !forFiles.isEmpty();
        Intent to = usual ? get : pick;
        // straight to its screen for this: a gallery that has two of them would ask which, and nobody could tell
        String screen = (usual ? forFiles : toPick).get(0).activityInfo.name;
        if (usual && images && videos) {
            // "every kind" is also answered by a screen that shows photos alone: the one that shows both is wanted
            List<ResolveInfo> forVideos = open(apps, new Intent(Intent.ACTION_GET_CONTENT).setType("video/*").setPackage(own));
            search:
            for (ResolveInfo photos : open(apps, new Intent(Intent.ACTION_GET_CONTENT).setType("image/*").setPackage(own))) {
                for (ResolveInfo both : forVideos) {
                    if (!both.activityInfo.name.equals(photos.activityInfo.name)) continue;
                    screen = both.activityInfo.name;
                    break search;
                }
            }
        }
        to.setClassName(own, screen);
        return new Found(to, own + (usual ? ", asked for files" : ", asked to pick") + (names.length > 1 ? "; of " + answer : ""));
    }

    /** The screens that answer, of those that another app may open. */
    private static List<ResolveInfo> open(Phone apps, Intent to) {
        List<ResolveInfo> open = new ArrayList<>();
        for (ResolveInfo one : apps.answers(to)) {
            if (one.activityInfo != null && one.activityInfo.exported && one.activityInfo.permission == null) open.add(one);
        }
        return open;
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
