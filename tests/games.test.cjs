const assert=require("node:assert/strict");
const {test}=require("node:test");
const games=require("../assets/games.js");

test("rankings accept tied positions and reject incorrect placements",()=>{
  const cards=[{count:4},{count:5},{count:2},{count:5},{count:1}];
  const results=games.placements(cards,[cards[3],cards[1],cards[4],cards[2],cards[0]]);
  assert.deepEqual(results.map(item=>item.correct),[true,true,false,true,false]);
  assert.deepEqual(results.map(item=>[item.min,item.max]),[[1,2],[1,2],[5,5],[4,4],[3,3]]);
});

test("a finished round only credits its XP once",()=>{
  const date=new Date(2026,11,15,12);
  const round={id:"a",game:"quiz",mode:"mixed",correct:5,total:5};
  const first=games.finish(null,round,date);
  assert.equal(first.earned,90);
  assert.deepEqual(first.goals.map(goal=>goal.id),["daily-play","daily-score"]);
  const repeated=games.finish(first.state,round,date);
  assert.equal(repeated.earned,0);
  assert.equal(repeated.state.xp,90);
  assert.equal(repeated.state.rounds,1);
  const again=games.finish(repeated.state,{...round,id:"b"},date);
  assert.equal(again.earned,0);
});

test("challenge progress changes at local calendar boundaries",()=>{
  const sunday=new Date(2026,11,13,23,59);
  const monday=new Date(2026,11,14,0,1);
  const first=games.finish(null,{id:"a",game:"blind",mode:"artists",correct:1,total:5},sunday);
  assert.deepEqual(games.periodKeys(sunday),{day:"2026-12-13",week:"2026-12-07",month:"2026-12-01"});
  assert.equal(games.progress(first.state,monday).find(goal=>goal.id==="weekly-days").value,0);
  assert.equal(games.progress(first.state,monday).find(goal=>goal.id==="monthly-rounds").value,1);
});

test("duels skip ties for the selected scoring metric",()=>{
  const contests=games.duels([{id:"a",count:1,ms:5},{id:"b",count:1,ms:3}], "count");
  assert.equal(contests.length,0);
  assert.equal(games.duels([{id:"a",count:1,ms:5},{id:"b",count:1,ms:3}], "ms").length,1);
});

test("chronology uses the earliest event and samples distinct calendar dates",()=>{
  const at=day=>+new Date(2026,11,day,12);
  const items=["a","b","c","d","e"].map(id=>({id}));
  const rows=[[at(20),"a"],[at(10),"c"],[at(7),"b"],[at(4),"a"],[at(10),"d"],[at(9),"e"]];
  const cards=games.timeline(items,rows,row=>row[1],()=>0.9);
  assert.equal(cards.length,4);
  assert.equal(cards.find(card=>card.item.id==="a").at,at(4));
  assert.equal(new Set(cards.map(card=>card.at)).size,4);
  assert.equal(games.timeline(items,rows.slice(0,2),row=>row[1]).length,0);
});

test("sessions skip ambiguous timestamps and only use adjacent logs in a session",()=>{
  const at=(hour,minute)=>+new Date(2026,11,1,hour,minute);
  const rows=[[at(20,0),"a"],[at(20,8),"b"],[at(20,8),"c"],[at(21,0),"d"],
    [at(21,5),"a"],[at(23,30),"e"]];
  const tracks=["a","b","c","d","e"].map(id=>({id}));
  const questions=games.sessionQuestions(rows.slice().reverse(),tracks,row=>row[1],()=>0.5);
  assert.equal(questions.length,1);
  assert.equal(questions[0].before.id,"d");
  assert.equal(questions[0].options[questions[0].answer].id,"a");
  assert.equal(questions[0].after,at(21,5));
});

test("minute estimates sum a local day and memory hands contain two copies",()=>{
  const dec=(day,hour)=>+new Date(2026,11,day,hour);
  const question=games.minutesQuestions([[dec(1,23),600001],[dec(1,21),181001],[dec(2,0),60000]])[0];
  assert.equal(question.minutes,13);
  assert.equal(question.plays,2);
  assert.ok(question.max>question.minutes);
  const board=games.memoryDeck(["a","b","c","d","e"],4,()=>0.5);
  assert.equal(board.length,8);
  assert.equal(new Set(board).size,4);
  assert.ok([...new Set(board)].every(letter=>board.filter(item=>item===letter).length===2));
});

test("variety rewards distinct games and preserves prior completions",()=>{
  const date=new Date(2026,11,15,12);
  const prior=games.finish(null,{id:"a",game:"quiz",mode:"tracks",correct:2,total:5},date).state;
  delete prior.games;
  let current=games.read(prior);
  assert.deepEqual(current.games,["quiz"]);
  for (const [i,game] of ["quiz","blind","duel","covers","memory","session"].entries()) {
    current=games.finish(current,{id:`round-${i}`,game,mode:"albums",correct:2,total:5},date).state;
  }
  assert.ok(games.progress(current,date).find(goal=>goal.id==="weekly-games").claimed);
  assert.ok(games.progress(current,date).find(goal=>goal.id==="monthly-games").claimed);
  assert.ok(games.achievements(current).find(badge=>badge.id==="variedade").unlocked);
  assert.equal(games.streak(current,date),1);
  assert.equal(games.streak(current,new Date(2026,11,16,12)),1);
  assert.equal(games.streak(current,new Date(2026,11,17,12)),0);
});
