"use strict";

const gameKinds={artists:"Artistas",tracks:"Faixas",albums:"Álbuns",mixed:"Misturado",habits:"Hábitos"};
const gameModes={
  secret:{name:"Artista secreto",icon:"search",text:"Decifre o título e descubra o artista. Quantas pistas você vai usar?",
    rules:"Descubra quem canta a faixa. Na primeira partida do dia, um acerto sem pistas dá 2 XP extras. Com uma pista, dá 1 XP extra."},
  chain:{name:"Mais ou menos",icon:"heart",text:"Acerte uma sequência de palpites antes que acabem as vidas.",
    rules:"Compare o segundo item com o primeiro. O valor revelado vira a referência seguinte. Cada erro custa uma vida. A partida termina quando as vidas acabam ou ao concluir até 12 palpites."},
  blind:{name:"Blind Ranking",icon:"layers",text:"Posicione cinco cartas sem saber qual vem depois.",
    rules:"Escolha um lugar entre 1 e 5 para cada carta. A posição fica bloqueada quando a próxima carta aparece."},
  quiz:{name:"Quiz musical",icon:"spark",text:"Responda perguntas sobre as músicas e os hábitos que você conhece melhor.",
    rules:"Responda até dez perguntas sobre o recorte escolhido e veja a explicação após cada resposta."},
  duel:{name:"Duelo de escutas",icon:"bars",text:"Qual nome você ouviu mais? Resolva cinco confrontos.",
    rules:"Escolha o nome com mais reproduções ou tempo ouvido. Se houver poucos confrontos sem empate, a partida será mais curta."},
  covers:{name:"Reconheça a capa",icon:"disc",text:"Identifique os álbuns do seu histórico pela arte original.",
    rules:"Escolha o álbum que combina com a capa exibida. As perguntas usam capas que o Giro consegue carregar."},
  timeline:{name:"Linha do tempo",icon:"calendar",text:"Relembre a ordem em que descobriu seus favoritos.",
    rules:"Organize cartas pela primeira escuta registrada de cada item. As cartas vêm do período escolhido e as datas são conferidas no histórico inteiro."},
  session:{name:"Qual veio depois?",icon:"repeat",text:"Relembre a faixa seguinte de uma sessão real.",
    rules:"Veja uma faixa, a data e o horário. Escolha qual entrou em seguida no histórico. As duas faixas têm registros separados por até 20 minutos."},
  memory:{name:"Memória musical",icon:"grid",text:"Vire as cartas e encontre os pares do seu repertório.",
    rules:"Vire duas cartas por vez. Acerte um par antes de errar com uma dessas cartas para somar um acerto."},
  minutes:{name:"Palpite de minutos",icon:"time",text:"Estime quanto tempo você ouviu música num dia.",
    rules:"Use a data e o número de reproduções como pistas. Cada palpite dentro da margem de erro ganha um ponto."}
};
const gameGroups=[
  {name:"Novos desafios",types:["secret","chain"]},
  {name:"Rankings e hábitos",types:["blind","duel","timeline","minutes"]},
  {name:"Memória e repertório",types:["covers","memory","session","quiz"]}
];
const gameTitles={secret:"De quem é a faixa?",chain:"Mais ou menos?",blind:"Escolha uma posição",quiz:"Quiz musical",duel:"Qual ficou à frente?",covers:"De qual álbum é a capa?",
  timeline:"Monte a ordem",session:"Qual faixa tocou em seguida?",memory:"Encontre os pares",minutes:"Quantos minutos você ouviu?"};
const goalPeriods={day:"Hoje",week:"Esta semana",month:"Este mês"};
let gameView="lobby";
let gameMode="artists";
let gameStyle="scored";
let gameMetric="count";
let quizMode="mixed";
let memorySize=4;
const gameLevels=new Map();
const selectedLevel=()=>{
  if (!gameLevels.has(gameView)) {
    let stored;
    try { stored=localStorage.getItem("giro-level-"+gameView); } catch {}
    gameLevels.set(gameView,Object.prototype.hasOwnProperty.call(GiroGames.difficulties,stored)?stored:"medium");
  }
  return gameLevels.get(gameView);
};

