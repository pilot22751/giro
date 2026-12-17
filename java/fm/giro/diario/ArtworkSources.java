package fm.giro.diario;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

final class ArtworkSources {
    private static final String AUDIO_DB = "https://www.theaudiodb.com/api/v1/json/";
    private static final String FANART = "https://webservice.fanart.tv/v3/music/";
    private static final String DEEZER = "https://api.deezer.com/";
    private static final String LAST_FM = "https://ws.audioscrobbler.com/2.0/";
    private static final String ITUNES = "https://itunes.apple.com/search";
    // A different edition can illustrate the same album, but a live recording,
    // remix or collaborator credit must never be stripped from a title.
    private static final Pattern EDITION = Pattern.compile(
        "(?i)^(?:\\d{4} )?(?:remaster(?:ed)?(?: version)?|deluxe(?: edition| version)?|" +
        "super deluxe(?: edition)?|expanded edition|\\d{1,3}(?:st|nd|rd|th) anniversary edition)(?: \\d{4})?$");
    private static final Pattern SUFFIX = Pattern.compile(
        "^(.+)\\s+(?:\\(([^()]+)\\)|\\[([^\\[\\]]+)\\]|[-–—]\\s+([^()\\[\\]]+))$");

    static String baseTitle(String title) {
        Matcher match = SUFFIX.matcher(title.trim());
        if (!match.matches()) return "";
        String suffix = match.group(2) != null ? match.group(2) : match.group(3) != null ? match.group(3) : match.group(4);
        String base = match.group(1).trim();
        return EDITION.matcher(suffix.trim()).matches() && base.matches(".*[\\p{L}\\p{N}].*") ? base : "";
    }

    static final class Entry {
        final String url;
        final String provider;
        final String source;
        final String artistId;
        final String albumId;
        final String album;

        Entry(String url, String provider, String source, String artistId, String albumId, String album) {
            this.url = imageLink(url) ? url : "";
            this.provider = provider;
            this.source = source;
            this.artistId = artistId;
            this.albumId = albumId;
            this.album = "null".equals(album) ? "" : album;
        }
    }

    private final CatalogKeys keys;
    private final Map<String, Long> nextRequest = new HashMap<>();
    private final Map<String, Long> cooldowns = new HashMap<>();

    ArtworkSources(CatalogKeys keys) { this.keys = keys; }

    Entry audioArtist(String artist, String title, String album) throws Exception {
        JSONArray matches = audio("search.php?s=" + encode(artist)).optJSONArray("artists");
        JSONObject value = unique(matches, "strArtist", artist, "idArtist");
        if (value == null && matchingCount(matches, "strArtist", artist) > 1) {
            JSONObject credit = album.isEmpty() ? audioTrackRow(artist, title) : audioAlbumRow(artist, album);
            String id = credit == null ? "" : credit.optString("idArtist");
            if (numericId(id)) value = unique(audio("artist.php?i=" + id).optJSONArray("artists"), "strArtist", artist, "idArtist");
        }
        if (value == null) return null;
        String photo = value.optString("strArtistThumb");
        if (!imageLink(photo)) photo = value.optString("strArtistWideThumb");
        return new Entry(photo, "TheAudioDB",
            numericLink("https://www.theaudiodb.com/artist/", value.optString("idArtist")),
            uuid(value.optString("strMusicBrainzID")), "", "");
    }

    Entry audioAlbum(String artist, String album) throws Exception {
        JSONObject value = audioAlbumRow(artist, album);
        if (value == null) return null;
        String photo = value.optString("strAlbumThumb");
        if (!imageLink(photo)) photo = value.optString("strAlbumThumbHQ");
        return new Entry(photo, "TheAudioDB", numericLink("https://www.theaudiodb.com/album/", value.optString("idAlbum")),
            uuid(value.optString("strMusicBrainzArtistID")), uuid(value.optString("strMusicBrainzID")), value.optString("strAlbum"));
    }

