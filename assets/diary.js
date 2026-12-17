"use strict";

// Calendar buckets in the device's local time. The last one may be partial.
function listeningSeries(data, period, at, reference=new Date()) {
  const [start,end]=spanFor(period,at);
  const last=Math.min(+end-1, Math.max(+reference, data[0]?.[0]||0));
  const bins=[];
  function add(date, label, title) {
    if (+date>last) return;
    bins.push({at:+date,label,title,ms:0,count:0,artists:new Set(),tracks:new Set(),albums:new Set()});
  }
  if(period==="day"){
    for(let h=0;h<24;h++) {
      const d=new Date(start);
      d.setHours(h);
      if (d.getHours()===h) add(d,hourLabel(h),hourLabel(h));
    }
  } else if(period==="year") {
    for(let m=0;m<12;m++) {
      const d=new Date(start.getFullYear(),m,1);
      add(d,capital(monthName.format(d).slice(0,3)),longMonth.format(d));
    }
  } else {
    for(let d=start;d<end && +d<=last;d=daysLater(d,1)){
      add(d,period==="week"?WEEKDAYS[(d.getDay()+6)%7]:String(d.getDate()),shortDate.format(d));
    }
  }
  let i=bins.length-1;
  for(const row of data){
    while(i>=0 && row[0]<bins[i].at) i--;
    if(i<0) break;
    const b=bins[i], artist=key(row[3]);
    b.ms+=row[1]; b.count++;
    b.artists.add(artist);
    b.tracks.add(artist+"\u0001"+key(row[2]));
    if(row[4]) b.albums.add(artist+"\u0001"+key(row[4]));
  }
  for(const b of bins) for(const prop of ["artists","albums","tracks"]) b[prop]=b[prop].size;
  return bins;
}

function sparkLine(series,field) {
  if(series.length<2) return "";
  const high=Math.max(1,...series.map(b=>b[field]));
  const points=series.map((b,i)=>[100*i/(series.length-1),28-25*b[field]/high]);
  let d="M"+points[0].join(",");
  for(let i=1;i<points.length;i++){
    const [x,y]=points[i], [a,b]=points[i-1], half=(x+a)/2;
    d+=` C${half},${b} ${half},${y} ${x},${y}`;
  }
  return `<svg aria-hidden="true" class="mini-trend" viewBox="0 0 100 34" preserveAspectRatio="none">
    <defs><linearGradient id="glow-${field}" x1="0" y1="0" x2="0" y2="1"><stop stop-color="currentColor" stop-opacity=".34"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs>
    <path d="${d} V34 H0 Z" fill="url(#glow-${field})"/><path d="${d}" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.9" vector-effect="non-scaling-stroke"/></svg>`;
}

function diaryStats(series) {
  const stats=[["count","Reproduções","play","history"],["artists","Artistas","people","artists"],["tracks","Faixas","music","tracks"],["albums","Álbuns","disc","albums"]];
  return `<div class="diary-stats">${stats.map(([field,label,glyph,link])=>{
    const value=field==="count"?model.total:model[field].length;
    return `<button class="diary-stat" type="button" data-act="explore" data-v="${link}">
      <span>${icon(glyph)} ${label}</span>
      <strong>${count.format(value)}</strong>${sparkLine(series,field)}</button>`;
  }).join("")}</div>`;
}

function recordArt() {
  return `<div class="record-art" aria-hidden="true">
    <svg class="sound-strands" viewBox="0 0 750 300" preserveAspectRatio="none">${Array.from({length:34},(_,i)=>
      `<path d="M${60+3*i} ${330+i} C 420 ${160-5*i} ${440+i*2} ${460-i*6} 810 ${45-i*6}" fill="none" stroke="#7dffbd" stroke-width=".8" stroke-opacity="${.1+i*.009}"/>`).join("")}</svg>
    <div class="lp"><div class="lp-label">
      <svg viewBox="0 0 100 100"><defs><path id="circle-title" d="M50,50m-39,0a39,39 0 1,1 78,0a39,39 0 1,1 -78,0"/></defs>
      <text><textPath href="#circle-title" textLength="242">GIRO ✦ DIÁRIO MUSICAL ✦ GIRO ✦ DIÁRIO MUSICAL ✦ </textPath></text>
      <circle cx="50" cy="50" r="29" stroke="currentColor" stroke-width=".65" fill="none"/>
      <circle cx="50" cy="50" r="6.5" fill="#0c100f" stroke="#d6ffcf" stroke-width="1.5"/>
      </svg></div></div>
    <i class="gleam a"></i><i class="gleam b"></i><i class="gleam c"></i>
  </div>`;
}

