package fm.giro.diario;

import android.content.Context;
import android.database.sqlite.SQLiteDatabase;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Arrays;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.After;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.annotation.Config;
import static org.junit.Assert.*;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 34, manifest = Config.NONE)
public class ListenBrainzTest {
    private static final String ID = "1234567890abcdefghijkl";
    private static final long T = Instant.parse("2026-04-03T11:20:03Z").getEpochSecond();
    private Context app;
    private History db;

    @Before public void setup() {
        app = RuntimeEnvironment.getApplication();
        app.deleteDatabase("giro-history.db");
        app.getSharedPreferences("listenbrainz", 0).edit().clear().commit();
        db = new History(app);
    }
    @After public void teardown() { db.close(); }

    private JSONObject listen(long at) throws Exception {
        JSONObject extra = new JSONObject().put("music_service","spotify.com")
            .put("origin_url","https://open.spotify.com/track/"+ID+"?si=abc")
            .put("release_artist_names",new JSONArray().put("Artista"))
            .put("duration_ms",210000);
        return new JSONObject().put("listened_at",at).put("track_metadata",new JSONObject()
            .put("track_name","Faixa").put("artist_name","Artista, Participação")
            .put("release_name","Disco").put("additional_info",extra));
    }

    private JSONObject extra(JSONObject obj) throws Exception {
        return obj.getJSONObject("track_metadata").getJSONObject("additional_info");
    }

    private JSONObject payload(JSONArray items) throws Exception {
        return new JSONObject().put("payload",new JSONObject().put("listens",items));
    }

    private History.Result zip(long at) throws Exception {
        JSONArray data = new JSONArray().put(new JSONObject().put("ts", Instant.ofEpochSecond(at).toString())
            .put("ms_played", 126300).put("master_metadata_album_artist_name","Artista")
            .put("master_metadata_track_name","Faixa").put("master_metadata_album_album_name","Disco")
            .put("spotify_track_uri","spotify:track:"+ID).put("skipped",true).put("reason_end","fwdbtn"));
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        try (ZipOutputStream z = new ZipOutputStream(bytes)) {
            z.putNextEntry(new ZipEntry("Spotify Extended Streaming History/Streaming_History_Audio_0.json"));
            z.write(data.toString().getBytes(StandardCharsets.UTF_8));
            z.closeEntry();
        }
        return db.read(new ByteArrayInputStream(bytes.toByteArray()));
    }

    private JSONArray rows() throws Exception {
        return db.page(0, Long.MAX_VALUE, Long.MAX_VALUE, Long.MAX_VALUE).getJSONArray("rows");
    }

    @Test public void repeatedSyncThenExportPreservesActualReplayAndCorrectsTime() throws Exception {
        History.Play first = ListenBrainz.parse(listen(T));
        History.Play replay = ListenBrainz.parse(listen(T+190));
        assertEquals("Artista", first.artist);
        assertEquals("spotify:track:"+ID, first.uri);
        assertEquals(2, db.mergeListens(Arrays.asList(first,replay)).added);
        assertEquals(2, db.info().getInt("estimated"));
        assertEquals(2, db.mergeListens(Arrays.asList(first,replay)).duplicate);
        assertEquals(1, zip(T+1).updated);
        assertEquals(1, zip(T+1).duplicate);
        assertEquals(2, db.mergeListens(Arrays.asList(first,replay)).duplicate);
        assertEquals(2, db.info().getInt("total"));
        assertEquals(1, db.info().getInt("live"));
        assertEquals(1, db.info().getInt("estimated"));
        JSONArray exact = rows().getJSONArray(1);
        assertEquals(126300,exact.getInt(1));
        assertEquals("fwdbtn",exact.getString(8));
        assertEquals(3,exact.getInt(7));
        assertEquals(0,exact.getInt(9));
        assertEquals(0,exact.getInt(10));
        assertEquals(1,rows().getJSONArray(0).getInt(9));
    }

