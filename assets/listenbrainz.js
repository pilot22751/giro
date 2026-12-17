"use strict";

let listenStatus={user:"",lastSync:0,more:false};
let listenBusy=false, listenMessage="", listenError="", listenTrack=null, listenDraft="";
let listenTimer, listenNowAt=0, listenChecked=0, listenEpoch=0, listenNowPending=false, listenForeground=true;

function listenNote(data) {
  if (!data?.live) return "";
  const notes=[plural(data.live,"escuta do ListenBrainz","escutas do ListenBrainz")];
  if (data.estimated) notes.push(plural(data.estimated,"duração estimada","durações estimadas"));
  if (data.unknown) notes.push(count.format(data.unknown)+" sem duração");
  return '<p class="listen-note">'+notes.join(" · ")+'</p>';
}

function listenTotals() {
  return `<div class="listen-totals">
    <div><strong>${count.format(info.total-(info.live||0))}</strong><small>Arquivos</small></div>
    <div><strong>${count.format(info.live||0)}</strong><small>ListenBrainz</small></div>
    <div><strong>${count.format(info.total)}</strong><small>Total de escutas</small></div></div>`;
}

function listenPanel() {
  if (!native) return "";
  const {user,lastSync,more,through}=listenStatus;
  const progress=through ? "Histórico consultado até "+fullDay.format(through) : "Buscando escutas anteriores…";
  const stamp=lastSync ? shortDate.format(lastSync)+" às "+clock.format(lastSync) : "";
  const track=listenTrack;
  const controls=user ? `
    <div class="listen-account"><strong>${esc(user)}</strong><small>${more?progress:stamp?"Última sincronização em "+stamp:"Primeira sincronização"}</small></div>
    ${listenTotals()}
    ${track?.title ? `<div class="listen-playing">${cover(track.title,"tracks",[0,0,track.title,track.artist,track.album,track.uri])}
      <div><span class="eyebrow">Tocando agora</span><strong>${esc(track.title)}</strong><p>${esc(track.artist)}</p></div>
      ${track.uri?iconButton("Abrir faixa no Spotify","spotify","open",track.uri):""}</div>` : ""}
    <div class="actions">${button(listenBusy?"Sincronizando…":"Sincronizar agora","refresh","listen:sync","primary small","",listenBusy||importBusy)}
      ${button("Desconectar",null,"listen:disconnect","secondary small","",listenBusy)}</div>
  ` : `
    <p>Inclua as novas escutas do Spotify nos gráficos e recaps, mesmo antes de receber o próximo ZIP.</p>
    <p>Entre no ListenBrainz e ative a importação do Spotify. Suas escutas ficarão públicas lá. Depois, informe seu usuário aqui.</p>
    ${button("Conectar Spotify no ListenBrainz","link","open","secondary small","listenbrainz")}
    <form id="listen-form">
      <label class="field">Usuário do ListenBrainz<input name="user" required maxlength="64" autocapitalize="off" autocomplete="off" spellcheck="false" value="${esc(listenDraft)}" placeholder="Seu nome de usuário" ${listenBusy?"readonly":""}></label>
      <button class="button primary small" type="submit" ${listenBusy||importBusy?"disabled":""}>${icon("refresh")} ${listenBusy?"Sincronizando…":"Conectar e sincronizar"}</button>
    </form>`;
  return `<section id="listen-panel" class="panel library-card">
    <span class="tile-icon green">${icon("refresh")}</span><h2>ListenBrainz</h2>
    ${controls}
    <p class="listen-message ${listenError?"failed":""}" role="status">${esc(listenError || listenMessage)}</p>
    <details class="details-block"><summary>Como as escutas entram no histórico</summary>
      <p>O Giro consulta o perfil público ao abrir o app e a cada minuto em primeiro plano. O ListenBrainz pode levar alguns minutos para registrar as faixas. A música em andamento só entra nos totais após o registro.</p>
      <p>Na primeira conexão, a busca começa dois dias antes do último registro do arquivo. Sem arquivo, busca os últimos 30 dias. Só entram escutas identificadas como Spotify.</p>
      <p>Ao reconhecer uma escuta nos dois lugares, o Giro prioriza o tempo do arquivo. Antes disso, usa a duração da faixa como estimativa quando necessário. Sem duração, soma apenas a reprodução.</p>
      <p>Desconectar interrompe as consultas e mantém o histórico local. Confira o usuário antes de conectar outro perfil, pois as escutas serão somadas.</p>
      ${user?`<div class="actions">${button("Configurar Spotify no ListenBrainz","link","open","secondary small","listenbrainz")}
        ${button("Buscar todo o histórico do ListenBrainz","calendar","listen:all","secondary small","",listenBusy||importBusy||more)}</div>
        <p>A busca completa percorre todas as escutas públicas do perfil e importa apenas as do Spotify. Pode levar alguns minutos. O Giro continua de onde parou quando você volta.</p>`:""}
    </details>
  </section>`;
}

function paintListenPanel() {
  const panel=$("#listen-panel");
  if (!panel || state.tab!=="library" || entityView()) return;
  const open=$("details",panel)?.open;
  panel.outerHTML=listenPanel();
  const personal=$(".personal");
  if(personal)personal.outerHTML=Personal.shelf();
  if (open) $("#listen-panel details").open=true;
  hydrateArtwork();
}

