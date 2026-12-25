package app.kathrika.editor;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/**
 * What the app's own gallery gets to know of a phone's photos and videos (Photos.java), on played phones: which rights every Android wants to be asked for and what an answer
 * means, the list in its order and in parts, the folders, and that what was chosen there reaches the page without anything being opened (FilePicker.java).
 * Run: sh tests/android/run.sh <android-all.jar>. Not a part of the app.
 */
public class Library {

    /** One entry of Android's list of files, as its columns are called there. A kind of 1 is a photo, of 3 a video. */
    record One(long _id, int media_type, long date_modified, Long duration, String bucket_id, String bucket_display_name) {
        Object of(String column) {
            return switch (column) {
                case "_id" -> _id;
                case "media_type" -> media_type;
                case "date_modified" -> date_modified;
                case "duration" -> duration;
                case "bucket_id" -> bucket_id;
                case "bucket_display_name" -> bucket_display_name;
                default -> throw new AssertionError("Android's list of files has no column " + column);
            };
        }
    }

    static String asked;

    /** Android's own side: it takes the question apart and answers with the rows it means. */
    static Photos.Store store(One... all) {
        return (where, columns, which, with, order) -> {
            asked = where + " | " + which + " | " + Arrays.toString(with) + " | " + order;
            boolean photos = which.startsWith("media_type=1") || which.startsWith("media_type IN (1,3)"), videos = which.startsWith("media_type=3") || which.startsWith("media_type IN (1,3)");
            String folder = which.contains("bucket_id=?") ? with[0] : null;
            List<One> l = new ArrayList<>();
            for (One o : all) if ((o.media_type == 1 && photos || o.media_type == 3 && videos) && (folder == null || folder.equals(o.bucket_id))) l.add(o);
            l.sort((a, b) -> a.date_modified != b.date_modified ? Long.compare(b.date_modified, a.date_modified) : Long.compare(b._id, a._id));
            MatrixCursor c = new MatrixCursor(columns);
            for (One o : l) c.addRow(Arrays.stream(columns).map(o::of).toArray());
            return c;
        };
    }

    static int checks = 0;
    static void is(String what, Object got, Object want) { checks++; if (!String.valueOf(got).equals(String.valueOf(want))) throw new AssertionError(what + ": " + got + "\n   and not: " + want); }

    static final String IMAGES = Manifest.permission.READ_MEDIA_IMAGES, VIDEO = Manifest.permission.READ_MEDIA_VIDEO, PICKED = Manifest.permission.READ_MEDIA_VISUAL_USER_SELECTED, FILES = Manifest.permission.READ_EXTERNAL_STORAGE;
    static String access(int android, String... has) { return Photos.access(android, true, Arrays.asList(has)::contains); }

    static void rights() {
        for (int android : new int[] { 26, 29, 32 }) is("Android with number " + android + " is asked for the files", Arrays.toString(Photos.rights(android)), "[" + FILES + "]");
        is("Android 13 for photos and videos in one question", Arrays.toString(Photos.rights(33)), "[" + IMAGES + ", " + VIDEO + "]");
        for (int android : new int[] { 34, 36, 37 }) is("later ones also for the choice of single ones", Arrays.toString(Photos.rights(android)), "[" + IMAGES + ", " + VIDEO + ", " + PICKED + "]");
        is("allowed on Android 8", access(26, FILES), "all");
        is("not allowed there", access(26), "no");
        is("what older ones were allowed says nothing on Android 13", access(33, FILES), "no");
        is("allowed on Android 13", access(33, IMAGES, VIDEO), "all");
        is("allowed on Android 14", access(34, IMAGES, VIDEO, PICKED), "all");
        is("only single ones picked", access(34, PICKED), "some");
        is("there is no such choice on Android 13", access(33, PICKED), "no");
        is("refused on Android 16", access(36), "no");
        for (int android : new int[] { 26, 33, 37 }) is("a build that does not ask for it never sees anything", Photos.access(android, false, (right) -> true), "none");
    }

    static String told(Photos.Lot lot) { return lot.all + " " + lot.ids + " " + lot.secs + " " + lot.at; }

