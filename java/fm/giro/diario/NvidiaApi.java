package fm.giro.diario;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.SocketTimeoutException;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Locale;

final class NvidiaApi {
    private static final String ENDPOINT = "https://integrate.api.nvidia.com/v1/chat/completions";
    private static final int RESPONSE_LIMIT = 256_000;

    static String complete(String token, JSONObject request) throws Exception {
        return complete((HttpURLConnection) new URL(ENDPOINT).openConnection(), token, request);
    }

    static String complete(HttpURLConnection connection, String token, JSONObject request) throws Exception {
        try {
            byte[] payload = request.toString().getBytes(StandardCharsets.UTF_8);
            boolean streaming = request.optBoolean("stream");
            connection.setInstanceFollowRedirects(false);
            connection.setConnectTimeout(9000);
            connection.setReadTimeout(22000);
            connection.setRequestMethod("POST");
            connection.setDoOutput(true);
            connection.setFixedLengthStreamingMode(payload.length);
            connection.setRequestProperty("Accept", streaming ? "text/event-stream, application/json" : "application/json");
            connection.setRequestProperty("Content-Type", "application/json");
            connection.setRequestProperty("Authorization", "Bearer " + token);
            try (OutputStream output = connection.getOutputStream()) { output.write(payload); }
            int status = connection.getResponseCode();
            if (status < 200 || status >= 300) throw readRejection(status, connection.getErrorStream());
            try (InputStream input = connection.getInputStream()) {
                String type = connection.getContentType();
                if (type != null && type.toLowerCase(Locale.ROOT).contains("text/event-stream")) return streamText(input);
                return responseText(new JSONObject(readBody(input, RESPONSE_LIMIT)));
            }
        } catch (SocketTimeoutException error) {
            throw new IOException("A NVIDIA demorou para responder.");
        } catch (JSONException error) {
            throw new IOException("A NVIDIA retornou uma resposta em formato inesperado.");
        } finally {
            connection.disconnect();
        }
    }

    private static String readBody(InputStream input, int limit) throws IOException {
        ByteArrayOutputStream result = new ByteArrayOutputStream();
        byte[] buffer = new byte[4096];
        int size;
        while ((size = input.read(buffer)) != -1) {
            if (result.size() + size > limit) throw new IOException("A resposta da NVIDIA excedeu o limite esperado.");
            result.write(buffer, 0, size);
        }
        return new String(result.toByteArray(), StandardCharsets.UTF_8);
    }

    private static Rejection readRejection(int status, InputStream errorStream) {
        String body = "";
        if (errorStream != null) {
            try (InputStream input = errorStream) { body = readBody(input, 8192); }
            catch (IOException ignored) { }
        }
        return rejection(status, body);
    }

    static String responseText(JSONObject response) throws IOException {
        if (response.has("error")) throw rejection(response.optInt("status", 400), response.toString());
        return visibleText(chunkText(response, "message"));
    }

    static String streamText(InputStream input) throws Exception {
        StringBuilder answer = new StringBuilder();
        try (BufferedReader reader = new BufferedReader(new InputStreamReader(input, StandardCharsets.UTF_8))) {
            int size = 0;
            String line;
            while ((line = reader.readLine()) != null) {
                size += line.length() + 1;
                if (size > RESPONSE_LIMIT) throw new IOException("A resposta da NVIDIA excedeu o limite esperado.");
                if (!line.startsWith("data:")) continue;
                String data = line.substring(5).trim();
                if ("[DONE]".equals(data)) break;
                if (data.isEmpty()) continue;
                JSONObject event = new JSONObject(data);
                if (event.has("error")) throw rejection(event.optInt("status", 400), data);
                answer.append(chunkText(event, "delta"));
            }
        }
        return visibleText(answer.toString());
    }

    private static String chunkText(JSONObject data, String messageKey) {
        JSONArray choices = data.optJSONArray("choices");
        JSONObject choice = choices == null ? null : choices.optJSONObject(0);
        JSONObject message = choice == null ? null : choice.optJSONObject(messageKey);
        Object content = message == null ? null : message.opt("content");
        return content instanceof String ? (String) content : "";
    }

    private static String visibleText(String content) throws IOException {
        String text = content.replaceAll("(?is)<think>.*?</think>", "").trim();
        if (text.isEmpty()) throw new Rejection(200, Reason.EMPTY, "O modelo NVIDIA não devolveu texto.");
        return text.substring(0, Math.min(text.length(), 5000));
    }

    private enum Reason { FORMAT, MODEL, KEY, POLICY, LENGTH, SERVICE, EMPTY, OTHER }

    static final class Rejection extends IOException {
        private final Reason reason;

        Rejection(int status, Reason reason, String message) {
            super(status == 200 ? message : message + " (HTTP " + status + ").");
            this.reason = reason;
        }

        boolean canRetryWithStreaming() {
            return reason == Reason.FORMAT;
        }

        boolean canUseOtherModel() {
            return reason == Reason.FORMAT || reason == Reason.MODEL || reason == Reason.SERVICE || reason == Reason.EMPTY;
        }
    }

    static Rejection rejection(int status, String body) {
        String detail = body.toLowerCase(Locale.ROOT);
        if (status == 401 || has(detail, "invalid_api_key", "invalid api key", "expired api key", "invalid bearer", "unauthorized access")) {
            return new Rejection(status, Reason.KEY, "A NVIDIA recusou a chave de API");
        }
        if (status == 402 || has(detail, "insufficient_quota", "insufficient credits", "out of credits", "payment required")) {
            return new Rejection(status, Reason.OTHER, "Confira os créditos da sua conta NVIDIA");
        }
        if (status == 429 || has(detail, "rate_limit", "rate limit exceeded", "too many requests")) {
            return new Rejection(status, Reason.OTHER, "A NVIDIA atingiu o limite de pedidos. Tente de novo em instantes");
        }
        if (has(detail, "content_policy", "content policy", "content moderation", "content_filter", "guardrail")) {
            return new Rejection(status, Reason.POLICY, "A NVIDIA recusou o conteúdo da pergunta");
        }
        if (status == 403 || status == 404 || has(detail, "model_not_found", "unknown model", "invalid model", "model does not exist",
                "model is not available", "model is not supported", "model not supported")) {
            return new Rejection(status, Reason.MODEL, "O modelo NVIDIA está indisponível para esta chave. Use o modelo recomendado nas configurações");
        }
        if (has(detail, "context_length_exceeded", "maximum context length", "prompt too long", "input is too long")) {
            return new Rejection(status, Reason.LENGTH, "A consulta excedeu o tamanho aceito pelo modelo. Comece uma conversa nova ou encurte a pergunta");
        }
        if (status == 400 || status == 422) {
            return new Rejection(status, Reason.FORMAT, "O modelo NVIDIA recusou o formato do pedido. Use Testar conexão nas configurações");
        }
        if (status >= 500) return new Rejection(status, Reason.SERVICE, "A NVIDIA está temporariamente indisponível");
        return new Rejection(status, Reason.OTHER, "A NVIDIA não conseguiu processar o pedido");
    }

    private static boolean has(String detail, String... matches) {
        for (String match : matches) if (detail.contains(match)) return true;
        return false;
    }
}
