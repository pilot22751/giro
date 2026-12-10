"use strict";

const artistCatalog = new Map();
const trackCatalog = new Map();
const includedPortraits = new Map(Object.entries(giroPortraits).map(([name,value]) => [GiroAnalytics.norm(name),value]));
const WEEKDAYS = ["Seg","Ter","Qua","Qui","Sex","Sáb","Dom"];
const PERCENT = new Intl.NumberFormat("pt-BR",{style:"percent",maximumFractionDigits:1});
const entityTrail = [];
let lifetimeMemo = null;
let portraitObserver = null;
let portraitLoading = false;
let listeningUnit = "ms";
let activeAnalysis = "rhythm";
let quizSession = null;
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

function portrait(url, alt="", extraClass="") {
  if (!/^(?:__)?portraits\/[a-zA-Z0-9-]+\.jpg$/.test(url || "")) return "";
  return `<img class="${extraClass}" src="${esc(url)}" alt="${esc(alt)}" decoding="async">`;
}

function hydratePortraits() {
  if (portraitObserver) portraitObserver.disconnect();
  const cards=[...main.querySelectorAll("[data-portrait]")];
  for (const node of cards) {
    const name=node.dataset.portrait;
    const match=profileFor(name);
    if (match.photo) node.innerHTML=portrait(match.photo);
  }
  if (!native || typeof IntersectionObserver==="undefined" || isDemo()) return;
  portraitObserver=new IntersectionObserver((entries) => {
    for (const entry of entries) entry.target.dataset.seen=entry.isIntersecting?"on":"off";
    loadNextPortrait();
  },{rootMargin:"100px"});
  for (const node of cards) if (!node.querySelector("img")) portraitObserver.observe(node);
}

async function loadNextPortrait() {
  if (portraitLoading || !native) return;
  const node=[...main.querySelectorAll('[data-portrait][data-seen="on"]')]
    .find(item=>!artistCatalog.has(GiroAnalytics.norm(item.dataset.portrait)) && !profileFor(item.dataset.portrait).photo);
  if (!node) return;
  portraitLoading=true;
  const name=node.dataset.portrait;
  const id=GiroAnalytics.norm(name);
  const request=call("artistCatalog",{artist:name});
  artistCatalog.set(id,{pending:request});
  try {
    artistCatalog.set(id,await request);
    for (const card of main.querySelectorAll("[data-portrait]")) {
      if (GiroAnalytics.norm(card.dataset.portrait)===id && profileFor(name).photo) card.innerHTML=portrait(profileFor(name).photo);
    }
  } catch (_error) {
    artistCatalog.set(id,{failed:true});
  } finally {
    portraitLoading=false;
    loadNextPortrait();
  }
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
  if (!native || !view) return;
  const {kind,item}=view;
  const artist=kind==="artists"?item.name:item.sub;
  if (isDemo()) return;
  const id=GiroAnalytics.norm(artist);
  const known=artistCatalog.get(id);
  if (!known || known.pending || retry) {
    const request=known && known.pending ? known.pending : call("artistCatalog",{artist});
    artistCatalog.set(id,{pending:request});
    try { artistCatalog.set(id,await request); }
    catch(error) { artistCatalog.set(id,{failed:true,error:error.message}); }
    if (entityView()===view) render();
  }
  if (kind==="tracks" && (!trackCatalog.has(item.id) || retry)) {
    trackCatalog.set(item.id,{pending:true});
    if (entityView()===view) render();
    try {
      trackCatalog.set(item.id,await call("trackCatalog",{title:item.name,artist:item.sub,album:item.entry[4]}));
    } catch(error) { trackCatalog.set(item.id,{failed:true,error:error.message}); }
    if (entityView()===view) render();
  }
}

function leaveEntity() {
  if (!entityTrail.length) return false;
  entityTrail.pop();
  window.scrollTo(0,0);
  render();
  return true;
}

