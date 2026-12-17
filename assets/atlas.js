"use strict";
const Atlas=(()=>{
  const cacheKey="giro-geografia";
  let countries=new Map(),serial=0;
  try{countries=new Map(JSON.parse(localStorage.getItem(cacheKey)));}catch{}
  const demos=["US","FR","US","BR","BR","US","CA","BR","GB","GB"];
  function groups(m){
    const result=new Map();
    for(const a of m.artists){
      const code=isDemo()?demos[demoArtists.findIndex(x=>x[0]===a.name)]:countries.get(a.id);
      if(!/^[A-Z]{2}$/.test(code))continue;
      if(!result.has(code))result.set(code,[]);
      result.get(code).push(a);
    }
    return result;
  }
  function clear(){serial++;countries.clear();localStorage.removeItem(cacheKey);}
  async function show(m,id){
    const token=++serial;
    let failed=0;
    if(id==="lookup"&&native&&!isDemo()){
      const batch=m.artists.filter(a=>!countries.has(a.id)).slice(0,10);
      for(const [i,a] of batch.entries()){
        if(token!==serial)return;
        modal("Mapa musical","<p>Consultando "+(i+1)+" de "+batch.length+" · "+esc(a.name)+"</p>");
        try{
          const data=await call("artistCatalog",{artist:a.name,title:a.entry[2],album:a.entry[4]});
          if(token!==serial)return;
          countries.set(a.id,data.country||"");
        }catch{failed++;}
        if(!dialog.open||token!==serial)return;
      }
      localStorage.setItem(cacheKey,JSON.stringify([...countries]));
    }
    const data=groups(m),regions=new Intl.DisplayNames(["pt-BR"],{type:"region"});
    const sum=list=>list.reduce((n,a)=>n+a.count,0);
    const rank=[...data].sort((a,b)=>sum(b[1])-sum(a[1]));
    const known=rank.reduce((n,[,list])=>n+sum(list),0);
    const continents={"North America":"América do Norte","South America":"América do Sul",Europe:"Europa",Africa:"África",Asia:"Ásia",Oceania:"Oceania"};
    const totals=new Map();
    for(const [code,list] of rank){
      const name=continents[worldShapes.find(x=>x[0]===code)?.[1]]||"Outros";
      totals.set(name,(totals.get(name)||0)+sum(list));
    }
    const first=new Map();
    for(const row of (await completeHistory()).rows){
      const artist=key(row[3]);
      if(!first.has(artist)||first.get(artist)>row[0])first.set(artist,row[0]);
    }
    const newPlaces=rank.filter(([,list])=>list.every(a=>first.get(a.id)>=daysLater(now(),-29))).map(([c])=>regions.of(c));
    const map='<svg viewBox="0 0 1080 540" width="100%" role="img" aria-label="Países destacados na lista">'+
      worldShapes.map(([code,,d])=>'<path d="'+d+'" stroke="var(--bg)" fill="'+(data.has(code)?"var(--accent)":"var(--outline-active)")+'"/>').join("")+'</svg>';
    modal("Mapa musical"+(isDemo()?" · exemplo":""),map+"<p>"+data.size+" países · "+known+" de "+m.total+" escutas identificadas"+(known?" · Brasil "+Math.round(100*sum(data.get("BR")||[])/known)+"% das identificadas":"")+"</p>"+
      (native&&!isDemo()&&m.artists.some(a=>!countries.has(a.id))?'<p>Consulta artista, faixa e álbum nos catálogos externos. País associado pelo MusicBrainz.</p>'+Personal.btn("Consultar até 10 artistas","lookup"):"")+
      (newPlaces.length?"<p>Primeira escuta nos últimos 30 dias · "+esc(newPlaces.join(", "))+"</p>":"")+
      (failed?"<p>Falhas de consulta · "+failed+"</p>":"")+Pulse.chart([...totals].sort((a,b)=>b[1]-a[1]))+
      rank.map(([c,list])=>'<details><summary>'+esc(regions.of(c))+" · "+sum(list)+'</summary><p>'+esc(list.map(a=>a.name).join(", "))+"</p></details>").join(""));
  }
  return {groups,show,clear};
})();
