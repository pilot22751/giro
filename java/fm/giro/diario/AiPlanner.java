package fm.giro.diario;

import android.content.Context;
import android.content.SharedPreferences;
import android.util.Base64;
import org.json.JSONArray;
import org.json.JSONObject;

import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;

final class AiPlanner {
    private static final String KEY = "giro-openai";
    private static final String[] METRICS = {"share","streams","minutes","topArtists","topTracks","topGenres",
        "busyHour","activeDays","streak","first","last","skipRate","compare","unsupported"};
    private static final String[] PERIODS = {"all","today","yesterday","week","month","year","week_last",
        "month_last","year_last","chosen","date"};
    private final SharedPreferences prefs;

    AiPlanner(Context context) {
        prefs = context.getSharedPreferences("openai",Context.MODE_PRIVATE);
    }

    boolean configured() {
        return prefs.contains("key");
    }

    void set(String value) throws Exception {
        if (value.isEmpty()) {
            prefs.edit().remove("key").apply();
            return;
        }
        if (!value.matches("[a-zA-Z0-9_-]{24,450}")) throw new IllegalArgumentException("Informe uma chave de API válida.");
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE,Spotify.key(KEY));
        byte[] iv = cipher.getIV();
        byte[] encrypted = cipher.doFinal(value.getBytes(StandardCharsets.UTF_8));
        byte[] data = Arrays.copyOf(iv,iv.length+encrypted.length);
        System.arraycopy(encrypted,0,data,iv.length,encrypted.length);
        prefs.edit().putString("key",Base64.encodeToString(data,Base64.NO_WRAP)).apply();
    }

    JSONObject plan(String question) throws Exception {
        if (question.trim().isEmpty() || question.length()>450) throw new IllegalArgumentException("Escreva uma pergunta de até 450 caracteres.");
        String accessToken = secret();
        JSONObject payload = new JSONObject()
            .put("model","gpt-4.1-mini")
            .put("store",false)
            .put("max_output_tokens",500)
            .put("instructions","Interprete uma pergunta em português sobre o próprio histórico musical. " +
                "Devolva um plano estruturado, nunca fatos. terms tem apenas nomes de artistas, faixas ou gêneros " +
                "explicitamente citados. Se estiver perguntando sobre uma posição global, seguidores, conta de terceiros " +
                "ou algo fora do histórico pessoal, use unsupported. Em date, year e month representam a data pedida. " +
                "Sem data explícita use all. Se mês sem ano, use year 0. Use basis minutes apenas para tempo ouvido. " +
                "Compare usa dois nomes ou alterna com o período anterior. Use 0 em year e month quando não se aplicarem.")
            .put("input",question)
            .put("text",new JSONObject().put("format",new JSONObject().put("type","json_schema")
                .put("name","giro_query").put("strict",true).put("schema",schema())));
        JSONObject response = Spotify.request("https://api.openai.com/v1/responses",accessToken,payload.toString(),"GiroMusical/2.0");
        JSONArray output = response.optJSONArray("output");
        if (output != null) {
            for (int i=0; i<output.length(); i++) {
                JSONObject item = output.optJSONObject(i);
                JSONArray content = item == null ? null : item.optJSONArray("content");
                if (content == null) continue;
                for (int j=0; j<content.length(); j++) {
                    JSONObject segment = content.optJSONObject(j);
                    if (segment != null && "output_text".equals(segment.optString("type"))) {
                        return new JSONObject(segment.getString("text"));
                    }
                }
            }
        }
        throw new java.io.IOException("A IA não devolveu um plano utilizável para esta pergunta.");
    }

    private String secret() throws Exception {
        String value = prefs.getString("key",null);
        if (value == null) throw new java.io.IOException("Configure a chave de API primeiro.");
        byte[] data = Base64.decode(value,Base64.NO_WRAP);
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.DECRYPT_MODE,Spotify.key(KEY),new GCMParameterSpec(128,Arrays.copyOf(data,12)));
        return new String(cipher.doFinal(data,12,data.length-12),StandardCharsets.UTF_8);
    }

    private static JSONObject schema() throws Exception {
        return new JSONObject().put("type","object").put("additionalProperties",false)
            .put("required",new JSONArray(Arrays.asList("metric","period","terms","year","month","basis","kind","limit")))
            .put("properties",new JSONObject()
                .put("metric",enumType(METRICS)).put("period",enumType(PERIODS))
                .put("basis",enumType(new String[]{"plays","minutes"}))
                .put("kind",enumType(new String[]{"artist","track","genre","any"}))
                .put("terms",new JSONObject().put("type","array").put("items",new JSONObject().put("type","string")))
                .put("year",new JSONObject().put("type","integer")).put("month",new JSONObject().put("type","integer"))
                .put("limit",new JSONObject().put("type","integer")));
    }

    private static JSONObject enumType(String[] values) throws Exception {
        return new JSONObject().put("type","string").put("enum",new JSONArray(Arrays.asList(values)));
    }
}
