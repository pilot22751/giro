"use strict";

// Demo profiles and real collections use separate local storage keys through readMemory.
function musicalSpace() {
  const saved=readMemory("space")[0] || {};
  return {name:String(saved.name||"").slice(0,32),status:String(saved.status||"").slice(0,120),pin:saved.pin||null};
}

function spaceItem(item,kind) {
  // A pinned item only needs its catalog fields, not a dated playback record.
  const row=item.entry;
  return {kind,item:{id:item.id,name:item.name,sub:item.sub,entry:[0,0,row[2],row[3],row[4],row[5],row[6]]}};
}

function matchesSpaceItem(record,item,kind) {
  return record?.kind===kind && record.item.id===item.id;
}

function collectionButtons(item,kind) {
  const entry=readMemory("collection").find(value=>matchesSpaceItem(value,item,kind));
  const pinned=matchesSpaceItem(musicalSpace().pin,item,kind);
  return button(entry?.favorite?"Retirar dos favoritos":"Favoritar","heart","collection:favorite","secondary small")+
    (kind==="albums" ? button(entry?.rating?`Nota ${entry.rating}/5`:"Dar uma nota","spark","collection:rating","secondary small") : "")+
    button(pinned?"Desafixar do perfil":"Fixar no perfil",pinned?"check":"grid","collection:pin","secondary small");
}

function collectionShelf() {
  const saved=readMemory("collection");
  const {name,status,pin}=musicalSpace();
  const counts=[["favorites","Meus favoritos",saved.filter(entry=>entry.favorite).length],
                ["albums","Álbuns avaliados",saved.filter(entry=>entry.rating||entry.review).length]];
  return `<section class="space-launch">
    <button class="space-banner" type="button" data-act="collection:open">
      ${pin?cover(pin.item.name,pin.kind,pin.item.entry):'<span class="space-record">'+icon("logo")+'</span>'}
      <span><strong>${name?esc(name)+" · ":""}Meu espaço</strong><small>${esc(status || (pin ? pin.item.name : "Perfil, destaques da semana e favoritos"))}</small></span>${icon("right")}
    </button>
    ${counts.some(item=>item[2]) ? `<div class="space-counts">${counts.filter(item=>item[2]).map(([id,label,n])=>
      `<h3><button type="button" data-act="collection:${id}">${label} <span aria-hidden="true">${n}</span></button></h3>`).join("")}</div>`:""}
  </section>`;
}

function spaceTabs(active) {
  return `<div class="space-tabs chips">${[["open","Perfil"],["favorites","Favoritos"],["albums","Avaliações"]].map(([id,title])=>
    chip(title,"collection:"+id,"",active===id)).join("")}</div>`;
}

function spaceRow(record,index,subtitle="") {
  const {kind,item}=record;
  const line=subtitle||[item.sub,record.rating?`★ ${record.rating}/5`:""].filter(Boolean).join(" · ")||nouns[kind];
  return `<button type="button" class="space-row" data-act="collection:visit" data-v="${index}">
    ${cover(item.name,kind,item.entry)}<span><strong>${esc(item.name)}</strong><small>${esc(line)}</small></span>${icon("right")}
  </button>`;
}

let spaceLinks=[];
let spaceWeekStart;
let spaceShare="";
let spaceScope="";

function openSavedSpace(tab) {
  const albums=tab==="albums";
  spaceScope=memoryStore("space");
  spaceLinks=readMemory("collection").filter(entry=>albums?(entry.rating||entry.review):entry.favorite).reverse();
  const entries=spaceLinks.map((entry,i)=>`<article>${spaceRow(entry,i)}
    ${entry.review?`<p class="space-review">${esc(entry.review)}</p>`:""}
    ${albums?button("Compartilhar avaliação","upload","collection:quote","secondary small",i):""}</article>`).join("");
  modal("Meu espaço",spaceTabs(tab)+`<div class="space-saved">${entries||empty(albums?"Nenhum álbum avaliado":"Nenhum favorito",
    albums?"Abra um álbum e toque em Dar uma nota.":"Toque em Favoritar na página de um artista, faixa ou álbum.",albums?"disc":"heart")}</div>`);
  dialog.scrollTop=0;
  hydrateArtwork();
}

function spaceHighlight(profile) {
  const pin=profile.pin;
  if (!pin) return '<p class="space-tip">Abra um artista, faixa ou álbum e toque em <strong>Fixar no perfil</strong> para destacar aqui.</p>';
  const index=spaceLinks.push(pin)-1;
  return `<div class="space-feature"><span class="eyebrow">Minha escolha</span>${spaceRow(pin,index)}</div>`;
}

