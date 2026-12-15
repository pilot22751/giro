"use strict";

function preloadGameImage(url) {
  if (!url) return Promise.resolve(false);
  return new Promise(resolve=>{
    const image=new Image();
    const finish=loaded=>{ clearTimeout(timeout);resolve(loaded); };
    const timeout=setTimeout(()=>finish(false),3500);
    image.onload=()=>finish(true);
    image.onerror=()=>finish(false);
    image.src=url;
  });
}

async function coverQuestions(albums,stillStarting) {
  const seen=new Set();
  const distinct=albums.slice(0,60).filter(album=>{
    const id=key(album.name);
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
  if (distinct.length<3) return [];
  const candidates=GiroGames.shuffle(distinct.slice(0,15)).map(album=>({album,id:artRequest("albums",album.name,album.entry)}));
  const known=candidates.filter(candidate=>artUrl(artInfo(candidate.id).photo));
  const questions=[];
  async function add({album,id},resolveMissing=false) {
    const art=resolveMissing ? await requestArt(id) : artInfo(id);
    if (!stillStarting() || !await preloadGameImage(artUrl(art.photo)) || !stillStarting() || questions.length>=5) return;
    const options=GiroGames.shuffle([album,...GiroGames.shuffle(distinct.filter(other=>other!==album)).slice(0,3)]);
    questions.push({album,art,options,answer:options.indexOf(album)});
  }
  await Promise.all(known.slice(0,8).map(candidate=>add(candidate)));
  if (questions.length<3 && native && artworkEnabled() && stillStarting()) {
    const missing=candidates.filter(candidate=>!known.includes(candidate)).slice(0,6);
    let listening=true;
    await new Promise(resolve=>{
      const timer=setTimeout(()=>{ listening=false;resolve(); },8500);
      (async()=>{
        for (const candidate of missing) {
          if (!listening || !stillStarting() || questions.length>=5) break;
          await add(candidate,true);
        }
      })().finally(()=>{ listening=false;clearTimeout(timer);resolve(); });
    });
  }
  return questions.slice(0,5);
}

function optionRound(round,question,body,choices,feedback) {
  const answered=round.selected!==null;
  return body+`<div class="quiz-options">${choices.map((option,i)=>{
    const style=answered ? i===question.answer ? "correct" : i===round.selected ? "wrong" : "" : "";
    return button(option,null,"games:answer",`quiz-choice ${style}`,i,answered);
  }).join("")}</div>${answered?`<p class="quiz-note" role="status"><strong>${round.selected===question.answer?"Acertou!":"Resposta"}</strong> ${feedback}</p>`:""}`;
}

function coverRound(round,question) {
  const url=artUrl(question.art.photo);
  const image=`<figure class="cover-prompt"><img src="${esc(url)}" alt="Capa do álbum em jogo" decoding="async"></figure>`;
  const credit=round.selected===null ? "" : artworkCredit(question.art);
  const names=question.options.map(album=>`${album.name} · ${album.sub}`);
  return optionRound(round,question,image,names,esc(`${question.album.name} · ${question.album.sub}. `+
    `${plural(question.album.count,"reprodução","reproduções")} no período.`))+credit;
}

function sessionRound(round,question) {
  const played=playingCard(question.before,"tracks");
  const message=`<div class="session-prompt">${played}<p><time>${esc(fullDay.format(question.at))} · ${esc(clock.format(question.at))}</time></p></div>`;
  const names=question.options.map(track=>`${track.name} · ${track.sub}`);
  const next=question.options[question.answer];
  return optionRound(round,question,message,names,
    esc(`O registro seguinte foi ${next.name} · ${next.sub}, às ${clock.format(question.after)}.`));
}

function estimateRound(round,question) {
  const answered=round.selected!==null;
  const estimate=answered ? round.selected : round.estimate ?? 0;
  const feedback=answered ? `<p class="quiz-note" role="status"><strong>${round.estimateCorrect?"Acertou!":"Palpite registrado."}</strong>
    Você ouviu ${count.format(question.minutes)} min. Seu palpite foi ${count.format(estimate)} min. A margem dessa rodada era de ${question.tolerance} min.</p>` : "";
  return `<div class="estimate-prompt"><p><strong>${capital(fullDay.format(question.at))}</strong><br>
      ${plural(question.plays,"reprodução registrada","reproduções registradas")}</p></div>`+
    (answered ? feedback : `<div class="estimate-field"><label for="game-estimate">Seu palpite em minutos</label>
      <output id="game-estimate-value" for="game-estimate">${count.format(estimate)} min</output>
      <input id="game-estimate" type="range" min="0" max="${question.max}" value="${estimate}" step="1">
      <div><span>0 min</span><span>${count.format(question.max)} min</span></div></div>
      ${button("Confirmar palpite","check","games:estimate")}`);
}

function timelineRound(round) {
  return `<div class="timeline-game"><p>Selecione do registro mais antigo para o mais recente.</p>
    <ol class="timeline-order">${round.order.map(i=>`<li>${playingCard(round.timeline[i].item,round.mode)}</li>`).join("")}</ol>
    <div class="timeline-picks">${round.timeline.map(({item},i)=>round.order.includes(i)?"":
      `<button type="button" class="timeline-choice" data-act="games:sequence" data-v="${i}">${playingCard(item,round.mode)}</button>`).join("")}</div>
    <div class="actions">${button("Confirmar ordem","check","games:confirmOrder","primary","",round.order.length!==round.timeline.length)}
      ${button("Desfazer última escolha","left","games:undo","secondary","",!round.order.length)}</div></div>`;
}

function timelineResult(round) {
  const ordered=round.timeline.slice().sort((a,b)=>a.at-b.at);
  return `<h2>Ordem do seu histórico</h2><ol class="blind-slots">${ordered.map((entry,i)=>{
    const actual=round.order.indexOf(round.timeline.indexOf(entry))+1;
    return `<li><span class="slot-number">${i+1}</span>${playingCard(entry.item,round.mode)}
      <small class="${i+1===actual?"correct-value":""}">${esc(fullDay.format(entry.at))} · Sua posição ${actual}ª</small></li>`;
  }).join("")}</ol>`;
}

function memoryRound(round) {
  const {cards,flips,matched,attempts}=round.memory;
  const mismatch=flips.length===2;
  return `<p aria-live="polite">${plural(attempts,"tentativa","tentativas")}${mismatch?" · Essas cartas não formam par.":""}</p>
    <div class="memory-board">${cards.map((item,i)=>{
      const paired=matched.has(item.id),open=paired || flips.includes(i);
      const label=`Carta ${i+1}${open?` · ${item.name}${item.sub?` · ${item.sub}`:""}${paired?" · Par encontrado":""}`:" · Virada"}`;
      return `<button type="button" class="memory-tile ${open?"open":""} ${paired?"paired":""}"
        aria-label="${esc(label)}" data-act="games:flip" data-v="${i}" ${open || mismatch?"disabled":""}>
        ${open?`${cover(item.name,round.mode,item.entry,"memory-face")}<strong>${esc(item.name)}</strong>${item.sub?`<small>${esc(item.sub)}</small>`:""}`:
          `${icon("logo")}<span>${i+1}</span>`}</button>`;
    }).join("")}</div>
    ${mismatch ? button("Virar cartas","refresh","games:hide","primary") : ""}`;
}

document.addEventListener("input",event=>{
  if (event.target.id!=="game-estimate" || activeGame?.type!=="minutes") return;
  activeGame.estimate=Number(event.target.value);
  document.getElementById("game-estimate-value").textContent=`${count.format(activeGame.estimate)} min`;
});
