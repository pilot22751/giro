"use strict";

const artistCatalog = new Map();
const trackCatalog = new Map();
const releaseDates = new Map();
try {
  for(const [id,date] of JSON.parse(localStorage.getItem("giro-years")||"[]"))releaseDates.set(id,date);
} catch {}
function cacheRecording(id,result){
  trackCatalog.set(id,result);
  if(!result.release)return;
  releaseDates.set(id,result.release);
  while(releaseDates.size>5000)releaseDates.delete(releaseDates.keys().next().value);
  try{localStorage.setItem("giro-years",JSON.stringify([...releaseDates]));}catch{}
}
const includedPortraits = new Map(Object.entries(giroPortraits).map(([name,value]) => [GiroAnalytics.norm(name),value]));
const WEEKDAYS = ["Seg","Ter","Qua","Qui","Sex","Sáb","Dom"];
const PERCENT = new Intl.NumberFormat("pt-BR",{style:"percent",maximumFractionDigits:1});
const entityTrail = [];
let lifetimeMemo = null;
let listeningUnit = "ms";
let activeAnalysis = "rhythm";
let tableSorting = {kind:"artists", order:"ms"};
let hourSelection = null;

const entityView = () => entityTrail[entityTrail.length-1];
const pct = (part,total) => PERCENT.format(GiroAnalytics.frac(part,total));
const hourLabel = (hour) => String(hour).padStart(2,"0")+"h";
const shortMonth = new Intl.DateTimeFormat("pt-BR",{month:"short",year:"2-digit"});

function completeHistory() {
  const id=revision + "/" + isDemo();
  if (lifetimeMemo && lifetimeMemo.id===id) return lifetimeMemo.promise;
  const memo={id};
  memo.promise=dataFor(0,4102444800000).then(data => {
    const result={rows:data,model:makeModel(data)};
    memo.result=result;
    return result;
  }).catch(error => {
    if (lifetimeMemo===memo) lifetimeMemo=null;
    throw error;
  });
  lifetimeMemo=memo;
  return memo.promise;
}

function profileFor(name) {
  const id=GiroAnalytics.norm(name);
  return {...includedPortraits.get(id), ...artistCatalog.get(id)};
}

function entityAction(item, kind) {
  const view={item,kind,range:"all",limit:12,unit:"ms",hour:null,related:null};
  entityTrail.push(view);
  window.scrollTo(0,0);
  render();
  completeHistory().then(data => {
    if (!entityTrail.includes(view)) return;
    view.data=data;
    if (entityView()===view) render();
  }).catch(error => {
    view.error=error.message;
    if (entityView()===view) render();
  });
  resolveEntityMetadata(view);
}

function openEntityFromRow(row) {
  entityAction({id:GiroAnalytics.trackKey(row),name:row[2],sub:row[3],entry:row},"tracks");
}

async function resolveEntityMetadata(view, retry=false) {
  if (!view || (!native && !artworkEnabled())) return;
  const {kind,item}=view;
  const art=artRequest(kind,item.name,item.entry);
  const changed=requestArt(art,retry);
  const artist=kind==="artists"?item.name:item.sub;
  const id=GiroAnalytics.norm(artist);
  const metadata=artistCatalog.get(id);
  const redraw=()=>{if (entityView()===view && !dialog.open) render();};
  if (!native || !artworkEnabled()) { await changed;redraw();return; }
  if (kind==="artists" && (!metadata || retry || metadata.pending)) {
    const request=metadata?.pending || call("artistCatalog",{artist,title:item.entry[2],album:item.entry[4]});
    artistCatalog.set(id,{pending:request});
    request.then(profile=>artistCatalog.set(id,profile)).catch(()=>artistCatalog.set(id,{failed:true})).finally(redraw);
  }
  if (kind==="tracks" && (!trackCatalog.has(item.id) || retry)) {
    trackCatalog.set(item.id,{pending:true});
    call("trackCatalog",{title:item.name,artist,album:item.entry[4]})
      .then(result=>cacheRecording(item.id,result)).catch(()=>trackCatalog.set(item.id,{failed:true})).finally(redraw);
  }
  await changed;redraw();
}

function leaveEntity() {
  if (!entityTrail.length) return false;
  entityTrail.pop();
  window.scrollTo(0,0);
  render();
  return true;
}

function metricTile(label, value, sub="", tone="") {
  return `<article class="studio-metric ${tone}"><small>${esc(label)}</small><strong>${esc(value)}</strong>${sub ? `<p>${esc(sub)}</p>` : ""}</article>`;
}

