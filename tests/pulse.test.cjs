const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict"),test=require("node:test");
const source=name=>fs.readFileSync(__dirname+"/../assets/"+name+".js","utf8");
function example(){
  const c=vm.createContext({Intl,Date,document:{querySelector:()=>null},window:{},localStorage:{getItem:()=>null}});
  const app=source("app");
  vm.runInContext(source("analytics")+"\n"+source("pulse")+"\n"+app.slice(0,app.indexOf("const demoArtists"))+"\n"+
    app.slice(app.indexOf("function makeModel"),app.indexOf("\n}",app.indexOf("function makeModel"))+2)+
    '\nfunction chatRange(){return {span:[0,4102444800000],label:"Tudo"}}; this.make=makeModel;this.ui=Pulse;',c);
  return c;
}
const play=(month,artist)=>[+new Date(2025,month,5),120000,"Faixa "+artist,artist,"Disco","","Rock"];
test("Eras respeitam troca de líder e meses sem histórico",()=>{
 const {ui}=example();
 const eras=ui.phases([play(5,"B"),play(0,"A"),play(1,"A"),play(2,"B")]);
 assert.equal(eras.length,3);
 assert.equal(eras[0].dates,"2025-01 a 2025-02");
 assert.equal(eras[0].track.count,2);
});
test("Universo alternativo não modifica o histórico e usa o nome inteiro",()=>{
 const {ui,make}=example(),rows=[play(2,"Sol"),play(2,"Sol Maior"),play(3,"Sol Maior")],model=make(rows);
 const result=ui.ask("Como seria sem Sol Maior?",{rows,model},{});
 assert.equal(result.bars.length,1);assert.equal(result.bars[0][0],"Sol");assert.equal(model.total,3);
});
test("Gráficos classificam por minutos e escapam nomes",()=>{
 const {ui,make}=example(),rows=[play(2,"<nome>"),play(3,"B"),play(4,"B")];
 const result=ui.ask("Gráfico de minutos por artista",{rows,model:make(rows)},{});
 assert.equal(result.bars[0][1],4);
 assert.match(ui.chart(result.bars),/&lt;nome&gt;/);
});
