package fm.giro.diario;

import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteOpenHelper;
import android.util.JsonReader;
import android.util.JsonToken;
import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedInputStream;
import java.io.BufferedReader;
import java.io.FilterInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.text.Normalizer;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

final class History extends SQLiteOpenHelper {
    private static final int PAGE = 1000;
    private static final long MAX_INPUT = 1024L * 1024L * 1024L;
    private static final DateTimeFormatter LEGACY_TIME = DateTimeFormatter.ofPattern("uuuu-MM-dd HH:mm", Locale.ROOT);

    History(Context context) {
        super(context, "giro-history.db", null, 3);
    }

    @Override public void onCreate(SQLiteDatabase db) {
        db.execSQL("CREATE TABLE plays (id INTEGER PRIMARY KEY, ts INTEGER NOT NULL, ms INTEGER NOT NULL," +
            " title TEXT NOT NULL, artist TEXT NOT NULL, name_key TEXT NOT NULL, artist_key TEXT NOT NULL," +
            " album TEXT NOT NULL, uri TEXT NOT NULL, precise INTEGER NOT NULL," +
            " flags INTEGER NOT NULL DEFAULT 0, reason TEXT NOT NULL DEFAULT '')");
        db.execSQL("CREATE INDEX plays_time ON plays(ts DESC, id DESC)");
        db.execSQL("CREATE INDEX plays_identity ON plays(name_key,artist_key,ts)");
        db.execSQL("CREATE TABLE genres (artist_key TEXT PRIMARY KEY, value TEXT NOT NULL)");
        addLiveColumns(db);
    }

    private static void addLiveColumns(SQLiteDatabase db) {
        // Existing exports stay authoritative. A matched listen keeps its ID on the ZIP row.
        db.execSQL("ALTER TABLE plays ADD COLUMN source INTEGER NOT NULL DEFAULT 0");
        db.execSQL("ALTER TABLE plays ADD COLUMN duration_kind INTEGER NOT NULL DEFAULT 0");
        db.execSQL("ALTER TABLE plays ADD COLUMN listen_id TEXT NOT NULL DEFAULT ''");
        db.execSQL("CREATE UNIQUE INDEX plays_listen ON plays(listen_id) WHERE listen_id<>''");
        db.execSQL("CREATE INDEX plays_live ON plays(ts) WHERE source=1");
    }

    @Override public void onUpgrade(SQLiteDatabase db, int oldVersion, int newVersion) {
        if (oldVersion < 2) {
            db.execSQL("ALTER TABLE plays ADD COLUMN flags INTEGER NOT NULL DEFAULT 0");
            db.execSQL("ALTER TABLE plays ADD COLUMN reason TEXT NOT NULL DEFAULT ''");
        }
        if (oldVersion < 3) addLiveColumns(db);
    }

    JSONObject info() throws Exception {
        try (Cursor cursor = getReadableDatabase().rawQuery("SELECT COUNT(*), MIN(ts), MAX(ts), " +
            "SUM(source), SUM(duration_kind=1), SUM(duration_kind=2), MAX(CASE WHEN source=0 THEN ts END) FROM plays", null)) {
            cursor.moveToFirst();
            return new JSONObject().put("total", cursor.getLong(0))
                .put("min", cursor.getLong(1)).put("max", cursor.getLong(2))
                .put("live", cursor.getLong(3)).put("estimated", cursor.getLong(4))
                .put("unknown", cursor.getLong(5)).put("zipMax", cursor.getLong(6));
        }
    }

    JSONObject page(long from, long until, long beforeTime, long beforeId) throws Exception {
        JSONArray rows = new JSONArray();
        String sql = "SELECT p.id, p.ts, p.ms, p.title, p.artist, p.album, p.uri, g.value, p.flags, p.reason, p.source, p.duration_kind " +
            "FROM plays p LEFT JOIN genres g ON g.artist_key=p.artist_key " +
            "WHERE p.ts>=? AND p.ts<? AND (p.ts<? OR (p.ts=? AND p.id<?)) " +
            "ORDER BY p.ts DESC, p.id DESC LIMIT " + PAGE;
        String[] args = {String.valueOf(from), String.valueOf(until), String.valueOf(beforeTime),
            String.valueOf(beforeTime), String.valueOf(beforeId)};
        long lastTime = 0, lastId = 0;
        try (Cursor cursor = getReadableDatabase().rawQuery(sql, args)) {
            while (cursor.moveToNext()) {
                lastId = cursor.getLong(0);
                lastTime = cursor.getLong(1);
                rows.put(new JSONArray().put(lastTime).put(cursor.getLong(2)).put(cursor.getString(3))
                    .put(cursor.getString(4)).put(cursor.getString(5)).put(cursor.getString(6))
                    .put(cursor.isNull(7) ? "" : cursor.getString(7)).put(cursor.getInt(8)).put(cursor.getString(9))
                    .put(cursor.getInt(10)).put(cursor.getInt(11)));
            }
        }
        return new JSONObject().put("rows", rows).put("more", rows.length() == PAGE)
            .put("time", lastTime).put("id", lastId);
    }