function spaceWeeklyCopy(profile,label,data,demo) {
  const lines=[profile.name?`${profile.name} · Giro`:"Meu espaço no Giro",profile.status];
  if (profile.pin) {
    const {item,kind}=profile.pin;
    lines.push("Minha escolha • "+[item.name,item.sub].filter(Boolean).join(" — "));
    const uri=item.entry[5];
    if(kind==="tracks" && /^spotify:track:[a-zA-Z0-9]{22}$/.test(uri)) lines.push("https://open.spotify.com/track/"+uri.slice(14));
  }
  if(data?.total) {
    lines.push(label,plural(data.total,"escuta","escutas")+" · "+plural(data.artists.length,"artista","artistas"));
    lines.push("No topo • "+data.artists.slice(0,3).map(item=>item.name).join(", "));
    lines.push("Em repetição • "+data.tracks[0].name+" — "+data.tracks[0].sub);
  }
  if(demo) lines.push("Dados de exemplo");
  return lines.filter(Boolean).join("\n").slice(0,2500);
}

async function openMusicalSpace(at) {
  const profile=musicalSpace();
  const [from,until]=spanFor("week",at||new Date(info.max||Date.now()));
  const label=shortDate.format(from)+" – "+shortDate.format(daysLater(until,-1))+" de "+daysLater(until,-1).getFullYear();
  const first=isDemo()?demoRows[demoRows.length-1]?.[0]:info.min;
  const latest=isDemo()?Date.now():info.max;
  spaceWeekStart=from;
  spaceScope=memoryStore("space");
  spaceLinks=[];
  spaceShare=spaceWeeklyCopy(profile,label,null,isDemo());
  modal("Meu espaço",spaceTabs("open")+`<div class="space-profile">
      <div><h3>${esc(profile.name||"Meu perfil musical")}</h3>
        <p>${esc(profile.status||"Qual é o som do seu dia?")}</p></div>
      ${button("Editar",null,"collection:edit","secondary small")}</div>
    ${spaceHighlight(profile)}
    <div class="space-period">${iconButton("Semana anterior","left","collection:shift","-1",!first||+from<=first)}
      <div><strong>Minha semana</strong><small>${esc(label)}</small></div>
      ${iconButton("Próxima semana","right","collection:shift","1",!latest||+until>latest)}</div>
    <div id="space-week" aria-live="polite">${loading("Buscando destaques…")}</div>
    <p class="space-tip">${isDemo()?"Dados de exemplo. ":""}Seu perfil fica neste dispositivo. Só você decide o que compartilhar.</p>`);
  dialog.scrollTop=0;
  hydrateArtwork();
  const area=$("#space-week",dialog);
  try {
    const plays=await dataFor(+from,+until);
    if(!dialog.open || !area.isConnected || spaceScope!==memoryStore("space")) return;
    const data=makeModel(plays);
    spaceShare=spaceWeeklyCopy(profile,label,data,isDemo());
    const artists=data.artists.slice(0,3).map(item=>{
      const id=spaceLinks.push({item,kind:"artists"})-1;
      return `<button type="button" data-act="collection:visit" data-v="${id}">
        ${cover(item.name,"artists",item.entry)}<strong>${esc(item.name)}</strong><small>${plural(item.count,"escuta","escutas")}</small>
      </button>`;
    }).join("");
    const top=data.tracks[0]?{item:data.tracks[0],kind:"tracks"}:null;
    const totalTime=data.unknown===data.total?"—":(data.estimated?"≈ ":"")+duration(data.ms,true);
    area.innerHTML=(top?`<div class="space-leaders">${artists}</div>
      <div class="space-metrics">${[[totalTime,"tempo ouvido"],[count.format(data.artists.length),"artistas"],[count.format(data.total),"escutas"]].map(([n,title])=>
        `<span><strong>${esc(n)}</strong><small>${title}</small></span>`).join("")}</div>
      ${data.unknown?`<p class="space-tip">${plural(data.unknown,"escuta sem duração","escutas sem duração")}</p>`:""}
      <div class="space-feature"><span class="eyebrow">Faixa da semana</span>${spaceRow(top,spaceLinks.push(top)-1)}</div>`:
      '<p class="space-tip">Nenhuma escuta nesta semana.</p>')+
      (top||profile.pin||profile.name||profile.status?button("Prévia para compartilhar","upload","collection:preview","primary small"):"");
    hydrateArtwork();
  } catch (error) {if (area.isConnected) area.textContent="Não foi possível carregar esta semana. Tente novamente.";}
}

