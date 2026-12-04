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

    static synchronized String display(Context context, String account) {
        if (!account.equals(scope) || SystemClock.elapsedRealtime() >= expires ||
            context.getSystemService(KeyguardManager.class).isDeviceLocked()) return null;
        try {
            var snapshot = Secrets.read(context, "widget-finance");
            if (snapshot == null || !account.equals(snapshot.optString("scope"))) return null;
            var totals = snapshot.getJSONObject("data").getJSONArray("balances");
            var label = new StringBuilder();
            for (int index = 0; index < totals.length(); index++) {
                var total = totals.getJSONObject(index);
                if (index > 0) label.append("\n");
                var format = NumberFormat.getCurrencyInstance(Locale.forLanguageTag("ar-EG"));
                try { format.setCurrency(Currency.getInstance(total.getString("currency"))); }
                catch (IllegalArgumentException unknown) { format = NumberFormat.getNumberInstance(Locale.forLanguageTag("ar-EG")); }
                label.append(format.format(total.getDouble("amount")));
            }
            return label.length() == 0 ? "مفيش محافظ ضمن الإجمالي" : label.toString();
        } catch (Exception error) { return null; }
    }

    @Override public void onReceive(Context context, Intent intent) {
        clear();
        Widgets.refresh(context);
    }
}
