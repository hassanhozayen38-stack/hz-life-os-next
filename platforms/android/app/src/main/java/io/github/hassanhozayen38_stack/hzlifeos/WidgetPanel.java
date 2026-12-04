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
    private boolean authenticated;
    private boolean pinAuthenticated;
    private boolean requestingBiometric;
    private boolean financeVisible;
    private boolean light;
    private int panelTint;

    @Override public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        scope = getIntent().getStringExtra("scope");
        String app = getIntent().getStringExtra("app");
        if (scope == null || !scope.equals(WidgetQueue.scope(this)) || (!"finances".equals(app) && !"knowledge".equals(app))) { finish(); return; }
        finance = "finances".equals(app);
        String item = getIntent().getStringExtra("item");
        light = Widgets.light(this);
        panelTint = finance ? 0xff14b8a6 : 0xffa855f7;
        if (Build.VERSION.SDK_INT >= 31 && getSystemService(WindowManager.class).isCrossWindowBlurEnabled()) {
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_BLUR_BEHIND);
            var attributes = getWindow().getAttributes();
            attributes.setBlurBehindRadius(dp(22));
            attributes.dimAmount = .23f;
            getWindow().setAttributes(attributes);
        }
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);

        var root = new FrameLayout(this);
        root.setOnClickListener(view -> finish());
        var panel = new ScrollView(this);
        panel.setOnClickListener(view -> {});
        panel.setFillViewport(true);
        panel.setBackground(WidgetGlass.panel(panelTint, light, dp(26), dp(1)));
        panel.setClipToOutline(true);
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
        if (finance && "add".equals(item)) transaction();
        else if (finance && canUseBiometric()) {
            start("الماليات");
            var status = text("استخدم البصمة لإظهار الرصيد", 15, muted());
            button("إلغاء", false, this::finish);
            root.post(() -> { if (!isFinishing() && !isDestroyed()) biometricPrompt(status, true); });
        } else if (finance) pinScreen(null);
        else review(false);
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
        button.setBackground(primary
            ? WidgetGlass.rounded(new int[]{WidgetGlass.mix(0xff036275, panelTint, .35f), 0xff075381}, dp(13), dp(1), 0x5586f2fa)
            : inputSurface(false));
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
        field.setContentDescription(hint);
        field.setBackground(inputSurface(false));
        field.setPaddingRelative(dp(13), dp(10), dp(13), dp(10));
        field.setMinHeight(dp(47));
        var params = new LinearLayout.LayoutParams(-1, -2);
        params.topMargin = dp(7);
        body.addView(field, params);
        return field;
    }

    private GradientDrawable inputSurface(boolean child) {
        int base = light ? (child ? 0xffdde5f1 : 0xfff3f7ff) : (child ? 0xff0b1526 : 0xff162339);
        return WidgetGlass.rounded(new int[]{WidgetGlass.alpha(WidgetGlass.mix(base, panelTint, child ? .06f : .10f), 235),
            WidgetGlass.alpha(base, 223)}, dp(13), dp(1), light ? 0x4999aacc : 0x53677c9f);
    }

    private Spinner menu() {
        var spinner = new Spinner(this, Spinner.MODE_DROPDOWN);
        spinner.setBackground(inputSurface(false));
        spinner.setPopupBackgroundDrawable(WidgetGlass.panel(panelTint, light, dp(16), dp(1)));
        spinner.setPaddingRelative(dp(5), 0, dp(5), 0);
        var params = new LinearLayout.LayoutParams(-1, dp(46));
        params.topMargin = dp(7);
        body.addView(spinner, params);
        return spinner;
    }

    private JSONObject financeData(boolean balances) throws Exception {
        if ((balances && !authenticated) || !scope.equals(WidgetQueue.scope(this))) throw new IllegalStateException();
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
        if (WidgetBalance.reveal(this, scope)) finish();
        else balance();
    }

    private void biometricPrompt(TextView status, boolean automatic) {
        if (!canUseBiometric()) return;
        biometric = new CancellationSignal();
        requestingBiometric = true;
        new BiometricPrompt.Builder(this).setTitle("فتح ماليات HZ Life OS")
            .setAllowedAuthenticators(STRONG_BIOMETRIC)
            .setNegativeButton(automatic ? "إلغاء" : "استخدم الرقم السري", getMainExecutor(), (dialog, which) -> { requestingBiometric = false; if (automatic) finish(); })
            .build().authenticate(biometric, getMainExecutor(), new BiometricPrompt.AuthenticationCallback() {
                @Override public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result) {
                    requestingBiometric = false;
                    if (!isFinishing() && !isDestroyed()) unlocked(false);
                }
                @Override public void onAuthenticationError(int code, CharSequence message) {
                    requestingBiometric = false;
                    if (automatic && code == BiometricPrompt.BIOMETRIC_ERROR_USER_CANCELED) { finish(); return; }
                    status.setText(message);
                    if (automatic) button("استخدم الرقم السري", false, () -> pinScreen(null));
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
        if (!creating && config.optBoolean("biometric") && canUseBiometric()) button("استخدم البصمة", false, () -> biometricPrompt(status, false));
        button("إغلاق", false, this::finish);
    }

    private void balance() {
        financeVisible = true;
        start("إجمالي رصيد المحافظ");
        if (!pinAuthenticated && Build.VERSION.SDK_INT >= 31 && !getSystemService(android.app.AlarmManager.class).canScheduleExactAlarms()) {
            text("فعّل «المنبّهات والتذكيرات» عشان الرصيد يظهر في الويدجت ويتخفى تلقائيًا بعد ١٠ دقايق.", 13, muted());
            button("إعدادات المنبّهات والتذكيرات", false, () -> NotificationSetup.open(this, "alarms"));
        }
        try {
            var balances = financeData(true).optJSONArray("balances");
            if (balances == null || balances.length() == 0) text("مفيش محافظ مضافة للإجمالي.", 14, muted());
            else for (int index = 0; index < balances.length(); index++) {
                var row = balances.getJSONObject(index);
                var format = NumberFormat.getCurrencyInstance(Locale.forLanguageTag("ar-EG"));
                try { format.setCurrency(Currency.getInstance(row.getString("currency"))); }
                catch (IllegalArgumentException ignored) { format = NumberFormat.getNumberInstance(Locale.forLanguageTag("ar-EG")); }
                text(format.format(row.getDouble("amount")), 25, ink()).setTypeface(null, Typeface.BOLD);
            }
            button("إضافة معاملة", true, this::transaction);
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
        var field = menu();
        populate(field, options);
        return field;
    }

    private void populate(Spinner field, String[] options) {
        var adapter = new ArrayAdapter<String>(this, android.R.layout.simple_spinner_dropdown_item, options) {
            @Override public View getView(int position, View view, android.view.ViewGroup parent) {
                View item = super.getView(position, view, parent);
                if (item instanceof TextView label) { label.setTextColor(ink()); label.setText(label.getText() + "  ▾"); }
                return item;
            }
        };
        field.setAdapter(adapter);
    }

    private android.widget.AdapterView.OnItemSelectedListener selection(Runnable update) {
        return new android.widget.AdapterView.OnItemSelectedListener() {
            @Override public void onItemSelected(android.widget.AdapterView<?> parent, View view, int position, long id) { update.run(); }
            @Override public void onNothingSelected(android.widget.AdapterView<?> parent) {}
        };
    }

    private View categoryRow(JSONObject node, boolean dropdown) {
        var row = new LinearLayout(this);
        row.setGravity(Gravity.CENTER_VERTICAL);
        row.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
        row.setPadding(dp(7), dp(5), dp(7), dp(5));
        String sub = node.optString("subCategory");
        boolean child = !sub.isBlank();
        var wrapper = new FrameLayout(this);
        var params = new FrameLayout.LayoutParams(-1, -2);
        params.setMarginStart(dp(dropdown && child ? 23 : 4));
        params.setMarginEnd(dp(4));
        params.topMargin = dp(dropdown && !child ? 5 : 2);
        params.bottomMargin = dp(2);
        wrapper.addView(row, params);
        if (dropdown) row.setBackground(inputSurface(child));
        var icon = new android.widget.ImageView(this);
        int drawable = getResources().getIdentifier(node.optString("icon"), "drawable", getPackageName());
        if (drawable != 0) icon.setImageResource(drawable);
        int color;
        try { color = Color.parseColor(node.optString("color")); } catch (IllegalArgumentException invalid) { color = 0xff0369a1; }
        int end = WidgetGlass.mix(color, 0xff08172a, .40f);
        try { end = Color.parseColor(node.optString("colorTo")); } catch (IllegalArgumentException invalid) { }
        icon.setBackground(WidgetGlass.rounded(new int[]{color, end}, dp(15), dp(1), 0x4affffff));
        icon.setPadding(dp(6), dp(6), dp(6), dp(6));
        row.addView(icon, new LinearLayout.LayoutParams(dp(30), dp(30)));
        var name = new TextView(this);
        name.setTextColor(ink());
        name.setText(dropdown ? child ? sub : node.optString("name")
            : node.optString("name") + (child ? " · " + sub : "") + "  ▾");
        name.setTextSize(child ? 13 : 14);
        if (!child) name.setTypeface(null, Typeface.BOLD);
        name.setPadding(dp(8), 0, dp(8), 0);
        row.addView(name);
        return wrapper;
    }

    private void transaction() {
        financeVisible = false;
        start("إضافة معاملة");
        JSONObject dataSnapshot;
        try { dataSnapshot = financeData(false); }
        catch (Exception failure) { dataSnapshot = new JSONObject(); }
        var wallets = dataSnapshot.optJSONArray("wallets");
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
        var tabs = new LinearLayout(this);
        tabs.setOrientation(LinearLayout.HORIZONTAL);
        tabs.setPadding(0, 0, 0, dp(10));
        body.addView(tabs, new LinearLayout.LayoutParams(-1, -2));
        var chosenType = new int[]{0};
        var tabButtons = new Button[3];
        var sourceLabel = text("المحفظة", 12, muted());
        var wallet = select(labels);
        var destination = select(labels);
        destination.setPrompt("إلى محفظة");
        var feeKind = select(new String[]{"رسوم تحويل · اختياري", "رسوم سحب · اختياري"});
        var fee = field("المصاريف (اختياري)", InputType.TYPE_CLASS_NUMBER | InputType.TYPE_NUMBER_FLAG_DECIMAL, 16);
        var amount = field("المبلغ، مثال ١٢٫٥٠", InputType.TYPE_CLASS_NUMBER | InputType.TYPE_NUMBER_FLAG_DECIMAL, 16);
        var debtLabel = text("ربط الدفعة بشخص وخطة سداد", 12, muted());
        var debtPicker = menu();
        debtPicker.setContentDescription("الشخص وخطة السداد");
        var spread = new CheckBox(this);
        spread.setText("وزّع الباقي بالتساوي بعد الدفعة المقدّمة");
        spread.setTextColor(ink());
        spread.setButtonTintList(android.content.res.ColorStateList.valueOf(panelTint));
        spread.setPaddingRelative(dp(3), dp(4), dp(3), dp(4));
        body.addView(spread, new LinearLayout.LayoutParams(-1, -2));
        var debtPlans = dataSnapshot.optJSONArray("debtPlans");
        final JSONArray plans = debtPlans == null ? new JSONArray() : debtPlans;
        var visiblePlans = new java.util.ArrayList<JSONObject>();
        var suggested = new String[]{""};
        var category = menu();
        category.setContentDescription("القسم الرئيسي أو الفرعي");
        var priorities = new LinearLayout(this);
        priorities.setOrientation(LinearLayout.HORIZONTAL);
        body.addView(priorities, new LinearLayout.LayoutParams(-1, -2));
        String[] codes = {"essential", "normal", "leisure"};
        String[] names = {"☺ أساسي", "😐 عادي", "😡 ترفيهي"};
        int[] colors = {0xff128044, 0xff956200, 0xffbb2f56};
        int[] priority = {1};
        Button[] choicesPriority = new Button[3];
        Runnable markPriority = () -> {
            for (int index = 0; index < 3; index++) {
                choicesPriority[index].setSelected(index == priority[0]);
                choicesPriority[index].setBackground(shape(index == priority[0] ? colors[index] : light ? 0xffe4eaf3 : 0xff233250, 10));
                choicesPriority[index].setTextColor(index == priority[0] ? Color.WHITE : ink());
            }
        };
        for (int index = 0; index < codes.length; index++) {
            final int selected = index;
            var option = new Button(this);
            option.setText(names[index]);
            option.setTextSize(12);
            option.setAllCaps(false);
            priorities.addView(option, new LinearLayout.LayoutParams(0, dp(44), 1));
            choicesPriority[index] = option;
            option.setOnClickListener(view -> { priority[0] = selected; markPriority.run(); });
        }
        markPriority.run();
        var catalog = dataSnapshot.optJSONArray("categories");
        final JSONArray categories = catalog == null ? new JSONArray() : catalog;
        Runnable updateDebtMode = () -> {
            int index = debtPicker.getSelectedItemPosition();
            JSONObject plan = index > 0 && index < visiblePlans.size() ? visiblePlans.get(index) : null;
            category.setVisibility(chosenType[0] != 2 && plan == null ? View.VISIBLE : View.GONE);
            priorities.setVisibility(chosenType[0] == 0 && plan == null ? View.VISIBLE : View.GONE);
            spread.setVisibility(plan != null && plan.optBoolean("canSpread") ? View.VISIBLE : View.GONE);
            if (plan == null) { spread.setChecked(false); return; }
            String current = WidgetPin.pinDigits(amount.getText()).trim();
            String preset = BigDecimal.valueOf(plan.optLong("nextCents"), 2).toPlainString();
            if (current.isEmpty() || current.equals(suggested[0])) amount.setText(preset);
            suggested[0] = preset;
            spread.setChecked(plan.optBoolean("canSpread"));
        };
        Runnable applyDebtOptions = () -> {
            var selectedWallet = choices.optJSONObject(wallet.getSelectedItemPosition());
            String currency = selectedWallet == null ? "" : selectedWallet.optString("currency");
            String direction = chosenType[0] == 0 ? "expense" : "income";
            visiblePlans.clear();
            visiblePlans.add(new JSONObject());
            if (chosenType[0] != 2) {
                for (int index = 0; index < plans.length(); index++) {
                    var plan = plans.optJSONObject(index);
                    if (plan != null && direction.equals(plan.optString("type")) &&
                        (plan.optString("currency").isEmpty() || plan.optString("currency").equals(currency))) visiblePlans.add(plan);
                }
            }
            String[] planLabels = visiblePlans.stream().map(plan -> plan.has("id")
                ? plan.optString("person") + " · " + plan.optString("title") : "معاملة عادية").toArray(String[]::new);
            populate(debtPicker, planLabels);
            debtLabel.setVisibility(visiblePlans.size() > 1 ? View.VISIBLE : View.GONE);
            debtPicker.setVisibility(visiblePlans.size() > 1 ? View.VISIBLE : View.GONE);
            updateDebtMode.run();
        };
        Runnable applyTab = () -> {
            boolean spending = chosenType[0] == 0;
            boolean transfer = chosenType[0] == 2;
            sourceLabel.setText(transfer ? "من محفظة" : "المحفظة");
            for (int index = 0; index < tabButtons.length; index++) {
                var tab = tabButtons[index];
                boolean selected = index == chosenType[0];
                tab.setSelected(selected);
                tab.setTextColor(selected ? Color.WHITE : ink());
                tab.setBackground(selected ? shape(0xff1553a4, 11) : inputSurface(false));
            }
            destination.setVisibility(transfer ? View.VISIBLE : View.GONE);
            feeKind.setVisibility(transfer ? View.VISIBLE : View.GONE);
            fee.setVisibility(transfer ? View.VISIBLE : View.GONE);
            category.setVisibility(transfer ? View.GONE : View.VISIBLE);
            var options = new java.util.ArrayList<JSONObject>();
            for (int index = 0; index < categories.length(); index++) {
                var node = categories.optJSONObject(index);
                if (node == null) continue;
                var group = node.optString("group");
                if (spending ? !group.equals("income") : group.equals("income")) options.add(node);
            }
            category.setAdapter(new ArrayAdapter<JSONObject>(this, android.R.layout.simple_spinner_dropdown_item, options) {
                @Override public View getView(int position, View view, android.view.ViewGroup parent) { return categoryRow(getItem(position), false); }
                @Override public View getDropDownView(int position, View view, android.view.ViewGroup parent) { return categoryRow(getItem(position), true); }
            });
            applyDebtOptions.run();
        };
        String[] types = {"مصروف", "إيداع", "تحويل"};
        for (int index = 0; index < types.length; index++) {
            int selected = index;
            var tab = new Button(this);
            tab.setAllCaps(false);
            tab.setText(types[index]);
            tab.setTextSize(13);
            var params = new LinearLayout.LayoutParams(0, dp(44), 1);
            params.setMarginEnd(dp(4));
            tabs.addView(tab, params);
            tabButtons[index] = tab;
            tab.setOnClickListener(view -> { if (chosenType[0] != selected) { chosenType[0] = selected; applyTab.run(); } });
        }
        applyTab.run();
        wallet.setOnItemSelectedListener(selection(applyDebtOptions));
        debtPicker.setOnItemSelectedListener(selection(updateDebtMode));
        category.setOnItemSelectedListener(selection(() -> {
            if (!(category.getSelectedItem() instanceof JSONObject node)) return;
            priority[0] = java.util.List.of(codes).indexOf(node.optString("priority", "normal"));
            if (priority[0] < 0) priority[0] = 1;
            markPriority.run();
        }));
        var note = field("وصف اختياري", InputType.TYPE_CLASS_TEXT, 400);
        var status = text("", 13, muted());
        button("حفظ المعاملة", true, () -> {
            if (!scope.equals(WidgetQueue.scope(this))) { finish(); return; }
            String value = WidgetPin.pinDigits(amount.getText()).trim().replace('٫', '.').replace(',', '.');
            if (!value.matches("(?:[0-9]+(?:\\.[0-9]{0,2})?|\\.[0-9]{1,2})") || new BigDecimal(value).signum() <= 0
                || new BigDecimal(value).compareTo(new BigDecimal("999999999999")) > 0) {
                status.setText("أدخل مبلغًا صحيحًا، بحد أقصى خانتين للقروش.");
                return;
            }
            try {
                int selected = chosenType[0];
                String source = choices.getJSONObject(wallet.getSelectedItemPosition()).getString("id");
                var data = new JSONObject().put("amount", value).put("type", selected == 0 ? "expense" : selected == 1 ? "income" : "transfer")
                    .put("note", note.getText().toString());
                if (selected == 2) {
                    String to = choices.getJSONObject(destination.getSelectedItemPosition()).getString("id");
                    if (to.equals(source)) { status.setText("اختَر محفظة مختلفة للتحويل إليها."); return; }
                    String extra = WidgetPin.pinDigits(fee.getText()).trim().replace('٫', '.').replace(',', '.');
                    if (!extra.isBlank() && !extra.matches("(?:[0-9]+(?:\\.[0-9]{0,2})?|\\.[0-9]{1,2})")) {
                        status.setText("اكتب الرسوم حتى خانتين عشريتين."); return;
                    }
                    data.put("category", "تحويل رصيد").put("toWalletId", to).put("feeAmount", extra)
                        .put("feeCategory", feeKind.getSelectedItemPosition() == 1 ? "رسوم سحب" : "رسوم تحويل");
                } else if (debtPicker.isShown() && debtPicker.getSelectedItemPosition() > 0) {
                    var plan = visiblePlans.get(debtPicker.getSelectedItemPosition());
                    if (new BigDecimal(value).movePointRight(2).compareTo(BigDecimal.valueOf(plan.getLong("remainingCents"))) > 0) {
                        status.setText("المبلغ أكبر من المتبقي في خطة السداد.");
                        return;
                    }
                    data.put("debtId", plan.getString("id")).put("debtSpread", spread.isShown() && spread.isChecked())
                        .put("category", selected == 0 ? "دفع ديون و أقساط" : "استلام ديون و أقساط");
                } else {
                    if (!(category.getSelectedItem() instanceof JSONObject node)) { status.setText("اختَر فئة المعاملة"); return; }
                    data.put("category", node.getString("name")).put("subCategory", node.opt("subCategory"));
                    if (selected == 0) data.put("priority", codes[priority[0]]);
                }
                if (!WidgetQueue.enqueue(this, scope, "finances", source, data)) {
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
