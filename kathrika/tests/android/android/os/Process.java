package android.os;

/** Whose program this is: Android's list of photos and videos asks for that as soon as it is touched, and the real answer needs a phone. The number is that of any app. */
public final class Process {

    private Process() {}

    public static int myUid() {
        return 10123;
    }
}