function studioPanel(title, subtitle, body, extra="") {
  return `<section class="studio-panel ${extra}"><div class="studio-panel-head"><div><h2>${esc(title)}</h2>
    ${subtitle ? `<p>${esc(subtitle)}</p>` : ""}</div></div>${body}</section>`;
}

function seriesChart(series, unit="ms", compact=false) {
  if (!series.length) return empty("Sem série no período","Escolha um período com reproduções.","bars");
  const max=Math.max(1,...series.map(item=>item[unit]));
  return `<div class="studio-series ${compact?"compact":""}" style="--series-count:${series.length}">${series.map(item => {
    const label=shortMonth.format(item.at).replace(".","");
    const value=unit==="ms"?duration(item[unit],true):plural(item[unit],"reprodução","reproduções");
    return `<div class="series-column" tabindex="0" role="img" aria-label="${esc(label+", "+value)}" title="${esc(label+" · "+value)}">
      <span class="series-tip">${esc(value)}</span><span class="series-rail"><i style="height:${Math.max(2,Math.round(item[unit]/max*100))}%"></i></span>
      <small>${esc(label)}</small></div>`;
  }).join("")}</div>`;
}

function radialClock(stats, unit, selection, scope) {
  const top=GiroAnalytics.most(stats.hours,unit);
  const selected=selection===null ? top.i : selection;
  const picked=stats.hours[selected];
  const max=Math.max(1,top[unit]);
  const value=unit==="ms" ? duration(picked.ms,true) : count.format(picked.count);
  const label=unit==="ms" ? "tempo ouvido" : "reproduções";
  return `<div class="radial-layout"><div class="radial-chart" role="group" aria-label="Relógio de escuta por hora">
    ${stats.hours.map(h=>`<button type="button" class="radial-tick ${h.i===selected?"chosen":""}" style="--hour:${h.i};--fill:${Math.max(4,Math.round(h[unit]/max*100))}%"
      aria-label="${hourLabel(h.i)}, ${unit==="ms" ? duration(h.ms,true) : plural(h.count,"reprodução","reproduções")}" aria-pressed="${h.i===selected}" data-act="studio:hour" data-v="${scope}:${h.i}"><span></span></button>`).join("")}
    <div class="radial-core"><span>${hourLabel(selected)}</span><strong>${esc(value)}</strong><small>${label}</small></div>
    <span class="radial-label at-zero">00h</span><span class="radial-label at-six">06h</span>
    <span class="radial-label at-twelve">12h</span><span class="radial-label at-eighteen">18h</span></div>
    <div class="radial-ranking"><p class="radial-caption">HORÁRIOS MAIS ATIVOS</p>
      ${stats.hours.filter(h=>h[unit]>0).sort((a,b)=>b[unit]-a[unit]).slice(0,5).map(h=>`<button type="button" class="time-rank" data-act="studio:hour" data-v="${scope}:${h.i}"><span>${hourLabel(h.i)}</span>
        <i><i style="width:${Math.round(h[unit]/max*100)}%"></i></i><strong>${esc(unit==="ms"?duration(h.ms,true):count.format(h.count))}</strong></button>`).join("") || "<p>Sem atividade no período.</p>"}
    </div></div>`;
}

function heatmap(stats) {
  const max=Math.max(1,...stats.heat.map(row=>Math.max(...row)));
  return `<div class="heat-wrap"><div class="heat-grid" role="group" aria-label="Minutos por dia e hora">
    <span></span>${Array.from({length:24},(_,h)=>`<small>${h%3===0?hourLabel(h):""}</small>`).join("")}
    ${stats.heat.map((line,d)=>`<span class="heat-day">${WEEKDAYS[d]}</span>${line.map((ms,h)=>`<span role="img" class="heat-cell" style="--heat:${ms ? 0.14+0.86*ms/max : 0}" aria-label="${WEEKDAYS[d]} às ${hourLabel(h)}, ${duration(ms,true)}" title="${WEEKDAYS[d]} às ${hourLabel(h)} · ${duration(ms,true)}"></span>`).join("")}`).join("")}</div>
    <div class="heat-legend">Menos <i></i><i></i><i></i><i></i> Mais minutos</div></div>`;
}

function styleGroups(summary) {
  const measured=summary.flags.filter(flag=>flag.measured>0);
  if (!measured.length) return "";
  return studioPanel("Hábitos de reprodução","Percentuais calculados sobre os registros que trazem cada indicador.",
    `<div class="studio-kpis">${measured.map(flag=>metricTile(flag.name,pct(flag.count,flag.measured),
      `${count.format(flag.count)} de ${count.format(flag.measured)} registros`)).join("")}</div>`);
}

