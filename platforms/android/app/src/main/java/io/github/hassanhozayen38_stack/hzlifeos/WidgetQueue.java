package io.github.hassanhozayen38_stack.hzlifeos;

import android.content.Context;
import org.json.JSONArray;
import org.json.JSONObject;
import java.util.HashSet;
import java.util.UUID;

final class WidgetQueue {
    static String scope(Context context) {
        return context.getSharedPreferences("hz_system", 0).getString("active", "local");
    }

    static synchronized JSONArray pending(Context context, String scope) throws Exception {
        if (!scope(context).equals(scope)) return new JSONArray();
        return new JSONArray(context.getSharedPreferences("hz_widget_actions", 0).getString(scope, "[]"));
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
        if (!scope(context).equals(scope)) return false;
        JSONArray events = pending(context, scope);
        for (int i = 0; i < events.length(); i++) {
            JSONObject event = events.getJSONObject(i);
            if (!kind.equals("finances") && kind.equals(event.optString("kind")) && item.equals(event.optString("item"))) return true;
        }
        var event = new JSONObject().put("uid", uid).put("kind", kind).put("item", item).put("at", at);
        event.put(data != null && data.optBoolean("focusControl") ? "focus" : "data", data);
        events.put(event);
        persist(context, scope, events);
        SyncJob.requestWidgets(context);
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

    static boolean hasPending(Context context) {
        try { return pending(context, scope(context)).length() > 0; }
        catch (Exception ignored) { return false; }
    }
}
