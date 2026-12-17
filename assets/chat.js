"use strict";

const chatLog=[];
const MONTHS=["janeiro","fevereiro","marco","abril","maio","junho","julho","agosto","setembro","outubro","novembro","dezembro"];
let chatBusy=false;
let lastChatPlan=null;
let chatRevision=-1;

function chatReset() {
  if (chatRevision===revision) return;
  chatRevision=revision;
  chatLog.length=0;
  if(typeof Pulse!=="undefined") Pulse.restore();
  lastChatPlan=null;
}

function regexMatches(value, pattern) {
  const results=[];
  let match;
  while ((match=pattern.exec(value))!==null) results.push(match);
  return results;
}

function parseQuestion(question, archive) {
  const text=GiroAnalytics.norm(question);
  const has=(re)=>re.test(text);
  const rolling=text.match(/\bultimos? (\d{1,4}) dias?\b/);
  const dates=chatDates(question);
  const invalidDate=regexMatches(question,/\b\d{1,2}\/\d{1,2}\/\d{4}\b/g).length!==dates.length;
  const yearMatch=text.replace(/\bthe 1975\b/g,"").match(/\b(19[7-9]\d|20\d\d)\b/);
  const monthIndex=MONTHS.findIndex(month=>new RegExp("\\b(?:em|durante|mes de|mes passado de|de) "+month+"\\b").test(text));
  const period=rolling?"rolling":yearMatch || monthIndex>=0 ? "date"
    : has(/\bontem\b/)? "yesterday" : has(/\bhoje\b/)? "today"
    : has(/\b(semana passada|ultima semana)\b/)? "week_last"
    : has(/\b(mes passado|ultimo mes)\b/)? "month_last"
    : has(/\b(ano passado|ultimo ano)\b/)? "year_last"
    : has(/\b(esta semana|nesta semana|semana atual)\b/)? "week"
    : has(/\b(este mes|neste mes|mes atual)\b/)? "month"
    : has(/\b(este ano|neste ano|ano atual)\b/)? "year"
    : has(/\b(este periodo|periodo atual|periodo selecionado|nesse periodo)\b/)? "chosen" : "all";
  const basis=has(/\b(tempo|minutos|horas|duracao)\b/)?"minutes":"plays";
  const kind=has(/\b(album|albuns|discos?)\b/)?"album":has(/\b(faixas?|musicas?|cancao|cancoes|tracks?)\b/)?"track":has(/\b(artistas?|bandas?|cantor(?:a|es|as)?)\b/)?"artist":has(/\b(generos?|estilos?)\b/)?"genre":"any";
  const ranking=/\b(top|ranking|mais ouvi|mais ouvidos|mais ouvidas|maior numero|mais tocadas|mais tocados|mais tocou|principais|o que mais|quem eu mais|mais tempo ouvi|mais escutei)\b/;
  let metric="unsupported";
  if (has(/\b(global|no mundo|seguidores|followers|entre os primeiros|primeiras pessoas|primeiros ouvintes)\b/)) metric="global";
  else if (invalidDate || rolling && Number(rolling[1])===0) metric="invalidDate";
  else if (has(/\b(maior pausa|maior hiato|maior intervalo|mais tempo sem|maior tempo sem|mais dias sem|recorde sem)\b/)) metric="break";
  else if (has(/\b(voltou|voltaram|voltei|redescobri|retornos?)\b/)) metric="returns";
  else if (has(/\b(descobri|descobertas|conheci|comecei a ouvir)\b/) && !has(/\b(quando|primeira vez)\b/)) metric="discovery";
  else if (has(/\b(subiu|caiu|subiram|cairam|alta|virada|mudou|mudaram|posicao|posicoes|lugar|saltou)\b/) && (kind!=="any" || has(/\b(ranking|semanas?|top)\b/))) metric="movement";
  else if (has(/\b(como mudou|mudancas|o que mudou|insights?|novidades)\b/)) metric="movement";
  else if (has(/\b(artistas?|faixas?|albuns?)\b/) && has(/\b(cada semana|por semana|semana a semana)\b/)) metric="uniqueWeeks";
  else if (has(/\b(compare|comparar|versus|contra|diferenca|vs|quem (eu )?ouvi mais)\b/)) metric="compare";
  else if (has(/\b(dia da semana|dias da semana)\b/)) metric="busyWeekday";
  else if (has(/\b(dia recorde|recorde diario|dia (que |em que |com )?mais|dia (que |em que )?eu mais|qual foi o dia (que |em que )?ouvi mais)\b/)) metric="busyDay";
  else if (has(/\b(mes recorde|recorde mensal|mes (que |em que |com )?mais|mes (que |em que )?eu mais|qual foi o mes (que |em que )?ouvi mais)\b/)) metric="busyMonth";
  else if (has(/\b(modo aleatorio|aleatorio|shuffle)\b/)) metric="shuffleRate";
  else if (has(/\b(offline|sem internet)\b/)) metric="offlineRate";
  else if (has(/\b(que horas|qual hora|qual foi a hora|em que hora|horario|horarios|pico de escuta|hora do dia)\b/)) metric="busyHour";
  else if (has(/\b(taxa de pulos|taxa de pulo|pulei|puladas|pulos|skips)\b/)) metric="skipRate";
  else if (has(/\b(sequencia|dias seguidos|dias consecutivos|streak)\b/)) metric="streak";
  else if (has(/\b(quantos dias|dias ativos|dias com musica)\b/)) metric="activeDays";
  else if (has(/\b(primeira vez|primeira escuta|primeiro registro|quando comecei)\b/)) metric="first";
  else if (has(/\b(ultima vez|ultima escuta|ultimo registro)\b/)) metric="last";
  else if (has(/\b(percentual|porcentagem|proporcao|participacao|fatia)\b/) || question.includes("%")) metric="share";
  else if (has(ranking)) metric={album:"topAlbums",genre:"topGenres",track:"topTracks"}[kind] || "topArtists";
  else if (has(/\b(tempo|minutos|horas|duracao|quanto ouvi|quanto eu ouvi)\b/)) metric="minutes";
  else if (has(/\b(quantos artistas|quais artistas|quantos albuns|quantos generos)\b/) ||
    kind!=="any" && has(/\b(quantos|quantas)\b/) && has(/\b(diferentes|distintos|unicos|variedade)\b/)) metric="unique";
  else if (has(/\b(quantas vezes|quantos|quantas|total|streams|reproducoes|escutas|tocou|toquei)\b/)) metric="streams";
  const explicit=regexMatches(question,/["“]([^"”]+)["”]/g).map(match=>match[1].trim()).filter(Boolean);
  const amount=text.match(/\btop\s+(\d{1,2})\b/);
  let terms=explicit;
  if (!terms.length && archive) terms=findChatNames(text,archive.model,kind);
  if (has(/\b(quem|qual)\b/) && has(/\b(mais ouvi|ouvi mais|mais escutei|escutei mais)\b/)) {
    if (terms.length===2 && has(/\bou\b/)) metric="compare";
    else if (metric==="compare" && !has(/\b(compare|versus|vs)\b/)) metric="topArtists";
  }
  if (terms.length===1 && metric==="compare" && !dates.length && period==="all" && has(/\b(vs|contra|versus|ou)\b/)) {
    metric="missingComparison";
  }
  const targetHint=/\b(?:de|do|da|para) (?:artista )?(.+?)(?: (?:em|no|na|nos|nas|neste|nesse|este|essa|hoje|ontem|entre)\b|$)/g;
  const matchTerms=dates.length ? [] : regexMatches(text,targetHint).map(match=>match[1].trim())
    .filter(part=>part && !/^(?:streams|escuta|escutas|escutar|tempo|reproducao|reproducoes|minutos|horas|musica|vezes|total|tudo|historico|meu historico|artistas|faixas|generos|dias|pulos|reproducao em)$/.test(part)
      && !MONTHS.includes(part) && !/^(?:20\d\d|um ano|uma semana|segunda|terca|quarta|quinta|sexta|sabado|domingo)$/.test(part));
  if (!terms.length && matchTerms.length && ["share","first","last","minutes","streams"].includes(metric)) {
    terms=[matchTerms[matchTerms.length-1]];
  }
  const threshold=text.match(/\b(?:apos|depois de|pelo menos|mais de) (\d{1,4}) dias?\b/);
  const minBreak=threshold ? Math.max(1,Number(threshold[1])+(threshold[0].startsWith("mais de")?1:0)) : 90;
  const scope=period==="all" && ["discovery","returns"].includes(metric) && !has(/\b(todo o historico|desde o comeco|desde sempre)\b/)?"rolling":period;
  const plan={metric,basis,kind,period:scope,terms:terms.slice(0,2),year:yearMatch?Number(yearMatch[1]):0,
    month:monthIndex+1,limit:amount?Math.min(20,Math.max(1,Number(amount[1]))):5, dates,days:rolling?Number(rolling[1]):28,minBreak};
  if (lastChatPlan && /^(e |e$|agora |nesse caso )/.test(text) && (period!=="all" || terms.length || metric!=="unsupported")) {
    if (metric==="unsupported") { plan.metric=lastChatPlan.metric;plan.basis=lastChatPlan.basis; }
    if (!threshold) plan.minBreak=lastChatPlan.minBreak || 90;
    if (period==="all" && !dates.length && !has(/\b(todo o historico|historico completo|desde sempre)\b/)) {
      Object.assign(plan,{period:lastChatPlan.period,year:lastChatPlan.year,month:lastChatPlan.month,dates:lastChatPlan.dates,days:lastChatPlan.days});
    }
    if (!plan.terms.length && (metric==="unsupported" || !plan.metric.startsWith("top"))) plan.terms=lastChatPlan.terms;
    if (kind==="any") plan.kind=lastChatPlan.kind;
  }
  return plan;
}

function chatDates(question) {
  return regexMatches(question,/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/g).map(match=>{
    const [,day,month,year]=match.map(Number);
    const date=new Date(year,month-1,day);
    return date.getFullYear()===year && date.getMonth()===month-1 && date.getDate()===day && year>=1970 && year<=2100 ? date : null;
  }).filter(Boolean).slice(0,2);
}

function findChatNames(text, archive, kind) {
  const sources=kind==="genre"?[archive.genres]:kind==="track"?[archive.tracks,archive.artists]:
    kind==="album"?[archive.albums,archive.artists]:kind==="artist"?[archive.artists]:
    [archive.artists,archive.tracks,archive.albums,archive.genres];
  const padded=" "+text+" ";
  const matches=[];
  for (const source of sources) {
    for (const item of source) {
      const normalized=GiroAnalytics.norm(item.name);
      if (normalized.length<2 || !normalized) continue;
      const index=padded.indexOf(" "+normalized+" ");
      if (index!==-1) matches.push({name:item.name,start:index,end:index+normalized.length});
    }
  }
  matches.sort((a,b)=>b.end-b.start-(a.end-a.start) || a.start-b.start);
  const seen=[];
  for (const item of matches) {
    if (!seen.some(entry=>entry.start<=item.end && item.start<=entry.end)) seen.push(item);
  }
  return seen.sort((a,b)=>a.start-b.start).map(match=>match.name);
}

function chatRange(plan, reference=now()) {
  if (plan.dates.length===2) {
    const [start,last]=plan.dates.slice().sort((a,b)=>a-b);
    return {span:[start,daysLater(last,1)],label:fullDay.format(start)+" a "+fullDay.format(last),period:"interval",anchor:start};
  }
  if (plan.dates.length===1) {
    const [anchor]=plan.dates;
    return {span:spanFor("day",anchor),label:fullDay.format(anchor),period:"day",anchor};
  }
  const thisYear=reference.getFullYear();
  const y=plan.year || thisYear;
  if (plan.period==="date") {
    const period=plan.month ? "month" : "year";
    const anchor=new Date(y,plan.month ? plan.month-1 : 0,1);
    return {span:spanFor(period,anchor),label:plan.month?longMonth.format(anchor):String(y),period,anchor};
  }
  if (plan.period==="chosen") return {span:spanFor(state.period,state.at),label:spanLabel(),period:state.period,anchor:state.at};
  if (plan.period==="rolling") {
    const day=midnight(reference);
    const days=plan.days || 28;
    return {span:[daysLater(day,1-days),daysLater(day,1)],label:days===1?"Hoje":`Últimos ${days} dias`,period:"rolling",anchor:day};
  }
  const byPeriod={today:"day",yesterday:"day",week:"week",week_last:"week",month:"month",month_last:"month",year:"year",year_last:"year",all:"all"};
  let anchor=reference;
  const period=byPeriod[plan.period] || "all";
  if (plan.period==="yesterday" || plan.period.endsWith("_last")) anchor=daysLater(spanFor(period,reference)[0],-1);
  const span=spanFor(period,anchor);
  const label=period==="all"?"Todo o histórico":period==="month"?longMonth.format(anchor):period==="year"?String(anchor.getFullYear()):
    period==="week"?`${shortDate.format(span[0])} a ${shortDate.format(daysLater(span[1],-1))}`:fullDay.format(anchor);
  return {span,label,period,anchor};
}

function chatLookup(term, archive, kind) {
  const normalized=GiroAnalytics.norm(term);
  if (!normalized) return [];
  const searches={artist:["artists"],track:["tracks"],album:["albums"],genre:["genres"],any:["artists","tracks","albums","genres"]};
  const match=[];
  for (const category of searches[kind] || searches.any) {
    for (const item of archive.model[category]) {
      const names=[GiroAnalytics.norm(item.name)];
      if (["tracks","albums"].includes(category) && item.sub) names.push(GiroAnalytics.norm(item.name+" "+item.sub));
      if (names.includes(normalized)) match.push({category,item,label:item.sub?item.name+" · "+item.sub:item.name});
    }
    if (match.length && kind==="any") break;
  }
  return match;
}

// Calendar boundaries use the local date, including 23- and 25-hour days.
function listeningDay(at) {
  const d=new Date(at);
  return Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/86400000;
}

function previousChatSpan(period) {
  const [start,end]=period.span;
  if (period.period==="interval" || period.period==="rolling") {
    return [daysLater(start,listeningDay(start)-listeningDay(end)),start];
  }
  return spanFor(period.period,daysLater(start,-1));
}

function timeCaveat(rows) {
  const parts=[];
  let estimated=0, unknown=0;
  for (const row of rows) {
    if (row[10]===1) estimated++;
    if (row[10]===2) unknown++;
  }
  if (estimated) parts.push(plural(estimated,"duração estimada","durações estimadas"));
  if (unknown) parts.push(plural(unknown,"escuta sem duração","escutas sem duração"));
  return parts.length?"\n"+capital(parts.join(" e "))+" no recorte.":"";
}

function chatContinuity(rows,metric) {
  const dates=new Map();
  for (const row of rows) dates.set(listeningDay(row[0]),row[0]);
  const days=[...dates.keys()].sort((a,b)=>a-b);
  let start=days[0], longest=1, end=days[0], pause=0, resumed=0;
  for (let i=1;i<days.length;i++) {
    const day=days[i], skipped=day-days[i-1]-1;
    if (skipped>pause) { pause=skipped;resumed=day; }
    if (skipped>0) start=day;
    if (day-start+1>longest) { longest=day-start+1;end=day; }
  }
  const date=day=>fullDay.format(dates.get(day));
  if (metric==="break") {
    if (days.length<2) return "Preciso de escutas em pelo menos dois dias para calcular a maior pausa.";
    return pause ? `Entre ${date(resumed-pause-1)} e ${date(resumed)}, houve ${plural(pause,"dia inteiro","dias inteiros")} sem escutas registradas. Foi a maior pausa do período.`
      : "Você tem escutas em todos os dias entre o primeiro e o último registro desse período.";
  }
  return longest===1 ? "Não encontrei dois dias consecutivos com registros nesse recorte." :
    `A maior sequência foi de ${plural(longest,"dia seguido","dias seguidos")}, de ${date(end-longest+1)} a ${date(end)}.`;
}

function activityBuckets(stats,rows,metric) {
  if (metric==="busyWeekday") return stats.week;
  if (metric==="busyMonth") return stats.months;
  if (metric==="busyHour") return stats.hours;
  const days=new Map();
  for (const row of rows) {
    const id=listeningDay(row[0]);
    const day=days.get(id) || {at:row[0],ms:0,count:0};
    day.ms+=row[1];
    day.count++;
    days.set(id,day);
  }
  return [...days.values()];
}

function activityLabel(entry,metric) {
  if (metric==="busyWeekday") return ["às segundas","às terças","às quartas","às quintas","às sextas","aos sábados","aos domingos"][entry.i];
  if (metric==="busyMonth") return "em "+longMonth.format(entry.at);
  if (metric==="busyDay") return "em "+fullDay.format(entry.at);
  return `entre ${hourLabel(entry.i)} e ${hourLabel((entry.i+1)%24)}`;
}

function chatAnswer(plan, archive, question) {
  if (plan.metric==="missingComparison") return {text:"Consegui identificar só um dos itens. Tente usar os dois nomes entre aspas, como “Radiohead” e “Beyoncé”."};
  if (plan.metric==="invalidDate") return {text:"Confira o intervalo. Use até duas datas válidas, como 01/04/2026 e 30/04/2026, ou um período como “últimos 7 dias”."};
  if (plan.metric==="movement") return chatMovement(plan,archive,question);
  const period=chatRange(plan);
  if (plan.metric==="global") return {text:"Seu ZIP do Spotify traz o histórico da sua conta. Para verificar uma posição entre todos os ouvintes, seria preciso ter os dados do Spotify sobre outras contas. Posso localizar sua primeira reprodução e comparar com a data de lançamento quando ela estiver no catálogo."};
  if (plan.metric==="discovery" || plan.metric==="returns") return chatDiscoveries(plan,archive,question,period);
  const [start,end]=period.span;
  const data=period.period==="all"?archive.rows:archive.rows.filter(row=>row[0]>=+start && row[0]<+end);
  const denominator=plan.basis==="minutes"?data.reduce((n,row)=>n+row[1],0):data.length;
  const human=(amount)=>plan.basis==="minutes"?duration(amount,true):plural(amount,"reprodução","reproduções");
  const measured=(items)=>plan.basis==="minutes"?items.reduce((n,row)=>n+row[1],0):items.length;
  const noMatch=(term)=>({text:`Não encontrei “${term}” no seu histórico. Escreva o nome como aparece em Explorar.`,period:period.label});
  if (plan.metric==="unsupported") return {text:"Posso calcular coisas do seu histórico, como participação de um artista, minutos por horário, rankings, pulos e primeiras escutas. Pergunte, por exemplo, “qual foi meu top 5 de artistas no mês passado?”.",period:period.label};
  const lookup=plan.terms.map(term=>{
    const matches=chatLookup(term,archive,plan.kind);
    if (matches.length) return matches;
    // In “quantas faixas diferentes de SZA?”, the requested unit is a track
    // while the filter is an artist.
    if (["track","album"].includes(plan.kind) && ["unique","uniqueWeeks","streams","minutes","share"].includes(plan.metric)) {
      return chatLookup(term,archive,"artist");
    }
    return plan.metric.startsWith("top") ? chatLookup(term,archive,"any") : [];
  });
  const multi=lookup.find(items=>items.length>1);
  if (multi) return {text:`Encontrei mais de um item com esse nome. Qual você quer?\n${multi.slice(0,4).map(x=>"• "+x.label).join("\n")}`,period:period.label};
  const invalid=lookup.findIndex(items=>items.length===0);
  const item=lookup[0] && lookup[0][0];
  const subject=item?item.label:"Você";
  const scope=item?data.filter(row=>matchesGroup(row,item.category,item.item.id)):data;
  if (invalid!==-1) return noMatch(plan.terms[invalid]);
  const links=item && item.category!=="genres"?[{item:item.item,kind:item.category}]:[];
  if (plan.metric==="share" && !item) {
    return {text:"De qual artista, faixa ou gênero? Experimente “qual a porcentagem de streams de Billie Eilish?”.",period:period.label};
  }
  if (plan.metric==="share" && plan.basis==="minutes" && scope.length && scope.every(row=>row[10]===2)) {
    return {text:"Faltam durações para calcular a participação por tempo. Tente perguntar pela porcentagem de reproduções.",period:period.label,links};
  }
  if (plan.metric==="share" && denominator===0) return {text:"Não há escuta registrada para calcular a participação nesse recorte.",period:period.label};
  if (plan.metric==="share") return {text:`${subject} representa ${pct(measured(scope),denominator)} do período. São ${human(measured(scope))} de um total de ${human(denominator)}.${plan.basis==="minutes"?timeCaveat(data):""}`,period:period.label,links};
  if (plan.metric==="streams") return {text:item?`${subject} teve ${plural(scope.length,"reprodução","reproduções")}.`:`Você registrou ${plural(scope.length,"reprodução","reproduções")}.`,period:period.label};
  if (plan.metric==="minutes") {
    const time=scope.reduce((n,row)=>n+row[1],0);
    const label=item?`Você ouviu ${subject} por`:"Você acumulou";
    if (scope.length && scope.every(row=>row[10]===2)) return {text:"As escutas desse recorte não têm duração informada.",period:period.label,links};
    return {text:`${label} ${duration(time,true)} em ${plural(scope.length,"reprodução","reproduções")}.${timeCaveat(scope)}`,period:period.label,links};
  }
  if (plan.metric.startsWith("top")) {
    const category={topArtists:"artists",topTracks:"tracks",topAlbums:"albums",topGenres:"genres"}[plan.metric];
    if (!category) return {text:"Escolha uma categoria de ranking.",period:period.label};
    const accum=makeModel(scope)[category], order=plan.basis==="minutes"?"ms":"count";
    if (order==="ms" && scope.length && scope.every(row=>row[10]===2)) return {text:"Sem durações registradas para montar o ranking por tempo.",period:period.label};
    const list=accum.filter(entry=>order!=="ms" || entry.unknown!==entry.count)
      .sort((a,b)=>b[order]-a[order] || b.count-a.count).slice(0,plan.limit);
    return {text:list.length ? list.map((entry,i)=>`${i+1}. ${entry.name}${entry.sub?" · "+entry.sub:""} — ${human(entry[order])}`).join("\n")+(order==="ms"?timeCaveat(scope):"") : "Não há dados para esse ranking neste período.",period:period.label,
      links:list.slice(0,3).filter(()=>category!=="genres").map(entry=>({item:entry,kind:category}))};
  }
  if (plan.metric==="compare") {
    if (plan.dates.length===2 && !lookup[1]) {
      const dates=plan.dates.slice().sort((a,b)=>a-b);
      const [first,second]=dates.map(date=>scope.filter(row=>listeningDay(row[0])===listeningDay(date)));
      if (plan.basis==="minutes" && [first,second].some(group=>group.length && group.every(row=>row[10]===2))) {
        return {text:"Faltam durações para comparar os dois dias. Tente comparar as reproduções.",period:period.label};
      }
      const a=measured(first), b=measured(second);
      const caveat=plan.basis==="minutes"?timeCaveat([...first,...second]):"";
      const diff=a===b?"Os dois dias empataram.":`No segundo dia houve ${human(Math.abs(b-a))} a ${b>a?"mais":"menos"}.`;
      return {text:`Em ${fullDay.format(dates[0])} houve ${human(a)} e em ${fullDay.format(dates[1])}, ${human(b)}. ${diff}${caveat}`,period:period.label,links};
    }
    const other=lookup[1] && lookup[1][0];
    if (item && other) {
      const a=measured(scope);
      const otherRows=data.filter(row=>matchesGroup(row,other.category,other.item.id));
      const b=measured(otherRows);
      if (plan.basis==="minutes" && [scope,otherRows].some(group=>group.length && group.every(row=>row[10]===2))) {
        return {text:"Faltam durações para comparar os dois itens. Tente comparar as reproduções.",period:period.label};
      }
      const lead=a===b?"Empate.":`${a>b?item.label:other.label} ficou à frente por ${human(Math.abs(a-b))}.`;
      const caveat=plan.basis==="minutes"?timeCaveat([...scope,...otherRows]):"";
      if (other.category!=="genres") links.push({item:other.item,kind:other.category});
      return {text:`${item.label} teve ${human(a)}.\n${other.label} teve ${human(b)}.\n${lead}${caveat}`,period:period.label,links};
    }
    if (period.period!=="all") {
      const [from,to]=previousChatSpan(period);
      const previous=archive.rows.filter(row=>row[0]>=+from && row[0]<+to && (!item || matchesGroup(row,item.category,item.item.id)));
      const a=measured(scope), b=measured(previous);
      if (plan.basis==="minutes" && [scope,previous].some(group=>group.length && group.every(row=>row[10]===2))) {
        return {text:"Faltam durações para comparar esses períodos. Tente comparar as reproduções.",period:period.label};
      }
      const verb=a===b?"O total ficou igual.":`Foram ${human(Math.abs(a-b))} a ${a>b?"mais":"menos"}.`;
      const caveat=plan.basis==="minutes"?timeCaveat([...scope,...previous]):"";
      return {text:`Neste período foram ${human(a)}.\nNo anterior, ${human(b)}.\n${verb}${caveat}`,period:period.label,links};
    }
    return {text:"Diga dois artistas ou indique um período. Por exemplo, “compare SZA e Beyoncé” ou “compare este mês com o anterior”.",period:period.label};
  }
  if (plan.metric==="unique" || plan.metric==="uniqueWeeks") {
    const category=chatCategory(plan,question);
    const label={artists:"artistas",tracks:"faixas",albums:"álbuns",genres:"gêneros"}[category];
    if (plan.metric==="unique") return {text:`O recorte tem ${count.format(makeModel(scope)[category].length)} ${label} diferentes.`,period:period.label};
    const weeks=new Map();
    for (const row of scope) {
      const start=+spanFor("week",new Date(row[0]))[0];
      if (!weeks.has(start)) weeks.set(start,new Set());
      const value=category==="artists"?key(row[3]):category==="tracks"?GiroAnalytics.trackKey(row):
        category==="albums" && row[4]?JSON.stringify([key(row[3]),key(row[4])]):"";
      if (value) weeks.get(start).add(value);
      if (category==="genres") for (const genre of row[6].split(";").map(key).filter(Boolean)) weeks.get(start).add(genre);
    }
    const recent=[...weeks].sort(([a],[b])=>b-a).slice(0,8).reverse();
    return {text:recent.length ? `Nas últimas ${recent.length} semanas do recorte com escutas:\n`+
      recent.map(([at,items])=>`${compareDates([new Date(at),daysLater(new Date(at),7)])}: ${items.size} ${label}`).join("\n")
      : "Não encontrei semanas com escutas nesse recorte.",period:period.label};
  }
  if (!scope.length) return {text:"Não há reproduções nesse recorte.",period:period.label};
  if (plan.metric==="streak" || plan.metric==="break") {
    return {text:chatContinuity(scope,plan.metric),period:period.label,links};
  }
  const stats=GiroAnalytics.summarize(scope,[+start,+end]);

  switch (plan.metric) {
    case "busyWeekday":
    case "busyMonth":
    case "busyDay":
    case "busyHour": {
      const wantsCounts=/\b(reproducoes|streams|vezes|escutas|faixas)\b/.test(GiroAnalytics.norm(question)) && plan.basis!=="minutes";
      const unit=wantsCounts?"count":"ms";
      const buckets=activityBuckets(stats,scope,plan.metric);
      const best=GiroAnalytics.most(buckets,unit);
      if (!best?.[unit]) return {text:"Não há tempo registrado nesse recorte para calcular um pico. Tente perguntar pelas reproduções.",period:period.label};
      const tied=buckets.filter(entry=>entry[unit]===best[unit]);
      const names=tied.slice(0,3).map(entry=>activityLabel(entry,plan.metric)).join(", ");
      const value=unit==="ms"?duration(best.ms,true):plural(best.count,"reprodução","reproduções");
      const result=tied.length===1?`Seu pico foi ${names}, com ${value}.`:
        `Houve empate ${names}${tied.length>3?` e em mais ${tied.length-3}`:""}, com ${value} em cada caso.`;
      return {text:result+(unit==="ms"?timeCaveat(scope):""),period:period.label,links};
    }
    case "first":
    case "last": {
      const at=plan.metric==="first"?stats.first:stats.last;
      const row=scope.find(r=>r[0]===at);
      return {text:`A ${plan.metric==="first"?"primeira":"última"} escuta registrada foi em ${fullDay.format(at)}, às ${clock.format(at)}. Tocou ${row[2]} · ${row[3]}.`,period:period.label};
    }
    case "activeDays": return {text:`Você ouviu música em ${plural(stats.days,"dia","dias")}.`,period:period.label};
    case "shuffleRate":
    case "offlineRate":
    case "skipRate": {
      const index={skipRate:0,shuffleRate:1,offlineRate:2}[plan.metric];
      const flag=stats.flags[index];
      const indicator=["de pulo","de modo aleatório","de escuta offline"][index];
      const lead=["Você pulou","Você ouviu no modo aleatório","Você ouviu offline"][index];
      return {text:flag.measured ? `${lead} ${count.format(flag.count)} de ${count.format(flag.measured)} reproduções com o indicador ${indicator} (${pct(flag.count,flag.measured)}).`+
        (flag.measured<scope.length?` Outras ${count.format(scope.length-flag.measured)} ficaram fora do cálculo por falta desse dado.`:"")
        : `Esse recorte não tem o indicador ${indicator}. Ele aparece em registros compatíveis do histórico estendido.`,period:period.label,links};
    }
    default: return {text:"Tente perguntar por um artista, horário ou período.",period:period.label};
  }
}

function chatDiscoveries(plan,archive,question,period) {
  const discovery=plan.metric==="discovery";
  const inferred=plan.kind==="any" && plan.terms.length ? chatLookup(plan.terms[0],archive,"any")[0]?.category : null;
  const category=inferred || (plan.kind==="any" && !discovery?"tracks":chatCategory(plan,question));
  const minBreak=plan.minBreak || 90;
  const itemId={artists:row=>key(row[3]),tracks:GiroAnalytics.trackKey,
    albums:row=>row[4]?`${key(row[3])}\u0001${key(row[4])}`:""};
  const unsupported={text:"Posso buscar primeiras escutas e retornos de artistas, faixas e álbuns.",period:period.label};
  if (!itemId[category]) return unsupported;
  const [start,end]=period.span.map(Number);
  const played=new Map(), hits=new Map();
  for (let i=archive.rows.length-1;i>=0;i--) {
    const row=archive.rows[i], at=row[0];
    if (at>=end) break;
    const id=itemId[category](row);
    if (!id) continue;
    const previous=played.get(id);
    const gap=previous===undefined ? 0 : listeningDay(at)-listeningDay(previous);
    if (at>=start && (discovery?previous===undefined:gap>=minBreak)) hits.set(id,{at,gap});
    played.set(id,at);
  }
  const byId=new Map(archive.model[category].map(item=>[item.id,item]));
  const recent=[...hits.keys()].sort((a,b)=>hits.get(b).at-hits.get(a).at).map(id=>byId.get(id)).filter(Boolean)
    .filter(item=>!plan.terms.length || plan.terms.some(term=>GiroAnalytics.norm(term)===GiroAnalytics.norm(item.name)))
    .slice(0,plan.limit);
  const text=recent.map(item=>{
    const {at,gap}=hits.get(item.id);
    return `• ${item.name}${item.sub?" · "+item.sub:""} · ${fullDay.format(at)}${discovery?"":` · ${gap} dias desde a escuta anterior`}`;
  }).join("\n");
  return {text: text || (discovery?"Não encontrei primeiras escutas nesse recorte.":`Não encontrei retornos após uma pausa de ${minBreak} dias nesse recorte.`),
    period:period.label,links:recent.slice(0,3).map(item=>({item,kind:category}))};
}

function chatCategory(plan,question) {
  const categories={artist:"artists",track:"tracks",album:"albums",genre:"genres"};
  if (categories[plan.kind]) return categories[plan.kind];
  const text=GiroAnalytics.norm(question);
  if (/\b(albuns|discos)\b/.test(text)) return "albums";
  if (/\b(faixas|musicas|cancoes)\b/.test(text)) return "tracks";
  if (/\b(generos|estilos)\b/.test(text)) return "genres";
  return "artists";
}

function chatMovement(plan,archive,question) {
  const category=chatCategory(plan,question);
  const criteria=plan.basis==="minutes"?"ms":"count";
  const text=GiroAnalytics.norm(question);
  let pair=recentWeekPair(archive.rows);
  if (plan.dates.length===2) {
    const dates=plan.dates.slice().sort((a,b)=>a-b);
    pair={before:spanFor("week",dates[0]),after:spanFor("week",dates[1])};
    if (+pair.before[0]===+pair.after[0]) return {text:"As duas datas caem na mesma semana. Escolha datas em semanas diferentes."};
  } else if (plan.period!=="all" || plan.dates.length===1) {
    const requested=chatRange(plan);
    if (requested.period!=="all") {
      const [start,end]=requested.span;
      const finish=new Date(Math.min(+end,+daysLater(midnight(now()),1)));
      const [oldStart,oldEnd]=previousChatSpan(requested);
      const dayNumber=date=>Date.UTC(date.getFullYear(),date.getMonth(),date.getDate())/86400000;
      const length=dayNumber(finish)-dayNumber(start);
      const beforeEnd=finish<end ? new Date(Math.min(+oldEnd,+daysLater(oldStart,length))) : oldEnd;
      pair={before:[oldStart,beforeEnd],after:[start,finish]};
    }
  }
  const compared=compareListening(archive.rows,pair,category,criteria);
  if (!compared || !compared.before.total || !compared.after.total) {
    return {text:"Preciso de escutas nos dois períodos para comparar posições. Experimente indicar duas datas em semanas diferentes, como 03/08/2026 e 10/08/2026."};
  }
  const caption=`${compareDates(pair.before)} × ${compareDates(pair.after)}`;
  const match=plan.terms.length ? chatLookup(plan.terms[0],archive,plan.kind) : [];
  if (plan.terms.length && match.length!==1) return {text:`Qual item você quer comparar? Procure pelo nome exato em Explorar e tente novamente.`,period:caption};
  if (match.length===1 && match[0].category!==category) {
    const group=match[0].category;
    const alternate=compareListening(archive.rows,pair,group,criteria);
    const story=movementPhrase(alternate,match[0].item.id);
    return {text:story?story.text:"Esse item ficou fora dos dois rankings.",period:caption,
      links:story && group!=="genres" ? [{item:story.item,kind:group}] : []};
  }
  const askedFall=/\b(caiu|cairam|queda|desceu|perdeu)\b/.test(text);
  const changes=[...compared.newRanks.values()].filter(item=>compared.oldRanks.has(item.id)).map(item=>({
    id:item.id, delta:compared.oldRanks.get(item.id).rank-item.rank
  })).filter(entry=>askedFall?entry.delta<0:entry.delta>0).sort((a,b)=>askedFall?a.delta-b.delta:b.delta-a.delta);
  const id=match[0]?.item.id || changes[0]?.id;
  const story=id ? movementPhrase(compared,id) : null;
  return {text:story ? story.text : match.length ? "Esse item ficou fora dos dois rankings." :
    askedFall ? "Nenhum dos itens presentes nos dois períodos caiu de posição nesse recorte." :
      `Nenhum dos itens presentes nos dois períodos subiu de posição. Você ouviu ${compared.before.artists.length} artistas no primeiro período e ${compared.after.artists.length} no segundo.`,
    period:caption,links:story && category!=="genres"?[{item:story.item,kind:category}]:[]};
}

function chatScreen() {
  chatReset();
  const online=nvidiaSettings?.enabled===true;
  const example=isDemo()?"Billie Eilish":model && model.artists[0] ? model.artists[0].name : "um artista";
  const suggestions=["Gráfico dos meus artistas este mês","Como seria sem "+example+"?","Quem mais subiu no ranking entre as semanas?",`Qual a porcentagem de streams de ${example}?`,
    "Qual foi meu dia recorde?", "Em qual dia da semana mais ouvi música?", "Qual foi minha maior pausa?",
    "Quais artistas descobri neste mês?","Quais artistas estou deixando de ouvir?",
    "Qual música representa cada ano?", "Quais faixas merecem uma segunda chance?"];
  return welcome("Chat musical",online?"Converse sobre sua música com a NVIDIA.":"Seu histórico responde, mesmo offline.")+listenNote(info)+insightDeck()+
    `<section class="chat-shell"><div class="chat-top"><span class="tile-icon">${icon("chat")}</span><div><h2>Conversa com o Giro</h2>
      <p>${online?"NVIDIA ativa · Estatísticas calculadas no aparelho":"Modo offline · Cálculos no aparelho"}</p></div>
      <div class="chat-tools">
        ${button("Memória",null,"pulse","secondary small","memory",chatBusy)}
        ${native ? button("NVIDIA",null,"chat:nvidiaSettings","secondary small","",chatBusy) : ""}
        ${chatLog.length ? button("Nova conversa",null,"chat:clear","secondary small","",chatBusy) : ""}</div></div>
    <div class="chat-thread" role="log" aria-live="polite">${chatLog.length ? chatLog.map(entry=>{
      const links=(entry.links || []).map(item=>{
        const i=listActions.push({type:"group",item:item.item,kind:item.kind})-1;
        return button(item.item.name,"right","row","secondary small",i);
      }).join("");
      const name=entry.role==="user"?"Você":entry.remote?"Giro · NVIDIA":"Giro";
      return `<div class="chat-message ${entry.role}"><small>${name}</small><p>${esc(entry.text)}</p>${entry.bars?Pulse.chart(entry.bars):""}
        ${entry.period ? `<span class="chat-scope">${esc(capital(entry.period))} · Cálculo local</span>`:""}
        ${entry.note ? `<span class="chat-scope">${esc(entry.note)}</span>`:""}
        ${entry.verifiedText && entry.verifiedText!==entry.text ? `<details class="chat-facts"><summary>Dados calculados pelo Giro</summary><p>${esc(entry.verifiedText)}</p></details>`:""}
        ${links ? `<div class="actions chat-links">${links}</div>`:""}</div>`;
    }).join("") : `<div class="chat-welcome"><span class="tile-icon">${icon("spark")}</span><h3>O que mudou na sua trilha sonora?</h3>
      <p>Pergunte pelo ranking de um artista, compare duas semanas ou continue com “e no mês passado?”.</p></div>`}
      ${chatBusy ? loading("Analisando seu histórico…") : ""}</div>
    ${!chatLog.length ? `<div class="chat-prompts">${suggestions.map(s=>button(s,"arrow","chat:prompt","secondary small",s)).join("")}</div>` : ""}
    <form class="chat-compose" id="chat-compose"><input name="question" type="text" maxlength="450" required autocomplete="off" aria-label="Sua pergunta" placeholder="Pergunte sobre sua música…">
      <button class="button primary" type="submit" ${chatBusy?"disabled":""} aria-label="Enviar pergunta">${icon("arrow")}</button></form>
    </section>`;
}

function renderChatUpdate(preserveDraft=false) {
  if (state.tab!=="chat" || entityView()) return;
  const old=preserveDraft ? $("#chat-compose input") : null;
  const focused=old && old===document.activeElement;
  render();
  if (old && (old.value || focused)) {
    const input=$("#chat-compose input");
    if (input) {
      input.value=old.value;
      if (focused) {
        input.focus({preventScroll:true});
        input.setSelectionRange(old.selectionStart,old.selectionEnd);
      }
    }
  }
  const thread=$(".chat-thread");
  if (thread) thread.scrollTop=thread.scrollHeight;
}

async function sendChat(question) {
  question=question.trim().slice(0,450);
  if (!question || chatBusy) return;
  if (/nvapi-[A-Za-z0-9_-]{16,}/i.test(question)) {
    toast("Salve a chave em Chat → NVIDIA.");
    renderChatUpdate();
    return;
  }
  chatReset();
  const token=revision;
  chatBusy=true;
  const userMessage={role:"user",text:question};
  chatLog.push(userMessage);
  renderChatUpdate();
  try {
    const [archive,settings]=await Promise.all([completeHistory(),readNvidiaSettings().catch(()=>null)]);
    if (revision!==token) return;
    let plan=parseQuestion(question,archive), answer;
    answer=Pulse.ask(question,archive,plan);
    if (!answer && settings?.enabled) {
      userMessage.remote=true;
      try {
        const result=await nvidiaResponse(question,plan,archive,token);
        if (!result || revision!==token) return;
        ({plan,answer}=result);
      } catch (error) {
        if (revision!==token) return;
        answer=offlineNvidiaAnswer(chatAnswer(plan,archive,question),error);
      }
    } else if(!answer) answer=chatAnswer(plan,archive,question);
    if (!["unsupported","invalidDate","missingComparison"].includes(plan.metric)) lastChatPlan=plan;
    chatLog.push({role:"assistant",...answer});
    Pulse.save();
  } catch (error) {
    if (revision===token) chatLog.push({role:"assistant",text:error.message});
  } finally {
    chatBusy=false;
    renderChatUpdate(revision===token);
  }
}

async function chatAction(action,value) {
  if (action==="prompt") await sendChat(value);
  else if (action==="nvidiaSettings") await openNvidiaSettings();
  else if (action==="nvidiaRecommended") setRecommendedNvidiaModel($("#nvidia-form"));
  else if (action==="nvidiaTest") await testNvidiaSettings($("#nvidia-form"));
  else if (action==="nvidiaRemove") await saveNvidiaSettings($("#nvidia-form"),true);
  else if (action==="clear" && !chatBusy) {
    chatLog.length=0;
    lastChatPlan=null;
    Pulse.save();
    renderChatUpdate();
  }
}
