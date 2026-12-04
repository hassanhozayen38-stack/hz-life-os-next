package io.github.hassanhozayen38_stack.hzlifeos;

import android.content.Intent;
import android.widget.RemoteViews;
import android.widget.RemoteViewsService;
import org.json.JSONArray;

public final class WidgetRows extends RemoteViewsService {
    @Override public RemoteViewsFactory onGetViewFactory(Intent intent) {
        WidgetDesign design = WidgetDesign.valueOf(intent.getStringExtra("design"));
        String key = design.key;
        int widgetId = intent.getIntExtra("widgetId", 0);
        String scope = intent.getStringExtra("scope");
        return new RemoteViewsFactory() {
            private JSONArray rows = new JSONArray();
            private boolean light;
            @Override public void onCreate() {}
            @Override public void onDataSetChanged() { rows = Widgets.rows(WidgetRows.this, key);
                if (design == WidgetDesign.TASKS_PLAN || design == WidgetDesign.PEOPLE_GROUPS) {
                    var sorted = new java.util.ArrayList<org.json.JSONObject>();
                    for (int index = 0; index < rows.length(); index++) sorted.add(rows.optJSONObject(index));
                    sorted.sort(java.util.Comparator.comparing(row -> {
                        String group = row.optString("group");
                        return design == WidgetDesign.TASKS_PLAN && group.equals("بموعد") ? "0" : group;
                    }));
                    rows = new JSONArray(sorted);
                }
                light = Widgets.light(WidgetRows.this); }
            @Override public void onDestroy() {}
            @Override public int getCount() { return rows.length(); }
            @Override public RemoteViews getViewAt(int position) {
                var item = rows.optJSONObject(position);
                if (item == null) return null;
                var view = Widgets.row(WidgetRows.this, design, item, light);
                if (design == WidgetDesign.REVIEW_LIST) {
                    view.setTextViewText(R.id.widget_row_action, "راجع");
                    view.setOnClickFillInIntent(R.id.widget_row, new Intent(WidgetRows.this, WidgetPanel.class)
                        .setData(android.net.Uri.parse("hz-review:" + widgetId + "/" + android.net.Uri.encode(item.optString("id"))))
                        .putExtra("app", "knowledge").putExtra("scope", scope).putExtra("item", item.optString("id")));
                }
                return view;
            }
            @Override public RemoteViews getLoadingView() { return null; }
            @Override public int getViewTypeCount() { return 1; }
            @Override public long getItemId(int position) { return position; }
            @Override public boolean hasStableIds() { return false; }
        };
    }
}
