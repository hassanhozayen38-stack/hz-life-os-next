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
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.widget.FrameLayout;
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
    private FrameLayout frame;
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
        frame = new FrameLayout(this);
        frame.addView(web, new FrameLayout.LayoutParams(-1, -1));
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            frame.setOnApplyWindowInsetsListener((view, insets) -> {
                var edges = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                view.setPadding(edges.left, edges.top, edges.right, edges.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);
        setContentView(frame);
        frame.requestApplyInsets();
        updateFullscreen();
        waitingItem = getIntent();
        runtime.load(false);
        Reminders.channel(this);
        NotificationSetup.requestPermissionIfNeeded(this);
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT,
                this::handleBackNavigation
            );
        }
    }

    private void handleBackNavigation() {
        if (web == null) {
            finish();
            return;
        }
        web.evaluateJavascript("window.hzHandleBack ? Boolean(window.hzHandleBack()) : false", result -> {
            if (!"true".equals(result)) {
                finish();
            }
        });
    }

    @Override @SuppressWarnings("deprecation") public void onBackPressed() {
        handleBackNavigation();
    }

    @Override public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == 103) {
            Reminders.rescheduleAll(this);
            if (web != null) web.evaluateJavascript("window.dispatchEvent(new Event('focus'))", null);
        }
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
        boolean immersive = readerFullscreen || focusPinned;
        boolean light = "light".equals(getSharedPreferences("hz_system", 0).getString("theme", "dark"));
        frame.setBackgroundColor(light ? 0xfff8fafc : 0xff090e1a);
        if (Build.VERSION.SDK_INT >= 30) {
            var controller = getWindow().getInsetsController();
            if (controller == null) return;
            int appearance = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
            controller.setSystemBarsAppearance(light ? appearance : 0, appearance);
            controller.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            if (immersive) controller.hide(WindowInsets.Type.systemBars());
            else controller.show(WindowInsets.Type.systemBars());
        } else {
            getWindow().setStatusBarColor(light ? 0xfff8fafc : 0xff090e1a);
            getWindow().setNavigationBarColor(light ? 0xfff8fafc : 0xff090e1a);
            int flags = light ? View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR : 0;
            if (immersive) flags |= View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY;
            getWindow().getDecorView().setSystemUiVisibility(flags);
        }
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
                    case "google.session.clear": getSharedPreferences("hz_secrets", 0).edit().remove("google").commit(); break;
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
                    case "widgets.scope": result = WidgetQueue.scope(this); break;
                    case "widgets.pending": result = WidgetQueue.pending(this, data.getString("scope")); break;
                    case "widgets.acknowledge":
                        WidgetQueue.acknowledge(this, data);
                        runOnUiThread(() -> Widgets.refresh(this));
                        break;
                    case "system.clear":
                        SyncJob.workspaceChanging(this);
                        WidgetBalance.clear();
                        Reminders.update(this, "local", new JSONArray());
                        FocusWidget.clear(this);
                        getSharedPreferences("hz_system", 0).edit().remove("widgets").apply();
                        runOnUiThread(() -> Widgets.refresh(this)); break;
                    case "system.update":
                        boolean changed = SyncJob.updateSystem(this, data);
                        runOnUiThread(() -> { if (changed) { Widgets.refresh(this); updateFullscreen(); } runDeepLink(); });
                        break;
                    case "sync.schedule": SyncJob.schedule(this, data.optBoolean("enabled")); break;
                    case "sync.finished": runOnUiThread(() -> SyncJob.finishedUi(data.optBoolean("retry"))); break;
                    case "updates.info": result = NativeUpdate.info(this); break;
                    case "updates.status": result = NativeUpdate.status(this); break;
                    case "updates.install":
                        NativeUpdate.install(this, data);
                        result = NativeUpdate.status(this);
                        break;
                    case "notifications.status": result = NotificationSetup.status(this); break;
                    case "notifications.open": runOnUiThread(() -> NotificationSetup.open(this, data.optString("step"))); break;
                    case "notifications.test": Reminders.test(this); break;
                    case "system.notifications": runOnUiThread(() -> NotificationSetup.open(this, "notifications")); break;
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
                    case "system.icon": {
                        String hex = data.optString("hex", "#0ea5e9");
                        String png = data.optString("png", "");
                        runOnUiThread(() -> {
                            try {
                                int color = android.graphics.Color.parseColor(hex);
                                android.graphics.Bitmap bmp = null;
                                if (png.startsWith("data:image/png;base64,")) {
                                    byte[] rawPng = android.util.Base64.decode(png.substring("data:image/png;base64,".length()), android.util.Base64.DEFAULT);
                                    bmp = android.graphics.BitmapFactory.decodeByteArray(rawPng, 0, rawPng.length);
                                }
                                if (Build.VERSION.SDK_INT >= 33) {
                                    var builder = new android.app.ActivityManager.TaskDescription.Builder()
                                        .setLabel("HZ Life OS")
                                        .setPrimaryColor(color);
                                    setTaskDescription(builder.build());
                                } else {
                                    @SuppressWarnings("deprecation")
                                    var desc = new android.app.ActivityManager.TaskDescription("HZ Life OS", bmp, color);
                                    setTaskDescription(desc);
                                }
                            } catch (Exception ignored) {}
                        });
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

    void runBackgroundSync(boolean widget, android.webkit.ValueCallback<String> result) {
        web.evaluateJavascript("typeof window.hzRunBackgroundSync === 'function' && (window.hzRunBackgroundSync(" + widget + "), true)", result);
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
        Reminders.recheckAlarmAccess(this);
        if (WidgetQueue.hasPending(this)) SyncJob.requestWidgets(this);
        if (web != null) web.evaluateJavascript("window.dispatchEvent(new Event('focus'))", null);
    }

    @Override protected void onDestroy() {
        SyncJob.closeUi(this);
        worker.shutdown();
        runtime.close();
        super.onDestroy();
    }
}