    void setGenre(String artist, String value, boolean replace) {
        SQLiteDatabase db = getWritableDatabase();
        String artistKey = normalize(artist);
        if (artistKey.isEmpty()) throw new IllegalArgumentException("Informe o artista.");
        if (value.trim().isEmpty()) {
            if (replace) db.delete("genres", "artist_key=?", new String[]{artistKey});
            return;
        }
        ContentValues item = new ContentValues();
        item.put("artist_key", artistKey);
        item.put("value", value.trim());
        db.insertWithOnConflict("genres", null, item,
            replace ? SQLiteDatabase.CONFLICT_REPLACE : SQLiteDatabase.CONFLICT_IGNORE);
    }

    void clear() {
        SQLiteDatabase db = getWritableDatabase();
        db.beginTransaction();
        try {
            db.delete("plays", null, null);
            db.delete("genres", null, null);
            db.setTransactionSuccessful();
        } finally {
            db.endTransaction();
        }
    }

    static final class Result {
        int added;
        int updated;
        int duplicate;
        int files;
        long firstLive = Long.MAX_VALUE, lastLive;

        void append(Result other) {
            added += other.added;
            updated += other.updated;
            duplicate += other.duplicate;
            files += other.files;
        }

        JSONObject json() throws Exception {
            return new JSONObject().put("added", added).put("updated", updated)
                .put("duplicate", duplicate).put("files", files);
        }
    }

    Result read(InputStream stream) throws IOException {
        Result result = new Result();
        SQLiteDatabase db = getWritableDatabase();
        db.beginTransaction();
        try (BufferedInputStream buffered = new BufferedInputStream(stream)) {
            // Avoid a second lookup per record for the years before live sync began.
            try (Cursor c = db.rawQuery("SELECT MIN(ts),MAX(ts) FROM plays WHERE source=1", null)) {
                if (c.moveToFirst() && !c.isNull(0)) {
                    result.firstLive = c.getLong(0) - 60000;
                    result.lastLive = c.getLong(1) + 60000;
                }
            }
            buffered.mark(4);
            boolean archive = buffered.read() == 'P' && buffered.read() == 'K';
            buffered.reset();
            if (archive) {
                try (ZipInputStream zip = new ZipInputStream(buffered)) {
                    BoundedInput expanded = new BoundedInput(zip);
                    ZipEntry entry;
                    int entries = 0;
                    while ((entry = zip.getNextEntry()) != null) {
                        if (++entries > 5000) throw new IOException("O ZIP tem arquivos demais.");
                        String name = entry.getName().toLowerCase(Locale.ROOT);
                        if (!entry.isDirectory() && name.endsWith(".json") && !name.startsWith("__macosx/")) {
                            readJson(expanded, db, result);
                        }
                        byte[] rest = new byte[8192];
                        while (expanded.read(rest) != -1) {}
                        zip.closeEntry();
                    }
                }
            } else {
                readJson(new BoundedInput(buffered), db, result);
            }
            db.setTransactionSuccessful();
        } finally {
            db.endTransaction();
        }
        return result;
    }

    private void readJson(InputStream input, SQLiteDatabase db, Result result) throws IOException {
        BufferedReader text = new BufferedReader(new InputStreamReader(input, StandardCharsets.UTF_8), 16384);
        text.mark(1);
        if (text.read() != 0xfeff) text.reset();
        JsonReader json = new JsonReader(text);
        if (json.peek() != JsonToken.BEGIN_ARRAY) return;
        json.beginArray();
        int valid = 0;
        while (json.hasNext()) {
            if (json.peek() != JsonToken.BEGIN_OBJECT) {
                json.skipValue();
                continue;
            }
            Play play = readPlay(json);
            if (!play.valid()) continue;
            save(db, play, result);
            if (!play.genre.isEmpty()) setGenre(play.artist, play.genre, false);
            valid++;
        }
        json.endArray();
        if (json.peek() != JsonToken.END_DOCUMENT) throw new IOException("Dados extras no fim do JSON.");
        if (valid > 0) result.files++;
    }