function sourceCredits(profile, catalogLink) {
  const link=profile.source || catalogLink;
  if (!link) return "";
  const label=profile.source ? [profile.credit,profile.license].filter(Boolean).join(" · ") : "";
  return `<div class="source-credit">${label ? `<span>Foto por ${esc(label)}</span>` : ""}
    ${button(profile.source?"Wikimedia Commons":"MusicBrainz","link","catalogLink","quiet small",link)}
    ${catalogLink && profile.source ? button("MusicBrainz","link","catalogLink","quiet small",catalogLink) : ""}
    ${profile.licenseUrl ? button("Licença","link","catalogLink","quiet small",profile.licenseUrl) : ""}</div>`;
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
  const sorted=items.slice().sort((a,b)=>b[order]-a[order] || b.count-a.count).slice(0,max);
  return `<div class="table-wrap"><table class="studio-table"><thead><tr><th scope="col">#</th><th scope="col">Nome</th><th scope="col">Reproduções</th><th scope="col">Tempo</th><th scope="col">Participação</th></tr></thead><tbody>
    ${sorted.map((item,index)=>{
      const i=listActions.push({type:"group",item,kind})-1;
      return `<tr><td>${index+1}</td><td><button type="button" class="table-link" data-act="row" data-v="${i}">${cover(item.name,kind)}<span>${esc(item.name)}${item.sub ? `<small>${esc(item.sub)}</small>`:""}</span></button></td>
        <td>${count.format(item.count)}</td><td>${duration(item.ms,true)}</td><td>${pct(item.count,total)}</td></tr>`;
    }).join("")}</tbody></table></div>`;
}

function statsCards(stats, data, compare) {
  const top=GiroAnalytics.most(stats.hours);
  const old=compare && compare.ms;
  const difference=old ? (stats.ms-old)/old : null;
  const signed=difference===null ? "" : (difference>=0 ? "+" : "−")+PERCENT.format(Math.abs(difference));
  return `<div class="studio-kpis">
    ${metricTile("Tempo ouvido",duration(stats.ms,true), signed ? signed+" frente ao período anterior" : "No período selecionado","violet")}
    ${metricTile("Pico de escuta",top.ms ? hourLabel(top.i) : "—",top.ms ? duration(top.ms,true)+" nessa faixa horária":"Nenhum minuto registrado","rose")}
    ${metricTile("Regularidade",plural(stats.days,"dia","dias"),stats.streak ? "Maior sequência: "+plural(stats.streak,"dia","dias"):"Sem sequência","lime")}
    ${metricTile("Repertório",count.format(data.tracks.length),plural(data.artists.length,"artista","artistas"),"amber")}
  </div>`;
}

function comparisonSpan() {
  if (state.period==="all") return null;
  const current=spanFor(state.period,state.at);
  return spanFor(state.period,daysLater(current[0],-1));
}

let compareMemo;
function prepareAnalysis() {
  if (state.tab!=="analysis" || !model) return;
  const span=comparisonSpan();
  if (!span) return;
  const cacheId=+span[0]+"/"+(+span[1])+"/"+revision+"/"+isDemo();
  if (compareMemo && compareMemo.id===cacheId) return;
  const memo={id:cacheId, data:null, view:spanLabel()};
  compareMemo=memo;
  dataFor(+span[0],+span[1]).then(data=>{
    memo.data=data;
    if (state.tab==="analysis" && !entityView() && activeAnalysis==="rhythm" && memo===compareMemo) render();
  }).catch(()=>{});
}

