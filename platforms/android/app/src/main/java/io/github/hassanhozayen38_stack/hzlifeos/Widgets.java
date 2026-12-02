package io.github.hassanhozayen38_stack.hzlifeos;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.View;
import android.widget.RemoteViews;
import android.widget.Toast;
import org.json.JSONArray;
import org.json.JSONObject;
import java.time.LocalDate;
import java.util.HashSet;

public abstract class Widgets extends AppWidgetProvider {
    private static final String PERFORM = "hz.widget.PERFORM";
    private final String key;
    protected Widgets(String key) { this.key = key; }

    public static final class Home extends Widgets { public Home() { super("home"); } }
    public static final class Tasks extends Widgets { public Tasks() { super("tasks"); } }
    public static final class Calendar extends Widgets { public Calendar() { super("calendar"); } }
    public static final class Habits extends Widgets { public Habits() { super("habits"); } }
    public static final class Library extends Widgets { public Library() { super("library"); } }
    public static final class Para extends Widgets { public Para() { super("para"); } }
    public static final class Focus extends Widgets { public Focus() { super("focus"); } }
    public static final class Knowledge extends Widgets { public Knowledge() { super("knowledge"); } }
    public static final class Finances extends Widgets { public Finances() { super("finances"); } }
    public static final class Relationships extends Widgets { public Relationships() { super("relationships"); } }
    public static final class Journal extends Widgets { public Journal() { super("journal"); } }
    public static final class Settings extends Widgets { public Settings() { super("settings"); } }

    private static Widgets[] all() {
        return new Widgets[]{new Home(), new Tasks(), new Calendar(), new Habits(), new Library(), new Para(), new Focus(),
            new Knowledge(), new Finances(), new Relationships(), new Journal(), new Settings()};
    }

    static void refresh(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        for (Widgets widget : all()) widget.onUpdate(context, manager, manager.getAppWidgetIds(new ComponentName(context, widget.getClass())));
    }

    static JSONObject summary(Context context, String key) {
        var prefs = context.getSharedPreferences("hz_system", 0);
        try {
            JSONArray items = new JSONArray(prefs.getString("widgets", "[]"));
            for (int i = 0; i < items.length(); i++) {
                JSONObject summary = items.getJSONObject(i);
                if (key.equals(summary.optString("id"))) return summary;
            }
        } catch (Exception ignored) {}
        return new JSONObject();
    }

    static JSONArray rows(Context context, String key) {
        var result = new JSONArray();
        var summary = summary(context, key);
        if (!LocalDate.now().toString().equals(summary.optString("date"))) return result;
        var raw = summary.optJSONArray("rows");
        if (raw == null) return result;
        try {
            var pending = WidgetQueue.pending(context, WidgetQueue.scope(context));
            var names = new HashSet<String>();
            for (int i = 0; i < pending.length(); i++) {
                var command = pending.getJSONObject(i);
                if (key.equals(command.optString("kind"))) names.add(command.getString("item"));
            }
            for (int i = 0; i < raw.length(); i++) {
                var row = raw.getJSONObject(i);
                if (names.contains(row.optString("id"))) {
                    if (key.equals("habits")) row.put("done", true); else continue;
                }
                result.put(row);
            }
        } catch (Exception ignored) {}
        return result;
    }

    static boolean light(Context context) {
        return "light".equals(context.getSharedPreferences("hz_system", 0).getString("theme", "dark"));
    }

    private static boolean list(String which) {
        return which.equals("tasks") || which.equals("calendar") || which.equals("habits") || which.equals("relationships");
    }

    private static String emptyLabel(String key) {
        return switch (key) {
            case "tasks" -> "كل مهام اليوم مكتملة";
            case "habits" -> "مفيش عادات نشطة";
            case "relationships" -> "مفيش متابعات اليوم";
            default -> "مفيش أحداث اليوم";
        };
    }