    static void list() {
        Photos.Store phone = store(
            new One(5, 1, 100, null, "c", "Camera"), new One(6, 3, 300, 61_449L, "c", "Camera"), new One(7, 3, 200, null, "w", "WhatsApp Video"), new One(8, 1, 300, null, "w", "WhatsApp Video"),
            new One(9, 2, 900, 5000L, "m", "Music"), new One(10, 1, 50, null, null, null));
        is("newest first, and of two from the same second the one that came later", told(Photos.list(phone, "all", "", 0, 99)), "5 [i8, v6, v7, i5, i10] [-1.0, 61.4, 0.0, -1.0, -1.0] [300, 300, 200, 100, 50]");
        is("the question to Android", asked, "content://media/external/file | media_type IN (1,3) AND (_size IS NULL OR _size>0) | [] | date_modified DESC, _id DESC");
        is("videos alone", told(Photos.list(phone, "video", null, 0, 99)), "2 [v6, v7] [61.4, 0.0] [300, 200]");
        is("photos of one folder", told(Photos.list(phone, "photo", "w", 0, 99)), "1 [i8] [-1.0] [300]");
        is("a folder is no part of the question's text", asked, "content://media/external/file | media_type=1 AND (_size IS NULL OR _size>0) AND bucket_id=? | [w] | date_modified DESC, _id DESC");
        is("a part of the list says how many there are", told(Photos.list(phone, "all", "", 0, 2)), "5 [i8, v6] [-1.0, 61.4] [300, 300]");
        is("and the rest follows", told(Photos.list(phone, "all", "", 2, 99)), "5 [v7, i5, i10] [0.0, -1.0, -1.0] [200, 100, 50]");
        is("nothing behind the end", told(Photos.list(phone, "all", "", 5, 99)), "5 [] [] []");
        is("nor before the beginning", told(Photos.list(phone, "all", "", -1, 99)), "5 [] [] []");
        is("an empty phone", told(Photos.list(store(), "all", "", 0, 99)), "0 [] [] []");
        is("a phone that does not answer", told(Photos.list((where, columns, which, with, order) -> null, "all", "", 0, 99)), "0 [] [] []");
    }

    static String told(List<Photos.Folder> l) { StringBuilder s = new StringBuilder(); for (Photos.Folder f : l) s.append(f.id).append(' ').append(f.name).append(' ').append(f.n).append(' ').append(f.cover).append("; "); return s.toString(); }

    static void folders() {
        Photos.Store phone = store(
            new One(1, 1, 10, null, "c", "Camera"), new One(2, 3, 20, 900L, "c", "Camera"), new One(3, 3, 90, 900L, "w", "WhatsApp Video"), new One(4, 1, 80, null, "o", "ഓണം"),
            new One(5, 1, 70, null, "s", "ഓണം"), new One(6, 1, 60, null, "n", null), new One(7, 1, 99, null, null, null));
        is("the camera's folder comes first, then the one that got something last", told(Photos.folders(phone, "all")), "c Camera 2 v2; w WhatsApp Video 1 v3; o ഓണം 1 i4; s ഓണം 1 i5; n … 1 i6; ");
        is("with videos alone, a folder of photos is left out", told(Photos.folders(phone, "video")), "c Camera 1 v2; w WhatsApp Video 1 v3; ");
        is("without a camera's folder the newest is first", told(Photos.folders(store(new One(3, 3, 90, 900L, "w", "WhatsApp Video"), new One(4, 1, 95, null, "o", "Download")), "all")), "o Download 1 i4; w WhatsApp Video 1 v3; ");
        is("no folder at all", told(Photos.folders((where, columns, which, with, order) -> (Cursor) null, "all")), "");
    }

