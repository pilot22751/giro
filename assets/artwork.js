"use strict";

const artRequests = new Map();
const artCatalog = new Map();
const activeArtwork = new Set();
const unavailableArtwork = new Set();
let artObserver;
let nextAudioDbSearch = 0;
let audioDbBackoff = 0;
let catalogKeysBusy = false;

function artRequest(kind, label, row) {
  const artist = kind==="artists" ? label : row?.[3] || "";
  const title = kind==="tracks" ? label : row?.[2] || "";
  const album = kind==="albums" ? label : row?.[4] || "";
  if (!artist || !["artists","albums","tracks"].includes(kind)) return null;
  const category = kind==="artists" ? "artist" : album ? "album" : "track";
  const id = JSON.stringify([category,key(artist),category==="album" ? key(album) : category==="track" ? key(title) : ""]);
  if (!artRequests.has(id) || (!artRequests.get(id).album && album)) {
    // A later import may fill the album missing from an older Spotify export.
    const miss=artCatalog.get(id);
    if (miss && !miss.pending && !miss.photo) artCatalog.delete(id);
    artRequests.set(id,{kind:category,artist,title,album});
  }
  return id;
}

function artUrl(url) {
  if (typeof url!=="string" || unavailableArtwork.has(url) || url.includes("..")) return "";
  if (/^(?:__)?portraits\/[a-zA-Z0-9-]+\.jpg$/.test(url || "")) return url;
  if (!native && !artworkEnabled()) return "";
  if (!native && /^https:\/\/coverartarchive\.org\/release-group\/[a-f0-9-]{36}\/front-250$/.test(url || "")) return url;
  if (!native && /^https:\/\/(?:r2|www)\.theaudiodb\.com\/images\/media\/(?:artist|album|track)\/[a-z0-9_./-]+$/i.test(url || "")) return url;
  return "";
}

function artInfo(id) {
  if (!id) return {};
  const request = artRequests.get(id);
  const found = artCatalog.get(id);
  if (artUrl(found?.photo)) return found;
  if (!request) return {};
  if (request.kind==="artist") {
    const profile = profileFor(request.artist);
    if (artUrl(profile.photo)) return {...profile,provider:profile.provider || "Wikimedia Commons"};
  }
  const sample = Object.prototype.hasOwnProperty.call(giroSampleAlbums,request.artist) && giroSampleAlbums[request.artist];
  if (!native && sample && key(sample[0])===key(request.album) && request.kind==="album") {
    const photo=`https://coverartarchive.org/release-group/${sample[1]}/front-250`;
    if (artUrl(photo)) return {photo,source:`https://musicbrainz.org/release-group/${sample[1]}/cover-art`,provider:"Cover Art Archive"};
  }
  return found || {};
}

function artFallback(label, kind) {
  let hash = 0;
  for (const c of label) hash = (hash*33 + c.charCodeAt(0)) >>> 0;
  const [bg,fg] = palette[hash % palette.length];
  const initials = label.split(/\s+/).filter(Boolean).slice(0,2).map(w=>Array.from(w)[0]).join("").toUpperCase();
  const glyph = kind==="genres" ? "layers" : kind==="artists" ? "mic" : kind==="albums" ? "logo" : "music";
  return {bg,fg,content:`<span class="art-fallback">${icon(glyph)}${kind!=="genres" && initials ? `<b>${esc(initials)}</b>` : ""}</span>`};
}

function artworkElement(label, kind, row, extra="") {
  const id = artRequest(kind,label,row);
  const {bg,fg,content} = artFallback(label,kind);
  const url = artUrl(artInfo(id).photo);
  const image = url ? `<img class="art-image" src="${esc(url)}" alt="" decoding="async">` : "";
  return `<span class="cover ${kind==="artists"?"artist":""} ${extra}" ${id ? `data-art="${esc(id)}"` : ""}
    style="--cover-bg:${bg};--cover-fg:${fg}" aria-hidden="true">${content}${image}</span>`;
}

