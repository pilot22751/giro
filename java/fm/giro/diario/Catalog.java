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
import java.util.Locale;

final class Catalog {
    private static final String AGENT = "GiroMusical/2.0 (https://github.com/pilot22751/giro-musical)";
    private static final String MB = "https://musicbrainz.org/ws/2/";
    private static final String COMMONS = "https://commons.wikimedia.org/w/api.php";
    private static final String WD = "https://www.wikidata.org/wiki/Special:EntityData/";
    private static final long DAY = 86_400_000L;
    private static final int IMAGE_LIMIT = 3_000_000;
    private final File folder;
    private long nextMusicBrainz;

    Catalog(Context context) {
        folder = new File(context.getCacheDir(), "music-catalog");
    }

    JSONObject artist(String artist) throws Exception {
        requireTerm(artist);
        String cacheKey = digest("artist/" + History.normalize(artist));
        JSONObject saved = read(cacheKey);
        if (saved != null) return saved;
        JSONObject result = new JSONObject();
        JSONObject hits = mb("artist/?fmt=json&limit=8&query=" + Spotify.encode("artist:" + quoted(artist)));
        JSONArray choices = hits.optJSONArray("artists");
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
        if (selected == null) return save(cacheKey, result);
        String id = selected.getString("id");
        if (!id.matches("[a-f0-9-]{36}")) return result;
        JSONObject profile = mb("artist/" + id + "?fmt=json&inc=url-rels%2Bgenres");
        result.put("catalog", "https://musicbrainz.org/artist/" + id);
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
        String entity = wikidataId(profile.optJSONArray("relations"));
        if (!entity.isEmpty()) {
            JSONObject payload = Spotify.request(WD + entity + ".json", null, null, AGENT);
            JSONObject entities = payload.optJSONObject("entities");
            JSONObject data = entities == null ? null : entities.optJSONObject(entity);
            if (data != null) {
                JSONObject descriptions = data.optJSONObject("descriptions");
                JSONObject pt = descriptions == null ? null : descriptions.optJSONObject("pt");
                if (pt != null) result.put("description", pt.optString("value"));
                JSONObject claims = data.optJSONObject("claims");
                String image = claim(claims, "P18");
                if (!image.isEmpty()) addPortrait(result, image, cacheKey);
            }
        }
        return save(cacheKey, result);
    }

