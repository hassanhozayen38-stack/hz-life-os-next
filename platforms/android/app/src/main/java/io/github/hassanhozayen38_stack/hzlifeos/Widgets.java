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
import android.view.View;
import android.widget.RemoteViews;
import android.widget.Toast;
import org.json.JSONArray;
import org.json.JSONObject;
import java.time.LocalDate;
import java.util.HashSet;

public abstract class Widgets extends AppWidgetProvider {
    static final String PERFORM = "hz.widget.PERFORM";
    private final WidgetDesign design;
    private final String key;
    protected Widgets(WidgetDesign design) { this.design = design; this.key = design.key; }

    public static final class Tasks extends Widgets { public Tasks() { super(WidgetDesign.TASKS_LIST); } }
    public static final class TasksB extends Widgets { public TasksB() { super(WidgetDesign.TASKS_NEXT); } }
    public static final class TasksC extends Widgets { public TasksC() { super(WidgetDesign.TASKS_PLAN); } }
    public static final class Habits extends Widgets { public Habits() { super(WidgetDesign.HABITS_CARDS); } }
    public static final class HabitsB extends Widgets { public HabitsB() { super(WidgetDesign.HABITS_SINGLE); } }
    public static final class HabitsC extends Widgets { public HabitsC() { super(WidgetDesign.HABITS_WEEK); } }
    public static final class Library extends Widgets { public Library() { super(WidgetDesign.BOOKS_LAST); } }
    public static final class LibraryB extends Widgets { public LibraryB() { super(WidgetDesign.BOOKS_SHELF); } }
    public static final class LibraryC extends Widgets { public LibraryC() { super(WidgetDesign.BOOKS_PAGE); } }
    public static final class Focus extends Widgets { public Focus() { super(WidgetDesign.FOCUS_RING); } }
    public static final class FocusB extends Widgets { public FocusB() { super(WidgetDesign.FOCUS_CONTROLS); } }
    public static final class FocusC extends Widgets { public FocusC() { super(WidgetDesign.FOCUS_ROUNDS); } }
    public static final class Knowledge extends Widgets { public Knowledge() { super(WidgetDesign.REVIEW_QUESTION); } }
    public static final class KnowledgeB extends Widgets { public KnowledgeB() { super(WidgetDesign.REVIEW_LIST); } }
    public static final class KnowledgeC extends Widgets { public KnowledgeC() { super(WidgetDesign.REVIEW_QUICK); } }
    public static final class Finances extends Widgets { public Finances() { super(WidgetDesign.FINANCE_BALANCE); } }
    public static final class FinancesB extends Widgets { public FinancesB() { super(WidgetDesign.FINANCE_ADD); } }
    public static final class FinancesC extends Widgets { public FinancesC() { super(WidgetDesign.FINANCE_WALLETS); } }
    public static final class Relationships extends Widgets { public Relationships() { super(WidgetDesign.PEOPLE_LIST); } }
    public static final class RelationshipsB extends Widgets { public RelationshipsB() { super(WidgetDesign.PEOPLE_SINGLE); } }
    public static final class RelationshipsC extends Widgets { public RelationshipsC() { super(WidgetDesign.PEOPLE_GROUPS); } }
    public static final class Journal extends Widgets { public Journal() { super(WidgetDesign.JOURNAL_TODAY); } }
    public static final class JournalB extends Widgets { public JournalB() { super(WidgetDesign.JOURNAL_PROMPT); } }
    public static final class JournalC extends Widgets { public JournalC() { super(WidgetDesign.JOURNAL_WEEK); } }

    static void refresh(Context context) {
        for (var widget : new Widgets[]{
            new Tasks(), new TasksB(), new TasksC(),
            new Habits(), new HabitsB(), new HabitsC(),
            new Library(), new LibraryB(), new LibraryC(),
            new Focus(), new FocusB(), new FocusC(),
            new Knowledge(), new KnowledgeB(), new KnowledgeC(),
            new Finances(), new FinancesB(), new FinancesC(),
            new Relationships(), new RelationshipsB(), new RelationshipsC(),
            new Journal(), new JournalB(), new JournalC(),
        }) widget.refreshInstances(context);
    }

