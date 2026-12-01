package io.github.hassanhozayen38_stack.hzlifeos;

import android.content.Context;
import android.util.Base64;
import org.json.JSONObject;
import java.security.MessageDigest;
import java.security.SecureRandom;
import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.PBEKeySpec;

final class WidgetPin {
    static String pinDigits(CharSequence value) {
        var normalized = new StringBuilder();
        for (int i = 0; i < value.length(); i++) {
            int digit = Character.digit(value.charAt(i), 10);
            normalized.append(digit >= 0 ? (char) ('0' + digit) : value.charAt(i));
        }
        return normalized.toString();
    }

    private static String slot(String scope) { return "widget-pin." + scope; }

    static JSONObject read(Context context, String scope) throws Exception { return Secrets.read(context, slot(scope)); }

    static void create(Context context, String scope, String digits, boolean biometric) throws Exception {
        if (!digits.matches("[0-9]{4}") || read(context, scope) != null) throw new IllegalArgumentException();
        byte[] salt = new byte[24];
        new SecureRandom().nextBytes(salt);
        Secrets.save(context, slot(scope), new JSONObject().put("salt", Base64.encodeToString(salt, Base64.NO_WRAP))
            .put("hash", Base64.encodeToString(derive(digits, salt), Base64.NO_WRAP)).put("biometric", biometric));
    }

    private static byte[] derive(String digits, byte[] salt) throws Exception {
        var spec = new PBEKeySpec(digits.toCharArray(), salt, 150_000, 256);
        try { return SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).getEncoded(); }
        finally { spec.clearPassword(); }
    }

    static long lockedUntil(Context context, String scope) {
        return context.getSharedPreferences("hz_pin_attempts", 0).getLong(scope + ".until", 0L);
    }

    static synchronized boolean verify(Context context, String scope, String digits) throws Exception {
        if (lockedUntil(context, scope) > System.currentTimeMillis()) return false;
        var saved = read(context, scope);
        if (saved == null || !digits.matches("[0-9]{4}")) return false;
        var hash = derive(digits, Base64.decode(saved.getString("salt"), Base64.NO_WRAP));
        var expected = Base64.decode(saved.getString("hash"), Base64.NO_WRAP);
        var prefs = context.getSharedPreferences("hz_pin_attempts", 0);
        if (MessageDigest.isEqual(hash, expected)) {
            prefs.edit().remove(scope + ".until").remove(scope + ".count").commit();
            return true;
        }
        int failures = prefs.getInt(scope + ".count", 0) + 1;
        var edit = prefs.edit().putInt(scope + ".count", failures);
        if (failures >= 5) edit.putLong(scope + ".until", System.currentTimeMillis() + 30_000L * (1L << Math.min(5, failures - 5)));
        edit.commit();
        return false;
    }

    static void biometrics(Context context, String scope, boolean enabled) throws Exception {
        var saved = read(context, scope);
        if (saved != null) Secrets.save(context, slot(scope), saved.put("biometric", enabled));
    }
}
