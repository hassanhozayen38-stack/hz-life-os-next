package io.github.hassanhozayen38_stack.hzlifeos;

import android.Manifest;
import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import org.json.JSONArray;
import org.json.JSONObject;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.Map;

public final class Reminders extends BroadcastReceiver {
    private static final String FIRE = "hz.reminder.fire";
    private static final String SNOOZE = "hz.reminder.snooze";
    private static final String LEGACY_CHANNEL = "hz-reminders";
    static final String CHANNEL = "hz-reminders-v2";
    private static final int FLAGS = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
    private static final long FIRED_RETENTION_MS = 48L * 60 * 60 * 1000;

    static void channel(Context context) {
        var notifications = context.getSystemService(NotificationManager.class);
        if (notifications == null) return;
        try { notifications.deleteNotificationChannel(LEGACY_CHANNEL); } catch (Exception ignored) {}
        var channel = new NotificationChannel(CHANNEL, "تذكيرات HZ Life OS", NotificationManager.IMPORTANCE_HIGH);
        channel.setDescription("تنبيهات المهام والعادات والأقساط والمواعيد");
        channel.enableVibration(true);
        channel.setShowBadge(true);
        channel.setLockscreenVisibility(Notification.VISIBILITY_PRIVATE);
        notifications.createNotificationChannel(channel);
    }

    static boolean isEnabled(Context context) {
        channel(context);
        if (Build.VERSION.SDK_INT >= 33 &&
            context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            return false;
        }
        var manager = context.getSystemService(NotificationManager.class);
        if (manager == null) return false;
        var channel = manager.getNotificationChannel(CHANNEL);
        return manager.areNotificationsEnabled() && channel != null && channel.getImportance() != NotificationManager.IMPORTANCE_NONE;
    }

    static void test(Context context) {
        var manager = context.getSystemService(NotificationManager.class);
        if (manager == null || !isEnabled(context)) throw new IllegalStateException("اسمح بتذكيرات التطبيق من إعدادات الجهاز");
        Intent open = new Intent(context, MainActivity.class)
            .setAction("hz.reminder.test")
            .setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent target = PendingIntent.getActivity(context, 7001, open, FLAGS);
        manager.notify("hz-test", 0, new Notification.Builder(context, CHANNEL)
            .setSmallIcon(R.drawable.hz_notification_icon)
            .setContentTitle("إشعار تجريبي من HZ Life OS")
            .setContentText("تنبيهات التطبيق شغّالة على نظام Android")
            .setCategory(Notification.CATEGORY_REMINDER)
            .setVisibility(Notification.VISIBILITY_PRIVATE)
            .setShowWhen(true)
            .setWhen(System.currentTimeMillis())
            .setContentIntent(target)
            .setAutoCancel(true)
            .build());
    }

