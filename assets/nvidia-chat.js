"use strict";

let nvidiaSettings=null;
let nvidiaSettingsRequest=null;
let nvidiaSettingsBusy=false;

function readNvidiaSettings() {
  if (!native || nvidiaSettings) return Promise.resolve(nvidiaSettings);
  if (!nvidiaSettingsRequest) {
    nvidiaSettingsRequest=call("nvidiaStatus").then(value=>{ nvidiaSettings=value;return value; })
      .finally(()=>{ nvidiaSettingsRequest=null; });
  }
  return nvidiaSettingsRequest;
}

function prepareNvidiaChat() {
  if (!native || state.tab!=="chat" || nvidiaSettings || nvidiaSettingsRequest) return;
  readNvidiaSettings().then(()=>{
    if (!dialog.open && !chatBusy && !$("#chat-compose input:focus")) renderChatUpdate();
  }).catch(()=>{});
}

async function openNvidiaSettings() {
  if (!native || chatBusy) return;
  const profile=await readNvidiaSettings();
  if (state.tab!=="chat" || dialog.open) return;
  modal("Chat com NVIDIA",`<form id="nvidia-form" class="nvidia-form" autocomplete="off">
    <p class="dialog-copy">Com a NVIDIA ativa, a pergunta, um trecho da conversa online e o resultado resumido usado na resposta são enviados à API. O ZIP e o histórico completo ficam no aparelho.</p>
    <label class="field">Chave de API da NVIDIA<input type="password" name="key" maxlength="256" autocomplete="off" spellcheck="false" autocapitalize="off"
      placeholder="${profile.configured?"Chave salva · Cole outra para substituir":"nvapi-…"}"></label>
    <label class="field">Modelo NVIDIA<input name="model" maxlength="160" value="${esc(profile.model)}" spellcheck="false" autocapitalize="off"></label>
    ${button("Usar modelo recomendado",null,"chat:nvidiaRecommended","quiet small")}
    <label class="check-line"><input name="enabled" type="checkbox" ${profile.enabled?"checked":""}> Usar NVIDIA nas respostas do Chat</label>
    <div class="actions">
      <button type="submit" class="button primary small">Salvar</button>
      ${button("Testar conexão","check","chat:nvidiaTest","secondary small")}
      ${button("Obter chave na NVIDIA","link","open","secondary small","nvidia")}
      ${profile.configured ? button("Remover chave",null,"chat:nvidiaRemove","danger small") : ""}
    </div><p class="nvidia-test-status" role="status"></p></form>`);
}

async function testNvidiaSettings(form) {
  if (!native || nvidiaSettingsBusy || !form) return;
  nvidiaSettingsBusy=true;
  const controls=[...form.querySelectorAll("button")];
  for (const control of controls) control.disabled=true;
  const status=form.querySelector(".nvidia-test-status");
  const fields=new FormData(form);
  status.textContent="Testando a conexão com a NVIDIA…";
  try {
    const result=await call("nvidiaTest",{key:fields.get("key").trim(),model:fields.get("model").trim()});
    status.textContent=`Conexão verificada com ${result.model}.`;
  } catch (error) {
    status.textContent=error.message;
  } finally {
    for (const control of controls) control.disabled=false;
    nvidiaSettingsBusy=false;
  }
}

function setRecommendedNvidiaModel(form) {
  if (!form || !nvidiaSettings?.recommendedModel) return;
  form.elements.namedItem("model").value=nvidiaSettings.recommendedModel;
  form.querySelector(".nvidia-test-status").textContent="";
}

async function saveNvidiaSettings(form,remove=false) {
  if (!native || nvidiaSettingsBusy || !form) return;
  nvidiaSettingsBusy=true;
  const controls=[...form.querySelectorAll("button")];
  for (const control of controls) control.disabled=true;
  const fields=new FormData(form);
  try {
    nvidiaSettings=await (remove ? call("nvidiaRemove") : call("nvidiaConfigure",{
      key:fields.get("key").trim(),model:fields.get("model").trim(),enabled:fields.has("enabled")
    }));
    form.elements.namedItem("key").value="";
    if (dialog.open && dialog.contains(form)) dialog.close();
    renderChatUpdate();
    toast(remove ? "Chave da NVIDIA removida." : nvidiaSettings.enabled ? "Chat com NVIDIA ativado." : "Modo offline ativo.");
  } catch (error) {
    toast(error.message);
  } finally {
    for (const control of controls) control.disabled=false;
    nvidiaSettingsBusy=false;
  }
}

const nvidiaMetrics=new Set(["share","streams","minutes","topArtists","topTracks","topAlbums","topGenres","compare","movement",
  "unique","uniqueWeeks","busyHour","activeDays","streak","first","last","skipRate","discovery","returns","global","unsupported"]);
const nvidiaPeriods=new Set(["all","today","yesterday","week","week_last","month","month_last","year","year_last","date","chosen","rolling"]);
const nvidiaKinds=new Set(["artist","track","album","genre","any"]);

function nvidiaPlan(text,local) {
  let proposal;
  try { proposal=JSON.parse(text.trim().replace(/^```(?:json)?\s*/i,"").replace(/\s*```$/,"")); }
  catch (_error) { return local; }
  if (!nvidiaMetrics.has(proposal?.metric) || proposal.metric==="unsupported") return local;
  const integer=(value,min,max,fallback)=>Number.isInteger(value) && value>=min && value<=max?value:fallback;
  const terms=Array.isArray(proposal.terms)?proposal.terms.filter(term=>typeof term==="string" && term.trim() && term.length<=140).slice(0,2):[];
  const dates=Array.isArray(proposal.dates)?chatDates(proposal.dates.filter(date=>typeof date==="string").slice(0,2).join(" ")):[];
  return {
    metric:proposal.metric,basis:proposal.basis==="minutes"?"minutes":"plays",
    period:nvidiaPeriods.has(proposal.period)?proposal.period:local.period,
    kind:nvidiaKinds.has(proposal.kind)?proposal.kind:local.kind,
    terms:terms.length?terms.map(term=>term.trim()):local.terms,
    year:integer(proposal.year,1970,2100,local.year),month:integer(proposal.month,1,12,local.month),
    limit:integer(proposal.limit,1,20,local.limit),dates:local.dates.length?local.dates:dates
  };
}

async function nvidiaResponse(question,local,archive,revisionAtSend) {
  const earlier=chatLog.slice(-3,-1);
  const previous=earlier.every(entry=>entry.remote)?earlier.map(entry=>
    `${entry.role==="user"?"Usuário":"Giro"} ${entry.text.slice(0,580)}`).join("\n"):"";
  const request={question,previous,date:inputDate(now())};
  let plan=local;
  if (local.metric==="unsupported") {
    const proposed=await call("nvidiaComplete",{...request,stage:"plan"});
    if (revision!==revisionAtSend) return null;
    plan=nvidiaPlan(proposed,local);
  }
  const calculated=chatAnswer(plan,archive,question);
  const facts=plan.metric==="unsupported"?"":calculated.text;
  const period=facts?calculated.period || "":"";
  try {
    const reply=await call("nvidiaComplete",{...request,stage:"reply",facts,period});
    if (typeof reply!=="string" || !reply.trim()) throw new Error("O modelo NVIDIA não devolveu um texto.");
    return {plan,answer:{...calculated,period,text:reply,verifiedText:facts,remote:true}};
  } catch (error) {
    return {plan,answer:offlineNvidiaAnswer(calculated,error)};
  }
}

function offlineNvidiaAnswer(answer,error) {
  return {...answer,note:`${error.message} Resposta no modo offline.`};
}
