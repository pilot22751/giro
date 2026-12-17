const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const path=require("node:path");
const read=file=>fs.readFileSync(path.join(__dirname,"../assets",file),"utf8");
const app=read("app.js");
const helpers=["spanFor","inputDate","makeModel","duration"].map(name=>{
  const from=app.indexOf("function "+name+"(");
  assert.ok(from>=0);
  return app.slice(from,app.indexOf("\n}",from)+2);
});
const ctx=vm.createContext({giroPortraits:{}});
vm.runInContext([
  app.slice(app.indexOf("const dateFormat"),app.indexOf("const apkUrl")),
  ...helpers,read("analytics.js"),read("insights.js"),read("studio.js")
].join("\n"),ctx);
const {analysisWindows,raceList,makeModel}=ctx;
const stamp=(...args)=>+new Date(...args);
const times=span=>Array.from(span,Number);

test("a partial archive uses the exact last play in both local-time windows",()=>{
  const at=new Date(2026,11,16,17,45,35,45);
  for(const [period,start,prior] of [["day",16,15],["week",14,7]]) {
    const {before,after,partial}=analysisWindows(period,at,+at);
    assert.equal(partial,true);
    assert.deepEqual(times(after),[stamp(2026,11,start),+at+1]);
    assert.deepEqual(times(before),[stamp(2026,11,prior),stamp(2026,11,16-start+prior,17,45,35,46)]);
  }
  const {before,after}=analysisWindows("month",at,+at);
  assert.deepEqual(times(before),[stamp(2026,10,1),stamp(2026,10,16,17,45,35,46)]);
  assert.deepEqual(times(after),[stamp(2026,11,1),+at+1]);
});

test("historical calendar months remain whole, crossing New Year",()=>{
  const {before,after,partial}=analysisWindows("month",new Date(2026,0,2),stamp(2026,2,2));
  assert.equal(partial,false);
  assert.deepEqual(times(before),[stamp(2025,11,1),stamp(2026,0,1)]);
  assert.deepEqual(times(after),[stamp(2026,0,1),stamp(2026,1,1)]);
  assert.equal(analysisWindows("month",new Date(2026,3,1),stamp(2026,2,2)),null);
});

test("March after February only compares shared days for an incomplete month",()=>{
  for (const [year,end] of [[2024,30],[2025,29]]) {
    const at=new Date(year,2,31,12);
    const {clipped,before,after}=analysisWindows("month",at,+at);
    assert.equal(clipped,true);
    assert.deepEqual(times(before),[stamp(year,1,1),stamp(year,2,1)]);
    assert.deepEqual(times(after),[stamp(year,2,1),stamp(year,2,end)]);
  }
});

test("all history compares two 28-day windows ending on the most recent archive day",()=>{
  const at=new Date(2026,3,12,18);
  const {before,after}=analysisWindows("all",new Date(2026,10,1),+at);
  assert.deepEqual(times(after),[stamp(2026,3,13-28),+at+1]);
  assert.deepEqual(times(before),[stamp(2026,3,13-56),stamp(2026,3,12-28,18)+1]);
});

test("tied ranks, entries, exits and moves keep different artists with the same track name separate",()=>{
  const play=(name,minutes=1,live=0)=>[stamp(2026,0,7),minutes*60000,"A música",name,"O álbum","","",0,"",live,minutes?0:2];
  const old=makeModel([play("A"),play("A"),play("B",9),play("C")]);
  const fresh=makeModel([play("B"),play("B",1,1),play("A",8),play("D",0,1)]);
  for (const kind of ["tracks","albums","artists"]) {
    const rows=raceList(old,fresh,kind,"count");
    assert.deepEqual(Array.from(rows,x=>[x.item?.rank,x.past?.rank,x.delta,x.category]),[
      [1,2,1,"up"],[2,1,-1,"down"],[2,undefined,0,"in"],[undefined,2,0,"out"]
    ]);
    const timed=raceList(old,fresh,kind,"ms");
    assert.deepEqual(Array.from(timed,x=>[(x.item||x.past).entry[3],x.category]),[
      ["A","up"],["B","down"],["C","out"]
    ]);
  }
});
