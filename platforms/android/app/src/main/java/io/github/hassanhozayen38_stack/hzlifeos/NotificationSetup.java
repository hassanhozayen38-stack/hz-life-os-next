package io.github.hassanhozayen38_stack.hzlifeos;

import android.Manifest;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;
import org.json.JSONObject;

final class NotificationSetup {
    static JSONObject status(Context context) throws Exception {
        return new JSONObject()
            .put("enabled", Reminders.isEnabled(context))
            .put("exact", Reminders.exactAllowed(context))
            .put("unrestricted", context.getSystemService(PowerManager.class).isIgnoringBatteryOptimizations(context.getPackageName()));
    }

    static void requestPermissionIfNeeded(MainActivity activity) {
        if (Build.VERSION.SDK_INT < 33) return;
        if (activity.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED) return;
        var prefs = activity.getPreferences(0);
        if (prefs.getBoolean("notification-permission-requested", false)) return;
        prefs.edit().putBoolean("notification-permission-requested", true).apply();
        activity.requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 103);
    }

    static void open(MainActivity activity, String step) {
        if ("notifications".equals(step) && Build.VERSION.SDK_INT >= 33 &&
            activity.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            var prefs = activity.getPreferences(0);
            boolean requestedBefore = prefs.getBoolean("notification-permission-requested", false);
            if (!requestedBefore || activity.shouldShowRequestPermissionRationale(Manifest.permission.POST_NOTIFICATIONS)) {
                prefs.edit().putBoolean("notification-permission-requested", true).apply();
                activity.requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 103);
                return;
            }
        }
        open((Context)activity, step);
    }

    static void open(Context context, String step) {
        var app = Uri.parse("package:" + context.getPackageName());
        Intent intent = switch (step) {
            case "alarms" -> Build.VERSION.SDK_INT >= 31 ? new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, app)
                : new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, app);
            case "battery" -> new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
            case "app" -> new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, app);
            default -> {
                boolean appEnabled = context.getSystemService(NotificationManager.class).areNotificationsEnabled();
                Intent settings = new Intent(appEnabled ? Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS : Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                    .putExtra(Settings.EXTRA_APP_PACKAGE, context.getPackageName());
                if (appEnabled) {
                    Reminders.channel(context);
                    settings.putExtra(Settings.EXTRA_CHANNEL_ID, Reminders.CHANNEL);
                }
                yield settings;
            }
        };
        try { context.startActivity(intent); }
        catch (android.content.ActivityNotFoundException missing) { context.startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, app)); }
    }
}
