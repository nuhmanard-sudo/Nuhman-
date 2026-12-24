package app.kathrika.editor;

import android.Manifest;
import android.content.ContentUris;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.provider.MediaStore;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.function.Predicate;

/**
 * What the app's own gallery (src/ui/gallery.tsx) needs to know of the phone's photos and videos: whether the app may see them, which there are, newest first, and in which
 * folders they lie. Android keeps a list of them for every app that may ask; nothing is searched, opened or copied for this. PhotosPlugin is the way from the page to here.
 *
 * A photo is called i and its number in Android's list, a video v and its number.
 */
final class Photos {

    /** All photos and videos; those that the person has picked for this app (Android 14 and later); none so far; and a build that does not ask for them (docs/PACKAGING.md). */
    static final String ALL = "all", SOME = "some", NO = "no", NONE = "none";

    private Photos() {}

    /** Android's list of files, as it answers a question. A step of its own, so that tests/android can answer in its place. */
    interface Store {
        Cursor ask(Uri where, String[] columns, String which, String[] with, String order);
    }

    /** A part of the list, and how many there are in all. */
    static final class Lot {

        int all;
        final List<String> ids = new ArrayList<>();
        /** Seconds, -1 for a photo. */
        final List<Double> secs = new ArrayList<>();
        /** Seconds since 1970. */
        final List<Long> at = new ArrayList<>();
    }

    static final class Folder {

        final String id;
        final String name;
        /** The newest in it. */
        final String cover;
        int n;

        Folder(String id, String name, String cover) {
            this.id = id;
            this.name = name;
            this.cover = cover;
        }
    }

    /** What the owner of the phone has to be asked for. Both kinds and the choice of single ones go into one question, as Android wants it. */
    static String[] rights(int android) {
        if (android >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) return new String[] { Manifest.permission.READ_MEDIA_IMAGES, Manifest.permission.READ_MEDIA_VIDEO, Manifest.permission.READ_MEDIA_VISUAL_USER_SELECTED };
        if (android >= Build.VERSION_CODES.TIRAMISU) return new String[] { Manifest.permission.READ_MEDIA_IMAGES, Manifest.permission.READ_MEDIA_VIDEO };
        return new String[] { Manifest.permission.READ_EXTERNAL_STORAGE };
    }

    /**
     * What the app may see now. Android can take a right back at any time, so nobody keeps this answer. `named`: whether this build asks for photos and videos at all. The newer
     * names tell, on every Android: they are in the app's list also where they mean nothing yet, and a build without them (src/nogallery) asks for nothing on any phone.
     */
    static String access(int android, boolean named, Predicate<String> has) {
        if (!named) return NONE;
        if (android < Build.VERSION_CODES.TIRAMISU) return has.test(Manifest.permission.READ_EXTERNAL_STORAGE) ? ALL : NO;
        if (has.test(Manifest.permission.READ_MEDIA_IMAGES) || has.test(Manifest.permission.READ_MEDIA_VIDEO)) return ALL;
        return android >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE && has.test(Manifest.permission.READ_MEDIA_VISUAL_USER_SELECTED) ? SOME : NO;
    }

    static boolean isVideo(String id) {
        return id.charAt(0) == 'v';
    }

    /** Where Android keeps it, or null when that is no name of a photo or a video. */
    static Uri at(String id) {
        if (id == null || !id.matches("[iv]\\d{1,18}")) return null;
        return ContentUris.withAppendedId(isVideo(id) ? MediaStore.Video.Media.EXTERNAL_CONTENT_URI : MediaStore.Images.Media.EXTERNAL_CONTENT_URI, Long.parseLong(id.substring(1)));
    }

    // The list of all files holds photos and videos together. These columns have been in it since long before Android gave all of them a name in this place
    private static final String ID = "_id", KIND = "media_type", WHEN = "date_modified", LONG = "duration", FOLDER = "bucket_id", FOLDER_NAME = "bucket_display_name";
    private static final String NEWEST = WHEN + " DESC, " + ID + " DESC";

    /** Photos, videos or both, of one folder or of all. A file without a byte in it is one that never got finished. */
    private static String which(String kinds, String folder, List<String> with) {
        int photo = MediaStore.Files.FileColumns.MEDIA_TYPE_IMAGE, video = MediaStore.Files.FileColumns.MEDIA_TYPE_VIDEO;
        String which = KIND + ("photo".equals(kinds) ? "=" + photo : "video".equals(kinds) ? "=" + video : " IN (" + photo + "," + video + ")") + " AND (_size IS NULL OR _size>0)";
        if (folder == null || folder.isEmpty()) return which;
        with.add(folder);
        return which + " AND " + FOLDER + "=?";
    }

    private static Cursor ask(Store store, String kinds, String folder, String... columns) {
        List<String> with = new ArrayList<>();
        String which = which(kinds, folder, with);
        return store.ask(MediaStore.Files.getContentUri("external"), columns, which, with.toArray(new String[0]), NEWEST);
    }

    private static String id(Cursor c, int number, int kind) {
        return (c.getInt(kind) == MediaStore.Files.FileColumns.MEDIA_TYPE_VIDEO ? "v" : "i") + c.getLong(number);
    }

    /** `count` of them, newest first, from number `from` on. */
    static Lot list(Store store, String kinds, String folder, int from, int count) {
        Lot lot = new Lot();
        try (Cursor c = ask(store, kinds, folder, ID, KIND, LONG, WHEN)) {
            if (c == null) return lot;
            lot.all = c.getCount();
            if (from < 0 || from >= lot.all || !c.moveToPosition(from)) return lot;
            do {
                String id = id(c, 0, 1);
                lot.ids.add(id);
                lot.secs.add(isVideo(id) ? Math.round(c.getLong(2) / 100.0) / 10.0 : -1);
                lot.at.add(c.getLong(3));
            } while (lot.ids.size() < count && c.moveToNext());
        }
        return lot;
    }

    /** The folders that hold any: the camera's first, then the one that got something last. */
    static List<Folder> folders(Store store, String kinds) {
        Map<String, Folder> all = new LinkedHashMap<>();
        try (Cursor c = ask(store, kinds, null, ID, KIND, FOLDER, FOLDER_NAME)) {
            while (c != null && c.moveToNext()) {
                String folder = c.getString(2), name = c.getString(3);
                if (folder == null) continue; // lies in no folder: it is found among all
                Folder f = all.get(folder);
                if (f == null) all.put(folder, f = new Folder(folder, name == null || name.isEmpty() ? "…" : name, id(c, 0, 1)));
                f.n++;
            }
        }
        List<Folder> list = new ArrayList<>(all.values());
        for (Folder f : all.values()) {
            if (!f.name.toLowerCase(Locale.ROOT).equals("camera")) continue;
            list.remove(f);
            list.add(0, f);
            break;
        }
        return list;
    }
}