function paintArtwork(node) {
  const entry=artInfo(node.dataset.art);
  const url=artUrl(entry.photo);
  const current=node.querySelector(".art-image");
  if (!url || (current?.getAttribute("src")===url && !current.hidden)) return;
  const image=document.createElement("img");
  image.className="art-image";
  image.alt="";
  image.decoding="async";
  image.src=url;
  if (current) current.replaceWith(image);
  else node.append(image);
}

function hydrateArtwork() {
  if (artObserver) artObserver.disconnect();
  const images=[...document.querySelectorAll("[data-art]")];
  for (const node of images) paintArtwork(node);
  if ((!native && !artworkEnabled()) || typeof IntersectionObserver==="undefined") return;
  artObserver=new IntersectionObserver(entries=>{
    for (const entry of entries) entry.target.dataset.inView=entry.isIntersecting ? "yes" : "no";
    if (entries.some(entry=>entry.isIntersecting)) nextArtwork();
  },{rootMargin:"270px"});
  for (const node of images) if (!artUrl(artInfo(node.dataset.art).photo)) artObserver.observe(node);
}

function artworkEnabled() {
  return localStorage.getItem("giro-artwork")!=="off";
}

function requestArt(id,retry=false) {
  const request=artRequests.get(id);
  if (!request || (!native && !artworkEnabled())) return Promise.resolve({});
  const current=artCatalog.get(id);
  if (current?.pending) return current.pending;
  if (!retry && (artUrl(artInfo(id).photo) || (current?.after || 0)>Date.now())) return Promise.resolve(artInfo(id));
  if (retry && !native) unavailableArtwork.clear();
  const find=native ? call("artwork",{...request,retry,cachedOnly:!artworkEnabled()}) : webArtwork(request,retry);
  const pending=find.catch(()=>({retryImage:true})).then(entry=>{
    const data={...entry,after:Date.now()+(entry.retryImage?2:15)*60*1000};
    if (artCatalog.get(id)?.pending===pending) {
      if (retry && data.photo) unavailableArtwork.delete(data.photo);
      artCatalog.set(id,data);
      for (const node of document.querySelectorAll("[data-art]")) if (node.dataset.art===id) paintArtwork(node);
    }
    return data;
  });
  artCatalog.set(id,{pending});
  return pending;
}

function nextArtwork() {
  if (!native && !artworkEnabled()) return;
  const limit=native?3:1;
  if (activeArtwork.size>=limit) return;
  for (const node of document.querySelectorAll('[data-art][data-in-view="yes"]')) {
    const id=node.dataset.art;
    const entry=artCatalog.get(id);
    if (activeArtwork.has(id) || artUrl(artInfo(id).photo) || entry?.pending || entry?.after>Date.now()) continue;
    activeArtwork.add(id);
    requestArt(id).finally(()=>{ activeArtwork.delete(id);nextArtwork(); });
    if (activeArtwork.size>=limit) break;
  }
}

function resetMissingArtwork() {
  for (const [id,entry] of artCatalog) if (!artUrl(entry.photo) || entry.illustrates==="album") artCatalog.delete(id);
}

function pickWebArtwork(items,field,name,idField) {
  const normalized=GiroAnalytics.norm(name);
  if (!normalized || !Array.isArray(items)) return null;
  const matches=items.filter(item=>item && GiroAnalytics.norm(item[field] || "")===normalized);
  const exact=matches.filter(item=>key(item[field])===key(name));
  const choices=exact.length?exact:matches;
  if (!choices.length || (choices.length>1 && (!choices[0][idField] ||
    new Set(choices.map(item=>item[idField])).size!==1))) return null;
  return choices[0];
}