function diaryHero() {
  const top=model.artists[0];
  const name=top ? esc(top.name) : "";
  const headline=model.total ? (model.unknown===model.total ? "Sem duração" : duration(model.ms,true)) : (info.total||isDemo()?"Sem escutas":"Seu som aqui");
  const line=top?`<button type="button" class="featured-artist" data-act="row" data-v="${listActions.push({type:"group",kind:"artists",item:top})-1}">${name}</button> lidera seu ranking.` :
    info.total||isDemo() ? "Escolha um período com música." : "Importe seu histórico para começar.";
  return `<section class="hero diary-hero">
    ${recordArt()}<div class="hero-copy">
      <span class="eyebrow">${icon("sound")} ${model.total?"Tempo ouvido":"Diário musical"}</span>
      <h2 class="hero-title${headline.length>9?" long":""}">${esc(headline)}</h2>
      <p>${line}</p>
      ${top ? button("Ver meu recap","play","memory:story","primary small")
           : info.max ? button("Última escuta","arrow","latest","primary small")
           : button("Importar histórico","upload","pick","primary small")}
    </div></section>`;
}

function topArtists() {
  return `<section class="artist-stage"><div class="section-head"><h2>Artistas em alta</h2>
    <button type="button" class="text-button" data-act="explore" data-v="artists">Ver todos ${icon("right")}</button></div>
    <div class="artist-reel">${model.artists.slice(0,8).map((item,i)=>{
      const at=listActions.push({type:"group",item,kind:"artists"})-1;
      return `<button type="button" class="artist-hit" data-act="row" data-v="${at}">
        <span class="hit-frame">${cover(item.name,"artists",item.entry)}<b>${i+1}</b></span>
        <strong>${esc(item.name)}</strong><small>${plural(item.count,"escuta","escutas")}</small></button>`;
    }).join("")}</div></section>`;
}

let rhythmUnit="ms";
let diaryBins=[];
function rhythmPlot(series) {
  const high=Math.max(1,...series.map(b=>b[rhythmUnit]));
  const best=series.reduce((i,p,j)=>p[rhythmUnit]>series[i][rhythmUnit]?j:i,0);
  const skipped=Math.max(1, Math.ceil(series.length/8));
  return `<div class="panel rhythm-panel"><div class="section-head"><h2>Ritmo de escuta</h2>
    <div class="rhythm-choice">${chip("Tempo","rhythm","ms",rhythmUnit==="ms")}${chip("Escutas","rhythm","count",rhythmUnit==="count")}</div></div>
    <div class="rhythm-summary"><output id="rhythm-value" aria-live="polite">${rhythmValue(series[best])}</output>
    ${button("Calendário","calendar","calendar","quiet small")}</div>
    <div class="diary-bars" aria-label="Atividade do período">${series.map((b,i)=>{
      const label=i%skipped===0 || (i===series.length-1 && i%skipped>=skipped-1);
      return `<button type="button" class="rhythm-bar" data-act="rhythmPick" data-v="${i}" aria-pressed="${i===best}" aria-label="${esc(b.title)}, ${esc(rhythmAmount(b))}">
        <span><i style="height:${b[rhythmUnit]?Math.max(2,b[rhythmUnit]*100/high):0}%"></i></span><small>${label?esc(b.label):""}</small></button>`;
    }).join("")}</div></div>`;
}
function rhythmAmount(b) {
  return rhythmUnit==="ms"?duration(b.ms,true):plural(b.count,"reprodução","reproduções");
}
function rhythmValue(b) {
  return b?`${esc(b.title)} <strong>${esc(rhythmAmount(b))}</strong>`:"";
}