    static void notifyFocusEnded(Context context, String scope, String endedMode) {
        if (!isEnabled(context)) return;
        var manager = context.getSystemService(NotificationManager.class);
        if (manager == null) return;
        String title = "focus".equals(endedMode) ? "انتهت جلسة التركيز" : "انتهت مدة الراحة";
        Intent open = new Intent(context, MainActivity.class)
            .setAction("hz.focus.done")
            .setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP)
            .putExtra("app", "focus")
            .putExtra("scope", scope);
        PendingIntent target = PendingIntent.getActivity(context, 7002, open, FLAGS);
        manager.notify("hz-focus-done", 0, new Notification.Builder(context, CHANNEL)
            .setSmallIcon(R.drawable.hz_notification_icon)
            .setContentTitle(title)
            .setContentText("HZ Life OS")
            .setCategory(Notification.CATEGORY_ALARM)
            .setVisibility(Notification.VISIBILITY_PRIVATE)
            .setShowWhen(true)
            .setWhen(System.currentTimeMillis())
            .setContentIntent(target)
            .setAutoCancel(true)
            .build());
    }

    private static Map<String, JSONObject> entries(JSONArray items) throws Exception {
        Map<String, JSONObject> result = new LinkedHashMap<>();
        for (int i = 0; i < items.length(); i++) {
            JSONObject entry = items.getJSONObject(i);
            result.put(entry.getString("id"), entry);
        }
        return result;
    }

    private static String firedKey(String scope, String id, long at) {
        return scope + "|" + id + "@" + at;
    }

    private static JSONObject loadFired(SharedPreferences prefs, long now) {
        JSONObject clean = new JSONObject();
        try {
            JSONObject raw = new JSONObject(prefs.getString("fired_alarms", "{}"));
            Iterator<String> keys = raw.keys();
            while (keys.hasNext()) {
                String key = keys.next();
                long when = raw.optLong(key, 0L);
                if (when > 0L && now - when < FIRED_RETENTION_MS) clean.put(key, when);
            }
        } catch (Exception ignored) {}
        return clean;
    }

    private static void markFired(SharedPreferences prefs, String scope, String id, long at, long now) {
        try {
            JSONObject fired = loadFired(prefs, now);
            fired.put(firedKey(scope, id, at), now);
            prefs.edit().putString("fired_alarms", fired.toString()).apply();
        } catch (Exception ignored) {}
    }

    static boolean exactAllowed(Context context) {
        AlarmManager alarms = context.getSystemService(AlarmManager.class);
        return Build.VERSION.SDK_INT < 31 || (alarms != null && alarms.canScheduleExactAlarms());
    }

    private static long currentVersionCode(Context context) {
        try {
            var info = context.getPackageManager().getPackageInfo(context.getPackageName(), 0);
            return Build.VERSION.SDK_INT >= 28 ? info.getLongVersionCode() : info.versionCode;
        } catch (Exception ignored) {
            return 0L;
        }
    }

    static synchronized void rescheduleAll(Context context) {
        channel(context);
        var prefs = context.getSharedPreferences("hz_system", 0);
        try {
            String active = prefs.getString("active", "local");
            Map<String, JSONObject> items = entries(new JSONArray(prefs.getString("alarms", "[]")));
            long now = System.currentTimeMillis();
            JSONObject fired = loadFired(prefs, now);
            for (JSONObject item : items.values()) {
                long at = item.optLong("at");
                if (!fired.has(firedKey(active, item.optString("id"), at))) {
                    schedule(context, item, active, at);
                }
            }
            prefs.edit()
                .putBoolean("reminders_exact", exactAllowed(context))
                .putLong("reminders_version", currentVersionCode(context))
                .apply();
        } catch (Exception error) {
            android.util.Log.w("HZReminders", "Could not reschedule alarms", error);
        }
    }

    static synchronized void recheckAlarmAccess(Context context) {
        var prefs = context.getSharedPreferences("hz_system", 0);
        boolean exact = exactAllowed(context);
        long version = currentVersionCode(context);
        if (prefs.contains("reminders_exact")
            && prefs.getBoolean("reminders_exact", false) == exact
            && prefs.getLong("reminders_version", -1L) == version) {
            return;
        }
        rescheduleAll(context);
    }

    static synchronized void update(Context context, String scope, JSONArray nextItems) throws Exception {
        channel(context);
        var prefs = context.getSharedPreferences("hz_system", 0);
        String active = prefs.getString("active", "local");
        Map<String, JSONObject> previous = entries(new JSONArray(prefs.getString("alarms", "[]")));
        Map<String, JSONObject> next = entries(nextItems);
        for (var old : previous.entrySet()) {
            JSONObject fresh = next.get(old.getKey());
            if (!active.equals(scope) || fresh == null || fresh.optLong("at") != old.getValue().optLong("at")) {
                cancel(context, old.getKey(), active);
            }
        }
        long now = System.currentTimeMillis();
        JSONObject fired = loadFired(prefs, now);
        prefs.edit()
            .putString("active", scope)
            .putString("alarms", nextItems.toString())
            .putString("fired_alarms", fired.toString())
            .putBoolean("reminders_exact", exactAllowed(context))
            .putLong("reminders_version", currentVersionCode(context))
            .apply();
        for (var entry : next.entrySet()) {
            long at = entry.getValue().getLong("at");
            if (!fired.has(firedKey(scope, entry.getKey(), at))) {
                schedule(context, entry.getValue(), scope, at);
            }
        }
    }

    private static PendingIntent pending(Context context, String action, String id, String scope, long scheduledAt) {
        Intent command = new Intent(context, Reminders.class)
            .setAction(action)
            .setData(Uri.parse("hz-alarm://" + Uri.encode(scope) + "/" + Uri.encode(id)))
            .putExtra("scope", scope)
            .putExtra("id", id)
            .putExtra("scheduledAt", scheduledAt);
        int requestCode = (scope + "|" + action + "|" + id).hashCode();
        return PendingIntent.getBroadcast(context, requestCode, command, FLAGS);
    }

    private static void schedule(Context context, JSONObject reminder, String scope, long at) {
        long now = System.currentTimeMillis();
        String app = reminder.optString("app");
        long grace = ("tasks".equals(app) || "finances".equals(app)) ? 15 * 60_000L : 60_000L;
        if (at < now - grace) return;
        AlarmManager alarms = context.getSystemService(AlarmManager.class);
        if (alarms == null) return;
        PendingIntent fire = pending(context, FIRE, reminder.optString("id"), scope, at);
        long triggerAt = Math.max(now + 1000L, at);
        if (exactAllowed(context)) {
            try {
                alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, fire);
                return;
            } catch (SecurityException permissionChanged) { /* Fall back to an inexact alarm. */ }
        }
        alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, fire);
    }

    private static void cancel(Context context, String id, String scope) {
        AlarmManager alarms = context.getSystemService(AlarmManager.class);
        if (alarms != null) alarms.cancel(pending(context, FIRE, id, scope, 0L));
        NotificationManager notifications = context.getSystemService(NotificationManager.class);
        if (notifications != null) notifications.cancel(id, 0);
    }

    @Override public void onReceive(Context context, Intent command) {
        try {
            var prefs = context.getSharedPreferences("hz_system", 0);
            String active = prefs.getString("active", "local");
            Map<String, JSONObject> items = entries(new JSONArray(prefs.getString("alarms", "[]")));
            String action = command.getAction();
            if (FocusWidget.ALARM.equals(action)) {
                if (active.equals(command.getStringExtra("scope"))) FocusWidget.handle(context, active, "focus-end",
                    command.getStringExtra("token"), command.getLongExtra("deadline", 0));
                return;
            }
            if (!FIRE.equals(action) && !SNOOZE.equals(action)) {
                rescheduleAll(context);
                FocusWidget.refresh(context);
                SyncJob.requestWidgets(context);
                Widgets.refresh(context);
                return;
            }
            if (!active.equals(command.getStringExtra("scope"))) return;
            String id = command.getStringExtra("id");
            JSONObject item = items.get(id);
            if (item == null) return;
            if (SNOOZE.equals(action)) {
                var manager = context.getSystemService(NotificationManager.class);
                if (manager != null) manager.cancel(id, 0);
                schedule(context, item, active, System.currentTimeMillis() + 10 * 60_000L);
                return;
            }
            if ("focus".equals(item.optString("app"))) {
                FocusWidget.handle(context, active, "focus-end", FocusWidget.state(context, Widgets.summary(context, "focus")).token(), item.getLong("at"));
                return;
            }
            if (!isEnabled(context)) return;
            long now = System.currentTimeMillis();
            long scheduledAt = command.getLongExtra("scheduledAt", item.optLong("at"));
            markFired(prefs, active, id, scheduledAt, now);
            Intent open = new Intent(context, MainActivity.class)
                .setData(Uri.parse("hz-reminder://" + Uri.encode(id)))
                .setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP)
                .putExtra("app", item.optString("app"))
                .putExtra("item", item.optString("item"))
                .putExtra("scope", active);
            int openCode = ("open|" + active + "|" + id).hashCode();
            PendingIntent target = PendingIntent.getActivity(context, openCode, open, FLAGS);
            Notification notification = new Notification.Builder(context, CHANNEL)
                .setSmallIcon(R.drawable.hz_notification_icon)
                .setContentTitle(item.optString("title"))
                .setContentText("HZ Life OS")
                .setCategory(Notification.CATEGORY_REMINDER)
                .setContentIntent(target)
                .setAutoCancel(true)
                .setShowWhen(true)
                .setWhen(now)
                .setVisibility(Notification.VISIBILITY_PRIVATE)
                .addAction(new Notification.Action.Builder(null, "بعد 10 د", pending(context, SNOOZE, id, active, scheduledAt)).build())
                .build();
            var manager = context.getSystemService(NotificationManager.class);
            if (manager != null) manager.notify(id, 0, notification);
        } catch (Exception error) {
            android.util.Log.w("HZReminders", "Could not update alarm", error);
        }
    }
}
