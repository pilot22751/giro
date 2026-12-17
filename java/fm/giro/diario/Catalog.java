package fm.giro.diario;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Iterator;
import java.util.LinkedHashSet;
import java.util.Set;
import java.util.Locale;

final class Catalog {
    static final String AGENT = "GiroMusical/4.0 (https://github.com/pilot22751/giro)";
    private static final String MB = "https://musicbrainz.org/ws/2/";
    private static final String CAA = "https://coverartarchive.org/";
    private static final String COMMONS = "https://commons.wikimedia.org/w/api.php";
    private static final String WD_API = "https://www.wikidata.org/w/api.php?format=json&action=wbgetentities&props=claims%7Clabels%7Caliases&languages=en%7Cpt";
    private static final String WD = "https://www.wikidata.org/wiki/Special:EntityData/";
    private static final long DAY = 86_400_000L;
    private static final int IMAGE_LIMIT = 3_000_000;
    private final File folder;
    private final CatalogKeys keys;
    private final ArtworkSources sources;
    private final Object[][] artworkLocks = new Object[3][16];
    private long nextMusicBrainz;

    Catalog(Context context) {
        folder = new File(context.getCacheDir(), "music-catalog");
        keys = new CatalogKeys(context);
        sources = new ArtworkSources(keys);
        for (Object[] locks : artworkLocks) for (int i = 0; i < locks.length; i++) locks[i] = new Object();
    }

    JSONObject keyStatus() throws Exception { return keys.status(); }

    synchronized JSONObject setKeys(JSONObject values) throws Exception { return keys.configure(values); }

    JSONObject discography(String name, String title, String album) throws Exception {
        String link = artist(name, title, album).optString("catalog");
        String id = link.substring(link.lastIndexOf('/')+1);
        if (!validId(id)) return new JSONObject();
        String cache = digest("albums-v1/" + id);
        JSONObject saved = read(cache);
        if (saved != null) return saved;
        JSONArray groups = mb("release-group?artist=" + id + "&type=album&limit=100&fmt=json")
            .optJSONArray("release-groups");
        JSONArray albums = new JSONArray();
        if (groups != null) for (int i=0; i<groups.length(); i++) {
            JSONObject item=groups.optJSONObject(i);
            if (item==null || !"Album".equals(item.optString("primary-type"))) continue;
            JSONArray secondary=item.optJSONArray("secondary-types");
            if (secondary!=null && secondary.length()>0) continue;
            String date=item.optString("first-release-date"), text=item.optString("title").trim();
            if (date.length()>=4 && !text.isEmpty())
                albums.put(new JSONObject().put("name",text).put("date",date));
        }
        return save(cache, new JSONObject().put("albums",albums));
    }

    JSONObject artist(String artist) throws Exception {
        return artist(artist, "", "");
    }

    JSONObject artist(String artist, String track, String album) throws Exception {
        requireTerm(artist);
        String cacheKey = digest("artist-v4/" + History.normalize(artist));
        String missKey = digest(cacheKey + "/" + History.normalize(track) + "/" + History.normalize(album));
        JSONObject saved = read(cacheKey);
        if (saved != null) return saved;
        JSONObject result = new JSONObject();
        if (read(missKey) != null) return result;
        JSONArray choices;
        try {
            choices = mb("artist/?fmt=json&limit=8&query=" + Spotify.encode("artist:" + quoted(artist))).optJSONArray("artists");
        } catch (IOException unavailable) {
            if (wikidataPortrait(result,artist,cacheKey)) return save(cacheKey,result);
            throw unavailable;
        }
        JSONObject selected = null;
        if (choices != null) {
            for (int i=0; i<choices.length(); i++) {
                JSONObject item = choices.optJSONObject(i);
                if (item == null || !same(artist, item.optString("name")) || item.optInt("score") < 95) continue;
                if (selected != null && item.optInt("score") == selected.optInt("score")) {
                    selected = null;
                    break;
                }
                if (selected == null) selected = item;
            }
        }
        String id = selected == null ? "" : selected.optString("id");
        if (id.isEmpty() && !track.isEmpty()) {
            // Resolve a homonym by matching a recording from the imported history.
            JSONObject recording = recording(track, artist, album);
            id = recording.optString("artistId");
        }
        if (id.isEmpty()) {
            if (wikidataPortrait(result, artist, cacheKey)) return save(cacheKey, result);
            return save(missKey, result);
        }
        if (!id.matches("[a-f0-9-]{36}")) return result;
        result.put("catalog", "https://musicbrainz.org/artist/" + id);
        JSONObject profile;
        try {
            profile = mb("artist/" + id + "?fmt=json&inc=url-rels%2Bgenres");
        } catch (IOException unavailable) {
            if (wikidataPortrait(result,artist,cacheKey)) return save(cacheKey,result);
            throw unavailable;
        }
        result.put("country", profile.optString("country", ""));
        result.put("type", profile.optString("type", ""));
        result.put("description", profile.optString("disambiguation", ""));
        JSONObject area = profile.optJSONObject("area");
        if (area != null) result.put("area", area.optString("name"));
        JSONObject life = profile.optJSONObject("life-span");
        if (life != null && !life.isNull("begin")) result.put("begin", life.optString("begin"));
        JSONArray genres = new JSONArray();
        JSONArray sources = profile.optJSONArray("genres");
        if (sources != null) {
            for (int i=0; i<Math.min(8, sources.length()); i++) {
                JSONObject genre = sources.optJSONObject(i);
                if (genre != null && genre.optInt("count") > 0) genres.put(genre.optString("name"));
            }
        }
        result.put("genres", genres);
        try {
            addLinkedImage(result, profile.optJSONArray("relations"), cacheKey);
            if (!result.has("photo")) wikidataPortrait(result,artist,cacheKey);
        } catch (IOException error) {
            // Keep the artist metadata during a temporary image provider failure.
            result.put("retryImage", true);
        }
        return save(cacheKey, result);
    }

