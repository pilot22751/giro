"use strict";

const $ = (selector, root = document) => root.querySelector(selector);
const main = $("#main");
const dialog = $("#dialog");
const native = !!window.GiroAndroid;
const dateFormat = (settings) => new Intl.DateTimeFormat("pt-BR", settings);
const fullDay = dateFormat({day:"numeric", month:"long", year:"numeric"});
const monthName = dateFormat({month:"long"});
const shortDate = dateFormat({day:"2-digit", month:"short"});
const longMonth = dateFormat({month:"long", year:"numeric"});
const clock = dateFormat({hour:"2-digit", minute:"2-digit"});
const count = new Intl.NumberFormat("pt-BR");
const now = () => new Date();
const midnight = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const daysLater = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const key = (s) => String(s).trim().normalize("NFC").toLocaleLowerCase("pt-BR");
const cleanSearch = (s) => key(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const capital = (s) => s ? s.charAt(0).toLocaleUpperCase("pt-BR") + s.slice(1) : "";
const plural = (n, single, many) => `${count.format(n)} ${n === 1 ? single : many}`;
const periods = {day:"Dia", week:"Semana", month:"Mês", year:"Ano", all:"Tudo"};
const nouns = {artists:"Artistas", tracks:"Faixas", albums:"Álbuns", genres:"Gêneros", history:"Histórico"};
const navItems = [["home","Início","home"], ["explore","Explorar","compass"], ["recap","Recaps","spark"], ["analysis","Análise","bars"], ["games","Jogos","game"], ["chat","Chat","chat"], ["library","Biblioteca","library"]];
const paths = {
  disc:'<rect x="4" y="4" width="16" height="16" rx="2"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r=".5"/>',
  grid:'<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><rect x="14" y="14" width="6" height="6" rx="1"/>',
  logo: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4.4"/><circle cx="12" cy="12" r=".8"/><path d="m16 8 4.5-4.5"/>',
  home:'<path d="m3 10 9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  compass:'<circle cx="12" cy="12" r="9"/><path d="m15.7 8.3-2.1 5.3-5.3 2.1 2.1-5.3z"/>',
  spark:'<path d="m12 2 2.9 6.7L22 12l-7.1 3.3L12 22l-2.9-6.7L2 12l7.1-3.3z"/><path d="M20 2v4m-2-2h4"/>',
  library:'<path d="M4 5h3v14H4zm6-2h3v16h-3zm6 3 4-.9 3 13.1-4 .9z"/>',
  upload:'<path d="M12 16V4m-5 5 5-5 5 5M4 16v4h16v-4"/>',
  download:'<path d="M12 4v12m-5-5 5 5 5-5M4 16v4h16v-4"/>',
  left:'<path d="m15 5-7 7 7 7"/>',
  right:'<path d="m9 5 7 7-7 7"/>',
  calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18"/>',
  time:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  music:'<path d="M9 18V5l11-2v13M9 9l11-2"/><ellipse cx="6" cy="18" rx="3" ry="2"/><ellipse cx="17" cy="16" rx="3" ry="2"/>',
  mic:'<rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0m-7 7v3m-3 0h6"/>',
  bars:'<path d="M4 20v-6m5 6V9m6 11V4m5 16v-8"/>',
  search:'<circle cx="10.8" cy="10.8" r="5.8"/><path d="m15 15 4.5 4.5"/>',
  x:'<path d="m6 6 12 12M18 6 6 18"/>',
  repeat:'<path d="m17 3 4 4-4 4M3 11V9a2 2 0 0 1 2-2h16M7 21l-4-4 4-4m14 0v2a2 2 0 0 1-2 2H3"/>',
  link:'<path d="M13 5h6v6m0-6-8 8m-1-6H5v12h12v-5"/>',
  check:'<path d="m5 12 4 4L19 6"/>',
  layers:'<path d="m12 3 9 5-9 5-9-5zm-9 9 9 5 9-5m-18 5 9 5 9-5"/>',
  arrow:'<path d="M4 12h15m-6-6 6 6-6 6"/>',
  refresh:'<path d="M20 8a8.5 8.5 0 1 0 0 8m0-12v4h-4"/>',
  game:'<path d="M7 7h10c2.5 0 4 3.5 4 7s-1.5 4-3 3l-3-2H9l-3 2c-1.5 1-3 .5-3-3s1.5-7 4-7Z"/><path d="M7 9.5v4m-2-2h4m6.5-1h.01m2 2h.01"/>',
  heart:'<path d="M12 20 4.6 13C.8 9.4 5.8 4.1 9.3 7L12 9.2 14.7 7c3.5-2.9 8.5 2.4 4.7 6L12 20Z"/>',
  chat:'<path d="M20 11a7.5 7.5 0 0 1-7.5 7.5H6l-3 2.5V11a7.5 7.5 0 0 1 7.5-7.5h2A7.5 7.5 0 0 1 20 11Z"/><path d="M8 11h.1m3.9 0h.1m3.9 0h.1"/>',
  spotify:'<circle cx="12" cy="12" r="10"/><path d="M6.5 9.6c4.1-1.3 8.3-.8 11.6 1.2M7.6 13c3.4-.9 6.6-.5 9.5 1M8.8 16.1c2.4-.5 4.7-.2 7 1"/>'
};
const icon = (n) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[n] || paths.music}</svg>`;
const palette = [["#245a3d","#baf3ce"],["#455534","#def0ae"],["#2a5751","#a5ebe1"],["#3a5845","#d3edda"],["#22513c","#9ee9c2"],["#536044","#e1f0c2"]];
const pending = new Map();
let command = 0;
let toastTimer;
let revision = 0;
let model;
let rows = [];
let selectedBars;
let libraryStatus = "";
let recentRows = null;
let registeredRecentRows = [];
let loadingRecent = false;
let spotifyConnected = false;
let lb = {user:"",last:0}, lbBusy=false, lbMessage="", lbNext=0;
async function syncLB(force=false) {
  if (!native || lbBusy || importBusy || (!force && (document.hidden || Date.now()<lbNext))) return;
  lbBusy=true;
  lbNext=Date.now()+300000;
  try {
    lb=await call("lbStatus");
    if (!lb.user) { if(force) toast("Vincule seu ListenBrainz para atualizar as estatísticas."); return; }
    if (force && state.tab==="library") render();
    const result=await call("lbSync");
    lb=await call("lbStatus");
    lbMessage=`Recebidas: ${result.received} · Válidas: ${result.eligible} · Novas: ${result.added} · Já salvas: ${result.duplicate} · Atualizadas: ${result.updated}.`;
    if (result.added || result.updated) {
      const previousMax=info.max;
      const followingLatest=!previousMax || +midnight(new Date(previousMax))===+state.at || +midnight(now())===+state.at;
      await readInfo(); revision++;
      if (followingLatest && info.max) { state.at=midnight(new Date(info.max)); archiveYear=state.at.getFullYear(); }
      await refresh();
    }
    await loadRegisteredRecent();
    if (force) toast(lbMessage);
  } catch(error) {
    lbMessage=error.message;
    // Some pages may already have been saved; reload the local view.
    try { await readInfo(); revision++; await refresh(); } catch(ignored) {}
    if (force) toast(lbMessage);
  } finally { lbBusy=false; if (state.tab==="library" && lb.user) render(); }
}
let spotifyPending = false;
let spotifyClient = "";
let importBusy = false;
let archiveYear = now().getFullYear();
let listActions = [];
let modalActions = [];
let generation = 0;
let viewCache = null;
let browserRows = [];
let info = {total:0, min:0, max:0};
let state = {tab:"home", period:"month", at:midnight(now()), explore:"artists", query:"", limit:30, demo:localStorage.getItem("giro-demo") !== "off"};

function call(action, data = {}) {
  if (!native) return Promise.reject(new Error("Disponível no app Android."));
  return new Promise((resolve, reject) => {
    const id = ++command;
    pending.set(id, {resolve, reject});
    GiroAndroid.request(String(id), action, JSON.stringify(data));
  });
}
window.giroReply = (id, ok, payload) => {
  const next = pending.get(id);
  if (!next) return;
  pending.delete(id);
  if (ok) next.resolve(payload);
  else next.reject(new Error(payload));
};

function toast(message) {
  const box = $("#toast");
  box.textContent = message;
  box.classList.add("on");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => box.classList.remove("on"), 4200);
}

function spanFor(period, date) {
  const today = midnight(date);
  const y = today.getFullYear();
  const m = today.getMonth();
  if (period === "day") return [today, daysLater(today,1)];
  if (period === "week") {
    const start = daysLater(today, -((today.getDay()+6)%7));
    return [start, daysLater(start,7)];
  }
  if (period === "month") return [new Date(y,m,1), new Date(y,m+1,1)];
  if (period === "year") return [new Date(y,0,1), new Date(y+1,0,1)];
  return [new Date(0), new Date(4102444800000)];
}

function moveDate(direction) {
  const [start, end] = spanFor(state.period, state.at);
  state.at = direction > 0 ? end : daysLater(start,-1);
}

function spanLabel(short = false) {
  const [start,end] = spanFor(state.period,state.at);
  if (state.period === "day") return short ? shortDate.format(start) : fullDay.format(start);
  if (state.period === "week") {
    const last = daysLater(end,-1);
    if (short && start.getMonth() === last.getMonth()) return `${start.getDate()}–${last.getDate()} ${monthName.format(last).slice(0,3)}`;
    return `${shortDate.format(start)} – ${shortDate.format(last)}${short ? "" : ` de ${last.getFullYear()}`}`;
  }
  if (state.period === "year") return String(start.getFullYear());
  if (state.period === "all") return "Todo o histórico";
  return short ? `${capital(monthName.format(start).slice(0,3))} ${start.getFullYear()}` : longMonth.format(start);
}

function inputDate(date) {
  return [date.getFullYear(),date.getMonth()+1,date.getDate()].map(n => String(n).padStart(2,"0")).join("-");
}
function duration(ms, full = false) {
  const minutes = Math.floor(ms / 60000);
  const h = Math.floor(minutes/60);
  const m = minutes % 60;
  if (h) return `${count.format(h)}h${m ? ` ${m}min` : ""}`;
  if (full && ms > 0 && !minutes) return "menos de 1 min";
  return `${count.format(m)}min`;
}

const demoArtists = [
  ["Billie Eilish","WHEN WE ALL FALL ASLEEP, WHERE DO WE GO?","alt-pop",["bad guy","bury a friend","when the party's over","wish you were gay"]],
  ["Daft Punk","Random Access Memories","eletrônica; disco",["Get Lucky","Instant Crush","Giorgio by Moroder","Lose Yourself to Dance"]],
  ["SZA","Ctrl","R&B",["Drew Barrymore","Broken Clocks","The Weekend","Love Galore"]],
  ["Marisa Monte","Verde, Anil, Amarelo, Cor-de-Rosa e Carvão","MPB",["Maria de Verdade","Na Estrada","De Mais Ninguém"]],
  ["Gilberto Gil","Expresso 2222","MPB; tropicália",["Expresso 2222","Back in Bahia","Oriente"]],
  ["Beyoncé","RENAISSANCE","dance; R&B",["CUFF IT","BREAK MY SOUL","VIRGO'S GROOVE","ALIEN SUPERSTAR"]],
  ["The Weeknd","After Hours","pop; R&B",["Blinding Lights","Save Your Tears","In Your Eyes"]],
  ["Ana Frango Elétrico","Me Chama de Gato Que Eu Sou Sua","MPB; indie",["Electric Fish","Boy of Stranger Things","Dela"]],
  ["Radiohead","In Rainbows","rock alternativo",["Nude","Weird Fishes/Arpeggi","Jigsaw Falling Into Place"]],
  ["Dua Lipa","Future Nostalgia","dance pop",["Don't Start Now","Levitating","Physical"]]
];
const demoRows = (() => {
  const data = [];
  const today = midnight(now());
  for (let day = 0; day < 520; day++) {
    const d = daysLater(today,-day);
    const phase = (d.getMonth()+d.getFullYear()) % demoArtists.length;
    const seed = d.getDate() * 119 + d.getMonth() * 1727 + d.getFullYear() * 13;
    const amount = day === 0 ? 9 : 2 + ((seed * 13) % 17);
    for (let i = 0; i < amount; i++) {
      const pick = (i + seed) % 10 < 4 ? phase : (i * 7 + seed + (i%3)) % demoArtists.length;
      const [artist,album,genre,tracks] = demoArtists[pick];
      const t = new Date(d);
      t.setHours(day === 0 ? i : 8 + (i*3+seed)%16, (i*19+seed)%60);
      if (+t > Date.now()) continue;
      data.push([+t,100000+((seed*11+i*8917)%166000),tracks[(i + d.getDate()) % tracks.length],artist,album,"",genre,(i%9===0?3:1)|(i%4===0?12:4)|(i%7===0?48:16),i%9===0?"fwdbtn":"trackdone"]);
    }
  }
  return data.sort((a,b) => b[0]-a[0]);
})();
const isDemo = () => info.total === 0 && state.demo;

async function readInfo() {
  if (native) info = await call("info");
  else {
    info = {total:browserRows.length, min:(browserRows.length ? browserRows[browserRows.length-1][0] : 0), max:(browserRows.length ? browserRows[0][0] : 0)};
  }
}

async function dataFor(from, until, token) {
  if (!native || info.total === 0) {
    return (isDemo() ? demoRows : browserRows).filter(row => row[0] >= from && row[0] < until);
  }
  let result = [];
  let time = until;
  let id = Number.MAX_SAFE_INTEGER;
  let more;
  do {
    const page = await call("page", {from, until, time, id});
    if (token !== undefined && token !== generation) return [];
    result.push(...page.rows);
    ({time,id,more} = page);
  } while (more);
  return result;
}

function makeModel(data) {
  const groups = {artists:new Map(), tracks:new Map(), albums:new Map(), genres:new Map()};
  const hours = Array(24).fill(0);
  const dates = new Set();
  let ms = 0;
  let tagged = 0;
  function bump(kind, id, name, sub, entry) {
    let group = groups[kind].get(id);
    if (!group) {
      group = {id,name,sub,ms:0,count:0,entry};
      groups[kind].set(id,group);
    }
    group.count++;
    group.ms += entry[1];
    if (!group.entry[5] && entry[5]) group.entry = entry;
  }
  for (const row of data) {
    const [at,elapsed,track,artist,album,,genre] = row;
    ms += elapsed;
    const date = new Date(at);
    dates.add(inputDate(date));
    hours[date.getHours()]++;
    bump("artists",key(artist),artist,"",row);
    bump("tracks",`${key(artist)}\u0001${key(track)}`,track,artist,row);
    if (album) bump("albums",`${key(artist)}\u0001${key(album)}`,album,artist,row);
    const genres = new Map(genre.split(";").map(x => x.trim()).filter(Boolean).map(x => [key(x),x]));
    if (genres.size) tagged++;
    for (const [id,name] of genres) bump("genres",id,name,"",row);
  }
  const list = {};
  for (const name of Object.keys(groups)) {
    list[name] = [...groups[name].values()].sort((a,b) => b.count-a.count || b.ms-a.ms || a.name.localeCompare(b.name,"pt-BR"));
  }
  const hour = hours.indexOf(Math.max(...hours));
  return {...list, ms, tagged, hour, dates:dates.size, total:data.length, unknown:data.filter(row=>row[8]==="listenbrainz_unknown_duration" && row[1]===0).length};
}

function barsFor(data, unit="count") {
  const [start,end] = spanFor(state.period,state.at);
  const segments = [];
  const push = (at, label, title) => segments.push({at:+at,label,title,value:0});
  if (state.period === "day") {
    for (let h=0;h<24;h+=2) {
      const t = String(h).padStart(2,"0");
      push(new Date(start.getFullYear(),start.getMonth(),start.getDate(),h),`${t}h`,`${t}h–${String(h+1).padStart(2,"0")}h59`);
    }
  } else if (state.period === "week") {
    const names = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];
    for (let day=0;day<7;day++) push(daysLater(start,day),names[day],fullDay.format(daysLater(start,day)));
  } else if (state.period === "month") {
    const length = daysLater(end,-1).getDate();
    for (let day=1;day<=length;day+=3) {
      push(daysLater(start,day-1),String(day).padStart(2,"0"),`${day}–${Math.min(length,day+2)} de ${monthName.format(start)}`);
    }
  } else if (state.period === "year") {
    for (let m=0;m<12;m++) {
      const date = new Date(start.getFullYear(),m,1);
      push(date,capital(monthName.format(date).slice(0,3)),longMonth.format(date));
    }
  } else if (data.length) {
    const first = new Date(data[data.length-1][0]).getFullYear();
    const last = new Date(data[0][0]).getFullYear();
    const step = Math.max(1,Math.ceil((last-first+1)/12));
    for (let y=first;y<=last;y+=step) push(new Date(y,0,1), String(y), step === 1 ? String(y) : `${y}–${Math.min(last,y+step-1)}`);
  }
  for (const row of data) {
    let index = segments.length - 1;
    while (index > 0 && row[0] < segments[index].at) index--;
    if (index >= 0) segments[index].value += unit==="ms" ? row[1] : 1;
  }
  return segments;
}

function nav() {
  const item = ([id,label,glyph], small) => `<button type="button" class="${small ? "bottom-nav" : "desktop-nav"} ${state.tab===id ? "active" : ""}" data-act="tab" data-v="${id}" ${state.tab===id ? 'aria-current="page"' : ""}><span>${icon(glyph)}</span>${label}</button>`;
  $("#header").innerHTML = `<div class="header-inner">
    <button type="button" class="brand" data-act="tab" data-v="home" aria-label="Giro, início"><span class="brand-icon">${icon("logo")}</span><span><span class="brand-word">giro.</span><small>Diário musical</small></span></button>
    <div class="header-nav" aria-label="Navegação principal">${navItems.map(i=>item(i,false)).join("")}</div>
    <div class="header-action">${native ? button("Importar","upload","pick","secondary small") : '<a class="button primary small" href="/baixar">' + icon("download") + ' Baixar APK</a>'}</div></div>`;
  $("#nav").innerHTML = navItems.map(i=>item(i,true)).join("");
}

function button(label, glyph, action, cls="primary", value="", disabled=false) {
  return `<button type="button" class="button ${cls}" data-act="${action}" data-v="${esc(value)}" ${disabled ? "disabled" : ""}>${glyph ? icon(glyph) : ""}${esc(label)}</button>`;
}
function iconButton(label, glyph, action, value="", disabled=false) {
  return `<button type="button" class="icon-button" aria-label="${esc(label)}" data-act="${action}" data-v="${esc(value)}" ${disabled ? "disabled" : ""}>${icon(glyph)}</button>`;
}
function chip(label, action, value, active=false) {
  return `<button type="button" class="chip ${active ? "active" : ""}" aria-pressed="${active}" data-act="${action}" data-v="${value}">${esc(label)}</button>`;
}
function welcome(title, text) {
  return `<div class="welcome"><div><h1>${title}</h1><p>${text}</p></div>${state.tab!=="library" && (isDemo() || info.total>0) ? `<span class="data-label ${isDemo() ? "demo" : ""}">${isDemo() ? "Dados de exemplo" : "Meu histórico"}</span>` : ""}</div>`;
}
function periodBar() {
  return `<div class="period-box"><div class="chips" aria-label="Período">${Object.entries(periods).filter(([id]) => id!=="all" || ["explore","analysis","games"].includes(state.tab)).map(([id,label])=>chip(label,"period",id,state.period===id)).join("")}</div>
    ${state.period==="all" ? "" : `<div class="period-nav">
      ${iconButton("Período anterior","left","shift","-1")}
      <button type="button" class="date-button" aria-label="Escolher data. ${esc(spanLabel())}" data-act="date">${icon("calendar")}${esc(spanLabel(true))}</button>
      ${iconButton("Próximo período","right","shift","1",+spanFor(state.period,state.at)[0]>=+spanFor(state.period,now())[0])}
    </div>`}</div>`;
}
function cover(label, type, row, extra="") {
  return artworkElement(label,type,row,extra);
}
function metric(glyph, value, label) {
  return `<div class="metric"><span class="metric-icon">${icon(glyph)}</span><div><strong>${esc(value)}</strong><small>${label}</small></div></div>`;
}
function metrics(m) {
  return `<div class="metric-grid">${metric("time",duration(m.ms),m.unknown?"Tempo conhecido":"Tempo ouvido")}${metric("music",count.format(m.total),"Reproduções")}${metric("mic",count.format(m.artists.length),"Artistas")}</div>`;
}
function empty(title, text, glyph="music", action="") {
  return `<div class="empty"><span class="tile-icon">${icon(glyph)}</span><h3>${esc(title)}</h3><p>${esc(text)}</p>${action}</div>`;
}
function loading(text="Carregando histórico…") {
  return `<div class="loading"><span><span class="spinner" aria-hidden="true"></span>${esc(text)}</span></div>`;
}
function trackButton(row, details=false) {
  const i = listActions.push({type:"track",row})-1;
  const [, ,title,artist,album,uri] = row;
  const subtitle = [artist,details ? album : ""].filter(Boolean).join(" · ");
  return `<button type="button" class="history-row" data-act="row" data-v="${i}">${cover(title,"tracks",row)}<span class="rank-title"><strong>${esc(title)}</strong><small>${esc(subtitle)}</small></span><span class="rank-value">${clock.format(row[0])}${uri ? icon("right") : ""}</span></button>`;
}
function rankList(items, kind, dateMode=false) {
  if (!items.length) return "";
  return `<ol class="rank-list">${items.map((item,index) => {
    const i = listActions.push({type:"group",item,kind})-1;
    const sub = item.sub || (dateMode ? duration(item.ms,true) : `#${index+1}`);
    return `<li><button type="button" class="rank-row" data-act="row" data-v="${i}">${cover(item.name,kind,item.entry)}<span class="rank-title"><strong>${esc(item.name)}</strong><small>${esc(sub)}</small></span><span class="rank-value">${count.format(item.count)}<small>${item.count===1 ? "reprodução" : "reproduções"}</small></span></button></li>`;
  }).join("")}</ol>`;
}
function chart() {
  selectedBars = barsFor(rows);
  const max = Math.max(1,...selectedBars.map(bar=>bar.value));
  const top = selectedBars.findIndex(bar=>bar.value===max);
  const initial = selectedBars[top];
  let descriptor = {day:"Em blocos de 2 horas",week:"Por dia",month:"Em blocos de 3 dias",year:"Por mês",all:"Ao longo dos anos"};
  return `<div class="panel"><div class="panel-head"><div><h2>Ritmo de escuta</h2><p>${descriptor[state.period]} · reproduções</p></div>
    <div class="chart-readout" aria-live="polite">${initial ? `${esc(initial.title)}<br><strong>${plural(initial.value,"reprodução","reproduções")}</strong>` : "0 reproduções"}</div></div>
    <div class="chart" aria-label="Gráfico de reproduções">${selectedBars.map((b,i)=>`<button type="button" data-act="bar" data-v="${i}" class="chart-bar ${i===top ? "active" : ""}" aria-pressed="${i===top}" aria-label="${esc(b.title)}, ${plural(b.value,"reprodução","reproduções")}"><span class="chart-track"><span class="chart-fill" style="height:${b.value ? Math.round(b.value/max*100) : 0}%"></span></span><span class="chart-label">${b.label}</span></button>`).join("")}</div></div>`;
}
function insight(glyph, color, value, description) {
  return `<article class="insight"><span class="tile-icon ${color}">${icon(glyph)}</span><strong>${esc(value)}</strong><p>${esc(description)}</p></article>`;
}
function insights(m) {
  if (!m.total) return "";
  return `<section class="section"><div class="section-head"><h2>Nas entrelinhas</h2></div><div class="insight-grid">
    ${insight("time","",hourLabel(GiroAnalytics.most(GiroAnalytics.summarize(rows).hours).i),"Horário com mais minutos ouvidos")}
    ${insight("repeat","green",m.tracks[0].name,`A mais repetida · ${plural(m.tracks[0].count,"reprodução","reproduções")}`)}
    ${insight("calendar","mint",plural(m.dates,"dia com música","dias com música"),"Dias com ao menos uma reprodução no período")}
  </div></section>`;
}

function home() {
  const top = model.artists[0];
  const time = duration(model.ms,true);
  const headline = model.total ? (model.unknown ? `${count.format(model.total)} <span>reproduções</span>` : `${esc(time)} <span>de música</span>`) : `Gire seu <span>histórico</span>`;
  const sub = top ? `${top.name} lidera suas escutas neste período.` : "Importe suas reproduções ou escolha outro período para explorar.";
  return welcome("Seu diário musical","Suas escutas ao longo do tempo.") +
    `<section class="hero"><div class="hero-copy"><span class="eyebrow">${esc(spanLabel())}</span><h2 class="hero-title">${headline}</h2><p>${esc(sub)}</p>
      ${model.total ? button("Ver meu recap","spark","memory:recap","primary small","recap") : button("Importar histórico","upload","pick","primary small")}
    </div></section>` +
    periodBar() + metrics(model) + (model.unknown ? `<p class="studio-method">${plural(model.unknown,"escuta sem duração informada","escutas sem duração informada")}. Contadas nas reproduções; minutos não inventados.</p>` : "") +
    `<div class="home-shortcuts">
      <button type="button" class="home-link" data-act="memory:open">${icon("calendar")} <span><strong>Cápsula do Tempo</strong><small>Memórias do seu histórico</small></span>${icon("right")}</button>
      <button type="button" class="home-link" data-act="tab" data-v="games">${icon("game")} <span><strong>Desafios e jogos</strong><small>Ganhe XP com suas escutas</small></span>${icon("right")}</button>
    </div>` +
    (model.total ? studioPanel("Escutas recentes","Últimos registros do período escolhido.",
      `<ol class="history-list">${rows.slice(0,3).map(row=>`<li>${trackButton(row,true)}</li>`).join("")}</ol>`) +
      photoShelf("Em repetição",model.tracks.slice(0,6),"tracks",spanLabel()) : "") +
    (model.total ? `<div class="dashboard-grid">${chart()}<section class="panel"><div class="panel-head"><div><h2>Artistas em alta</h2><p>Por número de reproduções</p></div>
      <button type="button" class="text-button" data-act="explore" data-v="artists">Ver todos ${icon("arrow")}</button></div>
      ${rankList(model.artists.slice(0,3),"artists")}</section></div>${insights(model)}` :
      `<section class="panel">${empty("Sem reproduções neste período", info.total ? "Escolha outra data para revisitar suas escutas." : "Importe um arquivo para ver suas estatísticas.", "calendar", info.max ? button("Ir para a última escuta","arrow","latest","secondary small") : "")}</section>`);
}

function explore() {
  const options = Object.entries(nouns).map(([id,label])=>chip(label,"category",id,state.explore===id)).join("");
  const note = state.explore === "genres"
    ? `<p>${model.tagged ? `${plural(model.tagged,"reprodução classificada","reproduções classificadas")} de ${count.format(model.total)}.` : "Adicione gêneros aos artistas para preencher o ranking."}</p>`
    : state.explore === "albums" && !model.albums.length && model.total ? "<p>O histórico comum do Spotify não inclui álbuns. Importe o histórico estendido para ver esta seção.</p>" : "";
  return welcome("Explorar","Encontre faixas, artistas e dias que marcaram suas escutas.") + periodBar() +
    `<section class="panel"><div class="list-toolbar"><div class="chips" aria-label="Categoria">${options}</div><label class="search-box">${icon("search")}<input id="search" type="search" placeholder="Buscar" aria-label="Buscar no período" value="${esc(state.query)}"></label></div>
    <div class="panel-head"><div><h2>${nouns[state.explore]}</h2>${note}</div>${state.explore==="genres" && !isDemo() && model.artists.length ? button("Editar artistas","mic","category","secondary small","artists") : ""}</div>
    <div id="explore-results">${exploreResults()}</div></section>`;
}
function exploreResults() {
  const query = cleanSearch(state.query);
  const more = `<div class="dialog-actions">${button("Mostrar mais","right","more","secondary small")}</div>`;
  if (state.explore === "history") {
    const matching = rows.filter(r => !query || cleanSearch(r.slice(2,5).join(" ")).includes(query));
    if (!matching.length) return empty(query ? "Nenhuma correspondência" : "Sem reproduções", query ? "Tente outro termo." : "Escolha um período com histórico.");
    let currentDay = "";
    const list = matching.slice(0,state.limit).map(row => {
      const date = fullDay.format(row[0]);
      const day = date !== currentDay ? `<li class="date-group">${date}</li>` : "";
      currentDay = date;
      return `${day}<li>${trackButton(row,true)}</li>`;
    }).join("");
    return `<ol class="history-list">${list}</ol>${matching.length>state.limit ? more : ""}`;
  }
  const matching = model[state.explore].filter(item => !query || cleanSearch(`${item.name} ${item.sub}`).includes(query));
  if (!matching.length) {
    const title = query ? "Nenhuma correspondência" : `Sem ${nouns[state.explore].toLocaleLowerCase("pt-BR")} neste período`;
    const text = query ? "Tente outro termo." : state.explore==="genres" && model.total ? "Abra um artista para classificar seu gênero." : "Escolha outro período ou importe seu histórico.";
    return empty(title,text);
  }
  return rankList(matching.slice(0,state.limit), state.explore,true)+(matching.length>state.limit?more:"");
}

function archive() {
  const months = Array.from({length:12}, (_,m) => {
    const date=new Date(archiveYear,m,1);
    const active=state.period==="month" && state.at.getMonth()===m && state.at.getFullYear()===archiveYear;
    return `<button type="button" class="archive-card ${active?"active":""}" data-act="month" data-v="${m}"><strong>${capital(monthName.format(date))}</strong><small>${archiveYear}</small></button>`;
  }).join("");
  return `<section class="section"><div class="section-head"><div><h2>Arquivo de recaps</h2><p>Abra qualquer mês ou escolha outra data no calendário.</p></div></div>
    <div class="archive-year">${iconButton("Ano anterior","left","archive","-1")}<strong>${archiveYear}</strong>${iconButton("Próximo ano","right","archive","1",archiveYear>=now().getFullYear())}
    ${button("Recap anual","spark","archiveOpen","secondary small")}</div><div class="archive-grid">${months}</div></section>`;
}
function recapCard(label, list, type, fallback) {
  const first=list[0];
  const name=first ? first.name : "";
  return `<article class="recap-card"><span class="eyebrow">${label}</span>${cover(name,type,first?.entry)}<h3>${esc(name||fallback)}</h3>
    <p>${first ? plural(first.count,"reprodução","reproduções") : "Sem dados no período"}</p></article>`;
}
function recap() {
  if (recapView==="memory") return memoryScreen();
  const label = state.period === "year" ? "Seu ano" : state.period === "month" ? "Seu mês" : state.period === "week" ? "Sua semana" : "Seu dia";
  return welcome("Recaps","Redescubra a trilha sonora de cada época.") + recapNav() + periodBar() +
    `<section class="hero recap-hero"><div class="hero-copy"><span class="eyebrow">${esc(spanLabel())}</span><h2 class="hero-title">${label}<br><span>em música</span></h2><p>${model.total ? esc(`${duration(model.ms,true)} em ${plural(model.total,"reprodução","reproduções")}.`) : "Sem reproduções registradas neste período."}</p>
      <div class="actions">${model.total ? button("Abrir recap visual","spark","memory:story","primary small") : ""}
      ${button("Semana anterior","calendar","memory:previousWeek","secondary small")}</div></div></section>` +
    (model.total ? metrics(model) + `<div class="recap-grid">
      ${recapCard("Artista mais ouvido",model.artists,"artists","Sem artista")}
      ${recapCard("Faixa mais repetida",model.tracks,"tracks","Sem faixa")}
      ${recapCard("Álbum mais ouvido",model.albums,"albums","Sem álbum")}
      ${recapCard("Gênero em destaque",model.genres,"genres","Sem gênero")}
    </div>${photoShelf("Em repetição",model.tracks.slice(0,8),"tracks",spanLabel())}<section class="section">${chart()}</section>${insights(model)}` :
      `<section class="panel">${empty("Abra outro período","Escolha uma data no calendário ou um mês no arquivo de recaps.","calendar")}</section>`) + archive();
}

function library() {
  const exportLink = button("Solicitar dados","link","open","secondary small","export");
  const pick = button("Selecionar arquivos","upload","pick","primary", "",importBusy);
  const recent = spotifyConnected ? `<div class="actions">${button(loadingRecent ? "Consultando…" : "Atualizar escutas","refresh","recent","green","",loadingRecent)}${button("Desconectar",null,"disconnect","secondary small")}</div>`
  : native ? `<form id="spotify-form">
      <label class="field">Client ID do Spotify<input required maxlength="32" pattern="[a-zA-Z0-9]{32}" autocomplete="off" spellcheck="false" name="client" value="${esc(spotifyClient)}" placeholder="32 caracteres"></label>
      <div class="actions"><button class="button green" type="submit" ${spotifyPending?"disabled":""}>${icon("spotify")} ${spotifyPending?"Aguardando autorização…":"Conectar Spotify"}</button>
        ${spotifyPending ? button("Cancelar",null,"cancelSpotify","secondary small") : ""}</div>
    </form>
    <details class="details-block"><summary>Como configurar a conexão</summary><ol>
      <li>Crie um app no Spotify for Developers com a Web API habilitada.</li>
      <li>Cadastre o endereço de retorno <span class="redirect">http://127.0.0.1:43827/callback</span>.</li>
      <li>Cole o Client ID aqui. Em modo de desenvolvimento, a conta precisa estar autorizada no painel do app e o responsável pelo app precisa ter Spotify Premium.</li>
    </ol><div class="actions">${button("Abrir painel","link","open","secondary small","dashboard")}${button("Copiar endereço","link","copy","secondary small")}</div></details>`
    : '<p>A conexão via Spotify está disponível no app Android.</p><a class="button green small" href="/baixar">' + icon("download") + ' Baixar APK</a>';
  let nowPlaying = "";
  if (recentRows !== null && spotifyConnected) {
    const list = recentRows.map(item => {
      const at = Date.parse(item.at);
      const i = listActions.push({type:"remote", item})-1;
      return `<li><button type="button" class="history-row" data-act="row" data-v="${i}">${cover(item.title,"tracks",[0,0,item.title,item.artist,item.album,item.uri])}
        <span class="rank-title"><strong>${esc(item.title)}</strong><small>${esc([item.artist,item.album].filter(Boolean).join(" · "))}</small></span>
        <span class="rank-value">${Number.isFinite(at) ? shortDate.format(at) + " · " + clock.format(at) : ""}${icon("link")}</span></button></li>`;
    }).join("");
    nowPlaying = `<section class="panel section"><div class="panel-head"><div><h2>Consulta do Spotify (prévia)</h2><p>Até 50 reproduções retornadas pelo Spotify. A confirmação de registro para estatísticas aparece na seção abaixo.</p></div>
      <span class="spotify-label">${icon("spotify")} Spotify</span></div>
      ${list ? `<ol class="history-list">${list}</ol>` : empty("Sem reproduções recentes","Toque uma faixa no Spotify e atualize a consulta.")}</section>`;
  }
  return welcome("Biblioteca","Importe seu histórico e gerencie suas conexões.") + collectionShelf() +
    `<div class="library-grid">
    <section class="panel library-card"><span class="tile-icon">${icon("upload")}</span><h2>Histórico do Spotify</h2>
      <p>Selecione um ZIP de exportação ou os JSON de histórico comum e estendido. O histórico estendido também traz os álbuns.</p>
      <div class="actions">${pick}${exportLink}</div>
      ${importBusy ? '<div class="import-state" role="status"><span class="spinner"></span>Importando arquivos…</div>' : libraryStatus ? `<p class="import-state" role="status">${esc(libraryStatus)}</p>` : ""}
      <details class="details-block"><summary>Quais dados importar</summary><p>Na privacidade da conta Spotify, solicite o histórico estendido. Quando o ZIP chegar, importe-o aqui. Para combinar datas de várias exportações, selecione todos os arquivos. O Giro reconhece reproduções repetidas entre importações.</p>
      <p>O histórico importado fica no dispositivo. Os gêneros podem ser preenchidos em <strong>Explorar → Artistas</strong>.</p></details>
    </section>
    <section class="panel library-card"><span class="tile-icon green">${icon("spotify")}</span><h2>Spotify</h2>
      <p>Autorize a consulta direta às suas reproduções recentes. Esta consulta é apenas visual; use a sincronização automática abaixo para alimentar os gráficos.</p>
      ${recent}
    </section>
    ${native ? `<section class="panel library-card"><h2>Sincronização automática</h2>
      <p>Conecte o Spotify ao ListenBrainz uma vez e informe abaixo seu usuário MusicBrainz. O Giro consulta o histórico público escolhido ao abrir e a cada cinco minutos enquanto estiver visível. Nenhuma permissão de notificações é solicitada.</p>
      <p>O histórico do ListenBrainz é público. Todas as escutas válidas do perfil vinculado entram nos rankings. O tempo ouvido é contado somente quando informado. A consulta direta do Spotify não alimenta o histórico.</p>
      ${button("Conectar Spotify no ListenBrainz","link","open","secondary small","listenbrainz")}
      ${lb.user ? `<p>Usuário: ${esc(lb.user)} · ${lb.last ? "Última sincronização: "+esc(new Date(lb.last).toLocaleString("pt-BR")) : "Ainda não sincronizado"}</p>
        <div class="actions">${button(lbBusy?"Sincronizando…":"Sincronizar agora","refresh","lbSync","green","",lbBusy)}${button("Desconectar",null,"lbDisconnect","secondary small","",lbBusy)}</div>`
        : `<label class="field">Usuário ListenBrainz<input id="lb-user" maxlength="100" autocomplete="off" placeholder="Seu nome de usuário"></label>
        ${button("Vincular histórico",null,"lbConnect","green","",lbBusy)}`}
      <p role="status">${esc(lbMessage)}</p></section>` : ""}
  </div>${native ? `<section class="panel section"><div class="panel-head"><div><h2>Histórico contabilizado</h2><p>Registros do mesmo banco que alimenta os gráficos, tabelas e rankings.</p></div>${button("Atualizar estatísticas","refresh","lbSync","green small","",lbBusy)}</div>${registeredRecentRows.length ? `<ol class="history-list">${registeredRecentRows.map(row=>`<li>${trackButton(row,true)}</li>`).join("")}</ol>` : empty("Nenhuma escuta salva","Vincule o ListenBrainz ou importe seu histórico.")}</section>` : ""}${nowPlaying}
  <section class="section panel"><div class="panel-head"><div><h2>Dados locais</h2><p>${info.total ? plural(info.total,"reprodução registrada","reproduções registradas") : isDemo() ? "A biblioteca está exibindo dados fictícios." : "Nenhuma reprodução importada."}</p></div></div>
    <div class="actions">
      ${info.total ? button("Apagar histórico",null,"clearDialog","danger small") : button(isDemo()?"Ocultar exemplo":"Ativar exemplo",null,"demo","secondary small")}
    </div></section>
    <section class="panel section"><div class="panel-head"><div><h2>Imagens do catálogo</h2><p>Busca retratos e capas usando só os nomes das músicas, artistas e álbuns exibidos.</p></div></div>
    ${button(artworkEnabled()?"Pausar busca de imagens":"Buscar imagens online","refresh","artworkSwitch","secondary small")}</section>`;
}

function render() {
  nav();
  listActions = [];
  const screens = {home,explore,recap,library,analysis:analysisScreen,games:gameScreen,chat:chatScreen};
  main.innerHTML = entityView() ? entityScreen() : state.tab==="library" || state.tab==="chat" || model ? screens[state.tab]() : loading();
  main.setAttribute("aria-busy",String(!model && state.tab!=="library" && state.tab!=="chat"));
  hydrateArtwork();
  drawTimelines();
  if (!entityView()) {prepareAnalysis();prepareMemories();prepareInsights();prepareNvidiaChat();}
}
async function refresh(keepScroll=true) {
  const token=++generation;
  if (!keepScroll) window.scrollTo(0,0);
  if (state.tab==="library" || state.tab==="chat") { render(); return; }
  const [start,end] = spanFor(state.period,state.at);
  const cacheId = `${+start}/${+end}/${revision}/${isDemo()}`;
  if (viewCache && viewCache.id === cacheId) {
    ({rows,model} = viewCache);
    render();
    return;
  }
  let timer = setTimeout(() => {
    if (token===generation) { model=null;render(); }
  },120);
  try {
    const data=await dataFor(+start,+end,token);
    if (token!==generation) return;
    rows=data;
    model=makeModel(rows);
    viewCache={id:cacheId,rows,model};
    render();
  } catch (error) {
    if (token!==generation) return;
    model=makeModel([]);
    rows=[];
    render();
    toast(error.message);
  } finally {
    clearTimeout(timer);
  }
}
function chooseTab(tab) {
  entityTrail.length=0;
  if (state.tab==="games" && tab!=="games") {
    gameView="lobby";
    gamePreparing=null;
  }
  if (tab==="recap") archiveYear=state.at.getFullYear();
  state.tab=tab;
  if (!["explore","analysis","chat","games"].includes(tab) && state.period==="all") state.period="month";
  state.limit=30;
  state.query="";
  refresh(false);
  if (tab==="library" && native) {loadRegisteredRecent().then(()=>{if(state.tab==="library")render();}).catch(()=>{});updateSpotify(recentRows===null); call("lbStatus").then(value=>{lb=value;if(state.tab==="library")render();}).catch(()=>{});syncLB();}

}
function changeDate(date) {
  if (!Number.isFinite(+date)) return;
  state.at=midnight(date);
  state.limit=30;
  if (state.tab==="recap") archiveYear=state.at.getFullYear();
  refresh();
}
function modal(title, body, actions="") {
  dialog.innerHTML = `<div class="dialog-head"><h2 id="dialog-title">${esc(title)}</h2>${iconButton("Fechar","x","close")}</div>${body}${actions ? `<div class="dialog-actions">${actions}</div>` : ""}`;
  modalActions=listActions.slice();
  dialog.setAttribute("aria-labelledby","dialog-title");
  if (!dialog.open) dialog.showModal();
}
function dateModal() {
  modal("Escolher data", `<p class="dialog-copy">Selecione um dia para abrir o período correspondente.</p>
    <label class="field">Data<input id="jump-date" type="date" min="1970-01-01" max="${inputDate(now())}" value="${inputDate(state.at)}"></label>`,
    button("Hoje",null,"today","secondary small") + (info.max ? button("Última escuta",null,"latest","secondary small") : "") + button("Abrir","arrow","jump","primary small"));
}
function matchesGroup(row, kind, id) {
  if (kind==="artists") return key(row[3])===id;
  if (kind==="tracks") return `${key(row[3])}\u0001${key(row[2])}`===id;
  if (kind==="albums") return `${key(row[3])}\u0001${key(row[4])}`===id;
  return row[6].split(";").some(genre => key(genre)===id);
}
function groupDetail(item, kind) {
  const selected=rows.filter(row=>matchesGroup(row,kind,item.id));
  const singles = kind==="tracks" && item.entry[5] ? button("Abrir no Spotify","spotify","open","green small",item.entry[5]) : "";
  const artistActions = kind==="artists" && !isDemo()
    ? button(item.entry[6] ? "Editar gêneros" : "Adicionar gêneros","layers","genre","secondary small") : "";
  const label = [item.sub,item.entry[6] && kind==="artists" ? item.entry[6].split(";").map(x=>x.trim()).join(" · ") : ""].filter(Boolean).join(" · ");
  modal(item.name,`<p class="dialog-copy">${esc(label ? label + " · " : "")}${plural(item.count,"reprodução","reproduções")} · ${duration(item.ms,true)}</p>
    <div class="actions">${singles}${artistActions}</div><div class="dialog-list"><h3>${selected.length>10 ? "10 escutas mais recentes" : "Escutas no período"}</h3>
    <ol class="history-list">${selected.slice(0,10).map(row=>`<li>${trackButton(row,true)}</li>`).join("")}</ol></div>`);
  dialogArtist=kind==="artists" ? item : null;
}
let dialogArtist=null;
function showRow(action) {
  if (!action) return;
  if (action.type==="group") {
    if (dialog.open) dialog.close();
    if (["artists","tracks","albums"].includes(action.kind)) entityAction(action.item,action.kind);
    else groupDetail(action.item,action.kind);
    return;
  }
  if (action.type==="remote") { if (action.item.uri) openDestination(action.item.uri);return; }
  if (dialog.open) dialog.close();
  openEntityFromRow(action.row);
}
function genreModal() {
  if (!dialogArtist) return;
  modal("Gêneros de " + dialogArtist.name,
    `<label class="field">Separe os gêneros com ponto e vírgula<input id="genres-input" value="${esc(dialogArtist.entry[6])}" maxlength="160" placeholder="Ex. MPB; soul"></label>
    ${native ? `<p class="dialog-copy">Se quiser sugestões, consulte o nome do artista no MusicBrainz.</p>
    ${button("Consultar MusicBrainz","search","suggest","secondary small")}<div id="genre-suggestions" class="actions section" aria-live="polite"></div>` : ""}`,
    button("Salvar","check","saveGenre","primary small"));
}
async function suggest() {
  const area=$("#genre-suggestions");
  area.textContent="Consultando MusicBrainz…";
  try {
    const result=await call("suggestGenres",{artist:dialogArtist.name});
    if (!area.isConnected) return;
    area.innerHTML=result.length ? result.map(genre=>button(capital(genre),null,"useGenre","secondary small",genre)).join("")
      : "<p>Nenhuma sugestão encontrada para este nome.</p>";
  } catch (error) { if (area.isConnected) area.textContent=error.message; }
}
async function saveGenre() {
  const genre = $("#genres-input").value.split(";").map(x=>x.trim()).filter(Boolean).filter((x,i,a)=>a.findIndex(y=>key(x)===key(y))===i).join("; ");
  try {
    if (native) await call("saveGenre",{artist:dialogArtist.name,genre});
    else browserRows=browserRows.map(row => key(row[3])===dialogArtist.id ? [...row.slice(0,6),genre,...row.slice(7)] : row);
    dialog.close();
    revision++;
    const view=entityView();
    if (view) {
      view.data=await completeHistory();
      view.fullMatches=null;
      const updated=view.data.model.artists.find(item=>item.id===view.item.id);
      if (updated) view.item=updated;
    }
    await refresh();
    toast("Gêneros atualizados.");
  } catch(error) { toast(error.message); }
}
async function openDestination(target) {
  if (native) { await call("open",{target});return; }
  const urls = {export:"https://www.spotify.com/account/privacy/",dashboard:"https://developer.spotify.com/dashboard",policy:"https://developer.spotify.com/policy"};
  const url=urls[target] || (/^spotify:track:[a-zA-Z0-9]{22}$/.test(target) ? "https://open.spotify.com/track/" + target.slice(14) : "");
  if (url) window.open(url,"_blank","noopener,noreferrer");
}
async function updateSpotify(autoRecent) {
  try {
    const was=spotifyConnected;
    const result=await call("spotifyStatus");
    spotifyConnected=result.connected;
    if (state.tab==="library" && was!==spotifyConnected) render();
    if (autoRecent && spotifyConnected) await fetchRecent();
  } catch(error) { if (autoRecent) toast(error.message); }
}
async function loadRegisteredRecent() {
  if(!native) return;
  const latest=await call("info");
  if(!latest.total) {registeredRecentRows=[];return;}
  const until=4102444800000;
  const page=await call("page",{from:0,until,time:until,id:Number.MAX_SAFE_INTEGER});
  registeredRecentRows=page.rows.slice(0,50);
}
async function fetchRecent() {
  if (loadingRecent) return;
  loadingRecent=true;
  if (state.tab==="library") render();
  try { recentRows=await call("recent"); }
  catch(error) { toast(error.message);await updateSpotify(false); }
  finally { loadingRecent=false;if (state.tab==="library") render(); }
  await syncLB(true);
}

async function importDone(result) {
  importBusy=false;
  const parts=[];
  if (result.added) parts.push(plural(result.added,"reprodução adicionada","reproduções adicionadas"));
  if (result.updated) parts.push(plural(result.updated,"registro atualizado","registros atualizados"));
  if (result.duplicate) parts.push(plural(result.duplicate,"duplicata ignorada","duplicatas ignoradas"));
  if (result.errors) parts.push(result.error || "Alguns arquivos não puderam ser importados");
  libraryStatus=parts.length ? parts.join(" · ") + "." : "Nenhuma faixa encontrada. Selecione os arquivos de histórico de streaming do Spotify.";
  await readInfo();
  if(native) await loadRegisteredRecent();
  revision++;
  if (info.max && (result.added || result.updated)) {
    state.at=midnight(new Date(info.max));
    archiveYear=state.at.getFullYear();
    entityTrail.length=0;
    main.innerHTML="";
  }
  await refresh();
  toast(libraryStatus);
}
window.giroEvent = (name,payload) => {
  if (name==="importStart") {
    importBusy=true;
    libraryStatus="";
    if (state.tab==="library") render();
  }
  if (name==="importDone") importDone(payload).catch(error=>toast(error.message));
  if (name==="importFailed") { importBusy=false;toast(payload);render(); }
  if (name==="spotifyAuth") {
    spotifyPending=false;
    toast(payload || "Conta Spotify conectada.");
    if (state.tab==="library") render();
    updateSpotify(!payload);
  }
};

async function browserImport(files) {
  const result={added:0,updated:0,duplicate:0,errors:0,error:""};
  const known = new Set(browserRows.map(r=>JSON.stringify(r.slice(0,4))));
  for (const file of files) {
    try {
      if (!file.name.toLowerCase().endsWith(".json")) throw new Error("Para importar ZIP, use o APK do Giro.");
      const data=JSON.parse(await file.text());
      if (!Array.isArray(data)) throw new Error("O JSON selecionado não contém uma lista de escutas.");
      for (const item of data) {
        if (!item || typeof item!=="object") continue;
        const title = item.master_metadata_track_name || item.trackName;
        const artist = item.master_metadata_album_artist_name || item.artistName;
        const time = Date.parse(item.ts || (item.endTime ? item.endTime.replace(" ","T") + ":00Z" : ""));
        const ms = Number(item.ms_played != null ? item.ms_played : item.msPlayed != null ? item.msPlayed : -1);
        if (typeof title!=="string" || typeof artist!=="string" || !title.trim() || !artist.trim() || !Number.isFinite(time) || time<=0 || time>=4102444800000 || !Number.isFinite(ms) || ms<0 || ms>86400000) continue;
        const row=[time,ms,title.trim(),artist.trim(), String(item.master_metadata_album_album_name || item.albumName || ""), String(item.spotify_track_uri || ""), String(item.genre || ""),
          ["skipped","shuffle","offline"].reduce((flags,name,index)=>{
            const bit=[1,4,16][index], value=item[name];
            return flags | (typeof value==="boolean" ? bit*(value?3:1) : 0);
          },0),String(item.reason_end || "")];
        const id=JSON.stringify(row.slice(0,4));
        if (known.has(id)) result.duplicate++;
        else { known.add(id);browserRows.push(row);result.added++; }
      }
    } catch(error) { result.errors++;result.error=error.message; }
  }
  browserRows.sort((a,b)=>b[0]-a[0]);
  await importDone(result);
}

async function action(name, v) {
  if (name.startsWith("studio:")) return studioAction(name.slice(7),v);
  if (name.startsWith("chat:")) return chatAction(name.slice(5),v);
  if (name.startsWith("games:")) return gameAction(name.slice(6),v);
  if (name.startsWith("memory:")) return memoryAction(name.slice(7),v);
  if (name.startsWith("trend:")) return trendAction(name.slice(6),v);
  if (name.startsWith("collection:")) return collectionAction(name.slice(11),v);
  switch(name) {
    case "tab": chooseTab(v);break;
    case "period": state.period=v;state.limit=30;await refresh();break;
    case "date": dateModal();break;
    case "shift": moveDate(Number(v));changeDate(state.at);break;
    case "jump": {
      const field=$("#jump-date");
      if (!field.value || !field.reportValidity()) return;
      dialog.close();
      changeDate(new Date(field.value + "T00:00:00"));
      break;
    }
    case "today": dialog.close();changeDate(now());break;
    case "latest": dialog.close();changeDate(new Date(info.max));break;
    case "archive": archiveYear+=Number(v);render();break;
    case "archiveOpen": state.period="year";changeDate(new Date(archiveYear,0,1));window.scrollTo(0,0);break;
    case "month": state.period="month";changeDate(new Date(archiveYear,Number(v),1));window.scrollTo(0,0);break;
    case "bar": {
      const bar=selectedBars[Number(v)];
      if (!bar) return;
      const chartReadout=$(".chart-readout");
      chartReadout.innerHTML=`${esc(bar.title)}<br><strong>${plural(bar.value,"reprodução","reproduções")}</strong>`;
      for (const button of document.querySelectorAll(".chart-bar")) {
        const active=button.dataset.v===v;
        button.classList.toggle("active",active);
        button.setAttribute("aria-pressed",String(active));
      }
      break;
    }
    case "explore": state.explore=v;chooseTab("explore");break;
    case "category": state.explore=v;state.query="";state.limit=30;render();break;
    case "more": state.limit+=30;listActions=[];$("#explore-results").innerHTML=exploreResults();hydrateArtwork();break;
    case "row": showRow(listActions[Number(v)]);break;
    case "close": dialog.close();break;
    case "genre": genreModal();break;
    case "suggest": await suggest();break;
    case "useGenre": {
      const field=$("#genres-input");
      const current=field.value.split(";").map(x=>x.trim()).filter(Boolean);
      if (!current.some(x=>key(x)===key(v))) field.value=[...current,capital(v)].join("; ");
      break;
    }
    case "saveGenre": await saveGenre();break;
    case "pick":
      if (state.tab!=="library") chooseTab("library");
      if (native) await call("pick");
      else $("#browser-files").click();
      break;
    case "open": await openDestination(v);break;
    case "catalogLink":
      if (native) await call("open",{target:v});
      else if (/^https:\/\/(commons\.wikimedia\.org|musicbrainz\.org|creativecommons\.org)\//.test(v)) window.open(v,"_blank","noopener,noreferrer");
      break;
    case "artworkSwitch":
      localStorage.setItem("giro-artwork",artworkEnabled()?"off":"on");
      render();
      break;
    case "copy": await call("copyRedirect");toast("Endereço copiado.");break;
    case "recent": await fetchRecent();break;
    case "lbConnect": {
      if(lbBusy) break;
      const user=$("#lb-user")?.value.trim();
      if(!user) {toast("Informe seu usuário ListenBrainz.");break;}
      lbBusy=true;
      try {lb=await call("lbConnect",{user});} finally {lbBusy=false;}
      await syncLB(true);break;
    }
    case "lbSync": await syncLB(true);break;
    case "lbDisconnect": {
      if(lbBusy) break;
      lb=await call("lbDisconnect");lbMessage="Desconectado; escutas já salvas foram preservadas.";render();break;
    }
    case "cancelSpotify":
      await call("cancelSpotify");spotifyPending=false;render();break;
    case "disconnect":
      await call("disconnect");spotifyConnected=false;spotifyPending=false;recentRows=null;render();toast("Conta desconectada do Giro.");break;
    case "demo":
      state.demo=!state.demo;localStorage.setItem("giro-demo",state.demo?"on":"off");revision++;await refresh();break;
    case "clearDialog":
      modal("Apagar histórico local?",'<p class="dialog-copy">As reproduções importadas e os gêneros salvos serão apagados deste dispositivo.</p>',
        button("Cancelar",null,"close","secondary small")+button("Apagar",null,"clear","danger small"));break;
    case "clear":
      if (native) await call("clear");
      else browserRows=[];
      await readInfo();
      dialog.close();
      state.demo=false;
      localStorage.setItem("giro-demo","off");
      revision++;
      libraryStatus="";
      await refresh();
      toast("Histórico local apagado.");
      break;
  }
}

document.addEventListener("click",event=>{
  const button=event.target.closest("[data-act]");
  if (!button || button.disabled) return;
  if (button.dataset.act==="row" && button.closest("#dialog")) {
    showRow(modalActions[Number(button.dataset.v)]);
    return;
  }
  action(button.dataset.act,button.dataset.v||"").catch(error=>toast(error.message));
});
document.addEventListener("input",event=>{
  if (event.target.id!=="search") return;
  state.query=event.target.value;
  state.limit=30;
  listActions=[];
  $("#explore-results").innerHTML=exploreResults();
  hydrateArtwork();
});
document.addEventListener("submit",async event=>{
  if (event.target.id==="chat-compose") {
    event.preventDefault();
    await sendChat(new FormData(event.target).get("question"));
    return;
  }
  if (event.target.id==="nvidia-form") {
    event.preventDefault();
    await saveNvidiaSettings(event.target);
    return;
  }
  if (event.target.id!=="spotify-form") return;
  event.preventDefault();
  const client=new FormData(event.target).get("client").trim();
  spotifyClient=client;
  spotifyPending=true;
  event.target.querySelector("button").disabled=true;
  try {
    await call("connect",{client});
    toast("Autorize no navegador e volte ao Giro.");
    if (state.tab==="library") render();
  } catch(error) {
    spotifyPending=false;
    if (event.target.isConnected) event.target.querySelector("button").disabled=false;
    toast(error.message);
  }
});
$("#browser-files").addEventListener("change",event=>{
  const files=[...event.target.files];
  event.target.value="";
  if (files.length) browserImport(files).catch(error=>toast(error.message));
});
window.giroBack=()=>{
  if (dialog.open) { dialog.close();return true; }
  if (leaveEntity()) return true;
  if (state.tab==="games" && gameView!=="lobby") {gameAction("lobby");return true;}
  if (state.tab==="recap" && recapView==="memory") {selectMemoryTab("recap");return true;}
  if (state.tab!=="home") { chooseTab("home");return true; }
  return false;
};
(async () => {
  nav();
  main.innerHTML=loading();
  try {
    await readInfo();
    if (info.max) {
      state.at=midnight(new Date(info.max));
      archiveYear=state.at.getFullYear();
    }
  } catch(error) { toast(error.message); }
  await refresh();
  if(native) {
    syncLB();
    setInterval(()=>syncLB(),60000);
    const resumeSync=()=>{if(!document.hidden){lbNext=Math.min(lbNext,Date.now()+15000);syncLB();}};
    document.addEventListener("visibilitychange",resumeSync);
    window.addEventListener("focus",resumeSync);
  }
})();
