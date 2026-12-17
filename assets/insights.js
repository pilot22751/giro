"use strict";

let insightMemo;

function recentWeekPair(data, reference=now()) {
  const current=+spanFor("week",reference)[0];
  const last=data.find(row=>row[0]<current);
  if (!last) return null;
  const [start,end]=spanFor("week",new Date(last[0]));
  return {
    before:[daysLater(start,-7),start],
    after:[start,end]
  };
}

function rankEntries(items, unit="count") {
  const list=[...items].sort((a,b)=>b[unit]-a[unit] || a.name.localeCompare(b.name,"pt-BR"));
  let rank=0;
  return new Map(list.map((item,i)=>{
    if (i===0 || item[unit]!==list[i-1][unit]) rank=i+1;
    return [item.id,{...item,rank}];
  }));
}

function compareListening(data, pair, category="artists", unit="count") {
  if (!pair) return null;
  const period=([from,until])=>makeModel(data.filter(row=>row[0]>=+from && row[0]<+until));
  const before=period(pair.before), after=period(pair.after);
  return {pair,before,after,oldRanks:rankEntries(before[category],unit),newRanks:rankEntries(after[category],unit),category,unit};
}

function compareDates(span) {
  const [start,end]=span;
  const finish=daysLater(end,-1);
  return +start===+finish ? shortDate.format(start) : `${shortDate.format(start)} a ${shortDate.format(finish)}`;
}

function movementPhrase(comparison, id) {
  const {oldRanks,newRanks,unit}=comparison;
  const before=oldRanks.get(id), after=newRanks.get(id);
  if (!before && !after) return null;
  const name=(after||before).name;
  const measures=value=>unit==="ms" ? duration(value,true) : plural(value,"reprodução","reproduções");
  if (!before) return {item:after,tone:"lime",title:`Entrou em #${after.rank}`,
    text:`${name} não apareceu no período anterior e chegou à ${after.rank}ª posição com ${measures(after[unit])}.`};
  if (!after) return {item:before,tone:"rose",title:`Saiu do ranking`,
    text:`${name} estava em ${before.rank}º e ficou sem reproduções no segundo período.`};
  const delta=before.rank-after.rank;
  return {item:after,tone:delta>0?"lime":delta<0?"rose":"accent",
    title:delta===0?`Ficou em #${after.rank}`:`#${before.rank} → #${after.rank}`,
    text:`${name} ${delta>0?"subiu":delta<0?"caiu":"se manteve no ranking"} ${delta!==0?`do ${before.rank}º para o ${after.rank}º lugar`:`em ${after.rank}º`}. Foram ${measures(before[unit])} no primeiro período e ${measures(after[unit])} no segundo.${delta>=5 && after[unit]>before[unit] ? " Que virada!" : ""}`};
}

function insightStories(comparison) {
  if (!comparison) return [];
  const {before,after,oldRanks,newRanks}=comparison;
  if (!before.total || !after.total) return [];
  const rises=[...newRanks.values()].filter(item=>oldRanks.has(item.id) && oldRanks.get(item.id).rank>item.rank)
    .sort((a,b)=>(oldRanks.get(b.id).rank-b.rank)-(oldRanks.get(a.id).rank-a.rank));
  const entrants=[...newRanks.values()].filter(item=>!oldRanks.has(item.id));
  const active=after.artists.length;
  const diff=active-before.artists.length;
  return [
    rises.length ? movementPhrase(comparison,rises[0].id) : null,
    entrants.length ? movementPhrase(comparison,entrants[0].id) : null,
    {tone:diff>=0?"accent":"rose",title:diff===0?`${active} artistas`:`${diff>0?"+":""}${diff} artistas`,
      text:`Você ouviu ${before.artists.length} artistas diferentes no primeiro período e ${active} no segundo.`},
    before.unknown || after.unknown ? null : {
      tone:"olive",title:after.ms===before.ms?"Mesmo tempo":duration(Math.abs(after.ms-before.ms),true)+(after.ms>before.ms?" a mais":" a menos"),
      text:`${duration(before.ms,true)} no primeiro período e ${duration(after.ms,true)} no segundo.`+
        (before.estimated || after.estimated ? " Inclui durações estimadas." : "")
    }
  ].filter(Boolean);
}

