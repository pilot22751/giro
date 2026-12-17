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
  if (archiveView==="phases") { preparePhases();return; }
  if (archiveView==="rediscover") {
    const stamp=revision+"/"+isDemo()+"/"+inputDate(now());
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
      request.recent=recent;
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
  const chooser=`<div class="story-chooser"><label class="field anniversary-date">Dia da memória<input id="anniversary-date" type="date" min="1970-01-01"
    max="${inputDate(now())}" value="${inputDate(anniversaryAt)}"></label>
    ${isDemo() || info.total?button("Sortear um dia","spark","memory:surprise","secondary small"):""}</div>`;
  if (!memoryQuery || memoryQuery.stamp!==inputDate(midnight(anniversaryAt))+"/"+revision+"/"+isDemo() || memoryQuery.pending) return chooser+loading("Procurando lembranças…");
  if (memoryQuery.error) return chooser+empty("Não foi possível carregar as memórias","Escolha outra data ou tente novamente.","calendar",
    button("Tentar novamente","refresh","memory:retry","secondary small"));
  if (!memoryQuery.years.length) return chooser+empty("Sem escutas nesse aniversário","Escolha outra data ou descubra uma lembrança em um dia sorteado.","calendar");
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
        <h3>${unlocked ? "Abra sua lembrança" : "Marcada para "+esc(fullDay.format(capsule.unlockAt))}</h3>
        <p>Guardada em ${esc(fullDay.format(capsule.createdAt))}</p>
        ${button(unlocked?"Abrir cápsula":"Abre em "+shortDate.format(capsule.unlockAt),"calendar","memory:reveal","secondary small",capsule.id,!unlocked)}
        </article>`;
    }).join("")}</div>` : "");
}

