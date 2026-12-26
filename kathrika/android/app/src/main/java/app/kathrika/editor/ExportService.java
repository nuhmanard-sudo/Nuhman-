package app.kathrika.editor;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import androidx.core.app.NotificationCompat;

/**
 * Lets an export go on while another app is on the screen. The page does the work. This tells Android that its owner is waiting for something, so that the
 * app is not put to sleep, and shows in the notifications how far it is.
 */
public class ExportService extends Service {

    private static final String PROGRESS = "progress", READY = "ready";
    private static final int WORKING = 1, DONE = 2;
    /** After this long without news from the page, nothing is being made any more. */
    private static final long SILENCE = 5 * 60_000;

    private static final Handler MAIN = new Handler(Looper.getMainLooper());
    /** Only touched on the main thread, like everything else in here. */
    private static ExportService running;
    private static String title = "", text = "";
    private static int percent = -1;

    private final Runnable giveUp = this::stopSelf;
    private PowerManager.WakeLock lock;

    /** Called when an export begins, with the app on the screen. */
    static void start(Context app, String title, String text) {
        MAIN.post(() -> {
            ExportService.title = title;
            ExportService.text = text;
            percent = -1;
            phone(app).cancel(DONE);
            try {
                app.startService(new Intent(app, ExportService.class));
            } catch (IllegalStateException e) {
                // The app has left the screen in this very moment. Then Android allows no new service, and the export goes on for as long as the phone lets it.
            }
        });
    }

    static void tell(Context app, int percent) {
        MAIN.post(() -> {
            ExportService.percent = percent;
            if (running == null) return;
            phone(app).notify(WORKING, running.message());
            running.keepOn();
        });
    }

    /** `ready` is said in a message of its own, for somebody who is in another app now. */
    static void stop(Context app, String ready, String text) {
        MAIN.post(() -> {
            app.stopService(new Intent(app, ExportService.class));
            if (ready == null) return;
            channel(app, READY, R.string.channel_ready, NotificationManager.IMPORTANCE_DEFAULT);
            phone(app).notify(DONE, base(app, READY).setContentTitle(ready).setContentText(text).setAutoCancel(true).build());
        });
    }

    /** The app is on the screen again. */
    static void seen(Context app) {
        phone(app).cancel(DONE);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int id) {
        running = this;
        channel(this, PROGRESS, R.string.channel_progress, NotificationManager.IMPORTANCE_LOW);
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.VANILLA_ICE_CREAM) startForeground(WORKING, message(), ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROCESSING);
            else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) startForeground(WORKING, message(), ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC);
            else startForeground(WORKING, message());
            keepOn();
        } catch (RuntimeException e) {
            stopSelf(); // left the screen meanwhile, or the six hours a day that Android gives for this are used up
        }
        return START_NOT_STICKY;
    }

    /** Android 15 and later: the six hours are over. An app that does not stop now is closed. */
    @Override
    public void onTimeout(int id, int type) {
        stopSelf();
    }

    /** Swiped away in the list of recent apps: the page is gone, and the export with it. */
    @Override
    public void onTaskRemoved(Intent intent) {
        stopSelf();
    }

    @Override
    public void onDestroy() {
        if (running == this) running = null;
        MAIN.removeCallbacks(giveUp);
        if (lock != null && lock.isHeld()) lock.release();
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    /** The processor stays awake with the screen off, for as long as there is news. */
    private void keepOn() {
        if (lock == null) {
            lock = ((PowerManager) getSystemService(Context.POWER_SERVICE)).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "Kathrika:export");
            lock.setReferenceCounted(false);
        }
        lock.acquire(SILENCE);
        MAIN.removeCallbacks(giveUp);
        MAIN.postDelayed(giveUp, SILENCE);
    }

    private Notification message() {
        return base(this, PROGRESS)
            .setContentTitle(title)
            .setContentText(text)
            .setSubText(percent < 0 ? null : percent + "%")
            .setProgress(100, Math.max(0, percent), percent < 0)
            .setCategory(NotificationCompat.CATEGORY_PROGRESS)
            .setOngoing(true)
            .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE) // since version 12 Android would wait up to ten seconds with it, and whoever leaves the app looks for it at once
            .setOnlyAlertOnce(true)
            .setShowWhen(false)
            .build();
    }

    private static NotificationCompat.Builder base(Context app, String channel) {
        Intent open = new Intent(app, MainActivity.class).setAction(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return new NotificationCompat.Builder(app, channel)
            .setSmallIcon(R.drawable.ic_message)
            .setColor(app.getColor(R.color.vermilion))
            .setContentIntent(PendingIntent.getActivity(app, 0, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
    }

    private static void channel(Context app, String id, int name, int importance) {
        phone(app).createNotificationChannel(new NotificationChannel(id, app.getString(name), importance));
    }

    private static NotificationManager phone(Context app) {
        return (NotificationManager) app.getSystemService(Context.NOTIFICATION_SERVICE);
    }
}
