package io.github.hassanhozayen38_stack.hzlifeos;

import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.net.Uri;
import android.os.SystemClock;
import android.util.TypedValue;
import android.view.View;
import android.widget.RemoteViews;
import org.json.JSONArray;
import org.json.JSONObject;

final class WidgetRender {
    private static final int BLUE = WidgetGlass.BRAND_BLUE;
    private final Context context;
    private final Widgets provider;
    private final WidgetDesign design;
    private final int id;
    private final String scope;
    private final boolean light;
    private final int width;
    private final int height;
    private final int ink;
    private final int muted;
    private final int accent;
    private final RemoteViews view;

    WidgetRender(Context context, Widgets provider, WidgetDesign design, int id, String scope, boolean light, int width, int height) {
        this.context = context;
        this.provider = provider;
        this.design = design;
        this.id = id;
        this.scope = scope;
        this.light = light;
        this.width = Math.max(96, width);
        this.height = Math.max(65, height);
        ink = light ? 0xff17234a : 0xfff1f5ff;
        muted = light ? 0xff3e5075 : 0xffc8d9f7;
        accent = light ? 0xff155896 : 0xffb8e6ff;
        view = new RemoteViews(context.getPackageName(), R.layout.hz_widget);
    }

    RemoteViews render(JSONObject summary, JSONArray rows, FocusClock focus) {
        view.setImageViewBitmap(android.R.id.background, WidgetGlass.card(BLUE, light, width, height, 21, false));
        int symbol = context.getResources().getIdentifier("widget_" + design.key, "drawable", context.getPackageName());
        view.setImageViewResource(R.id.widget_icon, symbol == 0 ? R.drawable.hz_logo : symbol);
        view.setInt(R.id.widget_icon, "setColorFilter", accent);
        view.setContentDescription(R.id.widget_icon, "فتح " + label());
        view.setOnClickPendingIntent(R.id.widget_icon, open());
        view.setOnClickPendingIntent(R.id.widget_name, open());
        show(R.id.widget_name, label(), ink);
        if (width < 116 || height < 90) {
            float density = context.getResources().getDisplayMetrics().density;
            int horizontal = Math.round(density * (width < 116 ? 4 : 7));
            int vertical = Math.round(density * 3);
            view.setViewPadding(R.id.widget_content, horizontal, vertical, horizontal, vertical);
        }

        switch (design) {
            case TASKS_LIST, TASKS_NEXT, TASKS_PLAN, HABITS_CARDS, HABITS_SINGLE, HABITS_WEEK, PEOPLE_LIST, PEOPLE_SINGLE, PEOPLE_GROUPS
                -> actionableRows(rows);
            case BOOKS_LAST, BOOKS_SHELF, BOOKS_PAGE -> books(summary, rows);
            case FOCUS_RING, FOCUS_CONTROLS, FOCUS_ROUNDS -> focus(focus);
            case REVIEW_QUESTION, REVIEW_LIST, REVIEW_QUICK -> knowledge(rows);
            case FINANCE_BALANCE, FINANCE_ADD, FINANCE_WALLETS -> finances();
            case JOURNAL_TODAY, JOURNAL_PROMPT, JOURNAL_WEEK -> journal(summary);
        }
        return view;
    }

    private String label() {
        return switch (design.key) {
            case "tasks" -> "مهام اليوم";
            case "habits" -> "العادات";
            case "library" -> "الكتب";
            case "focus" -> "البومودورو";
            case "knowledge" -> "المراجعة";
            case "finances" -> "الماليات";
            case "relationships" -> "المتابعات";
            default -> "اليوميات";
        };
    }

    private boolean spacious() { return width >= 155 && height >= 97 || height >= 137; }
    private boolean tall() { return height >= 140; }

    private void show(int target, CharSequence content, int color) {
        view.setTextViewText(target, content);
        view.setTextColor(target, color);
        view.setViewVisibility(target, View.VISIBLE);
    }

    private void detail(String text) { show(R.id.widget_detail, text, muted); }

    private void heading(String text, int size) {
        view.setViewVisibility(R.id.widget_hero, View.VISIBLE);
        show(R.id.widget_primary, text, ink);
        view.setTextViewTextSize(R.id.widget_primary, TypedValue.COMPLEX_UNIT_SP, size);
    }

    private void badge(String text) {
        if (width >= 132) show(R.id.widget_count, text, accent);
    }