    private static Play readPlay(JsonReader json) throws IOException {
        Play play = new Play();
        String timestamp = "", endTime = "";
        json.beginObject();
        while (json.hasNext()) {
            String field = json.nextName();
            switch (field) {
                case "ts": timestamp = scalar(json); break;
                case "endTime": endTime = scalar(json); break;
                case "ms_played":
                case "msPlayed":
                    try { play.ms = Long.parseLong(scalar(json)); } catch (NumberFormatException ignored) {}
                    break;
                case "master_metadata_track_name":
                case "trackName": play.title = scalar(json); break;
                case "master_metadata_album_artist_name":
                case "artistName": play.artist = scalar(json); break;
                case "master_metadata_album_album_name":
                case "albumName": play.album = scalar(json); break;
                case "spotify_track_uri": play.uri = scalar(json); break;
                case "genre": play.genre = scalar(json); break;
                case "skipped": play.flags |= readFlag(json, 1); break;
                case "shuffle": play.flags |= readFlag(json, 4); break;
                case "offline": play.flags |= readFlag(json, 16); break;
                case "reason_end": play.reason = scalar(json); break;
                default: json.skipValue();
            }
        }
        json.endObject();
        try {
            play.precise = !timestamp.isEmpty();
            play.ts = play.precise ? Instant.parse(timestamp).toEpochMilli()
                : LocalDateTime.parse(endTime, LEGACY_TIME).toInstant(ZoneOffset.UTC).toEpochMilli();
        } catch (RuntimeException ignored) {}
        if (!play.uri.matches("spotify:track:[A-Za-z0-9]{22}")) play.uri = "";
        return play;
    }

    Result mergeListens(List<Play> listens) {
        Result result = new Result();
        if (listens.isEmpty()) return result;
        SQLiteDatabase db = getWritableDatabase();
        db.beginTransaction();
        try {
            // The API returns newest first. Give exact ZIP matches priority so a
            // brief replay cannot take the slot of the previous, correctly timed listen.
            List<Match> approximate = new ArrayList<>();
            for (Play play : listens) {
                if (!play.valid() || play.listenId.isEmpty()) continue;
                mergeListen(db, play, result, approximate);
            }
            approximate.sort((a, b) -> Long.compare(a.score, b.score));
            for (Match entry : approximate) mergeListen(db, entry.play, result, null);
            db.setTransactionSuccessful();
        } finally {
            db.endTransaction();
        }
        return result;
    }

    private static void mergeListen(SQLiteDatabase db, Play play, Result result, List<Match> defer) {
        // A later response can supply a missing Spotify ID or duration. Match the original
        // ListenBrainz second even after a ZIP replacement has changed the stored time.
        String second = play.ts / 1000 + "/";
        String sql = "SELECT id,duration_kind,source,album,uri,listen_id,name_key,artist_key " +
            "FROM plays WHERE listen_id<>'' AND listen_id GLOB ?";
        try (Cursor c = db.rawQuery(sql, new String[]{second + "*"})) {
            int match = -1;
            while (c.moveToNext()) {
                if (play.listenId.equals(c.getString(5))) {
                    match = c.getPosition();
                    break;
                }
                String uri = c.getString(4);
                boolean same = !play.uri.isEmpty() && !uri.isEmpty() ? play.uri.equals(uri) :
                    normalize(play.title).equals(c.getString(6)) && normalize(play.artist).equals(c.getString(7));
                if (same) match = match == -1 ? c.getPosition() : -2;
            }
            if (match >= 0 && c.moveToPosition(match)) {
                ContentValues better = new ContentValues();
                if (c.getInt(2) == 1 && c.getInt(1) > play.durationKind) {
                    better.put("duration_kind", play.durationKind);
                    better.put("ms", play.ms);
                }
                if (c.getString(3).isEmpty() && !play.album.isEmpty()) better.put("album", play.album);
                if (c.getString(4).isEmpty() && !play.uri.isEmpty()) {
                    better.put("uri", play.uri);
                    better.put("listen_id", play.listenId);
                }
                if (better.size() > 0) {
                    db.update("plays", better, "id=?", new String[]{c.getString(0)});
                    result.updated++;
                } else result.duplicate++;
                return;
            }
        }
        Match zip = counterpart(db, play, false);
        if (zip == null) {
            db.insertOrThrow("plays", null, values(play, true));
            result.added++;
        } else if (zip.score != 0 && defer != null) {
            zip.play = play;
            defer.add(zip);
        } else {
            ContentValues link = new ContentValues();
            link.put("listen_id", play.listenId);
            if (zip.album.isEmpty() && !play.album.isEmpty()) link.put("album", play.album);
            if (zip.uri.isEmpty() && !play.uri.isEmpty()) link.put("uri", play.uri);
            db.update("plays", link, "id=?", new String[]{Long.toString(zip.id)});
            if (link.size() > 1) result.updated++;
            else result.duplicate++;
        }
    }

