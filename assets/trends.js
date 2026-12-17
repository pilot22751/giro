"use strict";

const trendCharts = new Map();
const trendSeen = new WeakSet();
const timelineDate = new Intl.DateTimeFormat("pt-BR",{day:"2-digit",month:"short",year:"2-digit"});
const chartColors=["var(--chart-plays)","var(--chart-minutes)","#c1d458","#4d9b82","#c5e5af","#697a70"];

function elapsedRange(data, range, reference=now()) {
  if (!data.length) return null;
  const first=state.period==="all" ? midnight(new Date(data[data.length-1][0])) : midnight(range[0]);
  const last=state.period==="all" ? midnight(new Date(data[0][0])) :
    new Date(Math.min(+midnight(reference),+daysLater(range[1],-1)));
  return +last>=+first ? [first,last] : null;
}

function chartTimeline(data, range, cumulative=false) {
  const active=elapsedRange(data,range);
  if (!active) return {points:[],days:0,step:1};
  const [first,last]=active;
  const utcDay=d=>Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/86400000;
  const days=utcDay(last)-utcDay(first)+1, step=Math.max(1,Math.ceil(days/450));
  const points=Array.from({length:Math.ceil(days/step)},(_,index)=>({
    start:daysLater(first,index*step),end:daysLater(first,Math.min(days-1,(index+1)*step-1)),count:0,ms:0
  }));
  for (const row of data) {
    const index=Math.floor((utcDay(new Date(row[0]))-utcDay(first))/step);
    if (points[index]) {
      points[index].count++;
      points[index].ms+=row[1];
    }
  }
  if (cumulative) for (let i=1;i<points.length;i++) {
    points[i].count+=points[i-1].count;
    points[i].ms+=points[i-1].ms;
  }
  return {points,days,step};
}

function timelineMarkup(id,chart,expanded=false) {
  const {points}=chart;
  trendCharts.set(id,chart);
  const last=points.length-1;
  return `<div class="timeline" data-timeline="${id}">
    <div class="timeline-legend"><span><i></i> Reproduções</span><span><i></i> Minutos</span></div>
    <canvas role="img" aria-label="${id.startsWith("total")?"Gráfico cumulativo":"Gráfico diário"} de reproduções e minutos"></canvas>
    <div class="timeline-dates"><span>${timelineDate.format(points[0].start)}</span><span>${timelineDate.format(points[last].end)}</span></div>
    <label class="timeline-pick"><input type="range" min="0" max="${last}" value="${last}" aria-label="Escolher ponto do gráfico" ${last===0?"disabled":""}>
    <output></output></label>
    ${expanded ? "" : button("Ampliar","bars","trend:expand","secondary small",id)}
    </div>`;
}

function plotTimeline(root) {
  const chart=trendCharts.get(root.dataset.timeline);
  if (!chart) return;
  const canvas=root.querySelector("canvas"), slider=root.querySelector("input");
  const density=Math.min(2,window.devicePixelRatio || 1);
  const w=canvas.clientWidth, h=canvas.clientHeight;
  if (!w || !h) return;
  if (canvas.width!==Math.round(w*density) || canvas.height!==Math.round(h*density)) {
    canvas.width=Math.round(w*density);
    canvas.height=Math.round(h*density);
  }
  const ctx=canvas.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(density,0,0,density,0,0);
  ctx.clearRect(0,0,w,h);
  const points=chart.points, selected=Number(slider.value);
  const theme=getComputedStyle(root);
  const margin=40, x=i=>points.length===1?w/2:margin+i*(w-margin-10)/(points.length-1);
  const high=Math.max(1,...points.map(p=>Math.max(p.count,Math.ceil(p.ms/60000))));
  // Three integer intervals prevent duplicate labels for a day with 1–2 listens.
  const scale=Math.pow(10,Math.max(0,Math.floor(Math.log10(high/3))));
  const ceiling=Math.ceil(high/(3*scale))*3*scale;
  const y=value=>h-12-value*(h-25)/ceiling;
  ctx.setLineDash([]);
  ctx.textAlign="right";
  ctx.font="11px system-ui";
  for (let i=0;i<=3;i++) {
    const tick=ceiling*i/3, at=y(tick);
    ctx.strokeStyle=theme.getPropertyValue("--outline").trim();
    ctx.lineWidth=1;
    ctx.beginPath();ctx.moveTo(margin,at);ctx.lineTo(w-9,at);ctx.stroke();
    ctx.fillStyle=theme.getPropertyValue("--sub").trim();ctx.fillText(count.format(Math.round(tick)),margin-5,at+3);
  }
  const draw=(color,amount,dashes)=>{
    const tone=theme.getPropertyValue(color).trim();
    ctx.setLineDash(dashes);
    ctx.strokeStyle=tone;ctx.lineWidth=2;ctx.lineJoin="round";ctx.beginPath();
    points.forEach((item,i)=>i===0?ctx.moveTo(x(i),y(amount(item))):ctx.lineTo(x(i),y(amount(item))));
    ctx.stroke();ctx.fillStyle=tone;ctx.beginPath();ctx.arc(x(selected),y(amount(points[selected])),4,0,Math.PI*2);ctx.fill();
  };
  draw("--chart-plays",point=>point.count,[]);
  draw("--chart-minutes",point=>point.ms/60000,[5,3]);
  const point=points[selected];
  root.querySelector("output").textContent=`${timelineDate.format(point.start)}${+point.start===+point.end?"":` a ${timelineDate.format(point.end)}`} · ${count.format(point.count)} rep. · ${duration(point.ms,true)}`;
}

