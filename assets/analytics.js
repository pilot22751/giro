/* Shared calculations for the dashboard, detail pages, quiz and chat. */
const GiroAnalytics = (() => {
  "use strict";

  const dayMs = 86400000;
  const norm = (value) => String(value).normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9\u00c0-\uffff]+/g, " ").trim().replace(/\s+/g, " ");
  const dayKey = (date) => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / dayMs;
  const trackKey = (row) => String(row[3]).trim().normalize("NFC").toLocaleLowerCase("pt-BR") + "\u0001"
    + String(row[2]).trim().normalize("NFC").toLocaleLowerCase("pt-BR");
  const frac = (part,total) => total ? part / total : 0;
  const most = (items, metric="ms") => items.slice().sort((a,b) => b[metric]-a[metric] || b.count-a.count)[0];

  function summarize(rows, range) {
    const hours = Array.from({length:24}, (_,i) => ({i,ms:0,count:0}));
    const week = Array.from({length:7}, (_,i) => ({i,ms:0,count:0}));
    const heat = Array.from({length:7}, () => Array(24).fill(0));
    const days = new Map();
    const months = new Map();
    const reasons = new Map();
    const flags = [{name:"Pulos", known:1, yes:2, count:0, measured:0},
      {name:"Modo aleatório",known:4,yes:8,count:0,measured:0},
      {name:"Offline",known:16,yes:32,count:0,measured:0}];
    let ms=0, first=Infinity, last=-Infinity;
    for (const row of rows) {
      const end=row[0], duration=row[1];
      const d=new Date(end);
      const weekday=(d.getDay()+6)%7;
      ms+=duration;
      first=Math.min(first,end);
      last=Math.max(last,end);
      hours[d.getHours()].count++;
      week[weekday].count++;
      const dk=dayKey(d);
      const day=days.get(dk) || {at:end,ms:0,count:0};
      day.ms+=duration; day.count++;
      days.set(dk,day);
      const monthKey=d.getFullYear()*12+d.getMonth();
      const month=months.get(monthKey) || {at:+new Date(d.getFullYear(),d.getMonth(),1),ms:0,count:0};
      month.ms+=duration; month.count++;
      months.set(monthKey,month);
      // Export timestamps mark the end. Split the estimated continuous interval across local hours.
      let at=Math.max(end-duration,range ? range[0] : 0);
      while (at<end) {
        const t=new Date(at);
        const remaining=3600000-t.getMinutes()*60000-t.getSeconds()*1000-t.getMilliseconds();
        const amount=Math.min(end-at,remaining);
        const index=t.getHours();
        const dow=(t.getDay()+6)%7;
        hours[index].ms+=amount;
        week[dow].ms+=amount;
        heat[dow][index]+=amount;
        at+=amount;
      }
      for (const flag of flags) {
        if (row[7] & flag.known) flag.measured++;
        if (row[7] & flag.yes) flag.count++;
      }
      if (row[8]) reasons.set(row[8],(reasons.get(row[8]) || 0)+1);
    }
    let streak=0, current=0, previous=-Infinity;
    for (const day of [...days.keys()].sort((a,b)=>a-b)) {
      current=day===previous+1 ? current+1 : 1;
      streak=Math.max(streak,current);
      previous=day;
    }
    return {ms,count:rows.length,first:rows.length ? first : null,last:rows.length ? last : null,
      hours,week,heat,days:days.size,streak,flags,reasons,
      busiestDay:most([...days.values()]),months:[...months.values()].sort((a,b)=>a.at-b.at)};
  }

  function relatedArtists(rows, artist, limit=6) {
    const target=norm(artist);
    const byArtist=new Map();
    const artistDays=new Set();
    for (const row of rows) {
      const name=norm(row[3]);
      const day=dayKey(new Date(row[0]));
      if (name===target) {
        artistDays.add(day);
      } else {
        const item=byArtist.get(name)||{name:row[3],days:new Set(),row};
        item.days.add(day);
        byArtist.set(name,item);
      }
    }
    const related=[];
    for (const item of byArtist.values()) {
      let together=0;
      for (const date of item.days) if (artistDays.has(date)) together++;
      if (together>0) related.push({name:item.name,row:item.row,together,
        similarity:frac(together,artistDays.size+item.days.size-together)});
    }
    return related.sort((a,b)=>b.similarity-a.similarity || b.together-a.together).slice(0,limit);
  }

  function releaseDistance(release, at) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(release || "") || !Number.isFinite(at)) return null;
    const parsed=new Date(release+"T00:00:00Z");
    if (!Number.isFinite(+parsed) || parsed.toISOString().slice(0,10)!==release) return null;
    const gap=dayKey(new Date(at))-Math.floor(+parsed/dayMs);
    return gap>=0 ? gap : null;
  }

  function quiz(model, summary, random=Math.random, choices=4) {
    const questions=[];
    function choose(prompt, answer, options, note) {
      const distractors=[...new Set(options)].filter(v=>v!==answer);
      if (distractors.length<Math.min(2,choices-1)) return;
      const shuffle = (a) => {
        for (let at=a.length-1;at>0;at--) {
          const next=Math.floor(random()*(at+1));
          [a[at],a[next]]=[a[next],a[at]];
        }
        return a;
      };
      questions.push({prompt,answer,options:shuffle([answer,...shuffle(distractors).slice(0,choices-1)]),note});
    }
    const artists=model.artists;
    if (artists.length>=Math.min(choices,3) && artists[0].count>artists[1].count) {
      choose("Qual artista teve mais reproduções?",artists[0].name,artists.slice(1,8).map(a=>a.name),
        artists[0].count+" reproduções no período.");
    }
    const tracks=model.tracks;
    if (tracks.length>=Math.min(choices,3) && tracks[0].count>tracks[1].count) {
      const label=t=>t.name+" · "+t.sub;
      choose("Qual faixa você repetiu mais?",label(tracks[0]),tracks.slice(1,8).map(label),
        tracks[0].count+" reproduções no período.");
    }
    const minuteRank=artists.slice().sort((a,b)=>b.ms-a.ms);
    if (!model.unknown && minuteRank.length>=Math.min(choices,3) && minuteRank[0].ms>minuteRank[1].ms) {
      choose("Quem ocupou mais tempo no seu histórico?",minuteRank[0].name,minuteRank.slice(1,8).map(a=>a.name),
        Math.round(minuteRank[0].ms/60000)+" min de escuta no período.");
    }
    const hourRank=summary.hours.slice().sort((a,b)=>b.ms-a.ms);
    if (!model.unknown && hourRank[0].ms>hourRank[1].ms) {
      const label=h=>String(h.i).padStart(2,"0")+"h";
      choose("Em qual horário você acumulou mais minutos?",label(hourRank[0]),hourRank.slice(1,9).map(label),
        Math.round(hourRank[0].ms/60000)+" min nesse horário.");
    }
    const genres=model.genres;
    if (genres.length>=Math.min(choices,3) && genres[0].count>genres[1].count) {
      choose("Qual gênero teve mais reproduções classificadas?",genres[0].name,genres.slice(1,8).map(a=>a.name),
        genres[0].count+" escutas classificadas nesse gênero.");
    }
    const albums=model.albums;
    if (albums.length>=Math.min(choices,3) && albums[0].count>albums[1].count) {
      const label=album=>album.sub ? album.name+" · "+album.sub : album.name;
      choose("Qual álbum teve mais reproduções?",label(albums[0]),albums.slice(1,8).map(label),
        albums[0].count+" escutas desse álbum no período.");
    }
    const dayNames=["Segunda","Terça","Quarta","Quinta","Sexta","Sábado","Domingo"];
    const days=summary.week.slice().sort((a,b)=>b.ms-a.ms);
    if (!model.unknown && days[0].ms>days[1].ms) {
      choose("Qual dia da semana somou mais minutos?",dayNames[days[0].i],days.slice(1).map(d=>dayNames[d.i]),
        Math.round(days[0].ms/60000)+" min nesse dia da semana.");
    }
    return questions;
  }

  return {norm,trackKey,frac,most,summarize,relatedArtists,releaseDistance,quiz};
})();
if (typeof module!=="undefined") module.exports=GiroAnalytics;