    Entry audioTrack(String artist, String title) throws Exception {
        JSONObject value = audioTrackRow(artist, title);
        if (value == null) return null;
        return new Entry(value.optString("strTrackThumb"), "TheAudioDB",
            numericLink("https://www.theaudiodb.com/track/", value.optString("idTrack")),
            uuid(value.optString("strMusicBrainzArtistID")), uuid(value.optString("strMusicBrainzAlbumID")), value.optString("strAlbum"));
    }

    private JSONObject audioAlbumRow(String artist, String album) throws Exception {
        JSONArray matches = audio("searchalbum.php?s=" + encode(artist) + "&a=" + encode(album)).optJSONArray("album");
        return creditMatch(matches, "strArtist", artist, "strAlbum", album, "idAlbum");
    }

    private JSONObject audioTrackRow(String artist, String title) throws Exception {
        if (title.isEmpty()) return null;
        JSONArray matches = audio("searchtrack.php?s=" + encode(artist) + "&t=" + encode(title)).optJSONArray("track");
        return creditMatch(matches, "strArtist", artist, "strTrack", title, "idAlbum");
    }

    private JSONObject audio(String path) throws Exception {
        String credential = keys.key("audioDb");
        boolean free = credential.isEmpty() || "123".equals(credential);
        try {
            return get(AUDIO_DB + (free ? "123" : credential) + "/" + path, free ? 2100 : 650);
        } catch (ProviderError error) {
            if (free || (error.status != 401 && error.status != 403)) throw error;
            return get(AUDIO_DB + "123/" + path, 2100);
        }
    }

    Entry deezerArtist(String artist) throws Exception {
        JSONArray values = get(DEEZER + "search/artist?limit=10&q=" + encode(artist), 300).optJSONArray("data");
        JSONObject match = unique(values, "name", artist, "id");
        if (match == null) return null;
        return new Entry(match.optString("picture_big"), "Deezer", numericLink("https://www.deezer.com/artist/", match.optString("id")), "", "", "");
    }

    Entry deezerRelease(String artist, String album, String track) throws Exception {
        boolean findTrack = album.isEmpty();
        String name = findTrack ? track : album;
        String query = "artist:" + quoted(artist) + " " + (findTrack ? "track:" : "album:") + quoted(name);
        JSONArray values = get(DEEZER + "search/" + (findTrack ? "track" : "album") + "?limit=10&q=" + encode(query), 300).optJSONArray("data");
        JSONObject match = null;
        for (int i = 0; values != null && i < values.length(); i++) {
            JSONObject item = values.optJSONObject(i);
            JSONObject credit = item == null ? null : item.optJSONObject("artist");
            if (credit == null || !Catalog.same(credit.optString("name"), artist) || !Catalog.same(item.optString("title"), name)) continue;
            JSONObject release = findTrack ? item.optJSONObject("album") : item;
            if (release == null) continue;
            if (match != null && !match.optString("id").equals(release.optString("id"))) return null;
            match = release;
        }
        if (match == null) return null;
        return new Entry(match.optString("cover_big"), "Deezer", numericLink("https://www.deezer.com/album/", match.optString("id")),
            "", "", match.optString("title"));
    }

    Entry fanartArtist(String id) throws Exception {
        String apiKey = keys.key("fanart");
        if (apiKey.isEmpty() || !Catalog.validId(id)) return null;
        JSONObject data = get(FANART + id + "?api_key=" + encode(apiKey), 750);
        return new Entry(bestFanart(data.optJSONArray("artistthumb")), "Fanart.tv", "https://fanart.tv/artist/" + id, id, "", "");
    }

    Entry fanartAlbum(String id) throws Exception {
        String apiKey = keys.key("fanart");
        if (apiKey.isEmpty() || !Catalog.validId(id)) return null;
        JSONObject data = get(FANART + "albums/" + id + "?api_key=" + encode(apiKey), 750);
        JSONObject albums = data.optJSONObject("albums");
        JSONObject album = albums == null ? null : albums.optJSONObject(id);
        if (album == null) return null;
        return new Entry(bestFanart(album.optJSONArray("albumcover")), "Fanart.tv", "https://fanart.tv/music/", "", id, "");
    }

