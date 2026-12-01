package io.github.hassanhozayen38_stack.hzlifeos;

import android.content.Context;
import android.net.Uri;
import android.webkit.WebMessage;
import android.webkit.WebMessagePort;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import org.json.JSONObject;
import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.function.Consumer;

final class WebRuntime {
    private static final String HOST = "app.hzlife.invalid";
    private static final String ORIGIN = "https://" + HOST;
    final WebView web;
    private WebMessagePort bridge;

    private static String readUtf8(InputStream stream) throws java.io.IOException {
        var bytes = new java.io.ByteArrayOutputStream();
        byte[] buffer = new byte[16384];
        for (int count; (count = stream.read(buffer)) != -1;) bytes.write(buffer, 0, count);
        return new String(bytes.toByteArray(), StandardCharsets.UTF_8);
    }

    WebRuntime(Context context, Consumer<Uri> external, Consumer<String> receive) {
        web = new WebView(context);
        web.setBackgroundColor(0xff090e1a);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(false);
        web.getSettings().setMediaPlaybackRequiresUserGesture(true);
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                if (!HOST.equals(url.getHost())) return null;
                String route = url.getPath();
                if (route == null || route.contains("..")) return null;
                try {
                    if (route.equals("/") || route.equals("/index.html")) {
                        try (InputStream source = context.getAssets().open("web/index.html"); InputStream bootstrap = context.getAssets().open("bridge.js")) {
                            String html = readUtf8(source);
                            String script = readUtf8(bootstrap);
                            html = html.replace("<head>", "<head><script>" + script + "</script>");
                            return new WebResourceResponse("text/html", "UTF-8", new ByteArrayInputStream(html.getBytes(StandardCharsets.UTF_8)));
                        }
                    }
                    String type = route.endsWith(".js") || route.endsWith(".mjs") ? "text/javascript"
                        : route.endsWith(".css") ? "text/css" : route.endsWith(".png") ? "image/png"
                        : route.endsWith(".svg") ? "image/svg+xml" : route.endsWith(".woff2") ? "font/woff2" : "application/octet-stream";
                    return new WebResourceResponse(type, null, context.getAssets().open("web/" + route.substring(1)));
                } catch (Exception error) {
                    return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", java.util.Collections.emptyMap(), null);
                }
            }

            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                if (!request.isForMainFrame() || HOST.equals(request.getUrl().getHost())) return false;
                external.accept(request.getUrl());
                return true;
            }

            @Override public void onPageFinished(WebView view, String url) {
                if (!url.startsWith(ORIGIN + "/")) return;
                if (bridge != null) bridge.close();
                WebMessagePort[] ports = view.createWebMessageChannel();
                bridge = ports[0];
                bridge.setWebMessageCallback(new WebMessagePort.WebMessageCallback() {
                    @Override public void onMessage(WebMessagePort port, WebMessage event) { receive.accept(event.getData()); }
                });
                view.postWebMessage(new WebMessage("hz-native-channel", new WebMessagePort[]{ports[1]}), Uri.parse(ORIGIN));
            }
        });
    }

    void load(boolean background) { load(background, false); }

    void load(boolean background, boolean widget) {
        web.loadUrl(ORIGIN + (background ? "/?backgroundSync=1" + (widget ? "&widget=1" : "") : "/"));
    }

    void reply(int id, Object result, String error) {
        if (bridge == null) return;
        try {
            JSONObject answer = new JSONObject().put("id", id);
            if (error != null) answer.put("error", error);
            else answer.put("value", result == null ? JSONObject.NULL : result);
            bridge.postMessage(new WebMessage(answer.toString()));
        } catch (Exception ignored) {}
    }

    void close() {
        if (bridge != null) bridge.close();
        bridge = null;
        web.destroy();
    }
}
