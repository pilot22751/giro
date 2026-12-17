package fm.giro.diario;

import android.content.Context;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.SystemClock;
import org.json.JSONArray;
import org.json.JSONObject;

import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Reads only public Spotify listens. This client never uploads an export or asks for a token. */
final class ListenBrainz {
    static final int PAGE = 100;
    private static final int MAX_PAGES = 4;
    private static final long DAY = 86400;
    private static final Pattern TRACK = Pattern.compile(
        "(?:spotify:track:|https?://open[.]spotify[.]com/(?:intl-[a-zA-Z-]+/)?track/)([a-zA-Z0-9]{22})/?(?:[?#].*)?");
    private final History history;
    private final SharedPreferences prefs;
    private final Reader api;
    private long nextRequest;

    interface Reader {
        JSONObject get(String user, String endpoint) throws Exception;
    }

    ListenBrainz(Context context, History history) {
        this(context, history, (user, endpoint) -> Spotify.request("https://api.listenbrainz.org/1/user/" +
            Uri.encode(user) + "/" + endpoint, null, null, Catalog.AGENT));
    }

    ListenBrainz(Context context, History history, Reader api) {
        this.history = history;
        this.api = api;
        prefs = context.getSharedPreferences("listenbrainz", Context.MODE_PRIVATE);
    }

    JSONObject status() throws Exception {
        return new JSONObject().put("user", prefs.getString("user", ""))
            .put("lastSync", prefs.getLong("lastSync", 0))
            .put("through", Math.max(0, prefs.getLong("before", 0) - 1) * 1000)
            .put("scanAdded", prefs.getInt("scanAdded", 0))
            .put("scanUpdated", prefs.getInt("scanUpdated", 0))
            .put("more", prefs.getLong("before", 0) > 0);
    }

    JSONObject disconnect() throws Exception {
        prefs.edit().clear().apply();
        return status();
    }

    private JSONObject fetch(String user, String path) throws Exception {
        long wait = nextRequest - SystemClock.elapsedRealtime();
        if (wait > 2000) throw new IOException("O ListenBrainz limitou as consultas. Tente novamente em alguns minutos.");
        if (wait > 0) Thread.sleep(wait);
        nextRequest = SystemClock.elapsedRealtime() + 1050;
        try {
            JSONObject payload = api.get(user, path).optJSONObject("payload");
            if (payload == null || payload.optJSONArray("listens") == null) {
                throw new IOException("O ListenBrainz retornou um histórico inválido. Tente de novo.");
            }
            return payload;
        } catch (Spotify.HttpError error) {
            if (error.status == 404) throw new IOException("Perfil não encontrado. Confira seu nome de usuário do ListenBrainz.");
            if (error.status == 429) {
                nextRequest = SystemClock.elapsedRealtime() + 120000;
                throw new IOException("Muitas consultas ao ListenBrainz. Aguarde dois minutos.");
            }
            throw new IOException("O ListenBrainz está indisponível (HTTP " + error.status + ").");
        }
    }

    // All calls are serialized on the ListenBrainz executor. A batch is persisted before the
    // cursor moves. Loss of the preference write is harmless because listen IDs are stable.
    JSONObject sync(String connectUser, boolean manual) throws Exception {
        return sync(connectUser, manual, false);
    }

    JSONObject sync(String connectUser, boolean manual, boolean all) throws Exception {
        String current = prefs.getString("user", "");
        String user = connectUser == null ? current : connectUser.trim();
        if (user.isEmpty() || user.length() > 64 || user.matches(".*[/?#\\\\].*") ||
            user.equals(".") || user.equals("..") || user.matches("(?s).*\\p{Cntrl}.*")) {
            throw new IllegalArgumentException("Informe só o nome de usuário do ListenBrainz.");
        }
        if (!current.isEmpty() && !current.equalsIgnoreCase(user)) {
            throw new IllegalArgumentException("Desconecte o perfil anterior antes de trocar de usuário.");
        }
        long now = System.currentTimeMillis() / 1000;
        long before = prefs.getLong("before", 0);
        long newest = prefs.getLong("newest", 0);
        boolean continuing = before > 0;
        long headAt = prefs.getLong("headAt", 0);
        int accumulated = continuing ? prefs.getInt("scanAdded", 0) : 0;
        int corrected = continuing ? prefs.getInt("scanUpdated", 0) : 0;
        long floor;
        if (before > 0) floor = prefs.getLong("floor", 1);
        else if (all) floor = 1;
        else if (newest > 0) floor = newest - (manual ? 2 * DAY : 3600);
        else {
            long zip = history.info().getLong("zipMax") / 1000;
            floor = zip > 0 ? Math.min(zip, now) - 2 * DAY : now - 30 * DAY;
        }
        floor = Math.max(1, floor);
        List<History.Play> batch = new ArrayList<>();
        int ignored = 0;
        // When a long import resumes, refresh the latest tracks too. Do not
        // advance the original watermark for this sample: there might be more
        // than one page of newer listens to fetch after the backfill finishes.
        boolean refreshHead = continuing && (manual || now - headAt >= 60 || now < headAt);
        if (!continuing || refreshHead) headAt = now;
        for (int page = refreshHead ? -1 : 0; page < MAX_PAGES; page++) {
            boolean sample = page < 0;
            String path = "listens?count=" + PAGE + (sample || before == 0 ? "" : "&max_ts=" + before);
            JSONArray listens = fetch(user, path).getJSONArray("listens");
            long oldest = Long.MAX_VALUE;
            for (int i = 0; i < listens.length(); i++) {
                JSONObject listen = listens.optJSONObject(i);
                long at = listen == null ? 0 : listen.optLong("listened_at");
                if (at <= 0 || at > now + 300) { ignored++; continue; }
                oldest = Math.min(oldest, at);
                if (at < floor) continue;
                // A profile may play tracks on several services. Advance past
                // the others too, or every poll re-scans their entire history.
                if (!sample) newest = Math.max(newest, at);
                History.Play play = parse(listen);
                if (play == null) { ignored++; continue; }
                batch.add(play);
            }
            if (sample) continue;
            if (oldest < floor || listens.length() < PAGE) {
                before = 0;
                break;
            }
            if (oldest == Long.MAX_VALUE || (before != 0 && oldest >= before - 1)) {
                throw new IOException("O ListenBrainz repetiu a página. Tente sincronizar novamente.");
            }
            // max_ts is exclusive. Re-read the boundary second to retain simultaneous tracks.
            before = oldest + 1;
        }
        History.Result result = history.mergeListens(batch);
        SharedPreferences.Editor edit = prefs.edit().putString("user", user).putLong("before", before)
            .putLong("floor", floor).putLong("newest", newest).putLong("headAt", headAt)
            .putInt("scanAdded", accumulated + result.added).putInt("scanUpdated", corrected + result.updated);
        if (before == 0) {
            edit.putLong("lastSync", System.currentTimeMillis());
            // Profiles with a large history from another service should not scan it
            // in full every minute while waiting for their first Spotify event.
            if (newest == 0) edit.putLong("newest", now);
        }
        edit.apply();
        return result.json().put("ignored", ignored).put("status", status());
    }

