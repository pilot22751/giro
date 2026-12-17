const assert=require("node:assert/strict");
const {test}=require("node:test");
const games=require("../assets/games.js");

const artists=["Marisa Monte","Gilberto Gil","SZA","Beyoncé","Dua Lipa","Ana Frango Elétrico"]
  .map((name,i)=>({name,id:String(i),count:i+2,ms:91500+i*1000}));
const tracks=["Na Estrada","Back in Bahia","SOS","Halo","Physical","Electric Fish"]
  .map((name,i)=>({name,sub:artists[i].name,count:1,entry:[0,0,name,artists[i].name,"Disco "+i]}));

test("a secret has a unique artist, distinct choices and clues from that track",()=>{
  const ambiguous={...tracks[1],name:"NA ESTRÁDA"};
  const questions=games.secretQuestions({tracks:[...tracks,ambiguous],artists},()=>0.45);
  assert.equal(questions.length,5);
  assert.equal(new Set(questions.map(q=>q.track.sub)).size,5);
  for (const q of questions) {
    assert.notEqual(q.track.sub,artists[0].name);
    assert.equal(q.options[q.answer].name,q.track.sub);
    assert.equal(new Set(q.options.map(x=>x.name)).size,4);
    assert.notEqual(q.masked,q.track.name);
    assert.ok(q.lastClue.includes(q.track.entry[4]));
  }
  assert.deepEqual(games.secretQuestions({tracks,artists:artists.slice(0,2)}),[]);
});

test("each reveal is the new reference and two clocks showing the same time never compete",()=>{
  const items=artists.map((a,i)=>({...a,ms:1000*(i%2+1)+i}));
  const questions=games.chainQuestions(items,"ms",()=>0.3);
  assert.equal(questions.length,5);
  for (let i=0;i<questions.length;i++) {
    const q=questions[i];
    if (i) assert.equal(q.anchor,questions[i-1].next);
    assert.notEqual(Math.floor(q.anchor.ms/1000),Math.floor(q.next.ms/1000));
    assert.equal(q.options[q.answer],q.next.ms>q.anchor.ms?"Mais":"Menos");
  }
  assert.equal(new Set([questions[0].anchor,...questions.map(q=>q.next)]).size,items.length);
  assert.deepEqual(games.chainQuestions(items.map(a=>({...a,count:1})),"count"),[]);
  assert.deepEqual(games.chainQuestions(items.slice(0,2),"count"),[]);
});

test("a sequence resets on a miss and ends after three lost lives",()=>{
  const questions=games.chainQuestions(artists,"count");
  const round={type:"chain",questions,selected:null,index:0,lives:3,correct:0,chain:0,bestChain:0};
  for (let i=0;i<5;i++) {
    const answer=questions[i].answer;
    assert.ok(games.recordGuess(round,i<2 ? answer : 1-answer));
    assert.equal(games.recordGuess(round,answer),false);
    round.index++;
    round.selected=null;
  }
  assert.equal(round.bestChain,2);
  assert.equal(round.chain,0);
  assert.equal(round.lives,0);
  assert.equal(round.correct,2);
  round.index=0;
  assert.equal(games.recordGuess(round,0),false);
});

test("old XP remains intact and new rewards are granted once",()=>{
  const date=new Date(2026,11,16);
  const old={version:1,xp:137,rounds:1,correct:3,perfect:0,events:[],games:["quiz"]};
  const questions=games.secretQuestions({tracks,artists});
  const round={game:"secret",type:"secret",id:"a",mode:"artists",questions,selected:null,index:0,hints:0,correct:0,total:5,hintBonus:0,unassisted:0};
  for (let i=0;i<5;i++) {
    round.hints=i<3 ? 0 : i-2;
    games.recordGuess(round,questions[i].answer);
    round.index++;
    round.selected=null;
  }
  const first=games.finish(old,round,date);
  assert.equal(first.state.unassisted,3);
  assert.equal(first.base,15+5*3+7);
  assert.equal(first.state.xp,137+first.earned);
  assert.ok(first.goals.some(x=>x.id==="weekly-secret"));
  assert.equal(games.finish(first.state,round,date).earned,0);
  const replay=games.finish(first.state,{...round,id:"b"},date);
  assert.equal(replay.earned,0);
  assert.ok(games.achievements(replay.state).find(x=>x.id==="sem-ajuda").unlocked);
  const chain={game:"chain",id:"c",mode:"artists",bestChain:9,total:10,correct:9};
  const record=games.finish(replay.state,chain,date);
  assert.equal(record.record,true);
  assert.ok(record.goals.some(x=>x.id==="monthly-chain"));
  const again=games.finish(record.state,{...chain,id:"d",bestChain:3},date);
  assert.equal(again.record,false);
  assert.equal(again.state.bestChain,9);
  // No base XP for a replay, but the 25th correct answer earns the monthly goal.
  assert.equal(again.base,0);
  assert.deepEqual(again.goals.map(goal=>goal.id),["monthly-score"]);
  assert.equal(again.earned,250);
  assert.equal(games.finish(again.state,{...chain,id:"e"},date).earned,0);
});

