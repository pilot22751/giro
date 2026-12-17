"use strict";
const Personal=(()=>{
  const btn=(label,id)=>button(label,null,"personal","secondary small",id);
  const panel=(title,html)=>'<section class="pulse-box"><h3>'+esc(title)+'</h3>'+html+'</section>';
  const enabled=k=>localStorage.getItem("giro-"+k)==="on";
  const theme=()=>document.documentElement.classList.toggle("amoled",enabled("amoled"));
  theme();
  const fields=["collection","capsules","space"];
  const settings=/^giro-(amoled|artwork|(?:level|bonus)-[a-zA-Z0-9_-]+)$/;
  let pendingBackup,saving=false;
  function shelf(){
    return '<section class="panel personal"><h2>Meu Giro</h2>'+
      (!info.total?'<p>Comece com o ZIP do histórico estendido do Spotify ou explore com músicas de exemplo. O progresso de exemplo fica separado.</p>'+
      button("Importar histórico","upload","pick","primary small")+button(isDemo()?"Ocultar exemplo":"Experimentar",null,"demo","secondary small"):"")+
      btn("Conquistas","awards")+btn("Mapa musical","map")+btn("Redescobrir","mix")+btn("DNA por ano","dna")+
      btn("AMOLED · "+(enabled("amoled")?"ligado":"desligado"),"amoled")+
      (native&&listenStatus.user?btn("Sincronização em segundo plano · "+(enabled("periodic")?"ativa":"inativa"),"periodic"):"")+
      btn("Backup e restauração","backup")+"</section>";
  }
  function snapshot(){
    const prefs={};
    for(const k of Object.keys(localStorage))if(settings.test(k))prefs[k]=localStorage.getItem(k);
    return {format:"giro-profile-1",demo:isDemo(),prefs,games:GiroGames.read(JSON.parse(localStorage.getItem(scoreStorage()))),
      ...Object.fromEntries(fields.map(k=>[k,readMemory(k)]))};
  }
  function validate(b){
    const record=r=>r&&["tracks","artists","albums"].includes(r.kind)&&typeof r.item?.name==="string"&&
      typeof r.item.id==="string"&&Array.isArray(r.item.entry)&&r.item.entry.length>=6&&
      r.item.entry.slice(2,7).every(x=>typeof x==="string");
    if(b?.format!=="giro-profile-1"||b.demo!==isDemo()||!fields.every(k=>Array.isArray(b[k]))||
      b.collection.length>200||!b.collection.every(record)||b.space.length>1||!b.space.every(x=>x&&(!x.pin||record(x.pin)))||
      b.capsules.length>60||!b.capsules.every(c=>c&&Number.isFinite(c.unlockAt)&&Number.isFinite(c.createdAt)&&Array.isArray(c.items)&&c.items.every(record))||
      b.games?.version!==1||!Number.isSafeInteger(b.games.xp)||b.games.xp<0||!Array.isArray(b.games.events)||!b.games.events.every(e=>e&&typeof e==="object")||
      !["claimed","modes","games"].every(k=>Array.isArray(b.games[k])&&b.games[k].every(v=>typeof v==="string"))||
      !b.prefs||!Object.entries(b.prefs).every(([k,v])=>settings.test(k)&&/^(on|off|[0-4]|easy|medium|hard|impossible)$/.test(v)))
      throw Error("Backup incompatível. Confira se está usando o mesmo modo (exemplo ou histórico).");
    return b;
  }
  function restore(b){
    validate(b);
    const changes=[...fields.map(k=>[memoryStore(k),JSON.stringify(b[k])]),[scoreStorage(),JSON.stringify(GiroGames.read(b.games))],...Object.entries(b.prefs)];
    const old=changes.map(([k])=>[k,localStorage.getItem(k)]);
    try{for(const [k,v] of changes)localStorage.setItem(k,v);}
    catch(e){for(const [k,v] of old.reverse())v===null?localStorage.removeItem(k):localStorage.setItem(k,v);throw e;}
    location.reload();
  }
  async function run(id){
    if(id==="amoled"||id==="periodic"){
      const on=!enabled(id);
      if(id==="periodic"&&on)return modal("Sincronização silenciosa","<p>O Android tentará atualizar o ListenBrainz a cada hora em rede sem franquia e com bateria suficiente.</p>",btn("Ativar","enable"));
      if(id==="periodic")await call("periodic",{enabled:false});
      localStorage.setItem("giro-"+id,on?"on":"off");theme();return render();
    }
    if(id==="enable"){
      if(!await call("periodic",{enabled:true}))throw Error("Não foi possível agendar.");
      localStorage.setItem("giro-periodic","on");dialog.close();return render();
    }
    if(id==="backup"){
      modal("Backup do perfil"+(isDemo()?" de exemplo":""),"<p>Guarda perfil, favoritos, avaliações, cápsulas, XP e preferências visuais em JSON sem criptografia. Guarde o arquivo em local privado. Histórico, chaves, conexões e chat ficam de fora.</p>"+
        '<input id="restore-file" hidden type="file" accept="application/json">',btn("Salvar arquivo","save")+btn("Restaurar","load"));
      $("#restore-file").onchange=async e=>{
        const f=e.target.files[0];if(!f)return;
        try{
          if(f.size>4000000)throw Error();
          pendingBackup=validate(JSON.parse(await f.text()));
          modal("Substituir perfil atual?","<p>"+pendingBackup.collection.length+" itens · "+pendingBackup.capsules.length+" cápsulas · "+pendingBackup.games.xp+" XP. O app será recarregado.</p>",btn("Substituir","apply"));
        }catch{toast("Arquivo inválido ou de outro modo. Confira se usa dados de exemplo.");}
      };return;
    }
    if(id==="load")return $("#restore-file").click();
    if(id==="apply")return restore(pendingBackup);
    if(id==="save"){
      if(saving)return;
      saving=true;
      try{
      const text=JSON.stringify(validate(snapshot()));
      if(new Blob([text]).size>4000000)throw Error("Backup maior que 4 MB.");
      if(native){
        for(let i=0;i<text.length;i+=16000)await call("backupPart",{first:i===0,part:text.slice(i,i+16000)});
        await call("backup");toast("Backup salvo.");
      }
      else{
        const a=document.createElement("a");a.download="Giro-perfil.json";
        a.href=URL.createObjectURL(new Blob([text],{type:"application/json"}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
      }return;
      }finally{saving=false;}
    }
    const {rows,model:m}=await completeHistory();
    if(!m.total)return toast("Importe o histórico ou ative o exemplo.");
    if(id.startsWith("dna"))return Pulse.open(id);
    if(id==="mix")return modal("Para ouvir de novo","<p>"+esc(MusicLab.mix(rows)).replaceAll("\n","<br>")+"</p>",btn("Compartilhar seleção","share"));
    if(id==="share")return shareGiroText(MusicLab.mix(rows));
    if(id==="awards")return modal("Conquistas"+(isDemo()?" · exemplo":""),MusicLab.awards(rows,m));
    return Atlas.show(m,id);
  }
  return {run,shelf,panel,btn,validate,snapshot};
})();