function analysisScreen() {
  const stamp=revision+"/"+spanLabel()+"/"+state.period+"/"+isDemo();
  const [start,end]=spanFor(state.period,state.at);
  const stats=GiroAnalytics.summarize(rows,[+start,+end]);
  let body;
  if (!rows.length) body=studioPanel("Sem atividade",spanLabel(),
    empty("Histórico vazio neste recorte","Escolha outro período ou importe seu arquivo.","calendar",button("Biblioteca","library","tab","secondary small","library")));
  else if (activeAnalysis==="quiz") body=quizScreen(stamp,stats);
  else if (activeAnalysis==="tables") {
    const kind=tableSorting.kind;
    body=studioPanel("Ranking detalhado","Participação no total de reproduções do período.",
      `<div class="studio-filters"><div class="chips">${["artists","tracks","albums","genres"].map(v=>chip(nouns[v],"studio:table",v,v===kind)).join("")}</div>
      <div class="chips">${chip("Por minutos","studio:sort","ms",tableSorting.order==="ms")}${chip("Por reproduções","studio:sort","count",tableSorting.order==="count")}</div></div>
      ${rankedTable(model[kind],kind,model.total)}`);
  } else {
    const compare=comparisonSpan();
    const id=compare ? +compare[0]+"/"+(+compare[1])+"/"+revision+"/"+isDemo() : "";
    const prev=compareMemo && compareMemo.id===id && compareMemo.data ? GiroAnalytics.summarize(compareMemo.data) : null;
    body=statsCards(stats,model,prev)+
      studioPanel("Relógio de escuta","Explore as 24 horas do dia.",`<div class="chips clock-switch">
      ${chip("Minutos","studio:unit","ms",listeningUnit==="ms")}${chip("Reproduções","studio:unit","count",listeningUnit==="count")}</div>
      ${radialClock(stats,listeningUnit,hourSelection,"analysis")}`) +
      studioPanel("Mapa da semana","Tempo ouvido distribuído por hora local e dia da semana.",heatmap(stats)) +
      studioPanel("Minutos por dia da semana","Uma visão da regularidade das suas escutas.",weekdayChart(stats)) +
      (stats.months.length>1 ? studioPanel("Evolução mensal","Tempo ouvido em cada mês com atividade.",seriesChart(stats.months.slice(-18))) : "") +
      insightCards(stats,model) + styleGroups(stats) +
      '<p class="studio-method">Os horários de duração são estimados a partir do fim e do tempo ouvido de cada reprodução.</p>';
  }
  return welcome("Análise","Descubra onde, quando e quanto você ouviu.")+periodBar()+
    `<div class="studio-subnav chips" aria-label="Seções de análise">${chip("Ritmo","studio:analysis","rhythm",activeAnalysis==="rhythm")}
    ${chip("Rankings","studio:analysis","tables",activeAnalysis==="tables")}
    ${chip("Quiz musical","studio:analysis","quiz",activeAnalysis==="quiz")}</div>${body}`;
}

function weekdayChart(stats) {
  const max=Math.max(1,...stats.week.map(d=>d.ms));
  return `<div class="weekday-chart">${stats.week.map(d=>`<div><span>${WEEKDAYS[d.i]}</span><i><i style="width:${Math.round(d.ms/max*100)}%"></i></i><strong>${duration(d.ms,true)}</strong></div>`).join("")}</div>`;
}

function insightCards(stats,data) {
  const day=stats.busiestDay;
  const artist=data.artists[0];
  const tracks=data.tracks.length;
  const average=stats.count ? stats.ms/stats.count : 0;
  return studioPanel("Cartões de descoberta","Destaques calculados sobre o recorte atual.",
    `<div class="discovery-grid">
    ${insight("calendar","",day ? fullDay.format(day.at) : "—",day ? duration(day.ms,true)+" no seu dia mais ouvido":"Nenhum dia ativo")}
    ${insight("mic","green",artist ? pct(artist.count,stats.count) : "—",artist ? "Participação de "+artist.name+" nas suas reproduções":"Nenhum artista registrado")}
    ${insight("repeat","amber",(tracks ? (stats.count/tracks).toLocaleString("pt-BR",{maximumFractionDigits:1}) : "0")+"×","Média de reproduções por faixa")}
    ${insight("time","",duration(average,true),"Tempo médio por reprodução")}
    </div>`);
}

function quizScreen(stamp, stats) {
  if (!quizSession || quizSession.stamp!==stamp) quizSession={stamp,questions:GiroAnalytics.quiz(model,stats),index:0,answered:[],selected:null};
  const quiz=quizSession;
  const question=quiz.questions[quiz.index];
  if (!quiz.questions.length) return studioPanel("Quiz musical","Perguntas sobre suas próprias escutas.",
    empty("Precisamos de mais variedade","Aumente o período ou importe mais faixas para montar perguntas com opções diferentes.","spark"));
  const score=quiz.answered.filter(Boolean).length;
  if (!question) return studioPanel("Quiz concluído",spanLabel(),
    `<div class="quiz-complete"><strong>${score}/${quiz.questions.length}</strong><h3>Acertos</h3>
    ${button("Jogar novamente","repeat","studio:quizReset","secondary")}</div>`);
  return `<section class="quiz-card"><div class="quiz-top"><span>PERGUNTA ${quiz.index+1} DE ${quiz.questions.length}</span><span>${score} acertos</span></div>
    <div class="quiz-progress"><i style="width:${(quiz.index+1)/quiz.questions.length*100}%"></i></div>
    <h2>${esc(question.prompt)}</h2><div class="quiz-options">${question.options.map((choice,i)=>{
      const answered=quiz.selected!==null;
      const css=answered && choice===question.answer ? "correct" : answered && quiz.selected===i ? "wrong" : "";
      return `<button type="button" class="quiz-choice ${css}" data-act="studio:quizPick" data-v="${i}" ${answered?"disabled":""}>
        <span>${"ABCD"[i]}</span>${esc(choice)}</button>`;
    }).join("")}</div>
    ${quiz.selected!==null ? `<p class="quiz-note" aria-live="polite">${quiz.answered[quiz.index]?"Você acertou.":"Resposta: "+esc(question.answer)+"."} ${esc(question.note)}</p>
      ${button(quiz.index+1===quiz.questions.length?"Ver resultado":"Próxima pergunta","arrow","studio:quizNext")}` : ""}
    </section>`;
}

