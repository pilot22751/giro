"use strict";

const GiroGames = (() => {
  const modes = ["artists","tracks","albums"];
  // Blind Ranking always uses the same five positions and has no difficulty.
  const difficulties={
    easy:      {name:"Fácil",     choices:2,lives:5,hints:2,letters:2,pairs:3,dates:3,margin:30,minError:3,zoom:1},
    medium:    {name:"Médio",     choices:4,lives:3,hints:2,letters:1,pairs:4,dates:5,margin:18,minError:2,zoom:1},
    hard:      {name:"Difícil",   choices:5,lives:2,hints:1,letters:1,pairs:7,dates:6,margin:8, minError:1,zoom:1.6},
    impossible:{name:"Impossível",choices:6,lives:1,hints:0,letters:1,pairs:8,dates:7,margin:0, minError:0,zoom:2.4}
  };
  const badges = [
    {id:"estreia", title:"Lado A", detail:"Conclua a primeira partida.", goal:1, stat:"rounds"},
    {id:"dez", title:"Faixa bônus", detail:"Conclua 10 partidas.", goal:10, stat:"rounds"},
    {id:"trio", title:"Três formatos", detail:"Termine o Blind Ranking de artistas, faixas e álbuns.", goal:3, stat:"modes"},
    {id:"afinado", title:"Ouvido afiado", detail:"Some 20 acertos nos jogos.", goal:20, stat:"correct"},
    {id:"perfeito", title:"Sem pular faixa", detail:"Acerte todas as respostas de uma rodada com ao menos 5 perguntas.", goal:1, stat:"perfect"},
    {id:"sem-ajuda", title:"De primeira", detail:"Descubra cinco artistas sem pedir pistas no Artista secreto.", goal:5, stat:"unassisted"},
    {id:"sequencia", title:"No embalo", detail:"Acerte seis palpites seguidos em Mais ou menos.", goal:6, stat:"bestChain"},
    {id:"variedade", title:"Set completo", detail:"Conclua seis jogos diferentes.", goal:6, stat:"games"}
  ];
  const challenges = [
    {id:"daily-play",period:"day",title:"Giro do dia",detail:"Conclua uma partida.",goal:1,stat:"rounds",xp:25},
    {id:"daily-score",period:"day",title:"Três no alvo",detail:"Some 3 acertos hoje.",goal:3,stat:"correct",xp:35},
    {id:"weekly-days",period:"week",title:"Volta ao palco",detail:"Jogue em 3 dias diferentes nesta semana.",goal:3,stat:"days",xp:90},
    {id:"weekly-modes",period:"week",title:"Coleção em três atos",detail:"Conclua um Blind Ranking de cada categoria nesta semana.",goal:3,stat:"modes",xp:120},
    {id:"weekly-secret",period:"week",title:"Ouvido de detetive",detail:"Acerte três artistas sem pedir pistas nesta semana.",goal:3,stat:"unassisted",xp:65},
    {id:"weekly-games",period:"week",title:"Troca de faixa",detail:"Conclua 4 jogos diferentes nesta semana.",goal:4,stat:"games",xp:120},
    {id:"monthly-rounds",period:"month",title:"Temporada de jogos",detail:"Conclua 10 partidas neste mês.",goal:10,stat:"rounds",xp:200},
    {id:"monthly-score",period:"month",title:"25 no placar",detail:"Some 25 acertos neste mês.",goal:25,stat:"correct",xp:250},
    {id:"monthly-chain",period:"month",title:"Sem perder o ritmo",detail:"Acerte oito palpites seguidos em Mais ou menos.",goal:8,stat:"bestChain",xp:140},
    {id:"monthly-games",period:"month",title:"Festival do Giro",detail:"Conclua 6 jogos diferentes neste mês.",goal:6,stat:"games",xp:250}
  ];
  function shuffle(values, random=Math.random) {
    const list=values.slice();
    for (let i=list.length-1;i>0;i--) {
      const other=Math.floor(random()*(i+1));
      [list[i],list[other]]=[list[other],list[i]];
    }
    return list;
  }

  function day(date, offset=0) {
    const d=new Date(date.getFullYear(),date.getMonth(),date.getDate()+offset);
    return [d.getFullYear(),d.getMonth()+1,d.getDate()].map(n=>String(n).padStart(2,"0")).join("-");
  }
  function periodKeys(date) {
    return {day:day(date),week:day(date,-((date.getDay()+6)%7)),month:day(date,1-date.getDate())};
  }

  function read(value) {
    if (!value || value.version!==1 || !Array.isArray(value.events)) {
      return {version:1,xp:0,rounds:0,correct:0,perfect:0,unassisted:0,bestChain:0,modes:[],games:[],events:[],claimed:[]};
    }
    return {unassisted:0,bestChain:0,...value, events:value.events.slice(), modes:Array.isArray(value.modes)?value.modes.slice():[],
      games:Array.isArray(value.games)?value.games.slice():[...new Set(value.events.map(event=>event.game))],
      claimed:Array.isArray(value.claimed)?value.claimed.slice():[]};
  }
  function snapshot(events) {
    return {rounds:events.length,correct:events.reduce((sum,event)=>sum+event.correct,0),
      unassisted:events.reduce((sum,event)=>sum+(event.unassisted||0),0),
      bestChain:events.reduce((best,event)=>Math.max(best,event.bestChain||0),0),
      days:new Set(events.map(event=>event.day)).size,
      games:new Set(events.map(event=>event.game)).size,
      modes:new Set(events.filter(event=>event.game==="blind").map(event=>event.mode)).size};
  }

  function streak(value,date) {
    const days=new Set(read(value).events.map(event=>event.day));
    let offset=days.has(day(date))?0:-1;
    const end=offset;
    while (days.has(day(date,offset))) offset--;
    return end-offset;
  }

  function progress(value,date) {
    const state=read(value), keys=periodKeys(date);
    const periods=Object.fromEntries(Object.entries(keys).map(([period,start])=>[period,
      snapshot(state.events.filter(event=>event.day>=start && event.day<=keys.day))]));
    return challenges.map(goal=>{
      const stamp=goal.id+"/"+keys[goal.period];
      return {...goal,stamp,value:Math.min(goal.goal,periods[goal.period][goal.stat]),
        claimed:state.claimed.includes(stamp)};
    });
  }

  function finish(previous,round,date=new Date()) {
    const state=read(previous), today=day(date);
    if (state.events.some(event=>event.id===round.id)) return {state, earned:0, goals:[], duplicate:true};
    const first= !state.events.some(event=>event.game===round.game && event.mode===round.mode && event.day===today);
    const correct=Math.max(0,Math.min(round.total,round.correct));
    const unassisted=round.game==="secret" ? Math.min(correct,round.unassisted||0) : 0;
    const bestChain=round.game==="chain" ? Math.min(correct,round.bestChain||0) : 0;
    const bonus=round.game==="secret" ? Math.min(2*correct,round.hintBonus||0) : 0;
    const base=first ? 15+correct*3+bonus : 0;
    const record=bestChain>state.bestChain;
    state.bestChain=Math.max(state.bestChain,bestChain);
    state.unassisted+=unassisted;
    const cutoff=day(date,-120);
    state.events=state.events.filter(event=>event.day>=cutoff).concat({id:round.id, game:round.game,mode:round.mode,day:today,correct,unassisted,bestChain}).slice(-4000);
    state.claimed=state.claimed.filter(stamp=>stamp.slice(-10)>=cutoff);
    state.rounds++;
    state.correct+=correct;
    if (round.total>=5 && correct===round.total) state.perfect++;
    if (round.game==="blind" && modes.includes(round.mode) && !state.modes.includes(round.mode)) state.modes.push(round.mode);
    if (!state.games.includes(round.game)) state.games.push(round.game);
    const goals=progress(state,date).filter(goal=>goal.value===goal.goal && !goal.claimed);
    for (const goal of goals) state.claimed.push(goal.stamp);
    const earned=base+goals.reduce((sum,goal)=>sum+goal.xp,0);
    state.xp+=earned;
    return {state,earned,goals,record,base,duplicate:false};
  }

  function achievements(value) {
    const state=read(value);
    return badges.map(badge=>{
      const data=state[badge.stat];
      const current=Array.isArray(data)?data.length:data;
      return {...badge, value:Math.min(badge.goal,current), unlocked:current>=badge.goal};
    });
  }

  function deck(items, random=Math.random) {
    return shuffle(items.slice(0,30),random).slice(0,5);
  }

  function placements(cards,slots) {
    return slots.map((item,index)=>{
      const place=index+1;
      const min=1+cards.filter(other=>other.count>item.count).length;
      const max=cards.filter(other=>other.count>=item.count).length;
      return {item,place,min,max,correct:place>=min && place<=max};
    });
  }

  function duels(items, metric, random=Math.random, level="medium") {
    const pool=metric==="ms" ? items.filter(item=>!item.unknown) : items;
    const candidates=shuffle(pool.slice(0,18),random);
    const pairs=[];
    for (let i=0;i<candidates.length;i++) {
      for (let j=i+1;j<candidates.length;j++) {
        const left=candidates[i],right=candidates[j];
        if (left[metric]!==right[metric]) {
          pairs.push({options:[left,right], answer:left[metric]>right[metric]?0:1});
        }
      }
    }
    const shuffled=shuffle(pairs,random);
    if (level==="medium") return shuffled.slice(0,5);
    // Compare the relative gap so that a lead of 2 over 100 is harder than 2 over 3.
    const gap=pair=>{
      const [a,b]=pair.options.map(item=>item[metric]);
      return Math.abs(a-b)/Math.max(a,b);
    };
    shuffled.sort((a,b)=>level==="easy" ? gap(b)-gap(a) : gap(a)-gap(b));
    const limit=level==="impossible" ? 5 : Math.max(5,Math.ceil(shuffled.length/3));
    return shuffle(shuffled.slice(0,limit),random).slice(0,5);
  }

  // The question and both revealed values use the same precision. Hidden
  // fractions of a second cannot decide a game when users compare clocks.
  function comparisonValue(item,metric) {
    return metric==="ms" ? Math.floor(item.ms/1000) : item.count;
  }

  function chainQuestions(items,metric,random=Math.random) {
    const pool=shuffle(items.filter(item=>(metric!=="ms" || !item.unknown) && comparisonValue(item,metric)>0).slice(0,60),random);
    if (pool.length<3) return [];
    const rounds=[];
    let anchor=pool.shift();
    // Each reveal becomes the next reference. Avoid a dead end by taking
    // a frequent value first if nearly all remaining items tie.
    const frequencies=new Map();
    for (const item of [anchor,...pool]) {
      const value=comparisonValue(item,metric);
      frequencies.set(value,(frequencies.get(value)||0)+1);
    }
    const largest=Math.max(...frequencies.values());
    if (largest>=(pool.length+1)/2 && frequencies.get(comparisonValue(anchor,metric))!==largest) {
      const idx=pool.findIndex(item=>frequencies.get(comparisonValue(item,metric))===largest);
      [pool[idx],anchor]=[anchor,pool[idx]];
    }
    while (pool.length && rounds.length<12) {
      const a=comparisonValue(anchor,metric);
      frequencies.set(a,frequencies.get(a)-1);
      let index=-1;
      for (let i=0;i<pool.length;i++) {
        const b=comparisonValue(pool[i],metric);
        if (a===b) continue;
        if (index<0) index=i;
        if (frequencies.get(b)>=pool.length/2) { index=i;break; }
      }
      if (index<0) break;
      const next=pool.splice(index,1)[0];
      rounds.push({anchor,next,options:["Mais","Menos"],answer:comparisonValue(next,metric)>a?0:1});
      anchor=next;
    }
    return rounds.length>=2?rounds:[];
  }

  const folded=value=>value.normalize("NFKD").replace(/[\u0300-\u036f]/g,"").trim().toLowerCase();
  function secretQuestions(model,random=Math.random,level="medium") {
    const {choices,letters}=difficulties[level];
    // Avoid ambiguous titles across the entire selection, even when the
    // second recording is far below the candidate pool in the ranking.
    const owners=new Map(), artists=new Map();
    for (const artist of model.artists) {
      const name=folded(artist.name);
      artists.set(name,artists.has(name)?null:artist);
    }
    for (const track of model.tracks) {
      const id=folded(track.name);
      if (!owners.has(id)) owners.set(id,folded(track.sub));
      else if (owners.get(id)!==folded(track.sub)) owners.set(id,null);
    }
    const optionsPool=[...artists.values()].filter(Boolean).slice(0,60);
    if (optionsPool.length<Math.min(choices,3)) return [];
    const used=new Set(), questions=[];
    for (const track of shuffle(model.tracks.slice(0,150),random)) {
      const artist=artists.get(owners.get(folded(track.name)));
      if (!artist || used.has(artist.id)) continue;
      const options=shuffle([artist,...shuffle(optionsPool.filter(x=>x!==artist),random).slice(0,choices-1)],random);
      const mask=n=>track.name.replace(/\S+/gu,word=>Array.from(word).map((c,i)=>i<n?c:"•").join(""));
      const masked=letters>1 && mask(letters)!==track.name ? mask(letters) : mask(1);
      if (masked===track.name) continue;
      const album=track.entry?.[4];
      const lastClue=album && folded(album)!==folded(track.name) ? "Álbum · "+album :
        "Inicial do artista · "+Array.from(artist.name)[0].toLocaleUpperCase("pt-BR");
      questions.push({track,masked,lastClue,options,answer:options.indexOf(artist)});
      used.add(artist.id);
      if (questions.length===5) break;
    }
    return questions;
  }

  function recordGuess(round,index) {
    const question=round.questions[round.index];
    if (round.result || round.selected!==null || !Number.isInteger(index) || !question?.options ||
        index<0 || index>=question.options.length || round.lives===0) return false;
    round.selected=index;
    const hit=round.type==="quiz" ? question.options[index]===question.answer : index===question.answer;
    if (hit) round.correct++;
    if (round.type==="chain") {
      if (!hit) round.lives--;
      round.chain=hit ? round.chain+1 : 0;
      round.bestChain=Math.max(round.bestChain,round.chain);
    } else if (round.type==="secret" && hit) {
      round.hintBonus+=2-round.hints;
      if (!round.hints) round.unassisted++;
    }
    return true;
  }

  function timeline(items,data,idOf,random=Math.random,level="medium") {
    const first=new Map();
    const available=new Set(items.map(item=>item.id));
    for (const row of data) {
      const id=idOf(row);
      if (available.has(id) && (!first.has(id) || first.get(id)>row[0])) first.set(id,row[0]);
    }
    const dates=new Set();
    const picked=[];
    for (const item of shuffle(items,random)) {
      if (!first.has(item.id)) continue;
      const at=first.get(item.id);
      const date=day(new Date(at));
      if (dates.has(date)) continue;
      picked.push({item,at});
      dates.add(date);
      if (picked.length===difficulties[level].dates) break;
    }
    return picked.length>=3 ? picked : [];
  }

  function sessionQuestions(data,tracks,idOf,random=Math.random,level="medium") {
    const choices=difficulties[level].choices;
    if (tracks.length<Math.min(choices+1,4)) return [];
    const chronological=data.slice().sort((a,b)=>a[0]-b[0]);
    const items=new Map(tracks.map(item=>[item.id,item]));
    const candidates=[];
    let count=0;
    for (let i=1;i<chronological.length;i++) {
      const current=chronological[i-1], next=chronological[i];
      const gap=next[0]-current[0];
      if (gap<=0 || gap>20*60000 || chronological[i-2]?.[0]===current[0] || chronological[i+1]?.[0]===next[0]) continue;
      const a=idOf(current), b=idOf(next);
      if (a===b || !items.has(a) || !items.has(b)) continue;
      const index=count<180?count:Math.floor((count+1)*random());
      if (index<180) candidates[index]={current,next,a,b};
      count++;
    }
    const questions=[], used=new Set();
    for (const event of shuffle(candidates,random)) {
      if (used.has(event.a) || day(new Date(event.current[0]))!==day(new Date(event.next[0]))) continue;
      const right=items.get(event.b);
      const nearby=tracks.slice(0,80).filter(item=>item.id!==event.a && item.id!==event.b);
      const options=shuffle([right,...shuffle(nearby,random).slice(0,choices-1)],random);
      used.add(event.a);
      questions.push({options,answer:options.indexOf(right),before:items.get(event.a),at:event.current[0],after:event.next[0]});
      if (questions.length===5) break;
    }
    return questions;
  }

  function minutesQuestions(data,random=Math.random,level="medium") {
    const {margin,minError}=difficulties[level];
    const days=new Map();
    for (const row of data) {
      const [at,ms]=row;
      const id=day(new Date(at));
      if (!days.has(id)) days.set(id,{at,ms:0,plays:0});
      const total=days.get(id);
      total.ms+=ms;
      if (row[10]===2) total.unknown=true;
      total.plays++;
    }
    const candidates=[...days.values()].filter(item=>!item.unknown && item.ms>=3*60000);
    return shuffle(candidates,random).slice(0,5).map(({at,ms,plays})=>{
      const minutes=Math.round(ms/60000);
      return {at,plays,minutes,tolerance:Math.max(minError,Math.round(minutes*margin/100)),
        max:Math.max(30,15*Math.ceil(Math.max(minutes*1.35,plays*5)/15))};
    });
  }

  function memoryDeck(items,pairs,random=Math.random) {
    if (items.length<pairs) return [];
    const selected=shuffle(items.slice(0,35),random).slice(0,pairs);
    return shuffle([...selected,...selected],random);
  }

  function extraQuestions(model, random=Math.random, level="medium") {
    const choices=difficulties[level].choices;
    const questions=[];
    const pick=(category,prompt,answer,options,note)=>{
      const wrong=shuffle([...new Set(options)].filter(option=>option && option!==answer),random).slice(0,choices-1);
      if (wrong.length>=Math.min(choices-1,2)) questions.push({category,prompt,answer,options:shuffle([answer,...wrong],random),note});
    };
    const artists=model.artists.map(item=>item.name);
    const albums=model.albums.map(item=>item.name);
    const distinctTitle=new Map();
    for (const track of model.tracks) distinctTitle.set(track.name,(distinctTitle.get(track.name)||0)+1);

    for (const track of shuffle(model.tracks.slice(0,60),random).slice(0,20)) {
      if (distinctTitle.get(track.name)===1) {
        pick("tracks",`Quem aparece no seu histórico como artista de “${track.name}”?`,track.sub,artists,
          `Seu histórico registra ${track.count} ${track.count===1?"reprodução":"reproduções"} dessa faixa.`);
      }
    }
    const albumTitles=new Map();
    for (const album of model.albums) albumTitles.set(album.name,(albumTitles.get(album.name)||0)+1);
    for (const album of shuffle(model.albums.slice(0,30),random).slice(0,12)) {
      if (albumTitles.get(album.name)===1) {
        pick("albums",`Qual artista gravou “${album.name}” no seu histórico?`,album.sub,artists,
          `Esse álbum aparece com ${album.count} ${album.count===1?"reprodução":"reproduções"} no recorte.`);
      }
    }
    const oneAlbum=new Map();
    const duplicates=new Set();
    for (const album of model.albums) {
      if (oneAlbum.has(album.sub)) duplicates.add(album.sub);
      else oneAlbum.set(album.sub,album.name);
    }
    for (const item of model.artists.slice(0,15)) {
      const album=oneAlbum.get(item.name);
      if (album && !duplicates.has(item.name)) {
        pick("artists",`Qual desses álbuns de ${item.name} aparece no recorte?`,album,albums,"A resposta vem dos álbuns registrados nesse recorte.");
      }
    }
    return questions;
  }
  return {difficulties,day,periodKeys,read,progress,streak,finish,achievements,deck,placements,duels,timeline,sessionQuestions,
    minutesQuestions,memoryDeck,extraQuestions,shuffle,modes,chainQuestions,secretQuestions,comparisonValue,recordGuess};
})();
if (typeof module!=="undefined") module.exports=GiroGames;