function rankedTable(items, kind, total, order=tableSorting.order, max=50) {
  if (!items.length) return empty("Nada para classificar","Escolha um período com dados dessa categoria.","bars");
  const sorted=[...rankEntries(items,order).values()].slice(0,max);
  return `<div class="table-wrap"><table class="studio-table"><thead><tr><th scope="col">#</th><th scope="col">Nome</th><th scope="col">Reproduções</th><th scope="col">Tempo</th><th scope="col">Participação</th></tr></thead><tbody>
    ${sorted.map(item=>{
      const i=listActions.push({type:"group",item,kind})-1;
      return `<tr><td>${item.rank}</td><td><button type="button" class="table-link" data-act="row" data-v="${i}">${cover(item.name,kind,item.entry)}<span>${esc(item.name)}${item.sub ? `<small>${esc(item.sub)}</small>`:""}</span></button></td>
        <td>${count.format(item.count)}</td><td>${duration(item.ms,true)}</td><td>${pct(item.count,total)}</td></tr>`;
    }).join("")}</tbody></table></div>`;
}

function statsCards(stats, data, compare) {
  const top=GiroAnalytics.most(stats.hours);
  const old=data.unknown || compare?.unknown ? 0 : compare?.ms;
  const difference=old ? (stats.ms-old)/old : null;
  const signed=difference===null ? "" : (difference>=0 ? "+" : "−")+PERCENT.format(Math.abs(difference));
  return `<div class="studio-kpis">
    ${metricTile("Tempo ouvido",data.unknown===data.total?"—":duration(stats.ms,true), data.unknown?"Há escutas sem duração":signed ? signed+" frente ao período anterior" : "No período selecionado","accent")}
    ${metricTile("Pico de escuta",top.ms ? hourLabel(top.i) : "—",top.ms ? duration(top.ms,true)+" nessa faixa horária":"Nenhum minuto registrado","mint")}
    ${metricTile("Regularidade",plural(stats.days,"dia","dias"),stats.streak ? "Maior sequência: "+plural(stats.streak,"dia","dias"):"Sem sequência","lime")}
    ${metricTile("Faixas diferentes",count.format(data.tracks.length),comparisonLabel(data.tracks.length,compare?.tracks.length),"olive")}
    ${metricTile("Reproduções",count.format(stats.count),comparisonLabel(stats.count,compare?.total),"accent")}
    ${metricTile("Artistas diferentes",count.format(data.artists.length),comparisonLabel(data.artists.length,compare?.artists.length),"lime")}
    ${metricTile("Álbuns diferentes",count.format(data.albums.length),comparisonLabel(data.albums.length,compare?.albums.length),"mint")}
  </div>`;
}

function comparisonLabel(current,previous) {
  if (previous===undefined) return "";
  if (!previous) return current ? "Sem registros no recorte anterior" : "Sem mudança";
  const change=(current-previous)/previous;
  return `${change>=0?"+":"−"}${PERCENT.format(Math.abs(change))} frente ao período anterior`;
}

// Calendar periods end at the latest observation if the archive stops partway
// through the selected period. Keep local wall-clock time across DST changes.
const chartRace={kind:"artists",unit:"count",filter:"all",limit:20};
let compareMemo;
const raceDate=new Intl.DateTimeFormat("pt-BR",{day:"2-digit",month:"2-digit",year:"2-digit"});

function analysisWindows(period,at,latest) {
  if (!latest) return null;
  let [start,end]=spanFor(period,at);
  if (period==="all") {
    end=daysLater(new Date(latest),1);
    start=daysLater(end,-28);
  }
  if (latest<+start) return null;
  const before=period==="all"?[daysLater(start,-28),start]:spanFor(period,daysLater(start,-1));
  const after=[start,end];
  const partial=latest<+end-1;
  let clipped=false;
  if (partial) {
    const last=new Date(latest);
    const day=d=>Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/86400000;
    const offset=day(last)-day(start);
    const other=daysLater(before[0],offset);
    other.setHours(last.getHours(),last.getMinutes(),last.getSeconds(),last.getMilliseconds());
    if (other>=before[1]) {
      // A month can run longer than the preceding one (e.g. March after February).
      after[1]=daysLater(start,day(before[1])-day(before[0]));
      clipped=true;
    } else {
      before[1]=new Date(+other+1);
      after[1]=new Date(latest+1);
    }
  }
  return {before,after,partial,clipped};
}