function difficultySelector(type) {
  if (type==="blind") return "";
  const level=selectedLevel(), difficulty=GiroGames.difficulties[level];
  const {choices,lives,hints,letters,pairs,dates,margin,minError,zoom}=difficulty;
  const options="Até "+choices+" alternativas por pergunta.";
  const details={
    secret:(letters===2?"Até duas letras por palavra. ":"Iniciais da faixa. ")+
      (hints?plural(hints,"pista disponível","pistas disponíveis"):"Sem pistas")+" · Até "+choices+" artistas.",
    chain:plural(lives,"vida","vidas")+" para chegar ao fim da sequência.",
    quiz:options,
    session:options,
    covers:(zoom===1?"Capa inteira. ":"Recorte ampliado "+String(zoom).replace(".",",")+"×. ")+options,
    memory:level==="medium"?"Escolha 4 ou 6 pares.":pairs+" pares · "+(pairs*2)+" cartas.",
    timeline:"Ordene até "+dates+" cartas de datas diferentes.",
    minutes:margin?"Margem de "+margin+"%, com tolerância mínima de "+minError+" min.":"Acerte o minuto exato, sem margem de erro.",
    duel:{easy:"Confrontos com diferenças grandes.",medium:"Confrontos variados.",hard:"Confrontos com valores próximos.",
      impossible:"Os cinco confrontos mais equilibrados da seleção."}[level]
  };
  return `<fieldset class="game-difficulty"><legend>Dificuldade</legend>
    <div class="difficulty-picks">${Object.entries(GiroGames.difficulties).map(([id,entry])=>
      chip(entry.name,"games:difficulty",id,id===level)).join("")}</div>
    <small aria-live="polite">${details[type]}</small></fieldset>`;
}
let activeGame=null;
let gamePreparing=null;
let gameGeneration=0;

// ListenBrainz can add rows while a round is open. Its questions and answers
// belong to the original snapshot, so only a user-initiated reset cancels it.
function invalidateGame() {
  gameGeneration++;
  activeGame=null;
  gamePreparing=null;
  gameView="lobby";
}

function scoreStorage() {
  return isDemo() ? "giro-games-demo-v1" : "giro-games-v1";
}

function scoreData() {
  try { return GiroGames.read(JSON.parse(localStorage.getItem(scoreStorage()))); }
  catch (_error) { return GiroGames.read(null); }
}

function gameStamp() {
  return scoreStorage()+"/"+gameGeneration;
}

function recoverGame() {
  if (activeGame && activeGame.stamp!==gameStamp()) activeGame=null;
}