async function checkListenNow() {
  if (!listenStatus.user || listenNowPending || listenBusy || state.tab!=="library" || !listenForeground || document.hidden) return;
  const epoch=listenEpoch;
  listenNowPending=true;
  listenNowAt=Date.now();
  try {
    const result=await call("listenBrainzNow");
    if (epoch===listenEpoch) listenTrack=result;
  } catch { if (epoch===listenEpoch) listenTrack=null; }
  finally { listenNowPending=false; if (epoch===listenEpoch) paintListenPanel(); }
}

async function refreshListens(epoch) {
  // Finish an in-flight chat answer on its original snapshot before switching revisions.
  while (chatBusy && epoch===listenEpoch) await new Promise(resolve=>setTimeout(resolve,200));
  if (epoch!==listenEpoch) return;
  const prev=info, demo=isDemo();
  await readInfo();
  if (epoch!==listenEpoch) return;
  if (listenStatus.user && demo) {
    state.demo=false;
    localStorage.setItem("giro-demo","off");
    entityTrail.length=0;
  }
  revision++;
  if (!demo && chatRevision===revision-1) chatRevision=revision;
  if (info.max && (!prev.max || +state.at===+midnight(new Date(prev.max)))) {
    state.at=midnight(new Date(info.max));
    archiveYear=state.at.getFullYear();
  }
  if (entityTrail.length) {
    const data=await completeHistory();
    if (epoch!==listenEpoch) return;
    for (const view of entityTrail) {
      view.data=data;
      view.fullMatches=view.related=view.otherTracks=null;
      view.item=data.model[view.kind].find(item=>item.id===view.item.id) || view.item;
    }
  }
  // Avoid replacing a draft or resetting an active game. The next navigation uses the new revision.
  if (!entityView() && (state.tab==="chat" || (state.tab==="games" && gameView!=="lobby"))) return;
  const field=document.activeElement;
  if (state.tab==="library" && field?.closest("#spotify-form")) {
    paintListenPanel();
    return;
  }
  const cursor=field?.id==="search" ? [field.selectionStart,field.selectionEnd] : null;
  await refresh();
  if (cursor && $("#search")) {
    $("#search").focus({preventScroll:true});
    $("#search").setSelectionRange(...cursor);
  }
}

function scheduleListen(delay=60000) {
  clearTimeout(listenTimer);
  if (listenStatus.user && listenForeground && !document.hidden) listenTimer=setTimeout(()=>syncListens(),delay);
}

async function syncListens(manual=false,user="",all=false) {
  if (!native || listenBusy || (!user && !listenStatus.user)) return;
  if (importBusy || (!manual && (!listenForeground || document.hidden))) { scheduleListen(); return; }
  const epoch=listenEpoch;
  listenBusy=true;
  listenError="";
  listenChecked=Date.now();
  if (manual) {
    listenMessage="";
    $("#toast").classList.remove("on");
  }
  paintListenPanel();
  try {
    const result=user ? await call("listenBrainzConnect",{user}) : await call("listenBrainzSync",{manual,all});
    if (epoch!==listenEpoch) return;
    listenStatus=result.status;
    if ((user || isDemo()) && listenStatus.user) invalidateGame();
    listenDraft="";
    if (localStorage.getItem("giro-periodic")==="on" || result.added || result.updated || user || (isDemo() && listenStatus.user)) {
      await refreshListens(epoch);
    }
    const labels=[];
    const added=listenStatus.scanAdded ?? result.added;
    const updated=listenStatus.scanUpdated ?? result.updated;
    if (added) labels.push(plural(added,"nova escuta","novas escutas"));
    if (updated) labels.push(plural(updated,"registro atualizado","registros atualizados"));
    listenMessage=labels.length ? labels.join(" · ") : listenStatus.more ? "Buscando escutas do Spotify…" :
      info.live || info.total ? "Nenhuma nova escuta do Spotify." :
      "Aguardando escutas do Spotify. Confira a importação no ListenBrainz.";
    if (manual && state.tab!=="library") toast(listenMessage);
  } catch (error) {
    if (epoch===listenEpoch) {
      listenError=error.message;
      listenTrack=null;
      if (manual) toast(listenError);
    }
  } finally {
    if (epoch===listenEpoch) {
      listenBusy=false;
      paintListenPanel();
      if (!listenError && (!listenStatus.more || manual || Date.now()-listenNowAt>=60000)) checkListenNow();
      scheduleListen(listenStatus.more && !listenError ? 3500 : 60000);
    }
  }
}

function resetListen() {
  listenEpoch++;
  clearTimeout(listenTimer);
  listenStatus={user:"",lastSync:0,more:false};
  listenTrack=null;
  listenNowAt=0;
  listenBusy=false;
  listenMessage=listenError=listenDraft="";
}

async function disconnectListen() {
  if (listenBusy) return;
  await call("listenBrainzDisconnect");
  await call("periodic",{enabled:false});
  localStorage.removeItem("giro-periodic");
  resetListen();
  paintListenPanel();
  toast("ListenBrainz desconectado. As escutas continuam no aparelho.");
}

async function startListen() {
  if (!native) return;
  try { listenStatus=await call("listenBrainzStatus"); }
  catch (error) { listenError=error.message;return; }
  if (listenStatus.user) syncListens();
  function foregroundChange() {
    if (!listenForeground || document.hidden) clearTimeout(listenTimer);
    else if (Date.now()-listenChecked>10000) syncListens();
    else scheduleListen(listenStatus.more ? 3500 : 60000);
  }
  window.listenVisibility=visible=>{ listenForeground=visible;foregroundChange(); };
  document.addEventListener("visibilitychange",foregroundChange);
  window.addEventListener("online",()=>syncListens());
}