async function webAudioDb(path,query) {
  if (Date.now()<audioDbBackoff) throw new Error("Aguarde para consultar o catálogo.");
  const wait=Math.max(0,nextAudioDbSearch-Date.now());
  nextAudioDbSearch=Date.now()+wait+2100;
  if (wait) await new Promise(resolve=>setTimeout(resolve,wait));
  if (!artworkEnabled()) return {};
  if (Date.now()<audioDbBackoff) throw new Error("Aguarde para consultar o catálogo.");
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),7000);
  try {
    const response=await fetch(`https://www.theaudiodb.com/api/v1/json/123/${path}?${new URLSearchParams(query)}`,{signal:controller.signal,credentials:"omit",referrerPolicy:"no-referrer"});
    if (response.status===429) audioDbBackoff=Date.now()+65000;
    if (!response.ok) throw new Error("Catálogo indisponível.");
    return await response.json();
  } finally { clearTimeout(timeout); }
}

// Only explicit edition labels qualify. Keep live versions, remixes and featured credits intact.
function artBaseTitle(title) {
  const match=title.trim().match(/^(.+)\s+(?:\(([^()]+)\)|\[([^\[\]]+)\]|[-–—]\s+([^()\[\]]+))$/);
  if (!match || !GiroAnalytics.norm(match[1])) return "";
  const edition=(match[2]||match[3]||match[4]).trim();
  return /^(?:\d{4} )?(?:remaster(?:ed)?(?: version)?|deluxe(?: edition| version)?|super deluxe(?: edition)?|expanded edition|\d{1,3}(?:st|nd|rd|th) anniversary edition)(?: \d{4})?$/i.test(edition) ? match[1].trim() : "";
}

function webCoverArchive(id) {
  if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id)) return {};
  const photo=artUrl(`https://coverartarchive.org/release-group/${id}/front-250`);
  return photo ? {photo,provider:"Cover Art Archive",source:`https://musicbrainz.org/release-group/${id}/cover-art`} : {};
}

async function webArtwork({kind,artist,title,album},retry=false) {
  const source=(id,type,...photos)=>{
    const photo=photos.find(url=>artUrl(url));
    if (!photo || !/^\d{1,16}$/.test(id)) return {};
    return {photo,provider:"TheAudioDB",source:`https://www.theaudiodb.com/${type}/${id}`};
  };
  if (kind==="artist") {
    const result=await webAudioDb("search.php",{s:artist});
    const item=pickWebArtwork(result.artists,"strArtist",artist,"idArtist");
    if (item) {
      const portrait=source(item.idArtist,"artist",item.strArtistThumb,item.strArtistWideThumb);
      if (portrait.photo) return portrait;
    }
    if (!album && !title) return {};
    const cover=await requestArt(artRequest("tracks",title,[0,0,title,artist,album]),retry);
    return cover.photo ? {...cover,illustrates:"album"} : cover;
  }
  const credits=items=>Array.isArray(items) ? items.filter(item=>item &&
    GiroAnalytics.norm(item.strArtist || "")===GiroAnalytics.norm(artist)) : [];
  const track=kind==="track" && !album;
  const name=track ? title : album;
  for (const query of [name,artBaseTitle(name)]) {
    if (!query) continue;
    const edition=query===name ? (track?"catalog":"album") : "base";
    if (track) {
      const result=await webAudioDb("searchtrack.php",{s:artist,t:query});
      const item=pickWebArtwork(credits(result.track),"strTrack",query,"idAlbum");
      if (!item) continue;
      const single=source(item.idTrack,"track",item.strTrackThumb);
      if (single.photo) return {...single,edition};
      // Look up the album once, even if different tracks point at it on this page.
      const cover=item.strAlbum ? await requestArt(artRequest("albums",item.strAlbum,[0,0,title,artist,item.strAlbum]),retry) : {};
      if (cover.photo) return {...cover,edition:cover.edition==="base"?"base":edition};
      const archive=webCoverArchive(item.strMusicBrainzAlbumID);
      if (archive.photo) return {...archive,edition};
      if (cover.retryImage) return cover;
    } else {
      const result=await webAudioDb("searchalbum.php",{s:artist,a:query});
      const item=pickWebArtwork(credits(result.album),"strAlbum",query,"idAlbum");
      if (!item) continue;
      const image=source(item.idAlbum,"album",item.strAlbumThumb,item.strAlbumThumbHQ);
      if (image.photo) return {...image,edition};
      const archive=webCoverArchive(item.strMusicBrainzID);
      if (archive.photo) return {...archive,edition};
    }
  }
  return {};
}