function analysisRequest() {
  if (!model || !model.total || (state.period==="all" && activeAnalysis!=="compare")) return null;
  const latest=(isDemo()?demoRows[0]?.[0]:info.max) || rows[0]?.[0];
  const windows=analysisWindows(state.period,state.at,latest);
  if (!windows) return null;
  const id=[state.period,...windows.before.map(Number),...windows.after.map(Number),revision,isDemo()].join("/");
  const earliest=isDemo()?demoRows[demoRows.length-1][0]:info.min;
  return {id,...windows,shortHistory:earliest>+windows.before[0]};
}

function prepareAnalysis() {
  if (state.tab!=="analysis" || !["compare","rhythm"].includes(activeAnalysis)) return;
  const request=analysisRequest();
  if (!request || compareMemo?.id===request.id) return;
  const memo=compareMemo={...request};
  const currentRows=rows, currentModel=model;
  const rolling=state.period==="all";
  const extract=([a,b])=>currentRows.filter(row=>row[0]>=+a && row[0]<+b);
  (rolling ? Promise.resolve(extract(memo.before)):dataFor(...memo.before.map(Number)))
    .then(data=>{
      if (memo!==compareMemo) return;
      memo.previous=makeModel(data);
      memo.current=rolling || memo.clipped ? makeModel(extract(memo.after)) : currentModel;
    }).catch(()=>{memo.failed=true;}).finally(()=>{
      if (memo===compareMemo && state.tab==="analysis" && !entityView() &&
        ["rhythm","compare"].includes(activeAnalysis) && analysisRequest()?.id===memo.id) render();
    });
}

function raceList(previous,current,kind,unit) {
  const ranks=data=>rankEntries(data[kind].filter(item=>item[unit]>0),unit);
  const old=ranks(previous), fresh=ranks(current), items=[];
  for (const item of fresh.values()) {
    const past=old.get(item.id);
    const delta=past?past.rank-item.rank:0;
    items.push({item,past,delta,category:!past?"in":delta>0?"up":delta<0?"down":"same"});
  }
  for (const past of old.values()) {
    if (!fresh.has(past.id)) items.push({item:null,past,delta:0,category:"out"});
  }
  return items;
}

function raceRange([start,end]) {
  const last=new Date(+end-1);
  return raceDate.format(start)+(+midnight(last)===+start?"":" – "+raceDate.format(last));
}

function raceLine(entry,high) {
  const {kind,unit}=chartRace;
  const {item,past,delta,category}=entry;
  const subject=item || past;
  const id=listActions.push({type:"group",item:subject,kind})-1;
  const value=row=>!row?"—":unit==="count"?count.format(row.count):row.ms<60000?"&lt;1min":duration(row.ms,true);
  const movement=category==="in"?"Entrou":category==="out"?"Saiu":delta?
    (delta>0?"↑ ":"↓ ")+count.format(Math.abs(delta)):"Igual";
  const rank=row=>row?"#"+count.format(row.rank):"—";
  return `<button class="race-line" type="button" data-act="row" data-v="${id}">
    ${cover(subject.name,kind,subject.entry)}
    <span class="race-title"><strong>${esc(subject.name)}</strong>
      ${subject.sub?`<small>${esc(subject.sub)}</small>`:""}
      <span class="race-shift">${rank(past)} → ${rank(item)} <b class="race-${category}">${movement}</b></span></span>
    <span class="race-values">${[past,item].map(x=>`<span><i style="width:${x?100*x[unit]/high:0}%" aria-hidden="true"></i>${value(x)}</span>`).join("")}</span></button>`;
}