function spaceSharePreview(text,back) {
  spaceShare=text.slice(0,2500);
  modal("Prévia do texto",`<p class="space-preview">${esc(spaceShare)}</p>`,
    button("Voltar","left","collection:"+back,"secondary small")+button("Compartilhar","upload","collection:send","primary small"));
}

function editMusicalSpace() {
  const {name,status,pin}=musicalSpace();
  modal("Editar perfil",`<label class="field">Nome<input id="space-name" placeholder="Seu apelido" maxlength="32" value="${esc(name)}"></label>
      <label class="field">Estado musical<input id="space-mood" maxlength="120" placeholder="Hoje só quero ouvir…" value="${esc(status)}"></label>
      ${pin?`<label class="space-unpin"><input id="space-unpin" type="checkbox"> Tirar ${esc(pin.item.name)} do perfil</label>`:""}`,
    button("Voltar",null,"collection:return","secondary small")+button("Salvar perfil","check","collection:save","primary small"));
}

function collectionAction(action,value) {
  if (["favorites","albums"].includes(action)) return openSavedSpace(action);
  if (action==="open") return openMusicalSpace();
  if (dialog.open && spaceScope && spaceScope!==memoryStore("space")) {
    dialog.close();
    toast("O histórico mudou. Abra o perfil novamente.");
    return;
  }
  switch(action) {
    case "shift": return openMusicalSpace(daysLater(spaceWeekStart,7*Number(value)));
    case "return": return openMusicalSpace(spaceWeekStart);
    case "visit": {
      const selected=spaceLinks[Number(value)];
      if (!selected) return;
      dialog.close();
      return entityAction(selected.item,selected.kind);
    }
    case "edit": return editMusicalSpace();
    case "save": {
      const profile=musicalSpace();
      profile.name=$("#space-name").value.trim();
      profile.status=$("#space-mood").value.trim();
      if($("#space-unpin")?.checked) profile.pin=null;
      writeMemory("space",[profile]);
      render();
      return openMusicalSpace(spaceWeekStart);
    }
    case "preview":return spaceSharePreview(spaceShare,"return");
    case "quote": {
      const album=spaceLinks[Number(value)];
      if(!album) return;
      return spaceSharePreview([album.item.name+" — "+album.item.sub,album.rating?"★ "+album.rating+"/5":"",album.review,isDemo()?"Giro · Dados de exemplo":"Giro"].filter(Boolean).join("\n"),"albums");
    }
    case "send": return shareGiroText(spaceShare);
  }
  const view=entityView();
  if (!view?.item) return;
  const {item,kind}=view;
  const saved=readMemory("collection");
  const index=saved.findIndex(entry=>matchesSpaceItem(entry,item,kind));
  const record=index>=0?saved[index]:{kind,item,favorite:false,rating:0};
  if (action==="pin") {
    const profile=musicalSpace();
    profile.pin=matchesSpaceItem(profile.pin,item,kind)?null:spaceItem(item,kind);
    writeMemory("space",[profile]);
    render();
    toast(profile.pin?"Destaque salvo em Biblioteca → Meu espaço.":"Destaque removido do perfil.");
    return;
  }
  if (action==="rating" && kind==="albums") {
    spaceScope=memoryStore("space");
    modal("Sua nota para "+item.name,`<div class="actions">${[1,2,3,4,5].map(stars=>
      button(`${stars} de 5`,"spark","collection:rate",stars===record.rating?"primary small":"secondary small",stars)).join("")}</div>
      <label class="field">Minha opinião<textarea id="space-review" maxlength="280" rows="3" placeholder="O que ficou desse disco?">${esc(record.review||"")}</textarea></label>
      <p class="space-tip">Ao escolher uma nota, você também salva o texto.</p>`,
      (record.rating ? button("Remover nota","x","collection:rate","secondary small",0) : "")+
      button("Salvar opinião","check","collection:review","primary small"));
    return;
  }
  if (action==="favorite") record.favorite=!record.favorite;
  else if (kind==="albums" && (action==="review" || (action==="rate" && /^[0-5]$/.test(value)))) {
    if(action==="rate") record.rating=Number(value);
    record.review=$("#space-review").value.trim();
  } else return;
  if (record.favorite || record.rating || record.review) {
    if (index<0 && saved.length>=200) { toast("A coleção já contém 200 itens.");return; }
    if (index<0) saved.push(record);
  } else if (index>=0) saved.splice(index,1);
  writeMemory("collection",saved);
  if(dialog.open) dialog.close();
  render();
}
