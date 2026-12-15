package fm.giro.diario;

import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.media.MediaMetadata;
import android.media.session.MediaController;
import android.media.session.MediaSessionManager;
import android.media.session.PlaybackState;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.provider.Settings;
import android.service.notification.NotificationListenerService;
import android.util.Log;
import org.json.JSONObject;

/**
 * Optional on-device listening diary. No notification text is read, no audio is
 * recorded, and no Spotify Web API data is used for statistics.
 */
public final class LocalListening extends NotificationListenerService {
    private static final String PREFS = "local-listening";
    private static final String ENABLED = "enabled";
    private static final String SPOTIFY = "com.spotify.music";
    private static final long SAMPLE_MS = 2000L;
    private static final long MIN_PLAY_MS = 30000L;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private History history;
    private Session play;
    private long lastTick;
    private boolean connected;

    static boolean accessGranted(Context context) {
        String enabled = Settings.Secure.getString(context.getContentResolver(), "enabled_notification_listeners");
        if (enabled == null) return false;
        ComponentName ours = new ComponentName(context, LocalListening.class);
        for (String name : enabled.split(":")) {
            if (ours.equals(ComponentName.unflattenFromString(name))) return true;
        }
        return false;
    }

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static void setEnabled(Context context, boolean enabled) {
        prefs(context).edit().putBoolean(ENABLED, enabled).apply();
    }

    static JSONObject status(Context context) throws Exception {
        return new JSONObject().put("enabled", prefs(context).getBoolean(ENABLED, false))
            .put("permission", accessGranted(context));
    }

    @Override public void onListenerConnected() {
        super.onListenerConnected();
        connected = true;
        if (history == null) history = new History(this);
        lastTick = SystemClock.elapsedRealtime();
        handler.removeCallbacks(tick);
        handler.post(tick);
    }

    @Override public void onListenerDisconnected() {
        connected = false;
        handler.removeCallbacks(tick);
        finish();
        super.onListenerDisconnected();
    }

    @Override public void onDestroy() {
        connected = false;
        handler.removeCallbacks(tick);
        finish();
        if (history != null) history.close();
        super.onDestroy();
    }

    private final Runnable tick = new Runnable() {
        @Override public void run() {
            if (!connected) return;
            try {
                if (prefs(LocalListening.this).getBoolean(ENABLED, false) && accessGranted(LocalListening.this)) {
                    sample();
                } else {
                    // Disabling must not write another record.
                    play = null;
                    lastTick = SystemClock.elapsedRealtime();
                }
            } catch (RuntimeException error) {
                // A revoked permission or unavailable session must not crash Giro.
                play = null;
                lastTick = SystemClock.elapsedRealtime();
                Log.w("GiroLocal", "Media session unavailable");
            } finally {
                if (connected) handler.postDelayed(this, SAMPLE_MS);
            }
        }
    };

    private void sample() {
        long now = SystemClock.elapsedRealtime();
        long wall = System.currentTimeMillis();
        long elapsed = Math.max(0, now - lastTick);
        lastTick = now;
        MediaSessionManager manager = (MediaSessionManager) getSystemService(MEDIA_SESSION_SERVICE);
        MediaController controller = null;
        if (manager != null) {
            for (MediaController item : manager.getActiveSessions(new ComponentName(this, LocalListening.class))) {
                if (!SPOTIFY.equals(item.getPackageName())) continue;
                if (item.getPlaybackInfo() != null &&
                    item.getPlaybackInfo().getPlaybackType() != MediaController.PlaybackInfo.PLAYBACK_TYPE_LOCAL) continue;
                controller = item;
                break;
            }
        }
        MediaMetadata meta = controller == null ? null : controller.getMetadata();
        PlaybackState state = controller == null ? null : controller.getPlaybackState();
        if (meta == null || state == null) {
            finish();
            return;
        }
        String title = value(meta, MediaMetadata.METADATA_KEY_TITLE);
        String artist = value(meta, MediaMetadata.METADATA_KEY_ARTIST);
        if (artist.isEmpty()) artist = value(meta, MediaMetadata.METADATA_KEY_ALBUM_ARTIST);
        if (title.isEmpty() || artist.isEmpty()) {
            finish();
            return;
        }
        String album = value(meta, MediaMetadata.METADATA_KEY_ALBUM);
        String uri = value(meta, MediaMetadata.METADATA_KEY_MEDIA_ID);
        if (!uri.matches("spotify:track:[A-Za-z0-9]{22}")) uri = "";
        long length = meta.getLong(MediaMetadata.METADATA_KEY_DURATION);
        boolean playing = state.getState() == PlaybackState.STATE_PLAYING;
        long pos = state.getPosition();
        if (playing && pos >= 0 && state.getLastPositionUpdateTime() > 0) {
            pos += (long)(Math.max(0, now - state.getLastPositionUpdateTime()) * Math.max(0f, state.getPlaybackSpeed()));
        }
        if (length > 0 && pos >= 0) pos = Math.min(pos, length);
        String identity = !uri.isEmpty() ? uri : title + "\n" + artist + "\n" + album;
        boolean changed = play != null && !identity.equals(play.identity);
        boolean repeat = play != null && !changed && playing && play.playing && length > 0 &&
            play.position >= length - 8000L && pos >= 0 && pos <= 5000L && play.position - pos > 10000L;
        // Only count intervals that were observed continuously in playing state.
        // Do not guess track duration, credit time spent paused, or backfill time before permission.
        if (play != null && !changed && !repeat && play.playing && playing && elapsed <= 5000L) {
            play.ms += elapsed;
            play.lastHeard = wall;
        }
        if (changed || repeat) finish();
        if (play == null && playing) play = new Session(identity, title, artist, album, uri, wall);
        if (play != null) {
            if (!playing && wall - play.lastHeard > 600000L) { finish(); return; }
            play.playing = playing;
            play.position = pos;
        }
    }

    private void finish() {
        Session previous = play;
        play = null;
        if (previous == null || history == null || previous.ms < MIN_PLAY_MS ||
            !prefs(this).getBoolean(ENABLED, false) || !accessGranted(this)) return;
        try {
            history.recordLocal(previous.lastHeard, previous.ms, previous.title, previous.artist, previous.album, previous.uri);
        } catch (Exception error) {
            Log.w("GiroLocal", "Could not save local playback");
        }
    }

    private static String value(MediaMetadata meta, String key) {
        String value = meta.getString(key);
        return value == null ? "" : value.trim();
    }

    private static final class Session {
        final String identity, title, artist, album, uri;
        long ms, lastHeard, position = -1;
        boolean playing;
        Session(String identity, String title, String artist, String album, String uri, long wall) {
            this.identity = identity; this.title = title; this.artist = artist; this.album = album;
            this.uri = uri; this.lastHeard = wall;
        }
    }
}