function racePanel(memo) {
  if (memo?.failed) return empty("Falha ao consultar o histórico","Os dados locais continuam salvos.","bars",
    button("Tentar de novo","refresh","studio:retryComparison","secondary small"));
  if (!memo?.current) return loading("Comparando períodos…");
  const {kind,unit,filter,limit}=chartRace;
  const {previous,current,before,after}=memo;
  const amount=data=>unit==="count"?plural(data.total,"reprodução","reproduções"):
    data.unknown===data.total?"Sem duração":duration(data.ms,true);
  const summary=`<div class="race-windows">${[previous,current].map((data,i)=>`<article>
    <span>${i?"Atual":"Anterior"}</span><strong>${data.total?amount(data):"Sem escutas"}</strong>
    <small>${raceRange(i?after:before)}</small></article>`).join("")}</div>`;
  const note= [
    state.period==="all" ? "As últimas quatro semanas do histórico e as quatro anteriores." : "",
    memo.clipped ? "O período anterior foi mais curto. Comparamos apenas os dias em comum." :
      memo.partial ? "Períodos parciais até "+clock.format(+after[1]-1)+", horário da última escuta registrada." : "",
    previous.total && memo.shortHistory ?
      "O início do histórico pode cobrir só parte do período anterior." : "",
    unit==="ms" && (current.estimated || previous.estimated) ? "O tempo inclui estimativas." : "",
    unit==="ms" && (current.unknown || previous.unknown) ? "Escutas sem duração não entram na classificação por tempo." : ""
  ].filter(Boolean).join(" ");
  const controls=`<div class="race-controls">
    <div class="chips" role="group" aria-label="Categoria do ranking">${["artists","tracks","albums"].map(k=>chip(nouns[k],"studio:raceKind",k,kind===k)).join("")}</div>
    <div class="chips" role="group" aria-label="Critério do ranking">${chip("Reproduções","studio:raceUnit","count",unit==="count")}${chip("Minutos","studio:raceUnit","ms",unit==="ms")}</div>
    </div>${summary}${note?`<p class="race-note">${esc(note)}</p>`:""}`;
  if (!previous.total || !current.total) return controls+empty("Faltam escutas para comparar","Escolha outra data ou um período menor.","calendar");
  const entries=raceList(previous,current,kind,unit);
  if (!entries.some(x=>x.past) || !entries.some(x=>x.item)) {
    return controls+empty("Dados insuficientes",`Selecione outra categoria ou outro critério. Faltam dados de ${nouns[kind].toLowerCase()} em um dos períodos.`);
  }
  const labels={all:"Top atual",up:"Subiram",down:"Caíram",in:"Entraram",out:"Saíram"};
  const matches=entries.filter(x=>filter==="all"?!!x.item:x.category===filter);
  if (filter==="up" || filter==="down") matches.sort((a,b)=>Math.abs(b.delta)-Math.abs(a.delta));
  const high=entries.reduce((best,x)=>Math.max(best,x.item?.[unit]||0,x.past?.[unit]||0),1);
  return controls+`<div class="chips race-filters" role="group" aria-label="Mudança de posição">${Object.entries(labels).map(([k,label])=>
    chip(label,"studio:raceFilter",k,k===filter)).join("")}</div>
    <p class="race-note">${plural(matches.length,"resultado","resultados")} · Empates dividem posição. As barras mostram ${unit==="ms"?"tempo ouvido":"reproduções"} antes e agora.</p>
    <div class="race-list">${matches.slice(0,limit).map(x=>raceLine(x,high)).join("") || empty("Nenhuma mudança desse tipo","Experimente outro filtro.","bars")}</div>
    ${matches.length>limit?button("Mostrar mais","right","studio:raceMore","secondary small"):""}`;
}

function analysisScreen() {
  const [start,end]=spanFor(state.period,state.at);
  const request=analysisRequest();
  const memo=request?.id===compareMemo?.id ? compareMemo : null;
  let body;
  if (!rows.length) body=studioPanel("Sem atividade",spanLabel(),
    empty("Histórico vazio neste recorte","Escolha outro período ou importe seu arquivo.","calendar",button("Biblioteca","library","tab","secondary small","library")));
  else if (activeAnalysis==="compare") {
    body=studioPanel("Movimento no ranking","Compare suas escutas entre dois períodos.",racePanel(memo),"race-panel");
  }
  else if (activeAnalysis==="trends") body=trendSection(rows,[start,end]);
  else if (activeAnalysis==="tables") {
    const kind=tableSorting.kind;
    body=studioPanel("Ranking detalhado","Participação no total de reproduções do período.",
      `<div class="studio-filters"><div class="chips">${["artists","tracks","albums","genres"].map(v=>chip(nouns[v],"studio:table",v,v===kind)).join("")}</div>
      <div class="chips">${chip("Por minutos","studio:sort","ms",tableSorting.order==="ms")}${chip("Por reproduções","studio:sort","count",tableSorting.order==="count")}</div></div>
      ${rankedTable(model[kind],kind,model.total)}`);
  } else {
    const stats=GiroAnalytics.summarize(rows,[+start,+end]);
    const prev=memo?.current && !memo.clipped && !memo.shortHistory ? memo.previous : null;
    body=statsCards(stats,model,prev)+
      (memo?.current && memo.shortHistory ? '<p class="race-note">O histórico não cobre todo o período anterior para calcular a variação.</p>' : "")+
      (prev && memo.partial ? `<p class="race-note">Comparação até ${clock.format(+memo.after[1]-1)}, horário da última escuta no histórico.</p>` : "")+
      studioPanel("Relógio de escuta","Explore as 24 horas do dia.",`<div class="chips clock-switch">
      ${chip("Minutos","studio:unit","ms",listeningUnit==="ms")}${chip("Reproduções","studio:unit","count",listeningUnit==="count")}</div>
      ${radialClock(stats,listeningUnit,hourSelection,"analysis")}`) +
      studioPanel("Mapa da semana","Tempo ouvido distribuído por hora local e dia da semana.",heatmap(stats)) +
      studioPanel("Escutas por dia da semana",listeningUnit==="ms"?"Tempo ouvido":"Reproduções",weekdayChart(stats,listeningUnit)) +
      (stats.months.length>1 ? studioPanel("Evolução mensal","Tempo ouvido em cada mês com atividade.",seriesChart(stats.months.slice(-18), listeningUnit)) : "") +
      insightCards(stats,model) + styleGroups(stats) +
      '<p class="studio-method">Os horários de duração são estimados a partir do fim e do tempo ouvido de cada reprodução.</p>';
  }
  return welcome("Análise","Descubra onde, quando e quanto você ouviu.")+periodBar()+
    `<div class="studio-subnav chips" aria-label="Seções de análise">${chip("Ritmo","studio:analysis","rhythm",activeAnalysis==="rhythm")}
    ${chip("Rankings","studio:analysis","tables",activeAnalysis==="tables")}
    ${chip("Evolução","studio:analysis","trends",activeAnalysis==="trends")}
    ${chip("Comparar","studio:analysis","compare",activeAnalysis==="compare")}</div>${body}`;
}