    private static final class Match {
        long id;
        long score;
        Play play;
        String album, uri, listenId;
    }

    // Spotify's played_at and extended history use end times. Only the old export
    // rounds to minutes. Never use track length as a tolerance for consecutive plays.
    private static Match counterpart(SQLiteDatabase db, Play play, boolean findLive) {
        String source = findLive ? "source=1" : "source=0 AND listen_id=''";
        String sql = "SELECT id,ts,uri,name_key,artist_key,precise,album,listen_id FROM plays WHERE " +
            source + " AND ts BETWEEN ? AND ?";
        String[] range = {Long.toString(play.ts - 60000), Long.toString(play.ts + 60000)};
        long best = Long.MAX_VALUE;
        Match match = null;
        try (Cursor c = db.rawQuery(sql, range)) {
            while (c.moveToNext()) {
                String uri = c.getString(2);
                boolean byId = !play.uri.isEmpty() && !uri.isEmpty();
                if (byId ? !play.uri.equals(uri) :
                    (!normalize(play.title).equals(c.getString(3)) || !normalize(play.artist).equals(c.getString(4)))) continue;
                long time = c.getLong(1);
                long distance = Math.abs(play.ts - time);
                if (!play.precise || c.getInt(5) == 0) {
                    if (time / 60000 != play.ts / 60000) continue;
                    distance = 60000; // multiple candidates in a rounded minute are ambiguous
                } else if (distance > (byId ? 12000 : 5000)) continue;
                long score = distance + (byId ? 0 : 120000);
                if (score > best) continue;
                if (score == best) { match = null; continue; }
                best = score;
                match = new Match();
                match.id = c.getLong(0);
                match.score = score;
                match.uri = uri;
                match.album = c.getString(6);
                match.listenId = c.getString(7);
            }
        }
        return match;
    }