function home() {
  diaryBins=listeningSeries(rows,state.period,state.at);
  return `<div class="diary-title"><div><h1>Seu diário musical</h1>
    ${isDemo()?'<button type="button" class="data-label demo" data-act="tab" data-v="library">Dados de exemplo</button>':""}</div>
    ${periodBar(false)}</div>${listenNote(model)}
    <div class="overview">${diaryHero()}${model.total?diaryStats(diaryBins):""}</div>
    ${model.total?Pulse.shelf():""}
    ${model.total?topArtists()+`<div class="diary-panels">
      ${rhythmPlot(diaryBins)}
      <section class="panel"><div class="section-head"><h2>Escutas recentes</h2>
        <button type="button" class="text-button" data-act="explore" data-v="history">Ver todas ${icon("right")}</button></div>
        <ol class="history-list">${rows.slice(0,4).map(row=>`<li>${trackButton(row)}</li>`).join("")}</ol>
      </section></div>`:""}
    <div class="home-shortcuts">
      <button type="button" class="home-link" data-act="memory:open">${icon("calendar")} <span><strong>Cápsula do Tempo</strong><small>Revisite outros anos</small></span>${icon("right")}</button>
      <button type="button" class="home-link" data-act="tab" data-v="games">${icon("game")} <span><strong>Desafios e jogos</strong><small>Ganhe XP com suas escutas</small></span>${icon("right")}</button>
    </div>
    ${model.total?photoShelf("Em repetição",model.tracks.slice(0,6),"tracks",spanLabel())+insights(model):""}`;
}

// Calendar data is loaded one month at a time, including when browsing a daily report.
let monthCursor, calendarSelection, monthData, calendarQuery=0;
function calendarPanel() {
  const start=monthCursor;
  const end=new Date(start.getFullYear(),start.getMonth()+1,1);
  const first=(start.getDay()+6)%7;
  const high=monthData ? Math.max(1,...monthData.map(d=>d.ms)) : 1;
  const days=[];
  for(let i=0;i<first;i++) days.push("<span></span>");
  for(let day=1;day<=daysLater(end,-1).getDate();day++){
    const item=monthData?.[day-1], at=daysLater(start,day-1);
    const selected=+at===+calendarSelection;
    const label=fullDay.format(at)+(item?.count?", "+plural(item.count,"escuta","escutas")+", "+duration(item.ms,true):", sem escutas");
    const intensity=item?.count?Math.max(1,Math.ceil(4*item.ms/high)):0;
    days.push(`<button type="button" data-act="calendarDay" data-v="${day}" aria-label="${esc(label)}" aria-pressed="${selected}" data-level="${intensity}" ${at>now()?"disabled":""}>${day}</button>`);
  }
  const current=monthData?.[calendarSelection.getDate()-1];
  const sub=!monthData?"Lendo o mês…":current?.count?plural(current.count,"reprodução","reproduções")+" · "+
    (current.unknown===current.count?"Sem duração":(current.estimated?"≈ ":"")+duration(current.ms,true)):"Sem escutas nesse dia";
  return `<div class="cal-head">${iconButton("Mês anterior","left","calShift","-1",start.getFullYear()<=1970 && !start.getMonth())}
    <strong>${capital(longMonth.format(start))}</strong>
    ${iconButton("Próximo mês","right","calShift","1",end>now())}</div>
    <div class="cal-grid">${WEEKDAYS.map(d=>"<small>"+d+"</small>").join("")}${days.join("")}</div>
    <div class="cal-legend">Menos tempo <i></i><i></i><i></i><i></i> Mais tempo</div>
    <div class="cal-pick"><div><strong>${fullDay.format(calendarSelection)}</strong><p>${esc(sub)}</p></div>
      ${current?.count?button("Recap do dia","spark","calRecap","primary small"):""}</div>`;
}

async function fillCalendar(at) {
  const seq=++calendarQuery;
  calendarSelection=midnight(at);
  monthCursor=new Date(at.getFullYear(),at.getMonth(),1);
  const area=$("#cal-body");
  if(!area) return;
  const end=new Date(at.getFullYear(),at.getMonth()+1,1);
  monthData=null;
  area.innerHTML=calendarPanel();
  $("#jump-date").value=inputDate(at);
  try {
    const data=await dataFor(+monthCursor,+end);
    if(seq!==calendarQuery || !area.isConnected) return;
    monthData=Array.from({length:31},()=>({count:0,ms:0,estimated:0,unknown:0}));
    for(const r of data) {
      const day=monthData[new Date(r[0]).getDate()-1];
      day.count++;day.ms+=r[1];
      if(r[10]===1) day.estimated++;
      if(r[10]===2) day.unknown++;
    }
    area.innerHTML=calendarPanel();
  } catch {if(seq===calendarQuery) area.textContent="Não foi possível carregar este mês.";}
}
function dateModal() {
  modal("Calendário de escutas",`<div id="cal-body"></div>
    <label class="field cal-jump">Ir para a data<input id="jump-date" type="date" min="1970-01-01" max="${inputDate(now())}" value="${inputDate(state.at)}"></label>`,
    button("Hoje",null,"today","secondary small") + (info.max ? button("Última escuta",null,"latest","secondary small") : "") +
    (state.period!=="day" && state.period!=="all"?button("Abrir "+periods[state.period].toLowerCase(),null,"jump","secondary small"):"")+
    button("Abrir dia","arrow","calOpen","primary small"));
  fillCalendar(state.at);
}