function entityScreen() {
  const view=entityView();
  const {item,kind}=view;
  const artist=kind==="artists"?item.name:item.sub;
  const profile=profileFor(artist);
  const recording=kind==="tracks"?trackCatalog.get(item.id)||{}:{};
  const image=portrait(profile.photo,artist,"entity-photo");
  const links=sourceCredits(profile,kind==="artists"?profile.catalog:recording.catalog || profile.catalog);
  const genre=kind==="artists" && !isDemo() ? button("Editar gêneros","layers","studio:genre","secondary small") : "";
  const spotify=kind==="tracks" && item.entry[5] ? button("Abrir no Spotify","spotify","open","green small",item.entry[5]) : "";
  const artistLink=kind==="tracks" ? button(artist,"mic","studio:artist","secondary small") : "";
  const label=kind==="artists"?"ARTISTA":"FAIXA";
  const title=esc(item.name);
  const trackInfo=kind==="tracks" ? [artist,item.entry[4]].filter(Boolean).join(" · ") : [profile.description,profile.area].filter(Boolean).join(" · ");
  const header=`<button type="button" class="entity-back" data-act="studio:back">${icon("left")} Voltar</button>
    <section class="entity-hero ${image?"has-photo":""}">${image}
      <div class="entity-intro"><span class="eyebrow">${label} ${isDemo()?"· DADOS DE EXEMPLO":""}</span><h1>${title}</h1>
        ${trackInfo ? `<p>${esc(trackInfo)}</p>` : ""}<div class="actions">${artistLink}${genre}${spotify}</div>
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
  const index=aggregate[kind].findIndex(candidate=>candidate.id===item.id);
  const top=GiroAnalytics.most(stats.hours);
  const originalFirst=view.fullMatches.length ? view.fullMatches[view.fullMatches.length-1][0] : null;
  const gap=GiroAnalytics.releaseDistance(recording.release,originalFirst);
  const genres=[...new Set([...(data.genres.map(g=>g.name)),...(profile.genres || [])])];
  const toolbar=`<div class="entity-toolbar"><div class="chips">${chip("Histórico todo","studio:entityRange","all",view.range==="all")}
    ${state.period!=="all" ? chip(capital(spanLabel()),"studio:entityRange","period",view.range==="period") : ""}</div>
    ${native && !isDemo() && ((kind==="artists" && profile.failed) || (kind==="tracks" && recording.failed)) ? button("Atualizar catálogo","refresh","studio:catalog","secondary small") : ""}</div>`;
  if (!selected.length) return header+toolbar+studioPanel("Sem escutas nesse recorte","Use o histórico todo para explorar.",empty("Sem reproduções","Escolha o histórico todo."));
  const details=`<div class="studio-kpis">
    ${metricTile("Reproduções",count.format(stats.count),index>=0?"#"+(index+1)+" no seu ranking":"","violet")}
    ${metricTile("Tempo ouvido",duration(stats.ms,true),plural(stats.days,"dia com escuta","dias com escuta"),"rose")}
    ${metricTile("Participação",pct(stats.count,base.length),"Das reproduções no recorte","lime")}
    ${metricTile("Pico por minutos",top.ms ? hourLabel(top.i) : "—",top.ms ? duration(top.ms,true)+" nesse horário":"","amber")}
    </div>`;
  const facts=`<div class="discovery-grid">
    ${insight("calendar","","Primeira escuta",fullDay.format(stats.first))}
    ${insight("time","green","Última escuta",fullDay.format(stats.last))}
    ${insight("repeat","amber","Maior sequência",plural(stats.streak,"dia seguido","dias seguidos"))}
    ${kind==="tracks" && recording.release ? insight("spark","","Lançamento no catálogo",recording.release.split("-").reverse().join("/")) : ""}
    ${kind==="tracks" && recording.length ? insight("music","green","Duração da gravação",duration(recording.length,true)) : ""}
    ${kind==="tracks" ? insight("time","","Duração média da sua escuta",duration(stats.ms/stats.count,true)) : ""}
    ${gap!==null && originalFirst!==null ? insight("spark","amber",gap===0?"Você ouviu no lançamento":plural(gap,"dia depois do lançamento","dias depois do lançamento"),"Com base na sua primeira escuta salva e na data do MusicBrainz.") : ""}
    </div>`;
  const topTracks=kind==="artists" ? studioPanel("Faixas mais ouvidas","Toque para abrir a página da faixa.",rankedTable(data.tracks,"tracks",data.total,"count",12)) : "";
  const otherTracks=kind==="tracks" ? (view.otherTracks || (view.otherTracks=makeModel(
    view.data.rows.filter(row=>key(row[3])===key(artist)).filter(row=>GiroAnalytics.trackKey(row)!==item.id)).tracks)) : [];
  const moreMusic=otherTracks.length ? studioPanel("Mais do mesmo artista","Outras faixas desse artista no seu histórico.",
    rankedTable(otherTracks,"tracks",view.data.model.total,"count",6)) : "";
  const topAlbums=kind==="artists" && data.albums.length ? studioPanel("Álbuns mais ouvidos","Reproduções do artista por álbum.",rankedTable(data.albums,"albums",data.total,"count",8)) : "";
  if (kind==="artists" && !view.related) view.related=GiroAnalytics.relatedArtists(view.data.rows,item.name);
  const related=kind==="artists" && view.related.length ? studioPanel("Outros artistas na mesma escuta","Quem apareceu nos mesmos dias no seu histórico.",
    `<div class="similar-grid">${view.related.map(related=>{
      const id=listActions.push({type:"group",kind:"artists",item:{id:key(related.name),name:related.name,entry:related.row}})-1;
      return `<button type="button" class="similar-card" data-act="row" data-v="${id}">${cover(related.name,"artists")}<strong>${esc(related.name)}</strong><small>${plural(related.together,"dia em comum","dias em comum")}</small></button>`;
    }).join("")}</div>`) : "";
  return header+toolbar+details+studioPanel("Sua história",view.range==="all"?"Em todo o histórico importado":spanLabel(),facts+
    (genres.length ? `<div class="studio-genres">${genres.slice(0,12).map(g=>`<span>${esc(g)}</span>`).join("")}</div>`:""))+
    topTracks+topAlbums+
    studioPanel("Ritmo de escuta","Compare os minutos e o número de reproduções por horário.",
      `<div class="chips clock-switch">${chip("Minutos","studio:entityUnit","ms",view.unit==="ms")}${chip("Reproduções","studio:entityUnit","count",view.unit==="count")}</div>`
      +radialClock(stats,view.unit,view.hour,"entity"))+
    (stats.months.length>1 ? studioPanel("Evolução mensal","Até os últimos 18 meses com escutas.",seriesChart(stats.months.slice(-18))) : "")+
    styleGroups(stats)+related+moreMusic+
    studioPanel("Reproduções individuais","Do registro mais recente ao mais antigo.",
      `<div class="table-wrap"><table class="studio-table"><thead><tr><th>Data</th><th>Faixa</th><th>Tempo ouvido</th><th>Finalização</th></tr></thead><tbody>
      ${selected.slice(0,view.limit).map(row=>`<tr><td>${shortDate.format(row[0])} · ${clock.format(row[0])}</td>
        <td>${kind==="artists"?trackButton(row,true):esc(row[2])}</td><td>${duration(row[1],true)}</td><td>${esc(endReason(row))}</td></tr>`).join("")}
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
    case "quizReset": quizSession=null;render();return;
    case "quizNext": quizSession.index++;quizSession.selected=null;render();return;
    case "quizPick": {
      if (quizSession.selected!==null) return;
      const i=Number(value), question=quizSession.questions[quizSession.index];
      quizSession.selected=i;
      quizSession.answered.push(question.options[i]===question.answer);
      render();return;
    }
  }
}
