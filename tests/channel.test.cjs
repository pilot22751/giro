const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(__dirname+'/../assets/channel.js','utf8');

function host(origin='https://giro.local',frame=false) {
  let listener,serial=0;
  const sent=[],events=[],timers=new Map();
  const window={
    location:{origin},
    addEventListener(name,fn) { assert.equal(name,'message'); listener=fn; },
    removeEventListener(name,fn) { if (fn===listener) listener=null; }
  };
  window.top=frame?{}:window;
  const channel=vm.runInNewContext(source+'\nGiroChannel',{
    window,
    setTimeout(fn) { timers.set(++serial,fn);return serial; },
    clearTimeout(id) { timers.delete(id); }
  });
  const port={postMessage(text){ sent.push(JSON.parse(text)); }};
  return {
    sent,events,timers,connect:()=>channel.connect((...args)=>events.push(args)),
    send:channel.request,
    transfer:extra=>listener?.({data:'giro-v1',origin:'',source:null,ports:[port],...extra}),
    receive:data=>port.onmessage({data:JSON.stringify(data)})
  };
}

test('Only the main local document accepts a native channel', async()=>{
  await assert.rejects(host('https://example.org').connect());
  await assert.rejects(host(undefined,true).connect());
  const h=host(),ready=h.connect();
  h.transfer({origin:'https://example.org'});
  h.transfer({data:'unknown'});
  h.transfer({source:{}});
  h.transfer({ports:[]});
  await assert.rejects(h.send('info',{}));
  h.transfer();
  await ready;
  assert.equal(h.timers.size,0);
});

test('Replies stay data and match pending requests even out of order', async()=>{
  const h=host(),ready=h.connect();
  h.transfer();await ready;
  const first=h.send('info',{}),second=h.send('page',{from:1});
  assert.deepEqual(h.sent,[['1','info',{}],['2','page',{from:1}]]);
  h.receive(['reply','2','invalid',false]);
  h.receive(['reply','7',true,{}]);
  const title='Canção "A"\n<texto> & 🎶';
  h.receive(['reply','2',true,title]);
  h.receive(['reply','2',true,'duplicate']);
  h.receive(['event','importStart',true]);
  h.receive(['reply','1',false,'Arquivo inválido']);
  await assert.rejects(first,/Arquivo inválido/);
  assert.equal(await second,title);
  assert.deepEqual(h.events,[['importStart',true]]);
  assert.equal(h.timers.size,0);
});

test('Oversized requests never leave the app and expired replies are ignored',async()=>{
  const h=host(),ready=h.connect();
  h.transfer();await ready;
  await assert.rejects(h.send('shareText',{text:'a'.repeat(131072)}),/grande/);
  assert.equal(h.sent.length,0);
  const request=h.send('info',{});
  [...h.timers.values()][0]();
  await assert.rejects(request,/demorou/);
  h.receive(['reply',h.sent[0][0],true,{}]);
});