    private void addLinkedImage(JSONObject result, JSONArray relations, String cacheKey) throws Exception {
        String entity = wikidataId(relations);
        if (!entity.isEmpty()) {
            JSONObject payload = Spotify.request(WD + entity + ".json", null, null, AGENT);
            JSONObject entities = payload.optJSONObject("entities");
            JSONObject data = entities == null ? null : entities.optJSONObject(entity);
            if (data != null) {
                JSONObject descriptions = data.optJSONObject("descriptions");
                JSONObject pt = descriptions == null ? null : descriptions.optJSONObject("pt");
                if (pt != null && !result.has("edition")) result.put("description", pt.optString("value"));
                JSONObject claims = data.optJSONObject("claims");
                String image = claim(claims, "P18");
                if (!image.isEmpty()) addPortrait(result, image, cacheKey);
            }
        }
        if (result.has("photo") || relations == null) return;
        for (int i=0; i<relations.length(); i++) {
            JSONObject relation = relations.optJSONObject(i);
            JSONObject url = relation == null ? null : relation.optJSONObject("url");
            String link = url == null ? "" : url.optString("resource");
            String prefix = "https://commons.wikimedia.org/wiki/File:";
            if (link.startsWith(prefix)) {
                addPortrait(result, android.net.Uri.decode(link.substring(prefix.length())), cacheKey);
                return;
            }
        }
    }

    JSONObject recording(String title, String artist, String album) throws Exception {
        requireTerm(title);
        requireTerm(artist);
        String cacheKey = digest("recording-v3/" + History.normalize(artist) + "/" + History.normalize(title)
            + "/" + History.normalize(album));
        JSONObject saved = read(cacheKey);
        if (saved != null) return saved;
        String query = "recording:" + quoted(title) + " AND artist:" + quoted(artist);
        JSONArray choices = mb("recording/?fmt=json&limit=20&query=" + Spotify.encode(query)).optJSONArray("recordings");
        JSONObject result = new JSONObject();
        JSONObject winner = null;
        int score = -1;
        boolean uncertain = false;
        Set<String> artistIds = new LinkedHashSet<>();
        if (choices != null) {
            for (int i=0; i<choices.length(); i++) {
                JSONObject item = choices.optJSONObject(i);
                if (item == null || !same(title, item.optString("title")) || !hasArtist(item, artist)) continue;
                int priority = hasAlbum(item, album) ? 2 : 1;
                if (priority < score) continue;
                if (priority > score) artistIds.clear();
                String credit = artistId(item, artist);
                if (validId(credit)) artistIds.add(credit);
                if (priority == score) {
                    String candidateDate = item.optString("first-release-date");
                    if (!candidateDate.equals(winner.optString("first-release-date"))) uncertain = true;
                    continue;
                }
                winner = item;
                score = priority;
                uncertain = false;
            }
        }
        if (winner != null) {
            String id = winner.optString("id");
            if (id.matches("[a-f0-9-]{36}")) result.put("catalog", "https://musicbrainz.org/recording/" + id);
            String date = winner.optString("first-release-date");
            if (!uncertain && date.matches("[0-9]{4}(-[0-9]{2}){0,2}")) result.put("release", date);
            long length = winner.optLong("length", 0);
            if (length > 0) result.put("length", length);
            if (artistIds.size() == 1 && (album.trim().isEmpty() || score == 2)) result.put("artistId", artistIds.iterator().next());
            JSONArray editions = new JSONArray();
            JSONArray releases = winner.optJSONArray("releases");
            if (releases != null) {
                // Browser-only exports can omit the album. Retain named official editions of this recording.
                for (int i=0; i<releases.length() && editions.length()<8; i++) {
                    JSONObject release = releases.optJSONObject(i);
                    if (release == null || !validId(release.optString("id")) || release.optString("title").trim().isEmpty()
                        || (!album.trim().isEmpty() && !same(album,release.optString("title")))
                        || !"Official".equalsIgnoreCase(release.optString("status"))) continue;
                    editions.put(release.optString("id"));
                }
            }
            result.put("editions", editions);
        }
        return save(cacheKey, result);
    }