    static void refreshFocus(Context context) {
        for (var widget : new Widgets[]{new Focus(), new FocusB(), new FocusC()}) widget.refreshInstances(context);
    }

    private void refreshInstances(Context context) {
        var manager = AppWidgetManager.getInstance(context);
        onUpdate(context, manager, manager.getAppWidgetIds(new ComponentName(context, getClass())));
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
        return which.equals("tasks") || which.equals("habits") || which.equals("relationships");
    }

    static String emptyLabel(String key) {
        return switch (key) {
            case "tasks" -> "كل مهام اليوم مكتملة";
            case "habits" -> "مفيش عادات نشطة";
            case "relationships" -> "مفيش متابعات اليوم";
            default -> "مفيش عناصر لعرضها";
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
            String command = uri.getQueryParameter("control");
            if (key.equals("focus")) {
                FocusWidget.handle(context, scope, command, uri.getQueryParameter("token"), 0);
                return;
            }
            int id = Integer.parseInt(uri.getLastPathSegment());
            if ("undo".equals(command)) {
                if (WidgetQueue.undo(context, scope, key, uri.getQueryParameter("item"))) refresh(context);
                return;
            }
            var available = rows(context, key);
            if (design.browsable() && ("next".equals(command) || "previous".equals(command))) {
                if (available.length() == 0) return;
                var prefs = context.getSharedPreferences("hz_widget_choices", 0);
                int next = Math.floorMod(selectedIndex(context, id, available) + ("next".equals(command) ? 1 : -1), available.length());
                prefs.edit().putString("selected:" + id, available.getJSONObject(next).getString("id")).apply();
                onUpdate(context, AppWidgetManager.getInstance(context), new int[]{id});
                return;
            }
            if (!list(key)) return;
            String item = intent.getStringExtra("item");
            if (item == null) item = uri.getQueryParameter("item");
            for (int index = 0; index < available.length(); index++) {
                var candidate = available.getJSONObject(index);
                if (candidate.optString("id").equals(item) && !candidate.optBoolean("done")) {
                    boolean saved = key.equals("habits") ? WidgetQueue.enqueue(context, scope, key, item, null)
                        : WidgetQueue.enqueueUndoable(context, scope, key, item);
                    if (saved) refresh(context);
                    return;
                }
            }
        } catch (Exception ignored) { Toast.makeText(context, "تعذّر تسجيل الإجراء", Toast.LENGTH_SHORT).show(); }
    }

    @Override public void onDeleted(Context context, int[] ids) {
        var editor = context.getSharedPreferences("hz_widget_choices", 0).edit();
        for (int id : ids) editor.remove("selected:" + id);
        editor.apply();
        super.onDeleted(context, ids);
    }

    static int selectedIndex(Context context, int id, JSONArray items) {
        String selected = context.getSharedPreferences("hz_widget_choices", 0).getString("selected:" + id, "");
        for (int index = 0; index < items.length(); index++) {
            if (selected.equals(items.optJSONObject(index).optString("id"))) return index;
        }
        return 0;
    }

    PendingIntent action(Context context, String scope, int id, String control, String item, boolean collection) {
        var intent = new Intent(context, getClass()).setAction(PERFORM)
            .setData(new Uri.Builder().scheme("hz-widget-action").authority(key).appendPath(Integer.toString(id))
                .appendQueryParameter("scope", scope).appendQueryParameter("control", control)
                .appendQueryParameter("item", item).build());
        return PendingIntent.getBroadcast(context, id, intent, PendingIntent.FLAG_UPDATE_CURRENT
            | (collection ? PendingIntent.FLAG_MUTABLE : PendingIntent.FLAG_IMMUTABLE));
    }

