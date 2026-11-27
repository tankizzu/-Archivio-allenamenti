package it.tankizzu.allenamenti;

import android.app.Activity;
import android.content.ClipData;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Bundle;
import android.provider.OpenableColumns;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

public class MainActivity extends Activity {
    static final int REQ_FILES = 10;
    static final int REQ_BACKUP = 11;
    static final int REQ_SAVE = 12;

    private WebView web;
    private String pendingSaveContent;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(true);
        s.setBuiltInZoomControls(false);
        web.setWebViewClient(new WebViewClient());
        web.addJavascriptInterface(new Bridge(this), "Android");
        setContentView(web);
        web.loadUrl("file:///android_asset/www/index.html");
    }

    /** Cartella interna dove l'app tiene le copie dei file importati. */
    static File attachDir(android.content.Context c) {
        File d = new File(c.getFilesDir(), "allegati");
        if (!d.exists()) d.mkdirs();
        return d;
    }

    void pickFiles() {
        Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        i.addCategory(Intent.CATEGORY_OPENABLE);
        i.setType("*/*");
        i.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{"application/pdf", "image/*"});
        i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
        startActivityForResult(i, REQ_FILES);
    }

    void pickBackup() {
        Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        i.addCategory(Intent.CATEGORY_OPENABLE);
        i.setType("*/*");
        startActivityForResult(i, REQ_BACKUP);
    }

    void saveFile(String name, String mime, String content) {
        pendingSaveContent = content;
        Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        i.addCategory(Intent.CATEGORY_OPENABLE);
        i.setType(mime);
        i.putExtra(Intent.EXTRA_TITLE, name);
        startActivityForResult(i, REQ_SAVE);
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQ_FILES) {
            if (resultCode != RESULT_OK || data == null) { runJs("window.onFilesPicked && window.onFilesPicked([])"); return; }
            final List<Uri> uris = new ArrayList<>();
            ClipData clip = data.getClipData();
            if (clip != null) for (int k = 0; k < clip.getItemCount(); k++) uris.add(clip.getItemAt(k).getUri());
            else if (data.getData() != null) uris.add(data.getData());
            new Thread(() -> copyPicked(uris)).start();
        } else if (requestCode == REQ_BACKUP) {
            if (resultCode != RESULT_OK || data == null || data.getData() == null) return;
            final Uri uri = data.getData();
            new Thread(() -> {
                String text = "";
                try (InputStream in = getContentResolver().openInputStream(uri)) {
                    text = new String(readAll(in), StandardCharsets.UTF_8);
                } catch (Exception e) { text = ""; }
                runJs("window.onBackupPicked && window.onBackupPicked(" + JSONObject.quote(text) + ")");
            }).start();
        } else if (requestCode == REQ_SAVE) {
            final String content = pendingSaveContent;
            pendingSaveContent = null;
            if (resultCode != RESULT_OK || data == null || data.getData() == null || content == null) {
                runJs("window.onFileSaved && window.onFileSaved(false)");
                return;
            }
            final Uri uri = data.getData();
            new Thread(() -> {
                boolean ok = true;
                try (OutputStream out = getContentResolver().openOutputStream(uri, "wt")) {
                    out.write(content.getBytes(StandardCharsets.UTF_8));
                } catch (Exception e) { ok = false; }
                runJs("window.onFileSaved && window.onFileSaved(" + ok + ")");
            }).start();
        }
    }

    private void copyPicked(List<Uri> uris) {
        JSONArray out = new JSONArray();
        for (Uri uri : uris) {
            try {
                String name = displayName(uri);
                String mime = getContentResolver().getType(uri);
                String safe = name.replaceAll("[^A-Za-z0-9._ +&()'-]", "_").replace(' ', '_');
                String stored = System.currentTimeMillis() + "_" + out.length() + "_" + safe;
                long size = 0;
                try (InputStream in = getContentResolver().openInputStream(uri);
                     OutputStream o = new FileOutputStream(new File(attachDir(this), stored))) {
                    byte[] buf = new byte[16384];
                    int n;
                    while ((n = in.read(buf)) > 0) { o.write(buf, 0, n); size += n; }
                }
                JSONObject f = new JSONObject();
                f.put("name", name);
                f.put("stored", stored);
                f.put("mime", mime == null ? "" : mime);
                f.put("size", size);
                out.put(f);
            } catch (Exception ignored) { }
        }
        runJs("window.onFilesPicked && window.onFilesPicked(" + out + ")");
    }

    private String displayName(Uri uri) {
        String name = null;
        try (Cursor c = getContentResolver().query(uri, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (c != null && c.moveToFirst()) name = c.getString(0);
        } catch (Exception ignored) { }
        if (name == null) name = uri.getLastPathSegment();
        return name == null ? "file" : name;
    }

    static byte[] readAll(InputStream in) throws java.io.IOException {
        ByteArrayOutputStream b = new ByteArrayOutputStream();
        byte[] buf = new byte[16384];
        int n;
        while ((n = in.read(buf)) > 0) b.write(buf, 0, n);
        return b.toByteArray();
    }

    void runJs(String js) {
        runOnUiThread(() -> { if (web != null) web.evaluateJavascript(js, null); });
    }

    @Override
    public void onBackPressed() {
        if (web != null) {
            web.evaluateJavascript("window.onBack ? window.onBack() : false", value -> {
                if (!"true".equals(value)) super.onBackPressed();
            });
        } else super.onBackPressed();
    }
}