    JSONObject artwork(String kind, String artist, String title, String album, boolean retry, boolean cachedOnly) throws Exception {
        requireTerm(artist);
        if ("track".equals(kind) && !album.trim().isEmpty()) return artwork("album", artist, title, album, retry, cachedOnly);
        final int type;
        final String label;
        final String previous;
        switch (kind) {
            case "artist": type = 0; label = ""; previous = "artist-v4/"; break;
            case "album": type = 1; label = album; previous = "album-art-v3/"; break;
            case "track": type = 2; label = title; previous = "track-art-v3/"; break;
            default: throw new IllegalArgumentException("Categoria de imagem desconhecida.");
        }
        if (type != 0) requireTerm(label);
        String term = History.normalize(artist) + (type == 0 ? "" : "/" + History.normalize(label));
        String key = artworkKey(kind, artist, label);
        Object[] locks = artworkLocks[type];
        synchronized (locks[Math.floorMod(key.hashCode(), locks.length)]) {
            JSONObject saved = read(key);
            if (saved == null || "album".equals(saved.optString("illustrates"))) {
                JSONObject prior = previousArtwork(kind, artist, label, previous, term);
                if (prior != null) return prior;
            }
            int generation = keys.generation();
            if (saved != null) {
                boolean portraitOrCover = saved.has("photo") && !"album".equals(saved.optString("illustrates"));
                boolean current = !retry && saved.optInt("providerGeneration", -1) == generation;
                if (type == 0 && !saved.has("photo") && !album.isEmpty() && !saved.optBoolean("hadAlbum")) current = false;
                if (portraitOrCover || (!cachedOnly && current) || (cachedOnly && saved.has("photo"))) return saved;
            }
            if (cachedOnly) {
                if (type == 0 && !album.isEmpty() && album.length() <= 260) {
                    JSONObject cover = artwork("album", artist, title, album, false, true);
                    if (cover.has("photo")) return cover.put("illustrates", "album");
                } else if (type != 0) {
                    String base = ArtworkSources.baseTitle(label);
                    if (!base.isEmpty()) {
                        JSONObject cover = read(artworkKey(kind, artist, base));
                        if (cover == null) cover = previousArtwork(kind, artist, base, previous,
                            History.normalize(artist) + "/" + History.normalize(base));
                        if (cover != null && cover.has("photo")) return cover.put("edition","base");
                    }
                }
                return new JSONObject();
            }
            JSONObject result = new JSONObject();
            if (type == 0) {
                findArtistArtwork(result, artist, title.length() > 260 ? "" : title,
                    album.length() > 260 ? "" : album, key, retry);
                result.put("hadAlbum", !album.isEmpty());
                if (!result.has("photo") && saved != null && saved.has("photo")) return saved;
            } else {
                if (type == 1) findAlbumArtwork(result, artist, album, key);
                else findTrackArtwork(result, artist, title, key, retry);
                if (!result.has("photo")) {
                    String base = ArtworkSources.baseTitle(label);
                    if (!base.isEmpty()) {
                        // No recursive acquisition of locks from the same category. Reuse a
                        // confirmed local image or run a single exact search for the base title.
                        JSONObject cover = read(artworkKey(kind,artist,base));
                        if (cover == null || !cover.has("photo")) {
                            cover = new JSONObject();
                            if (type == 1) findAlbumArtwork(cover, artist, base, key);
                            else findTrackArtwork(cover, artist, base, key, retry);
                        }
                        if (cover.has("photo")) {
                            merge(result, cover);
                            result.put("edition", "base");
                        } else if (cover.optBoolean("retryImage")) result.put("retryImage", true);
                    }
                }
            }
            return save(key, result.put("providerGeneration", generation));
        }
    }

