"use strict";
const Bonus=(()=>{
  const names={word:"Palavra musical",audio:"Em um segundo",album:"Disco ausente",pixel:"Capa pixelada",truth:"Verdade ou mentira"};
  const help={word:"Adivinhe um artista ou faixa em seis tentativas. Verde marca acerto, amarelo indica outra posição. Ignore espaços e acentos.",audio:"Selecione pelo menos dois arquivos de música do aparelho, com títulos diferentes. O jogo usa os nomes dos arquivos e toca um trecho local.",album:"Qual álbum falta na lista desse artista? A discografia considera os álbuns que você ouviu no período.",pixel:"A cada pista a capa ganha resolução. Tente adivinhar antes da última.",truth:"Confira se a afirmação sobre suas reproduções no período é verdadeira."};
  const btn=(text,v,on=false)=>button(text,null,"bonus",(on?"primary":"secondary")+" small",v);
  const choice=a=>a[Math.floor(Math.random()*a.length)];
  const fold=s=>cleanSearch(s).toUpperCase().replace(/[^A-Z0-9]/g,"");
  let game,source,context;
  function menu(){
    return '<section class="game-group"><h2>Desafios de ouvido e memória</h2><div class="game-modes">'+Object.keys(names).map((k,i)=>
      '<article class="game-mode"><span class="tile-icon">'+icon(["grid","music","disc","search","spark"][i])+'</span><h3>'+names[k]+'</h3><p>'+help[k]+'</p>'+btn("Escolher modo","setup/"+k)+'</article>').join("")+'</div></section>';
  }
  function stop(){if(source){source.stop();source=null;}}
  function show(body){modal(names[game.kind],'<div class="bonus-box">'+body+'</div>');}
  function warn(text){
    const msg=$(".bonus-box .warning")||document.createElement("p");
    msg.className="warning";msg.setAttribute("role","alert");msg.textContent=text;
    $(".bonus-box").append(msg);
  }
  function setup(k,l=1){
    stop();
    game={kind:k,level:l,choices:[2,4,5,6][l],tries:[],step:0};
    const rules={word:["4 a 5 letras","5 a 7 letras","7 a 9 letras","10 a 14 letras"][l],
      audio:[3,1,.75,.4][l]+" s de áudio",album:"Até "+game.choices+" opções",pixel:"Resolução inicial de "+[16,10,6,3][l]+" pixels",
      truth:"Desvio de até "+[100,50,20,5][l]+"% nos números falsos, mínimo de 1."};
    show("<p>"+help[k]+'</p><div class="difficulty-picks">'+Object.entries(GiroGames.difficulties).map(([v,d],i)=>
      '<button data-act="bonus" data-v="level/'+i+'" class="chip '+(i===l?"active":"")+'" aria-pressed="'+(i===l)+'"><span>'+d.name+'</span></button>').join("")+'</div><small>'+rules[k]+'</small>'+
      (k==="album" && native ? '<label class="field">Usar discografia do MusicBrainz<select id="bonus-catalog"><option value="">Só meu histórico</option>'+model.artists.slice(0,60).map((x,i)=>'<option value="'+i+'">'+esc(x.name)+'</option>').join("")+'</select></label>':"")+
      (k==="audio"?'<input id="audio-files" type="file" multiple accept="audio/*">':"")+btn("Iniciar partida","start",true));
  }
  function finish(win){
    if(game.done)return;
    stop();game.done=true;
    const round={type:"bonus-"+game.kind,mode:"mixed",id:Date.now().toString(36),correct:win?1:0};
    finishGame(round,1);
    show('<h3>'+(win?"Acertou!":"Quase!")+' · +'+round.result.earned+' XP</h3><p>'+esc(game.solution)+'</p>'+btn("Jogar de novo","again",true));
    render();
  }
  function options(title,all,right){
    game.answers=GiroGames.shuffle([right,...GiroGames.shuffle(all.filter(x=>x!==right)).slice(0,game.choices-1)]);
    game.right=right;
    show(title+game.answers.map((x,i)=>btn(x,"answer/"+i)).join(""));
  }
  function word(){
    const letters=game.secret,attempts=game.tries.map(guess=>{
      const remaining=letters.split("").map((c,i)=>guess[i]===c?"":c);
      return '<div class="guess-line">'+guess.split("").map((c,i)=>{
        let status="absent";
        if(c===letters[i])status="hit";
        else if(remaining.includes(c)){remaining[remaining.indexOf(c)]="";status="near";}
        return '<b class="'+status+'">'+c+'</b>';
      }).join("")+'</div>';
    }).join("");
    show('<h3>'+game.type+" · "+letters.length+" letras · "+(6-game.tries.length)+' chances</h3><small>Verde no lugar certo · Amarelo fora de posição</small>'+attempts+
      '<label class="field">Seu palpite<input autocomplete="off" maxlength="60" id="word-guess"></label>'+btn("Confirmar","guess",true));
    const field=$("#word-guess");field.focus();field.onkeydown=e=>{if(e.key==="Enter")run("guess");};
  }
  function pixel(){
    const size=[16,10,6,3][game.level]*2**game.step;
    options('<canvas width="'+size+'" height="'+size+'" aria-label="Capa com '+size+' pixels"></canvas>'+(game.step<4?btn("Mais resolução","reveal"):""),game.albums,game.solution);
    const canvas=$(".bonus-box canvas");canvas.getContext("2d").drawImage(game.image,0,0,size,size);
  }
  function listen(){
    stop();
    context.resume();
    source=context.createBufferSource();source.buffer=game.buffer;source.connect(context.destination);
    source.start(0,game.offset,[3,1,.75,.4][game.level]);
  }
  async function start(){
    const g=game,l=g.level;
    if(g.kind==="audio"){
      const files=new Map([...$("#audio-files").files].map(f=>[f.name.replace(/\.[^.]+$/,""),f]));
      if(files.size<2)return warn("Escolha pelo menos duas músicas diferentes.");
      const name=choice([...files.keys()]),file=files.get(name);
      if(file.size>40*1024*1024)return warn("Escolha músicas de até 40 MB.");
      context ||= new AudioContext();await context.resume();
      show("Preparando trecho…");
      g.buffer=await context.decodeAudioData(await file.arrayBuffer());
      if(game!==g||!dialog.open)return;
      g.solution=name;g.offset=Math.max(0,(g.buffer.duration-3)*Math.random());
      options(btn("Ouvir trecho","play",true),[...files.keys()],name);
      listen();return;
    }
    if(g.kind==="word"){
      const [a,b]=[[4,5],[5,7],[7,9],[10,14]][l];
      const pool=[...model.artists,...model.tracks].filter(t=>fold(t.name).length>=a&&fold(t.name).length<=b);
      if(!pool.length)return warn("Tente outro nível ou um período maior.");
      const item=choice(pool);g.solution=item.name;g.secret=fold(item.name);g.type=item.sub?"Faixa":"Artista";return word();
    }
    if(g.kind==="album"){
      const catalog=$("#bonus-catalog")?.value;
      if(catalog){
        const item=model.artists[Number(catalog)];
        show("Consultando álbuns de "+esc(item.name)+"…");
        const {albums=[]}=await call("discography",{artist:item.name,title:item.entry[2],album:item.entry[4]});
        if(game!==g||!dialog.open)return;
        const unique=[...new Map(albums.map(a=>[key(a.name),a])).values()].sort((a,b)=>a.date.localeCompare(b.date));
        if(unique.length<3)return show("O catálogo precisa de três discos com datas."+btn("Voltar","again"));
        const i=1+Math.floor(Math.random()*(unique.length-2));
        const missing=unique[i],left=unique[i-1],right=unique[i+1];
        g.solution=missing.name+" · "+missing.date.slice(0,4);
        const choices=unique.filter(a=>a!==left&&a!==right).map(a=>a.name);
        for(const x of model.albums)if(x.sub!==item.name&&!unique.some(a=>key(a.name)===key(x.name))&&!choices.includes(x.name))choices.push(x.name);
        if(choices.length<2)return show("Faltam alternativas para este artista."+btn("Voltar","again"));
        return options("<h3>"+esc(item.name)+"</h3><p>"+esc(left.name)+" → ? → "+esc(right.name)+"</p><small>Ordem de lançamento · MusicBrainz</small>",choices,missing.name);
      }
      const groups=new Map();
      for(const x of model.albums){if(!groups.has(x.sub))groups.set(x.sub,[]);groups.get(x.sub).push(x.name);}
      const artist=choice([...groups.keys()].filter(k=>groups.get(k).length>=2));
      if(!artist)return warn("Escolha um período com dois discos do mesmo artista.");
      const own=groups.get(artist),missing=choice(own);
      const other=[...new Set(model.albums.map(x=>x.name).filter(x=>!own.some(t=>key(t)===key(x))))];
      if(!other.length)return warn("Inclua também álbuns de outro artista.");
      g.solution=artist+" · "+missing;
      return options("<h3>"+esc(artist)+"</h3><p>"+esc(own.filter(x=>x!==missing).join(" · "))+" · ?</p>",other,missing);
    }
    if(g.kind==="pixel"){
      show("Procurando capas…");
      const q=(await coverQuestions(model.albums,()=>g===game&&dialog.open,g.choices))[0];
      if(!dialog.open||g!==game)return;
      if(!q)return show("Sem capas suficientes. Ative a busca de imagens ou amplie o período.");
      g.albums=q.options.map(x=>x.name);g.solution=q.album.name;
      g.image=new Image();g.image.src=artUrl(q.art.photo);await g.image.decode();
      if(g===game&&dialog.open)pixel();return;
    }
    const item=choice([...model.artists.slice(0,30),...model.tracks.slice(0,40),...model.albums.slice(0,30)]);
    if(!item)return warn("Selecione um período com música.");
    const correct=Math.random()<.5,delta=Math.max(1,Math.round(item.count*[1,.5,.2,.05][l]*Math.random()));
    const label=(model.artists.includes(item)?"Artista":model.tracks.includes(item)?"Faixa":"Álbum")+" · "+item.name+(item.sub?" · "+item.sub:""),n=correct?item.count:item.count+delta;
    g.solution=label+" — "+plural(item.count,"reprodução","reproduções");
    options("<p>"+esc(label)+" teve "+plural(n,"reprodução","reproduções")+" neste período.</p>",["Verdade","Mentira"],correct?"Verdade":"Mentira");
  }
  async function run(v){
    const [action,arg]=v.split("/");
    try{
      if(action==="setup"){
        const level=Number(localStorage.getItem("giro-bonus-"+arg)??1);
        return setup(arg,[0,1,2,3].includes(level)?level:1);
      }
      if(action==="level"){localStorage.setItem("giro-bonus-"+game.kind,arg);return setup(game.kind,+arg);}
      if(action==="start")return await start();
      if(action==="again")return setup(game.kind,game.level);
      if(action==="answer")return finish(game.answers[arg]===game.right);
      if(action==="play")return listen();
      if(action==="reveal"){game.step++;return pixel();}
      if(action==="guess"){
        const guess=fold($("#word-guess").value);
        if(guess.length!==game.secret.length)return warn("Digite "+game.secret.length+" letras.");
        game.tries.push(guess);
        if(guess===game.secret||game.tries.length===6)return finish(guess===game.secret);
        word();
      }
    }catch(e){if(dialog.open)show("Não foi possível carregar a partida. Confira os arquivos ou tente outro período."+btn("Voltar","again"));}
  }
  document.addEventListener("close",e=>{if(e.target.id==="dialog"){stop();game=null;}},true);
  return {run,menu};
})();