    JSONObject recording(String title, String artist, String album) throws Exception {
        requireTerm(title);
        requireTerm(artist);
        String cacheKey = digest("recording/" + History.normalize(artist) + "/" + History.normalize(title)
            + "/" + History.normalize(album));
        JSONObject saved = read(cacheKey);
        if (saved != null) return saved;
        String query = "recording:" + quoted(title) + " AND artist:" + quoted(artist);
        JSONArray choices = mb("recording/?fmt=json&limit=20&query=" + Spotify.encode(query)).optJSONArray("recordings");
        JSONObject result = new JSONObject();
        JSONObject winner = null;
        int score = -1;
        boolean uncertain = false;
        if (choices != null) {
            for (int i=0; i<choices.length(); i++) {
                JSONObject item = choices.optJSONObject(i);
                if (item == null || !same(title, item.optString("title")) || !hasArtist(item, artist)) continue;
                int priority = hasAlbum(item, album) ? 2 : 1;
                if (priority < score) continue;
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
        }
        return save(cacheKey, result);
    }

    File photo(String asset) {
        if (!asset.matches("[a-f0-9]{40}\\.jpg")) return null;
        return new File(folder, asset);
    }

    JSONObject mb(String path) throws Exception {
        long wait = nextMusicBrainz - android.os.SystemClock.elapsedRealtime();
        if (wait > 0) Thread.sleep(wait);
        nextMusicBrainz = android.os.SystemClock.elapsedRealtime() + 1150;
        return Spotify.request(MB + path, null, null, AGENT);
    }

    private void addPortrait(JSONObject result, String title, String key) throws Exception {
        String query = "?action=query&format=json&prop=imageinfo&iiprop=url%7Cextmetadata"
            + "&iiurlwidth=560&iiextmetadatafilter=Artist%7CLicenseShortName%7CLicenseUrl&titles="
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
        result.put("credit", meta(details,"Artist"));
        result.put("license", license);
        result.put("licenseUrl", meta(details, "LicenseUrl"));
        result.put("source", image.optString("descriptionurl"));
    }

    private static void downloadPortrait(String url, File target) throws Exception {
        HttpURLConnection request = (HttpURLConnection) new URL(url).openConnection();
        request.setInstanceFollowRedirects(false);
        request.setConnectTimeout(10000);
        request.setReadTimeout(10000);
        request.setRequestProperty("User-Agent", AGENT);
        byte[] bytes;
        try (InputStream input = request.getInputStream(); java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream()) {
            byte[] buffer = new byte[8192];
            int n;
            while ((n = input.read(buffer)) != -1) {
                if (out.size() + n > IMAGE_LIMIT) throw new IOException("A imagem retornada é grande demais.");
                out.write(buffer,0,n);
            }
            bytes = out.toByteArray();
        } finally {
            request.disconnect();
        }
        BitmapFactory.Options size = new BitmapFactory.Options();
        size.inJustDecodeBounds = true;
        BitmapFactory.decodeByteArray(bytes,0,bytes.length,size);
        if (size.outWidth <= 0 || size.outHeight <= 0) throw new IOException("O catálogo não retornou uma imagem.");
        BitmapFactory.Options sample = new BitmapFactory.Options();
        sample.inSampleSize = 1;
        while (Math.max(size.outWidth,size.outHeight) / sample.inSampleSize > 1100) sample.inSampleSize *= 2;
        Bitmap bitmap = BitmapFactory.decodeByteArray(bytes,0,bytes.length,sample);
        if (bitmap == null) throw new IOException("Não foi possível abrir a imagem.");
        File temp = new File(target.getPath()+".tmp");
        try (FileOutputStream out = new FileOutputStream(temp)) {
            if (!bitmap.compress(Bitmap.CompressFormat.JPEG, 87, out)) throw new IOException("Falha ao gravar a foto.");
        } finally {
            bitmap.recycle();
        }
        if (!temp.renameTo(target)) {
            temp.delete();
            throw new IOException("Falha ao armazenar a foto.");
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
                if (image == null || !image.isFile()) return null;
            }
            return age < (value.has("catalog") ? 30*DAY : DAY) ? value : null;
        } catch (Exception ignored) {
            return null;
        }
    }

    private JSONObject save(String name, JSONObject value) throws Exception {
        folder.mkdirs();
        try (FileOutputStream out = new FileOutputStream(new File(folder,name+".json"))) {
            out.write(value.toString().getBytes(StandardCharsets.UTF_8));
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
        JSONObject item = options == null ? null : options.optJSONObject(0);
        JSONObject snak = item == null ? null : item.optJSONObject("mainsnak");
        JSONObject value = snak == null ? null : snak.optJSONObject("datavalue");
        return value == null ? "" : value.optString("value");
    }

    private static String meta(JSONObject metadata, String field) {
        JSONObject property = metadata == null ? null : metadata.optJSONObject(field);
        if (property == null) return "";
        String text = android.text.Html.fromHtml(property.optString("value"), android.text.Html.FROM_HTML_MODE_COMPACT)
            .toString().replaceAll("\\s+"," ").trim();
        return text.substring(0,Math.min(text.length(),420));
    }

    private static boolean hasArtist(JSONObject item, String name) {
        JSONArray artists = item.optJSONArray("artist-credit");
        if (artists == null) return false;
        for (int i=0; i<artists.length(); i++) {
            JSONObject line = artists.optJSONObject(i);
            if (line == null) continue;
            JSONObject artist = line.optJSONObject("artist");
            if (same(name,line.optString("name")) || (artist != null && same(name,artist.optString("name")))) return true;
        }
        return false;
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

    private static boolean same(String a, String b) {
        return History.normalize(a).equals(History.normalize(b));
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
