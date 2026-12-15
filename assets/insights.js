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
  if (!before) return {item:after,tone:"lime",title:`Estreou em #${after.rank}`,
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
    {tone:"olive",title:duration(Math.abs(after.ms-before.ms),true)+(after.ms>=before.ms?" a mais":" a menos"),
      text:`${duration(before.ms,true)} no primeiro período e ${duration(after.ms,true)} no segundo.`}
  ].filter(Boolean);
}

function prepareInsights() {
  if (state.tab!=="chat" || entityView()) return;
  const id=revision+"/"+isDemo();
  if (insightMemo?.id===id) return;
  const memo={id,loading:true};
  insightMemo=memo;
  completeHistory().then(archive=>{
    memo.comparison=compareListening(archive.rows,recentWeekPair(archive.rows));
  }).catch(()=>{}).finally(()=>{
    memo.loading=false;
    if (insightMemo===memo && state.tab==="chat" && !entityView() && !chatBusy && !$("#chat-compose input:focus")) render();
  });
}

function insightDeck() {
  if (!insightMemo || insightMemo.id!==revision+"/"+isDemo() || insightMemo.loading) return "";
  const data=insightMemo.comparison;
  const stories=insightStories(data);
  if (!stories.length) return "";
  const subtitle=`${compareDates(data.pair.before)} × ${compareDates(data.pair.after)} · semanas completas com registros`;
  return studioPanel("O que mudou nas suas escutas",subtitle,
    `<div class="insight-deck">${stories.map(story=>{
      const link=story.item ? listActions.push({type:"group",item:story.item,kind:data.category})-1 : -1;
      return `<article class="insight-story ${story.tone}">${story.item ? cover(story.item.name,data.category,story.item.entry) : ""}
        <strong>${esc(story.title)}</strong><p>${esc(story.text)}</p>
        ${link>=0 ? button("Ver artista","right","row","secondary small",link) : ""}</article>`;
    }).join("")}</div>`);
}
