const assert=require("node:assert/strict");
const {test}=require("node:test");
const {deflateRawSync,crc32}=require("node:zlib");
const {readFile,merge}=require("../assets/browser-history.js");

const basic={endTime:"2025-12-03 11:20",msPlayed:184000,trackName:"Canção",artistName:"Maria"};
const full={ts:"2025-12-03T11:20:30Z",ms_played:184000,master_metadata_track_name:"Canção",
  master_metadata_album_artist_name:"Maria",master_metadata_album_album_name:"Disco",
  spotify_track_uri:"spotify:track:0123456789abcdefghijkl",skipped:false,offline:true,shuffle:false,reason_end:"trackdone"};
const json=records=>new File(["\uFEFF"+JSON.stringify(records)],"StreamingHistory_music_0.json");
const asZip=bytes=>new File([bytes],"My Spotify Data.ZIP");

// Minimal fixtures with stored/deflated members and optional data descriptors.
function archive(entries) {
  const members=[],directory=[];
  let offset=0;
  for (const {name,data,method=8,flags=0,badCRC=false,size} of entries) {
    const path=Buffer.from(name), raw=Buffer.from(JSON.stringify(data));
    const packed=method===8?deflateRawSync(raw):raw;
    const checksum=badCRC?0:crc32(raw);
    const local=Buffer.alloc(30), central=Buffer.alloc(46);
    local.writeUInt32LE(0x04034b50);
    local.writeUInt16LE(20,4);
    local.writeUInt16LE(flags,6);
    local.writeUInt16LE(method,8);
    local.writeUInt16LE(path.length,26);
    const info=Buffer.alloc(12);
    info.writeUInt32LE(checksum);
    info.writeUInt32LE(packed.length,4);
    info.writeUInt32LE(size??raw.length,8);
    if (!(flags&8)) info.copy(local,14);
    central.writeUInt32LE(0x02014b50);
    local.copy(central,6,4,30);
    info.copy(central,16);
    central.writeUInt32LE(offset,42);
    const member=Buffer.concat([local,path,packed,flags&8?info:Buffer.alloc(0)]);
    members.push(member);
    directory.push(central,path);
    offset+=member.length;
  }
  const tail=Buffer.alloc(22), comment=Buffer.from("Exportação");
  tail.writeUInt32LE(0x06054b50);
  tail.writeUInt16LE(entries.length,8);
  tail.writeUInt16LE(entries.length,10);
  tail.writeUInt32LE(Buffer.concat(directory).length,12);
  tail.writeUInt32LE(offset,16);
  tail.writeUInt16LE(comment.length,20);
  return Buffer.concat([...members,...directory,tail,comment]);
}

test("ZIP local combina JSON comum e estendido, ignora podcasts e conserva replays",async()=>{
  const batch=await readFile(asZip(archive([
    {name:"__MACOSX/other.json",data:[full]},
    {name:"Spotify/Userdata.json",data:{country:"BR"}},
    {name:"Spotify/StreamingHistory_music_0.json",data:[basic],method:0},
    {name:"Spotify/Streaming_History_Audio_0.json",flags:8,data:[full,
      {...full,ts:"2025-12-03T11:20:59Z"}, {episode_name:"Podcast",ms_played:9000,ts:full.ts}]}
  ])));
  assert.equal(batch.length,3);
  const {rows,result}=merge([],batch);
  assert.deepEqual(result,{added:2,updated:1,duplicate:0});
  assert.equal(rows[1][0],Date.parse(full.ts));
  assert.equal(rows[1][4],"Disco");
  assert.equal(rows[1][7],53);
  assert.equal(rows[1][8],"trackdone");
  assert.deepEqual(merge(rows,batch).result,{added:0,updated:0,duplicate:3});
});

test("JSON com BOM mantém gêneros editados, normaliza nomes e identifica diferentes versões",async()=>{
  const rows=await readFile(json([full]));
  rows[0][6]="MPB";
  const incoming=await readFile(json([{...basic,trackName:"CANÇÃO"}, {...full,ts:"2025-12-04T11:20:30Z"},
    {...full,spotify_track_uri:"spotify:track:1123456789abcdefghijkl"},
    {...full,ts:"inválido"}, {...full,ms_played:null}, {...full,ms_played:-1}]));
  const updated=merge(rows,incoming);
  assert.deepEqual(updated.result,{added:2,updated:0,duplicate:1});
  assert.ok(updated.rows.every(row=>row[6]==="MPB"));
  assert.equal(updated.rows.length,3);
});

test("ZIP rejeita CRC incorreto, saída maior que a declarada, senha e tamanho excessivo",async()=>{
  const valid={name:"ok.json",data:[basic]};
  const broken=options=>asZip(archive([valid,{name:"segundo.json",data:[full],...options}]));
  await assert.rejects(readFile(broken({badCRC:true})),/corrompido/);
  await assert.rejects(readFile(broken({size:4})),/corrompido/);
  await assert.rejects(readFile(broken({size:65*1024*1024})),/64 MiB/);
  await assert.rejects(readFile(broken({flags:1})),/senha/);
  await assert.rejects(readFile(asZip(archive([valid]).subarray(0,-15))),/corrompido/);
});

test("mensagens de erro orientam a seleção de um histórico válido",async()=>{
  await assert.rejects(readFile(json({})),/lista de escutas/);
  await assert.rejects(readFile(new File(["["],"arquivo.json")),/inválido/);
  await assert.rejects(readFile(asZip(archive([{name:"abc.png",data:4}]))),/Nenhum arquivo JSON/);
});

test("datas inválidas de exportações não se transformam em escutas no mês seguinte",async()=>{
  const batch=await readFile(json([
    {...full,ts:"2025-02-29T14:34:10Z"}, {...basic,endTime:"2026-04-31 08:45"},
    {...full,ts:"2024-02-29T11:20:30.123-03:00"}, {...basic,endTime:"2024-02-29 11:20"}
  ]));
  assert.equal(batch.length,2);
  assert.equal(batch[0][0],Date.UTC(2024,1,29,14,20,30,123));
  assert.equal(batch[1][0],Date.UTC(2024,1,29,11,20));
});
