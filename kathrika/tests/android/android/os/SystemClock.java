package android.os;

/** Android's clock without a phone under it: the real one cannot be asked on a computer, and one class of Android's that the test fills in asks it. */
public final class SystemClock {

    private SystemClock() {}

    public static long uptimeMillis() {
        return System.nanoTime() / 1000000;
    }

    public static long elapsedRealtime() {
        return uptimeMillis();
    }
}