    @Test public void archiveBeforeSyncLinksOnlyOneEventAndKeepsGenres() throws Exception {
        zip(T);
        db.setGenre("Artista","MPB",true);
        History.Play a=ListenBrainz.parse(listen(T));
        History.Play b=ListenBrainz.parse(listen(T+8));
        History.Result merged=db.mergeListens(Arrays.asList(a,b));
        assertEquals(1,merged.duplicate);
        assertEquals(1,merged.added);
        assertEquals(2,rows().length());
        assertEquals("MPB",rows().getJSONArray(0).getString(6));
        assertEquals(1,zip(T+8).updated);
        assertEquals(0,db.info().getInt("live"));
        assertEquals(2,db.mergeListens(Arrays.asList(a,b)).duplicate);
        assertEquals(2,rows().length());
    }

    @Test public void roundedLegacyExportGainsAlbumAndUriWithoutLosingTime() throws Exception {
        String legacy="[{\"endTime\":\"2026-04-03 11:20\",\"artistName\":\"Artista\",\"trackName\":\"Faixa\",\"msPlayed\":126300}]";
        db.read(new ByteArrayInputStream(legacy.getBytes(StandardCharsets.UTF_8)));
        assertEquals(1,db.mergeListens(Arrays.asList(ListenBrainz.parse(listen(T)))).updated);
        assertEquals(1,db.info().getInt("total"));
        assertEquals("Disco",rows().getJSONArray(0).getString(4));
        assertEquals(126300,rows().getJSONArray(0).getInt(1));
        assertEquals(1,zip(T).updated);
        assertEquals(1,rows().length());
    }

    @Test public void rejectsOtherServicesAndNeverGuessesAnUnknownDuration() throws Exception {
        JSONObject other=listen(T);
        extra(other).put("music_service","apple.com");
        assertNull(ListenBrainz.parse(other));
        extra(other).remove("music_service");
        extra(other).remove("origin_url");
        other.getJSONObject("track_metadata").put("mbid_mapping",new JSONObject().put("spotify_id",ID));
        assertNull(ListenBrainz.parse(other));
        extra(other).put("spotify_id", ID);
        extra(other).remove("duration_ms");
        assertEquals(1,db.mergeListens(Arrays.asList(ListenBrainz.parse(other))).added);
        assertEquals(1,db.info().getInt("unknown"));
        assertEquals(0,rows().getJSONArray(0).getInt(1));
        extra(other).put("ms_played",91002);
        assertEquals(1,db.mergeListens(Arrays.asList(ListenBrainz.parse(other))).updated);
        assertEquals(0,db.info().getInt("unknown"));
        assertEquals(91002,rows().getJSONArray(0).getInt(1));
        assertNull(ListenBrainz.parse(new JSONObject()));
    }

    @Test public void timestampsAndTrackIdentityPreventFalseDuplicates() throws Exception {
        zip(T);
        JSONObject different=listen(T);
        extra(different).put("origin_url","spotify:track:2234567890abcdefghijkl");
        History.Play a=ListenBrainz.parse(different);
        History.Play b=ListenBrainz.parse(listen(T+200));
        assertEquals(2,db.mergeListens(Arrays.asList(a,b)).added);
        assertEquals(3,rows().length());
    }

    @Test public void paginatesAndRecoversAfterOfflineFailureWithoutCountingPlayingNow() throws Exception {
        long base=System.currentTimeMillis()/1000-1;
        AtomicInteger calls=new AtomicInteger();
        ListenBrainz.Reader api=(user,path)->{
            assertEquals("teste",user);
            if (path.equals("playing-now")) {
                JSONObject now=listen(base);
                now.remove("listened_at");
                return new JSONObject().put("payload",new JSONObject().put("playing_now",true)
                    .put("listens",new JSONArray().put(now)));
            }
            if (calls.incrementAndGet()==2) throw new IOException("offline");
            long upper=path.contains("max_ts=")?Long.parseLong(path.split("max_ts=")[1]):base+1;
            JSONArray data=new JSONArray();
            for (int i=0;i<420 && data.length()<ListenBrainz.PAGE;i++) {
                if (base-i*150<upper) data.put(listen(base-i*150));
            }
            return payload(data);
        };
        ListenBrainz lb=new ListenBrainz(app,db,api);
        assertThrows(IOException.class,()->lb.sync("teste",true));
        assertEquals("",lb.status().getString("user"));
        assertEquals(0,rows().length());
        JSONObject first=lb.sync("teste",true);
        assertTrue(first.getJSONObject("status").getBoolean("more"));
        assertEquals(397,first.getInt("added"));
        assertEquals(0,lb.status().getLong("lastSync"));
        ListenBrainz resumed=new ListenBrainz(app,db,api);
        assertFalse(resumed.sync(null,false).getJSONObject("status").getBoolean("more"));
        assertTrue(resumed.status().getLong("lastSync")>0);
        assertEquals(420,rows().length());
        assertEquals(0,resumed.sync(null,false).getInt("added"));
        assertEquals("Faixa",resumed.playingNow().getString("title"));
        assertEquals(420,rows().length());
        assertEquals("",resumed.disconnect().getString("user"));
        assertThrows(IllegalArgumentException.class,()->resumed.sync(null,false));
        assertEquals(420,rows().length());
    }

