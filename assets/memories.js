"use strict";

let recapView="recap";
let archiveView="anniversary";
let anniversaryAt= new Date();
let memoryQuery;
let rediscoveryQuery;

function memoryStore(suffix) {
  return `giro-${suffix}-v1-${isDemo()?"demo":"history"}`;
}

function readMemory(suffix) {
  try {
    const data=JSON.parse(localStorage.getItem(memoryStore(suffix)));
    return Array.isArray(data)?data:[];
  } catch (_error) { return []; }
}

function writeMemory(suffix,value) {
  localStorage.setItem(memoryStore(suffix),JSON.stringify(value));
}

function selectMemoryTab(tab) {
  recapView=tab;
  if (state.tab!=="recap") chooseTab("recap");
  else render();
}

function prepareMemories() {
  if (state.tab!=="recap" || recapView!=="memory" || entityView()) return;
  if (archiveView==="rediscover") {
    const stamp=revision+"/"+isDemo();
    if (rediscoveryQuery?.stamp===stamp) return;
    const request={stamp,pending:true};
    rediscoveryQuery=request;
    completeHistory().then(archive=>{
      const recent=new Map(), oldest=new Map();
      const since=+daysLater(midnight(now()),-28);
      const distant=+daysLater(midnight(now()),-90);
      for (const row of archive.rows) {
        const id=GiroAnalytics.trackKey(row);
        if (!recent.has(id)) recent.set(id,row[0]);
        oldest.set(key(row[3]),row[0]);
      }
      request.returns=archive.model.tracks.filter(item=>recent.get(item.id)<distant).slice(0,10);
      request.debuts=archive.model.artists
        .filter(item=>oldest.get(item.id)>=since)
        .sort((a,b)=>oldest.get(b.id)-oldest.get(a.id)).slice(0,10);
    }).catch(()=>{request.error=true;}).finally(()=>{
      request.pending=false;
      if (state.tab==="recap" && recapView==="memory" && archiveView==="rediscover" && rediscoveryQuery===request && !entityView()) render();
    });
    return;
  }
  if (archiveView!=="anniversary") return;
  const date=midnight(anniversaryAt);
  const stamp=inputDate(date)+"/"+revision+"/"+isDemo();
  if (memoryQuery?.stamp===stamp) return;
  const request={stamp,pending:true,years:[]};
  memoryQuery=request;
  const oldest=isDemo() ? new Date(demoRows[demoRows.length-1][0]).getFullYear() : info.min ? new Date(info.min).getFullYear() : date.getFullYear();
  const dates=[];
  const year=date.getFullYear();
  for (let y=year-1;y>=oldest;y--) {
    const candidate=new Date(y,date.getMonth(),date.getDate());
    if (candidate.getMonth()===date.getMonth()) dates.push(candidate);
  }
  Promise.all(dates.map(async entry=>{
    const dayRows=await dataFor(+entry,+daysLater(entry,1));
    return {at:entry,model:makeModel(dayRows)};
  })).then(async results=>{
    request.years=results.filter(entry=>entry.model.total);
    if (!request.years.length) return;
    const history=await completeHistory().catch(()=>null);
    if (history) addAnniversaryMilestones(request.years,history.rows);
  })
    .catch(()=>{ request.error=true; })
    .finally(()=>{
      request.pending=false;
      if (state.tab==="recap" && recapView==="memory" && archiveView==="anniversary" && memoryQuery===request && !entityView()) render();
    });
}