function gameLobby() {
  const score=scoreData();
  const level=1+Math.floor(score.xp/150);
  const earned=score.xp%150;
  const current=GiroGames.progress(score,now());
  const wins=GiroGames.achievements(score);
  const streak=GiroGames.streak(score,now());
  return `<section class="games-hero">
    <div><span class="eyebrow">Seu progresso</span><h2>Nível ${level}</h2>
      <p>${count.format(score.xp)} XP · ${plural(wins.filter(item=>item.unlocked).length,"conquista","conquistas")}${streak?` · ${plural(streak,"dia seguido","dias seguidos")}`:""}</p></div>
    <div class="xp-meter"><progress max="150" value="${earned}" aria-label="Progresso para o próximo nível"></progress><small>${earned} de 150 XP para o próximo nível</small></div>
    <div class="actions">${button("Desafios","calendar","games:jump","secondary small","game-missions")}
      ${button("Conquistas","spark","games:jump","secondary small","game-achievements")}</div>
    ${isDemo() ? '<p class="studio-method">As recompensas da demonstração ficam separadas do seu histórico.</p>' : ""}
    </section>`+
    (activeGame && !activeGame.result ? `<section class="panel"><div class="panel-head"><div><h2>Partida em andamento</h2>
      <p>${gameModes[activeGame.type].name}${levelSuffix(activeGame)} · ${esc(activeGame.label)}</p></div>${button("Retomar","arrow","games:resume","primary small")}</div></section>` : "")+
    Bonus.menu()+gameGroups.map(group=>`<section class="game-group"><h2>${group.name}</h2><div class="game-modes ${group.types.length===2?"arcade-featured":""}">${group.types.map(type=>{
      const {name,icon:mark,text}=gameModes[type];
      return `<article class="game-mode game-mode-${type}"><span class="tile-icon">${icon(mark)}</span>
        <h3>${name}</h3><p>${text}${type==="chain"&&score.bestChain?`<small class="arcade-record">Recorde · ${score.bestChain} em sequência</small>`:""}</p>${button("Escolher modo","right","games:setup","secondary small",type)}</article>`;
    }).join("")}</div></section>`).join("")+
    studioPanel("Desafios","Ganhe XP ao concluir metas de cada período.",
      `<div class="mission-board" id="game-missions" tabindex="-1">${Object.entries(goalPeriods).map(([period,label])=>`<div class="mission-group"><h3>${label}</h3>
      ${current.filter(goal=>goal.period===period).map(goal=>`<article class="mission ${goal.claimed?"done":""}">
      <div><strong>${goal.title}</strong><p>${goal.detail}</p></div><span>${goal.claimed?"Concluído":`+${goal.xp} XP`}</span>
      <progress value="${goal.value}" max="${goal.goal}" aria-label="${goal.title}"></progress><small>${goal.value}/${goal.goal}</small></article>`).join("")}</div>`).join("")}</div>`)+
    studioPanel("Conquistas","O que você já desbloqueou com o seu histórico.",
      `<div class="achievement-grid" id="game-achievements" tabindex="-1">${wins.map(item=>`<article class="achievement ${item.unlocked?"unlocked":""}">
      <span class="tile-icon">${icon(item.unlocked?"check":"spark")}</span><div><strong>${item.title}</strong><p>${item.detail}</p>
      <small>${item.unlocked?"Desbloqueada":`${item.value}/${item.goal}`}</small></div></article>`).join("")}</div>`);
}

function gameSetup() {
  const type=gameView;
  const kindButtons=type==="quiz" || ["blind","duel","timeline","memory","chain"].includes(type) ?
    Object.entries(gameKinds).filter(([kind])=>type==="quiz" || GiroGames.modes.includes(kind))
      .map(([kind,label])=>chip(label,"games:mode",kind,(type==="quiz"?quizMode:gameMode)===kind)).join("") : "";
  const preparing=gamePreparing?.selection===gameSelection();
  return studioPanel(gameModes[type].name,spanLabel(),
    `<div class="game-setup"><p>${gameModes[type].rules}</p>${difficultySelector(type)}${kindButtons?`<div class="chips" aria-label="Categoria do jogo">${kindButtons}</div>`:""}
    ${type==="blind" ? `<div class="chips" aria-label="Como classificar">
      ${chip("Adivinhar meu top","games:style","scored",gameStyle==="scored")}${chip("Por preferência","games:style","free",gameStyle==="free")}</div>`
    : type==="duel" || type==="chain" ? `<div class="chips" aria-label="Métrica do duelo">
      ${chip("Reproduções","games:metric","count",gameMetric==="count")}${chip("Minutos","games:metric","ms",gameMetric==="ms")}</div>`
    : type==="memory" && selectedLevel()==="medium" ? `<div class="chips" aria-label="Tamanho do tabuleiro">
      ${chip("8 cartas","games:size","4",memorySize===4)}${chip("12 cartas","games:size","6",memorySize===6)}</div>` : ""}
    ${type==="chain" || type==="duel" ? `<small>${gameMetric==="ms" && type==="chain" ? "Os tempos são comparados em segundos inteiros." : "Apenas comparações sem empate entram no jogo."}</small>` : ""}
    ${model.unknown && (type==="minutes" || type==="quiz" || gameMetric==="ms" && ["duel","chain"].includes(type)) ?
      "<small>Para manter o jogo justo, o Giro ignora comparações de tempo com durações ausentes.</small>" : ""}
    <div class="actions">${button(preparing?"Preparando…":"Iniciar partida","spark","games:start","primary","",preparing)}
      ${button("Todos os jogos","left","games:lobby","secondary")}</div></div>`);
}

