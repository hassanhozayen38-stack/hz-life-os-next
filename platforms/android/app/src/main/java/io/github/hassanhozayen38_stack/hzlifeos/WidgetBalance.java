package io.github.hassanhozayen38_stack.hzlifeos;

import android.app.AlarmManager;
import android.app.KeyguardManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import java.text.NumberFormat;
import org.json.JSONArray;
import org.json.JSONObject;
import java.util.Currency;
import java.util.Locale;

public final class WidgetBalance extends BroadcastReceiver {
    private static final long DURATION = 10 * 60_000L;
    private static final Handler MAIN = new Handler(Looper.getMainLooper());
    private static String scope;
    private static long expires;

    static synchronized boolean reveal(Context context, String account) {
        if (!account.equals(WidgetQueue.scope(context)) || context.getSystemService(KeyguardManager.class).isDeviceLocked()) return false;
        var manager = context.getSystemService(AlarmManager.class);
        if (Build.VERSION.SDK_INT >= 31 && !manager.canScheduleExactAlarms()) return false;
        var expiry = new Intent(context, WidgetBalance.class).setAction("hz.widget.hideBalance");
        var pending = PendingIntent.getBroadcast(context, 0, expiry, PendingIntent.FLAG_IMMUTABLE);
        long until = SystemClock.elapsedRealtime() + DURATION;
        try {
            manager.setExactAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP, until, pending);
        } catch (SecurityException revoked) { return false; }
        scope = account;
        expires = until;
        MAIN.postDelayed(() -> Widgets.refresh(context.getApplicationContext()), DURATION);
        Widgets.refresh(context);
        return true;
    }

    static synchronized void clear() {
        scope = null;
        expires = 0;
    }

    private static boolean visible(Context context, String account) {
        return account.equals(scope) && SystemClock.elapsedRealtime() < expires &&
            !context.getSystemService(KeyguardManager.class).isDeviceLocked();
    }

    private static JSONObject data(Context context, String account) throws Exception {
        var snapshot = Secrets.read(context, "widget-finance");
        return snapshot != null && account.equals(snapshot.optString("scope")) ? snapshot.getJSONObject("data") : new JSONObject();
    }

    private static String money(JSONObject value, String key) throws Exception {
        var format = NumberFormat.getCurrencyInstance(Locale.forLanguageTag("ar-EG"));
        try { format.setCurrency(Currency.getInstance(value.optString("currency"))); }
        catch (IllegalArgumentException unknown) { format = NumberFormat.getNumberInstance(Locale.forLanguageTag("ar-EG")); }
        return format.format(value.getDouble(key));
    }

    static synchronized String display(Context context, String account) {
        if (!visible(context, account)) return null;
        try {
            var totals = data(context, account).optJSONArray("balances");
            if (totals == null) return null;
            var label = new StringBuilder();
            for (int index = 0; index < totals.length(); index++) {
                if (index > 0) label.append("\n");
                label.append(money(totals.getJSONObject(index), "amount"));
            }
            return label.length() == 0 ? "مفيش محافظ ضمن الإجمالي" : label.toString();
        } catch (Exception error) { return null; }
    }

    static synchronized JSONArray wallets(Context context, String account, boolean showAmounts) {
        var result = new JSONArray();
        try {
            var wallets = data(context, account).optJSONArray("wallets");
            if (wallets == null) return result;
            boolean reveal = showAmounts && visible(context, account);
            for (int index = 0; index < wallets.length() && index < 3; index++) {
                var wallet = wallets.getJSONObject(index);
                var item = new JSONObject().put("name", wallet.optString("name"));
                if (reveal && wallet.has("balance")) item.put("amount", money(wallet, "balance"));
                result.put(item);
            }
        } catch (Exception ignored) {}
        return result;
    }

    @Override public void onReceive(Context context, Intent intent) {
        clear();
        Widgets.refresh(context);
    }
}
