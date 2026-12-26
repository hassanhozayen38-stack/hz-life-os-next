package io.github.hassanhozayen38_stack.hzlifeos;

import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.SystemClock;
import android.provider.Settings;
import org.json.JSONObject;

import javax.net.ssl.HttpsURLConnection;
import java.net.URI;
import java.security.MessageDigest;
import java.util.Locale;
import java.util.concurrent.Executors;
import java.util.concurrent.ExecutorService;

public final class NativeUpdate extends BroadcastReceiver {
    private static final String BUCKET = "hz-life-os-next-native-992900006219";
    private static final String RELEASE_PACKAGE = "io.github.hassanhozayen38_stack.hzlifeos.next";
    private static final String ACTION = RELEASE_PACKAGE + ".NATIVE_UPDATE";
    private static final ExecutorService worker = Executors.newSingleThreadExecutor();
    private static String state = "idle";
    private static volatile String phase = "idle";
    private static volatile long downloadedBytes = 0L;
    private static volatile long totalBytes = 0L;
    private static Intent confirmation;
    private static int sessionId = -1;

    static JSONObject info(Context context) throws Exception {
        String version = context.getPackageManager().getPackageInfo(context.getPackageName(), 0).versionName;
        return new JSONObject().put("version", version);
    }

    static synchronized JSONObject status(MainActivity activity) throws Exception {
        if (confirmation != null && activity.hasWindowFocus()) {
            Intent dialog = confirmation;
            confirmation = null;
            activity.runOnUiThread(() -> {
                try {
                    activity.startActivity(dialog);
                } catch (RuntimeException error) {
                    abandon(activity.getApplicationContext());
                }
            });
        }
        String result = state;
        String currentPhase = phase;
        long dl = downloadedBytes;
        long tot = totalBytes;
        int pct = tot > 0 ? (int) Math.min(100L, Math.round((dl * 100.0) / tot)) : 0;
        if (state.equals("failed")) {
            state = "idle";
            phase = "idle";
        }
        return new JSONObject()
            .put("state", result)
            .put("phase", currentPhase)
            .put("downloaded", dl)
            .put("total", tot)
            .put("percent", pct);
    }

