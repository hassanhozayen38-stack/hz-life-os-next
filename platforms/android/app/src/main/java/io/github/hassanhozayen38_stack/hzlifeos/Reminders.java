package io.github.hassanhozayen38_stack.hzlifeos;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import org.json.JSONArray;
import org.json.JSONObject;
import java.util.LinkedHashMap;
import java.util.Map;

public final class Reminders extends BroadcastReceiver {
    private static final String FIRE = "hz.reminder.fire";
    private static final String SNOOZE = "hz.reminder.snooze";
    static final String CHANNEL = "hz-reminders";
    private static final int FLAGS = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;

    static void channel(Context context) {
        var notifications = context.getSystemService(NotificationManager.class);
        var channel = new NotificationChannel(CHANNEL, "تذكيرات HZ Life OS", NotificationManager.IMPORTANCE_DEFAULT);
        channel.setLockscreenVisibility(Notification.VISIBILITY_PRIVATE);
        notifications.createNotificationChannel(channel);
    }

    static boolean isEnabled(Context context) {
        channel(context);
        var manager = context.getSystemService(NotificationManager.class);
        var channel = manager.getNotificationChannel(CHANNEL);
        return manager.areNotificationsEnabled() && channel != null && channel.getImportance() != NotificationManager.IMPORTANCE_NONE;
    }

    static void test(Context context) {
        var manager = context.getSystemService(NotificationManager.class);
        if (!isEnabled(context)) throw new IllegalStateException("اسمح بتذكيرات التطبيق من إعدادات الجهاز");
        manager.notify("hz-test", 0, new Notification.Builder(context, CHANNEL).setSmallIcon(R.drawable.hz_logo)
            .setContentTitle("إشعار تجريبي من HZ Life OS").setContentText("تنبيهات التطبيق شغّالة على الجهاز")
            .setAutoCancel(true).build());
    }

    private static Map<String, JSONObject> entries(JSONArray items) throws Exception {
        Map<String, JSONObject> result = new LinkedHashMap<>();
        for (int i = 0; i < items.length(); i++) {
            JSONObject entry = items.getJSONObject(i);
            result.put(entry.getString("id"), entry);
        }
        return result;
    }

    static boolean exactAllowed(Context context) {
        return Build.VERSION.SDK_INT < 31 || context.getSystemService(AlarmManager.class).canScheduleExactAlarms();
    }

    static synchronized void recheckAlarmAccess(Context context) {
        var prefs = context.getSharedPreferences("hz_system", 0);
        boolean exact = exactAllowed(context);
        if (prefs.contains("reminders_exact") && prefs.getBoolean("reminders_exact", false) == exact) return;
        try {
            var active = prefs.getString("active", "local");
            var items = entries(new JSONArray(prefs.getString("alarms", "[]")));
            long now = System.currentTimeMillis();
            for (JSONObject item : items.values()) {
                if (item.optLong("at") > now) schedule(context, item, active, item.optLong("at"));
            }
            prefs.edit().putBoolean("reminders_exact", exact).apply();
        } catch (Exception error) { android.util.Log.w("HZReminders", "Could not restore alarms after permission changed", error); }
    }

    static synchronized void update(Context context, String scope, JSONArray nextItems) throws Exception {
        recheckAlarmAccess(context);
        var prefs = context.getSharedPreferences("hz_system", 0);
        String active = prefs.getString("active", "local");
        Map<String, JSONObject> previous = entries(new JSONArray(prefs.getString("alarms", "[]")));
        Map<String, JSONObject> next = entries(nextItems);
        for (var old : previous.entrySet()) {
            JSONObject fresh = next.get(old.getKey());
            if (!active.equals(scope) || fresh == null || fresh.optLong("at") != old.getValue().optLong("at")) cancel(context, old.getKey(), active);
        }
        prefs.edit().putString("active", scope).putString("alarms", nextItems.toString()).apply();
        for (var entry : next.entrySet()) {
            JSONObject prior = previous.get(entry.getKey());
            if (!active.equals(scope) || prior == null || prior.optLong("at") != entry.getValue().optLong("at")) {
                schedule(context, entry.getValue(), scope, entry.getValue().getLong("at"));
            }
        }
    }

    private static PendingIntent pending(Context context, String action, String id, String scope) {
        Intent command = new Intent(context, Reminders.class).setAction(action)
            .setData(Uri.parse("hz-alarm://" + Uri.encode(scope) + "/" + Uri.encode(id)))
            .putExtra("scope", scope).putExtra("id", id);
        return PendingIntent.getBroadcast(context, 0, command, FLAGS);
    }

    private static void schedule(Context context, JSONObject reminder, String scope, long at) {
        if (at < System.currentTimeMillis() - 60_000) return;
        AlarmManager alarms = context.getSystemService(AlarmManager.class);
        PendingIntent fire = pending(context, FIRE, reminder.optString("id"), scope);
        if (exactAllowed(context)) {
            try {
                alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, fire);
                return;
            } catch (SecurityException permissionChanged) { /* Fall back to an inexact alarm. */ }
        }
        alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, fire);
    }

    private static void cancel(Context context, String id, String scope) {
        context.getSystemService(AlarmManager.class).cancel(pending(context, FIRE, id, scope));
        context.getSystemService(NotificationManager.class).cancel(id, 0);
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
                for (JSONObject reminder : items.values()) schedule(context, reminder, active, reminder.optLong("at"));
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
                context.getSystemService(NotificationManager.class).cancel(id, 0);
                schedule(context, item, active, System.currentTimeMillis() + 10 * 60_000);
                return;
            }
            if ("focus".equals(item.optString("app"))) {
                FocusWidget.handle(context, active, "focus-end", FocusWidget.state(context, Widgets.summary(context, "focus")).token(), item.getLong("at"));
                return;
            }
            if (!isEnabled(context)) return;
            Intent open = new Intent(context, MainActivity.class)
                .setData(Uri.parse("hz-reminder://" + Uri.encode(id)))
                .putExtra("app", item.optString("app")).putExtra("item", item.optString("item")).putExtra("scope", active);
            PendingIntent target = PendingIntent.getActivity(context, 0, open, FLAGS);
            Notification notification = new Notification.Builder(context, CHANNEL)
                .setSmallIcon(R.drawable.hz_logo).setContentTitle(item.optString("title"))
                .setContentText("HZ Life OS").setContentIntent(target).setAutoCancel(true)
                .setVisibility(Notification.VISIBILITY_PRIVATE)
                .addAction(new Notification.Action.Builder(null, "بعد 10 د", pending(context, SNOOZE, id, active)).build())
                .build();
            context.getSystemService(NotificationManager.class).notify(id, 0, notification);
        } catch (Exception error) { android.util.Log.w("HZReminders", "Could not update alarm", error); }
    }
}