function quizQuestions(level) {
  const stats=GiroAnalytics.summarize(rows);
  const basics=GiroAnalytics.quiz(model,stats,Math.random,GiroGames.difficulties[level].choices).map(q=>({...q,category:"habits"}));
  const extra=GiroGames.extraQuestions(model,Math.random,level);
  if (quizMode==="habits") return GiroGames.shuffle(basics).slice(0,10);
  if (quizMode!=="mixed") return GiroGames.shuffle(extra.filter(q=>q.category===quizMode)).slice(0,10);
  const selected=[...GiroGames.shuffle(basics).slice(0,3),...GiroGames.modes.flatMap(kind=>
    GiroGames.shuffle(extra.filter(q=>q.category===kind)).slice(0,2))];
  const rest=[...basics,...extra].filter(question=>!selected.includes(question));
  return GiroGames.shuffle([...selected,...GiroGames.shuffle(rest).slice(0,10-selected.length)]);
}

async function startGame() {
  if (!model || !Object.prototype.hasOwnProperty.call(gameModes,gameView)) return;
  const selection=gameSelection();
  if (gamePreparing?.selection===selection) return;
  const type=gameView;
  const level=selectedLevel(), rules=GiroGames.difficulties[level];
  const source=model[gameMode] || [];
  const fixedMode={secret:"artists",covers:"albums",session:"tracks",minutes:"habits"};
  const round={id:Date.now().toString(36)+"-"+Math.random().toString(36).slice(2),type,
    mode:fixedMode[type] || (type==="quiz"?quizMode:gameMode),style:gameStyle,metric:gameMetric,
    level:type==="blind"?null:level,label:spanLabel(),stamp:gameStamp(), index:0,selected:null,correct:0,result:null,
    slots:Array(5).fill(null),cards:[],questions:[]};
  const fallback="Escolha um período maior ou com mais reproduções.";
  let unavailable="";
  if (type==="blind") {
    round.cards=GiroGames.deck(source);
    if (round.cards.length<5) unavailable="Este modo precisa de cinco itens diferentes. "+fallback;
  } else if (type==="memory") {
    const pairs=level==="medium" ? memorySize : rules.pairs;
    const cards=GiroGames.memoryDeck(source,pairs);
    round.memory={cards,flips:[],matched:new Set(),mistakes:new Set(),attempts:0};
    if (!cards.length) unavailable=`Este tabuleiro precisa de ${pairs} itens diferentes. `+fallback;
  } else if (type==="timeline" || type==="covers") {
    const marker={selection};
    const stillStarting=()=>gamePreparing===marker && gameSelection()===selection;
    gamePreparing=marker;
    render();
    try {
      if (type==="timeline") {
        const archive=await completeHistory();
        const itemId={artists:row=>key(row[3]),tracks:GiroAnalytics.trackKey,albums:row=>`${key(row[3])}\u0001${key(row[4])}`};
        round.timeline=GiroGames.timeline(source,archive.rows,itemId[round.mode],Math.random,level);
        round.order=[];
        if (!round.timeline.length) unavailable="As cartas precisam de primeiras escutas em pelo menos três dias diferentes. "+fallback;
      } else {
        round.questions=await coverQuestions(model.albums,stillStarting,rules.choices);
        if (!round.questions.length) unavailable="Este jogo precisa de pelo menos "+Math.min(3,rules.choices)+" títulos e uma capa disponível. Experimente outro período ou confira a busca de imagens na Biblioteca.";
      }
    } catch (_error) {
      unavailable="O Giro não conseguiu preparar a partida. Tente de novo.";
    }
    const valid=stillStarting();
    if (gamePreparing===marker) gamePreparing=null;
    if (!valid) {
      if (!gamePreparing && state.tab==="games") render();
      return;
    }
  } else {
    if (type==="secret") {
      round.questions=GiroGames.secretQuestions(model,Math.random,level);
      round.hints=round.unassisted=round.hintBonus=0;
      round.firstToday=!scoreData().events.some(event=>event.game==="secret" && event.day===GiroGames.day(now()));
      if (!round.questions.length) unavailable="Escolha um período com pelo menos "+Math.min(3,rules.choices)+" artistas e faixas com títulos únicos.";
    }
    if (type==="chain") {
      round.questions=GiroGames.chainQuestions(source,gameMetric);
      round.lives=rules.lives;
      round.chain=round.bestChain=0;
      if (!round.questions.length) unavailable="Escolha pelo menos três itens com valores diferentes ou mude a métrica.";
    }
    if (type==="quiz") round.questions=quizQuestions(level);
    if (type==="duel") round.questions=GiroGames.duels(source,gameMetric,Math.random,level);
    if (type==="session") round.questions=GiroGames.sessionQuestions(rows,model.tracks,GiroAnalytics.trackKey,Math.random,level);
    if (type==="minutes") round.questions=GiroGames.minutesQuestions(rows,Math.random,level);
    if (!round.questions.length && !unavailable) unavailable="O recorte atual ainda tem poucos registros para essa partida. "+fallback;
  }
  if (unavailable) {
    render();toast(unavailable);return;
  }
  activeGame=round;
  gameView="playing";
  render();
  window.scrollTo(0,0);
}