function drawTimelines() {
  for (const root of document.querySelectorAll("[data-timeline]")) {
    plotTimeline(root);
    if (trendSeen.has(root)) continue;
    trendSeen.add(root);
    const canvas=root.querySelector("canvas");
    canvas.addEventListener("click",event=>{
      const slider=root.querySelector("input");
      const bounds=canvas.getBoundingClientRect();
      const pct=Math.min(1,Math.max(0,(event.clientX-bounds.left-40)/(bounds.width-50)));
      slider.value=Math.round(pct*Number(slider.max));
      plotTimeline(root);
    });
  }
}

function trendSection(data,range) {
  const daily=chartTimeline(data,range);
  if (!daily.points.length) return "";
  const playAverage=count.format(Math.round(model.total/daily.days));
  const minuteAverage=count.format(Math.round(model.ms/60000/daily.days));
  return studioPanel("Médias por dia","Todos os dias do recorte até hoje, inclusive os sem escuta.",
    `<div class="discovery-grid">${metricTile("Reproduções por dia",playAverage,"","accent")}${metricTile("Minutos por dia",minuteAverage,"","mint")}</div>`)
    +studioPanel("Escutas ao longo do tempo",daily.step===1?"Um ponto por dia.":"Escutas agrupadas em blocos de "+daily.step+" dias.",
      timelineMarkup("daily",daily))
    +studioPanel("Escutas acumuladas","Soma progressiva a partir do primeiro dia do recorte.",
      timelineMarkup("total",chartTimeline(data,range,true)))
    +genreBreakdown(model)+artistDonut(model);
}

function genreBreakdown(data) {
  if (!data.genres.length) return "";
  const top=data.genres[0].count;
  return studioPanel("Gêneros em destaque",`${data.genres[0].name} em ${count.format(top)} reproduções classificadas. Uma faixa pode ter mais de um gênero.`,
    `<div class="weekday-chart genre-bars">${data.genres.slice(0,8).map(genre=>`<div><span>${esc(genre.name)}</span>
      <i aria-hidden="true"><i style="width:${(100*genre.count/top).toFixed(2)}%"></i></i><strong>${count.format(genre.count)}</strong></div>`).join("")}</div>`);
}

function artistDonut(data) {
  if (!data.total) return "";
  const items=data.artists.slice(0,5);
  const remaining=data.total-items.reduce((sum,item)=>sum+item.count,0);
  if (remaining) items.push({name:"Outros artistas",count:remaining});
  let at=0;
  const sectors=items.map((item,i)=>{
    const start=at;
    at+=item.count/data.total*100;
    return `${chartColors[i]} ${start.toFixed(4)}% ${Math.min(at,100).toFixed(4)}%`;
  }).join(",");
  return studioPanel("Como suas escutas se distribuem","Participação dos artistas no total de reproduções.",
    `<div class="donut-layout">
      <div class="listening-donut" style="--donut:${sectors}" aria-hidden="true"><span><strong>${count.format(data.total)}</strong><small>escutas</small></span></div>
      <ul class="donut-legend">${items.map((item,i)=>`<li><i style="--swatch:${chartColors[i]}"></i><span>${esc(item.name)}</span>
        <strong>${pct(item.count,data.total)}</strong></li>`).join("")}</ul></div>`);
}

function trendAction(action,id) {
  if (action!=="expand" || !trendCharts.has(id)) return;
  modal(id==="daily"?"Escutas ao longo do tempo":"Escutas acumuladas",timelineMarkup(id+"-full",trendCharts.get(id),true));
  drawTimelines();
}

document.addEventListener("input",event=>{
  if (event.target.matches(".timeline input[type=range]")) plotTimeline(event.target.closest(".timeline"));
});
window.addEventListener("resize",drawTimelines);
