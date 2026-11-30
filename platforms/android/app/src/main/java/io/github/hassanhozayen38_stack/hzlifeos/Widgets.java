package io.github.hassanhozayen38_stack.hzlifeos;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.os.Bundle;
import android.graphics.Color;
import android.content.Intent;
import android.widget.RemoteViews;
import org.json.JSONArray;
import org.json.JSONObject;

public abstract class Widgets extends AppWidgetProvider {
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
    public static final class Review extends Widgets { public Review() { super("review"); } }
    public static final class Reader extends Widgets { public Reader() { super("reader"); } }
    public static final class Debts extends Widgets { public Debts() { super("debts"); } }

    private static Widgets[] all() {
        return new Widgets[]{new Home(), new Tasks(), new Calendar(), new Habits(), new Library(), new Para(), new Focus(),
          new Knowledge(), new Finances(), new Relationships(), new Journal(), new Settings(), new Review(), new Reader(), new Debts()};
    }

    static void refresh(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        for (Widgets widget : all()) widget.onUpdate(context, manager, manager.getAppWidgetIds(new ComponentName(context, widget.getClass())));
    }

    @Override public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager, int id, Bundle options) {
        onUpdate(context, manager, new int[]{id});
    }

    @Override public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        if (ids.length == 0) return;
        var prefs = context.getSharedPreferences("hz_system", 0);
        JSONObject summary = new JSONObject();
        try {
            JSONArray items = new JSONArray(prefs.getString("widgets", "[]"));
            for (int i = 0; i < items.length(); i++) if (key.equals(items.getJSONObject(i).optString("id"))) summary = items.getJSONObject(i);
        } catch (Exception ignored) {}
        String label;
        try { label = context.getPackageManager().getReceiverInfo(new ComponentName(context, getClass()), 0).loadLabel(context.getPackageManager()).toString(); }
        catch (Exception ignored) { label = "HZ Life OS"; }
        boolean light = "light".equals(prefs.getString("theme", "dark"));
        for (int id : ids) {
            RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.hz_widget);
            views.setInt(R.id.widget_root, "setBackgroundResource", light ? R.drawable.widget_light : R.drawable.widget_dark);
            int symbol = context.getResources().getIdentifier("widget_" + key, "drawable", context.getPackageName());
            if (symbol != 0) views.setImageViewResource(R.id.widget_icon, symbol);
            try { views.setInt(R.id.widget_icon, "setColorFilter", Color.parseColor(summary.optString("accent", "#38BDF8"))); } catch (IllegalArgumentException ignored) {}
            long remaining = summary.optLong("endsAt") - System.currentTimeMillis();
            boolean running = key.equals("focus") && remaining > 0;
            views.setViewVisibility(R.id.widget_detail, running ? android.view.View.GONE : android.view.View.VISIBLE);
            views.setViewVisibility(R.id.widget_clock, running ? android.view.View.VISIBLE : android.view.View.GONE);
            views.setTextColor(R.id.widget_clock, light ? Color.rgb(71, 85, 105) : Color.rgb(203, 213, 225));
            if (running) views.setChronometer(R.id.widget_clock, android.os.SystemClock.elapsedRealtime() + remaining, null, true);
            views.setTextViewText(R.id.widget_name, summary.optString("label", label));
            views.setTextViewText(R.id.widget_detail, summary.optString("detail", "افتح التطبيق"));
            views.setTextColor(R.id.widget_name, light ? Color.rgb(15, 23, 42) : Color.rgb(241, 245, 249));
            views.setTextColor(R.id.widget_detail, light ? Color.rgb(71, 85, 105) : Color.rgb(203, 213, 225));
            int width = manager.getAppWidgetOptions(id).getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH);
            views.setViewVisibility(R.id.widget_icon, width > 0 && width < 110 ? android.view.View.GONE : android.view.View.VISIBLE);
            String app = switch (key) { case "review" -> "knowledge"; case "reader" -> "library"; case "debts" -> "finances"; default -> key; };
            Intent open = new Intent(context, MainActivity.class).putExtra("app", app).putExtra("item", key);
            views.setOnClickPendingIntent(R.id.widget_root, PendingIntent.getActivity(context, id, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
            manager.updateAppWidget(id, views);
        }
    }
}