    @Test public void startsAtLastExportAndPicksUpDelayedListens() throws Exception {
        long base=System.currentTimeMillis()/1000-70;
        zip(base-40*86400);
        JSONArray page=new JSONArray().put(listen(base)).put(listen(base-35*86400)).put(listen(base-55*86400));
        ListenBrainz lb=new ListenBrainz(app,db,(u,p)->payload(page));
        assertEquals(2,lb.sync("teste",true).getInt("added"));
        page.put(listen(base-1200)).put(listen(base+50));
        assertEquals(2,lb.sync(null,false).getInt("added"));
        assertEquals(5,rows().length());
    }

    @Test public void optionalFullScanFindsOlderSpotifyHistory() throws Exception {
        long base=System.currentTimeMillis()/1000-30;
        JSONArray page=new JSONArray().put(listen(base)).put(listen(base-150*86400));
        ListenBrainz lb=new ListenBrainz(app,db,(u,p)->payload(page));
        assertEquals(1,lb.sync("teste",true).getInt("added"));
        assertEquals(1,lb.sync(null,true,true).getInt("added"));
        assertEquals(0,lb.sync(null,true,true).getInt("added"));
        assertEquals(2,rows().length());
    }

    @Test public void v2UpgradeKeepsHistoryAndCanReconcileOldRows() throws Exception {
        try (SQLiteDatabase old=app.openOrCreateDatabase("giro-history.db",0,null)) {
            old.execSQL("CREATE TABLE plays (id INTEGER PRIMARY KEY,ts INTEGER,ms INTEGER,title TEXT,artist TEXT,name_key TEXT,artist_key TEXT,album TEXT,uri TEXT,precise INTEGER,flags INTEGER,reason TEXT)");
            old.execSQL("CREATE TABLE genres (artist_key TEXT PRIMARY KEY,value TEXT)");
            old.execSQL("INSERT INTO plays VALUES(1,?,8000,'Faixa','Artista','faixa','artista','Disco','',1,0,'')",new Object[]{T*1000});
            old.setVersion(2);
        }
        assertEquals(T*1000,db.info().getLong("zipMax"));
        db.mergeListens(Arrays.asList(ListenBrainz.parse(listen(T))));
        assertEquals(1,rows().length());
        assertEquals(8000,rows().getJSONArray(0).getInt(1));
        assertEquals(0,db.info().getInt("live"));
    }

    @Test public void ambiguousArtistAndGenericLastFmImageAreRejected() throws Exception {
        JSONArray artists=new JSONArray().put(new JSONObject().put("name","Caio").put("id",1))
            .put(new JSONObject().put("name","Caio").put("id",2));
        assertNull(ArtworkSources.unique(artists,"name","Caio","id"));
        artists.put(new JSONObject().put("name","Caío").put("id",3));
        assertEquals(3,ArtworkSources.unique(artists,"name","Caío","id").getInt("id"));
        assertFalse(Catalog.same("!!!","???"));
        JSONArray images = new JSONArray().put(new JSONObject().put("#text","https://lastfm.freetls.fastly.net/i/u/300x300/2a96cbd8b46e442fc41c2b86b821562f.png"));
        assertEquals("", ArtworkSources.lastFmImage(images));
    }
}