    private static String bestFanart(JSONArray images) {
        int likes = -1;
        String best = "";
        for (int i = 0; images != null && i < images.length(); i++) {
            JSONObject item = images.optJSONObject(i);
            if (item == null || !imageLink(item.optString("url")) || item.optInt("likes") <= likes) continue;
            likes = item.optInt("likes");
            best = item.optString("url");
        }
        return best;
    }

    Entry lastFmArtist(String artist, String id) throws Exception {
        JSONObject value = lastFm("artist.getInfo", "&artist=" + encode(artist) + (Catalog.validId(id) ? "&mbid=" + id : "")).optJSONObject("artist");
        if (value == null || !Catalog.same(artist, value.optString("name"))) return null;
        if (Catalog.validId(id) && Catalog.validId(value.optString("mbid")) && !id.equals(value.optString("mbid"))) return null;
        return new Entry(lastFmImage(value.optJSONArray("image")), "Last.fm", value.optString("url"), uuid(value.optString("mbid")), "", "");
    }

    Entry lastFmAlbum(String artist, String album) throws Exception {
        JSONObject value = lastFm("album.getInfo", "&artist=" + encode(artist) + "&album=" + encode(album)).optJSONObject("album");
        if (value == null || !Catalog.same(artist, value.optString("artist")) || !Catalog.same(album, value.optString("name"))) return null;
        return new Entry(lastFmImage(value.optJSONArray("image")), "Last.fm", value.optString("url"), "", "", album);
    }

    static String lastFmImage(JSONArray values) {
        for (int i = values == null ? -1 : values.length() - 1; i >= 0; i--) {
            JSONObject value = values.optJSONObject(i);
            String url = value == null ? "" : value.optString("#text");
            if (imageLink(url) && !url.contains("2a96cbd8b46e442fc41c2b86b821562f") && !url.contains("noimage")) return url;
        }
        return "";
    }

    private JSONObject lastFm(String method, String arguments) throws Exception {
        String apiKey = keys.key("lastFm");
        if (apiKey.isEmpty()) return new JSONObject();
        return get(LAST_FM + "?method=" + method + arguments + "&format=json&api_key=" + encode(apiKey), 350);
    }

    String itunesTrackAlbum(String artist, String title) throws Exception {
        JSONArray values = get(ITUNES + "?country=BR&entity=song&limit=12&term=" + encode(artist + " " + title), 3250).optJSONArray("results");
        return uniqueItunesAlbum(values, artist, title);
    }

    static String uniqueItunesAlbum(JSONArray values, String artist, String title) {
        String album = "";
        for (int i = 0; values != null && i < values.length(); i++) {
            JSONObject item = values.optJSONObject(i);
            if (item == null || !Catalog.same(artist, item.optString("artistName")) || !Catalog.same(title, item.optString("trackName"))) continue;
            String candidate = item.optString("collectionName").replaceFirst("(?i)\\s+[-–]\\s+(Single|EP)$", "").trim();
            if (!candidate.isEmpty() && !item.isNull("collectionName") && candidate.length() <= 260) {
                if (!album.isEmpty() && !Catalog.same(candidate, album)) return "";
                album = candidate;
            }
        }
        return album;
    }

    private static JSONObject creditMatch(JSONArray items, String artistKey, String artist, String titleKey, String title, String idKey) throws Exception {
        JSONArray credits = new JSONArray();
        for (int i = 0; items != null && i < items.length(); i++) {
            JSONObject row = items.optJSONObject(i);
            if (row != null && Catalog.same(artist, row.optString(artistKey))) credits.put(row);
        }
        return unique(credits, titleKey, title, idKey);
    }

