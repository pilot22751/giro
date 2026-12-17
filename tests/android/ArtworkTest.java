package fm.giro.diario;

import android.content.Context;
import java.io.File;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.annotation.Config;
import static org.junit.Assert.*;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 34, manifest = Config.NONE)
public class ArtworkTest {
    @Test public void stripsOnlyMarkedEditionSuffixes() {
        assertEquals("Abbey Road", ArtworkSources.baseTitle("Abbey Road (Remastered 2009)"));
        assertEquals("Back in Black", ArtworkSources.baseTitle("Back in Black - 2011 Remaster"));
        assertEquals("Record", ArtworkSources.baseTitle("Record [Super Deluxe Edition]"));
        assertEquals("Record - Live", ArtworkSources.baseTitle("Record - Live - Remastered"));
        assertEquals("Record", ArtworkSources.baseTitle("Record (30th Anniversary Edition)"));
        for (String name : new String[]{"Record (Live)","Record (feat. Ana)","Record - Demo","Record (Remix)",
                "Record (Taylor's Version)","Record [Instrumental]","Record (Deluxe Live)"}) {
            assertEquals("", ArtworkSources.baseTitle(name));
        }
    }

    @Test public void cacheKeysRespectBothIdentityAndMediaType() throws Exception {
        assertEquals(Catalog.artworkKey("album","AC/DC","Power Up"),Catalog.artworkKey("album","ac/dc","power up"));
        assertNotEquals(Catalog.artworkKey("album","AC/DC","Power Up"),Catalog.artworkKey("album","AC","DC/Power Up"));
        assertNotEquals(Catalog.artworkKey("album","Artist","Title"),Catalog.artworkKey("track","Artist","Title"));
    }

    @Test public void offlineReuseOfEditionDoesNotChangeOriginalCredits() throws Exception {
        Context app=RuntimeEnvironment.getApplication();
        Catalog catalog=new Catalog(app);
        String key=Catalog.artworkKey("album","The Beatles","Abbey Road");
        String photo="__portraits/"+key+".jpg";
        File dir=new File(app.getCacheDir(),"music-catalog");
        dir.mkdirs();
        File file=new File(dir,key+".jpg");
        Files.write(file.toPath(),new byte[]{1,2,3});
        JSONObject record=new JSONObject().put("photo",photo).put("edition","album").put("provider","TheAudioDB");
        Files.write(new File(dir,key+".json").toPath(),record.toString().getBytes(StandardCharsets.UTF_8));
        JSONObject result=catalog.artwork("album","The Beatles","","Abbey Road (Deluxe)",false,true);
        assertEquals(photo,result.getString("photo"));
        assertEquals("base",result.getString("edition"));
        assertEquals("TheAudioDB",result.getString("provider"));
        assertEquals("album",catalog.artwork("artist","The Beatles","","Abbey Road",false,true).getString("illustrates"));
        assertEquals("album",catalog.artwork("album","The Beatles","","Abbey Road",false,true).getString("edition"));
        assertFalse(catalog.artwork("album","Another Artist","","Abbey Road (Deluxe)",false,true).has("photo"));
        assertFalse(catalog.artwork("album","The Beatles","","Abbey Road (Live)",false,true).has("photo"));
        Files.write(file.toPath(),new byte[0]);
        assertFalse(catalog.artwork("album","The Beatles","","Abbey Road",false,true).has("photo"));
    }

    @Test public void ambiguousStoreResultsNeverSupplyAnArbitraryAlbum() throws Exception {
        JSONArray data=new JSONArray()
            .put(new JSONObject().put("artistName","Outra Banda").put("trackName","Faixa").put("collectionName","Disco errado"))
            .put(new JSONObject().put("artistName","Banda").put("trackName","Faixa").put("collectionName","Disco"));
        assertEquals("Disco",ArtworkSources.uniqueItunesAlbum(data,"Banda","Faixa"));
        data.put(new JSONObject().put("artistName","Banda").put("trackName","Faixa").put("collectionName","Outro Disco"));
        assertEquals("",ArtworkSources.uniqueItunesAlbum(data,"Banda","Faixa"));
    }
}
