"use strict";
const Pulse=(()=>{
  const tabs={dna:"DNA musical",records:"Recordes",predict:"Previsões",age:"Idade musical",past:"Neste momento",eras:"Eras musicais",lost:"Esquecidas",week:"Relatório semanal",roast:"Giro Roast",without:"E se…?"};
  const act=(label,v,primary=false)=>button(label,null,"pulse",(primary?"primary":"secondary")+" small",v);
  const block=(title,body)=>'<section class="pulse-box"><h3>'+esc(title)+'</h3>'+body+'</section>';
  const p=text=>'<p>'+esc(text)+'</p>';
  const pct=(n,d)=>Math.round(100*n/Math.max(1,d))+"%";
  const bars=(items,field="count")=>items.slice(0,8).map(x=>[x.name,field==="ms"?Math.round(x.ms/60000):x.count]);
  function chart(data){
    const max=Math.max(1,...data.map(x=>x[1]));
    return '<div class="pulse-chart">'+data.map(([name,n])=>'<div><span>'+esc(name)+'</span><b>'+count.format(n)+'</b><i style="width:'+100*n/max+'%"></i></div>').join("")+'</div>';
  }
  function shelf(){
    setTimeout(notices,0);
    return '<section class="pulse-shelf"><div id="pulse-news"></div><div class="section-head"><h2>Seu universo</h2><small>Histórico completo</small></div><div>'+Object.entries(tabs).map(([id,title],i)=>
      '<button data-act="pulse" data-v="'+id+'">'+icon(["spark","bars","repeat","disc","time","layers","music","calendar","heart","search"][i])+esc(title)+'</button>').join("")+'</div></section>';
  }
  async function notices(){
    const box=$("#pulse-news");
    if(!box)return;
    try{
      const {rows}=await completeHistory();
      if(!box.isConnected)return;
      const ref=now(),start=spanFor("week",ref)[0],last=daysLater(start,-7),first=new Map();
      let n=0;
      for(const r of rows){
        if(r[0]>=last&&r[0]<start)n++;
        const id=key(r[3]);
        if(!first.has(id)||first.get(id)[0]>r[0])first.set(id,r);
      }
      const birthdays=[...first.values()].filter(r=>{
        const d=new Date(r[0]);return d.getFullYear()<ref.getFullYear()&&d.getMonth()===ref.getMonth()&&d.getDate()===ref.getDate();
      });
      box.innerHTML=(birthdays.length?act("Hoje faz "+plural(ref.getFullYear()-new Date(birthdays[0][0]).getFullYear(),"ano","anos")+" que você descobriu "+birthdays[0][3],"past"):"")+
        (n?act("Semana passada · "+plural(n,"escuta","escutas")+" → Ver relatório","week"):"");
    }catch{}
  }
  function parts(rows,identify){
    const groups=new Map();
    for(const row of rows){
      const id=identify(row);
      if(!groups.has(id)) groups.set(id,[]);
      groups.get(id).push(row);
    }
    return groups;
  }
  const day=r=>inputDate(new Date(r[0]));
  function profile(m){
    const lead=m.artists[0], repeats=m.total-m.tracks.length;
    const kind=lead.count/m.total>=.35?"Fã de carteirinha":repeats/m.total>=.8?"Colecionador de replays":m.tracks.length/m.total>.55?"Explorador":"Curador de repertório";
    return block("Personalidade · "+kind,p(lead.name+" responde por "+pct(lead.count,m.total)+" das reproduções. Seu horário mais ativo é "+m.hour+"h.")+
      chart([["Faixas distintas a cada 100 escutas",Math.round(m.tracks.length*100/m.total)],["Repetições a cada 100",Math.round(repeats*100/m.total)],["Participação do top 5 de artistas (%)",Math.round(m.artists.slice(0,5).reduce((n,x)=>n+x.count,0)*100/m.total)]]))+
      block("Assinatura de gêneros",m.tagged?chart(bars(m.genres))+p("Classificação disponível em "+pct(m.tagged,m.total)+" das escutas. Uma faixa pode ter vários gêneros."):p("Adicione gêneros nas páginas dos artistas."))+
      block("Seu relógio",chart([0,6,12,18].map(h=>[h+"h – "+(h+5)+"h",m.hours.slice(h,h+6).reduce((a,b)=>a+b,0)])));
  }
  function records(rows,m){
    const days=[...parts(rows,day)].sort(([a],[b])=>a.localeCompare(b));
    let streak=0,max=0,last="",obs,minutes=0,busiest,wide;
    const weekly=new Map();
    for(const [date,events] of days){
      const d=new Date(date+"T00:00:00");
      streak=last===inputDate(daysLater(d,-1))?streak+1:1;
      max=Math.max(max,streak);last=date;
      const amount=events.reduce((n,r)=>n+r[1],0),artists=new Set(events.map(r=>r[3])).size;
      if(amount>minutes){minutes=amount;busiest=date;}
      if(!wide||wide.artists<artists) wide={date,artists};
      const week=inputDate(spanFor("week",d)[0]);
      if(!weekly.has(week))weekly.set(week,[]);
      for(const r of events)weekly.get(week).push(r);
    }
    for(const [date,list] of weekly){
      for(const group of parts(list,GiroAnalytics.trackKey).values()){
        if(group.length>=3&&(!obs||group.length>obs.n))obs={n:group.length,total:list.length,date,r:group[0]};
      }
    }
    const fmt=d=>fullDay.format(new Date(d+"T00:00:00"));
    return block("Índice de obsessão",obs?p(obs.r[2]+" · "+obs.r[3])+p(obs.n+" vezes na semana de "+fmt(obs.date)+". Essa faixa ocupou "+pct(obs.n,obs.total)+" de todas as suas escutas nessa semana de pico."):p("Nenhuma faixa apareceu três vezes na mesma semana."))+
      block("Maior sequência",p(max+" dias com música em sequência."))+
      block("Mais tempo em um dia",p(minutes?duration(minutes,true)+" em "+fmt(busiest):"Sem durações disponíveis"))+
      block("Mais artistas em um dia",p(wide.artists+" em "+fmt(wide.date)))+
      block("Dias com mais reproduções",chart(days.sort((a,b)=>b[1].length-a[1].length).slice(0,5).map(([d,x])=>[fmt(d),x.length])));
  }
  function predict(rows,m,span=30){
    const choices=[7,30,90].map(n=>act(n+" dias","predict/"+n,n===span)).join("");
    const recent=makeModel(rows.filter(r=>r[0]>=daysLater(now(),1-span)));
    if(!recent.total)return choices+p("Nenhuma escuta neste intervalo.");
    const rate=new Map(recent.artists.map(x=>[x.id,x.count]));
    const projected=m.artists.map(x=>({...x,count:x.count+Math.round((rate.get(x.id)||0)*90/span)})).sort((a,b)=>b.count-a.count);
    const before=new Map(makeModel(rows.filter(r=>r[0]>=daysLater(now(),1-2*span)&&r[0]<daysLater(now(),1-span))).tracks.map(t=>[t.id,t.count]));
    const picks=recent.tracks.map(t=>({...t,gain:t.count-(before.get(t.id)||0)})).filter(t=>t.gain>0).sort((a,b)=>b.gain-a.gain);
    return choices+p(recent.dates+" de "+span+" dias com escutas · base "+(recent.dates/span>=.7?"ampla":recent.dates/span>=.3?"parcial":"limitada"))+block("Próximo vício",p("Apostas entre as músicas que mais cresceram nos últimos "+span+" dias em comparação com os "+span+" anteriores.")+(picks.slice(0,3).map(x=>p(x.name+" · "+x.sub+" (+"+x.gain+")")).join("")||p("Nenhuma faixa cresceu nesse período.")))+
      block("Top 10 em 90 dias",p("Projeção de reproduções acumuladas se o ritmo dos últimos "+span+" dias continuar. Lacunas no histórico afetam a estimativa.")+chart(projected.slice(0,10).map(x=>[x.name,x.count])));
  }
  function past(rows){
    const ref=now(),first=new Map(),same=[];
    for(const r of rows){
      const d=new Date(r[0]),id=key(r[3]);
      if(!first.has(id)||first.get(id)[0]>r[0])first.set(id,r);
      if(d.getFullYear()>=ref.getFullYear()) continue;
      const target=new Date(ref);target.setFullYear(d.getFullYear());
      if(target.getMonth()!==ref.getMonth())continue;
      if(r[1]>0 && r[0]-r[1]<=+target && +target<=r[0])same.push(r);
    }
    const dates=[...first.values()].map(r=>{
      const d=new Date(r[0]),next=new Date(ref.getFullYear(),d.getMonth(),d.getDate());
      if(next<midnight(ref)||next<=d)next.setFullYear(next.getFullYear()+1);
      return {r,next,n:next.getFullYear()-d.getFullYear()};
    }).sort((a,b)=>a.next-b.next);
    return block("Neste minuto em outros anos",p("Às "+ref.toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"})+", pelo término e duração das escutas.")+(same.map(r=>p(new Date(r[0]).getFullYear()+" · "+r[2]+" — "+r[3])).join("")||p("Nenhuma escuta registrada nesse instante em outros anos.")))+
      block("Aniversários de primeira escuta",dates.slice(0,15).map(({r,next,n})=>p((+next===+midnight(ref)?"Hoje! ":shortDate.format(next)+" · ")+r[3]+" · "+plural(n,"ano","anos"))).join(""));
  }
  function phases(rows){
    const eras=[];
    for(const [month,events] of [...parts(rows,r=>day(r).slice(0,7))].sort(([a],[b])=>a.localeCompare(b))){
      const m=makeModel(events),artist=m.artists[0],n=Number(month.slice(0,4))*12+Number(month.slice(5));
      let era=eras[eras.length-1];
      if(!era||era.id!==artist.id||era.n+1!==n){
        era={id:artist.id,start:month,artist:artist.name,rows:[]};eras.push(era);
      }
      era.n=n;era.end=month;
      for(const r of events)era.rows.push(r);
    }
    return eras.map(e=>{
      const m=makeModel(e.rows),track=m.tracks.find(t=>key(t.sub)===e.id)||m.tracks[0];
      return {title:"Era "+(m.genres[0]?.name||["da madrugada","da manhã","da tarde","da noite"][Math.floor(m.hour/6)])+" de "+e.artist,dates:e.start+(e.start===e.end?"":" a "+e.end),track};
    });
  }
  let mix=[];
  function soundtrack(rows){
    const eras=phases(rows);
    mix=eras.map(e=>e.dates+" · "+e.track.name+" — "+e.track.sub);
    return block("Trilha sonora da minha vida",p("Meses seguidos com o mesmo artista no topo formam uma era. A seleção usa a música mais ouvida desse artista em cada fase.")+act("Compartilhar seleção","share",true))+
      eras.map((e,i)=>block(e.title,p(mix[i])+'<small>'+e.track.count+' escutas</small>')).reverse().join("");
  }
  function forgotten(rows){
    const cutoff=now();cutoff.setFullYear(cutoff.getFullYear()-1);
    const list=[...parts(rows,GiroAnalytics.trackKey).values()].filter(group=>group.length>=2&&group.every(r=>r[0]<=cutoff)).sort((a,b)=>b.length-a.length);
    return block("Há pelo menos um ano sem tocar",list.slice(0,30).map(g=>p(g[0][2]+" — "+g[0][3]+" · "+g.length+" escutas · última em "+shortDate.format(new Date(g.reduce((a,r)=>Math.max(a,r[0]),0))))).join("")||p("Ainda não encontrei antigas favoritas com duas ou mais escutas e um ano de pausa."));
  }
  function report(rows,offset=0){
    const start=daysLater(spanFor("week",now())[0],-7*(offset+1)),end=daysLater(start,7);
    const range=(a,b)=>makeModel(rows.filter(r=>r[0]>=a&&r[0]<b));
    const m=range(start,end),old=range(daysLater(start,-7),start);
    return block(shortDate.format(start)+" – "+shortDate.format(daysLater(end,-1)),m.total?p("Foram "+m.total+" escutas em "+m.dates+" dias, somando "+duration(m.ms,true)+". "+m.artists[0].name+" liderou e "+m.tracks[0].name+" foi a faixa mais tocada.")+
      p(old.total?"Variação de "+(m.total-old.total)+" escutas em relação à semana anterior.":"Sem registros na semana anterior.")+chart(bars(m.artists)):p("Sem registros nesta semana."))+
      '<div class="actions">'+act("Anterior","week/"+(offset+1))+(offset?act("Seguinte","week/"+(offset-1)):"")+'</div>';
  }
  function roast(m){
    const a=m.artists[0],t=m.tracks[0];
    return [a.name+" apareceu "+a.count+" vezes. Já pode colocar seu nome nos créditos de produção.",
      "Você ouviu "+t.name+" "+t.count+" vezes. O botão de repetir já está pedindo férias.",
      "Seu pico é às "+m.hour+"h. "+(m.hour<6?"Até a insônia tem trilha sonora.":"Se a música parar, seu relógio biológico atrasa.")];
  }
  function alternate(m,artist){
    const list=m.artists.filter(x=>x.id!==artist.id);
    return {text:"Sem "+artist.name+", sobrariam "+(m.total-artist.count)+" reproduções e "+duration(m.ms-artist.ms,true)+". "+(list.length?list[0].name+" ficaria em primeiro.":"O ranking ficaria vazio."),bars:bars(list)};
  }
  function ask(question,archive,plan){
    const q=cleanSearch(question),m=archive.model;
    if(!m.total)return;
    const local=typeof MusicLab!=="undefined"&&MusicLab.ask(q,archive.rows);
    if(local)return {text:local};
    const pref=question.match(/^lembre (?:que )?(?:eu )?(?:gosto de|adoro|prefiro) (.+)$/i);
    if(pref){
      if(!readMemory("dialogue").length)return {text:"Ative Memória no Chat para guardar sua preferência."};
      writeMemory("taste",[pref[1].slice(0,100)]);
      return {text:"Vou lembrar que você gosta de "+readMemory("taste")[0]+"."};
    }
    if(/do que eu gosto|minha preferencia|o que eu gosto/.test(q)){
      const taste=readMemory("taste")[0];
      return {text:taste?"Você me contou que gosta de "+taste+".":"Com a memória ativa, diga “Lembre que gosto de…” para salvar sua preferência."};
    }
    if(/\broast\b|zoe meu/.test(q))return {text:roast(m).join(" ")};
    if(!/grafico|barras|como seria sem|e se .*sem|e se .*nunca/.test(q))return;
    if(["invalidDate","missingComparison"].includes(plan.metric))return;
    const {span:[a,b],label}=chatRange(plan);
    const data=makeModel(archive.rows.filter(r=>r[0]>=a&&r[0]<b));
    if(!data.total)return {text:"Sem registros nesse intervalo.",period:label};
    if(/\bsem\b|nunca/.test(q)){
      const artist=data.artists.filter(x=>(" "+GiroAnalytics.norm(q)+" ").includes(" "+GiroAnalytics.norm(x.name)+" ")).sort((a,b)=>b.name.length-a.name.length)[0];
      return artist?{...alternate(data,artist),period:label}:{text:"Escreva o nome completo do artista que quer excluir."};
    }
    const type=/album|albuns/.test(q)?"albums":/faixas?|musicas?/.test(q)?"tracks":/genero/.test(q)?"genres":"artists";
    const field=/minuto|tempo/.test(q)?"ms":"count";
    const sorted=data[type].slice().sort((a,b)=>b[field]-a[field]);
    return {period:label,text:sorted.length?(field==="ms"?"Minutos":"Reproduções")+" por "+({albums:"álbum",artists:"artista",tracks:"faixa",genres:"gênero"})[type]:"Sem dados para esse gráfico.",bars:bars(sorted,field)};
  }
  function save(){
    if(!readMemory("dialogue").length)return;
    writeMemory("dialogue",[true,...chatLog.slice(-20).map(({role,text})=>({role,text}))]);
  }
  function restore(){
    const history=readMemory("dialogue").slice(1);
    for(const item of history){
      if(item.role==="user")lastChatPlan=parseQuestion(item.text,lifetimeMemo?.result||{model:{artists:[],albums:[],tracks:[],genres:[]},rows:[]});
      chatLog.push(item);
    }
  }
  function age(m){
    const years=[2019,2013,2017,1994,1972,2022,2020,2023,2007,2020];
    const known=new Map(demoArtists.map(([artist,,genre,tracks],i)=>[key(artist),{tracks,year:years[i]}]));
    const year=now().getFullYear(),decades=new Map();
    let sum=0,n=0;
    for(const t of m.tracks){
      const demo=known.get(key(t.sub));
      const y=Number(releaseDates.get(t.id)?.slice(0,4))||(isDemo()&&demo?.tracks.includes(t.name)?demo.year:0);
      if(!y||y>year)continue;
      sum+=year-y;n++;
      const d=Math.floor(y/10)*10;
      decades.set(d,(decades.get(d)||0)+1);
    }
    return block(n?(sum/n).toFixed(1).replace(".",",")+" anos em média":"Ainda sem datas",p(n+" de "+m.tracks.length+" faixas distintas com ano disponível. "+(isDemo()?"O exemplo usa o ano do álbum.":"O cálculo usa anos de lançamento salvos no aparelho."))+chart([...decades].sort().map(([d,n])=>["Década de "+d,n]))+
      (native?act("Consultar 10 faixas no MusicBrainz","years",true):p("A consulta de lançamentos está disponível no Android.")));
  }
  let ticket=0;
  async function open(v){
    const [id,arg]=v.split("/"),token=++ticket;
    if(id==="share"){
      const text="Trilha sonora da minha vida\n"+mix.join("\n");
      return shareGiroText(text);
    }
    if(id==="toggle"){
      if(readMemory("dialogue").length){localStorage.removeItem(memoryStore("dialogue"));localStorage.removeItem(memoryStore("taste"));chatLog.length=0;lastChatPlan=null;}
      else {writeMemory("dialogue",[true]);save();}
      renderChatUpdate();return open("memory");
    }
    if(id==="memory")return modal("Memória do chat",p("Diga “Lembre que gosto de rock” para guardar sua preferência. A memória é opcional e guarda o texto das últimas 20 mensagens neste dispositivo para retomar a conversa. Com NVIDIA ativa, o contexto recente pode ser enviado ao modelo. Desativar apaga a conversa salva.")+act(readMemory("dialogue").length?"Desativar e apagar":"Ativar memória local","toggle",true));
    const {rows,model:m}=await completeHistory();
    if(!m.total)return toast("Importe seu histórico primeiro.");
    if(id==="years"){
      const batch=m.tracks.filter(t=>!releaseDates.has(t.id)&&!trackCatalog.has(t.id)).slice(0,10);
      if(!batch.length)return modal("Idade musical",age(m)+p("Não há novas faixas para consultar."));
      let i=0;
      for(const t of batch){
        if(!dialog.open||ticket!==token)return;
        modal("Idade musical",p("Consultando "+(++i)+" de "+batch.length+" · "+t.name));
        try{cacheRecording(t.id,await call("trackCatalog",{title:t.name,artist:t.sub,album:t.entry[4]}));}
        catch{trackCatalog.set(t.id,{failed:true});}
      }
      if(dialog.open&&ticket===token)return open("age");
      return;
    }
    const views={dna:()=>MusicLab.dna(rows,arg)+profile(m),records:()=>records(rows,m),predict:()=>predict(rows,m,[7,30,90].includes(+arg)?+arg:30),age:()=>age(m),
      past:()=>past(rows),eras:()=>soundtrack(rows),lost:()=>forgotten(rows),week:()=>report(rows,+arg||0),
      roast:()=>roast(m).map((line,i)=>block(["Seu fã-clube","No repeat","Relógio musical"][i],p(line))).join(""),
      without:()=>{
        const result=alternate(m,m.artists[+arg||0]);
        return '<label class="field">Retirar do histórico simulado<select id="pulse-artist">'+m.artists.map((x,i)=>'<option value="'+i+'" '+(i===+arg?"selected":"")+'>'+esc(x.name)+'</option>').join("")+'</select></label>'+block("Universo alternativo",p(result.text)+chart(result.bars));
      }};
    modal(tabs[id],'<div class="pulse-content">'+views[id]()+'</div>');
    dialog.scrollTop=0;
    const picker=$("#pulse-artist");
    if(picker)picker.onchange=()=>open("without/"+picker.value);
  }
  return {open,shelf,chart,ask,restore,save,phases};
})();