    static JSONObject unique(JSONArray items, String nameKey, String name, String idKey) {
        if (name.trim().isEmpty()) return null;
        JSONObject match = null;
        boolean exact = false;
        boolean ambiguous = false;
        for (int i = 0; items != null && i < items.length(); i++) {
            JSONObject row = items.optJSONObject(i);
            if (row == null || !Catalog.same(name, row.optString(nameKey))) continue;
            boolean exactName = History.normalize(name).equals(History.normalize(row.optString(nameKey)));
            if (exact && !exactName) continue;
            if (match == null || (exactName && !exact)) {
                match = row;
                exact = exactName;
                ambiguous = false;
            } else if (match.optString(idKey).isEmpty() || !match.optString(idKey).equals(row.optString(idKey))) {
                ambiguous = true;
            }
        }
        return ambiguous ? null : match;
    }

    private static int matchingCount(JSONArray items, String key, String name) {
        int count = 0;
        for (int i = 0; items != null && i < items.length(); i++) {
            JSONObject item = items.optJSONObject(i);
            if (item != null && Catalog.same(name, item.optString(key))) count++;
        }
        return count;
    }

    private static String uuid(String id) { return Catalog.validId(id) ? id : ""; }
    private static boolean imageLink(String url) { return url.startsWith("https://") || url.startsWith("http://"); }
    private static boolean numericId(String id) { return id.matches("[0-9]{1,16}"); }
    private static String numericLink(String prefix, String id) { return numericId(id) ? prefix + id : ""; }
    private static String encode(String text) throws Exception { return Spotify.encode(text); }
    private static String quoted(String input) { return "\"" + input.replace("\"", " ") + "\""; }

    static final class ProviderError extends IOException {
        final int status;
        ProviderError(int status) { super("Catálogo indisponível (HTTP " + status + ")."); this.status = status; }
    }

    private JSONObject get(String endpoint, int minimumInterval) throws Exception {
        URL url = new URL(endpoint);
        String host = url.getHost().toLowerCase(Locale.ROOT);
        long wait;
        synchronized (nextRequest) {
            long now = android.os.SystemClock.elapsedRealtime();
            if (cooldowns.getOrDefault(host, 0L) > now) throw new ProviderError(429);
            wait = Math.max(0, nextRequest.getOrDefault(host, 0L) - now);
            nextRequest.put(host, now + wait + minimumInterval);
        }
        if (wait > 0) Thread.sleep(wait);
        synchronized (nextRequest) {
            if (cooldowns.getOrDefault(host, 0L) > android.os.SystemClock.elapsedRealtime()) throw new ProviderError(429);
        }
        HttpURLConnection request = (HttpURLConnection) url.openConnection();
        try {
            request.setInstanceFollowRedirects(false);
            request.setConnectTimeout(3500);
            request.setReadTimeout(5500);
            request.setRequestProperty("User-Agent", Catalog.AGENT);
            request.setRequestProperty("Accept", "application/json");
            int status = request.getResponseCode();
            if (status == 404) return new JSONObject();
            if (status == 429 || status >= 500 || (status == 403 && "api.deezer.com".equals(host))) {
                synchronized (nextRequest) {
                    cooldowns.put(host, android.os.SystemClock.elapsedRealtime() + (status == 429 ? 65_000L : 20_000L));
                }
            }
            if (status != 200) throw new ProviderError(status);
            try (InputStream input = request.getInputStream(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
                byte[] buffer = new byte[8192];
                int n;
                while ((n = input.read(buffer)) != -1) {
                    if (out.size() + n > 1_000_000) throw new IOException("Resposta do catálogo excede o tamanho esperado.");
                    out.write(buffer, 0, n);
                }
                return new JSONObject(new String(out.toByteArray(), StandardCharsets.UTF_8));
            }
        } catch (ProviderError error) {
            throw error;
        } catch (IOException error) {
            synchronized (nextRequest) { cooldowns.put(host, android.os.SystemClock.elapsedRealtime() + 20_000L); }
            throw error;
        } finally {
            request.disconnect();
        }
    }
}