    private void button(String text, String description, PendingIntent intent, boolean emphasized) {
        var element = new RemoteViews(context.getPackageName(), R.layout.hz_widget_button);
        element.setTextViewText(R.id.widget_button, text);
        element.setTextColor(R.id.widget_button, emphasized ? (light ? 0xff0e487a : 0xffe6f5ff) : accent);
        element.setInt(R.id.widget_button, "setBackgroundResource", emphasized ? R.drawable.widget_primary_pill : R.drawable.widget_action_pill);
        element.setContentDescription(R.id.widget_button, description);
        element.setOnClickPendingIntent(R.id.widget_button, intent);
        view.addView(R.id.widget_actions, element);
        view.setViewVisibility(R.id.widget_actions, View.VISIBLE);
    }

    private void slot(String text, String description, boolean selected, PendingIntent intent) {
        var element = new RemoteViews(context.getPackageName(), R.layout.hz_widget_slot);
        element.setTextViewText(R.id.widget_slot, text);
        element.setTextColor(R.id.widget_slot, selected ? accent : muted);
        element.setInt(R.id.widget_slot, "setBackgroundResource", selected ? R.drawable.widget_primary_pill : R.drawable.widget_action_pill);
        element.setContentDescription(R.id.widget_slot, description);
        if (intent != null) element.setOnClickPendingIntent(R.id.widget_slot, intent);
        view.addView(R.id.widget_slots, element);
        view.setViewVisibility(R.id.widget_slots, View.VISIBLE);
    }

    private PendingIntent open() { return screen("", false); }
    private PendingIntent screen(String item, boolean dialog) { return Widgets.screen(context, id, scope, design.key, item, dialog); }

    private void collection() {
        var adapter = new Intent(context, WidgetRows.class)
            .setData(Uri.parse("hz-widget-rows://" + id + "/" + design.name()))
            .putExtra("widgetId", id).putExtra("scope", scope).putExtra("design", design.name());
        view.setRemoteAdapter(R.id.widget_rows, adapter);
        if (design == WidgetDesign.REVIEW_LIST) {
            var target = new Intent(context, WidgetPanel.class).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                .setData(Uri.parse("hz-review-template:" + id)).putExtra("app", "knowledge").putExtra("scope", scope);
            view.setPendingIntentTemplate(R.id.widget_rows, PendingIntent.getActivity(context, id, target, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_MUTABLE));
        } else view.setPendingIntentTemplate(R.id.widget_rows, provider.action(context, scope, id, "complete", "", true));
        view.setViewVisibility(R.id.widget_rows, View.VISIBLE);
    }

    private void actionableRows(JSONArray rows) {
        if (rows.length() == 0) {
            detail(Widgets.emptyLabel(design.key));
            undoButton();
            return;
        }
        boolean habits = design.key.equals("habits");
        boolean people = design.key.equals("relationships");
        int index = design.browsable() ? Widgets.selectedIndex(context, id, rows) : 0;
        JSONObject first = rows.optJSONObject(index);
        if (first == null) return;
        int complete = 0;
        for (int position = 0; position < rows.length(); position++) if (rows.optJSONObject(position).optBoolean("done")) complete++;
        badge(habits ? complete + " / " + rows.length() : rows.length() + " متبقية");
        if (design.showsRows() && height >= 100) {
            collection();
            undoButton();
            if (tall() && !people && !habits) detail(design == WidgetDesign.TASKS_PLAN ? "المهام بمواعيدها ثم مهام أي وقت" : "اسحب لرؤية باقي مهام اليوم");
            return;
        }
        if (height >= 94) heading(first.optString("title"), spacious() ? 17 : 14);
        else detail(first.optString("title"));
        if (tall() && !first.optString("detail").isBlank()) detail(first.optString("detail"));
        if (design == WidgetDesign.HABITS_WEEK && spacious()) week(first.optJSONArray("week"), false);
        if (design.browsable() && rows.length() > 1) {
            button("‹", "السابق", provider.action(context, scope, id, "previous", "", false), false);
            button("›", "التالي", provider.action(context, scope, id, "next", "", false), false);
        }
        String completeLabel = people ? "تواصلت" : "تم";
        if (first.optBoolean("done")) {
            button("✓ مكتملة", "عادة مكتملة", null, false);
        } else {
            button(completeLabel, people ? "تسجيل التواصل" : "تسجيل الإكمال",
                provider.action(context, scope, id, "complete", first.optString("id"), false), true);
        }
        undoButton();
        if (tall() && design == WidgetDesign.TASKS_NEXT) button("كل المهام", "فتح مهام اليوم", open(), false);
        if (tall() && design == WidgetDesign.HABITS_SINGLE) button("لوحة العادات", "تصفح العادات", screen(first.optString("id"), true), false);
    }

