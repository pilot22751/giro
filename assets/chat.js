"use strict";

const chatLog=[];
const MONTHS=["janeiro","fevereiro","marco","abril","maio","junho","julho","agosto","setembro","outubro","novembro","dezembro"];
let chatBusy=false;
let aiConfigured=false;
let aiEnabled=false;
let chatRevision=-1;

function chatReset() {
  if (chatRevision===revision) return;
  chatRevision=revision;
  chatLog.length=0;
}

const chatMetrics=new Set(["share","streams","minutes","topArtists","topTracks","topGenres","busyHour","activeDays","streak","first","last","skipRate","compare","unsupported"]);
const chatPeriods=new Set(["all","today","yesterday","week","month","year","week_last","month_last","year_last","chosen","date"]);

function regexMatches(value, pattern) {
  const results=[];
  let match;
  while ((match=pattern.exec(value))!==null) results.push(match);
  return results;
}

function parseQuestion(question, archive) {
  const text=GiroAnalytics.norm(question);
  const has=(re)=>re.test(text);
  const yearMatch=text.match(/\b(19[7-9]\d|20\d\d)\b/);
  const monthIndex=MONTHS.findIndex(month=>new RegExp("\\b(?:em|durante|mes de|mes passado de|de) "+month+"\\b").test(text));
  const period=yearMatch || monthIndex>=0 ? "date"
    : has(/\bontem\b/)? "yesterday" : has(/\bhoje\b/)? "today"
    : has(/\b(semana passada|ultima semana)\b/)? "week_last"
    : has(/\b(mes passado|ultimo mes)\b/)? "month_last"
    : has(/\b(ano passado|ultimo ano)\b/)? "year_last"
    : has(/\b(esta semana|nesta semana|semana atual)\b/)? "week"
    : has(/\b(este mes|neste mes|mes atual)\b/)? "month"
    : has(/\b(este ano|neste ano|ano atual)\b/)? "year"
    : has(/\b(este periodo|periodo atual|periodo selecionado|nesse periodo)\b/)? "chosen" : "all";
  const basis=has(/\b(tempo|minutos|horas|duracao)\b/)?"minutes":"plays";
  const kind=has(/\b(faixa|musica|cancao|track)\b/)?"track":has(/\b(artista|banda|cantor|cantora)\b/)?"artist":has(/\b(genero|estilo)\b/)?"genre":"any";
  const ranking=/\b(top|ranking|mais ouvi|mais ouvidos|mais ouvidas|maior numero|mais tocadas|mais tocados|mais tocou|principais|o que mais|quem eu mais|mais tempo ouvi|mais escutei)\b/;
  let metric="unsupported";
  if (has(/\b(global|no mundo|seguidores|followers|entre os primeiros|primeiras pessoas)\b/)) metric="unsupported";
  else if (has(/\b(compare|comparar|versus|contra|diferenca|vs)\b/)) metric="compare";
  else if (has(/\b(que horas|qual hora|horario|horarios|pico de escuta|hora do dia)\b/)) metric="busyHour";
  else if (has(/\b(taxa de pulos|taxa de pulo|pulei|puladas|pulos|skips)\b/)) metric="skipRate";
  else if (has(/\b(sequencia|dias seguidos|streak)\b/)) metric="streak";
  else if (has(/\b(quantos dias|dias ativos|dias com musica)\b/)) metric="activeDays";
  else if (has(/\b(primeira vez|primeira escuta|primeiro registro|quando comecei)\b/)) metric="first";
  else if (has(/\b(ultima vez|ultima escuta|ultimo registro)\b/)) metric="last";
  else if (has(/\b(percentual|porcentagem|proporcao|participacao|fatia)\b/) || question.includes("%")) metric="share";
  else if (has(ranking)) metric=has(/\b(generos?|estilos?)\b/)?"topGenres":has(/\b(faixas?|musicas?|cancoes?|tracks?)\b/)?"topTracks":"topArtists";
  else if (has(/\b(tempo|minutos|horas|duracao|quanto ouvi|quanto eu ouvi)\b/)) metric="minutes";
  else if (has(/\b(quantas vezes|quantos|quantas|total|streams|reproducoes|escutas|tocou|toquei)\b/)) metric="streams";
  const explicit=regexMatches(question,/["“]([^"”]+)["”]/g).map(match=>match[1].trim()).filter(Boolean);
  const amount=text.match(/\btop\s+(\d{1,2})\b/);
  let terms=explicit;
  if (!terms.length && archive) terms=findChatNames(text,archive.model,kind);
  const targetHint=/\b(?:de|do|da|para) (?:artista )?(.+?)(?: (?:em|no|na|neste|nesse|este|essa|hoje|ontem)\b|$)/g;
  const matchTerms=regexMatches(text,targetHint).map(match=>match[1].trim())
    .filter(part=>part && !/^(?:streams|escuta|escutas|escutar|tempo|reproducao|reproducoes|minutos|horas|musica|vezes|total|tudo|historico|meu historico|artistas|faixas|generos|dias|pulos|reproducao em)$/.test(part)
      && !MONTHS.includes(part) && !/^(?:20\d\d|um ano|uma semana|segunda|terca|quarta|quinta|sexta|sabado|domingo)$/.test(part));
  if (!terms.length && matchTerms.length && ["share","first","last","minutes","streams"].includes(metric)) {
    terms=[matchTerms[matchTerms.length-1]];
  }
  return {metric,basis,kind,period,terms:terms.slice(0,2),year:yearMatch?Number(yearMatch[1]):0,
    month:monthIndex+1,limit:amount?Number(amount[1]):5};
}

function findChatNames(text, archive, kind) {
  const sources=kind==="genre"?[archive.genres]:kind==="track"?[archive.tracks,archive.artists]:
    kind==="artist"?[archive.artists]:[archive.artists,archive.tracks,archive.genres];
  const padded=" "+text+" ";
  const matches=[];
  for (const source of sources) {
    for (const item of source) {
      const normalized=GiroAnalytics.norm(item.name);
      if (normalized.length<2 || !normalized) continue;
      const index=padded.indexOf(" "+normalized+" ");
      if (index!==-1) matches.push({name:item.name,start:index,end:index+normalized.length});
    }
  }
  matches.sort((a,b)=>b.end-b.start-(a.end-a.start) || a.start-b.start);
  const seen=[];
  for (const item of matches) {
    if (!seen.some(entry=>entry.start<=item.end && item.start<=entry.end)) seen.push(item);
  }
  return seen.sort((a,b)=>a.start-b.start).map(match=>match.name);
}

function sanitizePlan(raw) {
  if (!raw || !chatMetrics.has(raw.metric) || !chatPeriods.has(raw.period)) return null;
  return {metric:raw.metric,period:raw.period,
    terms:(Array.isArray(raw.terms)?raw.terms:[]).filter(term=>typeof term==="string").slice(0,2).map(term=>term.slice(0,180)),
    year:Number.isInteger(raw.year) && raw.year>=1970 && raw.year<=2100 ? raw.year : 0,
    month:Number.isInteger(raw.month) && raw.month>=1 && raw.month<=12 ? raw.month : 0,
    basis:raw.basis==="minutes"?"minutes":"plays",kind:["artist","track","genre"].includes(raw.kind)?raw.kind:"any",
    limit:Number.isInteger(raw.limit)?Math.min(20,Math.max(1,raw.limit)):5};
}

function chatRange(plan, reference=now()) {
  const thisYear=reference.getFullYear();
  const y=plan.year || thisYear;
  if (plan.period==="date") {
    const period=plan.month ? "month" : "year";
    const anchor=new Date(y,plan.month ? plan.month-1 : 0,1);
    return {span:spanFor(period,anchor),label:plan.month?longMonth.format(anchor):String(y),period,anchor};
  }
  if (plan.period==="chosen") return {span:spanFor(state.period,state.at),label:spanLabel(),period:state.period,anchor:state.at};
  const byPeriod={today:"day",yesterday:"day",week:"week",week_last:"week",month:"month",month_last:"month",year:"year",year_last:"year",all:"all"};
  let anchor=reference;
  const period=byPeriod[plan.period] || "all";
  if (plan.period==="yesterday" || plan.period.endsWith("_last")) anchor=daysLater(spanFor(period,reference)[0],-1);
  const span=spanFor(period,anchor);
  const label=period==="all"?"Todo o histórico":period==="month"?longMonth.format(anchor):period==="year"?String(anchor.getFullYear()):
    period==="week"?`${shortDate.format(span[0])} a ${shortDate.format(daysLater(span[1],-1))}`:fullDay.format(anchor);
  return {span,label,period,anchor};
}

function chatLookup(term, archive, kind) {
  const normalized=GiroAnalytics.norm(term);
  if (!normalized) return [];
  const searches={artist:["artists"],track:["tracks"],genre:["genres"],any:["artists","tracks","genres"]};
  const match=[];
  for (const category of searches[kind] || searches.any) {
    for (const item of archive.model[category]) {
      const names=[GiroAnalytics.norm(item.name)];
      if (category==="tracks" && item.sub) names.push(GiroAnalytics.norm(item.name+" "+item.sub));
      if (names.includes(normalized)) match.push({category,item,label:category==="tracks"?item.name+" · "+item.sub:item.name});
    }
    if (match.length && kind==="any") break;
  }
  return match;
}

function chatAnswer(plan, archive, question) {
  const period=chatRange(plan);
  const [start,end]=period.span;
  const data=period.period==="all"?archive.rows:archive.rows.filter(row=>row[0]>=+start && row[0]<+end);
  const denominator=plan.basis==="minutes"?data.reduce((n,row)=>n+row[1],0):data.length;
  const human=(amount)=>plan.basis==="minutes"?duration(amount,true):plural(amount,"reprodução","reproduções");
  const measured=(items)=>plan.basis==="minutes"?items.reduce((n,row)=>n+row[1],0):items.length;
  const noMatch=(term)=>({text:`Não encontrei “${term}” no seu histórico. Escreva o nome como aparece em Explorar.`,period:period.label});
  if (plan.metric==="unsupported") return {text:"Posso calcular coisas do seu histórico, como participação de um artista, minutos por horário, rankings, pulos e primeiras escutas. Pergunte, por exemplo, “qual foi meu top 5 de artistas no mês passado?”.",period:period.label};
  const lookup=plan.terms.map(term=>{
    const matches=chatLookup(term,archive,plan.kind);
    return matches.length || !plan.metric.startsWith("top") ? matches : chatLookup(term,archive,"any");
  });
  const multi=lookup.find(items=>items.length>1);
  if (multi) return {text:`Encontrei faixas com esse nome. Qual delas você quer?\n${multi.slice(0,4).map(x=>"• "+x.label).join("\n")}`,period:period.label};
  const invalid=lookup.findIndex(items=>items.length===0);
  const item=lookup[0] && lookup[0][0];
  const subject=item?item.label:"Você";
  const scope=item?data.filter(row=>matchesGroup(row,item.category,item.item.id)):data;
  if (invalid!==-1) return noMatch(plan.terms[invalid]);
  if (["share","first","last"].includes(plan.metric) && !item && plan.metric==="share") {
    return {text:"De qual artista, faixa ou gênero? Experimente “qual a porcentagem de streams de Billie Eilish?”.",period:period.label};
  }
  if (plan.metric==="share" && denominator===0) return {text:"Não há escuta registrada para calcular a participação nesse recorte.",period:period.label};
  if (plan.metric==="share") return {text:`${subject} representa ${pct(measured(scope),denominator)} do período. São ${human(measured(scope))} de um total de ${human(denominator)}.`,period:period.label};
  if (plan.metric==="streams") return {text:item?`${subject} teve ${plural(scope.length,"reprodução","reproduções")}.`:`Você registrou ${plural(scope.length,"reprodução","reproduções")}.`,period:period.label};
  if (plan.metric==="minutes") {
    const time=scope.reduce((n,row)=>n+row[1],0);
    return {text:item?`Você ouviu ${subject} por ${duration(time,true)} em ${plural(scope.length,"reprodução","reproduções")}.`:`Você acumulou ${duration(time,true)} em ${plural(scope.length,"reprodução","reproduções")}.`,period:period.label};
  }
  if (plan.metric.startsWith("top")) {
    const category={topArtists:"artists",topTracks:"tracks",topGenres:"genres"}[plan.metric];
    if (!category) return {text:"Escolha uma categoria de ranking.",period:period.label};
    const accum=makeModel(scope)[category], order=plan.basis==="minutes"?"ms":"count";
    const list=accum.slice().sort((a,b)=>b[order]-a[order] || b.count-a.count).slice(0,plan.limit);
    return {text:list.length ? list.map((entry,i)=>`${i+1}. ${entry.name}${entry.sub?" · "+entry.sub:""} — ${human(entry[order])}`).join("\n") : "Não há dados para esse ranking neste período.",period:period.label,
      links:list.slice(0,3).filter(()=>category!=="genres").map(entry=>({item:entry,kind:category}))};
  }
  if (plan.metric==="compare") {
    const other=lookup[1] && lookup[1][0];
    if (item && other) {
      const a=measured(scope);
      const b=measured(data.filter(row=>matchesGroup(row,other.category,other.item.id)));
      const lead=a===b?"Empate.":`${a>b?item.label:other.label} ficou à frente por ${human(Math.abs(a-b))}.`;
      return {text:`${item.label}: ${human(a)}.\n${other.label}: ${human(b)}.\n${lead}`,period:period.label};
    }
    if (period.period!=="all") {
      const [from,to]=spanFor(period.period,daysLater(start,-1));
      const previous=archive.rows.filter(row=>row[0]>=+from && row[0]<+to && (!item || matchesGroup(row,item.category,item.item.id)));
      const a=measured(scope), b=measured(previous);
      const verb=a===b?"O total ficou igual.":`Foram ${human(Math.abs(a-b))} a ${a>b?"mais":"menos"}.`;
      return {text:`Neste período: ${human(a)}.\nNo período anterior: ${human(b)}.\n${verb}`,period:period.label};
    }
    return {text:"Diga dois artistas ou indique um período. Por exemplo, “compare SZA e Beyoncé” ou “compare este mês com o anterior”.",period:period.label};
  }
  const stats=GiroAnalytics.summarize(scope,[+start,+end]);
  if (!stats.count) return {text:"Não há reproduções nesse recorte.",period:period.label};
  switch (plan.metric) {
    case "busyHour": {
      const unit=/\breproducoes\b|\bstreams\b/.test(GiroAnalytics.norm(question)) && plan.basis!=="minutes"?"count":"ms";
      const best=GiroAnalytics.most(stats.hours,unit);
      return {text:`Seu pico foi entre ${hourLabel(best.i)} e ${hourLabel((best.i+1)%24)}. Nesse horário, foram ${unit==="ms"?duration(best.ms,true):plural(best.count,"reprodução","reproduções")}.`,period:period.label};
    }
    case "first":
    case "last": {
      const at=plan.metric==="first"?stats.first:stats.last;
      const row=scope.find(r=>r[0]===at);
      return {text:`A ${plan.metric==="first"?"primeira":"última"} escuta registrada foi em ${fullDay.format(at)}, às ${clock.format(at)}. Tocou ${row[2]} · ${row[3]}.`,period:period.label};
    }
    case "activeDays": return {text:`Você ouviu música em ${plural(stats.days,"dia","dias")}.`,period:period.label};
    case "streak": return {text:`A maior sequência foi de ${plural(stats.streak,"dia seguido","dias seguidos")}.`,period:period.label};
    case "skipRate": {
      const flag=stats.flags[0];
      return {text:flag.measured ? `Você pulou ${count.format(flag.count)} de ${count.format(flag.measured)} reproduções com o indicador de pulo (${pct(flag.count,flag.measured)}).`
        : "Esse recorte não tem o indicador de pulo. Ele aparece em registros compatíveis do histórico estendido.",period:period.label};
    }
    default: return {text:"Tente perguntar por um artista, horário ou período.",period:period.label};
  }
}

function chatScreen() {
  chatReset();
  const example=isDemo()?"Billie Eilish":model && model.artists[0] ? model.artists[0].name : "um artista";
  const suggestions=[`Qual a porcentagem de streams de ${example}?`,"Em que horário tive mais minutos?","Qual meu top 5 de músicas?","Quantos minutos ouvi no mês passado?"];
  return welcome("Chat musical","Pergunte sobre suas próprias escutas.")+
    `<section class="chat-shell"><div class="chat-top"><span class="tile-icon">${icon("chat")}</span><div><h2>Conversa com o Giro</h2>
      <p>${aiEnabled?"Interpretação com IA · cálculos no aparelho":"Análise local do seu histórico"}</p></div>
      ${native ? button("Configurar IA","spark","chat:settings","secondary small") : ""}</div>
    <div class="chat-thread" role="log" aria-live="polite">${chatLog.length ? chatLog.map(entry=>{
      const links=(entry.links || []).map(item=>{
        const i=listActions.push({type:"group",item:item.item,kind:item.kind})-1;
        return button(item.item.name,"right","row","secondary small",i);
      }).join("");
      return `<div class="chat-message ${entry.role}"><small>${entry.role==="user"?"Você":"Giro"}</small><p>${esc(entry.text)}</p>
        ${entry.period ? `<span class="chat-scope">${esc(capital(entry.period))} · ${entry.cloud?"Consulta interpretada pela IA":"Cálculo local"}</span>`:""}
        ${links ? `<div class="actions chat-links">${links}</div>`:""}</div>`;
    }).join("") : `<div class="chat-welcome"><span class="tile-icon">${icon("spark")}</span><h3>O que sua música conta?</h3>
      <p>Pergunte por porcentagens, comparações, picos de escuta ou a primeira vez que ouviu uma faixa.</p></div>`}
      ${chatBusy ? loading("Analisando seu histórico…") : ""}</div>
    ${!chatLog.length ? `<div class="chat-prompts">${suggestions.map(s=>button(s,"arrow","chat:prompt","secondary small",s)).join("")}</div>` : ""}
    <form class="chat-compose" id="chat-compose"><input name="question" type="text" maxlength="450" required autocomplete="off" aria-label="Sua pergunta" placeholder="Pergunte sobre sua música…">
      <button class="button primary" type="submit" ${chatBusy?"disabled":""} aria-label="Enviar pergunta">${icon("arrow")}</button></form>
    </section>`;
}

function renderChatUpdate() {
  if (state.tab!=="chat" || entityView()) return;
  render();
  const thread=$(".chat-thread");
  if (thread) thread.scrollTop=thread.scrollHeight;
}

async function sendChat(question) {
  question=question.trim().slice(0,450);
  if (!question || chatBusy) return;
  chatReset();
  const token=revision;
  chatBusy=true;
  chatLog.push({role:"user",text:question});
  renderChatUpdate();
  try {
    const archive=await completeHistory();
    let plan=parseQuestion(question,archive);
    let cloud=false;
    let engineError="";
    if (aiEnabled && aiConfigured && native) {
      try {
        const remote=sanitizePlan(await call("aiPlan",{question}));
        if (remote && remote.metric!=="unsupported") {
          const candidate=chatAnswer(remote,archive,question);
          if (!candidate.text.startsWith("Não encontrei")) {
            plan=remote;
            cloud=true;
          }
        }
      } catch (error) { engineError=error.message; }
    }
    if (revision!==token) return;
    const answer=chatAnswer(plan,archive,question);
    if (engineError) answer.text+="\n\nIA indisponível. Usei o cálculo local. "+engineError;
    chatLog.push({role:"assistant",cloud,...answer});
  } catch (error) {
    if (revision===token) chatLog.push({role:"assistant",text:error.message});
  } finally {
    chatBusy=false;
    renderChatUpdate();
  }
}

async function chatAction(action,value) {
  if (action==="prompt") { await sendChat(value);return; }
  if (action==="settings") {
    aiConfigured=await call("aiStatus");
    modal("Interpretação com OpenAI",`<p class="dialog-copy">Ao ativar a IA, o Giro envia somente a pergunta à OpenAI para interpretá-la.
      Os arquivos importados e os cálculos permanecem no aparelho. O uso da chave pode gerar cobrança na sua conta de API.</p>
      <label class="field">Chave da API<input type="password" id="giro-ai-key" spellcheck="false" maxlength="450" autocomplete="off" placeholder="${aiConfigured?"Uma chave está salva":"Cole sua chave de API"}"></label>
      <label class="check-line"><input type="checkbox" id="giro-ai-enable" ${aiEnabled?"checked":""}> Usar IA para interpretar perguntas</label>`,
      (aiConfigured?button("Remover chave",null,"chat:remove","secondary small"):"")+button("Salvar","check","chat:save","primary small"));
  }
  if (action==="save") {
    const value=$("#giro-ai-key").value.trim();
    if (value) aiConfigured=await call("aiKey",{key:value});
    if ($("#giro-ai-enable").checked && !aiConfigured) throw new Error("Informe uma chave para ativar a interpretação com IA.");
    aiEnabled=aiConfigured && $("#giro-ai-enable").checked;
    if (aiEnabled) localStorage.setItem("giro-remote-chat","on");
    else localStorage.removeItem("giro-remote-chat");
    dialog.close();
    render();
    toast(aiEnabled?"Interpretação com IA ativada.":"Chat local ativado.");
  }
  if (action==="remove") {
    await call("aiKey",{key:""});
    aiConfigured=false;
    aiEnabled=false;
    localStorage.removeItem("giro-remote-chat");
    dialog.close();render();toast("Chave removida.");
  }
}