    static String artworkKey(String kind, String artist, String label) throws Exception {
        // Slashes are legal in both artist names and album titles.
        return digest("art-v5/" + new JSONArray().put(kind).put(History.normalize(artist)).put(History.normalize(label)));
    }

    private JSONObject previousArtwork(String kind, String artist, String label, String previous, String term) throws Exception {
        if (!"artist".equals(kind) && (artist.contains("/") || label.contains("/"))) return null;
        JSONObject saved = read(digest(previous + term));
        if (saved != null && saved.has("photo")) return saved;
        JSONObject old = read(digest("art-v4/" + kind + "/" + term));
        if (old == null || !old.has("photo") || "album".equals(old.optString("illustrates"))) return null;
        return old;
    }

    private void findArtistArtwork(JSONObject result, String artist, String title, String album, String key, boolean retry) throws Exception {
        ArtworkSources.Entry audio = lookup(result, () -> sources.audioArtist(artist, title, album));
        String artistId = audio == null ? "" : audio.artistId;
        if (!artistId.isEmpty()) result.put("catalog", "https://musicbrainz.org/artist/" + artistId);
        if (useArtwork(result, audio, key)) return;
        if (useArtwork(result, lookup(result, () -> sources.fanartArtist(artistId)), key)) return;
        if (useArtwork(result, lookup(result, () -> sources.deezerArtist(artist)), key)) return;
        if (useArtwork(result, lookup(result, () -> sources.lastFmArtist(artist, artistId)), key)) return;

        JSONObject profile = lookup(result, () -> artist(artist, title, album));
        if (profile != null) {
            merge(result, profile);
            if (result.has("photo")) return;
            String link = profile.optString("catalog");
            String resolved = link.substring(link.lastIndexOf('/') + 1);
            if (!resolved.equals(artistId) && useArtwork(result, lookup(result, () -> sources.fanartArtist(resolved)), key)) return;
        }
        if (!result.has("photo")) lookup(result, () -> wikidataPortrait(result, artist, key));
        if (!result.has("photo") && album.length() <= 260 && (!album.trim().isEmpty() || (!title.isEmpty() && title.length() <= 260))) {
            JSONObject cover = artwork(album.isEmpty() ? "track" : "album", artist, title, album, retry, false);
            if (cover.has("photo")) {
                String catalog = result.optString("catalog");
                merge(result, cover);
                if (!catalog.isEmpty()) result.put("catalog", catalog);
                result.put("illustrates", "album").remove("edition");
            }
        }
    }

    private void findAlbumArtwork(JSONObject result, String artist, String album, String key) throws Exception {
        result.put("edition", "album");
        ArtworkSources.Entry audio = lookup(result, () -> sources.audioAlbum(artist, album));
        if (useArtwork(result, audio, key)) return;
        if (audio != null && !audio.albumId.isEmpty()) {
            if (Boolean.TRUE.equals(lookup(result, () -> addCover(result, "release-group", audio.albumId, key)))) return;
            if (useArtwork(result, lookup(result, () -> sources.fanartAlbum(audio.albumId)), key)) return;
        }
        lookup(result, () -> { musicBrainzCover(result, artist, album, key); return null; });
        if (result.has("photo")) return;
        if (useArtwork(result, lookup(result, () -> sources.fanartAlbum(result.optString("releaseGroupId"))), key)) return;
        if (useArtwork(result, lookup(result, () -> sources.deezerRelease(artist, album, "")), key)) return;
        if (useArtwork(result, lookup(result, () -> sources.lastFmAlbum(artist, album)), key)) return;
        lookup(result, () -> { wikidataCover(result, artist, album, key); return null; });
    }

    private void findTrackArtwork(JSONObject result, String artist, String title, String key, boolean retry) throws Exception {
        result.put("edition", "catalog");
        ArtworkSources.Entry audio = lookup(result, () -> sources.audioTrack(artist, title));
        if (useArtwork(result, audio, key)) return;
        if (audio != null) {
            if (Boolean.TRUE.equals(lookup(result, () -> addCover(result, "release-group", audio.albumId, key)))) return;
            if (useArtwork(result, lookup(result, () -> sources.fanartAlbum(audio.albumId)), key)) return;
            if (copyAlbumArtwork(result, artist, title, audio.album, retry)) return;
        }
        if (useArtwork(result, lookup(result, () -> sources.deezerRelease(artist, "", title)), key)) return;
        JSONObject track = lookup(result, () -> recording(title, artist, ""));
        JSONArray editions = track == null ? null : track.optJSONArray("editions");
        for (int i = 0; editions != null && i < Math.min(editions.length(), 3); i++) {
            String id = editions.optString(i);
            if (Boolean.TRUE.equals(lookup(result, () -> addCover(result, "release", id, key)))) return;
        }
        String name = lookup(result, () -> sources.itunesTrackAlbum(artist, title));
        if (name != null && (audio == null || !same(audio.album, name))) copyAlbumArtwork(result, artist, title, name, retry);
    }

