const assert=require("node:assert/strict");
const {test}=require("node:test");
const {readFileSync}=require("node:fs");
const vm=require("node:vm");

function space(extra={}) {
  const context={plural:(n,one,many)=>n+" "+(n===1?one:many),...extra};
  vm.runInNewContext(readFileSync(require.resolve("../assets/collection.js"),"utf8"),context);
  return context;
}

const id="0123456789abcdefghijkl";
const track={id,name:"Luz",sub:"Estela",entry:[1772395000,220000,"Luz","Estela","Lua","spotify:track:"+id,"Pop","private-extra"]};

test("A escolha do perfil guarda só campos do catálogo e respeita o tipo",()=>{
  const {spaceItem,matchesSpaceItem}=space();
  const pin=spaceItem(track,"tracks");
  assert.deepEqual(Array.from(pin.item.entry),[0,0,...track.entry.slice(2,7)]);
  assert.equal(matchesSpaceItem(pin,track,"tracks"),true);
  assert.equal(matchesSpaceItem(pin,track,"albums"),false);
});

test("A prévia sinaliza o exemplo, inclui até três artistas e só gera links para faixas válidas",()=>{
  const {spaceItem,spaceWeeklyCopy}=space();
  const profile={name:"Lua",status:"Só samba",pin:spaceItem(track,"tracks")};
  const data={total:6,artists:["Um","Dois","Três","Quatro"].map(name=>({name})),tracks:[track]};
  const text=spaceWeeklyCopy(profile,"Semana",data,true);
  assert.match(text,/Dados de exemplo/);
  assert.match(text,/Um, Dois, Três/);
  assert.match(text,/6 escutas · 4 artistas/);
  assert.ok(text.includes("https://open.spotify.com/track/"+id));
  assert.doesNotMatch(text,/Quatro|private-extra/);
  profile.pin.kind="albums";
  assert.doesNotMatch(spaceWeeklyCopy(profile,"",null,false),/https|Dados de exemplo/);
  profile.pin.kind="tracks";
  profile.pin.item.entry[5]+="?extra";
  assert.doesNotMatch(spaceWeeklyCopy(profile,"",null,false),/https/);
});

test("Um histórico trocado com a avaliação aberta não recebe a opinião do anterior",()=>{
  let scope="demo";
  const dialog={open:false,close(){this.open=false;}};
  const {collectionAction}=space({
    dialog,memoryStore:()=>scope,readMemory:()=>[],entityView:()=>({kind:"albums",item:track}),
    button:()=>"",esc:text=>text,modal:()=>{dialog.open=true;},toast:()=>{},
    writeMemory:()=>assert.fail("Perfil incorreto")
  });
  collectionAction("rating");
  scope="personal";
  collectionAction("rate","5");
  assert.equal(dialog.open,false);
});
