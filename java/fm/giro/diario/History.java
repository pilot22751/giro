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
import java.util.Locale;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

final class History extends SQLiteOpenHelper {
    private static final int PAGE = 1000;
    private static final long MAX_INPUT = 1024L * 1024L * 1024L;
    private static final DateTimeFormatter LEGACY_TIME = DateTimeFormatter.ofPattern("uuuu-MM-dd HH:mm", Locale.ROOT);

    History(Context context) {
        super(context, "giro-history.db", null, 2);
    }

    @Override public void onCreate(SQLiteDatabase db) {
        db.execSQL("CREATE TABLE plays (id INTEGER PRIMARY KEY, ts INTEGER NOT NULL, ms INTEGER NOT NULL," +
            " title TEXT NOT NULL, artist TEXT NOT NULL, name_key TEXT NOT NULL, artist_key TEXT NOT NULL," +
            " album TEXT NOT NULL, uri TEXT NOT NULL, precise INTEGER NOT NULL," +
            " flags INTEGER NOT NULL DEFAULT 0, reason TEXT NOT NULL DEFAULT '')");
        db.execSQL("CREATE INDEX plays_time ON plays(ts DESC, id DESC)");
        db.execSQL("CREATE INDEX plays_identity ON plays(name_key,artist_key,ts)");
        db.execSQL("CREATE TABLE genres (artist_key TEXT PRIMARY KEY, value TEXT NOT NULL)");
    }

    @Override public void onUpgrade(SQLiteDatabase db, int oldVersion, int newVersion) {
        if (oldVersion < 2) {
            db.execSQL("ALTER TABLE plays ADD COLUMN flags INTEGER NOT NULL DEFAULT 0");
            db.execSQL("ALTER TABLE plays ADD COLUMN reason TEXT NOT NULL DEFAULT ''");
        }
    }

    JSONObject info() throws Exception {
        try (Cursor cursor = getReadableDatabase().rawQuery("SELECT COUNT(*), MIN(ts), MAX(ts) FROM plays", null)) {
            cursor.moveToFirst();
            return new JSONObject().put("total", cursor.getLong(0))
                .put("min", cursor.getLong(1)).put("max", cursor.getLong(2));
        }
    }

    JSONObject page(long from, long until, long beforeTime, long beforeId) throws Exception {
        JSONArray rows = new JSONArray();
        String sql = "SELECT p.id, p.ts, p.ms, p.title, p.artist, p.album, p.uri, g.value, p.flags, p.reason " +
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
                    .put(cursor.isNull(7) ? "" : cursor.getString(7)).put(cursor.getInt(8)).put(cursor.getString(9)));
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

    private static final String LB_REASON = "listenbrainz_unknown_duration";

    Result readListenBrainz(JSONArray rows) throws Exception {
        Result result = new Result();
        SQLiteDatabase db = getWritableDatabase();
        db.beginTransaction();
        try {
            for (int i = 0; i < rows.length(); i++) {
                JSONObject row = rows.getJSONObject(i);
                Play p = new Play();
                p.ts = row.getLong("ts"); p.ms = Math.max(0,row.optLong("played",-1)); p.precise = true;
                p.title = row.optString("title"); p.artist = row.optString("artist");
                p.album = row.optString("album"); p.uri = row.optString("uri"); p.reason = LB_REASON;
                if (!p.valid()) continue;
                if (matchingListen(db, p, false) != -1) { result.duplicate++; continue; }
                long existing = matchingListen(db, p, true);
                if (existing != -1) {
                    if (p.ms > 0) {
                        ContentValues change = new ContentValues();
                        change.put("ms",p.ms);
                        int updated = db.update("plays",change,"id=? AND ms=0",new String[]{Long.toString(existing)});
                        result.updated += updated;
                        if (updated == 0) result.duplicate++;
                    } else result.duplicate++;
                    continue;
                }
                save(db, p, result);
            }
            db.setTransactionSuccessful();
        } finally { db.endTransaction(); }
        return result;
    }

    private static long matchingListen(SQLiteDatabase db, Play p, boolean lbOnly) {
        long minute = Math.floorDiv(p.ts, 60000L) * 60000L;
        long match = -1;
        String[] args = {Long.toString(minute-2000), Long.toString(minute+62000),
            normalize(p.title), p.uri};
        try (Cursor c = db.rawQuery("SELECT id,ts,uri,artist_key,precise,reason FROM plays WHERE ts>=? AND ts<? " +
            "AND (name_key=? OR (uri<>'' AND uri=?))", args)) {
            while (c.moveToNext()) {
                boolean local = LB_REASON.equals(c.getString(5));
                if (lbOnly != local) continue;
                String uri = c.getString(2);
                if (!p.uri.isEmpty() && !uri.isEmpty()) {
                    if (!p.uri.equals(uri)) continue;
                } else {
                    String a = normalize(p.artist), b = c.getString(3);
                    if (!a.equals(b) && !a.startsWith(b+", ") && !b.startsWith(a+", ")) continue;
                }
                long t = c.getLong(1);
                boolean precise = c.getInt(4) == 1 && p.precise;
                if (precise ? Math.abs(t-p.ts)>2000 : Math.floorDiv(t,60000)!=Math.floorDiv(p.ts,60000)) continue;
                if (match != -1) return -1;
                match = c.getLong(0);
            }
        }
        return match;
    }

    private static void save(SQLiteDatabase db, Play play, Result result) {
        if (!LB_REASON.equals(play.reason)) {
            long match = matchingListen(db, play, true);
            if (match != -1) db.delete("plays", "id=?", new String[]{Long.toString(match)});
        }
        String nameKey = normalize(play.title);
        String artistKey = normalize(play.artist);
        long minute = Math.floorDiv(play.ts, 60000L) * 60000L;
        String[] args = {nameKey, artistKey, Long.toString(minute), Long.toString(minute + 60000L)};
        long existingId = -1;
        boolean upgrade = false;
        try (Cursor cursor = db.rawQuery("SELECT id,ts,ms,uri,album,precise,flags,reason FROM plays " +
            "WHERE name_key=? AND artist_key=? AND ts>=? AND ts<? ORDER BY precise DESC,id", args)) {
            while (cursor.moveToNext()) {
                boolean exact = cursor.getLong(1) == play.ts;
                boolean sameDuration = cursor.getLong(2) == play.ms;
                boolean storedPrecise = cursor.getInt(5) == 1;
                String storedUri = cursor.getString(3);
                boolean compatibleUri = storedUri.isEmpty() || play.uri.isEmpty() || storedUri.equals(play.uri);
                if (compatibleUri && sameDuration && (exact || storedPrecise != play.precise)) {
                    existingId = cursor.getLong(0);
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
        ContentValues values = new ContentValues();
        values.put("ts", play.ts);
        values.put("ms", play.ms);
        values.put("title", play.title);
        values.put("artist", play.artist);
        values.put("name_key", nameKey);
        values.put("artist_key", artistKey);
        values.put("album", play.album);
        values.put("uri", play.uri);
        values.put("precise", play.precise ? 1 : 0);
        values.put("flags", play.flags);
        values.put("reason", play.reason);
        if (existingId == -1) {
            db.insertOrThrow("plays", null, values);
            result.added++;
        } else {
            db.update("plays", values, "id=?", new String[]{Long.toString(existingId)});
            result.updated++;
        }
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

    private static final class Play {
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