function weekdayChart(stats,unit) {
  const max=Math.max(1,...stats.week.map(d=>d[unit]));
  return `<div class="weekday-chart">${stats.week.map(d=>`<div><span>${WEEKDAYS[d.i]}</span><i><i style="width:${Math.round(d[unit]/max*100)}%"></i></i><strong>${unit==="ms"?duration(d.ms,true):count.format(d.count)}</strong></div>`).join("")}</div>`;
}

function insightCards(stats,data) {
  const day=stats.busiestDay;
  const artist=data.artists[0];
  const tracks=data.tracks.length;
  const average=stats.count>data.unknown ? stats.ms/(stats.count-data.unknown) : 0;
  return studioPanel("Cartões de descoberta","Destaques calculados sobre o recorte atual.",
    `<div class="discovery-grid">
    ${insight("calendar","",day ? fullDay.format(day.at) : "—",day ? duration(day.ms,true)+" no seu dia mais ouvido":"Nenhum dia ativo")}
    ${insight("mic","green",artist ? pct(artist.count,stats.count) : "—",artist ? "Participação de "+artist.name+" nas suas reproduções":"Nenhum artista registrado")}
    ${insight("repeat","amber",(tracks ? (stats.count/tracks).toLocaleString("pt-BR",{maximumFractionDigits:1}) : "0")+"×","Média de reproduções por faixa")}
    ${insight("time","",duration(average,true),"Tempo médio por reprodução")}
    </div>`);
}

