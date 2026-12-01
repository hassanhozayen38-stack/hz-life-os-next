package io.github.hassanhozayen38_stack.hzlifeos;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.DocumentsContract;
import android.view.View;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebView;
import org.json.JSONArray;
import org.json.JSONObject;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public final class MainActivity extends Activity {
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private WebView web;
    private WebRuntime runtime;
    private ValueCallback<Uri[]> filePicker;
    private byte[] exportBytes;
    private Integer exportId;
    private Intent waitingItem;
    private boolean readerFullscreen;
    private boolean focusPinned;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        SyncJob.openUi(this);
        runtime = new WebRuntime(this, this::openExternal, this::dispatch);
        web = runtime.web;
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams parameters) {
                if (filePicker != null) filePicker.onReceiveValue(null);
                filePicker = callback;
                try { startActivityForResult(parameters.createIntent(), 101); }
                catch (ActivityNotFoundException error) { filePicker.onReceiveValue(null); filePicker = null; }
                return true;
            }
        });
        setContentView(web);
        waitingItem = getIntent();
        runtime.load(false);
        Reminders.channel(this);
    }

    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        waitingItem = intent;
        runDeepLink();
    }

    private void runDeepLink() {
        Intent intent = waitingItem;
        if (intent == null) return;
        String app = intent.getStringExtra("app");
        String item = intent.getStringExtra("item");
        String scope = intent.getStringExtra("scope");
        if (app == null) return;
        if (scope != null && !scope.equals(getSharedPreferences("hz_system", 0).getString("active", "local"))) return;
        web.evaluateJavascript("window.hzOpenItem ? (window.hzOpenItem(" + JSONObject.quote(app) + ","
            + (item == null ? "undefined" : JSONObject.quote(item)) + "), true) : false", result -> {
            if ("true".equals(result)) waitingItem = null;
        });
    }

    private void openExternal(Uri uri) {
        if (!"https".equals(uri.getScheme())) return;
        try { startActivity(new Intent(Intent.ACTION_VIEW, uri)); }
        catch (ActivityNotFoundException error) { android.widget.Toast.makeText(this, "لم يُعثر على متصفح", 0).show(); }
    }

    private void updateFullscreen() {
        web.setSystemUiVisibility(readerFullscreen || focusPinned
            ? View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY : 0);
    }

    private void dispatch(String raw) {
        worker.submit(() -> {
            int id = -1;
            try {
                JSONObject call = new JSONObject(raw);
                id = call.getInt("id");
                String operation = call.getString("operation");
                JSONObject data = call.optJSONObject("payload");
                Object result = null;
                switch (operation) {
                    case "google.session.get": result = Secrets.read(this); break;
                    case "google.session.set": Secrets.save(this, data); break;
                    case "vault.list": result = VaultFiles.list(this, data.getString("scope")); break;
                    case "vault.write": VaultFiles.update(this, data.getString("scope"), data.getJSONArray("changes")); break;
                    case "vault.open": runOnUiThread(() -> {
                        String authority = getPackageName() + ".markdown";
                        Intent selector = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
                        selector.putExtra(DocumentsContract.EXTRA_INITIAL_URI, DocumentsContract.buildRootUri(authority, "vault"));
                        try { startActivity(selector); } catch (ActivityNotFoundException ignored) {}
                    }); break;
                    case "browser.open": {
                        Uri uri = Uri.parse(data.getString("url"));
                        if (!"https".equals(uri.getScheme()) || !"accounts.google.com".equals(uri.getHost())) throw new IllegalArgumentException("رابط غير صالح");
                        runOnUiThread(() -> openExternal(uri)); break;
                    }
                    case "system.clear":
                        Reminders.update(this, "local", new JSONArray());
                        getSharedPreferences("hz_system", 0).edit().remove("widgets").apply();
                        runOnUiThread(() -> Widgets.refresh(this)); break;
                    case "system.update":
                        boolean changed = SyncJob.updateSystem(this, data);
                        runOnUiThread(() -> { if (changed) Widgets.refresh(this); runDeepLink(); });
                        break;
                    case "sync.schedule": SyncJob.schedule(this, data.optBoolean("enabled")); break;
                    case "sync.finished": runOnUiThread(() -> SyncJob.finishedUi(data.optBoolean("retry"))); break;
                    case "system.notifications": runOnUiThread(() -> {
                        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 103);
                        else startActivity(new Intent(android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(android.provider.Settings.EXTRA_APP_PACKAGE, getPackageName()));
                    }); break;
                    case "system.pin": {
                        boolean active = data.optBoolean("active");
                        runOnUiThread(() -> {
                            try { if (active) startLockTask(); else stopLockTask(); } catch (Exception ignored) {}
                            focusPinned = active;
                            updateFullscreen();
                        });
                        break;
                    }
                    case "system.fullscreen": {
                        boolean active = data.optBoolean("active");
                        runOnUiThread(() -> { readerFullscreen = active; updateFullscreen(); });
                        break;
                    }
                    case "export.text": {
                        int callbackId = id;
                        runOnUiThread(() -> {
                            try {
                                exportId = callbackId;
                                exportBytes = data.optString("type").equals("image/jpeg")
                                    ? android.util.Base64.decode(data.getString("text"), android.util.Base64.NO_WRAP)
                                    : data.optString("text").getBytes(StandardCharsets.UTF_8);
                                Intent chooser = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                                    .setType(data.optString("type", "text/plain")).putExtra(Intent.EXTRA_TITLE, data.optString("name"));
                                startActivityForResult(chooser, 102);
                            } catch (Exception error) { reply(callbackId, null, error.getMessage()); }
                        });
                        return;
                    }
                    default: throw new IllegalArgumentException("إجراء نظام غير مدعوم");
                }
                reply(id, result, null);
            } catch (Exception error) { reply(id, null, error.getMessage()); }
        });
    }

    private void reply(int id, Object result, String error) {
        runOnUiThread(() -> runtime.reply(id, result, error));
    }

    void runBackgroundSync(android.webkit.ValueCallback<String> result) {
        web.evaluateJavascript("typeof window.hzRunBackgroundSync === 'function' && (window.hzRunBackgroundSync(), true)", result);
    }

    @Override protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code, result, data);
        if (code == 101 && filePicker != null) {
            filePicker.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data));
            filePicker = null;
        } else if (code == 102 && exportId != null) {
            final int id = exportId;
            try {
                if (result == RESULT_OK && data != null) {
                    try (var stream = getContentResolver().openOutputStream(data.getData())) { stream.write(exportBytes); }
                }
                reply(id, null, null);
            } catch (Exception error) { reply(id, null, error.getMessage()); }
            finally { exportBytes = null; exportId = null; }
        }
    }

    @Override protected void onResume() {
        super.onResume();
        if (web != null) web.evaluateJavascript("window.dispatchEvent(new Event('focus'))", null);
    }

    @Override protected void onDestroy() {
        SyncJob.closeUi(this);
        worker.shutdown();
        runtime.close();
        super.onDestroy();
    }
}