    private boolean copyAlbumArtwork(JSONObject result, String artist, String title, String album, boolean retry) throws Exception {
        if (album.isEmpty() || album.length() > 260) return false;
        JSONObject cover = artwork("album", artist, title, album, retry, false);
        if (!cover.has("photo")) return false;
        merge(result, cover);
        result.put("edition", "catalog");
        return true;
    }

    private boolean useArtwork(JSONObject result, ArtworkSources.Entry image, String key) throws Exception {
        if (image == null || image.url.isEmpty()) return false;
        try {
            File target = new File(folder, key + ".jpg");
            folder.mkdirs();
            String url = image.url.startsWith("http://") ? "https://" + image.url.substring(7) : image.url;
            downloadPortrait(url, target);
            result.put("photo", "__portraits/" + target.getName()).put("provider", image.provider).put("source", image.source);
            return true;
        } catch (IOException error) {
            result.put("retryImage", true);
            return false;
        }
    }

    private static void merge(JSONObject target, JSONObject source) throws Exception {
        for (Iterator<String> fields = source.keys(); fields.hasNext();) {
            String key = fields.next();
            target.put(key, source.get(key));
        }
    }

    private interface Lookup<T> { T get() throws Exception; }

    private static <T> T lookup(JSONObject result, Lookup<T> source) throws Exception {
        try { return source.get(); }
        catch (IOException | org.json.JSONException unavailable) {
            result.put("retryImage", true);
            return null;
        }
    }

    private void musicBrainzCover(JSONObject result, String artist, String album, String key) throws Exception {
        String query = "releasegroup:" + quoted(album) + " AND artist:" + quoted(artist);
        JSONArray groups = mb("release-group/?fmt=json&limit=10&query=" + Spotify.encode(query))
            .optJSONArray("release-groups");
        int matches = 0;
        for (int i=0; groups != null && i<groups.length() && matches<2; i++) {
            JSONObject group = groups.optJSONObject(i);
            if (group == null || !same(album,group.optString("title")) || !hasArtist(group,artist)) continue;
            String id = group.optString("id");
            if (!validId(id)) continue;
            matches++;
            if (!result.has("releaseGroupId")) result.put("releaseGroupId", id);
            if (addCover(result, "release-group", id, key)) return;
            // CAA can contain individual editions even when the group has no representative cover.
            JSONArray releases = group.optJSONArray("releases");
            int tried = 0;
            for (int j=0; releases != null && j<releases.length() && tried<2; j++) {
                JSONObject release = releases.optJSONObject(j);
                if (release == null || !same(album,release.optString("title",album))
                    || !validId(release.optString("id"))
                    || !"Official".equalsIgnoreCase(release.optString("status","Official"))) continue;
                tried++;
                if (addCover(result, "release", release.optString("id"), key)) return;
            }
            JSONObject detail = mb("release-group/" + id + "?fmt=json&inc=url-rels");
            addLinkedImage(result,detail.optJSONArray("relations"),key);
            if (result.has("photo")) return;
        }
    }

    private boolean wikidataPortrait(JSONObject result, String artist, String key) throws Exception {
        JSONObject entity = wikidataTitles(artist);
        for (Iterator<String> ids=entity.keys(); ids.hasNext();) {
            JSONObject item=entity.optJSONObject(ids.next());
            JSONObject claims=item == null ? null : item.optJSONObject("claims");
            String mbid=claim(claims,"P434");
            if (!validId(mbid) || !named(item,artist)) continue;
            // When MusicBrainz already resolved a namesake, require the same identity.
            String known=result.optString("catalog");
            if (!known.isEmpty() && !known.endsWith("/" + mbid)) continue;
            String file=claim(claims,"P18");
            if (file.isEmpty()) continue;
            addPortrait(result,file,key);
            if (result.has("photo")) {
                result.put("catalog","https://musicbrainz.org/artist/" + mbid);
                return true;
            }
        }
        return false;
    }

