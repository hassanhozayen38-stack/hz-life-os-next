package io.github.hassanhozayen38_stack.hzlifeos;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.os.Handler;
import android.os.Looper;
import org.json.JSONArray;
import org.json.JSONObject;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public final class SyncJob extends JobService {
    private static final int SYNC_ID = 0x485A;
    private static final int WIDGET_ID = 0x485B;
    private static MainActivity ui;
    private static volatile SyncJob active;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private final Runnable timeout = () -> finish(true);
    private JobParameters job;
    private WebRuntime background;

    static void schedule(Context context, boolean enabled) {
        JobScheduler scheduler = context.getSystemService(JobScheduler.class);
        if (!enabled) {
            scheduler.cancel(SYNC_ID);
            return;
        }
        if (scheduler.getPendingJob(SYNC_ID) != null) return;
        JobInfo options = new JobInfo.Builder(SYNC_ID, new ComponentName(context, SyncJob.class))
            .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
            .setPeriodic(15 * 60_000L)
            .setPersisted(true)
            .build();
        if (scheduler.schedule(options) != JobScheduler.RESULT_SUCCESS) throw new IllegalStateException("تعذرت جدولة المزامنة في الخلفية");
    }

    static void requestWidgets(Context context) {
        JobScheduler scheduler = context.getSystemService(JobScheduler.class);
        if (active != null || scheduler.getPendingJob(WIDGET_ID) != null) return;
        scheduler.schedule(new JobInfo.Builder(WIDGET_ID, new ComponentName(context, SyncJob.class))
            .setMinimumLatency(0).setOverrideDeadline(1800).build());
    }

    static void workspaceChanging(Context context) {
        context.getSystemService(JobScheduler.class).cancel(WIDGET_ID);
        if (active != null) active.main.post(() -> { if (active != null) active.finish(false); });
    }

    static synchronized boolean updateSystem(Context context, JSONObject data) throws Exception {
        String scope = data.getString("scope");
        var finance = data.optJSONObject("finance");
        if (finance != null) {
            try {
                var snapshot = Secrets.read(context, "widget-finance");
                var priorData = snapshot == null ? null : snapshot.optJSONObject("data");
                if (snapshot == null || !scope.equals(snapshot.optString("scope")) || priorData == null || !finance.toString().equals(priorData.toString())) {
                    Secrets.save(context, "widget-finance", new JSONObject().put("scope", scope).put("data", finance));
                }
            } catch (Exception error) {
                android.util.Log.w("HZSyncJob", "Could not update encrypted widget finance snapshot", error);
            }
        }
        var prefs = context.getSharedPreferences("hz_system", 0);
        boolean workspaceChanged = !scope.equals(prefs.getString("active", "local"));
        String widgets = data.getJSONArray("widgets").toString();
        String theme = data.getString("theme");
        if (workspaceChanged) WidgetBalance.clear();
        boolean changed = workspaceChanged || !widgets.equals(prefs.getString("widgets", "")) || !theme.equals(prefs.getString("theme", ""));
        var previousFocus = Widgets.summary(context, "focus").toString();
        boolean themeChanged = !theme.equals(prefs.getString("theme", ""));
        var reminders = new JSONArray();
        var items = data.getJSONArray("reminders");
        for (int index = 0; index < items.length(); index++) {
            var item = items.getJSONObject(index);
            if (!"focus".equals(item.optString("app"))) reminders.put(item);
        }
        Reminders.update(context, scope, reminders);
        prefs.edit().putString("widgets", widgets).putString("theme", theme).apply();
        if (workspaceChanged || themeChanged || !previousFocus.equals(Widgets.summary(context, "focus").toString())) {
            FocusWidget.refresh(context);
        }
        return changed || WidgetBalance.display(context, scope) != null;
    }

    static void openUi(MainActivity activity) {
        if (active != null && active.background != null) active.finish(true);
        ui = activity;
    }

    static void closeUi(MainActivity activity) {
        if (ui != activity) return;
        ui = null;
        if (active != null && active.background == null) active.finish(true);
    }

    static void finishedUi(boolean retry) {
        if (active != null && active.background == null) active.finish(retry);
    }

    @Override public boolean onStartJob(JobParameters params) {
        if (active != null) return false;
        active = this;
        job = params;
        boolean widget = params.getJobId() == WIDGET_ID;
        main.postDelayed(timeout, 90_000);
        if (ui != null) {
            ui.runBackgroundSync(widget, result -> {
                if (!"true".equals(result) && job == params) finish(true);
            });
        } else {
            background = new WebRuntime(this, url -> {}, this::dispatch);
            background.load(true, widget);
        }
        return true;
    }

    private void dispatch(String message) {
        worker.submit(() -> {
            int id = -1;
            try {
                JSONObject call = new JSONObject(message);
                id = call.getInt("id");
                JSONObject data = call.optJSONObject("payload");
                Object result = null;
                switch (call.getString("operation")) {
                    case "google.session.get": result = Secrets.read(this); break;
                    case "vault.list": result = VaultFiles.list(this, data.getString("scope")); break;
                    case "vault.write": VaultFiles.update(this, data.getString("scope"), data.getJSONArray("changes")); break;
                    case "widgets.scope": result = WidgetQueue.scope(this); break;
                    case "widgets.pending": result = WidgetQueue.pending(this, data.getString("scope")); break;
                    case "widgets.acknowledge":
                        WidgetQueue.acknowledge(this, data);
                        main.post(() -> Widgets.refresh(this));
                        break;
                    case "system.update":
                        if (!WidgetQueue.scope(this).equals(data.getString("scope"))) throw new IllegalStateException("تغيّرت المساحة النشطة");
                        if (updateSystem(this, data)) main.post(() -> Widgets.refresh(this));
                        break;
                    case "sync.finished":
                        main.post(() -> finish(data.optBoolean("retry")));
                        return;
                    default: throw new IllegalArgumentException("إجراء غير مدعوم في المزامنة بالخلفية");
                }
                reply(id, result, null);
            } catch (Exception error) { reply(id, null, error.getMessage()); }
        });
    }

    private void reply(int id, Object value, String error) {
        main.post(() -> {
            if (background != null) background.reply(id, value, error);
        });
    }

    private void finish(boolean retry) {
        JobParameters completed = job;
        clear();
        if (completed != null) jobFinished(completed, retry);
        if (!retry && WidgetQueue.hasPending(this)) main.postDelayed(() -> requestWidgets(this), 400);
    }

    private void clear() {
        main.removeCallbacks(timeout);
        if (background != null) background.close();
        background = null;
        job = null;
        if (active == this) active = null;
    }

    @Override public boolean onStopJob(JobParameters params) {
        if (job == params) clear();
        return true;
    }

    @Override public void onDestroy() {
        clear();
        worker.shutdown();
        super.onDestroy();
    }
}