    JSONObject playingNow() throws Exception {
        String user = prefs.getString("user", "");
        if (user.isEmpty()) return new JSONObject();
        JSONObject data = fetch(user, "playing-now");
        JSONObject item = data.getJSONArray("listens").optJSONObject(0);
        if (!data.optBoolean("playing_now") || item == null) return new JSONObject();
        History.Play play = metadata(item);
        if (play == null) return new JSONObject();
        return new JSONObject().put("title", play.title).put("artist", play.artist)
            .put("album", play.album).put("uri", play.uri);
    }

    static History.Play parse(JSONObject listen) {
        long seconds = listen.optLong("listened_at");
        if (seconds <= 0 || seconds >= 4102444800L) return null;
        History.Play play = metadata(listen);
        if (play == null) return null;
        play.ts = seconds * 1000;
        play.precise = true;
        // recording_msid identifies a song, not a play. Repeated listens need distinct keys.
        play.listenId = seconds + "/" + (play.uri.isEmpty()
            ? new JSONArray().put(History.normalize(play.artist)).put(History.normalize(play.title)).toString()
            : play.uri);
        return play.valid() ? play : null;
    }

    private static History.Play metadata(JSONObject listen) {
        JSONObject meta = listen.optJSONObject("track_metadata");
        JSONObject extra = meta == null ? null : meta.optJSONObject("additional_info");
        if (extra == null) return null;
        String service = History.normalize(text(extra, "music_service"));
        String origin = text(extra, "origin_url");
        String id = text(extra, "spotify_id");
        String uri = trackUri(origin);
        if (uri.isEmpty()) uri = id.matches("[A-Za-z0-9]{22}") ? "spotify:track:" + id : trackUri(id);
        // A Spotify link inside mbid_mapping.url_rels does not establish the source.
        if (service.isEmpty() ? uri.isEmpty() : !service.matches("(?:spotify|(?:open[.])?spotify[.]com)")) return null;
        if (nonTrack(origin) || nonTrack(id)) return null;
        History.Play play = new History.Play();
        play.uri = uri;
        play.title = text(meta, "track_name");
        play.album = text(meta, "release_name");
        play.artist = first(extra, "release_artist_names");
        if (play.artist.isEmpty()) play.artist = text(extra, "release_artist_name");
        if (play.artist.isEmpty() || "Various Artists".equalsIgnoreCase(play.artist)) play.artist = first(extra, "artist_names");
        if (play.artist.isEmpty()) play.artist = text(meta, "artist_name");
        if (play.title.isEmpty() || play.artist.isEmpty()) return null;
        play.ms = extra.optLong("ms_played", -1);
        if (play.ms < 0 || play.ms > 86400000L) {
            play.ms = extra.optLong("duration_ms", -1);
            if (play.ms <= 0 || play.ms > 86400000L) {
                double seconds = extra.optDouble("duration", -1);
                if (seconds > 0 && seconds <= 86400) play.ms = Math.round(seconds * 1000);
            }
            if (play.ms <= 0 || play.ms > 86400000L) {
                play.ms = 0;
                play.durationKind = 2;
            } else play.durationKind = 1;
        }
        return play;
    }

    private static String text(JSONObject data, String key) {
        Object value = data.opt(key);
        return value instanceof String && ((String)value).length() <= 1500 ? ((String)value).trim() : "";
    }

    private static String first(JSONObject data, String key) {
        JSONArray names = data.optJSONArray(key);
        if (names == null || !(names.opt(0) instanceof String)) return "";
        String name = names.optString(0).trim();
        return name.length() <= 1500 ? name : "";
    }

    private static boolean nonTrack(String value) {
        if (value.isEmpty()) return false;
        if (value.startsWith("spotify:")) return !value.startsWith("spotify:track:");
        return value.contains("open.spotify.com/") &&
            (value.contains("/episode/") || value.contains("/show/") ||
             value.contains("/chapter/") || value.contains("/audiobook/"));
    }

    private static String trackUri(String value) {
        Matcher match = TRACK.matcher(value);
        return match.matches() ? "spotify:track:" + match.group(1) : "";
    }
}
