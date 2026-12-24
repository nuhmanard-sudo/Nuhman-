package app.kathrika.editor;

import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.ActivityInfo;
import android.content.pm.ApplicationInfo;
import android.content.pm.ResolveInfo;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/**
 * Gallery.java on phones as their makers ship them. Which app is a phone's gallery, and how it wants to be asked, differs from maker to maker, and no
 * simulated phone has one. So the phones are played here: each with its apps, their screens and what those answer to, by Android's own rules for who
 * answers what (the real IntentFilter). Run: sh tests/android/run.sh <android-all.jar>. Not a part of the app.
 */
public class Phones {

    /** One screen of an app, and what it answers to. */
    static final class Screen {
        final String app, name, permission; final boolean system, exported; final IntentFilter[] answers;
        Screen(String app, String name, boolean system, boolean exported, String permission, IntentFilter... answers) { this.app = app; this.name = name; this.system = system; this.exported = exported; this.permission = permission; this.answers = answers; }
    }
    static Screen screen(String app, String name, boolean system, IntentFilter... answers) { return new Screen(app, app + "." + name, system, true, null, answers); }
    static IntentFilter to(String action, String... kinds) {
        IntentFilter f = new IntentFilter(action);
        f.addCategory(Intent.CATEGORY_DEFAULT); f.addCategory(Intent.CATEGORY_OPENABLE);
        try { for (String k : kinds) f.addDataType(k); } catch (IntentFilter.MalformedMimeTypeException e) { throw new RuntimeException(e); }
        return f;
    }
    static final String PICK = Intent.ACTION_PICK, GET = Intent.ACTION_GET_CONTENT, PHOTOS = "com.google.android.apps.photos", I = "image/*", V = "video/*";
    static Screen google() { return screen(PHOTOS, "picker.external.ExternalPickerActivity", true, to(PICK, I, V, "vnd.android.cursor.dir/image", "vnd.android.cursor.dir/video"), to(GET, I, V)); }
    static Screen files() { return screen("com.google.android.documentsui", "picker.PickActivity", true, to(GET, "*/*"), to(Intent.ACTION_OPEN_DOCUMENT, "*/*")); }

    static Gallery.Phone phone(Screen... screens) {
        return (intent) -> {
            List<ResolveInfo> all = new ArrayList<>();
            for (Screen s : screens) {
                if (intent.getPackage() != null && !intent.getPackage().equals(s.app)) continue;
                if (intent.getComponent() != null && !(intent.getComponent().getPackageName().equals(s.app) && intent.getComponent().getClassName().equals(s.name))) continue;
                for (IntentFilter f : s.answers) {
                    // as with MATCH_DEFAULT_ONLY
                    if (!f.hasCategory(Intent.CATEGORY_DEFAULT)) continue;
                    if (f.match(intent.getAction(), intent.getType(), intent.getScheme(), intent.getData(), intent.getCategories(), "test") < 0) continue;
                    ResolveInfo r = new ResolveInfo();
                    r.activityInfo = new ActivityInfo(); r.activityInfo.applicationInfo = new ApplicationInfo();
                    r.activityInfo.packageName = s.app; r.activityInfo.name = s.name; r.activityInfo.exported = s.exported; r.activityInfo.permission = s.permission;
                    r.activityInfo.applicationInfo.flags = s.system ? ApplicationInfo.FLAG_SYSTEM : 0;
                    all.add(r);
                    break;
                }
            }
            return all;
        };
    }

    static int checks = 0;
    static String told(Intent i) { return i == null ? "Android's picker" : i.getAction().replace("android.intent.action.", "") + " " + i.getType() + " " + (i.getComponent() == null ? "anybody" : i.getComponent().getClassName()) + (i.getPackage() == null ? "" : " in " + i.getPackage()); }
    static void is(String phone, Gallery.Phone c, boolean images, boolean videos, String want) {
        String got = told(Gallery.request(c, images, videos)); checks++;
        if (!got.equals(want)) throw new AssertionError(phone + ": " + got + "\n   and not: " + want);
        // whatever is asked must be answered by somebody on this phone, or nothing opens
        Intent i = Gallery.request(c, images, videos);
        if (i != null && c.answers(i).isEmpty()) throw new AssertionError(phone + ": nobody answers " + got);
    }
    static void says(String phone, Gallery.Phone c, String want) { String got = Gallery.describe(c); checks++; if (!got.equals(want)) throw new AssertionError(phone + " says: " + got + "\n   and not: " + want); }