function gameSelection() {
  return [state.tab,state.period,+state.at,gameView,gameMode,selectedLevel(),gameStamp()].join("/");
}

function gameScreen() {
  recoverGame();
  if (gameView==="playing" && activeGame) return gameRound(activeGame);
  return welcome("Jogos","Seu repertório virou um jogo.")+periodBar()+
    (Object.prototype.hasOwnProperty.call(gameModes,gameView) ? gameSetup() : gameLobby());
}

function playingCard(item, kind) {
  return `<div class="playing-item">${cover(item.name,kind,item.entry,"playing-cover")}
    <div><strong>${esc(item.name)}</strong>${item.sub ? `<small>${esc(item.sub)}</small>` : ""}</div></div>`;
}

function levelSuffix(round) {
  return round.level ? " · "+GiroGames.difficulties[round.level].name : "";
}

function gameRound(round) {
  const total=round.type==="blind" ? 5 : round.timeline?.length || (round.memory?round.memory.cards.length/2:round.questions.length);
  const header=`<div class="game-top">${button("Área de jogos","left","games:lobby","secondary small")}<span class="data-label">${esc(round.label)}</span></div>`;
  if (round.result) return header+gameResult(round);
  const countNow=round.timeline ? round.order.length : round.memory ? round.memory.matched.size : round.index+1;
  const intro=`<div class="game-question-head"><div><span class="eyebrow">${gameModes[round.type].name} · ${gameKinds[round.mode]}${levelSuffix(round)}</span>
    <h1>${gameTitles[round.type]}</h1></div>
    <strong>${countNow}/${total}</strong></div>
    <progress class="game-progress" max="${total}" value="${countNow}" aria-label="Progresso da rodada"></progress>`;
  if (round.type==="blind") {
    const current=round.cards[round.index];
    return header+`<section class="game-round game-blind">${intro}${playingCard(current,round.mode)}
      <p>${round.style==="free" ? "Bloqueie a posição no seu ranking pessoal." : "Tente ordenar estas cinco cartas pelo número de reproduções."}</p>
      <ol class="blind-slots">${round.slots.map((item,index)=>`<li>
        <span class="slot-number">${index+1}</span>
        ${item ? playingCard(item,round.mode) : button("Colocar em "+(index+1),"check","games:place","secondary small",String(index))}
      </li>`).join("")}</ol></section>`;
  }
  if (round.type==="timeline" || round.type==="memory") {
    const body=round.type==="timeline" ? timelineRound(round) : memoryRound(round);
    return header+`<section class="game-round game-${round.type}">${intro}${body}</section>`;
  }
  const question=round.questions[round.index];
  const answered=round.selected!==null;
  let body;
  if (round.type==="secret") body=secretRound(round,question);
  else if (round.type==="chain") body=chainRound(round,question);
  else if (round.type==="quiz") {
    body=`<h2>${esc(question.prompt)}</h2><div class="quiz-options">${question.options.map((option,i)=>{
      const className=answered ? option===question.answer ? "correct" : round.selected===i ? "wrong" : "" : "";
      return button(option,null,"games:answer",`quiz-choice ${className}`,String(i),answered);
    }).join("")}</div>${answered ? `<p class="quiz-note" aria-live="polite"><strong>${question.options[round.selected]===question.answer?"Acertou!":esc(question.answer)}</strong> ${esc(question.note)}</p>` : ""}`;
  } else if (round.type==="duel") {
    const sameSecond=round.metric==="ms" && GiroGames.comparisonValue(question.options[0],"ms")===GiroGames.comparisonValue(question.options[1],"ms");
    body=`<p>${round.metric==="ms"?"Compare os minutos ouvidos.":"Compare o número de reproduções."}</p><div class="duel-options">
      ${question.options.map((item,i)=>`<button type="button" class="duel-card ${answered && i===question.answer?"correct":""} ${answered && i===round.selected && round.selected!==question.answer?"wrong":""}" data-act="games:answer" data-v="${i}" ${answered?"disabled":""}>
        ${playingCard(item,round.mode)}
        ${answered ? `<small>${esc(gameMetricLabel(item,round.metric,sameSecond))}</small>` : ""}
      </button>`).join("")}</div>${answered ? `<p aria-live="polite">${round.selected===question.answer?"Acertou!":esc(question.options[question.answer].name)+" ficou à frente."}</p>` : ""}`;
  } else if (round.type==="covers") body=coverRound(round,question);
  else if (round.type==="session") body=sessionRound(round,question);
  else body=estimateRound(round,question);
  return header+`<section class="game-round">${intro}${body}
    ${answered ? button(countNow===total || round.lives===0?"Ver resultado":"Próxima","arrow","games:next","primary") : ""}</section>`;
}

