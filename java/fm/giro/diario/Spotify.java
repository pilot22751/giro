package fm.giro.diario;

import android.content.Context;
import android.content.SharedPreferences;
import android.net.Uri;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Arrays;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

final class Spotify {
    static final String REDIRECT = "http://127.0.0.1:43827/callback";
    static final String SCOPE = "user-read-recently-played";
    private static final String TOKEN_URL = "https://accounts.spotify.com/api/token";
    private static final String KEY = "giro-spotify-oauth";
    private final SharedPreferences prefs;

    Spotify(Context context) {
        prefs = context.getSharedPreferences("spotify", Context.MODE_PRIVATE);
    }

    static final class Authorization {
        final String id;
        final String verifier = random();
        final String state = random();

        Authorization(String id) {
            if (!id.matches("[A-Za-z0-9]{32}")) {
                throw new IllegalArgumentException("Insira o Client ID de 32 caracteres do seu app Spotify.");
            }
            this.id = id;
        }

        Uri url() throws Exception {
            byte[] sha = MessageDigest.getInstance("SHA-256").digest(verifier.getBytes(StandardCharsets.UTF_8));
            return Uri.parse("https://accounts.spotify.com/authorize").buildUpon()
                .appendQueryParameter("client_id", id).appendQueryParameter("response_type", "code")
                .appendQueryParameter("redirect_uri", REDIRECT).appendQueryParameter("scope", SCOPE)
                .appendQueryParameter("code_challenge_method", "S256")
                .appendQueryParameter("code_challenge", encoded(sha))
                .appendQueryParameter("state", state).build();
        }

        boolean match(String value) {
            return value != null && MessageDigest.isEqual(state.getBytes(StandardCharsets.UTF_8), value.getBytes(StandardCharsets.UTF_8));
        }
    }

    JSONObject status() throws Exception {
        return new JSONObject().put("connected", prefs.contains("session"))
            .put("redirect", REDIRECT);
    }

    boolean finish(Authorization auth, String code, java.util.function.BooleanSupplier active) throws Exception {
        JSONObject response = request(TOKEN_URL, null, form(
            "grant_type", "authorization_code", "client_id", auth.id, "code", code,
            "redirect_uri", REDIRECT, "code_verifier", auth.verifier), null);
        synchronized (this) {
            if (!active.getAsBoolean()) return false;
            storeSession(response, auth.id, "");
            return true;
        }
    }

    synchronized void disconnect() {
        prefs.edit().clear().apply();
        try {
            KeyStore store = KeyStore.getInstance("AndroidKeyStore");
            store.load(null);
            store.deleteEntry(KEY);
        } catch (Exception ignored) {}
    }

    synchronized JSONArray recent() throws Exception {
        JSONObject session = session();
        if (session == null) throw new IOException("Conecte uma conta Spotify primeiro.");
        if (session.optLong("until") <= System.currentTimeMillis() + 30_000L) session = refresh(session);
        JSONObject response;
        String url = "https://api.spotify.com/v1/me/player/recently-played?limit=50";
        try {
            response = request(url, session.getString("access"), null, null);
        } catch (HttpError error) {
            if (error.status != 401) throw error;
            session = refresh(session);
            response = request(url, session.getString("access"), null, null);
        }
        JSONArray items = response.optJSONArray("items");
        JSONArray out = new JSONArray();
        if (items == null) return out;
        for (int index = 0; index < items.length(); index++) {
            JSONObject row = items.optJSONObject(index);
            if (row == null) continue;
            JSONObject track = row.optJSONObject("track");
            if (track == null) continue;
            JSONObject album = track.optJSONObject("album");
            JSONArray artists = track.optJSONArray("artists");
            StringBuilder names = new StringBuilder();
            if (artists != null) {
                for (int i = 0; i < artists.length(); i++) {
                    JSONObject artist = artists.optJSONObject(i);
                    String name = artist == null ? "" : artist.optString("name");
                    if (name.isEmpty()) continue;
                    if (names.length() > 0) names.append(", ");
                    names.append(name);
                }
            }
            out.put(new JSONObject().put("at", row.optString("played_at")).put("title", track.optString("name"))
                .put("artist", names.toString()).put("album", album == null ? "" : album.optString("name"))
                .put("uri", track.optString("uri")));
        }
        return out;
    }

    private JSONObject refresh(JSONObject existing) throws Exception {
        try {
            JSONObject response = request(TOKEN_URL, null, form("grant_type", "refresh_token",
                "refresh_token", existing.getString("refresh"), "client_id", existing.getString("id")), null);
            return storeSession(response, existing.getString("id"), existing.getString("refresh"));
        } catch (HttpError error) {
            if (error.status == 400 || error.status == 401) {
                disconnect();
                throw new IOException("A autorização expirou. Conecte a conta novamente.");
            }
            throw error;
        }
    }