let searchHits=[],searchRequest=0;
function paintSearch(data,query) {
  const words=cleanSearch(query).trim().split(/\s+/);
  searchHits=[];
  return ["artists","tracks","albums"].map(kind=>{
    const matches=[];
    for(const item of data.model[kind]) {
      const name=cleanSearch(item.name), description=name+" "+cleanSearch(item.sub);
      if(words.every(w=>description.includes(w))) {
        matches.push({item,score:name===words.join(" ")?3:name.startsWith(words[0])?2:name.includes(words[0])?1:0});
      }
    }
    if(!matches.length) return "";
    matches.sort((a,b)=>b.score-a.score);
    return `<section><h3>${nouns[kind]} <small>${count.format(matches.length)}</small></h3>
      ${matches.slice(0,words[0]?8:3).map(({item})=>{
        const id=searchHits.push({item,kind})-1;
        return `<button type="button" class="history-row" data-act="searchHit" data-v="${id}">
          ${cover(item.name,kind,item.entry)}
          <span class="rank-title"><strong>${esc(item.name)}</strong><small>${esc(item.sub||duration(item.ms,true))}</small></span>
          <span class="rank-value">${plural(item.count,"escuta","escutas")}${icon("right")}</span></button>`;
      }).join("")}</section>`;
  }).join("") || empty("Nenhum resultado",query?"Tente outro nome de artista, faixa ou álbum.":"Importe seu histórico para pesquisar.","search");
}

function openSearch() {
  modal("Buscar no histórico",`<label class="search-box global-field">${icon("search")}<input id="global-search" type="search" maxlength="90" placeholder="Artista, faixa ou álbum" autocomplete="off" aria-label="Pesquisar em todo o histórico"></label>
    <p class="search-scope">Todos os períodos${isDemo()?" · Dados de exemplo":""}</p><div id="search-hits">${loading("Lendo o histórico…")}</div>`);
  const input=$("#global-search"), box=$("#search-hits");
  input.focus();
  let timer;
  async function paint() {
    const id=++searchRequest;
    try{
      const data=await completeHistory();
      if(!box.isConnected || id!==searchRequest || !dialog.open) return;
      box.innerHTML=paintSearch(data,input.value);
      hydrateArtwork();
    }catch(error){box.textContent=error.message;}
  }
  input.addEventListener("input",()=>{clearTimeout(timer);timer=setTimeout(paint,140);});
  input.addEventListener("keydown",event=>{
    if(event.key==="Enter" && input.value.trim()){
      event.preventDefault();clearTimeout(timer);
      paint().then(()=>{if(box.isConnected && dialog.open) $("button",box)?.focus();});
    }
  });
  paint();
}

function highlightBar(index) {
  const output=$("#rhythm-value");
  if(!output || !diaryBins[index]) return;
  output.innerHTML=rhythmValue(diaryBins[index]);
  for(const bar of document.querySelectorAll(".rhythm-bar")) bar.setAttribute("aria-pressed",String(+bar.dataset.v===index));
}
document.addEventListener("pointerover",event=>{
  const bar=event.target.closest?.(".rhythm-bar");
  if(bar && event.pointerType==="mouse") highlightBar(+bar.dataset.v);
});
document.addEventListener("focusin",event=>{
  if(event.target.matches?.(".rhythm-bar")) highlightBar(+event.target.dataset.v);
});
document.addEventListener("change",event=>{
  if(event.target.id==="jump-date" && event.target.value && event.target.validity.valid) fillCalendar(new Date(event.target.value+"T00:00:00"));
});
document.addEventListener("keydown",event=>{
  if((event.metaKey||event.ctrlKey)&&event.key.toLowerCase()==="k" && !dialog.open) {event.preventDefault();openSearch();}
});
