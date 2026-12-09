package io.github.hassanhozayen38_stack.hzlifeos;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.appwidget.AppWidgetManager;
import android.net.Uri;
import android.os.Build;
import android.os.SystemClock;
import android.view.View;
import android.widget.RemoteViews;
import org.json.JSONObject;
import java.util.UUID;

final class FocusWidget {
    static final String ALARM = "hz.focus.end";
    private static final String CHANNEL = "hz-focus-session";
    private static final String TAG = "hz-focus-active";
    private static final int FLAGS = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;

    static FocusClock state(Context context, JSONObject summary) {
        var data = summary.optJSONObject("focus");
        if (data == null) data = summary;
        long deadline = data.optLong("endsAt");
        var clock = new FocusClock(data.optString("token"), data.optString("mode", "focus"),
            data.optInt("secondsLeft", 25 * 60), deadline, data.optInt("round", 1),
            data.optInt("focusMinutes", 25), data.optInt("shortBreakMinutes", 5), data.optInt("longBreakMinutes", 15),
            data.optInt("roundsBeforeLongBreak", 4), data.optBoolean("autoStartNext"), data.optBoolean("notification", deadline > 0));
        try {
            var queue = WidgetQueue.pending(context, WidgetQueue.scope(context));
            for (int index = 0; index < queue.length(); index++) {
                var event = queue.getJSONObject(index);
                var patch = event.optJSONObject("focus");
                if (patch == null || !patch.optBoolean("focusControl") || !clock.token().equals(event.optString("item"))) continue;
                clock = clock.perform(event.getString("kind"), event.getLong("at"), event.getString("uid"));
            }
        } catch (Exception error) {
            android.util.Log.w("HZFocus", "Could not load queued timer controls", error);
        }
        return clock;
    }

    static void handle(Context context, String scope, String command, String token, long deadline) throws Exception {
        var clock = state(context, Widgets.summary(context, "focus"));
        long now = System.currentTimeMillis();
        if (!clock.token().equals(token) || ("focus-end".equals(command) && clock.deadline() != deadline)) return;
        String uid = UUID.randomUUID().toString();
        var next = clock.perform(command, now, uid);
        if (next == clock) return;
        var patch = new JSONObject().put("focusControl", true).put("mode", next.mode())
            .put("secondsLeft", next.seconds()).put("endsAt", next.deadline()).put("round", next.round())
            .put("notification", next.notification()).put("previousDeadline", clock.deadline());
        if (!WidgetQueue.enqueue(context, scope, command, clock.token(), patch, uid, now)) return;
        show(context, scope, next);
        if ("focus-end".equals(command)) Reminders.notifyFocusEnded(context, scope, clock.mode());
        var widgets = AppWidgetManager.getInstance(context);
        new Widgets.Focus().onUpdate(context, widgets, widgets.getAppWidgetIds(new ComponentName(context, Widgets.Focus.class)));
    }

    static void refresh(Context context) {
        String scope = WidgetQueue.scope(context);
        show(context, scope, state(context, Widgets.summary(context, "focus")));
    }

    static void clear(Context context) {
        context.getSystemService(AlarmManager.class).cancel(alarm(context, "", "", 0));
        context.getSystemService(NotificationManager.class).cancel(TAG, 0);
    }

    private static PendingIntent alarm(Context context, String scope, String token, long deadline) {
        var intent = new Intent(context, Reminders.class).setAction(ALARM)
            .putExtra("scope", scope).putExtra("token", token).putExtra("deadline", deadline);
        return PendingIntent.getBroadcast(context, 0, intent, FLAGS);
    }

