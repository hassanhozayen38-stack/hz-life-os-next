package io.github.hassanhozayen38_stack.hzlifeos;

import android.content.Context;
import org.json.JSONArray;
import org.json.JSONObject;
import java.util.HashSet;
import java.util.UUID;

final class WidgetQueue {
    private static final long UNDO_MILLIS = 7_000;
    static String scope(Context context) {
        return context.getSharedPreferences("hz_system", 0).getString("active", "local");
    }

    static synchronized JSONArray pending(Context context, String scope) throws Exception {
        if (!scope(context).equals(scope)) return new JSONArray();
        return new JSONArray(context.getSharedPreferences("hz_widget_actions", 0).getString(scope, "[]"));
    }

    static JSONArray deliverable(Context context, String scope) throws Exception {
        var result = new JSONArray();
        var events = pending(context, scope);
        var now = System.currentTimeMillis();
        for (int index = 0; index < events.length(); index++) {
            var event = events.getJSONObject(index);
            if (event.optLong("undoUntil") <= now) result.put(event);
        }
        return result;
    }

    static synchronized String latestUndo(Context context, String scope, String kind) {
        try {
            var events = pending(context, scope);
            long now = System.currentTimeMillis();
            for (int index = events.length() - 1; index >= 0; index--) {
                var event = events.getJSONObject(index);
                if (kind.equals(event.optString("kind")) && now < event.optLong("undoUntil")) return event.optString("uid");
            }
        } catch (Exception ignored) {}
        return "";
    }

    static synchronized boolean undo(Context context, String scope, String kind, String uid) throws Exception {
        if (!scope(context).equals(scope) || uid == null || uid.isEmpty()) return false;
        var events = pending(context, scope);
        var retained = new JSONArray();
        boolean removed = false;
        long now = System.currentTimeMillis();
        for (int index = 0; index < events.length(); index++) {
            var event = events.getJSONObject(index);
            if (uid.equals(event.optString("uid")) && kind.equals(event.optString("kind")) && now < event.optLong("undoUntil")) removed = true;
            else retained.put(event);
        }
        if (removed) persist(context, scope, retained);
        return removed;
    }

    private static void persist(Context context, String scope, JSONArray events) {
        if (!context.getSharedPreferences("hz_widget_actions", 0).edit().putString(scope, events.toString()).commit()) {
            throw new IllegalStateException("تعذّر حفظ إجراء الويدجت");
        }
    }

    static synchronized boolean enqueue(Context context, String scope, String kind, String item, JSONObject data) throws Exception {
        return enqueue(context, scope, kind, item, data, UUID.randomUUID().toString(), System.currentTimeMillis());
    }

    static synchronized boolean enqueue(Context context, String scope, String kind, String item, JSONObject data, String uid, long at) throws Exception {
        return persistAction(context, scope, kind, item, data, uid, at, 0);
    }

    static synchronized boolean enqueueUndoable(Context context, String scope, String kind, String item) throws Exception {
        return persistAction(context, scope, kind, item, null, UUID.randomUUID().toString(), System.currentTimeMillis(), UNDO_MILLIS);
    }

    private static boolean persistAction(Context context, String scope, String kind, String item, JSONObject data,
                                         String uid, long at, long undoMillis) throws Exception {
        if (!scope(context).equals(scope)) return false;
        JSONArray events = pending(context, scope);
        for (int i = 0; i < events.length(); i++) {
            JSONObject event = events.getJSONObject(i);
            if (!kind.equals("finances") && kind.equals(event.optString("kind")) && item.equals(event.optString("item"))) return true;
        }
        var event = new JSONObject().put("uid", uid).put("kind", kind).put("item", item).put("at", at);
        event.put(data != null && data.optBoolean("focusControl") ? "focus" : "data", data);
        if (undoMillis > 0) event.put("undoUntil", at + undoMillis);
        events.put(event);
        persist(context, scope, events);
        SyncJob.requestWidgets(context, undoMillis);
        if (undoMillis > 0) {
            Context app = context.getApplicationContext();
            new android.os.Handler(android.os.Looper.getMainLooper()).postDelayed(() -> Widgets.refresh(app), undoMillis);
        }
        return true;
    }

    static synchronized void acknowledge(Context context, JSONObject request) throws Exception {
        var scope = request.getString("scope");
        if (!scope(context).equals(scope)) return;
        var ids = request.getJSONArray("ids");
        var done = new HashSet<String>();
        for (int i = 0; i < ids.length(); i++) done.add(ids.getString(i));
        var kept = new JSONArray();
        var queue = pending(context, scope);
        for (int i = 0; i < queue.length(); i++) {
            var event = queue.getJSONObject(i);
            if (!done.contains(event.optString("uid"))) kept.put(event);
        }
        persist(context, scope, kept);
    }

    static long nextDelay(Context context) {
        try {
            var events = pending(context, scope(context));
            if (events.length() == 0) return -1;
            long earliest = Long.MAX_VALUE;
            for (int index = 0; index < events.length(); index++) earliest = Math.min(earliest, events.getJSONObject(index).optLong("undoUntil"));
            return Math.max(0, earliest - System.currentTimeMillis());
        } catch (Exception ignored) { return -1; }
    }
}