function finishGame(round,total) {
  const result=GiroGames.finish(scoreData(),{id:round.id,game:round.type,mode:round.mode,correct:round.correct,total,
    bestChain:round.bestChain,unassisted:round.unassisted,hintBonus:round.hintBonus},now());
  try { localStorage.setItem(scoreStorage(),JSON.stringify(result.state)); }
  catch (_error) { toast("Partida concluída. O armazenamento está indisponível para guardar o XP."); }
  round.result={...result,total};
}

function gameResult(round) {
  const {earned,goals,total}=round.result;
  const ordered=round.type==="blind" ? GiroGames.placements(round.cards,round.slots) : [];
  return `<section class="game-round game-result"><span class="eyebrow">${gameModes[round.type].name}${levelSuffix(round)}</span>
    <h1>Partida concluída</h1>
    <div class="game-result-score"><strong>${round.type==="blind" && round.style==="free" ? "Top 5" : `${round.correct}/${total}`}</strong><span>+${earned} XP</span></div>
    ${round.type==="chain" ? `<p class="arcade-result">${round.result.record?"Novo recorde! ":""}Melhor sequência · ${round.bestChain} · ${plural(round.lives,"vida restante","vidas restantes")}</p>`:""}
    ${round.type==="secret" ? `<p class="arcade-result">${plural(round.unassisted,"acerto sem pistas","acertos sem pistas")}${round.result.base && round.hintBonus?" · +"+round.hintBonus+" XP de bônus incluídos":""}</p>`:""}
    ${!earned ? '<p class="arcade-result">Você já ganhou o XP deste modo hoje. Continue jogando para cumprir desafios.</p>' : ""}
    ${round.memory ? `<p>${plural(total,"par encontrado","pares encontrados")} em ${plural(round.memory.attempts,"tentativa","tentativas")}.</p>` : ""}
    ${goals.length ? `<div class="unlock"><strong>Desafios concluídos</strong><ul>${goals.map(goal=>`<li>${goal.title} · +${goal.xp} XP</li>`).join("")}</ul></div>` : ""}
    ${ordered.length ? `<ol class="blind-slots">${ordered.map(line=>`<li><span class="slot-number">${line.place}</span>${playingCard(line.item,round.mode)}
      ${round.style==="scored" ? `<small class="${line.correct?"correct-value":""}">${count.format(line.item.count)} escutas · ${line.correct?"Posição certa":`Top ${line.min===line.max?line.min:`${line.min}–${line.max}`}`}</small>` : ""}</li>`).join("")}</ol>` : ""}
    ${round.timeline?timelineResult(round):""}<div class="actions">${button("Jogar de novo","repeat","games:again")}${button("Compartilhar","upload","games:share","secondary")}</div></section>`;
}