    private void wikidataCover(JSONObject result, String artist, String album, String key) throws Exception {
        JSONObject entities=wikidataTitles(album + "|" + album + " (album)|" + album + " (" + artist + " album)");
        for (Iterator<String> ids=entities.keys(); ids.hasNext();) {
            JSONObject item=entities.optJSONObject(ids.next());
            JSONObject claims=item == null ? null : item.optJSONObject("claims");
            String id=claim(claims,"P436");
            if (!validId(id) || !named(item,album) || !creditedPerformer(claims,artist)) continue;
            try {
                if (addCover(result,"release-group",id,key)) return;
            } catch (IOException unavailable) {
                result.put("retryImage",true);
            }
            String file=claim(claims,"P18");
            if (!file.isEmpty()) addPortrait(result,file,key);
            if (result.has("photo")) return;
        }
    }

    private static JSONObject wikidataTitles(String titles) throws Exception {
        return wikidata("&sites=enwiki&redirects=yes&titles=" + Spotify.encode(titles));
    }

    private static JSONObject wikidata(String selector) throws Exception {
        JSONObject result=Spotify.request(WD_API+selector,null,null,AGENT).optJSONObject("entities");
        return result == null ? new JSONObject() : result;
    }

    private static boolean creditedPerformer(JSONObject claims, String artist) throws Exception {
        JSONArray performers=claims == null ? null : claims.optJSONArray("P175");
        Set<String> ids = new LinkedHashSet<>();
        for (int i=0;performers!=null && i<performers.length() && ids.size()<6;i++) {
            JSONObject value=claimValue(performers.optJSONObject(i));
            JSONObject id=value == null ? null : value.optJSONObject("value");
            if (id != null && id.optString("id").matches("Q[0-9]+")) ids.add(id.optString("id"));
        }
        if (ids.isEmpty()) return false;
        JSONObject profiles=wikidata("&ids="+Spotify.encode(String.join("|",ids)));
        for (String id:ids) if (named(profiles.optJSONObject(id),artist)) return true;
        return false;
    }

    private static boolean named(JSONObject item, String name) {
        if (item == null) return false;
        JSONObject labels=item.optJSONObject("labels"), aliases=item.optJSONObject("aliases");
        for (String language : new String[]{"en","pt"}) {
            JSONObject label=labels == null ? null : labels.optJSONObject(language);
            if (label != null && same(name,label.optString("value"))) return true;
            JSONArray other=aliases == null ? null : aliases.optJSONArray(language);
            for (int i=0;other!=null && i<other.length();i++) {
                JSONObject alias=other.optJSONObject(i);
                if (alias != null && same(name,alias.optString("value"))) return true;
            }
        }
        return false;
    }

    private boolean addCover(JSONObject result, String kind, String id, String key) throws Exception {
        if (!validId(id)) return false;
        File target = new File(folder,key+".jpg");
        folder.mkdirs();
        try {
            downloadPortrait(CAA + kind + "/" + id + "/front-250",target);
        } catch (MissingImage miss) {
            return false;
        }
        result.put("photo","__portraits/" + target.getName());
        result.put("provider","Cover Art Archive");
        result.put("source","https://musicbrainz.org/" + kind + "/" + id + "/cover-art");
        return true;
    }

    File photo(String asset) {
        if (!asset.matches("[a-f0-9]{40}\\.jpg")) return null;
        return new File(folder, asset);
    }

    JSONObject mb(String path) throws Exception {
        long wait;
        synchronized (this) {
            long now = android.os.SystemClock.elapsedRealtime();
            wait = Math.max(0, nextMusicBrainz - now);
            nextMusicBrainz = now + wait + 1150;
        }
        if (wait > 0) Thread.sleep(wait);
        return Spotify.request(MB + path, null, null, AGENT);
    }

    private void addPortrait(JSONObject result, String title, String key) throws Exception {
        String query = "?action=query&format=json&prop=imageinfo&iiprop=url%7Cextmetadata"
            + "&iiurlwidth=500&iiextmetadatafilter=Artist%7CLicenseShortName%7CLicenseUrl&titles="
            + Spotify.encode("File:" + title);
        JSONObject queryResult = Spotify.request(COMMONS + query, null, null, AGENT).optJSONObject("query");
        if (queryResult == null) return;
        JSONObject pages = queryResult.optJSONObject("pages");
        if (pages == null) return;
        Iterator<String> ids = pages.keys();
        if (!ids.hasNext()) return;
        JSONObject page = pages.optJSONObject(ids.next());
        JSONArray info = page == null ? null : page.optJSONArray("imageinfo");
        JSONObject image = info == null ? null : info.optJSONObject(0);
        if (image == null) return;
        JSONObject details = image.optJSONObject("extmetadata");
        String license = meta(details, "LicenseShortName");
        if (!license.matches("(?i)CC BY(?:-SA)? .+|CC0.*|Public domain.*")) return;
        String url = image.optString("thumburl");
        if (!url.startsWith("https://upload.wikimedia.org/")) return;
        File target = new File(folder, key + ".jpg");
        folder.mkdirs();
        downloadPortrait(url, target);
        result.put("photo", "__portraits/" + target.getName());
        result.put("provider","Wikimedia Commons");
        result.put("credit", meta(details,"Artist"));
        result.put("license", license);
        result.put("licenseUrl", meta(details, "LicenseUrl"));
        result.put("source", image.optString("descriptionurl"));
    }

