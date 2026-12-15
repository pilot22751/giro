"use strict";

const artRequests = new Map();
const artCatalog = new Map();
let artObserver;
let artWorking = false;

function artRequest(kind, label, row) {
  const artist = kind==="artists" ? label : row?.[3] || "";
  const title = kind==="tracks" ? label : row?.[2] || "";
  const album = kind==="albums" ? label : row?.[4] || "";
  if (!artist || !["artists","albums","tracks"].includes(kind)) return null;
  const category = kind==="artists" ? "artist" : album ? "album" : "track";
  const id = JSON.stringify([category,key(artist),category==="album" ? key(album) : category==="track" ? key(title) : ""]);
  if (!artRequests.has(id) || (!artRequests.get(id).album && album)) {
    artRequests.set(id,{kind:category,artist,title,album});
  }
  return id;
}

function artUrl(url) {
  if (/^(?:__)?portraits\/[a-zA-Z0-9-]+\.jpg$/.test(url || "")) return url;
  if (!native && /^https:\/\/coverartarchive\.org\/release-group\/[a-f0-9-]{36}\/front-250$/.test(url || "")) return url;
  return "";
}

function artInfo(id) {
  if (!id) return {};
  const request = artRequests.get(id);
  const found = artCatalog.get(id);
  if (found?.photo) return found;
  if (!request) return {};
  if (request.kind==="artist") {
    const profile = profileFor(request.artist);
    if (profile.photo) return {...profile,provider:"Wikimedia Commons"};
  }
  const sample = Object.prototype.hasOwnProperty.call(giroSampleAlbums,request.artist) && giroSampleAlbums[request.artist];
  if (!native && sample && key(sample[0])===key(request.album) && request.kind==="album") {
    return {photo:`https://coverartarchive.org/release-group/${sample[1]}/front-250`,
      source:`https://musicbrainz.org/release-group/${sample[1]}/cover-art`,provider:"Cover Art Archive"};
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
  if (!url || current?.getAttribute("src")===url) return;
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
  if (!native || !artworkEnabled() || typeof IntersectionObserver==="undefined") return;
  artObserver=new IntersectionObserver(entries=>{
    for (const entry of entries) entry.target.dataset.inView=entry.isIntersecting ? "yes" : "no";
    if (entries.some(entry=>entry.isIntersecting)) nextArtwork();
  },{rootMargin:"140px"});
  for (const node of images) if (!artUrl(artInfo(node.dataset.art).photo)) artObserver.observe(node);
}

function artworkEnabled() {
  return localStorage.getItem("giro-artwork")!=="off";
}

function requestArt(id,retry=false) {
  if (!native || !artworkEnabled() || !artRequests.has(id)) return Promise.resolve({});
  const current=artCatalog.get(id);
  if (current?.pending) return current.pending;
  if (!retry && (artUrl(artInfo(id).photo) || (current?.after || 0)>Date.now())) return Promise.resolve(artInfo(id));
  const pending=call("artwork",{...artRequests.get(id),retry}).then(entry=>{
    const data={...entry,after:Date.now()+15*60*1000};
    artCatalog.set(id,data);
    for (const node of document.querySelectorAll("[data-art]")) if (node.dataset.art===id) paintArtwork(node);
    return data;
  }).catch(()=>{
    const miss={after:Date.now()+2*60*1000};
    artCatalog.set(id,miss);
    return miss;
  });
  artCatalog.set(id,{pending});
  return pending;
}

async function nextArtwork() {
  if (artWorking || !artworkEnabled()) return;
  const node=[...document.querySelectorAll('[data-art][data-in-view="yes"]')].find(candidate=>{
    const id=candidate.dataset.art;
    const current=artCatalog.get(id);
    return !artUrl(artInfo(id).photo) && !current?.pending && !(current?.after>Date.now());
  });
  if (!node) return;
  artWorking=true;
  try { await requestArt(node.dataset.art); }
  finally {
    artWorking=false;
    nextArtwork();
  }
}

function artworkCredit(info) {
  if (!artUrl(info.photo)) return '<p class="studio-method">Ilustração do Giro enquanto a imagem do catálogo não está disponível.</p>';
  const label=info.illustrates==="album" ? "Capa do repertório" : info.edition==="catalog" ? "Capa de uma edição da faixa" :
    info.credit ? [info.credit,info.license].filter(Boolean).join(" · ") : "";
  return `<div class="source-credit">${label ? `<span>${esc(label)}</span>` : ""}
    ${info.source ? button(info.provider || "Fonte da imagem","link","catalogLink","quiet small",info.source) : ""}
    ${info.licenseUrl ? button("Licença","link","catalogLink","quiet small",info.licenseUrl) : ""}</div>`;
}

document.addEventListener("error",event=>{
  if (event.target instanceof HTMLImageElement && event.target.classList.contains("art-image")) {
    event.target.hidden=true;
  }
},true);
