package fm.giro.diario;

import android.content.Context;
import android.content.SharedPreferences;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.IOException;

/** Read-only sync of a user's explicitly selected public ListenBrainz history. */
final class ListenBrainz {
    private final SharedPreferences prefs;
    private final History history;
    private static final int PAGE = 100;
    private static final long OVERLAP = 48 * 3600L;
    ListenBrainz(Context context, History history) {
        prefs = context.getSharedPreferences("listenbrainz", Context.MODE_PRIVATE);
        this.history = history;
    }
    JSONObject status() throws Exception {
        return new JSONObject().put("user", prefs.getString("user", ""))
            .put("last", prefs.getLong("last", 0));
    }
    void disconnect() { prefs.edit().clear().apply(); }
    JSONObject connect(String user) throws Exception {
        user = user.trim();
        if (user.isEmpty() || user.length() > 100 || user.indexOf('/') >= 0 ||
            user.indexOf('\\') >= 0 || user.equals(".") || user.equals(".."))
            throw new IOException("Informe o nome de usuário MusicBrainz/ListenBrainz.");
        // Verify before changing settings; history is a public read-only endpoint.
        fetch(user, 0, 1);
        if (!user.equals(prefs.getString("user", ""))) prefs.edit().clear().putString("user", user).apply();
        return status();
    }
    private JSONArray fetch(String user, long before, int count) throws Exception {
        String url = "https://api.listenbrainz.org/1/user/" + Spotify.encode(user).replace("+", "%20")
            + "/listens?count=" + count + (before > 0 ? "&max_ts=" + before : "");
        JSONObject response = Spotify.request(url, null, null, "Giro/3.0.5 (https://github.com/pilot22751/giro)");
        return response.getJSONObject("payload").getJSONArray("listens");
    }
    JSONObject sync() throws Exception {
        String user = prefs.getString("user", "");
        if (user.isEmpty()) throw new IOException("Conecte o ListenBrainz primeiro.");
        long previous = prefs.getLong("cursor_v2", 0);
        long cutoff = previous > 0 ? previous - OVERLAP : System.currentTimeMillis()/1000 - 30*86400L;
        long before = 0, newest = previous;
        int received = 0, eligible = 0;
        History.Result total = new History.Result();
        boolean complete = false;
        for (int page = 0; page < 30; page++) {
            JSONArray rows = fetch(user, before, PAGE);
            if (rows.length() == 0) { complete = true; break; }
            JSONArray batch = new JSONArray();
            long oldest = Long.MAX_VALUE;
            for (int i = 0; i < rows.length(); i++) {
                JSONObject row = rows.optJSONObject(i);
                if (row == null) continue;
                long ts = row.optLong("listened_at", 0);
                if (ts <= 0) continue;
                newest = Math.max(newest, ts);
                oldest = Math.min(oldest, ts);
                if (ts < cutoff) continue;
                received++;
                JSONObject meta = row.optJSONObject("track_metadata");
                if (meta == null) continue;
                JSONObject extra = meta.optJSONObject("additional_info");
                if (extra == null) extra = new JSONObject();
                String id = extra.optString("spotify_id", extra.optString("origin_url", ""));
                String service = extra.optString("music_service", "").toLowerCase(java.util.Locale.ROOT);
                // Import the user-selected ListenBrainz diary even if source metadata is absent.
                if (meta.optString("track_name").trim().isEmpty() || meta.optString("artist_name").trim().isEmpty()) continue;
                eligible++;
                String uri = id.replace("http://open.spotify.com/track/", "spotify:track:").replace("https://open.spotify.com/track/", "spotify:track:").split("[?#]", 2)[0];
                if (!uri.matches("spotify:track:[A-Za-z0-9]{22}")) uri = "";
                long played = extra.optLong("duration_played_ms", -1);
                if (played < 0 && extra.has("duration_played")) played = extra.optLong("duration_played", -1)*1000L;
                if (played < 0 || played > 86400000L) played = -1;
                batch.put(new JSONObject().put("played", played).put("ts", ts*1000L).put("title", meta.optString("track_name"))
                    .put("artist", meta.optString("artist_name")).put("album", meta.optString("release_name"))
                    .put("uri", uri));
            }
            total.append(history.readListenBrainz(batch));
            if (rows.length() < PAGE || oldest <= cutoff) { complete = true; break; }
            if (oldest == Long.MAX_VALUE || (before > 0 && oldest >= before))
                throw new IOException("A paginação do ListenBrainz não avançou.");
            before = oldest;
        }
        if (!complete) throw new IOException("Sincronização parcial: tente novamente; histórico muito grande.");
        prefs.edit().putLong("cursor_v2", newest).putLong("last", System.currentTimeMillis()).apply();
        return total.json().put("received", received).put("eligible", eligible).put("latest", newest*1000L);
    }
}