    static synchronized void install(MainActivity activity, JSONObject grant) throws Exception {
        if (!RELEASE_PACKAGE.equals(activity.getPackageName())) {
            throw new IllegalStateException("التحديث التلقائي متاح لنسخة أندرويد الموقّعة.");
        }
        if (state.equals("installing") || state.equals("confirmation")) {
            throw new IllegalStateException("فيه تحديث بيتثبّت بالفعل.");
        }
        PackageManager packages = activity.getPackageManager();
        if (!packages.canRequestPackageInstalls()) {
            activity.runOnUiThread(() -> {
                try {
                    activity.startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + activity.getPackageName())));
                } catch (RuntimeException ignored) {}
            });
            state = "permission";
            return;
        }
        String target = grant.getString("version");
        if (!isNewer(target, info(activity).getString("version"))) throw new IllegalArgumentException("إصدار التحديث غير صالح.");
        if (!("HZ-Life-OS-android-" + target + ".apk").equals(grant.optString("name"))) {
            throw new IllegalArgumentException("اسم حزمة التحديث غير صالح.");
        }
        URI url = URI.create(grant.getString("url"));
        String path = "/" + BUCKET + "/native/android/latest.apk";
        long size = grant.getLong("size");
        String sha = grant.getString("sha256");
        if (!"https".equals(url.getScheme()) || !"storage.googleapis.com".equals(url.getHost())
                || !path.equals(url.getRawPath()) || url.getPort() != -1 || url.getUserInfo() != null
                || url.getFragment() != null || url.getRawQuery() == null
                || size < 1 || size > 500_000_000 || !sha.matches("[a-f0-9]{64}")) {
            throw new IllegalArgumentException("حزمة التحديث غير صالحة.");
        }
        state = "installing";
        phase = "downloading";
        downloadedBytes = 0L;
        totalBytes = size;
        Context context = activity.getApplicationContext();
        worker.execute(() -> stage(context, url, size, sha));
    }

    private static boolean isNewer(String target, String installed) {
        String pattern = "(0|[1-9][0-9]{0,5})\\.(0|[1-9][0-9]{0,5})\\.(0|[1-9][0-9]{0,5})";
        if (!target.matches(pattern) || !installed.matches(pattern)) return false;
        String[] a = target.split("\\."), b = installed.split("\\.");
        for (int i = 0; i < 3; i++) {
            int difference = Integer.parseInt(a[i]) - Integer.parseInt(b[i]);
            if (difference != 0) return difference > 0;
        }
        return false;
    }

    private static void stage(Context context, URI url, long size, String sha) {
        HttpsURLConnection connection = null;
        try {
            PackageInstaller installer = context.getPackageManager().getPackageInstaller();
            PackageInstaller.SessionParams params = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
            params.setAppPackageName(RELEASE_PACKAGE);
            params.setSize(size);
            if (Build.VERSION.SDK_INT >= 31) params.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED);
            synchronized (NativeUpdate.class) { sessionId = installer.createSession(params); }
            connection = (HttpsURLConnection) url.toURL().openConnection();
            connection.setInstanceFollowRedirects(false);
            connection.setConnectTimeout(20_000);
            connection.setReadTimeout(30_000);
            if (connection.getResponseCode() != 200 || connection.getContentLengthLong() != size) {
                throw new IllegalStateException("خطأ في تنزيل الحزمة.");
            }
            try (PackageInstaller.Session session = installer.openSession(sessionId)) {
                MessageDigest digest = MessageDigest.getInstance("SHA-256");
                try (var input = connection.getInputStream(); var output = session.openWrite("base.apk", 0, size)) {
                    byte[] buffer = new byte[64 * 1024];
                    long read = 0;
                    long deadline = SystemClock.elapsedRealtime() + 480_000;
                    int count;
                    while ((count = input.read(buffer)) != -1) {
                        if ((read += count) > size || SystemClock.elapsedRealtime() > deadline) throw new IllegalStateException("حجم الحزمة غير صالح.");
                        digest.update(buffer, 0, count);
                        output.write(buffer, 0, count);
                        downloadedBytes = read;
                    }
                    phase = "verifying";
                    StringBuilder actual = new StringBuilder(64);
                    for (byte value : digest.digest()) actual.append(String.format(Locale.ROOT, "%02x", value & 0xff));
                    if (read != size || !sha.contentEquals(actual)) throw new IllegalStateException("فشل التحقق من الحزمة.");
                    session.fsync(output);
                }
                phase = "installing";
                Intent result = new Intent(context, NativeUpdate.class).setAction(ACTION).putExtra("hzSession", sessionId);
                int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
                session.commit(PendingIntent.getBroadcast(context, sessionId, result, flags).getIntentSender());
            }
        } catch (Exception error) {
            abandon(context);
        } finally {
            if (connection != null) connection.disconnect();
        }
    }

    private static synchronized void abandon(Context context) {
        try {
            if (sessionId >= 0) context.getPackageManager().getPackageInstaller().abandonSession(sessionId);
        } catch (RuntimeException ignored) {}
        sessionId = -1;
        confirmation = null;
        state = "failed";
        phase = "failed";
    }

    @Override public void onReceive(Context context, Intent result) {
        if (!ACTION.equals(result.getAction())) return;
        synchronized (NativeUpdate.class) {
            int id = result.getIntExtra("hzSession", -1);
            if (id < 0 || (sessionId >= 0 && id != sessionId)) return;
            int outcome = result.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
            if (outcome == PackageInstaller.STATUS_PENDING_USER_ACTION) {
                confirmation = Build.VERSION.SDK_INT >= 33 ? result.getParcelableExtra(Intent.EXTRA_INTENT, Intent.class)
                    : result.getParcelableExtra(Intent.EXTRA_INTENT);
                if (confirmation == null) abandon(context);
                else {
                    state = "confirmation";
                    phase = "confirmation";
                }
                return;
            }
            state = outcome == PackageInstaller.STATUS_SUCCESS ? "idle" : "failed";
            phase = state;
            confirmation = null;
            sessionId = -1;
        }
    }
}