    @Override public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager, int id, Bundle options) {
        onUpdate(context, manager, new int[]{id});
    }

    @Override public void onReceive(Context context, Intent intent) {
        if (!PERFORM.equals(intent.getAction())) { super.onReceive(context, intent); return; }
        String scope = WidgetQueue.scope(context);
        Uri uri = intent.getData();
        if (uri == null || !scope.equals(uri.getQueryParameter("scope")) || !key.equals(uri.getHost())) return;
        try {
            String item = intent.getStringExtra("item");
            if (key.equals("focus")) {
                String kind = uri.getQueryParameter("control");
                long deadline = summary(context, key).optLong("endsAt");
                if ("focus".equals(kind)) {
                    if (deadline > System.currentTimeMillis()) return;
                    item = "start";
                } else if (("focus-pause".equals(kind) || "focus-skip".equals(kind)) && deadline > System.currentTimeMillis()) {
                    WidgetQueue.enqueue(context, scope, kind, Long.toString(deadline), null);
                    refresh(context);
                    return;
                } else return;
            } else if (list(key) && !key.equals("calendar")) {
                JSONArray available = rows(context, key);
                boolean found = false;
                for (int i = 0; i < available.length(); i++) {
                    JSONObject candidate = available.getJSONObject(i);
                    if (candidate.optString("id").equals(item) && !candidate.optBoolean("done")) { found = true; break; }
                }
                if (!found) return;
            } else return;
            if (WidgetQueue.enqueue(context, scope, key, item, null)) refresh(context);
        } catch (Exception ignored) { Toast.makeText(context, "تعذّر تسجيل الإجراء", Toast.LENGTH_SHORT).show(); }
    }

    private PendingIntent command(Context context, String scope, int id, boolean collection) {
        return action(context, scope, getClass(), key, id, collection, "focus");
    }

    static PendingIntent action(Context context, String scope, Class<? extends Widgets> receiver, String key, int id, boolean collection, String control) {
        var intent = new Intent(context, receiver).setAction(PERFORM)
            .setData(new Uri.Builder().scheme("hz-widget-action").authority(key).appendPath(Integer.toString(id))
                .appendQueryParameter("scope", scope).appendQueryParameter("control", control).build());
        return PendingIntent.getBroadcast(context, id, intent, PendingIntent.FLAG_UPDATE_CURRENT
            | (collection ? PendingIntent.FLAG_MUTABLE : PendingIntent.FLAG_IMMUTABLE));
    }

    private static PendingIntent screen(Context context, int id, String scope, String app, String item, boolean dialog) {
        var intent = new Intent(context, dialog ? WidgetPanel.class : MainActivity.class)
            .setData(new Uri.Builder().scheme("hz-widget").authority(app).appendPath(Integer.toString(id)).appendPath(item).build())
            .putExtra("scope", scope).putExtra("app", app).putExtra("item", item);
        return PendingIntent.getActivity(context, id, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static RemoteViews row(Context context, String key, JSONObject item, boolean light) {
        RemoteViews row = new RemoteViews(context.getPackageName(), R.layout.hz_widget_row);
        row.setTextColor(R.id.widget_row_label, light ? 0xff17233b : 0xffe2e8f0);
        var done = item.optBoolean("done");
        int hue = switch (key) { case "habits" -> 0xff10b981; case "relationships" -> 0xffec4899; case "calendar" -> 0xff6366f1; default -> 0xff38bdf8; };
        try { hue = Color.parseColor(item.optString("color")); } catch (IllegalArgumentException missing) {}
        row.setInt(R.id.widget_row_stripe, "setBackgroundColor", hue | 0xff000000);
        int tint = light ? mix(0xfff8fafc, hue, 0.11f) : mix(0xff111827, hue, done ? 0.27f : 0.15f);
        row.setInt(R.id.widget_row, "setBackgroundColor", tint);
        row.setTextColor(R.id.widget_row_action, done ? (light ? 0xff167b48 : 0xff6ee7b7) : (light ? 0xff185d95 : 0xff93c5fd));
        row.setTextViewText(R.id.widget_row_label, item.optString("title"));
        row.setViewVisibility(R.id.widget_habit_check, key.equals("habits") ? View.VISIBLE : View.GONE);
        row.setViewVisibility(R.id.widget_row_action, key.equals("habits") ? View.GONE : View.VISIBLE);
        if (key.equals("habits")) {
            row.setTextColor(R.id.widget_habit_open, light ? mix(hue, 0xff142317, .38f) : mix(hue, 0xffffffff, .40f));
            row.setDisplayedChild(R.id.widget_habit_check, done ? 1 : 0);
            row.setContentDescription(R.id.widget_habit_check, done ? "العادة مكتملة" : "إكمال العادة");
        }
        row.setTextViewText(R.id.widget_row_action, key.equals("calendar") ? item.optString("detail")
            : done ? "✓ تم" : key.equals("relationships") ? "تواصلت" : key.equals("habits") ? "✓" : "تم ✓");
        if (!key.equals("calendar") && !done) row.setOnClickFillInIntent(R.id.widget_row, new Intent().putExtra("item", item.optString("id")));
        return row;
    }

    @Override public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        if (ids.length == 0) return;
        var summary = summary(context, key);
        var items = rows(context, key);
        if (summary.has("date") && !LocalDate.now().toString().equals(summary.optString("date"))) SyncJob.requestWidgets(context);
        String scope = WidgetQueue.scope(context);
        String label;
        try { label = context.getPackageManager().getReceiverInfo(new ComponentName(context, getClass()), 0).loadLabel(context.getPackageManager()).toString(); }
        catch (Exception ignored) { label = "HZ Life OS"; }
        boolean light = light(context);
        int accent = light ? 0xff0369a1 : 0xff7dd3fc;
        for (int id : ids) {
            RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.hz_widget);
            views.setInt(R.id.widget_root, "setBackgroundResource", light ? R.drawable.widget_light : R.drawable.widget_dark);
            int featureColor = 0xff38bdf8;
            try { featureColor = Color.parseColor(summary.optString("accent", "#38BDF8")); } catch (IllegalArgumentException ignored) {}
            views.setImageViewBitmap(R.id.widget_theme, surface(featureColor, light));
            int symbol = context.getResources().getIdentifier("widget_" + key, "drawable", context.getPackageName());
            if (symbol != 0) views.setImageViewResource(R.id.widget_icon, symbol);
            try { views.setInt(R.id.widget_icon, "setColorFilter", Color.parseColor(summary.optString("accent", "#38BDF8"))); } catch (IllegalArgumentException ignored) {}
            Bundle size = manager.getAppWidgetOptions(id);
            int width = size.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH);
            int height = size.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT);
            boolean narrow = width > 0 && width < 105;
            boolean compact = height > 0 && height < 65;
            if (narrow || compact) {
                float density = context.getResources().getDisplayMetrics().density;
                int horizontal = Math.round(density * (narrow ? 5 : 10));
                int vertical = Math.round(density * (compact ? 3 : 7));
                views.setViewPadding(R.id.widget_content, horizontal, vertical, horizontal, vertical);
            }
            views.setViewVisibility(R.id.widget_icon, narrow ? View.GONE : View.VISIBLE);
            views.setTextViewTextSize(R.id.widget_name, android.util.TypedValue.COMPLEX_UNIT_SP, narrow ? 11 : 13);
            views.setTextViewText(R.id.widget_name, summary.optString("label", label));
            String detail = list(key) ? emptyLabel(key) : summary.optString("detail", "افتح التطبيق");
            if (key.equals("knowledge") && items.length() == 0 && summary.has("date")) detail = "✓ خلّصت مراجعات اليوم";
            String balance = key.equals("finances") ? WidgetBalance.display(context, scope) : null;
            views.setTextViewText(R.id.widget_detail, balance == null ? detail : balance);
            views.setTextColor(R.id.widget_name, light ? 0xff0f172a : 0xfff1f5f9);
            views.setTextColor(R.id.widget_detail, light ? 0xff475569 : 0xffcbd5e1);

            boolean collection = list(key) && items.length() > 0;
            views.setViewVisibility(R.id.widget_rows, collection ? View.VISIBLE : View.GONE);
            boolean inlineCollection = collection && Build.VERSION.SDK_INT >= 31 && items.length() <= 40;
            if (collection) {
                if (inlineCollection) {
                    var builder = new RemoteViews.RemoteCollectionItems.Builder().setHasStableIds(false).setViewTypeCount(1);
                    for (int index = 0; index < items.length(); index++) builder.addItem(index, row(context, key, items.optJSONObject(index), light));
                    views.setRemoteAdapter(R.id.widget_rows, builder.build());
                } else {
                    var adapter = new Intent(context, WidgetRows.class).setData(Uri.parse("hz-widget-rows://" + key + "/" + id)).putExtra("key", key);
                    views.setRemoteAdapter(R.id.widget_rows, adapter);
                }
                if (!key.equals("calendar")) views.setPendingIntentTemplate(R.id.widget_rows, command(context, scope, id, true));
            }

            boolean panel = key.equals("knowledge") || key.equals("finances");
            String item = summary.optString("item", "");
            var open = screen(context, id, scope, key, panel ? "view" : item, panel);
            views.setOnClickPendingIntent(R.id.widget_header, open);
            views.setOnClickPendingIntent(R.id.widget_detail, open);
            long remaining = summary.optLong("endsAt") - System.currentTimeMillis();
            boolean running = key.equals("focus") && remaining > 0;
            boolean starting = key.equals("focus") && !running && focusPending(context);
            views.setViewVisibility(R.id.widget_clock, running ? View.VISIBLE : View.GONE);
            if (running) {
                views.setTextColor(R.id.widget_clock, light ? 0xff1e3a5f : 0xffbae6fd);
                views.setChronometer(R.id.widget_clock, SystemClock.elapsedRealtime() + remaining, null, true);
            }
            boolean action = panel || key.equals("focus");
            views.setViewVisibility(R.id.widget_actions, action ? View.VISIBLE : View.GONE);
            views.setViewVisibility(R.id.widget_detail, collection || running || key.equals("focus") || key.equals("finances") && balance == null ? View.GONE : View.VISIBLE);
            if (action) {
                views.setTextColor(R.id.widget_action, accent);
                views.setTextViewText(R.id.widget_action, key.equals("focus") ? (running ? "إيقاف مؤقت" : starting ? "بيبدأ…" : "ابدأ المؤقت")
                    : key.equals("finances") ? (narrow ? "الرصيد" : "إظهار الرصيد") : items.length() > 0 ? "ابدأ المراجعة" : "عرض المراجعة");
                views.setOnClickPendingIntent(R.id.widget_action, key.equals("focus") && running ? action(context, scope, Focus.class, key, id, false, "focus-pause") : key.equals("focus") ? command(context, scope, id, false) : open);
            }
            if (key.equals("finances")) {
                views.setViewVisibility(R.id.widget_second_action, View.VISIBLE);
                views.setTextColor(R.id.widget_second_action, accent);
                views.setTextViewText(R.id.widget_second_action, narrow ? "+" : "+ معاملة");
                views.setContentDescription(R.id.widget_second_action, "إضافة معاملة");
                views.setOnClickPendingIntent(R.id.widget_second_action, screen(context, id, scope, key, "add", true));
            }
            if (key.equals("focus")) {
                views.setViewVisibility(R.id.widget_second_action, running ? View.VISIBLE : View.GONE);
                views.setTextColor(R.id.widget_second_action, accent);
                views.setTextViewText(R.id.widget_second_action, "تخطّي");
                views.setOnClickPendingIntent(R.id.widget_second_action, action(context, scope, Focus.class, key, id, false, "focus-skip"));
            }
            manager.updateAppWidget(id, views);
            if (collection && !inlineCollection) manager.notifyAppWidgetViewDataChanged(id, R.id.widget_rows);
        }
    }

    private static int mix(int base, int accent, float amount) {
        return Color.rgb(Math.round(Color.red(base) * (1 - amount) + Color.red(accent) * amount),
            Math.round(Color.green(base) * (1 - amount) + Color.green(accent) * amount),
            Math.round(Color.blue(base) * (1 - amount) + Color.blue(accent) * amount));
    }

    private static android.graphics.Bitmap surface(int accent, boolean light) {
        var bitmap = android.graphics.Bitmap.createBitmap(110, 70, android.graphics.Bitmap.Config.ARGB_8888);
        var canvas = new android.graphics.Canvas(bitmap);
        var paint = new android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG);
        int base = light ? 0xfff8fafc : 0xff101827;
        paint.setShader(new android.graphics.LinearGradient(110, 0, 12, 70, mix(base, accent, light ? .13f : .24f), base, android.graphics.Shader.TileMode.CLAMP));
        canvas.drawRoundRect(0, 0, 110, 70, 9, 9, paint);
        return bitmap;
    }

    private static boolean focusPending(Context context) {
        try {
            JSONArray queue = WidgetQueue.pending(context, WidgetQueue.scope(context));
            for (int i = 0; i < queue.length(); i++) if ("focus".equals(queue.getJSONObject(i).optString("kind"))) return true;
        } catch (Exception ignored) {}
        return false;
    }
}
