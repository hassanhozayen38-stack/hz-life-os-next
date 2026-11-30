package io.github.hassanhozayen38_stack.hzlifeos;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.os.Handler;
import android.os.Looper;
import org.json.JSONObject;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public final class SyncJob extends JobService {
    private static final int SYNC_ID = 0x485A;
    private static MainActivity ui;
    private static SyncJob active;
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

    static boolean updateSystem(Context context, JSONObject data) throws Exception {
        Reminders.update(context, data.getString("scope"), data.getJSONArray("reminders"));
        var prefs = context.getSharedPreferences("hz_system", 0);
        String widgets = data.getJSONArray("widgets").toString();
        String theme = data.getString("theme");
        boolean changed = !widgets.equals(prefs.getString("widgets", "")) || !theme.equals(prefs.getString("theme", ""));
        prefs.edit().putString("widgets", widgets).putString("theme", theme).apply();
        return changed;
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
        active = this;
        job = params;
        main.postDelayed(timeout, 90_000);
        if (ui != null) {
            ui.runBackgroundSync(result -> {
                if (!"true".equals(result)) finish(true);
            });
        } else {
            background = new WebRuntime(this, url -> {}, this::dispatch);
            background.load(true);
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
                    case "system.update":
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
    }

    private void clear() {
        main.removeCallbacks(timeout);
        if (background != null) background.close();
        background = null;
        job = null;
        if (active == this) active = null;
    }

    @Override public boolean onStopJob(JobParameters params) {
        clear();
        return true;
    }

    @Override public void onDestroy() {
        clear();
        worker.shutdown();
        super.onDestroy();
    }
}