    private static void save(SQLiteDatabase db, Play play, Result result) {
        String nameKey = normalize(play.title);
        String artistKey = normalize(play.artist);
        long minute = Math.floorDiv(play.ts, 60000L) * 60000L;
        // Spotify can change the displayed credit or the spelling of a title
        // between exports. An unchanged URI, time and duration identify the event.
        String[] args = {Long.toString(minute), Long.toString(minute + 60000L),
            nameKey, artistKey, play.uri};
        long existingId = -1;
        boolean upgrade = false;
        try (Cursor cursor = db.rawQuery("SELECT id,ts,ms,uri,album,precise,flags,reason,listen_id FROM plays " +
            "WHERE source=0 AND ts>=? AND ts<? AND ((name_key=? AND artist_key=?) OR (uri<>'' AND uri=?)) " +
            "ORDER BY precise DESC,id", args)) {
            while (cursor.moveToNext()) {
                boolean exact = cursor.getLong(1) == play.ts;
                boolean sameDuration = cursor.getLong(2) == play.ms;
                boolean storedPrecise = cursor.getInt(5) == 1;
                String storedUri = cursor.getString(3);
                boolean compatibleUri = storedUri.isEmpty() || play.uri.isEmpty() || storedUri.equals(play.uri);
                if (compatibleUri && sameDuration && (exact || storedPrecise != play.precise)) {
                    existingId = cursor.getLong(0);
                    play.listenId = cursor.getString(8);
                    upgrade = (!storedPrecise && play.precise)
                        || (storedUri.isEmpty() && !play.uri.isEmpty())
                        || (cursor.getString(4).isEmpty() && !play.album.isEmpty())
                        || (play.flags & ~cursor.getInt(6) & 21) != 0
                        || (cursor.getString(7).isEmpty() && !play.reason.isEmpty());
                    if (!play.precise && storedPrecise) {
                        play.ts = cursor.getLong(1);
                        play.precise = true;
                    }
                    if (play.uri.isEmpty()) play.uri = storedUri;
                    if (play.album.isEmpty()) play.album = cursor.getString(4);
                    int storedFlags = cursor.getInt(6);
                    for (int flag : new int[]{1, 4, 16}) {
                        if ((storedFlags & flag) != 0) {
                            play.flags = (play.flags & ~(flag * 3)) | (storedFlags & (flag * 3));
                        }
                    }
                    if (!cursor.getString(7).isEmpty()) play.reason = cursor.getString(7);
                    break;
                }
            }
        }
        if (existingId != -1 && !upgrade) {
            result.duplicate++;
            return;
        }
        if (play.listenId.isEmpty() && play.ts >= result.firstLive && play.ts <= result.lastLive) {
            Match live = counterpart(db, play, true);
            if (live != null) {
                if (existingId == -1) existingId = live.id;
                else db.delete("plays", "id=?", new String[]{Long.toString(live.id)});
                play.listenId = live.listenId;
                if (play.uri.isEmpty()) play.uri = live.uri;
                if (play.album.isEmpty()) play.album = live.album;
            }
        }
        ContentValues values = values(play, false);
        if (existingId == -1) {
            db.insertOrThrow("plays", null, values);
            result.added++;
        } else {
            db.update("plays", values, "id=?", new String[]{Long.toString(existingId)});
            result.updated++;
        }
    }

    private static ContentValues values(Play play, boolean live) {
        ContentValues values = new ContentValues();
        values.put("ts", play.ts);
        values.put("ms", play.ms);
        values.put("title", play.title);
        values.put("artist", play.artist);
        values.put("name_key", normalize(play.title));
        values.put("artist_key", normalize(play.artist));
        values.put("album", play.album);
        values.put("uri", play.uri);
        values.put("precise", play.precise ? 1 : 0);
        values.put("flags", play.flags);
        values.put("reason", play.reason);
        values.put("source", live ? 1 : 0);
        values.put("duration_kind", play.durationKind);
        values.put("listen_id", play.listenId);
        return values;
    }

    static String normalize(String value) {
        return Normalizer.normalize(value.trim(), Normalizer.Form.NFC).toLowerCase(Locale.ROOT);
    }

    private static int readFlag(JsonReader json, int bit) throws IOException {
        if (json.peek() == JsonToken.BOOLEAN) return json.nextBoolean() ? bit * 3 : bit;
        String value = scalar(json);
        if ("true".equalsIgnoreCase(value)) return bit * 3;
        if ("false".equalsIgnoreCase(value)) return bit;
        return 0;
    }

    private static String scalar(JsonReader json) throws IOException {
        JsonToken type = json.peek();
        if (type == JsonToken.STRING || type == JsonToken.NUMBER) {
            String value = json.nextString().trim();
            return value.length() > 1500 ? value.substring(0, 1500) : value;
        }
        json.skipValue();
        return "";
    }

    static final class Play {
        String listenId = "";
        int durationKind; // 0 measured, 1 catalog length estimate, 2 unavailable
        long ts = -1;
        long ms = -1;
        String title = "", artist = "", album = "", uri = "", genre = "", reason = "";
        int flags;
        boolean precise;

        boolean valid() {
            return ts > 0 && ts < 4102444800000L && ms >= 0 && ms <= 86400000
                && !title.isEmpty() && !artist.isEmpty();
        }
    }

    private static final class BoundedInput extends FilterInputStream {
        private long bytes;

        BoundedInput(InputStream in) { super(in); }

        @Override public int read() throws IOException {
            int value = in.read();
            if (value != -1) count(1);
            return value;
        }

        @Override public int read(byte[] buffer, int offset, int length) throws IOException {
            int size = in.read(buffer, offset, length);
            if (size > 0) count(size);
            return size;
        }

        private void count(int size) throws IOException {
            bytes += size;
            if (bytes > MAX_INPUT) throw new IOException("O arquivo excede 1 GB descompactado.");
        }
    }
}
