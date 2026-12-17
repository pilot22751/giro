package fm.giro.diario;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.view.Gravity;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebMessage;
import android.webkit.WebMessagePort;
import android.webkit.WebSettings;
import java.util.HashMap;
import java.util.Map;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.SocketTimeoutException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public final class MainActivity extends Activity {
    private static final String ORIGIN = "https://giro.local/";
    private static final int FILE_PICKER = 71;
    private final ExecutorService disk = Executors.newSingleThreadExecutor();
    private final ExecutorService catalogExecutor = Executors.newSingleThreadExecutor();
    private final ExecutorService artworkExecutor = Executors.newFixedThreadPool(3);
    private final ExecutorService network = Executors.newSingleThreadExecutor();
    private final ExecutorService chatNetwork = Executors.newSingleThreadExecutor();
    private final ExecutorService listenNetwork = ListenJob.queue;
    private ListenBrainz listenBrainz;
    private WebView web;
    private WebMessagePort channel;
    private static final int AUDIO_PICKER = 4310;
    private static final int MAX_SELECTION = 100;
    private static final int MAX_MESSAGE_CHARS = 128 * 1024;
    private static final String LOCAL_POLICY = "default-src 'none'; script-src 'self'; "
        + "style-src 'self' 'unsafe-inline'; img-src 'self'; font-src 'self'; "
        + "connect-src 'none'; frame-src 'none'; frame-ancestors 'none'; "
        + "base-uri 'none'; form-action 'none'; object-src 'none'";
    private boolean profilePicker;
    private String backupId, backupText;
    private final StringBuilder chunks = new StringBuilder();
    private android.webkit.ValueCallback<Uri[]> musicPicker;
    private History history;
    private Spotify spotify;
    private NvidiaChat nvidia;
    private ServerSocket authSocket;
    private Catalog catalog;

    @Override public void onCreate(Bundle savedState) {
        super.onCreate(savedState);
        history = new History(this);
        listenBrainz = new ListenBrainz(this, history);
        spotify = new Spotify(this);
        catalog = new Catalog(this);
        nvidia = new NvidiaChat(this);
        getSharedPreferences("openai", MODE_PRIVATE).edit().remove("key").apply();
        loadPage();
    }

    private void loadPage() {
        try {
            web = new WebView(this);
        } catch (RuntimeException error) {
            showWebViewError();
            return;
        }
        web.setBackgroundColor(0xff090b0a);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(false);
        web.getSettings().setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        web.getSettings().setJavaScriptCanOpenWindowsAutomatically(false);
        web.getSettings().setTextZoom(100);
        web.setWebChromeClient(new android.webkit.WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, android.webkit.ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (musicPicker != null || view != web || !ORIGIN.equals(view.getUrl())) return false;
                List<String> types = java.util.Arrays.asList(params.getAcceptTypes());
                profilePicker = params.getMode() == FileChooserParams.MODE_OPEN && types.contains("application/json");
                if (!profilePicker && (params.getMode() != FileChooserParams.MODE_OPEN_MULTIPLE ||
                    !types.contains("audio/*"))) return false;
                Intent pick = new Intent(Intent.ACTION_OPEN_DOCUMENT).setType(profilePicker ? "application/json" : "audio/*")
                    .addCategory(Intent.CATEGORY_OPENABLE).putExtra(Intent.EXTRA_ALLOW_MULTIPLE,!profilePicker);
                try { startActivityForResult(pick, AUDIO_PICKER); musicPicker=callback; return true; }
                catch (RuntimeException error) { return false; }
            }
        });
        web.setWebViewClient(new WebViewClient() {
            @Override public void onPageStarted(WebView view, String url, android.graphics.Bitmap icon) {
                if (view == web) closeChannel();
            }

            @Override public void onPageFinished(WebView view, String url) {
                if (view != web || !ORIGIN.equals(url) || !ORIGIN.equals(view.getUrl()) || channel != null) return;
                // Only the local main document receives a port. No Java objects are exposed to frames.
                WebMessagePort[] ports = view.createWebMessageChannel();
                channel = ports[0];
                channel.setWebMessageCallback(new WebMessagePort.WebMessageCallback() {
                    @Override public void onMessage(WebMessagePort port, WebMessage message) {
                        if (channel != ports[0] || web != view || !ORIGIN.equals(view.getUrl())) return;
                        String raw = message.getData();
                        if (raw == null || raw.length() > MAX_MESSAGE_CHARS) return;
                        try {
                            JSONArray request = new JSONArray(raw);
                            if (request.length() == 3) dispatch(request.getString(0),
                                request.getString(1), request.getJSONObject(2));
                        } catch (org.json.JSONException ignored) { /* Unrecognized envelope. */ }
                    }
                });
                view.postWebMessage(new WebMessage("giro-v1", new WebMessagePort[]{ports[1]}),
                    Uri.parse("https://giro.local"));
            }

            @Override public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                if (web == view) showWebViewError();
                return true;
            }

            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return true;
            }

            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (!"GET".equals(request.getMethod()) || !"https".equals(uri.getScheme())
                    || !"giro.local".equals(uri.getEncodedAuthority())) return missing();
                String path = uri.getEncodedPath();
                if (request.isForMainFrame()) {
                    if (!ORIGIN.equals(uri.toString())) return missing();
                    Map<String,String> headers = new HashMap<>();
                    headers.put("Content-Security-Policy", LOCAL_POLICY);
                    headers.put("X-Content-Type-Options", "nosniff");
                    headers.put("Referrer-Policy", "no-referrer");
                    headers.put("Cache-Control", "no-store");
                    try {
                        return new WebResourceResponse("text/html", "UTF-8", 200, "OK", headers,
                            getAssets().open("index.html"));
                    } catch (IOException ignored) { return missing(); }
                }
                if (path == null || !path.matches("/(?:[a-zA-Z0-9_-]+/)*[a-zA-Z0-9_-]+[.](?:js|css|woff2|webp|jpg|png)"))
                    return missing();
                if (path.startsWith("/__portraits/")) {
                    java.io.File image = catalog.photo(path.substring("/__portraits/".length()));
                    if (image == null || !image.isFile()) return missing();
                    try {
                        return new WebResourceResponse("image/jpeg", null, new java.io.FileInputStream(image));
                    } catch (IOException ignored) { return missing(); }
                }
                String mime = path.endsWith(".html") ? "text/html" : path.endsWith(".css") ? "text/css"
                    : path.endsWith(".js") ? "application/javascript" : path.endsWith(".woff2") ? "font/woff2"
                    : path.endsWith(".webp") ? "image/webp" : path.endsWith(".png") ? "image/png" : path.endsWith(".jpg") ? "image/jpeg" : "application/octet-stream";
                try {
                    return new WebResourceResponse(mime, mime.startsWith("text/") || path.endsWith(".js") ? "UTF-8" : null,
                        getAssets().open(path.substring(1)));
                } catch (IOException ignored) {
                    return missing();
                }
            }
        });
        setContentView(web);
        web.loadUrl(ORIGIN);
    }

    private void closeChannel() {
        WebMessagePort old = channel;
        channel = null;
        if (old != null) {
            try { old.close(); } catch (IllegalStateException ignored) { }
        }
        if (musicPicker != null) {
            musicPicker.onReceiveValue(null);
            musicPicker = null;
        }
    }

    private void showWebViewError() {
        closeChannel();
        WebView previous = web;
        web = null;
        LinearLayout panel = new LinearLayout(this);
        panel.setOrientation(LinearLayout.VERTICAL);
        panel.setGravity(Gravity.CENTER);
        int inset = Math.round(24 * getResources().getDisplayMetrics().density);
        panel.setPadding(inset, inset, inset, inset);
        TextView text = new TextView(this);
        text.setText("O Android System WebView fechou ou está indisponível. Tente abrir o Giro novamente.");
        text.setTextSize(16);
        text.setGravity(Gravity.CENTER);
        panel.addView(text);
        Button retry = new Button(this);
        retry.setText("Tentar novamente");
        retry.setOnClickListener(view -> loadPage());
        panel.addView(retry);
        setContentView(panel);
        if (previous != null) previous.destroy();
    }

    private WebResourceResponse missing() {
        return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", null,
            new ByteArrayInputStream(new byte[0]));
    }

    @Override public void onBackPressed() {
        if (web == null) {
            super.onBackPressed();
            return;
        }
        web.evaluateJavascript("window.giroBack && window.giroBack()", value -> {
            if (!"true".equals(value)) super.onBackPressed();
        });
    }

    @Override protected void onResume() {
        super.onResume();
        javascript("window.listenVisibility && window.listenVisibility(true)");
    }

    @Override protected void onPause() {
        javascript("window.listenVisibility && window.listenVisibility(false)");
        super.onPause();
    }

    @Override protected void onDestroy() {
        closeChannel();
        closeAuthorization();
        disk.shutdown();

        network.shutdown();
        catalogExecutor.shutdownNow();
        artworkExecutor.shutdownNow();
        chatNetwork.shutdownNow();
        if (web != null) web.destroy();
        super.onDestroy();
    }

    private void dispatch(String id, String action, JSONObject data) {
        if (!id.matches("[0-9]{1,9}")) return;
        try {
            switch (action) {
                case "backupPart":
                    if (data.optBoolean("first")) chunks.setLength(0);
                    chunks.append(data.getString("part"));
                    if (chunks.length() > 4000000) {
                        chunks.setLength(0);
                        throw new IOException("Backup acima do limite.");
                    }
                    deliver(id,true,true);
                    break;
                    case "periodic":
                        deliver(id, true, ListenJob.configure(MainActivity.this, data.getBoolean("enabled")));
                        break;
                    case "backup":
                        runOnUiThread(() -> {
                            if (backupId != null) { deliver(id,false,"Salvamento em curso."); return; }
                            backupId = id;
                            backupText = chunks.toString();
                            chunks.setLength(0);
                            try {
                                startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT)
                                    .addCategory(Intent.CATEGORY_OPENABLE).setType("application/json")
                                    .putExtra(Intent.EXTRA_TITLE,"Giro-perfil.json"), 4311);
                            } catch (RuntimeException error) {
                                backupId = backupText = null;
                                deliver(id,false,"Não foi possível abrir o seletor.");
                            }
                        });
                        break;
                case "info": execute(disk, id, () -> history.info()); break;
                case "page": execute(disk, id, () -> history.page(data.getLong("from"), data.getLong("until"),
                    data.getLong("time"), data.getLong("id"))); break;
                case "saveGenre": execute(disk, id, () -> {
                    history.setGenre(data.getString("artist"), data.getString("genre"), true);
                    return true;
                }); break;
                case "clear": execute(listenNetwork, id, () -> {
                    listenBrainz.disconnect();
                    disk.submit(history::clear).get();
                    return true;
                }); break;
                case "listenBrainzStatus": execute(listenNetwork, id, listenBrainz::status); break;
                case "listenBrainzConnect": execute(listenNetwork, id, () -> listenBrainz.sync(data.getString("user"), true)); break;
                case "listenBrainzSync": execute(listenNetwork, id, () -> listenBrainz.sync(null, data.optBoolean("manual"), data.optBoolean("all"))); break;
                case "listenBrainzNow": execute(listenNetwork, id, listenBrainz::playingNow); break;
                case "listenBrainzDisconnect": execute(listenNetwork, id, listenBrainz::disconnect); break;
                case "spotifyStatus": execute(network, id, () -> spotify.status()); break;
                case "recent": execute(network, id, () -> spotify.recent()); break;
                case "nvidiaStatus": execute(chatNetwork, id, () -> nvidia.status()); break;
                case "nvidiaConfigure": execute(chatNetwork, id, () -> nvidia.configure(data)); break;
                case "nvidiaRemove": execute(chatNetwork, id, () -> nvidia.remove()); break;
                case "nvidiaTest": execute(chatNetwork, id, () -> nvidia.test(data)); break;
                case "nvidiaComplete": execute(chatNetwork, id, () -> nvidia.complete(data)); break;
                case "suggestGenres": execute(catalogExecutor, id, () -> suggestGenres(data.getString("artist"))); break;
                case "discography": execute(catalogExecutor, id, () -> catalog.discography(data.getString("artist"),
                    data.optString("title"), data.optString("album"))); break;
                case "artistCatalog": execute(catalogExecutor, id, () -> catalog.artist(data.getString("artist"),
                    data.optString("title"), data.optString("album"))); break;
                case "artwork": execute(artworkExecutor, id, () -> catalog.artwork(data.getString("kind"),
                    data.getString("artist"), data.optString("title"), data.optString("album"), data.optBoolean("retry"), data.optBoolean("cachedOnly"))); break;
                case "catalogKeysStatus": execute(catalogExecutor, id, () -> catalog.keyStatus()); break;
                case "catalogKeysSave": execute(catalogExecutor, id, () -> catalog.setKeys(data)); break;
                case "shareText": runOnUiThread(() -> {
                    try {
                        String text = data.optString("text").trim();
                        if (text.isEmpty() || text.length() > 2500) throw new IOException("Texto indisponível.");
                        Intent share = new Intent(Intent.ACTION_SEND).setType("text/plain")
                            .putExtra(Intent.EXTRA_TEXT, text);
                        startActivity(Intent.createChooser(share, "Compartilhar pelo Android"));
                        deliver(id, true, true);
                    } catch (Exception error) { deliver(id, false, message(error)); }
                }); break;
                case "trackCatalog": execute(catalogExecutor, id, () -> catalog.recording(data.getString("title"),
                    data.getString("artist"), data.optString("album"))); break;
                case "disconnect": execute(network, id, () -> {
                    closeAuthorization();
                    spotify.disconnect();
                    return spotify.status();
                }); break;
                case "connect": runOnUiThread(() -> {
                    try {
                        startAuthorization(data.optString("client").trim());
                        deliver(id, true, true);
                    } catch (Exception error) { deliver(id, false, message(error)); }
                }); break;
                case "cancelSpotify": runOnUiThread(() -> {
                    closeAuthorization();
                    deliver(id, true, true);
                }); break;
                case "pick": runOnUiThread(() -> {
                    try {
                        Intent pick = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                        pick.addCategory(Intent.CATEGORY_OPENABLE);
                        pick.setType("*/*");
                        pick.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                        startActivityForResult(pick, FILE_PICKER);
                        deliver(id, true, true);
                    } catch (ActivityNotFoundException error) { deliver(id, false, "Seletor de arquivos indisponível."); }
                }); break;
                case "open": runOnUiThread(() -> {
                    try {
                        openDestination(data.optString("target"));
                        deliver(id, true, true);
                    } catch (Exception error) { deliver(id, false, message(error)); }
                }); break;
                case "copyRedirect": runOnUiThread(() -> {
                    ClipboardManager clipboard = (ClipboardManager) getSystemService(CLIPBOARD_SERVICE);
                    clipboard.setPrimaryClip(ClipData.newPlainText("URI de redirecionamento Spotify", Spotify.REDIRECT));
                    deliver(id, true, true);
                }); break;
                default: deliver(id, false, "Ação desconhecida.");
            }
        } catch (Exception error) {
            deliver(id, false, message(error));
        }
    }

    @Override protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == 4311 && backupId != null) {
            String id = backupId, text = backupText;
            backupId = backupText = null;
            Uri uri = data == null ? null : data.getData();
            if (resultCode != RESULT_OK || uri == null || !"content".equals(uri.getScheme())) {
                deliver(id,false,"Backup cancelado.");
            } else execute(disk,id,() -> {
                try (java.io.OutputStream out = getContentResolver().openOutputStream(uri,"wt")) {
                    out.write(text.getBytes("UTF-8"));
                }
                return true;
            });
            return;
        }
        if (requestCode != FILE_PICKER && requestCode != AUDIO_PICKER) return;
        List<Uri> files = new ArrayList<>();
        if (resultCode == RESULT_OK && data != null) {
            ClipData clips = data.getClipData();
            int count = clips == null ? 1 : clips.getItemCount();
            if (count > MAX_SELECTION) {
                android.widget.Toast.makeText(this, "Selecione até 100 arquivos por vez.",
                    android.widget.Toast.LENGTH_LONG).show();
            } else {
                for (int i=0; i<count; i++) {
                    Uri uri = clips == null ? data.getData() : clips.getItemAt(i).getUri();
                    if (uri != null && "content".equals(uri.getScheme()) && uri.getAuthority() != null
                        && !uri.getAuthority().isEmpty() && !getPackageName().equals(uri.getAuthority())
                        && !files.contains(uri)) files.add(uri);
                }
            }
        }
        if (requestCode == AUDIO_PICKER) {
            android.webkit.ValueCallback<Uri[]> callback = musicPicker;
            if (callback == null) return;
            disk.execute(() -> {
                List<Uri> audio = new ArrayList<>();
                for (Uri file : files) {
                    try {
                        String type = getContentResolver().getType(file);
                        if (type != null && (profilePicker ? type.equals("application/json") : type.startsWith("audio/"))) audio.add(file);
                    } catch (RuntimeException ignored) { /* unavailable provider */ }
                }
                runOnUiThread(() -> {
                    if (musicPicker != callback) return;
                    musicPicker = null;
                    callback.onReceiveValue(audio.isEmpty() ? null : audio.toArray(new Uri[0]));
                });
            });
            return;
        }
        if (files.isEmpty()) return;
        emit("importStart", true);
        disk.execute(() -> {
            History.Result total = new History.Result();
            int errors = 0;
            String lastError = "";
            for (Uri uri : files) {
                try {
                    InputStream input = getContentResolver().openInputStream(uri);
                    if (input == null) throw new IOException("Arquivo inacessível.");
                    total.append(history.read(input));
                } catch (Exception error) {
                    errors++;
                    lastError = message(error);
                }
            }
            try {
                emit("importDone", total.json().put("errors", errors).put("error", lastError));
            } catch (Exception error) {
                emit("importFailed", message(error));
            }
        });
    }

    private synchronized void closeAuthorization() {
        if (authSocket == null) return;
        try { authSocket.close(); } catch (IOException ignored) {}
        authSocket = null;
    }

    private synchronized void startAuthorization(String client) throws Exception {
        Spotify.Authorization auth = new Spotify.Authorization(client);
        Uri url = auth.url();
        closeAuthorization();
        ServerSocket server = new ServerSocket();
        try {
            server.setReuseAddress(true);
            server.bind(new InetSocketAddress(InetAddress.getByName("127.0.0.1"), 43827));
            server.setSoTimeout(1000);
            authSocket = server;
            startActivity(new Intent(Intent.ACTION_VIEW, url));
            Thread worker = new Thread(() -> awaitAuthorization(server, auth), "spotify-redirect");
            worker.start();
        } catch (Exception error) {
            server.close();
            authSocket = null;
            throw error;
        }
    }

    private void awaitAuthorization(ServerSocket server, Spotify.Authorization auth) {
        long deadline = System.nanoTime() + 300_000_000_000L;
        try {
            while (!server.isClosed() && System.nanoTime() < deadline) {
                try (Socket socket = server.accept()) {
                    socket.setSoTimeout(2000);
                    String firstLine = readLine(socket.getInputStream());
                    if (!firstLine.startsWith("GET /callback?") || !firstLine.endsWith(" HTTP/1.1")) {
                        browserResponse(socket, 404, "Endereço indisponível.");
                        continue;
                    }
                    Uri callback = Uri.parse("http://127.0.0.1:43827" + firstLine.substring(4, firstLine.length() - 9));
                    if (!"/callback".equals(callback.getPath()) || !auth.match(callback.getQueryParameter("state"))) {
                        browserResponse(socket, 400, "Esta solicitação não corresponde à autorização do Giro.");
                        continue;
                    }
                    String code = callback.getQueryParameter("code");
                    if (code == null || code.isEmpty()) {
                        browserResponse(socket, 200, "A autorização foi cancelada. Volte ao Giro para tentar novamente.");
                        emit("spotifyAuth", "Autorização cancelada.");
                        return;
                    }
                    String result;
                    try {
                        if (!spotify.finish(auth, code, () -> !server.isClosed())) return;
                        result = "";
                    } catch (Exception error) {
                        if (server.isClosed()) return;
                        result = message(error);
                    }
                    emit("spotifyAuth", result);
                    try {
                        browserResponse(socket, 200, result.isEmpty()
                            ? "Conta conectada. Volte ao Giro para consultar o Spotify."
                            : "Não foi possível conectar. Volte ao Giro para ver o motivo.");
                    } catch (IOException ignored) {}
                    return;
                } catch (SocketTimeoutException ignored) {}
            }
            if (!server.isClosed()) emit("spotifyAuth", "O tempo para autorizar expirou. Tente conectar novamente.");
        } catch (IOException error) {
            if (!server.isClosed()) emit("spotifyAuth", "Falha ao receber o retorno do Spotify.");
        } finally {
            try { server.close(); } catch (IOException ignored) {}
            synchronized (this) { if (authSocket == server) authSocket = null; }
        }
    }

    private static String readLine(InputStream input) throws IOException {
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        int character;
        while (bytes.size() < 8192 && (character = input.read()) != -1 && character != '\n') {
            if (character != '\r') bytes.write(character);
        }
        return new String(bytes.toByteArray(), StandardCharsets.US_ASCII);
    }

    private static void browserResponse(Socket socket, int status, String text) throws IOException {
        byte[] body = ("<!doctype html><html lang='pt-BR'><meta charset='utf-8'>"
            + "<meta name='viewport' content='width=device-width, initial-scale=1'><title>Giro</title>"
            + "<body style='margin:10vh auto;padding:24px;max-width:460px;background:#090b0a;color:#f1f8f3;font:20px system-ui'>"
            + "<h1>Giro</h1><p>" + text + "</p></body></html>").getBytes(StandardCharsets.UTF_8);
        OutputStream out = socket.getOutputStream();
        out.write(("HTTP/1.1 " + status + (status == 200 ? " OK" : " Error")
            + "\r\nContent-Type: text/html; charset=utf-8\r\nCache-Control: no-store\r\n"
            + "Connection: close\r\nContent-Length: " + body.length + "\r\n\r\n").getBytes(StandardCharsets.US_ASCII));
        out.write(body);
        out.flush();
    }

    private JSONArray suggestGenres(String artist) throws Exception {
        String query = "artist:\"" + artist.replace("\\", "\\\\").replace("\"", "\\\"") + "\"";
        JSONObject response = catalog.mb("artist/?fmt=json&limit=8&query=" + Spotify.encode(query));
        JSONArray matches = response.optJSONArray("artists");
        JSONArray output = new JSONArray();
        if (matches == null) return output;
        for (int i = 0; i < matches.length(); i++) {
            JSONObject match = matches.optJSONObject(i);
            if (match == null || !History.normalize(artist).equals(History.normalize(match.optString("name")))) continue;
            JSONArray tags = match.optJSONArray("tags");
            if (tags == null || tags.length() == 0) continue;
            List<JSONObject> sorted = new ArrayList<>();
            for (int k = 0; k < tags.length(); k++) {
                JSONObject tag = tags.optJSONObject(k);
                if (tag != null && tag.optInt("count") > 0) sorted.add(tag);
            }
            sorted.sort(Comparator.comparingInt((JSONObject tag) -> tag.optInt("count")).reversed());
            for (int k = 0; k < Math.min(12, sorted.size()); k++) output.put(sorted.get(k).optString("name"));
            if (output.length() > 0) break;
        }
        return output;
    }

    private void openDestination(String target) throws Exception {
        String url;
        switch (target) {
            case "listenbrainz": url = "https://listenbrainz.org/settings/music-services/"; break;
            case "export": url = "https://www.spotify.com/account/privacy/"; break;
            case "dashboard": url = "https://developer.spotify.com/dashboard"; break;
            case "nvidia": url = "https://build.nvidia.com/nvidia/nemotron-3.5-lightning-30b-a3b"; break;
            case "policy": url = "https://developer.spotify.com/policy"; break;
            default:
                Uri external = Uri.parse(target);
                String host = external.getHost();
                if ("https".equals(external.getScheme()) && external.getUserInfo() == null &&
                    (external.getPort() == -1 || external.getPort() == 443) && ("commons.wikimedia.org".equals(host)
                    || "musicbrainz.org".equals(host) || "creativecommons.org".equals(host)
                    || "www.theaudiodb.com".equals(host) || "www.deezer.com".equals(host)
                    || "fanart.tv".equals(host) || "www.last.fm".equals(host))) {
                    startActivity(new Intent(Intent.ACTION_VIEW, external));
                    return;
                }
                if (!target.matches("spotify:track:[A-Za-z0-9]{22}")) throw new IOException("Link indisponível.");
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(target)).setPackage("com.spotify.music"));
                    return;
                } catch (ActivityNotFoundException ignored) {}
                url = "https://open.spotify.com/track/" + target.substring("spotify:track:".length());
        }
        startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
    }

    private interface Work { Object run() throws Exception; }

    private void execute(ExecutorService executor, String id, Work job) {
        executor.execute(() -> {
            try { deliver(id, true, job.run()); }
            catch (Exception error) { deliver(id, false, message(error)); }
        });
    }

    private static String message(Exception error) {
        if (error instanceof java.net.SocketTimeoutException) return "A conexão demorou demais. Tente novamente.";
        if (error instanceof java.net.UnknownHostException) return "Verifique a conexão com a internet.";
        if (error instanceof android.util.MalformedJsonException || error instanceof IllegalStateException) {
            return "O arquivo JSON está incompleto ou inválido.";
        }
        if (error instanceof java.util.zip.ZipException) return "O arquivo ZIP está inválido ou incompleto.";
        String text = error.getMessage();
        return text != null && !text.isEmpty() ? text : "Não foi possível concluir. Tente novamente.";
    }

    private void deliver(String id, boolean ok, Object value) {
        post(new JSONArray().put("reply").put(id).put(ok).put(value));
    }

    private void emit(String event, Object value) {
        post(new JSONArray().put("event").put(event).put(value));
    }

    private void post(JSONArray data) {
        String message = data.toString();
        runOnUiThread(() -> {
            if (!isDestroyed() && channel != null && web != null && ORIGIN.equals(web.getUrl()))
                channel.postMessage(new WebMessage(message));
        });
    }

    private void javascript(String code) {
        runOnUiThread(() -> {
            if (!isDestroyed() && web != null) web.evaluateJavascript(code, null);
        });
    }
}