function addAnniversaryMilestones(entries,history) {
  const totals=new Map();
  let index=history.length-1;
  const through=until=>{
    while (index>=0 && history[index][0]<until) {
      const artist=key(history[index--][3]);
      totals.set(artist,(totals.get(artist) || 0)+1);
    }
  };
  const position=id=>{
    const plays=totals.get(id);
    if (!plays) return 0;
    let rank=1;
    for (const other of totals.values()) if (other>plays) rank++;
    return rank;
  };
  for (const entry of entries.slice().reverse()) {
    const artist=entry.model.artists[0];
    through(+entry.at);
    const before=position(artist.id);
    through(+daysLater(entry.at,1));
    const after=position(artist.id);
    entry.milestone=before===0 ? `O seu primeiro registro de ${artist.name} foi nesse dia.` :
      after<before ? `${artist.name} subiu de #${before} para #${after} no seu ranking naquele dia.` :
      `Naquele dia, ${artist.name} ocupava o #${after} do seu ranking acumulado.`;
  }
}

function pictureTile(item,kind,detail="") {
  const index=listActions.push({type:"group",item,kind})-1;
  return `<button type="button" class="picture-tile" data-act="row" data-v="${index}">
    ${cover(item.name,kind,item.entry,"picture-art")}
    <strong>${esc(item.name)}</strong>
    <small>${esc(detail || item.sub || plural(item.count,"reprodução","reproduções"))}</small></button>`;
}

function photoShelf(title,items,kind,subtitle="") {
  if (!items.length) return "";
  return studioPanel(title,subtitle,`<div class="picture-shelf">${items.map(item=>pictureTile(item,kind)).join("")}</div>`);
}

function anniversaryContent() {
  const chooser=`<label class="field anniversary-date">Dia da memória<input id="anniversary-date" type="date" min="1970-01-01"
    max="${inputDate(now())}" value="${inputDate(anniversaryAt)}"></label>`;
  if (!memoryQuery || memoryQuery.stamp!==inputDate(midnight(anniversaryAt))+"/"+revision+"/"+isDemo() || memoryQuery.pending) return chooser+loading("Procurando lembranças…");
  if (memoryQuery.error) return chooser+empty("Não foi possível carregar as memórias","Escolha outra data ou tente novamente.","calendar",
    button("Tentar novamente","refresh","memory:retry","secondary small"));
  if (!memoryQuery.years.length) return chooser+empty("Sem escutas nesse aniversário","Escolha outro dia para buscar no seu histórico importado.","calendar");
  return chooser+`<div class="memory-shelf">${memoryQuery.years.map((entry,index)=>{
    const artist=entry.model.artists[0],track=entry.model.tracks[0];
    const ago=anniversaryAt.getFullYear()-entry.at.getFullYear();
    return `<article class="memory-card"><span class="eyebrow">${esc(fullDay.format(entry.at))}</span>
      <h2>Há ${plural(ago,"ano","anos")}</h2><div class="memory-portraits">
      ${artist ? pictureTile(artist,"artists","Artista mais ouvido") : ""}${track ? pictureTile(track,"tracks","Faixa mais repetida") : ""}</div>
      <p>${esc(duration(entry.model.ms,true))} · ${plural(entry.model.total,"reprodução","reproduções")}</p>
      ${entry.milestone?`<p class="memory-milestone">${icon("spark")}<span>${esc(entry.milestone)}</span></p>`:""}
      ${button("Abrir o recap do dia","arrow","memory:anniversaryRecap","secondary small",index)}
      </article>`;
  }).join("")}</div>`;
}

function sealedContent() {
  const saved=readMemory("capsules").slice().reverse();
  return `<section class="memory-card sealed-intro"><span class="tile-icon">${icon("time")}</span><h2>Uma cápsula para o futuro</h2>
    <p>Guarde um artista, uma faixa, um álbum e uma mensagem. O Giro só revela o conteúdo na data escolhida neste dispositivo.</p>
    ${button("Criar cápsula","spark","memory:create")}</section>`+
    (saved.length ? `<div class="memory-shelf">${saved.map(capsule=>{
      const unlocked=Date.now()>=capsule.unlockAt;
      return `<article class="memory-card sealed-card"><span class="eyebrow">${unlocked?"Pronta para abrir":"Lacrada"}</span>
        <h3>${unlocked ? "Abra sua lembrança" : "Marcada para "+esc(shortDate.format(capsule.unlockAt))}</h3>
        <p>Guardada em ${esc(fullDay.format(capsule.createdAt))}</p>
        ${button(unlocked?"Abrir cápsula":"Abre em "+shortDate.format(capsule.unlockAt),"calendar","memory:reveal","secondary small",capsule.id,!unlocked)}
        </article>`;
    }).join("")}</div>` : "");
}

