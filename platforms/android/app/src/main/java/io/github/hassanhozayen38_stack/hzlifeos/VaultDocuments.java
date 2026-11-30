package io.github.hassanhozayen38_stack.hzlifeos;

import android.database.Cursor;
import android.database.MatrixCursor;
import android.os.CancellationSignal;
import android.os.ParcelFileDescriptor;
import android.provider.DocumentsContract;
import android.provider.DocumentsProvider;
import android.webkit.MimeTypeMap;
import java.io.File;
import java.io.FileNotFoundException;
import java.io.IOException;
import java.nio.file.Files;
import java.util.Comparator;

public class VaultDocuments extends DocumentsProvider {
    private static final String ROOT = "vault";
    private static final String[] ROOT_COLUMNS = {
        DocumentsContract.Root.COLUMN_ROOT_ID, DocumentsContract.Root.COLUMN_DOCUMENT_ID,
        DocumentsContract.Root.COLUMN_TITLE, DocumentsContract.Root.COLUMN_FLAGS, DocumentsContract.Root.COLUMN_ICON
    };
    private static final String[] COLUMNS = {
        DocumentsContract.Document.COLUMN_DOCUMENT_ID, DocumentsContract.Document.COLUMN_DISPLAY_NAME,
        DocumentsContract.Document.COLUMN_MIME_TYPE, DocumentsContract.Document.COLUMN_FLAGS,
        DocumentsContract.Document.COLUMN_SIZE, DocumentsContract.Document.COLUMN_LAST_MODIFIED
    };

    @Override public boolean onCreate() { return true; }

    private File root() throws FileNotFoundException {
        try { return VaultFiles.root(getContext(), getContext().getSharedPreferences("hz_system", 0).getString("active", "local")); }
        catch (Exception error) { throw new FileNotFoundException("Vault unavailable"); }
    }

    private String rootId() throws FileNotFoundException {
        return ROOT + ":" + root().getName();
    }

    private File document(String id) throws FileNotFoundException {
        String prefix = rootId();
        if (id.equals(prefix)) return root();
        if (!id.startsWith(prefix + "/")) throw new FileNotFoundException("Account changed");
        try {
            File file = VaultFiles.path(root(), id.substring(prefix.length() + 1));
            if (!file.exists()) throw new FileNotFoundException(id);
            return file;
        } catch (IOException error) { throw new FileNotFoundException(id); }
    }

    private String id(File file) throws FileNotFoundException {
        return file.equals(root()) ? rootId() : rootId() + "/" + root().toPath().relativize(file.toPath());
    }

    @Override public Cursor queryRoots(String[] projection) throws FileNotFoundException {
        MatrixCursor result = new MatrixCursor(projection == null ? ROOT_COLUMNS : projection);
        result.newRow().add(DocumentsContract.Root.COLUMN_ROOT_ID, ROOT)
            .add(DocumentsContract.Root.COLUMN_DOCUMENT_ID, rootId())
            .add(DocumentsContract.Root.COLUMN_TITLE, "HZ Life OS")
            .add(DocumentsContract.Root.COLUMN_ICON, R.drawable.hz_logo)
            .add(DocumentsContract.Root.COLUMN_FLAGS, DocumentsContract.Root.FLAG_SUPPORTS_CREATE | DocumentsContract.Root.FLAG_LOCAL_ONLY);
        return result;
    }

    @Override public Cursor queryDocument(String documentId, String[] projection) throws FileNotFoundException {
        MatrixCursor result = new MatrixCursor(projection == null ? COLUMNS : projection);
        add(result, document(documentId));
        return result;
    }

    @Override public Cursor queryChildDocuments(String parent, String[] projection, String sort) throws FileNotFoundException {
        MatrixCursor result = new MatrixCursor(projection == null ? COLUMNS : projection);
        File[] children = document(parent).listFiles();
        if (children != null) for (File file : children) if (!file.getName().startsWith(".")) add(result, file);
        return result;
    }

    private void add(MatrixCursor rows, File file) throws FileNotFoundException {
        boolean directory = file.isDirectory();
        int flags = directory ? DocumentsContract.Document.FLAG_DIR_SUPPORTS_CREATE : DocumentsContract.Document.FLAG_SUPPORTS_WRITE;
        if (!file.equals(root())) flags |= DocumentsContract.Document.FLAG_SUPPORTS_RENAME | DocumentsContract.Document.FLAG_SUPPORTS_DELETE;
        rows.newRow().add(DocumentsContract.Document.COLUMN_DOCUMENT_ID, id(file))
            .add(DocumentsContract.Document.COLUMN_DISPLAY_NAME, file.equals(root()) ? "Markdown" : file.getName())
            .add(DocumentsContract.Document.COLUMN_MIME_TYPE, directory ? DocumentsContract.Document.MIME_TYPE_DIR : file.getName().endsWith(".jpg") ? "image/jpeg" : "text/markdown")
            .add(DocumentsContract.Document.COLUMN_FLAGS, flags).add(DocumentsContract.Document.COLUMN_SIZE, file.length())
            .add(DocumentsContract.Document.COLUMN_LAST_MODIFIED, file.lastModified());
    }

    @Override public ParcelFileDescriptor openDocument(String id, String mode, CancellationSignal signal) throws FileNotFoundException {
        return ParcelFileDescriptor.open(document(id), ParcelFileDescriptor.parseMode(mode));
    }

    @Override public boolean isChildDocument(String parentId, String documentId) {
        return documentId.startsWith(parentId + "/");
    }

    private File child(File parent, String name) throws IOException {
        if (name.contains("/") || name.contains("\\") || name.startsWith(".") || name.trim().isEmpty()) throw new IOException("Invalid name");
        return VaultFiles.path(root(), root().toPath().relativize(new File(parent, name).toPath()).toString());
    }

    @Override public String createDocument(String parent, String mime, String name) throws FileNotFoundException {
        try {
            File file = child(document(parent), name);
            if (DocumentsContract.Document.MIME_TYPE_DIR.equals(mime)) Files.createDirectory(file.toPath());
            else Files.createFile(file.toPath());
            return id(file);
        } catch (IOException error) { throw new FileNotFoundException(error.getMessage()); }
    }

    @Override public String renameDocument(String documentId, String name) throws FileNotFoundException {
        try {
            File original = document(documentId);
            if (original.equals(root())) throw new IOException("Root cannot be renamed");
            File moved = child(original.getParentFile(), name);
            Files.move(original.toPath(), moved.toPath());
            return id(moved);
        } catch (IOException error) { throw new FileNotFoundException(error.getMessage()); }
    }

    @Override public void deleteDocument(String documentId) throws FileNotFoundException {
        File file = document(documentId);
        if (file.equals(root())) throw new FileNotFoundException("Root cannot be deleted");
        try (var entries = Files.walk(file.toPath())) {
            for (var entry : entries.sorted(Comparator.reverseOrder()).toArray(java.nio.file.Path[]::new)) Files.delete(entry);
        } catch (IOException error) { throw new FileNotFoundException(error.getMessage()); }
    }
}