test("four levels tune the question pool, clock, lives and number of cards, leaving Blind Ranking at five",()=>{
  const library=Array.from({length:9},(_,i)=>({id:"id"+i,name:"Artista "+i,ms:(i+1)*60000,count:i+1}));
  const titles=library.map(item=>({...item,name:"Título "+item.id,sub:item.name}));
  const rows=library.flatMap((item,i)=>[
    [+new Date(2026,11,i+1,16),3000000,item.id],
    [+new Date(2026,11,i+1,16,8),3000000,library[(i+1)%library.length].id]
  ]);
  const id=row=>row[2], random=()=>0.5, model={artists:library,tracks:titles,albums:titles};
  const expected=[
    ["easy",2,5,2,3,3,30],["medium",4,3,2,4,5,18],
    ["hard",5,2,1,7,6,8],["impossible",6,1,0,8,7,0]
  ];
  for (const [level,choices,lives,hints,pairs,dates,tolerance] of expected) {
    const rules=games.difficulties[level];
    assert.equal(rules.choices,choices);
    assert.equal(rules.lives,lives);
    assert.equal(rules.hints,hints);
    assert.equal(rules.pairs,pairs);
    assert.equal(games.memoryDeck(library,pairs,random).length,pairs*2);
    assert.equal(games.timeline(library,rows,id,random,level).length,dates);
    assert.equal(games.minutesQuestions(rows,random,level)[0].tolerance,tolerance);
    for (const qs of [games.secretQuestions(model,random,level),games.sessionQuestions(rows,titles,id,random,level),
      games.extraQuestions(model,random,level)]) {
      assert.ok(qs.length>0);
      for (const q of qs) {
        assert.equal(q.options.length,choices);
        assert.equal(new Set(q.options).size,choices);
        assert.ok(typeof q.answer==="number" ? q.options[q.answer] : q.options.includes(q.answer));
      }
    }
  }
  assert.equal(games.deck(library,random).length,5);
  assert.deepEqual(games.secretQuestions(model,random),games.secretQuestions(model,random,"medium"));
  assert.deepEqual(games.minutesQuestions(rows,random),games.minutesQuestions(rows,random,"medium"));
});

test("close duels are chosen by relative difference and missing times never imply a loss",()=>{
  const data=[1,2,3,6,9,50,51,52,53,54,55,56].map((n,i)=>({id:i,count:n,ms:n*60000}));
  const gap=({options:[a,b]})=>Math.abs(a.count-b.count)/Math.max(a.count,b.count);
  const easy=games.duels(data,"count",()=>0.4,"easy");
  const impossible=games.duels(data,"count",()=>0.4,"impossible");
  assert.ok(Math.max(...impossible.map(gap))<Math.min(...easy.map(gap)));
  const limited=data.slice(0,3);
  limited[1].unknown=1;
  assert.equal(games.duels(limited,"ms").length,1);
  assert.equal(games.duels(limited,"count").length,3);
  assert.equal(games.chainQuestions(limited,"ms").length,0);
  assert.equal(games.chainQuestions(limited,"count").length,2);
  const at=+new Date(2026,11,12,12);
  assert.equal(games.minutesQuestions([[at,300000],[at+1000,0,"","","","","",0,"",1,2]]).length,0);
});
