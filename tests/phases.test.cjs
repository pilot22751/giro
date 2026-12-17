const assert=require("node:assert/strict");
const {test}=require("node:test");
const {readFileSync}=require("node:fs");
const vm=require("node:vm");
const source=name=>readFileSync(require.resolve("../assets/"+name+".js"),"utf8");
function phases() {
  const app=source("app");
  const context={
    document:{addEventListener(){}},
    inputDate:d=>d.toDateString(),
    now:()=>new Date(2026,0,1,12),
    midnight:d=>new Date(d.getFullYear(),d.getMonth(),d.getDate()),
    daysLater:(d,n)=>new Date(d.getFullYear(),d.getMonth(),d.getDate()+n),
    longMonth:new Intl.DateTimeFormat("pt-BR",{month:"long",year:"numeric"})
  };
  vm.runInNewContext([
    source("analytics"),
    app.match(/const key = [^;]+;/)[0],
    app.slice(app.indexOf("function makeModel("),app.indexOf("function barsFor(")),
    source("memories")
  ].join("\n"),context);
  return context;
}
const play=(y,m,d,track,artist="Ana",live=0)=>[+new Date(y,m,d),120000,track,artist,"","","","",0,live];
const names=items=>Array.from(items,item=>item.name);

test("Fases juntam histórico e escutas recentes sem atribuir estreias a músicas antigas",()=>{
  const {phaseIndex,phaseOptions}=phases();
  const request=phaseIndex([
    play(2025,11,31,"B","Bia",1),play(2025,0,10,"A"),play(2025,0,9,"B","Bia"),
    play(2025,0,1,"C"),play(2024,11,31,"a","ANA")
  ]);
  phaseOptions(request,2025);
  assert.deepEqual(Array.from(request.leaders,l=>[l.month,l.artist.name]),[[0,"Ana"],[11,"Bia"]]);
  assert.equal(request.data.total,4);
  phaseOptions(request,2025,0);
  assert.deepEqual(names(request.filters.debut),["B","C"]);
  assert.deepEqual(names(request.filters.distant),["A","C"]);
  phaseOptions(request,2025,5);
  assert.equal(request.month,0);
  phaseOptions(request,2024);
  assert.deepEqual(names(request.filters.all),["a"]);
});

test("A seleção alterna artistas, aceita listas curtas e gira sem repetir faixas",()=>{
  const {phaseMix}=phases();
  const items=Array.from({length:10},(_,i)=>({name:i,sub:i<8?"A":"B"}));
  assert.deepEqual(names(phaseMix(items,0)),[0,8,1,9,2,3,4,5]);
  assert.deepEqual(names(phaseMix(items,8)),[8,0,9,1,2,3,4,5]);
  assert.deepEqual(names(phaseMix(items.slice(0,2),1)),[1,0]);
  assert.deepEqual(names(phaseMix([],0)),[]);
});

test("O filtro de saudade exige mais de 90 dias completos sem escutas",()=>{
  const {phaseIndex,phaseOptions}=phases();
  const request=phaseIndex([play(2025,9,2,"Antiga"),play(2025,9,3,"No limite")]);
  phaseOptions(request,2025);
  assert.deepEqual(names(request.filters.distant),["Antiga"]);
});