    static void own(String want, String[] names, boolean[] cameWithPhone) {
        String got = Gallery.choose(names, cameWithPhone); checks++;
        if (want == null ? got != null : !want.equals(got)) throw new AssertionError(Arrays.toString(names) + ": " + got + ", and not " + want);
    }

    /** Which of the apps that answer is the phone's own gallery. */
    static void chosen() {
        String P = PHOTOS;
        own("com.sec.android.gallery3d", new String[] { P, "com.sec.android.gallery3d", "com.sec.android.app.myfiles" }, new boolean[] { true, true, true });
        own("com.miui.gallery", new String[] { "com.miui.gallery", P, "com.mi.android.globalFileexplorer" }, new boolean[] { true, true, true });
        own("com.coloros.gallery3d", new String[] { P, "com.coloros.gallery3d" }, new boolean[] { true, true });
        own("com.vivo.gallery", new String[] { "com.vivo.gallery" }, new boolean[] { true });
        own("com.google.android.apps.photosgo", new String[] { "com.google.android.apps.photosgo", P }, new boolean[] { true, false });
        own("com.huawei.photos", new String[] { "com.huawei.photos" }, new boolean[] { true });
        own("com.sonyericsson.album", new String[] { "com.sonyericsson.album", P }, new boolean[] { true, true });
        own("com.motorola.MotGallery2", new String[] { P, "com.motorola.MotGallery2" }, new boolean[] { true, true });
        own(null, new String[] { P }, new boolean[] { true });
        own(null, new String[] {}, new boolean[] {});
        own("com.sec.android.gallery3d", new String[] { "com.sec.android.gallery3d", "org.fossify.gallery" }, new boolean[] { true, false });
        own("org.fossify.gallery", new String[] { P, "org.fossify.gallery" }, new boolean[] { true, false });
        own(null, new String[] { P, "org.fossify.gallery", "com.simplemobiletools.gallery.pro" }, new boolean[] { true, false, false });
        own(null, new String[] { "com.sec.android.gallery3d", "com.miui.gallery" }, new boolean[] { true, true });
        checks += 2;
        if (Gallery.galleries(new String[] { P }) != 0 || Gallery.galleries(new String[] {}) != 0 || Gallery.galleries(new String[] { P, "com.sec.android.app.myfiles" }) != 0) throw new AssertionError("Google Photos alone is no gallery of the phone's own");
        if (Gallery.galleries(new String[] { P, "org.fossify.gallery", "com.simplemobiletools.gallery.pro" }) != 2 || Gallery.galleries(new String[] { "com.miui.gallery", P }) != 1) throw new AssertionError("galleries are counted");
    }