    private static final class MissingImage extends IOException {}

    private static boolean allowedImage(URL image) {
        String host = image.getHost().toLowerCase(Locale.ROOT);
        return "https".equals(image.getProtocol()) && image.getUserInfo() == null
            && (image.getPort() == -1 || image.getPort() == 443)
            && (host.equals("upload.wikimedia.org") || host.equals("coverartarchive.org")
                || host.equals("archive.org") || host.endsWith(".archive.org")
                || host.equals("www.theaudiodb.com") || host.equals("theaudiodb.com") || host.equals("r2.theaudiodb.com")
                || host.equals("assets.fanart.tv") || host.equals("static.fanart.tv")
                || host.endsWith(".dzcdn.net") || host.equals("api.deezer.com")
                || host.equals("lastfm.freetls.fastly.net") || host.equals("lastfm-img2.akamaized.net") || host.equals("userserve-ak.last.fm"));
    }

    private static byte[] imageBytes(String location) throws IOException {
        URL url = new URL(location);
        for (int redirects=0; redirects<5; redirects++) {
            if (!allowedImage(url)) throw new IOException("Catálogo retornou um endereço de imagem inválido.");
            HttpURLConnection request = (HttpURLConnection) url.openConnection();
            try {
                request.setInstanceFollowRedirects(false);
                request.setConnectTimeout(6000);
                request.setReadTimeout(7000);
                request.setRequestProperty("User-Agent", AGENT);
                request.setRequestProperty("Accept","image/*");
                int status = request.getResponseCode();
                if (status == 404 || status == 410) throw new MissingImage();
                if (status >= 300 && status < 400) {
                    String next = request.getHeaderField("Location");
                    if (next == null || next.isEmpty()) throw new IOException("Redirecionamento de imagem incompleto.");
                    url = new URL(url,next);
                    continue;
                }
                if (status != 200) throw new IOException("Imagem temporariamente indisponível no catálogo.");
                try (InputStream input = request.getInputStream(); java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream()) {
                    byte[] buffer = new byte[8192];
                    int n;
                    while ((n = input.read(buffer)) != -1) {
                        if (out.size() + n > IMAGE_LIMIT) throw new IOException("A imagem retornada é grande demais.");
                        out.write(buffer,0,n);
                    }
                    return out.toByteArray();
                }
            } finally {
                request.disconnect();
            }
        }
        throw new IOException("O catálogo retornou muitos redirecionamentos.");
    }

    private static void downloadPortrait(String url, File target) throws Exception {
        byte[] bytes = imageBytes(url);
        BitmapFactory.Options size = new BitmapFactory.Options();
        size.inJustDecodeBounds = true;
        BitmapFactory.decodeByteArray(bytes,0,bytes.length,size);
        if (size.outWidth <= 0 || size.outHeight <= 0) throw new IOException("O catálogo não retornou uma imagem.");
        BitmapFactory.Options sample = new BitmapFactory.Options();
        sample.inSampleSize = 1;
        while (Math.max(size.outWidth,size.outHeight) / sample.inSampleSize > 1100) sample.inSampleSize *= 2;
        Bitmap bitmap = BitmapFactory.decodeByteArray(bytes,0,bytes.length,sample);
        if (bitmap == null) throw new IOException("Não foi possível abrir a imagem.");
        File temp = null;
        try {
            temp = File.createTempFile("art-", ".tmp", target.getParentFile());
            try (FileOutputStream out = new FileOutputStream(temp)) {
                if (!bitmap.compress(Bitmap.CompressFormat.JPEG, 87, out)) throw new IOException("Falha ao gravar a foto.");
            }
            if (!temp.renameTo(target)) throw new IOException("Falha ao armazenar a foto.");
        } finally {
            bitmap.recycle();
            if (temp != null) temp.delete();
        }
    }

