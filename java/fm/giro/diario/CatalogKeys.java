package fm.giro.diario;

import android.content.Context;
import android.content.SharedPreferences;
import android.util.Base64;
import org.json.JSONException;
import org.json.JSONObject;

import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;

final class CatalogKeys {
    private static final String ALIAS = "giro-artwork-catalog";
    private static final String[] PROVIDERS = {"fanart", "audioDb", "lastFm"};
    private final SharedPreferences prefs;

    CatalogKeys(Context context) {
        prefs = context.getSharedPreferences("catalog_credentials", Context.MODE_PRIVATE);
    }

    JSONObject status() throws JSONException {
        JSONObject result = new JSONObject();
        for (String provider : PROVIDERS) result.put(provider, prefs.contains(provider));
        return result;
    }

    int generation() {
        return prefs.getInt("generation", 0);
    }

    JSONObject configure(JSONObject input) throws Exception {
        SharedPreferences.Editor editor = prefs.edit();
        boolean changed = false;
        for (String provider : PROVIDERS) {
            String key = input.optString(provider).trim();
            if (input.optBoolean(provider + "Remove")) {
                if (prefs.contains(provider)) {
                    editor.remove(provider);
                    changed = true;
                }
            } else if (!key.isEmpty()) {
                if (!key.matches("[A-Za-z0-9_-]{3,128}")) throw new IllegalArgumentException("Cole apenas a chave de API do catálogo.");
                Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
                cipher.init(Cipher.ENCRYPT_MODE, Spotify.key(ALIAS));
                cipher.updateAAD(provider.getBytes(StandardCharsets.UTF_8));
                byte[] iv = cipher.getIV();
                byte[] encrypted = cipher.doFinal(key.getBytes(StandardCharsets.UTF_8));
                byte[] data = Arrays.copyOf(iv, iv.length + encrypted.length);
                System.arraycopy(encrypted, 0, data, iv.length, encrypted.length);
                editor.putString(provider, Base64.encodeToString(data, Base64.NO_WRAP));
                changed = true;
            }
        }
        if (changed) editor.putInt("generation", generation() + 1).apply();
        return status();
    }

    String key(String provider) {
        String value = prefs.getString(provider, "");
        if (value.isEmpty()) return "";
        try {
            byte[] data = Base64.decode(value, Base64.NO_WRAP);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, Spotify.key(ALIAS), new GCMParameterSpec(128, Arrays.copyOf(data, 12)));
            cipher.updateAAD(provider.getBytes(StandardCharsets.UTF_8));
            return new String(cipher.doFinal(data, 12, data.length - 12), StandardCharsets.UTF_8);
        } catch (Exception unreadable) {
            return "";
        }
    }
}
