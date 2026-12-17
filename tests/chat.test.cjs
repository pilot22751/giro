const test=require("node:test");
const assert=require("node:assert/strict");
const vm=require("node:vm");
const fs=require("node:fs");
const path=require("node:path");

const read=file=>fs.readFileSync(path.join(__dirname,"../assets",file),"utf8");
const app=read("app.js");
// Load actual model and local calendar helpers without creating a browser or contacting any service.
const helpers=["inputDate","duration","spanFor","makeModel","matchesGroup"].map(name=>{
  const start=app.indexOf("function "+name+"(");
  assert.ok(start>=0);
  return app.slice(start,app.indexOf("\n}",start)+2);
}).join("\n");
const runtime=[app.slice(app.indexOf("const dateFormat"),app.indexOf("const now =")),
  app.slice(app.indexOf("const midnight"),app.indexOf("const periods")),helpers,
  read("analytics.js"),read("insights.js"),read("chat.js")].join("\n");
function fixture(rows) {
  const ctx=vm.createContext({
    rows:rows.slice().sort((a,b)=>b[0]-a[0]),
    now:()=>new Date(2026,11,16,21),
    hourLabel:n=>String(n).padStart(2,"0")+"h",
    pct:(n,d)=>new Intl.NumberFormat("pt-BR",{style:"percent",maximumFractionDigits:1}).format(n/d)
  });
  return vm.runInContext(runtime+`
    const archive={rows,model:makeModel(rows)};
    ({
      ask(question) {
        const plan=parseQuestion(question,archive);
        const result=chatAnswer(plan,archive,question);
        lastChatPlan=plan;
        return result;
      },
      stories:()=>listeningStories(archive,[new Date(2026,11,10),new Date(2026,11,17)]),
      estimateComparison:()=>insightStories(compareListening(rows,{before:[new Date(2026,11,9),new Date(2026,11,14)],after:[new Date(2026,11,14),new Date(2026,11,17)]}))
    })
  `,ctx);
}
const row=(day,artist="SZA",min=3,kind=0,flags=0,h=17,m=30)=>
  [+new Date(2026,11,day,h,m),min*60000,"Faixa "+artist,artist,"Disco","","",flags,"",kind?1:0,kind];
const sample=[row(-37),row(9),row(11),row(12),row(13),row(16,"Beyoncé",5),row(16,"Beyoncé",4,1),row(16,"Maya",0,2)];
test("rolling windows, inclusive custom ranges and date validation",()=>{
  const {ask}=fixture(sample);
  assert.match(ask("Quantas reproduções nos últimos 7 dias?").text,/6 reproduções/);
  assert.match(ask("E nos últimos 3 dias?").text,/3 reproduções/);
  assert.match(ask("Quantas reproduções de 11/12/2026 até 12/12/2026?").text,/2 reproduções/);
  assert.match(ask("Quanto tempo ouvi entre 11/12/2026 e 13/12/2026?").text,/9min/);
  assert.match(ask("Quantos streams em 31/02/2026?").text,/datas válidas/);
  assert.match(ask("E nos últimos 0 dias?").text,/datas válidas/);
});
test("calendar gaps only count full days strictly between known plays",()=>{
  const {ask}=fixture(sample);
  assert.match(ask("Qual a maior sequência de SZA?").text,/3 dias seguidos, de 11 de dezembro de 2026 a 13/);
  assert.match(ask("Qual foi minha maior pausa nos últimos 7 dias?").text,/2 dias inteiros/);
  assert.match(ask("Quais artistas voltaram após 30 dias?").text,/SZA.*46 dias/);
  assert.doesNotMatch(ask("Quais artistas voltaram após 60 dias?").text,/SZA/);
});
test("hourly and weekday time, busiest date and month include duration caveats",()=>{
  const {ask}=fixture(sample);
  assert.match(ask("Qual foi meu dia recorde?").text,/16 de dezembro de 2026, com 9min/);
  assert.match(ask("Em qual dia da semana mais ouvi música?").text,/quartas, com 12min/);
  assert.match(ask("Qual foi meu mês recorde?").text,/dezembro de 2026, com 21min/);
  assert.match(ask("Qual meu pico de escuta hoje?").text,/17h e 18h, com 9min/);
  const minutes=ask("Quantos minutos ouvi hoje?").text;
  assert.match(minutes,/1 duração estimada/i);
  assert.match(minutes,/1 escuta sem duração/);
  assert.match(ask("Quanto tempo ouvi Maya?").text,/não têm duração/);
  assert.match(ask("Qual horário de Maya?").text,/Não há tempo/);
});
test("comparison by artist or date and rolling windows of equal length",()=>{
  const {ask}=fixture(sample);
  assert.match(ask("Quem eu ouvi mais, SZA ou Beyoncé?").text,/SZA ficou à frente por 3 reproduções/);
  assert.match(ask("Compare 11/12/2026 e 16/12/2026").text,/2 reproduções a mais/);
  assert.match(ask("Compare os últimos 3 dias").text,/No anterior, 3 reproduções/);
  assert.match(ask("Compare Beyoncé e Maya por minutos").text,/Faltam durações/);
});
test("rates exclude listens without the corresponding indicator",()=>{
  const {ask}=fixture([row(2,"A",3,0,63),row(3,"B",2,0,21),row(4,"C",0,2)]);
  for (const q of ["Quantas músicas pulei?", "Quantas escutas offline?", "E no modo aleatório?"]) {
    assert.match(ask(q).text,/1 de 2.*50%/);
  }
});
test("stories work without a full week and do not compare incomplete durations",()=>{
  const {stories,estimateComparison}=fixture(sample);
  const returnOfSza=card=>card.title==="De volta à fila" && card.item.name==="SZA";
  // A listen on Dec 9 breaks the hiatus before Dec 11.
  assert.equal(stories().some(returnOfSza),false);
  assert.ok(fixture(sample.filter((_,i)=>i!==1)).stories().some(returnOfSza));
  assert.ok(stories().some(card=>card.title==="3 de 4 dias"));
  assert.ok(estimateComparison().every(card=>!card.title.includes("min")));
  assert.ok(fixture([row(16)]).stories().length>0);
  assert.equal(fixture([]).stories().length,0);
});
test("a first or last lookup, share, and followup keep their original context",()=>{
  const {ask}=fixture(sample);
  assert.match(ask("Quanto tempo ouvi de SZA neste mês?").text,/SZA por 12min/);
  assert.match(ask("E no mês passado?").text,/SZA por 0min/);
  assert.match(ask("Qual a porcentagem de streams de SZA?").text,/SZA representa 62,5%/);
  assert.match(ask("Qual a última escuta de SZA?").text,/13 de dezembro/);
  assert.match(ask("Eu fui um dos primeiros ouvintes?").text,/posição entre todos/);
});

test("artist filters with a track unit and missing time in a mixed history",()=>{
  const {ask}=fixture(sample);
  assert.match(ask("Quantas músicas diferentes ouvi de SZA?").text,/1 faixas?/);
  assert.match(ask("Quantas faixas ouvi de SZA?").text,/5 reproduções/);
  assert.match(ask("Qual a porcentagem de minutos de Maya?").text,/Faltam durações/);
  const rank=ask("Top 5 artistas por minutos").text;
  assert.match(rank,/Beyoncé/);
  assert.doesNotMatch(rank,/Maya/);
  assert.match(rank,/1 escuta sem duração/);
});