function entityScreen() {
  const view=entityView();
  const {item,kind}=view;
  const artist=kind==="artists"?item.name:item.sub;
  const profile=profileFor(artist);
  const recording=kind==="tracks"?trackCatalog.get(item.id)||{}:{};
  const descriptor=artInfo(artRequest(kind,item.name,item.entry));
  const image=cover(item.name,kind,item.entry,"entity-picture");
  const catalogLink=kind==="artists"?profile.catalog:recording.catalog;
  const links=artworkCredit(descriptor)+(catalogLink && catalogLink!==descriptor.source ?
    `<div class="source-credit">${button("Dados no MusicBrainz","link","catalogLink","quiet small",catalogLink)}</div>` : "");
  const genre=kind==="artists" && !isDemo() ? button("Editar gêneros","layers","studio:genre","secondary small") : "";
  const spotify=kind==="tracks" && item.entry[5] ? button("Abrir no Spotify","spotify","open","green small",item.entry[5]) : "";
  const artistLink=kind!=="artists" ? button(artist,"mic","studio:artist","secondary small") : "";
  const label={artists:"ARTISTA",tracks:"FAIXA",albums:"ÁLBUM"}[kind];
  const title=esc(item.name);
  const trackInfo=kind==="tracks" ? [artist,item.entry[4]].filter(Boolean).join(" · ") : kind==="albums" ? artist : [profile.description,profile.area].filter(Boolean).join(" · ");
  const header=`<button type="button" class="entity-back" data-act="studio:back">${icon("left")} Voltar</button>
    <section class="entity-hero entity-has-art">${image}
      <div class="entity-intro"><span class="eyebrow">${label} ${isDemo()?"· DADOS DE EXEMPLO":""}</span><h1>${title}</h1>
        ${trackInfo ? `<p>${esc(trackInfo)}</p>` : ""}<div class="actions">${artistLink}${genre}${spotify}${collectionButtons(item,kind)}</div>
      </div></section>${links}`;
  if (view.error) return header+empty("Falha ao carregar histórico",view.error,"music");
  if (!view.data) return header+loading();
  if (!view.fullMatches) view.fullMatches=view.data.rows.filter(row=>matchesGroup(row,kind,item.id));
  const [start,end]=spanFor(state.period,state.at);
  const selected=view.range==="all"?view.fullMatches:view.fullMatches.filter(row=>row[0]>=+start && row[0]<+end);
  const base=view.range==="all"?view.data.rows:rows;
  const aggregate=view.range==="all"?view.data.model:model;
  const data=makeModel(selected);
  const stats=GiroAnalytics.summarize(selected,view.range==="all"?null:[+start,+end]);
  const index=aggregate[kind].findIndex(candidate=>candidate.count===selected.length);
  const top=GiroAnalytics.most(stats.hours);
  const originalFirst=view.fullMatches.length ? view.fullMatches[view.fullMatches.length-1][0] : null;
  const gap=GiroAnalytics.releaseDistance(recording.release,originalFirst);
  const genres=[...new Set([...(data.genres.map(g=>g.name)),...(profile.genres || [])])];
  const toolbar=`<div class="entity-toolbar"><div class="chips">${chip("Histórico todo","studio:entityRange","all",view.range==="all")}
    ${state.period!=="all" ? chip(capital(spanLabel()),"studio:entityRange","period",view.range==="period") : ""}</div>
     ${artworkEnabled() && (!artUrl(descriptor.photo) || descriptor.illustrates==="album") && !descriptor.pending ? button("Buscar imagem","refresh","studio:catalog","secondary small") : ""}</div>`;
  if (!selected.length) return header+toolbar+studioPanel("Sem escutas nesse recorte","Use o histórico todo para explorar.",empty("Sem reproduções","Escolha o histórico todo."));
  const details=`<div class="studio-kpis">
    ${metricTile("Reproduções",count.format(stats.count),index>=0?"#"+(index+1)+" no seu ranking":"","accent")}
    ${metricTile("Tempo ouvido",duration(stats.ms,true),plural(stats.days,"dia com escuta","dias com escuta"),"mint")}
    ${metricTile("Participação",pct(stats.count,base.length),"Das reproduções no recorte","lime")}
    ${metricTile("Pico por minutos",top.ms ? hourLabel(top.i) : "—",top.ms ? duration(top.ms,true)+" nesse horário":"","olive")}
    </div>`;
  const facts=`<div class="discovery-grid">
    ${insight("calendar","","Primeira escuta",fullDay.format(stats.first))}
    ${insight("time","green","Última escuta",fullDay.format(stats.last))}
    ${insight("repeat","amber","Maior sequência",plural(stats.streak,"dia seguido","dias seguidos"))}
    ${kind==="tracks" && recording.release ? insight("spark","","Lançamento no catálogo",recording.release.split("-").reverse().join("/")) : ""}
    ${kind==="tracks" && recording.length ? insight("music","green","Duração da gravação",duration(recording.length,true)) : ""}
    ${kind==="tracks" ? insight("time","","Duração média da sua escuta",data.unknown===stats.count?"—":duration(stats.ms/(stats.count-data.unknown),true)) : ""}
    ${gap!==null && originalFirst!==null ? insight("spark","amber",gap===0?"Você ouviu no lançamento":plural(gap,"dia depois do lançamento","dias depois do lançamento"),"Com base na sua primeira escuta salva e na data do MusicBrainz.") : ""}
    </div>`;
  const topTracks=kind!=="tracks" ? studioPanel(kind==="albums"?"Faixas do álbum":"Faixas mais ouvidas","Toque para abrir a página da faixa.",rankedTable(data.tracks,"tracks",data.total,"count",12)) : "";
  const otherTracks=kind==="tracks" ? (view.otherTracks || (view.otherTracks=makeModel(
    view.data.rows.filter(row=>key(row[3])===key(artist)).filter(row=>GiroAnalytics.trackKey(row)!==item.id)).tracks)) : [];
  const moreMusic=otherTracks.length ? studioPanel("Mais do mesmo artista","Outras faixas desse artista no seu histórico.",
    rankedTable(otherTracks,"tracks",view.data.model.total,"count",6)) : "";
  const topAlbums=kind==="artists" && data.albums.length ? studioPanel("Álbuns mais ouvidos","Reproduções do artista por álbum.",rankedTable(data.albums,"albums",data.total,"count",8)) : "";
  if (kind==="artists" && !view.related) view.related=GiroAnalytics.relatedArtists(view.data.rows,item.name);
  const related=kind==="artists" && view.related.length ? studioPanel("Outros artistas na mesma escuta","Quem apareceu nos mesmos dias no seu histórico.",
    `<div class="similar-grid">${view.related.map(related=>{
      const id=listActions.push({type:"group",kind:"artists",item:{id:key(related.name),name:related.name,entry:related.row}})-1;
      return `<button type="button" class="similar-card" data-act="row" data-v="${id}">${cover(related.name,"artists",related.row)}<strong>${esc(related.name)}</strong><small>${plural(related.together,"dia em comum","dias em comum")}</small></button>`;
    }).join("")}</div>`) : "";
  return header+toolbar+listenNote(data)+details+studioPanel("Sua história",view.range==="all"?"Em todo o histórico":spanLabel(),facts+
    (genres.length ? `<div class="studio-genres">${genres.slice(0,12).map(g=>`<span>${esc(g)}</span>`).join("")}</div>`:""))+
    topTracks+topAlbums+
    studioPanel("Ritmo de escuta","Compare os minutos e o número de reproduções por horário.",
      `<div class="chips clock-switch">${chip("Minutos","studio:entityUnit","ms",view.unit==="ms")}${chip("Reproduções","studio:entityUnit","count",view.unit==="count")}</div>`
      +radialClock(stats,view.unit,view.hour,"entity"))+
    (stats.months.length>1 ? studioPanel("Evolução mensal","Até os últimos 18 meses com escutas.",seriesChart(stats.months.slice(-18))) : "")+
    styleGroups(stats)+related+moreMusic+
    studioPanel("Reproduções individuais","Do registro mais recente ao mais antigo.",
      `<div class="table-wrap"><table class="studio-table"><thead><tr><th>Data</th><th>Faixa</th><th>Tempo ouvido</th><th>Finalização</th><th>Origem</th></tr></thead><tbody>
      ${selected.slice(0,view.limit).map(row=>`<tr><td>${shortDate.format(row[0])} · ${clock.format(row[0])}</td>
        <td>${kind!=="tracks"?trackButton(row,true):esc(row[2])}</td><td>${row[10]===2?"Sem duração":(row[10]===1?"≈ ":"")+duration(row[1],true)}</td><td>${esc(endReason(row))}</td><td>${row[9]===1?"ListenBrainz":isDemo()?"Exemplo":"Arquivo"}</td></tr>`).join("")}
      </tbody></table></div>${selected.length>view.limit ? button("Mostrar mais","right","studio:entityMore","secondary small") : ""}`);
}