function artworkCredit(info) {
  if (!artUrl(info.photo)) return '<p class="studio-method">Ilustração do Giro enquanto a imagem do catálogo não está disponível.</p>';
  const label=info.illustrates==="album" ? "Capa do repertório" : info.edition==="base" ? "Capa de outra edição" :
    info.edition==="catalog" ? "Capa de uma edição da faixa" :
    info.credit ? [info.credit,info.license].filter(Boolean).join(" · ") : "";
  return `<div class="source-credit">${label ? `<span>${esc(label)}</span>` : ""}
    ${info.source ? button(info.provider || "Fonte da imagem","link","catalogLink","quiet small",info.source) : ""}
    ${info.licenseUrl ? button("Licença","link","catalogLink","quiet small",info.licenseUrl) : ""}</div>`;
}

async function openArtworkKeys() {
  const keys=await call("catalogKeysStatus");
  const providers=[["fanart","Fanart.tv"],["audioDb","TheAudioDB Premium"],["lastFm","Last.fm"]];
  modal("Chaves dos catálogos",`<form id="catalog-keys-form" autocomplete="off"><p class="dialog-copy">
    As fontes públicas já estão ativas. As chaves adicionais ficam criptografadas no aparelho.</p>${providers.map(([id,label])=>
      `<label class="field">${label}<input type="password" name="${id}" maxlength="128" spellcheck="false" autocapitalize="off"
        placeholder="${keys[id]?"Chave salva":"Opcional"}"></label>`+
      (keys[id]?`<label class="check-line"><input type="checkbox" name="${id}Remove"> Remover a chave de ${label}</label>`:"")).join("")}
    <div class="dialog-actions"><button type="submit" class="button primary small">Salvar chaves</button></div></form>`);
}

async function saveArtworkKeys(form) {
  if (catalogKeysBusy) return;
  const values=new FormData(form);
  const fields={};
  for (const id of ["fanart","audioDb","lastFm"]) {
    fields[id]=values.get(id).trim();
    fields[id+"Remove"]=values.has(id+"Remove");
  }
  catalogKeysBusy=true;
  const save=form.querySelector("button[type=submit]");
  save.disabled=true;
  try {
    await call("catalogKeysSave",fields);
    form.reset();
    if (dialog.contains(form) && dialog.open) dialog.close();
    resetMissingArtwork();
    render();
    toast("Chaves dos catálogos atualizadas.");
  } catch (error) { toast(error.message); }
  finally { catalogKeysBusy=false;save.disabled=false; }
}

document.addEventListener("error",event=>{
  if (event.target instanceof HTMLImageElement && event.target.classList.contains("art-image")) {
    const failed=event.target.getAttribute("src");
    const firstFailure=!unavailableArtwork.has(failed);
    unavailableArtwork.add(failed);
    event.target.hidden=true;
    if (!native && firstFailure && artworkEnabled()) {
      const node=event.target.closest("[data-art]");
      const entry=artCatalog.get(node?.dataset.art);
      if (entry?.photo===failed) entry.after=0;
      if (node && node.dataset.inView!=="no") {
        node.dataset.inView="yes";
        nextArtwork();
      }
    }
  }
},true);

// Failed requests made while offline should not hide artwork until the next app launch.
window.addEventListener("online",()=>{
  unavailableArtwork.clear();
  for (const [id,value] of artCatalog) if (value.retryImage && !value.photo) artCatalog.delete(id);
  hydrateArtwork();
});