function memoryScreen() {
  const red=rediscoveryQuery;
  const content=archiveView==="anniversary" ? anniversaryContent() : archiveView==="sealed" ? sealedContent()
    : !red || red.pending ? loading("Visitando seu arquivo…")
      : red.error ? empty("Não foi possível carregar seu arquivo","Tente novamente em instantes.","refresh",button("Tentar novamente","refresh","memory:retry","secondary small"))
      : (photoShelf("Fora da rotação",red.returns,"tracks","Faixas recorrentes que você não escuta há mais de 90 dias.")+
        photoShelf("Primeiras escutas",red.debuts,"artists","Artistas que apareceram pela primeira vez no histórico das últimas quatro semanas.") ||
        empty("Seu arquivo ainda está crescendo","As primeiras escutas e as faixas distantes aparecem conforme você importa o histórico.","music"));
  return welcome("Cápsula do Tempo","Encontre lembranças no seu histórico e guarde outras para depois.")+recapNav()+
    `<div class="chips memory-tabs" aria-label="Coleções de memórias">
      ${chip("Neste dia","memory:tab","anniversary",archiveView==="anniversary")}
      ${chip("Cápsulas lacradas","memory:tab","sealed",archiveView==="sealed")}
      ${chip("Redescobrir","memory:tab","rediscover",archiveView==="rediscover")}
    </div>${content}`;
}

function recapNav() {
  return `<div class="chips memory-tabs" aria-label="Tipos de recap">${chip("Resumos","memory:recap","recap",recapView==="recap")}
    ${chip("Cápsula do Tempo","memory:open","memory",recapView==="memory")}</div>`;
}

async function shareGiroText(text) {
  if (native) {
    await call("shareText",{text});
    return;
  }
  if (navigator.share) {
    try { await navigator.share({text});return; }
    catch (error) { if (error.name==="AbortError") return; }
  }
  if (navigator.clipboard) {
    try { await navigator.clipboard.writeText(text);toast("Resumo copiado.");return; } catch (_error) {}
  }
  modal("Compartilhar",`<label class="field">Texto<textarea rows="6" readonly>${esc(text)}</textarea></label>`);
}

function recapStory(data,label) {
  const artist=data.artists[0],track=data.tracks[0];
  modal("Seu recap visual",`<div class="recap-story"><span class="eyebrow">${esc(capital(label))}</span>
    <h3>O que ficou no replay</h3><div class="story-portraits">
    ${track ? pictureTile(track,"tracks","Faixa mais repetida") : ""}
    ${artist ? pictureTile(artist,"artists","Artista mais ouvido") : ""}</div>
    <div class="story-totals">${metricTile("Tempo ouvido",duration(data.ms,true),"","violet")}
    ${metricTile("Reproduções",count.format(data.total),"","lime")}</div></div>`,
    button("Compartilhar resumo","upload","memory:shareRecap","primary small"));
  hydrateArtwork();
}

