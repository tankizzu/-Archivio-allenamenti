package it.tankizzu.allenamenti;

import android.content.Intent;
import android.net.Uri;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.widget.Toast;
import android.view.HapticFeedbackConstants;
import android.view.View;
import android.view.Window;

import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.TextRecognizer;
import com.google.mlkit.vision.text.latin.TextRecognizerOptions;

import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;

/** Metodi chiamati dalla pagina web tramite window.Android. */
public class Bridge {
    private final MainActivity activity;

    Bridge(MainActivity activity) { this.activity = activity; }

    private File dataFile() { return new File(activity.getFilesDir(), "archivio.json"); }

    @JavascriptInterface
    public String loadData() {
        File f = dataFile();
        if (!f.exists()) return "";
        try (InputStream in = new FileInputStream(f)) {
            return new String(MainActivity.readAll(in), StandardCharsets.UTF_8);
        } catch (Exception e) { return ""; }
    }

    /** Scrive prima su un file temporaneo e poi lo rinomina: i dati non si rovinano se l'app si chiude a metà. */
    @JavascriptInterface
    public boolean saveData(String json) {
        File tmp = new File(activity.getFilesDir(), "archivio.json.tmp");
        try (FileOutputStream out = new FileOutputStream(tmp)) {
            out.write(json.getBytes(StandardCharsets.UTF_8));
            out.getFD().sync();
        } catch (Exception e) { return false; }
        return tmp.renameTo(dataFile());
    }

    @JavascriptInterface
    public void pickFiles() { activity.runOnUiThread(activity::pickFiles); }

    @JavascriptInterface
    public void pickBackup() { activity.runOnUiThread(activity::pickBackup); }

    @JavascriptInterface
    public void saveFile(String name, String mime, String content) {
        activity.runOnUiThread(() -> activity.saveFile(name, mime, content));
    }

    private File attach(String stored) {
        if (stored == null || stored.contains("/") || stored.contains("..")) return null;
        File f = new File(MainActivity.attachDir(activity), stored);
        return f.exists() ? f : null;
    }

    @JavascriptInterface
    public String readBase64(String stored) {
        File f = attach(stored);
        if (f == null) return "";
        try (InputStream in = new FileInputStream(f)) {
            return Base64.encodeToString(MainActivity.readAll(in), Base64.NO_WRAP);
        } catch (Exception e) { return ""; }
    }

    /** Salva un'immagine (disegno ritagliato da un PDF) e restituisce il nome del file. */
    @JavascriptInterface
    public String writeImage(String b64) {
        try {
            byte[] data = Base64.decode(b64, Base64.DEFAULT);
            String name = System.currentTimeMillis() + "_d" + (int) (Math.random() * 100000) + ".jpg";
            try (FileOutputStream o = new FileOutputStream(new File(MainActivity.attachDir(activity), name))) { o.write(data); }
            return name;
        } catch (Exception e) { return ""; }
    }

    @JavascriptInterface
    public String fileUrl(String stored) {
        File f = attach(stored);
        return f == null ? "" : Uri.fromFile(f).toString();
    }

    @JavascriptInterface
    public boolean deleteAttachment(String stored) {
        File f = attach(stored);
        return f != null && f.delete();
    }

    @JavascriptInterface
    public void openAttachment(String stored) {
        File f = attach(stored);
        if (f == null) { toast("File non trovato"); return; }
        Uri uri = Uri.parse("content://" + AttachProvider.AUTH + "/" + Uri.encode(stored));
        Intent i = new Intent(Intent.ACTION_VIEW).setDataAndType(uri, AttachProvider.mimeOf(stored))
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        activity.runOnUiThread(() -> {
            try { activity.startActivity(Intent.createChooser(i, "Apri con")); }
            catch (Exception e) { toast("Nessuna app per aprire questo file"); }
        });
    }