function endReason(row) {
  if (row[7] & 2) return "Pulada";
  if (row[8]==="trackdone") return "Concluída";
  if (row[8]==="fwdbtn" || row[8]==="backbtn") return "Mudança de faixa";
  if (row[8]==="endplay" || row[8]==="logout") return "Sessão encerrada";
  return row[7] & 1 ? "Sem pulo registrado" : "—";
}

async function studioAction(action,value) {
  const view=entityView();
  switch (action) {
    case "back": leaveEntity();return;
    case "analysis": activeAnalysis=value;render();return;
    case "retryComparison": compareMemo=null;render();return;
    case "raceKind": chartRace.kind=value;chartRace.limit=20;render();return;
    case "raceUnit": chartRace.unit=value;chartRace.limit=20;render();return;
    case "raceFilter": chartRace.filter=value;chartRace.limit=20;render();return;
    case "raceMore": chartRace.limit+=20;render();return;
    case "unit": listeningUnit=value;hourSelection=null;render();return;
    case "table": tableSorting.kind=value;render();return;
    case "sort": tableSorting.order=value;render();return;
    case "entityRange": view.range=value;view.hour=null;view.limit=12;render();return;
    case "entityUnit": view.unit=value;view.hour=null;render();return;
    case "entityMore": view.limit+=20;render();return;
    case "catalog": await resolveEntityMetadata(view,true);return;
    case "genre": dialogArtist=view.item;genreModal();return;
    case "artist": entityAction({id:key(view.item.sub),name:view.item.sub,entry:view.item.entry},"artists");return;
    case "hour": {
      const [scope,hour]=value.split(":");
      if (scope==="entity" && view) view.hour=Number(hour);
      else hourSelection=Number(hour);
      const selector=`[data-act="studio:hour"][data-v="${scope}:${hour}"]`;
      render();
      const target=$(selector);
      if (target) target.focus({preventScroll:true});
      return;
    }
  }
}