async function newCapsule() {
  const snapshot=await completeHistory();
  const kinds=["artists","tracks","albums"];
  if (!snapshot.model.total) { toast("Importe seu histórico para criar uma cápsula.");return; }
  // Use the current recap where there is material, then fall back to the archive.
  const selected=model?.total ? model : snapshot.model;
  memoryDraft=Object.fromEntries(kinds.map(kind=>[kind,selected[kind].length?selected[kind].slice(0,20):snapshot.model[kind].slice(0,20)]));
  modal("Guardar uma cápsula",
    `<div class="capsule-fields">${kinds.map(kind=>`<label class="field">${nouns[kind]}<select id="capsule-${kind}">
      <option value="">Sem item</option>${memoryDraft[kind].map((item,i)=>`<option value="${i}" ${i===0?"selected":""}>${esc(item.name)}${item.sub?` — ${esc(item.sub)}`:""}</option>`).join("")}
      </select></label>`).join("")}
      <label class="field">Quando reabrir<select id="capsule-wait"><option value="7">Em 7 dias</option><option value="30" selected>Em 30 dias</option><option value="90">Em 90 dias</option></select></label>
      <label class="field">Mensagem para você<textarea id="capsule-note" rows="3" maxlength="280" placeholder="O que você quer lembrar?"></textarea></label></div>`,
    button("Lacrar cápsula","time","memory:seal"));
}

let memoryDraft;

async function memoryAction(action,value) {
  switch(action) {
    case "open":selectMemoryTab("memory");return;
    case "recap":selectMemoryTab("recap");return;
    case "tab":archiveView=value;render();return;
    case "retry":memoryQuery=null;rediscoveryQuery=null;render();return;
    case "anniversaryRecap": {
      const entry=memoryQuery?.years[Number(value)];
      if (!entry) return;
      recapView="recap";state.period="day";changeDate(entry.at);window.scrollTo(0,0);return;
    }
    case "previousWeek":
      recapView="recap";state.period="week";changeDate(daysLater(spanFor("week",state.at)[0],-1));return;
    case "story":
      if (model?.total) recapStory(model,spanLabel());
      return;
    case "shareRecap": {
      const m=model;
      if (!m?.total) return;
      const artist=m.artists[0],track=m.tracks[0];
      await shareGiroText(`Meu Giro · ${capital(spanLabel())}\n${duration(m.ms,true)} · ${plural(m.total,"reprodução","reproduções")}\nArtista: ${artist.name}\nFaixa: ${track.name} · ${track.sub}`);
      return;
    }
    case "create":await newCapsule();return;
    case "seal": {
      const input=$("#capsule-note");
      if (!memoryDraft || !input) return;
      const items=Object.keys(memoryDraft).flatMap(kind=>{
        const option=$(`#capsule-${kind}`).value;
        const item=option!=="" ? memoryDraft[kind][Number(option)] : null;
        return item ? [{kind,item}] : [];
      });
      if (!items.length) { toast("Escolha ao menos um item para lacrar.");return; }
      const days=Number($("#capsule-wait").value);
      if (![7,30,90].includes(days)) return;
      const capsules=readMemory("capsules");
      if (capsules.length>=60) { toast("Sua coleção já tem 60 cápsulas.");return; }
      const nowDate=now();
      capsules.push({id:nowDate.getTime().toString(36)+"-"+Math.random().toString(36).slice(2),
        createdAt:+nowDate,unlockAt:+daysLater(nowDate,days),note:input.value.trim().slice(0,280),items});
      writeMemory("capsules",capsules);
      memoryDraft=undefined;
      dialog.close();
      render();
      toast("Cápsula lacrada.");
      return;
    }
    case "reveal": {
      const capsule=readMemory("capsules").find(item=>item.id===value);
      if (!capsule || Date.now()<capsule.unlockAt) return;
      modal("Sua cápsula aberta",`<div class="recap-story"><span class="eyebrow">Guardada em ${esc(shortDate.format(capsule.createdAt))}</span>
        <div class="story-portraits">${capsule.items.map(({kind,item})=>pictureTile(item,kind)).join("")}</div>
        ${capsule.note ? `<p class="capsule-note">${esc(capsule.note)}</p>` : ""}</div>`);
      hydrateArtwork();
      return;
    }
  }
}

document.addEventListener("change",event=>{
  if (event.target.id==="anniversary-date" && event.target.value && event.target.reportValidity()) {
    anniversaryAt=new Date(event.target.value+"T00:00:00");
    render();
  }
});