    private JSONObject storeSession(JSONObject data, String id, String refresh) throws Exception {
        JSONObject session = new JSONObject().put("id", id).put("access", data.getString("access_token"))
            .put("refresh", data.optString("refresh_token", refresh))
            .put("until", System.currentTimeMillis() + data.optLong("expires_in", 3600L) * 1000L);
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE, key(KEY));
        byte[] encrypted = cipher.doFinal(session.toString().getBytes(StandardCharsets.UTF_8));
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        bytes.write(cipher.getIV());
        bytes.write(encrypted);
        prefs.edit().putString("session", Base64.encodeToString(bytes.toByteArray(), Base64.NO_WRAP)).apply();
        return session;
    }

    private JSONObject session() throws Exception {
        String value = prefs.getString("session", null);
        if (value == null) return null;
        try {
            byte[] data = Base64.decode(value, Base64.NO_WRAP);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, key(KEY), new GCMParameterSpec(128, Arrays.copyOf(data, 12)));
            return new JSONObject(new String(cipher.doFinal(data, 12, data.length - 12), StandardCharsets.UTF_8));
        } catch (Exception ignored) {
            disconnect();
            throw new IOException("Conecte sua conta novamente para renovar a autorização.");
        }
    }

    static SecretKey key(String alias) throws Exception {
        KeyStore store = KeyStore.getInstance("AndroidKeyStore");
        store.load(null);
        SecretKey old = (SecretKey) store.getKey(alias, null);
        if (old != null) return old;
        KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        generator.init(new KeyGenParameterSpec.Builder(alias, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());
        return generator.generateKey();
    }

    static JSONObject request(String url, String token, String body, String userAgent) throws Exception {
        HttpURLConnection connection = (HttpURLConnection) new URL(url).openConnection();
        try {
            connection.setInstanceFollowRedirects(false);
            connection.setConnectTimeout(12000);
            connection.setReadTimeout(12000);
            connection.setRequestProperty("Accept", "application/json");
            if (token != null) connection.setRequestProperty("Authorization", "Bearer " + token);
            if (userAgent != null) connection.setRequestProperty("User-Agent", userAgent);
            if (body != null) {
                byte[] payload = body.getBytes(StandardCharsets.UTF_8);
                connection.setRequestMethod("POST");
                connection.setDoOutput(true);
                connection.setFixedLengthStreamingMode(payload.length);
                connection.setRequestProperty("Content-Type", "application/x-www-form-urlencoded");
                try (java.io.OutputStream output = connection.getOutputStream()) { output.write(payload); }
            }
            int status = connection.getResponseCode();
            if (status < 200 || status >= 300) throw new HttpError(status, url.contains(".spotify.com/"), url.startsWith("https://api.openai.com/"));
            if (status == 204) return new JSONObject();
            try (InputStream input = connection.getInputStream(); ByteArrayOutputStream output = new ByteArrayOutputStream()) {
                byte[] buffer = new byte[8192];
                int n;
                while ((n = input.read(buffer)) != -1) {
                    if (output.size() + n > 2_000_000) throw new IOException("A resposta excedeu o limite esperado.");
                    output.write(buffer, 0, n);
                }
                return new JSONObject(new String(output.toByteArray(), StandardCharsets.UTF_8));
            }
        } finally {
            connection.disconnect();
        }
    }

    static String encode(String value) throws Exception {
        return URLEncoder.encode(value, "UTF-8");
    }

    private static String form(String... items) throws Exception {
        StringBuilder output = new StringBuilder();
        for (int i = 0; i < items.length; i += 2) {
            if (i > 0) output.append('&');
            output.append(encode(items[i])).append('=').append(encode(items[i + 1]));
        }
        return output.toString();
    }

    private static String random() {
        byte[] bytes = new byte[32];
        new SecureRandom().nextBytes(bytes);
        return encoded(bytes);
    }

    private static String encoded(byte[] bytes) {
        return Base64.encodeToString(bytes, Base64.URL_SAFE | Base64.NO_PADDING | Base64.NO_WRAP);
    }

    private static final class HttpError extends IOException {
        final int status;

        HttpError(int status, boolean spotify, boolean openai) {
            super(spotify ? spotifyMessage(status) : openai ? aiMessage(status) :
                "Catálogo externo indisponível (HTTP " + status + ").");
            this.status = status;
        }

        private static String aiMessage(int status) {
            if (status == 401 || status == 403) return "A OpenAI não autorizou a chave ou o modelo.";
            if (status == 429) return "A OpenAI limitou o uso. Verifique a cota da chave ou tente mais tarde.";
            return "O serviço de IA retornou HTTP " + status + ".";
        }

        private static String spotifyMessage(int status) {
            if (status == 403) return "O Spotify negou o acesso. Confira se sua conta está liberada no Spotify for Developers.";
            if (status == 429) return "O Spotify limitou as consultas. Aguarde e tente novamente.";
            if (status == 400) return "O Spotify recusou a solicitação. Confira o Client ID e o endereço de retorno.";
            return "O Spotify retornou HTTP " + status + ". Tente novamente.";
        }
    }
}
