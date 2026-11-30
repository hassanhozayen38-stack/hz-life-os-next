package io.github.hassanhozayen38_stack.hzlifeos;

import android.content.Context;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.Comparator;

final class VaultFiles {
    private VaultFiles() {}

    static File root(Context context, String scope) throws Exception {
        byte[] hash = MessageDigest.getInstance("SHA-256").digest(scope.getBytes(StandardCharsets.UTF_8));
        StringBuilder key = new StringBuilder();
        for (byte value : hash) key.append(String.format("%02x", value & 255));
        File directory = new File(context.getFilesDir(), "vaults/" + key);
        if (!directory.isDirectory() && !directory.mkdirs()) throw new IOException("تعذر فتح مجلد Markdown");
        return directory;
    }

    static File path(File root, String path) throws IOException {
        if (path.length() > 240 || path.indexOf('\\') >= 0) throw new IOException("مسار غير صالح");
        for (String part : path.split("/", -1)) {
            if (part.isEmpty() || part.startsWith(".") || part.chars().anyMatch(c -> c < 32)) throw new IOException("مسار غير صالح");
        }
        File file = new File(root, path).getCanonicalFile();
        if (!file.getPath().startsWith(root.getCanonicalPath() + File.separator)) throw new IOException("مسار غير صالح");
        return file;
    }

    static boolean isAttachment(String path) {
        return path.matches("Attachments/crop-[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}\\.jpg");
    }

    static String read(File file, String path) throws IOException {
        if (file.length() > 12L * 1024 * 1024) throw new IOException("ملف Markdown كبير جدًا");
        byte[] content = Files.readAllBytes(file.toPath());
        return isAttachment(path) ? android.util.Base64.encodeToString(content, android.util.Base64.NO_WRAP) : new String(content, StandardCharsets.UTF_8);
    }

    static void walk(File root, File directory, JSONArray results) throws Exception {
        File[] files = directory.listFiles();
        if (files == null) return;
        Arrays.sort(files, Comparator.comparing(File::getName));
        for (File file : files) {
            if (file.getName().startsWith(".")) continue;
            if (file.isDirectory()) walk(root, file, results);
            else {
                String path = root.toPath().relativize(file.toPath()).toString();
                if (path.endsWith(".md") || isAttachment(path)) results.put(new JSONObject().put("path", path).put("text", read(file, path)));
            }
        }
    }

    static synchronized JSONArray list(Context context, String scope) throws Exception {
        JSONArray results = new JSONArray();
        File root = root(context, scope);
        walk(root, root, results);
        return results;
    }

    static synchronized void update(Context context, String scope, JSONArray changes) throws Exception {
        File root = root(context, scope);
        for (int i = 0; i < changes.length(); i++) {
            JSONObject change = changes.getJSONObject(i);
            JSONObject before = change.optJSONObject("before");
            JSONObject after = change.optJSONObject("after");
            if (before != null) {
                File file = path(root, before.getString("path"));
                if (!file.isFile() || !read(file, before.getString("path")).equals(before.getString("text"))) throw new IOException("تغيّر الملف محليًا. ستُعاد القراءة.");
            }
            if (after != null && (before == null || !before.getString("path").equals(after.getString("path")))) {
                if (path(root, after.getString("path")).exists()) throw new IOException("مسار الملف مستخدم بالفعل");
            }
        }
        for (int i = 0; i < changes.length(); i++) {
            JSONObject change = changes.getJSONObject(i);
            JSONObject before = change.optJSONObject("before");
            JSONObject after = change.optJSONObject("after");
            if (after != null) {
                File file = path(root, after.getString("path"));
                File directory = file.getParentFile();
                if (!directory.isDirectory() && !directory.mkdirs()) throw new IOException("تعذر إنشاء المجلد");
                File temporary = File.createTempFile(".hz-write-", ".tmp", directory);
                try {
                    String content = after.getString("text");
                    byte[] bytes = isAttachment(after.getString("path"))
                        ? android.util.Base64.decode(content, android.util.Base64.NO_WRAP) : content.getBytes(StandardCharsets.UTF_8);
                    Files.write(temporary.toPath(), bytes);
                    Files.move(temporary.toPath(), file.toPath(), StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
                } finally { temporary.delete(); }
            }
            if (before != null && (after == null || !before.getString("path").equals(after.getString("path")))) {
                Files.delete(path(root, before.getString("path")).toPath());
            }
        }
    }
}
