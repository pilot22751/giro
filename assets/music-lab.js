"use strict";
const MusicLab=(()=>{
  const day=t=>{const d=new Date(t);return Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/86400000;};
  const year=t=>new Date(t).getFullYear();
  function analyze(rows){
    const years=new Map(),artists=new Map(),tracks=new Map(),days=new Set(),months=new Map();
    let night=0;
    for(const r of rows){
      const d=new Date(r[0]),y=d.getFullYear(),month=y*12+d.getMonth(),a=key(r[3]),t=GiroAnalytics.trackKey(r);
      if(!years.has(y))years.set(y,{artists:new Map(),tracks:new Set(),days:new Set(),total:0,old:0});
      const s=years.get(y);
      s.total++;s.days.add(day(r[0]));s.tracks.add(t);
      s.artists.set(a,(s.artists.get(a)||0)+1);
      if(d.getHours()<6)night++;
      days.add(day(r[0]));
      if(!artists.has(a)||artists.get(a)>month)artists.set(a,month);
      if(!tracks.has(t)||tracks.get(t)>y)tracks.set(t,y);
    }
    for(const month of artists.values())months.set(month,(months.get(month)||0)+1);
    for(const r of rows)if(tracks.get(GiroAnalytics.trackKey(r))<year(r[0]))years.get(year(r[0])).old++;
    let streak=0,run=0,last=-2;
    for(const d of [...days].sort((a,b)=>a-b)){run=d===last+1?run+1:1;streak=Math.max(run,streak);last=d;}
    return {years,night,streak,discoveries:Math.max(0,...months.values())};
  }
  function dna(rows,selected){
    const {years}=analyze(rows),list=[...years.keys()].sort((a,b)=>b-a);
    const y=years.has(+selected)?+selected:list[0],s=years.get(y);
    const top=[...s.artists.values()].sort((a,b)=>b-a).slice(0,5).reduce((a,b)=>a+b,0);
    const first=[...s.artists.keys()].filter(a=>![...years].some(([k,x])=>k<y&&x.artists.has(a))).length;
    const values=[["Artistas distintos por escuta",s.artists.size/s.total],["Fidelidade ao top 5",top/s.total],
      ["Faixas ouvidas em anos anteriores",s.old/s.total],["Artistas novos no histórico",first/s.artists.size],
      ["Escutas repetidas no ano",1-s.tracks.size/s.total],["Dias ativos no intervalo observado",s.days.size/(Math.max(...s.days)-Math.min(...s.days)+1)]];
    const title=values[2][1]>.6?"Nostálgico":values[1][1]>.7?"Fã de carteirinha":values[4][1]>.8?"No repeat":values[3][1]>.5?"Explorador":"Camaleão";
    return Personal.panel(y+" · "+title,list.map(n=>Personal.btn(String(n),"dna/"+n)).join("")+
      values.map(([label,f])=>'<p>'+label+' · '+(f*100).toLocaleString("pt-BR",{maximumFractionDigits:2})+'%</p><progress max="1" value="'+f+'"></progress>').join("")+
      "<p>Com base nos registros disponíveis. O primeiro ano pode superestimar descobertas.</p>");
  }
  function awards(rows,m){
    const a=analyze(rows);
    const decades=new Set(m.tracks.map(t=>releaseDates.get(t.id)?.slice(0,3)).filter(v=>/^\d{3}$/.test(v)));
    const medals=[["Coruja · escutas antes das 6h",a.night,100],["Imparável · dias seguidos",a.streak,30],
      ["Colecionador · álbuns",m.albums.length,500],["Viajante · países",Atlas.groups(m).size,30],
      ["Fã absoluto · escutas de "+m.artists[0].name,m.artists[0].count,1000],["Viajante do tempo · décadas identificadas",decades.size,6],
      ["Descobridor · artistas novos em um mês",a.discoveries,50],["Lenda do Giro · reproduções",rows.length,100000]];
    const done=medals.filter(([,n,g])=>n>=g).length;
    return '<p>Nível musical '+(1+done)+' · '+done+' de 8 medalhas. Complete países no Mapa e datas em Idade musical.</p>'+
      medals.map(([name,n,g])=>Personal.panel((n>=g?"✓ ":"")+name,'<progress max="'+g+'" value="'+n+'"></progress> '+n+' / '+g)).join("");
  }
  function mix(rows,y){
    const pool=y?rows.filter(r=>year(r[0])===+y):rows;
    const last=new Map();
    for(const r of pool){const k=GiroAnalytics.trackKey(r);last.set(k,Math.max(r[0],last.get(k)||0));}
    const tracks=makeModel(pool).tracks;
    const lost=tracks.filter(t=>last.get(GiroAnalytics.trackKey(t.entry))<daysLater(now(),-90));
    const picks=y||!lost.length?tracks:lost;
    return (y?"Seleção de "+y:lost.length?"Há mais de 90 dias sem tocar":"Favoritas do histórico")+
      "\n"+(picks.slice(0,12).map(t=>t.name+" — "+t.sub).join("\n")||"Sem escutas nesse ano.");
  }
  function ask(q,rows){
    if(/segunda chance|recomende|redescobrir|playlist.*(?:19|20)\d{2}/.test(q))return mix(rows,q.match(/\b(?:19|20)\d{2}\b/)?.[0]);
    if(/deixando de ouvir|ouvindo menos/.test(q)){
      const recent=makeModel(rows.filter(r=>r[0]>=daysLater(now(),-29)));
      const prev=makeModel(rows.filter(r=>r[0]>=daysLater(now(),-59)&&r[0]<daysLater(now(),-29)));
      const counts=new Map(recent.artists.map(x=>[x.id,x.count]));
      return "Quedas nos últimos 30 dias em relação aos 30 anteriores\n"+(prev.artists.map(x=>[x.name,x.count-(counts.get(x.id)||0)]).filter(x=>x[1]>0).sort((a,b)=>b[1]-a[1]).slice(0,5).map(([n,v])=>n+" · −"+v).join("\n")||"Nenhuma queda registrada.");
    }
    if(/cada ano|mudanca de gosto|fase musical mais diferente/.test(q)){
      const groups=new Map();
      for(const r of rows){const y=year(r[0]);if(!groups.has(y))groups.set(y,[]);groups.get(y).push(r);}
      let prev,best=0,change="";
      const lines=[...groups.keys()].sort().map(y=>{
        const m=makeModel(groups.get(y)),top=m.artists.slice(0,10).map(x=>x.id);
        if(prev&&prev.y===y-1){
          const diff=top.filter(id=>!prev.top.includes(id)).length;
          if(diff>best){best=diff;change=y+" · "+diff+" entradas no top 10 de artistas em relação a "+prev.y;}
        }
        prev={top,y};return y+" · "+m.tracks[0].name+" — "+m.tracks[0].sub;
      });
      return (change?"Maior mudança em "+change+"\n":"")+"Faixas líderes por ano\n"+lines.join("\n");
    }
  }
  return {ask,mix,awards,dna,analyze};
})();
