const test=require("node:test"), assert=require("node:assert/strict");
const vm=require("node:vm"),fs=require("node:fs");
function setup(){
  const ctx=vm.createContext({document:{documentElement:{classList:{toggle(){}}}},localStorage:{getItem:()=>null},
    key:s=>s.toLowerCase(),isDemo:()=>false});
  for(const script of ["analytics","music-lab","personal"])
    vm.runInContext(fs.readFileSync(__dirname+"/../assets/"+script+".js","utf8"),ctx);
  return vm.runInContext("({MusicLab,Personal})",ctx);
}
test("Sequência atravessa a virada de ano e ignora duplicatas e ordem",()=>{
  const {MusicLab}=setup();
  const rows=[2,1,0,1,6].map(n=>[+new Date(2025,0,n,3),120000,"Faixa","Artista"]);
  const stats=MusicLab.analyze(rows);
  assert.equal(stats.streak,3);
  assert.equal(stats.discoveries,1);
  assert.equal(stats.years.get(2025).old,4);
  assert.equal(stats.night,5);
});
test("Restauração rejeita dados de exemplo, chaves desconhecidas e cápsulas incompletas",()=>{
  const {Personal}=setup();
  const b={format:"giro-profile-1",demo:false,collection:[],capsules:[],space:[],prefs:{"giro-level-quiz":"medium"},
    games:{version:1,xp:40,events:[],claimed:[],games:[],modes:[]}};
  assert.equal(Personal.validate(b),b);
  for(const bad of [{demo:true},{prefs:{"giro-periodic":"on"}},{capsules:[{}]},{collection:[null]},{games:{xp:1}}])
    assert.throws(()=>Personal.validate({...b,...bad}));
});