    private void undoButton() {
        if (!design.key.equals("tasks") && !design.key.equals("relationships")) return;
        var undo = WidgetQueue.latestUndo(context, scope, design.key);
        if (!undo.isEmpty()) button("تراجع", "التراجع عن الإكمال", provider.action(context, scope, id, "undo", undo, false), false);
    }

    static int habitColor(JSONObject habit) {
        try { return Color.parseColor(habit.optString("color")); }
        catch (IllegalArgumentException ignored) { return BLUE; }
    }

    private void books(JSONObject summary, JSONArray rows) {
        JSONObject last = rows.optJSONObject(0);
        String item = last == null ? summary.optString("item") : last.optString("id");
        if (item.isEmpty()) { detail("مفيش كتاب اتفتح"); button("افتح المكتبة", "افتح المكتبة", open(), true); return; }
        String title = last == null ? summary.optString("detail") : last.optString("title");
        int page = last == null ? 0 : last.optInt("page");
        if (design == WidgetDesign.BOOKS_SHELF && spacious() && rows.length() > 0) {
            int count = Math.min(width >= 263 ? 4 : tall() || width >= 200 ? 3 : 2, rows.length());
            for (int index = 0; index < count; index++) {
                var book = rows.optJSONObject(index);
                slot("▥\n" + book.optString("title") + (tall() ? "\nص " + book.optInt("page") : ""),
                    "استكمال " + book.optString("title"), index == 0, screen(book.optString("id"), false));
            }
        } else if (design == WidgetDesign.BOOKS_PAGE && page > 0 && height >= 94) {
            heading("ص " + page, 24);
            if (height >= 106) detail(title);
        } else {
            if (design == WidgetDesign.BOOKS_LAST && spacious()) slot("▥   " + title, title, true, screen(item, false));
            detail((design == WidgetDesign.BOOKS_LAST && spacious() ? "" : title + " · ") + (page > 0 ? "ص " + page : title));
            if (last != null && spacious() && last.optInt("total") > 0) {
                view.setProgressBar(R.id.widget_progress, last.optInt("total"), page, false);
                view.setViewVisibility(R.id.widget_progress, View.VISIBLE);
            }
        }
        button("كمّل القراءة", "استكمال " + title, screen(item, false), true);
        if (tall() && width >= 148) button("المكتبة", "فتح المكتبة", open(), false);
    }

    private void focus(FocusClock clock) {
        if (clock == null) return;
        long now = System.currentTimeMillis();
        boolean running = clock.deadline() > now;
        badge(design == WidgetDesign.FOCUS_ROUNDS ? clock.round() + " / " + clock.roundsBeforeLong() : clock.label());
        view.setViewVisibility(R.id.widget_hero, View.VISIBLE);
        if (design == WidgetDesign.FOCUS_RING && tall()) {
            float progress = (float) clock.remaining(now) / Math.max(1, clock.fullSeconds());
            view.setImageViewBitmap(R.id.widget_dial, dial(progress));
            view.setViewVisibility(R.id.widget_dial, View.VISIBLE);
        }
        if (running) {
            view.setViewVisibility(R.id.widget_clock, View.VISIBLE);
            view.setTextColor(R.id.widget_clock, ink);
            view.setTextViewTextSize(R.id.widget_clock, TypedValue.COMPLEX_UNIT_SP, spacious() ? 25 : 16);
            view.setChronometer(R.id.widget_clock, SystemClock.elapsedRealtime() + clock.deadline() - now, null, true);
        } else heading(clock.remainingText(now), spacious() ? 25 : 16);
        if (design == WidgetDesign.FOCUS_ROUNDS && spacious()) {
            slot("تركيز", "مرحلة التركيز", clock.mode().equals("focus"), null);
            slot("استراحة", "استراحة قصيرة", clock.mode().equals("short_break"), null);
            if (width >= 190 || tall()) slot("راحة طويلة", "استراحة طويلة", clock.mode().equals("long_break"), null);
        }
        String toggle = running ? "إيقاف مؤقت" : clock.notification() ? "استئناف" : "ابدأ";
        button(width >= 187 ? toggle : running ? "Ⅱ" : "▶", toggle,
            FocusWidget.command(context, scope, clock, id, running ? "focus-pause" : "focus-start"), true);
        button(width >= 230 ? "تخطّي" : "⏭", "تخطّي المرحلة", FocusWidget.command(context, scope, clock, id, "focus-skip"), false);
        if (spacious() || clock.notification()) button(width >= 230 ? "إعادة" : "↺", "إعادة ضبط المؤقت", FocusWidget.command(context, scope, clock, id, "focus-reset"), false);
    }