    @JavascriptInterface
    public void shareText(String text) {
        Intent i = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text);
        activity.runOnUiThread(() -> activity.startActivity(Intent.createChooser(i, "Condividi")));
    }

    @JavascriptInterface
    public void copyText(String text) {
        activity.runOnUiThread(() -> {
            android.content.ClipboardManager cm = (android.content.ClipboardManager) activity.getSystemService(android.content.Context.CLIPBOARD_SERVICE);
            if (cm != null) cm.setPrimaryClip(android.content.ClipData.newPlainText("Archivio Allenamenti", text));
        });
    }

    /** Manda a Claude i file importati (foto, PDF) insieme alla richiesta già scritta. */
    @JavascriptInterface
    public void shareToClaude(String storedJson, String text) {
        try {
            org.json.JSONArray arr = new org.json.JSONArray(storedJson);
            final java.util.ArrayList<Uri> uris = new java.util.ArrayList<>();
            String mime = null;
            for (int k = 0; k < arr.length(); k++) {
                String st = arr.getString(k);
                if (attach(st) == null) continue;
                uris.add(Uri.parse("content://" + AttachProvider.AUTH + "/" + Uri.encode(st)));
                String m = AttachProvider.mimeOf(st);
                mime = mime == null ? m : (mime.equals(m) ? mime : "*/*");
            }
            copyText(text);
            final Intent i;
            if (uris.isEmpty()) {
                i = new Intent(Intent.ACTION_SEND).setType("text/plain");
            } else if (uris.size() == 1) {
                i = new Intent(Intent.ACTION_SEND).setType(mime);
                i.putExtra(Intent.EXTRA_STREAM, uris.get(0));
            } else {
                i = new Intent(Intent.ACTION_SEND_MULTIPLE).setType(mime);
                i.putParcelableArrayListExtra(Intent.EXTRA_STREAM, uris);
            }
            i.putExtra(Intent.EXTRA_TEXT, text);
            if (!uris.isEmpty()) {
                android.content.ClipData cd = android.content.ClipData.newRawUri("", uris.get(0));
                for (int k = 1; k < uris.size(); k++) cd.addItem(new android.content.ClipData.Item(uris.get(k)));
                i.setClipData(cd);
                i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            }
            final Intent direct = new Intent(i).setPackage("com.anthropic.claude");
            activity.runOnUiThread(() -> {
                try { activity.startActivity(direct); }
                catch (Exception e) {
                    try { activity.startActivity(Intent.createChooser(i, "Invia a Claude")); }
                    catch (Exception e2) { toast("Non riesco a inviare i file"); }
                }
            });
        } catch (Exception e) { toast("Non riesco a inviare i file"); }
    }

    @JavascriptInterface
    public void openClaude() {
        activity.runOnUiThread(() -> {
            Intent i = activity.getPackageManager().getLaunchIntentForPackage("com.anthropic.claude");
            if (i == null) i = new Intent(Intent.ACTION_VIEW, Uri.parse("https://claude.ai/new"));
            try { activity.startActivity(i); } catch (Exception e) { toast("Non riesco ad aprire Claude"); }
        });
    }

    @JavascriptInterface
    public void toast(String msg) {
        activity.runOnUiThread(() -> Toast.makeText(activity, msg, Toast.LENGTH_SHORT).show());
    }

    @JavascriptInterface
    public String appVersion() {
        try { return activity.getPackageManager().getPackageInfo(activity.getPackageName(), 0).versionName; }
        catch (Exception e) { return ""; }
    }

    @JavascriptInterface
    public int versionCode() {
        try { return activity.getPackageManager().getPackageInfo(activity.getPackageName(), 0).versionCode; }
        catch (Exception e) { return 0; }
    }

    @JavascriptInterface
    public void openUrl(String url) {
        if (url == null || !url.startsWith("https://")) return;
        activity.runOnUiThread(() -> {
            try { activity.startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); }
            catch (Exception e) { toast("Non riesco ad aprire il link"); }
        });
    }

    /** Scarica un testo da internet (partite di Calendari Basket, versione nuova). */
    @JavascriptInterface
    public void fetchAsync(String url, String id) {
        if (url == null || !url.startsWith("https://")) return;
        new Thread(() -> {
            boolean ok = false;
            String text = "";
            try {
                java.net.HttpURLConnection con = (java.net.HttpURLConnection) new java.net.URL(url).openConnection();
                con.setConnectTimeout(8000);
                con.setReadTimeout(15000);
                con.setRequestProperty("User-Agent", "ArchivioAllenamenti");
                con.setRequestProperty("Cache-Control", "no-cache");
                if (con.getResponseCode() == 200) {
                    try (InputStream in = con.getInputStream()) {
                        text = new String(MainActivity.readAll(in), StandardCharsets.UTF_8);
                        ok = true;
                    }
                }
                con.disconnect();
            } catch (Exception ignored) { }
            activity.runJs("window.onFetch && window.onFetch(" + JSONObject.quote(id) + "," + ok + "," + JSONObject.quote(text) + ")");
        }).start();
    }

    /**
     * Chiamata al «ponte» di Basket Archive (App web di Apps Script): POST text/plain e risposta JSON.
     * Apps Script risponde con un reindirizzamento: lo seguo a mano con una GET, come fa il browser.
     * Il risultato torna in window.onFetch(id, ok, testo).
     */
    @JavascriptInterface
    public void postAsync(String url, String body, String id) {
        if (url == null || !url.startsWith("https://script.google.com/")) { activity.runJs("window.onFetch && window.onFetch(" + JSONObject.quote(id) + ",false,'')"); return; }
        new Thread(() -> {
            boolean ok = false;
            String text = "";
            try {
                java.net.HttpURLConnection con = (java.net.HttpURLConnection) new java.net.URL(url).openConnection();
                con.setInstanceFollowRedirects(false);
                con.setConnectTimeout(15000);
                con.setReadTimeout(120000);
                con.setRequestMethod("POST");
                con.setDoOutput(true);
                con.setRequestProperty("Content-Type", "text/plain;charset=utf-8");
                con.setRequestProperty("User-Agent", "ArchivioAllenamenti");
                try (java.io.OutputStream o = con.getOutputStream()) { o.write(body.getBytes(StandardCharsets.UTF_8)); }
                int code = con.getResponseCode();
                String loc = con.getHeaderField("Location");
                java.net.HttpURLConnection cur = con;
                for (int n = 0; n < 5 && code >= 300 && code < 400 && loc != null && loc.startsWith("https://"); n++) {
                    cur.disconnect();
                    cur = (java.net.HttpURLConnection) new java.net.URL(loc).openConnection();
                    cur.setInstanceFollowRedirects(false);
                    cur.setConnectTimeout(15000);
                    cur.setReadTimeout(120000);
                    cur.setRequestProperty("User-Agent", "ArchivioAllenamenti");
                    code = cur.getResponseCode();
                    loc = cur.getHeaderField("Location");
                }
                if (code == 200) {
                    try (InputStream in = cur.getInputStream()) { text = new String(MainActivity.readAll(in), StandardCharsets.UTF_8); ok = true; }
                }
                cur.disconnect();
            } catch (Exception ignored) { }
            activity.runJs("window.onFetch && window.onFetch(" + JSONObject.quote(id) + "," + ok + "," + JSONObject.quote(text) + ")");
        }).start();
    }

    /**
     * Scarica un'immagine (miniatura di un esercizio di Basket Archive) tra gli allegati.
     * Risponde in window.onImage(id, nomeSalvato) — nome vuoto se non è un'immagine o non si scarica.
     */
    @JavascriptInterface
    public void fetchImageAsync(String url, String id) {
        if (url == null || !url.startsWith("https://")) { activity.runJs("window.onImage && window.onImage(" + JSONObject.quote(id) + ",'')"); return; }
        new Thread(() -> {
            String name = "";
            try {
                java.net.HttpURLConnection con = (java.net.HttpURLConnection) new java.net.URL(url).openConnection();
                con.setConnectTimeout(10000);
                con.setReadTimeout(30000);
                con.setRequestProperty("User-Agent", "ArchivioAllenamenti");
                String type = con.getContentType();
                if (con.getResponseCode() == 200 && type != null && type.startsWith("image/") && con.getContentLength() < 8_000_000) {
                    byte[] data;
                    try (InputStream in = con.getInputStream()) { data = MainActivity.readAll(in); }
                    if (data.length > 0 && data.length < 8_000_000) {
                        String ext = type.contains("png") ? ".png" : type.contains("webp") ? ".webp" : ".jpg";
                        name = System.currentTimeMillis() + "_b" + (int) (Math.random() * 100000) + ext;
                        try (FileOutputStream o = new FileOutputStream(new File(MainActivity.attachDir(activity), name))) { o.write(data); }
                    }
                }
                con.disconnect();
            } catch (Exception e) { name = ""; }
            activity.runJs("window.onImage && window.onImage(" + JSONObject.quote(id) + "," + JSONObject.quote(name) + ")");
        }).start();
    }

    /** Legge il testo di una foto, sul telefono (ML Kit, senza internet né account). */
    @JavascriptInterface
    public boolean canOcr() { return true; }

    @JavascriptInterface
    public void ocr(String stored, String id) {
        final File f = attach(stored);
        if (f == null) { ocrDone(id, false, ""); return; }
        activity.runOnUiThread(() -> {
            try {
                InputImage img = InputImage.fromFilePath(activity, Uri.fromFile(f));
                final TextRecognizer rec = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS);
                rec.process(img)
                        .addOnSuccessListener(text -> { ocrDone(id, true, text.getText()); rec.close(); })
                        .addOnFailureListener(e -> { ocrDone(id, false, ""); rec.close(); });
            } catch (Exception e) { ocrDone(id, false, ""); }
        });
    }

    private void ocrDone(String id, boolean ok, String text) {
        activity.runJs("window.onOcr && window.onOcr(" + JSONObject.quote(id) + "," + ok + "," + JSONObject.quote(text == null ? "" : text) + ")");
    }

    @JavascriptInterface
    public void tick() {
        activity.runOnUiThread(() -> {
            View v = activity.getWindow().getDecorView();
            v.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP);
        });
    }

    /** Colore delle barre di sistema, per seguire il tema chiaro/scuro della pagina. */
    @JavascriptInterface
    public void setBars(String color, boolean dark) {
        activity.runOnUiThread(() -> {
            try {
                Window w = activity.getWindow();
                int c = android.graphics.Color.parseColor(color);
                w.setStatusBarColor(c);
                w.setNavigationBarColor(c);
                View v = w.getDecorView();
                int flags = v.getSystemUiVisibility();
                if (dark) flags &= ~(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
                else flags |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
                v.setSystemUiVisibility(flags);
            } catch (Exception ignored) { }
        });
    }
}