function memoryScreen() {
  const red=rediscoveryQuery;
  const content=archiveView==="phases" ? phasesContent() : archiveView==="anniversary" ? anniversaryContent() : archiveView==="sealed" ? sealedContent()
    : !red || red.pending ? loading("Visitando seu arquivo…")
      : red.error ? empty("Não foi possível carregar seu arquivo","Tente novamente em instantes.","refresh",button("Tentar novamente","refresh","memory:retry","secondary small"))
      : ((red.returns.length ? studioPanel("Fora da rotação","Faixas sem registros há mais de 90 dias.",
        `<div class="picture-shelf">${red.returns.map(item=>pictureTile(item,"tracks",item.sub+" · Última vez em "+fullDay.format(red.recent.get(item.id)))).join("")}</div>`):"")+
        photoShelf("Primeiras escutas",red.debuts,"artists","Artistas que apareceram pela primeira vez no histórico das últimas quatro semanas.") ||
        empty("Seu arquivo ainda está crescendo","As primeiras escutas e as faixas distantes aparecem conforme você importa o histórico.","music"));
  return welcome("Cápsula do Tempo","Encontre lembranças no seu histórico e guarde outras para depois.")+recapNav()+
    `<div class="chips memory-tabs" aria-label="Coleções de memórias">
      ${chip("Neste dia","memory:tab","anniversary",archiveView==="anniversary")}
      ${chip("Minhas fases","memory:tab","phases",archiveView==="phases")}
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

// Keep each story tied to its opening snapshot, even if sync updates the current period.
function recapStory(data,label,entries=rows) {
  if (!data?.total || !entries.length) return;
  const stats=GiroAnalytics.summarize(entries);
  const artist=data.artists[0], track=data.tracks[0], album=data.albums[0];
  const demo=isDemo();
  const title=capital(label);
  const usesTime=stats.ms>0;
  const peak=GiroAnalytics.most(stats.hours,usesTime?"ms":"count");
  const peakLabel=hourLabel(peak.i);
  const plays=n=>plural(n,"escuta","escutas");
  const length=data.unknown===data.total?"Sem duração":duration(data.ms,true);
  const timeNote=[data.estimated ? plural(data.estimated,"duração estimada","durações estimadas") : "",
    data.unknown ? count.format(data.unknown)+" sem duração" : ""].filter(Boolean).join(" · ");
  const byArtist=data.tracks.filter(t=>key(t.sub)===artist.id);
  const chapters=[];
  const links=[];
  const link=(item,kind,body,cls="")=>{
    const i=links.push({item,kind})-1;
    const name={artists:"artista",tracks:"faixa",albums:"álbum"}[kind];
    return `<button type="button" class="story-link ${cls}" data-story-item="${i}" aria-label="Abrir ${name} ${esc(item.name)}">${body}</button>`;
  };
  const art=(item,kind)=>cover(item.name,kind,item.entry,"story-art");
  const number=(n,name)=>`<div><strong>${esc(n)}</strong><small>${esc(name)}</small></div>`;
  const feature=(item,kind)=>link(item,kind,
    `<span class="story-disc">${art(item,kind)}</span><strong>${esc(item.name)}</strong>${item.sub?`<small>${esc(item.sub)}</small>`:""}`,"story-feature");

  chapters.push({id:"intro",name:"Resumo",content:`
    <h3>O que ficou no replay</h3>
    <div class="story-duet">
      ${link(artist,"artists",art(artist,"artists"))}
      ${link(track,"tracks",art(track,"tracks"))}
    </div>
    <div class="story-duet-labels">
      ${link(artist,"artists",`<small>Artista em destaque</small><strong>${esc(artist.name)}</strong>`)}
      ${link(track,"tracks",`<small>Faixa em destaque</small><strong>${esc(track.name)}</strong>`)}
    </div>
    <div class="story-numbers">${number(length,"Tempo ouvido")}${number(count.format(data.total),"Reproduções")}</div>`});

  chapters.push({id:"artist",name:"Artista",content:`
    <h3>${data.artists.length===1?"Um artista só":"No topo do seu giro"}</h3>
    ${feature(artist,"artists")}
    <p><b>${pct(artist.count,data.total)}</b> das suas reproduções foram de ${esc(artist.name)}.</p>
    <div class="story-numbers">${number(count.format(artist.count),"Reproduções")}${number(count.format(byArtist.length),byArtist.length===1?"Faixa":"Faixas diferentes")}</div>`});

  if (data.tracks.length>1) {
    const picks=data.tracks.slice(0,5);
    chapters.push({id:"tracks",name:"Faixas",content:`
      <h3>${track.count>1?"No modo repetição":"Na sua fila"}</h3>
      <p>${plural(data.tracks.length,"faixa diferente","faixas diferentes")} no período.</p>
      <div class="story-ranking">${picks.map((item,i)=>link(item,"tracks",`
        <b>${i+1}</b>${art(item,"tracks")}
        <span><strong>${esc(item.name)}</strong><small>${esc(item.sub)}</small></span>
        <em>${count.format(item.count)}×</em>`)).join("")}</div>`});
  }

  if (album) {
    const songs=new Set();
    for (const row of entries) {
      if (key(row[3])===key(album.sub) && key(row[4])===key(album.name)) songs.add(key(row[2]));
    }
    chapters.push({id:"album",name:"Álbum",content:`
      <h3>Seu disco em destaque</h3>
      ${feature(album,"albums")}
      <p>Você ouviu <b>${plural(songs.size,"faixa","faixas")}</b> desse álbum em <b>${plays(album.count)}</b>.</p>`});
  }

  const column=h=>usesTime?h.ms:h.count;
  const day=stats.busiestDay;
  const groove=peak.i<6?"Som de madrugada":peak.i<12?"Manhã com música":peak.i<18?"Ritmo da tarde":"Som da noite";
  chapters.push({id:"hour",name:"Horários",content:`
    <h3>${groove}</h3>
    <strong class="story-time">${peakLabel}</strong>
    <p>${usesTime?`Seu pico foi de <b>${duration(peak.ms,true)}</b> entre ${peakLabel} e ${hourLabel((peak.i+1)%24)}.`:
      `Você registrou <b>${plays(peak.count)}</b> nessa hora do dia.`}</p>
    <div class="story-wave" aria-hidden="true">${stats.hours.map(h=>
      `<i style="height:${Math.max(4,column(h)/column(peak)*100)}%" class="${h===peak?"peak":column(h)?"on":""}"></i>`).join("")}</div>
    <div class="story-times" aria-hidden="true"><span>00h</span><span>06h</span><span>12h</span><span>18h</span><span>23h</span></div>
    ${stats.days>1?`<div class="story-numbers">${number(count.format(stats.days),"Dias com música")}${number(plural(stats.streak,"dia","dias"),"Maior sequência")}</div>`:""}`});

  const first=entries[entries.length-1],last=entries[0];
  if (entries.length>1 && first[0]!==last[0]) {
    const edge=(row,caption)=>{
      const item={name:row[2],sub:row[3],id:GiroAnalytics.trackKey(row),entry:row};
      return link(item,"tracks",`${art(item,"tracks")}<span><small>${caption} · ${stats.days>1?shortDate.format(row[0])+" · ":""}${clock.format(row[0])}</small>
        <strong>${esc(item.name)}</strong><span>${esc(item.sub)}</span></span>`);
    };
    chapters.push({id:"timeline",name:"Lembranças",content:`<h3>Da primeira à última</h3>
      <div class="story-edges">${edge(first,"Primeira")}${edge(last,"Última")}</div>
      ${stats.days>1 && usesTime ? `<p>Seu dia com mais tempo de música foi <b>${fullDay.format(day.at)}</b>, com <b>${duration(day.ms,true)}</b>.</p>` : ""}
      ${data.genres.length?`<div class="story-tags">${data.genres.slice(0,3).map(g=>`<span>${esc(g.name)}</span>`).join("")}</div>`:""}`});
  }

  const summary=[`Meu Giro · ${title}${demo?" · Exemplo":""}`,`${length} · ${plays(data.total)}`,
    `${artist.name} liderou com ${plays(artist.count)}.`,`Faixa em destaque · ${track.name} — ${track.sub}`,
    album?`Álbum em destaque · ${album.name} — ${album.sub}`:"",`Hora de pico · ${peakLabel}`,timeNote].filter(Boolean).join("\n");
  modal("Seu recap visual",`<div class="giro-story">
    <div class="story-progress" aria-label="Capítulos do recap">${chapters.map((c,i)=>
      `<button type="button" data-story-jump="${i}" aria-label="${i+1} de ${chapters.length} · ${c.name}"></button>`).join("")}</div>
    <div class="story-page">
      <div class="story-head"><span>${esc(title)}${demo?" · Exemplo":""}</span><span class="story-counter"></span></div>
      <div class="story-scene" aria-live="polite" aria-atomic="true"></div>
      ${timeNote?`<small class="story-estimate">${esc(timeNote)}</small>`:""}
    </div>
    <div class="story-controls">
      <button type="button" class="icon-button" data-story-prev aria-label="Capítulo anterior">${icon("left")}</button>
      <button type="button" class="button primary small" data-story-share>${icon("upload")} Compartilhar resumo</button>
      <button type="button" class="icon-button" data-story-next aria-label="Próximo capítulo">${icon("right")}</button>
    </div>
  </div>`);
  const player=$(".giro-story",dialog);
  const scene=$(".story-scene",player);
  const next=$("[data-story-next]",player);
  const prev=$("[data-story-prev]",player);
  let current=0;
  function show(index) {
    if (index<0 || index>=chapters.length) return;
    current=index;
    const chapter=chapters[current];
    player.dataset.chapter=chapter.id;
    $(".story-counter",player).textContent=`${current+1} / ${chapters.length}`;
    player.querySelectorAll("[data-story-jump]").forEach((el,i)=>{
      el.setAttribute("aria-current",i===current?"step":"false");
      el.classList.toggle("seen",i<current);
    });
    scene.innerHTML=`<div class="story-frame">${chapter.content}</div>`;
    const end=current===chapters.length-1;
    next.innerHTML=icon(end?"refresh":"right");
    next.setAttribute("aria-label",end?"Rever recap":"Próximo capítulo");
    prev.disabled=current===0;
    if (prev.disabled && document.activeElement===prev) next.focus({preventScroll:true});
    hydrateArtwork();
  }
  show(0);
  player.addEventListener("click",event=>{
    const target=event.target.closest("button");
    if (!target) return;
    if (target===next) show((current+1)%chapters.length);
    else if (target===prev) show(current-1);
    else if (target.hasAttribute("data-story-jump")) show(Number(target.dataset.storyJump));
    else if (target.hasAttribute("data-story-share")) shareGiroText(summary.slice(0,2500)).catch(error=>toast(error.message));
    else if (target.hasAttribute("data-story-item")) {
      const entry=links[Number(target.dataset.storyItem)];
      if (!entry) return;
      dialog.close();
      entityAction(entry.item,entry.kind);
    }
  });
  const navigate=event=>{
    if (!player.isConnected || event.altKey || event.metaKey || event.ctrlKey) return;
    if (event.key==="ArrowRight" || event.key==="ArrowLeft") {
      event.preventDefault();
      show(current+(event.key==="ArrowRight"?1:-1));
    }
  };
  dialog.addEventListener("keydown",navigate);
  dialog.addEventListener("close",()=>dialog.removeEventListener("keydown",navigate),{once:true});
  let touch;
  player.addEventListener("touchstart",event=>{
    touch=event.touches.length===1 ? event.touches[0] : null;
  },{passive:true});
  player.addEventListener("touchcancel",()=>{touch=null;});
  player.addEventListener("touchend",event=>{
    if (!touch || !event.changedTouches.length) return;
    const dx=event.changedTouches[0].clientX-touch.clientX;
    const dy=event.changedTouches[0].clientY-touch.clientY;
    touch=null;
    if (Math.abs(dx)<45 || Math.abs(dx)<Math.abs(dy)*1.5) return;
    if (event.cancelable) event.preventDefault();
    show(current+(dx<0?1:-1));
  },{passive:false});
}

async function surpriseMemory() {
  const snapshot=await completeHistory();
  // Draw a day, not a play. A day with a hundred streams has the same chance as one with a single song.
  const days=[];
  for (const row of snapshot.rows) {
    const day=+midnight(new Date(row[0]));
    if (day!==days[days.length-1]) days.push(day);
  }
  if (!days.length) { toast("Adicione escutas para relembrar um dia.");return; }
  const at=days[Math.floor(Math.random()*days.length)];
  const until=+daysLater(new Date(at),1);
  const records=snapshot.rows.filter(row=>row[0]>=at && row[0]<until);
  if (state.tab==="recap" && recapView==="memory" && !entityView() && !dialog.open) {
    recapStory(makeModel(records),fullDay.format(at),records);
  }
}

// Monthly leaders and a personal selection based entirely on the local history.
let phaseQuery, phaseDraft;
const phaseStamp=()=>revision+"/"+isDemo()+"/"+inputDate(now());
const phaseFilters={all:"Destaques",debut:"Descobertas",distant:"Com saudade"};

function phaseIndex(history) {
  const years=new Map(), first=new Map(), last=new Map();
  for (const row of history) {
    const date=new Date(row[0]), year=date.getFullYear(), month=date.getMonth();
    const id=GiroAnalytics.trackKey(row);
    first.set(id,Math.min(first.get(id)??Infinity,row[0]));
    last.set(id,Math.max(last.get(id)??0,row[0]));
    if (!years.has(year)) years.set(year,new Map());
    const months=years.get(year);
    if (!months.has(month)) months.set(month,[]);
    months.get(month).push(row);
  }
  return {years,first,last};
}

// Pick the most replayed track per artist before taking another by the same artist.
// Rotation lets a user revisit less frequent tracks without duplicating a song.
function phaseMix(tracks,offset,limit=8) {
  if (!tracks.length) return [];
  const artists=new Map();
  for(let i=0;i<tracks.length;i++) {
    const track=tracks[(i+offset)%tracks.length], id=key(track.sub);
    if (!artists.has(id)) artists.set(id,[]);
    artists.get(id).push(track);
  }
  const output=[];
  for(let r=0;output.length<Math.min(limit,tracks.length);r++) {
    for(const group of artists.values()) {
      if(group[r]) output.push(group[r]);
      if(output.length===limit) break;
    }
  }
  return output;
}

function phaseOptions(request,year,month=-1) {
  const months=request.years.get(year);
  if (!months || (month!==-1 && !months.has(month))) return;
  if (year!==request.year) {
    request.year=year;
    request.leaders=[...months.keys()].sort((a,b)=>a-b).map(n=>{
      const artist=makeModel(months.get(n)).artists[0];
      return {month:n,artist};
    });
  }
  request.month=month;
  const entries=month===-1?[...months.values()].flat():months.get(month);
  request.data=makeModel(entries);
  request.label=month===-1?String(year):longMonth.format(new Date(year,month,1));
  const start=+new Date(year,month===-1?0:month,1);
  const cutoff=+daysLater(midnight(now()),-90);
  request.filters={
    all:request.data.tracks,
    debut:request.data.tracks.filter(item=>request.first.get(item.id)>=start),
    distant:request.data.tracks.filter(item=>request.last.get(item.id)<cutoff)
  };
  request.filter="all";
  request.rotation=0;
}

function preparePhases() {
  const stamp=phaseStamp();
  if(phaseQuery?.stamp===stamp) return;
  const previous=phaseQuery;
  const request=phaseQuery={stamp,pending:true};
  completeHistory().then(archive=>{
    if (phaseQuery!==request || phaseStamp()!==stamp) return;
    Object.assign(request,phaseIndex(archive.rows));
    const year=[previous?.year,state.at.getFullYear()].find(y=>request.years.has(y)) || Math.max(...request.years.keys());
    const month=previous?.year===year && request.years.get(year)?.has(previous.month)?previous.month:-1;
    phaseOptions(request,year,month);
    if(previous?.filter && request.filters?.[previous.filter]) request.filter=previous.filter;
  }).catch(()=>{ request.error=true; }).finally(()=>{
    request.pending=false;
    if(phaseQuery===request && state.tab==="recap" && recapView==="memory" && archiveView==="phases" && !entityView()) render();
  });
}

function phasesContent() {
  const request=phaseQuery;
  if(!request || request.pending || request.stamp!==phaseStamp()) return loading("Buscando as músicas de cada fase…");
  if(request.error) return empty("Não foi possível ler as escutas","Tente novamente.","refresh",button("Tentar novamente","refresh","memory:retry","secondary small"));
  if(!request.year) return empty("Seu primeiro capítulo","Importe escutas para montar uma seleção de outra época.","music",button("Abrir biblioteca","library","tab","primary small","library"));
  const {data,year,month,leaders,label,filter}=request;
  const lead=data.artists[0], wins=leaders.filter(x=>x.artist.id===lead.id).length;
  const artistId=listActions.push({type:"group",item:lead,kind:"artists"})-1;
  const currentIndex=leaders.findIndex(x=>x.month===month);
  const previous=leaders[currentIndex-1];
  const months=[...request.years.keys()].sort((a,b)=>b-a);
  const line=month===-1 ?
    `${plural(lead.count,"escuta","escutas")} no ano${wins?` · Liderou ${plural(wins,"mês","meses")}`:""}`:
    `${plural(lead.count,"escuta","escutas")} em ${monthName.format(new Date(year,month,1))}`+
      (previous?` · ${capital(monthName.format(new Date(year,previous.month,1)))} teve ${previous.artist.name} no topo.`:"");
  const options=request.filters[filter];
  const titles={all:"As mais ouvidas, alternando artistas.",debut:"Faixas com o primeiro registro do histórico nessa fase.",distant:"Faixas dessa fase sem registros há mais de 90 dias."};
  request.mix=phaseMix(options,request.rotation);
  return `<div class="phases">
    <div class="phase-header"><div><h2>Minhas fases</h2><p>Quem ficou no topo a cada mês?</p></div>
    <label class="field">Ano<select id="phase-year">${months.map(y=>`<option value="${y}" ${y===year?"selected":""}>${y}</option>`).join("")}</select></label></div>
    <div class="phase-rail" role="group" aria-label="Escolha uma fase">
      <button type="button" data-act="memory:phaseMonth" data-v="-1" aria-pressed="${month===-1}">${icon("calendar")}<strong>Ano todo</strong><small>${year}</small></button>
      ${leaders.map(({month:n,artist})=>`<button type="button" data-act="memory:phaseMonth" data-v="${n}" aria-pressed="${n===month}">
        ${cover(artist.name,"artists",artist.entry)}<strong>${capital(monthName.format(new Date(year,n,1)))}</strong><small>${esc(artist.name)}</small></button>`).join("")}
    </div>
    <div class="phase-lead">
      <button type="button" data-act="row" data-v="${artistId}" class="phase-person">
        ${cover(lead.name,"artists",lead.entry)}
        <span><small>${esc(label)} · #1</small><strong>${esc(lead.name)}</strong>${esc(line)}</span>
      </button>
      ${button("Rever a fase","spark","memory:phaseStory","secondary small")}
    </div>
    <div class="phase-picks">
      <h3>Sua seleção de ${esc(label)}</h3>
      <div class="chips">${Object.entries(phaseFilters).map(([id,title])=>chip(title,"memory:phaseFilter",id,filter===id)).join("")}</div>
      <p>${titles[filter]}</p>
      ${!options.length?empty("Nenhuma faixa nesse filtro","Escolha outro mês ou outro filtro.","music"):`
        <ol class="history-list">${request.mix.map(item=>{
          const index=listActions.push({type:"group",kind:"tracks",item})-1;
          const detail=filter==="distant"?"Última em "+fullDay.format(request.last.get(item.id)):filter==="debut"?"Primeira em "+fullDay.format(request.first.get(item.id)):"";
          return `<li><button type="button" class="history-row" data-act="row" data-v="${index}">
            ${cover(item.name,"tracks",item.entry)}<span class="rank-title"><strong>${esc(item.name)}</strong>
            <small>${esc(item.sub)}</small>${detail?`<small>${esc(detail)}</small>`:""}</span>
            <span class="rank-value">${count.format(item.count)}×</span></button>
            ${item.entry[5]?iconButton("Abrir "+item.name+" no Spotify","spotify","open",item.entry[5]):""}</li>`;
        }).join("")}</ol>
        <div class="actions">${button("Lacrar seleção","time","memory:phaseSeal","primary small")}
        ${options.length>1?button("Outra mistura","refresh","memory:phaseRotate","secondary small"):""}</div>`}
    </div></div>`;
}

function phaseAction(action,value) {
  const request=phaseQuery;
  if(!request?.year || request.stamp!==phaseStamp()) { render();return; }
  const {filter,year,month,years}=request;
  if(action==="phaseStory"){
    const months=years.get(year);
    const entries=month===-1?[...months.values()].flat():months.get(month);
    recapStory(request.data,request.label,entries);
    return;
  }
  if(action==="phaseSeal"){
    if (!request.mix.length) return;
    phaseDraft={stamp:phaseStamp(),label:request.label,items:request.mix.map(item=>({kind:"tracks",item}))};
    modal("Lacrar seleção",`<p class="dialog-copy">${plural(phaseDraft.items.length,"faixa","faixas")} de ${esc(phaseDraft.label)}. Guarde uma mensagem para reabrir com elas neste dispositivo.</p>
      ${capsuleDelay(true)}
      <label class="field">Que lembrança você quer reviver?<textarea id="capsule-note" rows="3" maxlength="280" placeholder="Eu ouvia essas músicas quando…"></textarea></label>`,
      button("Lacrar cápsula","time","memory:savePhase"));
    return;
  }
  const scroll=$(".phase-rail")?.scrollLeft || 0;
  if(action==="phaseMonth") phaseOptions(request,year,Number(value));
  if(action==="phaseYear") phaseOptions(request,Number(value));
  if(action==="phaseFilter" && request.filters[value]) {
    request.filter=value;
    request.rotation=0;
  }
  if(action==="phaseRotate") {
    const size=request.filters[filter].length;
    if(size) request.rotation=(request.rotation+1)%size;
  }
  render();
  const rail=$(".phase-rail");
  if(rail && action!=="phaseYear") rail.scrollLeft=scroll;
  if(action==="phaseMonth") $('.phase-rail [aria-pressed="true"]')?.focus({preventScroll:true});
}

function capsuleDelay(annual=false){
  return `<label class="field">Quando reabrir<select id="capsule-wait"><option value="7">Em 7 dias</option>
    <option value="30" ${annual?"":"selected"}>Em 30 dias</option><option value="90">Em 90 dias</option>
    <option value="365" ${annual?"selected":""}>Em 365 dias</option></select></label>`;
}

function sealMemory(items,label="") {
  const input=$("#capsule-note");
  if(!input) return;
  if(!items.length) { toast("Escolha ao menos um item para lacrar.");return; }
  const days=Number($("#capsule-wait").value);
  if (![7,30,90,365].includes(days)) return;
  const capsules=readMemory("capsules");
  if(capsules.length>=60) {toast("Sua coleção já tem 60 cápsulas.");return;}
  const nowDate=now();
  capsules.push({id:nowDate.getTime().toString(36)+"-"+Math.random().toString(36).slice(2),
    createdAt:+nowDate,unlockAt:+daysLater(nowDate,days),note:input.value.trim().slice(0,280),items,label});
  try{writeMemory("capsules",capsules);}
  catch{ toast("Não foi possível salvar a cápsula neste dispositivo."); return; }
  memoryDraft=phaseDraft=undefined;
  dialog.close();
  archiveView="sealed";
  render();
  toast("Cápsula lacrada.");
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
      ${capsuleDelay()}
      <label class="field">Mensagem para você<textarea id="capsule-note" rows="3" maxlength="280" placeholder="O que você quer lembrar?"></textarea></label></div>`,
    button("Lacrar cápsula","time","memory:seal"));
}

