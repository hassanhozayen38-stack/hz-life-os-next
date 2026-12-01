package io.github.hassanhozayen38_stack.hzlifeos;

import android.app.Activity;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.hardware.biometrics.BiometricManager;
import android.hardware.biometrics.BiometricPrompt;
import android.os.Build;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.text.InputFilter;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.view.animation.DecelerateInterpolator;
import android.widget.ArrayAdapter;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.Spinner;
import android.widget.TextView;
import org.json.JSONArray;
import org.json.JSONObject;
import java.math.BigDecimal;
import java.text.NumberFormat;
import java.util.Currency;
import java.util.Locale;
import java.util.concurrent.Executors;

public final class WidgetPanel extends Activity {
    private static final int STRONG_BIOMETRIC = 15;
    private final java.util.concurrent.ExecutorService worker = Executors.newSingleThreadExecutor();
    private LinearLayout body;
    private CancellationSignal biometric;
    private String scope;
    private boolean finance;
    private boolean addFirst;
    private boolean authenticated;
    private boolean pinAuthenticated;
    private boolean requestingBiometric;
    private boolean financeVisible;
    private boolean light;

    @Override public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        scope = getIntent().getStringExtra("scope");
        String app = getIntent().getStringExtra("app");
        if (scope == null || !scope.equals(WidgetQueue.scope(this)) || (!"finances".equals(app) && !"knowledge".equals(app))) { finish(); return; }
        finance = "finances".equals(app);
        addFirst = "add".equals(getIntent().getStringExtra("item"));
        light = Widgets.light(this);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);

        var root = new FrameLayout(this);
        root.setOnClickListener(view -> finish());
        var panel = new ScrollView(this);
        panel.setOnClickListener(view -> {});
        panel.setFillViewport(true);
        panel.setBackground(shape(light ? 0xfff8fafc : 0xff111b30, 24));
        var size = new FrameLayout.LayoutParams(Math.min(dp(410), getResources().getDisplayMetrics().widthPixels - dp(28)), -2, Gravity.CENTER);
        size.height = Math.min(dp(finance ? 490 : 390), getResources().getDisplayMetrics().heightPixels * 2 / 3);
        root.addView(panel, size);
        body = new LinearLayout(this);
        body.setGravity(Gravity.CENTER_VERTICAL);
        body.setOrientation(LinearLayout.VERTICAL);
        body.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
        body.setPadding(dp(18), dp(14), dp(18), dp(14));
        panel.addView(body);
        setContentView(root);
        panel.setAlpha(0);
        panel.setTranslationY(dp(20));
        panel.setScaleX(0.96f);
        panel.setScaleY(0.96f);
        panel.animate().alpha(1).translationY(0).scaleX(1).scaleY(1).setDuration(210).setInterpolator(new DecelerateInterpolator()).start();
        if (finance) pinScreen(null); else review(false);
    }

    @Override protected void onStart() {
        super.onStart();
        if (scope != null && !scope.equals(WidgetQueue.scope(this))) finish();
    }

    @Override protected void onStop() {
        super.onStop();
        if (finance && !requestingBiometric && !isFinishing()) {
            authenticated = false;
            pinAuthenticated = false;
            if (financeVisible) pinScreen(null);
        }
    }

    @Override protected void onDestroy() {
        if (biometric != null) biometric.cancel();
        worker.shutdownNow();
        super.onDestroy();
    }

    private int dp(float value) { return Math.round(value * getResources().getDisplayMetrics().density); }
    private int ink() { return light ? 0xff14223b : 0xfff1f5f9; }
    private int muted() { return light ? 0xff475569 : 0xffb5c1d2; }

    private GradientDrawable shape(int color, int radius) {
        var background = new GradientDrawable();
        background.setColor(color);
        background.setCornerRadius(dp(radius));
        return background;
    }

    private TextView text(String value, int size, int color) {
        var label = new TextView(this);
        label.setText(value);
        label.setTextSize(size);
        label.setTextColor(color);
        label.setTextDirection(View.TEXT_DIRECTION_FIRST_STRONG);
        label.setPadding(0, dp(6), 0, dp(6));
        body.addView(label, new LinearLayout.LayoutParams(-1, -2));
        return label;
    }

    private void start(String title) {
        body.removeAllViews();
        text(title, 19, ink()).setTypeface(null, Typeface.BOLD);
    }

    private Button button(String value, boolean primary, Runnable action) {
        var button = new Button(this);
        button.setText(value);
        button.setAllCaps(false);
        button.setTextColor(primary ? Color.WHITE : ink());
        button.setBackground(shape(primary ? 0xff0369a1 : light ? 0xffe4eaf3 : 0xff233250, 12));
        var params = new LinearLayout.LayoutParams(-1, dp(42));
        params.topMargin = dp(6);
        body.addView(button, params);
        button.setOnClickListener(view -> action.run());
        return button;
    }

    private EditText field(String hint, int type, int max) {
        var field = new EditText(this);
        field.setTextColor(ink());
        field.setHintTextColor(muted());
        field.setInputType(type);
        field.setFilters(new InputFilter[]{new InputFilter.LengthFilter(max)});
        field.setHint(hint);
        body.addView(field, new LinearLayout.LayoutParams(-1, -2));
        return field;
    }

    private JSONObject financeData() throws Exception {
        if (!authenticated || !scope.equals(WidgetQueue.scope(this))) throw new IllegalStateException();
        var saved = Secrets.read(this, "widget-finance");
        return saved != null && scope.equals(saved.optString("scope")) ? saved.getJSONObject("data") : new JSONObject();
    }

    private void review(boolean revealed) {
        start("المعرفة والمراجعة");
        var items = Widgets.rows(this, "knowledge");
        if (items.length() == 0) {
            var complete = text("✓  خلّصت مراجعات اليوم", 19, light ? 0xff15803d : 0xff86efac);
            complete.setTypeface(null, Typeface.BOLD);
            button("إغلاق", true, this::finish);
            return;
        }
        var card = items.optJSONObject(0);
        text(items.length() + " بطاقات متبقية", 12, muted());
        text(card.optString("title"), 19, ink());
        if (revealed) {
            text(card.optString("answer"), 16, muted());
            button("تم · البطاقة التالية", true, () -> {
                try {
                    if (WidgetQueue.enqueue(this, scope, "knowledge", card.optString("id"), null)) {
                        Widgets.refresh(this);
                        review(false);
                    } else finish();
                } catch (Exception error) { text("تعذّر حفظ المراجعة", 13, muted()); }
            });
        } else button("إظهار الإجابة", true, () -> review(true));
        button("إغلاق", false, this::finish);
    }

    private boolean canUseBiometric() {
        return Build.VERSION.SDK_INT >= 30 && getSystemService(BiometricManager.class).canAuthenticate(STRONG_BIOMETRIC) == BiometricManager.BIOMETRIC_SUCCESS;
    }

    private void unlocked(boolean withPin) {
        if (!scope.equals(WidgetQueue.scope(this))) { finish(); return; }
        authenticated = true;
        pinAuthenticated = withPin;
        if (addFirst) transaction(null); else balance();
    }

    private void biometricPrompt(TextView status) {
        if (!canUseBiometric()) return;
        biometric = new CancellationSignal();
        requestingBiometric = true;
        new BiometricPrompt.Builder(this).setTitle("فتح ماليات HZ Life OS")
            .setAllowedAuthenticators(STRONG_BIOMETRIC)
            .setNegativeButton("استخدم الرقم السري", getMainExecutor(), (dialog, which) -> requestingBiometric = false)
            .build().authenticate(biometric, getMainExecutor(), new BiometricPrompt.AuthenticationCallback() {
                @Override public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result) {
                    requestingBiometric = false;
                    if (!isFinishing() && !isDestroyed()) unlocked(false);
                }
                @Override public void onAuthenticationError(int code, CharSequence message) {
                    requestingBiometric = false;
                    status.setText(message);
                }
            });
    }

    private void pinScreen(String message) {
        financeVisible = false;
        start("الماليات");
        final JSONObject config;
        try { config = WidgetPin.read(this, scope); }
        catch (Exception error) { text("تعذّر قراءة الرقم السري من الجهاز", 15, muted()); button("إغلاق", false, this::finish); return; }
        boolean creating = config == null;
        text(creating ? "عيّن رقمًا سريًا من ٤ أرقام للماليات على الجهاز." : "أدخل رقمك السري لفتح الماليات.", 14, muted());
        int type = InputType.TYPE_CLASS_NUMBER | InputType.TYPE_NUMBER_VARIATION_PASSWORD;
        var digits = field("الرقم السري", type, 4);
        var confirm = creating ? field("تأكيد الرقم السري", type, 4) : null;
        CheckBox enableBiometric = null;
        if (creating && canUseBiometric()) {
            enableBiometric = new CheckBox(this);
            enableBiometric.setText("السماح بالفتح بالبصمة");
            enableBiometric.setTextColor(ink());
            body.addView(enableBiometric);
        }
        final CheckBox biometricToggle = enableBiometric;
        var status = text(message == null ? "" : message, 13, muted());
        final Button[] submit = new Button[1];
        submit[0] = button(creating ? "حفظ الرقم وفتح الماليات" : "فتح الماليات", true, () -> {
            String value = WidgetPin.pinDigits(digits.getText());
            if (!value.matches("[0-9]{4}")) { status.setText("الرقم السري لازم يكون ٤ أرقام."); return; }
            if (confirm != null && !value.equals(WidgetPin.pinDigits(confirm.getText()))) { status.setText("الرقمان مختلفان."); return; }
            boolean bio = biometricToggle != null && biometricToggle.isChecked();
            submit[0].setEnabled(false);
            worker.execute(() -> {
                try {
                    if (creating) WidgetPin.create(this, scope, value, bio);
                    boolean allowed = creating || WidgetPin.verify(this, scope, value);
                    runOnUiThread(() -> {
                        if (isFinishing() || isDestroyed()) return;
                        if (allowed) {
                            ((android.view.inputmethod.InputMethodManager) getSystemService(INPUT_METHOD_SERVICE)).hideSoftInputFromWindow(digits.getWindowToken(), 0);
                            unlocked(true);
                        } else {
                            submit[0].setEnabled(true);
                            long delay = WidgetPin.lockedUntil(this, scope) - System.currentTimeMillis();
                            status.setText(delay > 0 ? "حاول تاني بعد " + ((delay + 999) / 1000) + " ثانية." : "الرقم السري غير صحيح.");
                        }
                    });
                } catch (Exception error) { runOnUiThread(() -> { submit[0].setEnabled(true); status.setText("تعذّر فتح الماليات."); }); }
            });
        });
        if (!creating && config.optBoolean("biometric") && canUseBiometric()) button("استخدم البصمة", false, () -> biometricPrompt(status));
        button("إغلاق", false, this::finish);
    }

    private void balance() {
        financeVisible = true;
        start("إجمالي رصيد المحافظ");
        try {
            var balances = financeData().optJSONArray("balances");
            if (balances == null || balances.length() == 0) text("مفيش محافظ مضافة للإجمالي.", 14, muted());
            else for (int index = 0; index < balances.length(); index++) {
                var row = balances.getJSONObject(index);
                var format = NumberFormat.getCurrencyInstance(Locale.forLanguageTag("ar-EG"));
                try { format.setCurrency(Currency.getInstance(row.getString("currency"))); }
                catch (IllegalArgumentException ignored) { format = NumberFormat.getNumberInstance(Locale.forLanguageTag("ar-EG")); }
                text(format.format(row.getDouble("amount")), 25, ink()).setTypeface(null, Typeface.BOLD);
            }
            button("إضافة معاملة", true, () -> transaction(null));
            if (pinAuthenticated && canUseBiometric()) {
                var config = WidgetPin.read(this, scope);
                boolean biometricEnabled = config != null && config.optBoolean("biometric");
                button(biometricEnabled ? "إيقاف الفتح بالبصمة" : "تفعيل الفتح بالبصمة", false, () -> {
                    try { WidgetPin.biometrics(this, scope, !biometricEnabled); balance(); }
                    catch (Exception error) { text("تعذّر تغيير إعداد البصمة", 13, muted()); }
                });
            }
        } catch (Exception error) { text("تعذّر إظهار الرصيد", 14, muted()); }
        button("إغلاق", false, this::finish);
    }

    private Spinner select(String[] options) {
        var field = new Spinner(this);
        var adapter = new ArrayAdapter<String>(this, android.R.layout.simple_spinner_dropdown_item, options) {
            @Override public View getView(int position, View view, android.view.ViewGroup parent) {
                View item = super.getView(position, view, parent);
                if (item instanceof TextView label) label.setTextColor(ink());
                return item;
            }
        };
        field.setAdapter(adapter);
        body.addView(field, new LinearLayout.LayoutParams(-1, dp(40)));
        return field;
    }

    private void transaction(String error) {
        financeVisible = true;
        start("إضافة معاملة");
        JSONArray wallets;
        try { wallets = financeData().optJSONArray("wallets"); }
        catch (Exception failure) { wallets = null; }
        if (wallets == null || wallets.length() == 0) {
            text("أضف محفظة أولًا من التطبيق.", 15, muted());
            button("إغلاق", false, this::finish);
            return;
        }
        final JSONArray choices = wallets;
        var labels = new String[wallets.length()];
        for (int i = 0; i < labels.length; i++) {
            var wallet = wallets.optJSONObject(i);
            labels[i] = wallet.optString("name") + " · " + wallet.optString("currency");
        }
        text("المحفظة", 12, muted());
        var wallet = select(labels);
        var type = select(new String[]{"مصروف", "دخل"});
        var amount = field("المبلغ، مثال ١٢٫٥٠", InputType.TYPE_CLASS_NUMBER | InputType.TYPE_NUMBER_FLAG_DECIMAL, 16);
        var category = field("الفئة", InputType.TYPE_CLASS_TEXT, 80);
        var note = field("وصف اختياري", InputType.TYPE_CLASS_TEXT, 400);
        var status = text(error == null ? "" : error, 13, muted());
        button("حفظ المعاملة", true, () -> {
            if (!authenticated) return;
            String value = WidgetPin.pinDigits(amount.getText()).trim().replace('٫', '.').replace(',', '.');
            if (!value.matches("(?:[0-9]+(?:\\.[0-9]{0,2})?|\\.[0-9]{1,2})") || new BigDecimal(value).signum() <= 0
                || new BigDecimal(value).compareTo(new BigDecimal("999999999999")) > 0) {
                status.setText("أدخل مبلغًا صحيحًا، بحد أقصى خانتين للقروش.");
                return;
            }
            try {
                var data = new JSONObject().put("amount", value).put("type", type.getSelectedItemPosition() == 0 ? "expense" : "income")
                    .put("category", category.getText().toString()).put("note", note.getText().toString());
                if (!WidgetQueue.enqueue(this, scope, "finances", choices.getJSONObject(wallet.getSelectedItemPosition()).getString("id"), data)) {
                    finish();
                    return;
                }
                start("✓ تم تسجيل المعاملة");
                button("إغلاق", true, this::finish);
            } catch (Exception failure) { status.setText("تعذّر حفظ المعاملة."); }
        });
        button("إلغاء", false, this::finish);
    }
}