async function gameAction(action,value) {
  recoverGame();
  const round=activeGame;
  switch(action) {
    case "lobby":gamePreparing=null;gameView="lobby";break;
    case "jump": {
      const target=document.getElementById(value);
      target?.closest(".studio-panel")?.scrollIntoView({block:"start"});
      target?.focus({preventScroll:true});
      return;
    }
    case "setup":
      if (!Object.prototype.hasOwnProperty.call(gameModes,value)) return;
      if (round && !round.result) {
        modal("Partida em andamento","<p>Começar outro jogo vai substituir a rodada atual.</p>",
          button("Continuar rodada","arrow","games:resume","secondary small")+button("Escolher outro jogo","right","games:discard","primary small",value));
        return;
      }
      gameView=value;break;
    case "discard":activeGame=null;gameView=value;dialog.close();break;
    case "resume":if (!round) return;dialog.close();gameView="playing";break;
    case "mode":if (gameView==="quiz") quizMode=value; else gameMode=value;break;
    case "style":gameStyle=value;break;
    case "metric":gameMetric=value;break;
    case "difficulty":
      if (gameView==="blind" || !Object.prototype.hasOwnProperty.call(GiroGames.difficulties,value) || selectedLevel()===value) return;
      gamePreparing=null;
      gameLevels.set(gameView,value);
      try { localStorage.setItem("giro-level-"+gameView,value); } catch {}
      break;
    case "size":memorySize=Number(value);break;
    case "start":await startGame();return;
    case "again":if (!round) return;gameView=round.type;activeGame=null;break;
    case "place": {
      const slot=Number(value);
      if (!round || round.type!=="blind" || round.result || !Number.isInteger(slot) || slot<0 || slot>4 || round.slots[slot]) return;
      round.slots[slot]=round.cards[round.index++];
      if (round.index===5) {
        round.correct=round.style==="free"?0:GiroGames.placements(round.cards,round.slots).filter(item=>item.correct).length;
        finishGame(round,5);
      }
      break;
    }
    case "sequence": {
      const i=Number(value);
      if (!round?.timeline?.[i] || round.result || round.order.includes(i)) return;
      round.order.push(i);
      break;
    }
    case "undo":
      if (!round?.timeline || round.result) return;
      round.order.pop();break;
    case "confirmOrder": {
      if (!round?.timeline || round.result || round.order.length!==round.timeline.length) return;
      const sorted=round.timeline.slice().sort((a,b)=>a.at-b.at);
      round.correct=round.order.reduce((points,position,i)=>points+Number(sorted[i]===round.timeline[position]),0);
      finishGame(round,sorted.length);
      break;
    }
    case "flip": {
      const i=Number(value);
      const board=round?.memory;
      const item=board?.cards[i];
      if (!item || round.result || board.flips.length===2 || board.flips.includes(i) || board.matched.has(item.id)) return;
      board.flips.push(i);
      if (board.flips.length<2) break;
      board.attempts++;
      const first=board.cards[board.flips[0]];
      if (first.id!==item.id) {
        board.mistakes.add(first.id);
        board.mistakes.add(item.id);
        break;
      }
      if (!board.mistakes.has(item.id)) round.correct++;
      board.matched.add(item.id);
      board.flips=[];
      if (board.matched.size===board.cards.length/2) finishGame(round,board.matched.size);
      break;
    }
    case "hide":
      if (!round?.memory || round.memory.flips.length!==2 || round.result) return;
      round.memory.flips=[];break;
    case "hint":
      if (round?.type!=="secret" || round.result || round.selected!==null || round.hints>=GiroGames.difficulties[round.level].hints) return;
      round.hints++;break;
    case "answer":
      if (!round || !GiroGames.recordGuess(round,Number(value))) return;
      break;
    case "estimate": {
      if (round?.type!=="minutes" || round.selected!==null || round.result) return;
      const question=round.questions[round.index];
      const input=document.getElementById("game-exact");
      if (input && !input.reportValidity()) return;
      round.selected=input ? input.valueAsNumber : round.estimate ?? 0;
      round.estimateCorrect=Math.abs(question.minutes-round.selected)<=question.tolerance;
      if (round.estimateCorrect) round.correct++;
      break;
    }
    case "next":
      if (!round || round.selected===null || round.result) return;
      round.selected=null;
      round.estimate=null;
      if (round.type==="secret") round.hints=0;
      if (++round.index===round.questions.length || round.lives===0) finishGame(round,round.index);
      break;
    case "share":
      if (!round?.result) return;
      await shareGiroText(round.type==="blind" ?
        `Meu top 5 no Giro · ${gameKinds[round.mode]}\n${round.slots.map((item,i)=>`${i+1}. ${item.name}`).join("\n")}` :
        `${gameModes[round.type].name} no Giro${levelSuffix(round)} · ${round.correct}/${round.result.total} acertos`);
      return;
    default:return;
  }
  render();
  if (["next","lobby","setup","discard","again","resume","confirmOrder"].includes(action) || round?.result) window.scrollTo(0,0);
  if (action==="difficulty") main.querySelector('[data-act="games:difficulty"][data-v="'+value+'"]')?.focus({preventScroll:true});
  if (action==="hint") main.querySelector('[data-act="games:hint"], .secret-option')?.focus({preventScroll:true});
  if (action==="answer" || action==="estimate") main.querySelector('[data-act="games:next"]')?.focus();
  if (["place","next","lobby","setup","discard","again","resume","confirmOrder"].includes(action) || round?.result) {
    const title=main.querySelector("h1");
    if (title) { title.tabIndex=-1;title.focus({preventScroll:true}); }
  }
  if (action==="flip" || action==="hide") main.querySelector('.game-memory [data-act="games:hide"], .game-memory [data-act="games:flip"]:enabled')?.focus({preventScroll:true});
  if (action==="sequence" || action==="undo") main.querySelector('.timeline-choice, .timeline-game [data-act="games:confirmOrder"]:enabled')?.focus({preventScroll:true});
}