let memoryDraft;

async function memoryAction(action,value) {
  switch(action) {
    case "open":selectMemoryTab("memory");return;
    case "recap":selectMemoryTab("recap");return;
    case "tab":archiveView=value;render();return;
    case "retry":memoryQuery=null;rediscoveryQuery=null;phaseQuery=null;render();return;
    case "phaseMonth":case "phaseFilter":case "phaseStory":case "phaseRotate":case "phaseSeal":
      phaseAction(action,value);return;
    case "savePhase":
      if(phaseDraft?.stamp!==phaseStamp()){dialog.close();toast("Seu histórico mudou. Confira a seleção novamente.");return;}
      sealMemory(phaseDraft.items,phaseDraft.label);return;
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
    case "surprise": await surpriseMemory();return;
    case "create":await newCapsule();return;
    case "seal": {
      const input=$("#capsule-note");
      if (!memoryDraft || !input) return;
      const items=Object.keys(memoryDraft).flatMap(kind=>{
        const option=$(`#capsule-${kind}`).value;
        const item=option!=="" ? memoryDraft[kind][Number(option)] : null;
        return item ? [{kind,item}] : [];
      });
      sealMemory(items);
      return;
    }
    case "reveal": {
      const capsule=readMemory("capsules").find(item=>item.id===value);
      if (!capsule || Date.now()<capsule.unlockAt) return;
      modal("Sua cápsula aberta",`<div class="recap-story"><span class="eyebrow">Guardada em ${esc(shortDate.format(capsule.createdAt))}</span>
        ${capsule.label?`<h3>Sua seleção de ${esc(capsule.label)}</h3>`:""}
        <div class="story-portraits">${capsule.items.map(({kind,item})=>pictureTile(item,kind)).join("")}</div>
        ${capsule.note ? `<p class="capsule-note">${esc(capsule.note)}</p>` : ""}</div>`);
      hydrateArtwork();
      return;
    }
  }
}

document.addEventListener("change",event=>{
  if (event.target.id==="phase-year") phaseAction("phaseYear",event.target.value);
  if (event.target.id==="anniversary-date" && event.target.value && event.target.reportValidity()) {
    anniversaryAt=new Date(event.target.value+"T00:00:00");
    render();
  }
});