    public static void main(String[] a) {
        chosen();
        Gallery.Phone samsung = phone(google(), files(), screen("com.sec.android.app.myfiles", "external.ui.PickerActivity", true, to(GET, "*/*")),
            screen("com.sec.android.gallery3d", "app.GalleryActivity", true, to(PICK, I, V, "vnd.android.cursor.dir/image", "vnd.android.cursor.dir/video"), to(GET, I, V)));
        is("Samsung", samsung, true, true, "GET_CONTENT */* com.sec.android.gallery3d.app.GalleryActivity in com.sec.android.gallery3d");
        is("Samsung, photos only", samsung, true, false, "GET_CONTENT image/* com.sec.android.gallery3d.app.GalleryActivity in com.sec.android.gallery3d");
        is("Samsung, videos only", samsung, false, true, "GET_CONTENT video/* com.sec.android.gallery3d.app.GalleryActivity in com.sec.android.gallery3d");
        says("Samsung", samsung, "com.sec.android.gallery3d, asked for files; of com.google.android.apps.photos, com.sec.android.gallery3d");

        Gallery.Phone xiaomi = phone(screen("com.miui.gallery", "activity.ExternalPhotoPageActivity", true, to(Intent.ACTION_VIEW, I, V)), screen("com.miui.gallery", "picker.PickGalleryActivity", true, to(PICK, I, V), to(GET, I, V)),
            google(), files(), screen("com.mi.android.globalFileexplorer", "FileExplorerTabActivity", true, to(GET, "*/*")));
        is("Xiaomi", xiaomi, true, true, "GET_CONTENT */* com.miui.gallery.picker.PickGalleryActivity in com.miui.gallery");
        says("Xiaomi", xiaomi, "com.miui.gallery, asked for files; of com.miui.gallery, com.google.android.apps.photos");

        Gallery.Phone pixel = phone(google(), files());
        is("Pixel, Motorola, Nokia", pixel, true, true, "Android's picker");
        says("Pixel, Motorola, Nokia", pixel, "no gallery of its own on this phone (only com.google.android.apps.photos), so Android's picker");
        Gallery.Phone bare = phone(files());
        is("a phone without any app for photos", bare, true, true, "Android's picker");
        says("a phone without any app for photos", bare, "no gallery of its own on this phone, so Android's picker");

        Gallery.Phone old = phone(google(), screen("com.android.gallery3d", "app.GalleryActivity", true, to(PICK, I, V)));
        is("a gallery that only lets pick", old, true, true, "PICK image/* video/* com.android.gallery3d.app.GalleryActivity in com.android.gallery3d");
        is("a gallery that only lets pick, videos only", old, false, true, "PICK video/* com.android.gallery3d.app.GalleryActivity in com.android.gallery3d");
        says("a gallery that only lets pick", old, "com.android.gallery3d, asked to pick; of com.google.android.apps.photos, com.android.gallery3d");

        Gallery.Phone onlyFiles = phone(google(), files(), screen("com.vivo.gallery", "GalleryTabActivity", true, to(GET, I, V)));
        is("a gallery that only answers for files", onlyFiles, true, true, "GET_CONTENT */* com.vivo.gallery.GalleryTabActivity in com.vivo.gallery");
        says("a gallery that only answers for files", onlyFiles, "com.vivo.gallery, asked for files; of com.google.android.apps.photos, com.vivo.gallery");

        Gallery.Phone two = phone(google(), screen("com.coloros.gallery3d", "app.MainActivity", true, to(PICK, I, V)), screen("com.coloros.gallery3d", "app.PickerActivity", true, to(PICK, I, V), to(GET, I, V)), screen("com.coloros.gallery3d", "app.SinglePick", true, to(GET, I)));
        is("Oppo, Realme: a gallery with several screens", two, true, true, "GET_CONTENT */* com.coloros.gallery3d.app.PickerActivity in com.coloros.gallery3d");
        says("Oppo, Realme: a gallery with several screens", two, "com.coloros.gallery3d, asked for files; of com.google.android.apps.photos, com.coloros.gallery3d");

        Gallery.Phone parts = phone(google(), screen("com.oplus.gallery", "PhotoPick", true, to(GET, I), to(PICK, I)), screen("com.oplus.gallery", "VideoPick", true, to(GET, V)), screen("com.oplus.gallery", "MediaPick", true, to(GET, V, I)));
        is("a gallery with a screen for photos, one for videos and one for both", parts, true, true, "GET_CONTENT */* com.oplus.gallery.MediaPick in com.oplus.gallery");
        is("the same, photos only", parts, true, false, "GET_CONTENT image/* com.oplus.gallery.PhotoPick in com.oplus.gallery");
        is("the same, videos only", parts, false, true, "GET_CONTENT video/* com.oplus.gallery.VideoPick in com.oplus.gallery");
        Gallery.Phone apart = phone(google(), screen("com.oplus.gallery", "PhotoPick", true, to(GET, I), to(PICK, I)), screen("com.oplus.gallery", "VideoPick", true, to(GET, V)));
        is("a gallery with a screen for photos and one for videos, none for both", apart, true, true, "GET_CONTENT */* com.oplus.gallery.PhotoPick in com.oplus.gallery");
        Gallery.Phone shut = phone(google(), new Screen("com.huawei.photos", "com.huawei.photos.Inner", true, false, null, to(GET, I, V)), new Screen("com.huawei.photos", "com.huawei.photos.Guarded", true, true, "com.huawei.photos.permission.PICK", to(GET, I, V)),
            screen("com.huawei.photos", "Open", true, to(GET, I, V), to(PICK, I, V)));
        is("a gallery with screens that no other app may open", shut, true, true, "GET_CONTENT */* com.huawei.photos.Open in com.huawei.photos");
        Gallery.Phone allShut = phone(google(), new Screen("com.sonyericsson.album", "com.sonyericsson.album.Inner", true, false, null, to(GET, I, V), to(PICK, I, V)));
        is("a gallery that no other app may open at all", allShut, true, true, "Android's picker");

        Gallery.Phone installed = phone(google(), files(), screen("org.fossify.gallery", "activities.MainActivity", false, to(PICK, I, V), to(GET, I, V)));
        is("somebody installed a gallery", installed, true, true, "GET_CONTENT */* org.fossify.gallery.activities.MainActivity in org.fossify.gallery");
        Gallery.Phone both = phone(google(), screen("org.fossify.gallery", "activities.MainActivity", false, to(PICK, I, V), to(GET, I, V)), screen("com.simplemobiletools.gallery.pro", "activities.MainActivity", false, to(PICK, I, V), to(GET, I, V)));
        // asked to pick "image/* video/*", some galleries show photos alone, and nobody can tell which gallery Android goes to. So Android asks which
        // only when one kind is wanted
        is("two installed galleries, photos and videos together", both, true, true, "Android's picker");
        is("two installed galleries, photos only: Android asks which", both, true, false, "PICK image/* anybody");
        is("two installed galleries, videos only: Android asks which", both, false, true, "PICK video/* anybody");
        says("two installed galleries", both, "several galleries and none of them the phone's own (com.google.android.apps.photos, org.fossify.gallery, com.simplemobiletools.gallery.pro), so Android's picker for photos and videos together");
        Gallery.Phone twoOwn = phone(google(), screen("com.android.gallery3d", "app.GalleryActivity", true, to(PICK, I, V), to(GET, I, V)), screen("com.google.android.apps.photosgo", "picker.PickerActivity", true, to(PICK, I, V), to(GET, I, V)));
        is("a phone that came with two galleries, photos and videos together", twoOwn, true, true, "Android's picker");
        is("a phone that came with two galleries, photos only: Android asks which", twoOwn, true, false, "PICK image/* anybody");
        says("a phone that came with two galleries", twoOwn, "several galleries and none of them the phone's own (com.google.android.apps.photos, com.android.gallery3d, com.google.android.apps.photosgo), so Android's picker for photos and videos together");
        Gallery.Phone ownAndMore = phone(google(), screen("com.sec.android.gallery3d", "app.GalleryActivity", true, to(PICK, I, V), to(GET, I, V)), screen("org.fossify.gallery", "activities.MainActivity", false, to(PICK, I, V), to(GET, I, V)));
        is("the phone's own gallery and an installed one", ownAndMore, true, true, "GET_CONTENT */* com.sec.android.gallery3d.app.GalleryActivity in com.sec.android.gallery3d");
        Gallery.Phone twoForFiles = phone(google(), screen("a.gallery.one", "Main", false, to(GET, I, V)), screen("b.gallery.two", "Main", false, to(GET, I, V)));
        is("two galleries that only answer for files", twoForFiles, true, true, "Android's picker");
        says("two galleries that only answer for files", twoForFiles, "several galleries and none of them the phone's own (com.google.android.apps.photos, a.gallery.one, b.gallery.two), so Android's picker");

        Gallery.Phone go = phone(screen("com.google.android.apps.photosgo", "picker.PickerActivity", true, to(PICK, I, V), to(GET, I, V)), files());
        is("a phone with little memory: Google's small gallery", go, true, true, "GET_CONTENT */* com.google.android.apps.photosgo.picker.PickerActivity in com.google.android.apps.photosgo");

        Gallery.failed("the gallery could not be opened", new SecurityException("Permission Denial: starting Intent"));
        says("after a gallery refused", samsung, "com.sec.android.gallery3d, asked for files; of com.google.android.apps.photos, com.sec.android.gallery3d; once the gallery could not be opened (SecurityException: Permission Denial: starting Intent), so Android's picker");
        System.out.println("the gallery is found on every phone as wanted: " + checks + " checks");
    }
}