    static PendingIntent screen(Context context, int id, String scope, String app, String item, boolean dialog) {
        var intent = new Intent(context, dialog ? WidgetPanel.class : MainActivity.class)
            .setFlags(dialog ? Intent.FLAG_ACTIVITY_NEW_TASK : Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP)
            .setData(new Uri.Builder().scheme("hz-widget").authority(app).appendPath(Integer.toString(id)).appendPath(item).build())
            .putExtra("scope", scope).putExtra("app", app).putExtra("item", item);
        return PendingIntent.getActivity(context, id, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static RemoteViews row(Context context, WidgetDesign design, JSONObject item, boolean light) {
        RemoteViews row = new RemoteViews(context.getPackageName(), R.layout.hz_widget_row);
        row.setTextColor(R.id.widget_row_label, light ? 0xff17233b : 0xffe2e8f0);
        String key = design.key;
        var done = item.optBoolean("done");
        int hue = key.equals("habits") ? WidgetRender.habitColor(item) : WidgetGlass.BRAND_BLUE;
        row.setInt(R.id.widget_row_stripe, "setBackgroundColor", hue | 0xff000000);
        row.setImageViewBitmap(R.id.widget_row_glass, WidgetGlass.card(done ? WidgetGlass.mix(hue, 0xff10b981, .18f) : hue, light, 170, 32, 12, true));
        row.setTextColor(R.id.widget_row_action, done ? (light ? 0xff167b48 : 0xff6ee7b7) : (light ? 0xff185d95 : 0xff93c5fd));
        row.setTextViewText(R.id.widget_row_label, item.optString("title"));
        row.setViewVisibility(R.id.widget_habit_check, key.equals("habits") ? View.VISIBLE : View.GONE);
        row.setViewVisibility(R.id.widget_row_action, key.equals("habits") ? View.GONE : View.VISIBLE);
        if (key.equals("habits")) {
            row.setTextColor(R.id.widget_habit_open, light ? WidgetGlass.mix(hue, 0xff142317, .38f) : WidgetGlass.mix(hue, 0xffffffff, .40f));
            row.setDisplayedChild(R.id.widget_habit_check, done ? 1 : 0);
            row.setContentDescription(R.id.widget_habit_check, done ? "العادة مكتملة" : "إكمال العادة");
        }
        row.setTextViewText(R.id.widget_row_action, key.equals("calendar") ? item.optString("detail")
            : done ? "✓ تم" : key.equals("relationships") ? "تواصلت" : key.equals("habits") ? "✓" : "تم ✓");
        if (!done) row.setOnClickFillInIntent(R.id.widget_row, new Intent().putExtra("item", item.optString("id")));
        return row;
    }

    @Override public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        if (ids.length == 0) return;
        var summary = summary(context, key);
        var items = rows(context, key);
        if (summary.has("date") && !LocalDate.now().toString().equals(summary.optString("date"))) SyncJob.requestWidgets(context);
        String scope = WidgetQueue.scope(context);
        boolean light = light(context);
        var focus = key.equals("focus") ? FocusWidget.state(context, summary) : null;
        for (int id : ids) {
            Bundle options = manager.getAppWidgetOptions(id);
            int width = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 150);
            int height = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 105);
            RemoteViews views = null;
            if (Build.VERSION.SDK_INT >= 31) {
                java.util.ArrayList<android.util.SizeF> sizes = options.getParcelableArrayList(AppWidgetManager.OPTION_APPWIDGET_SIZES);
                if (sizes != null && !sizes.isEmpty()) {
                    var variants = new java.util.LinkedHashMap<android.util.SizeF, RemoteViews>();
                    for (var size : sizes) {
                        if (variants.size() == 8) break;
                        variants.put(size, new WidgetRender(context, this, design, id, scope, light, Math.round(size.getWidth()), Math.round(size.getHeight()))
                            .render(summary, items, focus));
                    }
                    views = new RemoteViews(variants);
                }
            }
            if (views == null) views = new WidgetRender(context, this, design, id, scope, light, width, height).render(summary, items, focus);
            manager.updateAppWidget(id, views);
            if (design.showsRows() && items.length() > 0) manager.notifyAppWidgetViewDataChanged(id, R.id.widget_rows);
        }
    }
}