    static void chosen() {
        is("a video by its name", Photos.at("v7"), "content://media/external/video/media/7");
        is("a photo", Photos.at("i8"), "content://media/external/images/media/8");
        for (String no : new String[] { null, "", "v", "7", "x7", "v7/..", "i-1", "v7 OR 1", "i1234567890123456789" }) is("no name of a photo or a video: " + no, Photos.at(no), null);
        String[] both = { "image/*", "video/*", Gallery.HERE + "v7", Gallery.HERE + "i8" };
        Answers.Asks here = new Answers.Asks(true, both);
        is("what was chosen in the app's own gallery reaches the page at once, in its order", here.page.heard(), "[" + Answers.A + ", " + Answers.B + "]");
        is("and nothing is opened for it", here.opened(), "0 apps");
        is("it is kept for the page to ask for", Arrays.toString(KathrikaPlugin.chosen), "[" + Answers.A + ", " + Answers.B + "]");
        is("one alone", new Answers.Asks(false, "image/*", "video/*", Gallery.HERE + "i8").page.heard(), "[" + Answers.B + "]");
        is("what is no name of any is left out", new Answers.Asks(true, "image/*", Gallery.HERE + "i8", Gallery.HERE + "../secret").page.heard(), "[" + Answers.B + "]");
        is("and when nothing is left the page hears that", new Answers.Asks(true, "image/*", Gallery.HERE + "nothing").page.heard(), "no files");
        // whoever has chosen some of them and then looks for more elsewhere
        String[] files = { "image/*", "video/*", Gallery.FILES, Gallery.HERE + "v7", Gallery.HERE + "x" };
        Answers.Asks more = new Answers.Asks(true, files);
        is("with some chosen already, the file browser opens as ever", more.opened(), "OPEN_DOCUMENT, kind */*, several true, kinds [image/*, video/*]");
        is("the page waits for it", more.page.heard(), "nothing yet");
        is("and gets those chosen before first, and behind them what comes from there", more.answered(Activity.RESULT_OK, Answers.one(Answers.B)).page.heard(), "[" + Answers.A + ", " + Answers.B + "]");
        is("all of them are kept for the page to ask for", Arrays.toString(KathrikaPlugin.chosen), "[" + Answers.A + ", " + Answers.B + "]");
        is("whoever comes back without any has not chosen, and the page keeps what it had", new Answers.Asks(true, files).answered(Activity.RESULT_CANCELED, null).page.heard(), "no files");
        Gallery.Phone samsung = Phones.phone(Phones.google(), Phones.files(), Phones.screen("com.sec.android.gallery3d", "app.GalleryActivity", true, Phones.to(Phones.PICK, Phones.I, Phones.V), Phones.to(Phones.GET, Phones.I, Phones.V)));
        Answers.Asks phones = new Answers.Asks(samsung, null, true, "image/*", "video/*", Gallery.AND, Gallery.HERE + "i8");
        is("the same with the phone's own gallery", phones.opened(), "GET_CONTENT, kind */*, several true, kinds [image/*, video/*]");
        is("whose answer comes behind them", phones.answered(Activity.RESULT_OK, Answers.list(Answers.A, null)).page.heard(), "[" + Answers.B + ", " + Answers.A + "]");
        Answers.Asks shut = new Answers.Asks(new SecurityException("no"), new ActivityNotFoundException("none"), true, false, files);
        is("and when nothing opens at all, the page hears so at once", shut.page.heard(), "no files");
        for (String kind : new String[] { "image/heic", "image/HEIF", "image/x-adobe-dng", "image/tiff" }) is("a photo that the page cannot show: " + kind, Shown.strange(kind), true);
        for (String kind : new String[] { "image/jpeg", "image/png", "image/webp", "image/gif", "image/avif", "video/mp4", "video/quicktime", "application/octet-stream", "", null }) is("left as it is: " + kind, Shown.strange(kind), false);
        for (String kind : new String[] { null, "", "image/*", "*/*", "application/octet-stream" }) is("nobody has said what it is, so it is tried: " + kind, Shown.unsaid(kind), true);
        for (String kind : new String[] { "image/jpeg", "image/heic", "video/mp4", "audio/mpeg" }) is("that says what it is: " + kind, Shown.unsaid(kind), false);
    }

    public static void main(String[] a) {
        rights();
        list();
        folders();
        chosen();
        Uri nothing = Photos.at("v0"); // the first number is a number too
        is("number 0", nothing, "content://media/external/video/media/0");
        System.out.println("the app's own gallery knows what lies on a phone: " + checks + " checks");
    }
}
