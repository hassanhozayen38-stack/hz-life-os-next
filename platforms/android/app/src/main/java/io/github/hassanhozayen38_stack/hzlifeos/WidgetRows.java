package io.github.hassanhozayen38_stack.hzlifeos;

import android.content.Intent;
import android.widget.RemoteViews;
import android.widget.RemoteViewsService;
import org.json.JSONArray;

public final class WidgetRows extends RemoteViewsService {
    @Override public RemoteViewsFactory onGetViewFactory(Intent intent) {
        String key = intent.getStringExtra("key");
        return new RemoteViewsFactory() {
            private JSONArray rows = new JSONArray();
            private boolean light;
            @Override public void onCreate() {}
            @Override public void onDataSetChanged() { rows = Widgets.rows(WidgetRows.this, key); light = Widgets.light(WidgetRows.this); }
            @Override public void onDestroy() {}
            @Override public int getCount() { return rows.length(); }
            @Override public RemoteViews getViewAt(int position) {
                var item = rows.optJSONObject(position);
                return item == null ? null : Widgets.row(WidgetRows.this, key, item, light);
            }
            @Override public RemoteViews getLoadingView() { return null; }
            @Override public int getViewTypeCount() { return 1; }
            @Override public long getItemId(int position) { return position; }
            @Override public boolean hasStableIds() { return false; }
        };
    }
}
