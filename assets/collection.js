"use strict";

function collectionButtons(item,kind) {
  const entry=readMemory("collection").find(value=>value.kind===kind && value.item.id===item.id);
  return button(entry?.favorite?"Retirar dos favoritos":"Favoritar","heart","collection:favorite","secondary small")+
    (kind==="albums" ? button(entry?.rating?`Nota ${entry.rating}/5`:"Dar uma nota","spark","collection:rating","secondary small") : "");
}

function collectionShelf() {
  const saved=readMemory("collection");
  if (!saved.length) return "";
  const shelf=(items,favorites=false)=>`<div class="picture-shelf">${items.slice().reverse().slice(0,20).map(entry=>
    pictureTile(entry.item,entry.kind,entry.rating?`★ ${entry.rating}/5`:favorites?nouns[entry.kind]:"")).join("")}</div>`;
  const top=saved.filter(entry=>entry.favorite), rated=saved.filter(entry=>entry.rating);
  return (top.length ? studioPanel("Meus favoritos","Salvos neste dispositivo.",shelf(top,true)) : "") +
    (rated.length ? studioPanel("Álbuns avaliados","Suas notas para os discos do histórico.",shelf(rated)) : "");
}

function collectionAction(action,value) {
  const view=entityView();
  if (!view?.item) return;
  const {item,kind}=view;
  const saved=readMemory("collection");
  const index=saved.findIndex(entry=>entry.kind===kind && entry.item.id===item.id);
  const record=index>=0 ? saved[index] : {kind,item,favorite:false,rating:0};
  if (action==="rating" && kind==="albums") {
    modal("Sua nota para "+item.name,`<div class="actions">${[1,2,3,4,5].map(stars=>
      button(`${stars} de 5`,"spark","collection:rate",stars===record.rating?"primary small":"secondary small",stars)).join("")}</div>`,
      record.rating ? button("Remover nota","x","collection:rate","secondary small",0) : "");
    return;
  }
  if (action==="favorite") record.favorite=!record.favorite;
  else if (action==="rate" && kind==="albums" && /^[0-5]$/.test(value)) {
    record.rating=Number(value);
    dialog.close();
  } else return;
  if (record.favorite || record.rating) {
    if (index<0 && saved.length>=200) { toast("A coleção já contém 200 itens.");return; }
    if (index<0) saved.push(record);
    else saved[index]=record;
  } else if (index>=0) saved.splice(index,1);
  writeMemory("collection",saved);
  render();
}