    private Bitmap dial(float progress) {
        var image = Bitmap.createBitmap(82, 82, Bitmap.Config.ARGB_8888);
        var canvas = new Canvas(image);
        var stroke = new Paint(Paint.ANTI_ALIAS_FLAG);
        stroke.setStyle(Paint.Style.STROKE);
        stroke.setStrokeWidth(4);
        stroke.setStrokeCap(Paint.Cap.ROUND);
        stroke.setColor(0x3e8b9de9);
        canvas.drawCircle(41, 41, 37, stroke);
        stroke.setShader(new android.graphics.SweepGradient(41, 41, BLUE, 0xffa78bfa));
        canvas.drawArc(4, 4, 78, 78, -90, Math.max(0, Math.min(360, 360 * progress)), false, stroke);
        return image;
    }

    private void knowledge(JSONArray rows) {
        var first = rows.optJSONObject(0);
        if (first == null) { detail("✓ خلّصت مراجعات اليوم"); return; }
        badge(rows.length() + " بطاقات");
        if (design == WidgetDesign.REVIEW_LIST && height >= 100) collection();
        else if (design == WidgetDesign.REVIEW_QUICK && height >= 94) heading(Integer.toString(rows.length()), 22);
        else detail(first.optString("title"));
        if (design != WidgetDesign.REVIEW_LIST || height < 100 || tall()) {
            button(design == WidgetDesign.REVIEW_QUICK ? "كمّل" : "راجع البطاقة", "بدء المراجعة", screen("view", true), true);
        }
    }

    private void finances() {
        PendingIntent add = screen("add", true);
        PendingIntent reveal = screen("view", true);
        var balance = WidgetBalance.display(context, scope);
        if (design == WidgetDesign.FINANCE_ADD && balance == null && height >= 100) {
            heading("+ معاملة", spacious() ? 24 : 17);
            view.setOnClickPendingIntent(R.id.widget_primary, add);
        } else if (balance != null) {
            heading(balance, spacious() ? 19 : 14);
            if (tall()) detail("ظاهر مؤقتًا");
        } else if (design != WidgetDesign.FINANCE_ADD) detail("••••••");
        if (design == WidgetDesign.FINANCE_WALLETS && spacious()) {
            var wallets = WidgetBalance.wallets(context, scope, balance != null);
            int count = Math.min(width >= 225 || tall() ? 3 : 2, wallets.length());
            for (int index = 0; index < count; index++) {
                var wallet = wallets.optJSONObject(index);
                String name = wallet.optString("name");
                String amount = wallet.optString("amount");
                slot(name + (amount.isEmpty() ? "" : "\n" + amount), name, false, null);
            }
        }
        if (design != WidgetDesign.FINANCE_ADD || balance != null || height < 100) button("+ معاملة", "إضافة معاملة", add, design == WidgetDesign.FINANCE_ADD);
        button(width >= 154 ? "إظهار الرصيد" : "الرصيد", "إظهار الرصيد بالبصمة", reveal, design != WidgetDesign.FINANCE_ADD);
    }

    private void journal(JSONObject summary) {
        String detail = summary.optString("detail", "اكتب تدوينة اليوم");
        String item = summary.optString("item", "today");
        String prompt = summary.optString("prompt", "إيه حاجة عايز تفتكرها من النهارده؟");
        switch (design) {
            case JOURNAL_PROMPT -> detail(prompt);
            case JOURNAL_WEEK -> {
                if (spacious()) week(summary.optJSONArray("week"), true);
                else detail("أسبوع الكتابة");
            }
            default -> { if (height >= 94) detail(item.equals("today") ? "تدوينة اليوم" : item); }
        }
        button(detail, "فتح تدوينة اليوم", screen(design == WidgetDesign.JOURNAL_PROMPT ? item + ":prompt" : item, false), true);
    }

    private void week(JSONArray days, boolean journal) {
        if (days == null) return;
        for (int index = 0; index < days.length(); index++) {
            boolean finished = days.optBoolean(index);
            String label = index == days.length() - 1 ? "النهارده" : "قبل " + (days.length() - 1 - index) + " أيام";
            slot(finished ? "✓" : "·", label + (finished ? journal ? " فيه تدوينة" : " مكتملة" : ""), finished, null);
        }
    }
}