// A new library may only have a few days of listens. These stories need no prior week.
function listeningStories(archive,span) {
  const [start,end]=span.map(Number);
  const daysByArtist=new Map(), days=new Set(), byDay=new Map(), previous=new Map();
  let comeback=null;
  for (const row of archive.rows) {
    if (row[0]>=end) continue;
    const id=key(row[3]);
    if (row[0]<start) {
      if (daysByArtist.has(id) && !previous.has(id)) {
        const first=daysByArtist.get(id).first;
        const gap=listeningDay(first)-listeningDay(row[0]);
        if (gap>=30 && (!comeback || gap>comeback.gap)) comeback={id,gap,first};
        previous.set(id,row[0]);
      }
      if (previous.size===daysByArtist.size) break;
      continue;
    }
    const day=listeningDay(row[0]);
    const artist=daysByArtist.get(id) || {id,days:0,plays:0};
    if (artist.lastDay!==day) artist.days++;
    artist.first=row[0];
    artist.lastDay=day;
    artist.plays++;
    daysByArtist.set(id,artist);
    days.add(day);
    const activity=byDay.get(day) || {at:row[0],plays:0};
    activity.plays++;
    byDay.set(day,activity);
  }
  if (!days.size) return [];
  const strongest=[...daysByArtist.values()].sort((a,b)=>b.days-a.days || b.plays-a.plays)[0];
  const top=archive.model.artists.find(item=>item.id===strongest.id);
  const returnee=comeback && archive.model.artists.find(item=>item.id===comeback.id);
  const peak=[...byDay.values()].sort((a,b)=>b.plays-a.plays)[0];
  return [
    returnee ? {item:returnee,tone:"lime",title:"De volta à fila",
      text:`Em ${shortDate.format(comeback.first)}, ${returnee.name} reapareceu no seu histórico ${count.format(comeback.gap)} dias após o registro anterior.`} : null,
    top && days.size>1 ? {item:top,tone:"accent",title:`${strongest.days} de ${days.size} dias`,
      text:`${top.name} apareceu em ${plural(strongest.days,"dia","dias")} dos ${days.size} com música. Foram ${plural(strongest.plays,"reprodução","reproduções")} nesse período.`} : null,
    {tone:"olive",title:capital(shortDate.format(peak.at)),
      text:`Seu dia mais ativo teve ${plural(peak.plays,"reprodução","reproduções")}. Você ouviu ${plural(daysByArtist.size,"artista","artistas")} ao longo do período.`}
  ].filter(Boolean);
}

function prepareInsights() {
  if (state.tab!=="chat" || entityView()) return;
  const id=revision+"/"+isDemo();
  if (insightMemo?.id===id) return;
  const memo={id,loading:true};
  insightMemo=memo;
  completeHistory().then(archive=>{
    const pair=recentWeekPair(archive.rows);
    const comparison=compareListening(archive.rows,pair);
    memo.stories=insightStories(comparison);
    if (!archive.rows.length) return;
    if (memo.stories.length) {
      memo.subtitle=`${compareDates(pair.before)} × ${compareDates(pair.after)} · semanas completas com registros`;
      memo.stories.push(...listeningStories(archive,pair.after).slice(0,2).map(story=>({...story,text:story.text+" · "+compareDates(pair.after)})));
    } else {
      const last=midnight(new Date(archive.rows[0][0]));
      const first=midnight(new Date(archive.rows[archive.rows.length-1][0]));
      const start=new Date(Math.max(+first,+daysLater(last,-27)));
      const span=[start,daysLater(last,1)];
      memo.subtitle=+start===+last?fullDay.format(last):fullDay.format(start)+" a "+fullDay.format(last);
      memo.stories=listeningStories(archive,span);
      memo.single=true;
    }
  }).catch(()=>{}).finally(()=>{
    memo.loading=false;
    if (insightMemo===memo && state.tab==="chat" && !entityView() && !chatBusy && !$("#chat-compose input:focus") && !$("#chat-compose input")?.value) render();
  });
}

function insightDeck() {
  if (!insightMemo || insightMemo.id!==revision+"/"+isDemo() || insightMemo.loading) return "";
  const {stories,subtitle,single}=insightMemo;
  if (!stories?.length) return "";
  return studioPanel(single?"Destaques das suas escutas":"O que mudou nas suas escutas",subtitle,
    `<div class="insight-deck">${stories.map(story=>{
      const link=story.item ? listActions.push({type:"group",item:story.item,kind:"artists"})-1 : -1;
      return `<article class="insight-story ${story.tone}">${story.item ? cover(story.item.name,"artists",story.item.entry) : ""}
        <strong>${esc(story.title)}</strong><p>${esc(story.text)}</p>
        ${link>=0 ? button("Ver artista","right","row","secondary small",link) : ""}</article>`;
    }).join("")}</div>`);
}