    private static void show(Context context, String scope, FocusClock clock) {
        var alarms = context.getSystemService(AlarmManager.class);
        long now = System.currentTimeMillis();
        var alarm = alarm(context, scope, clock.token(), clock.deadline());
        if (clock.deadline() > 0) {
            long at = Math.max(now, clock.deadline());
            if (Build.VERSION.SDK_INT < 31 || alarms.canScheduleExactAlarms()) {
                try { alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, alarm); }
                catch (SecurityException denied) { alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, alarm); }
            } else alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, alarm);
        } else alarms.cancel(alarm);

        var manager = context.getSystemService(NotificationManager.class);
        if (!clock.notification() || !manager.areNotificationsEnabled()) {
            manager.cancel(TAG, 0);
            return;
        }
        var channel = new NotificationChannel(CHANNEL, "جلسة التركيز", NotificationManager.IMPORTANCE_LOW);
        channel.setLockscreenVisibility(Notification.VISIBILITY_PRIVATE);
        manager.createNotificationChannel(channel);
        if (manager.getNotificationChannel(CHANNEL).getImportance() == NotificationManager.IMPORTANCE_NONE) return;

        boolean light = Widgets.light(context);
        int hue = clock.accent();
        int ink = light ? WidgetGlass.mix(hue, 0xff0f172a, .72f) : WidgetGlass.mix(hue, 0xffffffff, .54f);
        boolean running = clock.deadline() > now;
        var views = new RemoteViews(context.getPackageName(), R.layout.hz_focus_notification);
        views.setImageViewBitmap(R.id.focus_notice_glass, WidgetGlass.card(hue, light, 320, 48, 12, false));
        views.setTextViewText(R.id.focus_notice_title, clock.label());
        views.setTextColor(R.id.focus_notice_title, ink);
        views.setTextColor(R.id.focus_notice_clock, ink);
        views.setTextColor(R.id.focus_notice_time, ink);
        views.setViewVisibility(R.id.focus_notice_clock, running ? View.VISIBLE : View.GONE);
        views.setViewVisibility(R.id.focus_notice_time, running ? View.GONE : View.VISIBLE);
        if (running) views.setChronometer(R.id.focus_notice_clock, SystemClock.elapsedRealtime() + clock.deadline() - now, null, true);
        else views.setTextViewText(R.id.focus_notice_time, clock.remainingText(now));
        control(context, views, scope, clock, R.id.focus_notice_toggle, running ? "focus-pause" : "focus-start",
            running ? R.drawable.focus_pause : R.drawable.focus_play, running ? "إيقاف مؤقت" : "تشغيل المؤقت", ink);
        control(context, views, scope, clock, R.id.focus_notice_skip, "focus-skip", R.drawable.focus_skip, "تخطّي المرحلة", ink);
        control(context, views, scope, clock, R.id.focus_notice_reset, "focus-reset", R.drawable.focus_reset, "إعادة ضبط المؤقت", ink);

        var open = new Intent(context, MainActivity.class).setAction("hz.focus.open").putExtra("app", "focus").putExtra("scope", scope);
        var notification = new Notification.Builder(context, CHANNEL).setSmallIcon(R.drawable.focus_status)
            .setContentTitle(clock.label()).setContentText(running ? "المؤقت شغّال" : "المؤقت متوقف")
            .setColor(hue).setOnlyAlertOnce(true).setOngoing(true).setShowWhen(false)
            .setVisibility(Notification.VISIBILITY_PRIVATE).setContentIntent(PendingIntent.getActivity(context, 0, open, FLAGS))
            .setCustomContentView(views).setCustomBigContentView(views).setStyle(new Notification.DecoratedCustomViewStyle()).build();
        manager.notify(TAG, 0, notification);
    }

    static PendingIntent command(Context context, String scope, FocusClock clock, int id, String command) {
        var intent = new Intent(context, Widgets.Focus.class).setAction(Widgets.PERFORM)
            .setData(new Uri.Builder().scheme("hz-widget-action").authority("focus").appendPath(Integer.toString(id))
                .appendQueryParameter("scope", scope).appendQueryParameter("control", command)
                .appendQueryParameter("token", clock.token()).build());
        return PendingIntent.getBroadcast(context, id, intent, FLAGS);
    }

    private static void control(Context context, RemoteViews views, String scope, FocusClock clock,
                                int id, String command, int icon, String label, int color) {
        views.setImageViewResource(id, icon);
        views.setInt(id, "setColorFilter", color);
        views.setContentDescription(id, label);
        views.setOnClickPendingIntent(id, command(context, scope, clock, id, command));
    }
}
