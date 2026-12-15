const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const analytics = require("../assets/analytics.js");
const app = fs.readFileSync("assets/app.js","utf8");
const start=app.indexOf("function makeModel(data)");
const end=app.indexOf("function nav()",start);
assert(start>=0 && end>start);
const ctx = vm.createContext({
  key:s=>s.trim().toLowerCase(), inputDate:d=>d.toISOString().slice(0,10),
  state:{period:"month",at:new Date(2026,11,15)},
  spanFor:()=>[new Date(2026,11,1),new Date(2027,0,1)],
  daysLater:(d,n)=>new Date(d.getFullYear(),d.getMonth(),d.getDate()+n),
  monthName:new Intl.DateTimeFormat("pt-BR",{month:"long"})
});
vm.runInContext(app.slice(start,end),ctx);
const old=[+new Date(2026,11,2,12),180000,"Faixa","Artista","Álbum","","rock",0,"trackdone"];
const fresh=[+new Date(2026,11,15,12),0,"Faixa","Artista","Álbum","","rock",0,"listenbrainz_unknown_duration"];
const data=[fresh,old];
const model=ctx.makeModel(data);
assert.equal(model.total,2);assert.equal(model.unknown,1);
assert.equal(model.artists[0].count,2);assert.equal(model.tracks[0].count,2);
assert.equal(model.albums[0].count,2);assert.equal(model.genres[0].count,2);
assert.equal(model.ms,180000);
const bars=ctx.barsFor(data);
assert.equal(bars.reduce((a,b)=>a+b.value,0),2);
assert.equal(bars.find(b=>b.label==="13").value,1);
const stats=analytics.summarize(data);
assert.equal(stats.count,2);assert.equal(stats.last,fresh[0]);assert.equal(stats.ms,180000);
assert.equal(stats.heatCount.flat().reduce((a,b)=>a+b,0),2);
console.log("OK: escutas de 2 e 15 de dezembro aparecem nos rankings e gráficos sem inventar minutos.");