    private JSONObject read(String name) {
        File file = new File(folder, name + ".json");
        if (!file.isFile() || file.length() > 64_000) return null;
        try (FileInputStream input = new FileInputStream(file)) {
            byte[] bytes = new byte[(int)file.length()];
            new java.io.DataInputStream(input).readFully(bytes);
            JSONObject value = new JSONObject(new String(bytes, StandardCharsets.UTF_8));
            long age = System.currentTimeMillis() - file.lastModified();
            String path = value.optString("photo");
            if (!path.isEmpty()) {
                File image = photo(path.substring(path.lastIndexOf('/')+1));
                if (image == null || !image.isFile() || image.length() == 0) return null;
            }
            // A downloaded cover remains usable offline until Android evicts its cache entry.
            if (!path.isEmpty()) return value;
            long ttl = value.optBoolean("retryImage") ? 2 * 60_000L : DAY;
            return age < ttl ? value : null;
        } catch (Exception ignored) {
            return null;
        }
    }

    private JSONObject save(String name, JSONObject value) throws Exception {
        folder.mkdirs();
        File target = new File(folder,name+".json");
        File temporary = File.createTempFile("catalog-", ".part", folder);
        try {
            try (FileOutputStream out = new FileOutputStream(temporary)) {
                out.write(value.toString().getBytes(StandardCharsets.UTF_8));
            }
            temporary.renameTo(target);
        } finally {
            temporary.delete();
        }
        return value;
    }

    private static String wikidataId(JSONArray relations) {
        if (relations == null) return "";
        for (int i=0; i<relations.length(); i++) {
            JSONObject item = relations.optJSONObject(i);
            if (item == null || !"wikidata".equals(item.optString("type"))) continue;
            JSONObject link = item.optJSONObject("url");
            String url = link == null ? "" : link.optString("resource");
            if (url.matches("https?://www\\.wikidata\\.org/wiki/Q[0-9]+")) return url.substring(url.lastIndexOf('/')+1);
        }
        return "";
    }

    private static String claim(JSONObject claims, String key) {
        JSONArray options = claims == null ? null : claims.optJSONArray(key);
        JSONObject value = claimValue(options == null ? null : options.optJSONObject(0));
        return value == null ? "" : value.optString("value");
    }

    private static JSONObject claimValue(JSONObject item) {
        JSONObject snak=item == null ? null : item.optJSONObject("mainsnak");
        return snak == null ? null : snak.optJSONObject("datavalue");
    }

    private static String meta(JSONObject metadata, String field) {
        JSONObject property = metadata == null ? null : metadata.optJSONObject(field);
        if (property == null) return "";
        String text = android.text.Html.fromHtml(property.optString("value"), android.text.Html.FROM_HTML_MODE_COMPACT)
            .toString().replaceAll("\\s+"," ").trim();
        return text.substring(0,Math.min(text.length(),420));
    }

    static boolean validId(String value) {
        return value.matches("[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}");
    }

    private static String artistId(JSONObject item, String name) {
        JSONArray artists = item.optJSONArray("artist-credit");
        if (artists == null) return "";
        for (int i=0; i<artists.length(); i++) {
            JSONObject line = artists.optJSONObject(i);
            if (line == null) continue;
            JSONObject artist = line.optJSONObject("artist");
            if (artist != null && (same(name,line.optString("name")) || same(name,artist.optString("name")))) {
                return artist.optString("id");
            }
        }
        return "";
    }

    private static boolean hasArtist(JSONObject item, String name) {
        return validId(artistId(item,name));
    }

    private static boolean hasAlbum(JSONObject item, String title) {
        if (title.isEmpty()) return false;
        JSONArray records = item.optJSONArray("releases");
        if (records == null) return false;
        for (int i=0; i<records.length(); i++) {
            JSONObject entry = records.optJSONObject(i);
            if (entry != null && same(title,entry.optString("title"))) return true;
        }
        return false;
    }

    static boolean same(String a, String b) {
        String name = catalogName(a);
        return !name.isEmpty() && name.equals(catalogName(b));
    }

    private static String catalogName(String value) {
        return java.text.Normalizer.normalize(History.normalize(value),java.text.Normalizer.Form.NFD)
            .replaceAll("\\p{M}","").replaceAll("[^\\p{L}\\p{N}]+"," ").trim();
    }

    private static String quoted(String term) {
        return "\"" + term.replace("\\","\\\\").replace("\"","\\\"") + "\"";
    }

    private static void requireTerm(String text) {
        if (text.trim().isEmpty() || text.length() > 260) throw new IllegalArgumentException("Nome inválido no catálogo.");
    }

    private static String digest(String text) throws Exception {
        byte[] bytes = MessageDigest.getInstance("SHA-1").digest(text.getBytes(StandardCharsets.UTF_8));
        StringBuilder out = new StringBuilder();
        for (byte b : bytes) out.append(String.format(Locale.ROOT,"%02x",b & 255));
        return out.toString();
    }
}
