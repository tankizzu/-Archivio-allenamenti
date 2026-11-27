package it.tankizzu.allenamenti;

import android.content.Intent;
import android.net.Uri;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.widget.Toast;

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
    public void toast(String msg) {
        activity.runOnUiThread(() -> Toast.makeText(activity, msg, Toast.LENGTH_SHORT).show());
    }

    @JavascriptInterface
    public String appVersion() {
        try { return activity.getPackageManager().getPackageInfo(activity.getPackageName(), 0).versionName; }
        catch (Exception e) { return ""; }
    }
}
