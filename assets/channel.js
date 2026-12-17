"use strict";

// The Android activity transfers one port to its top-level local document.
// Data (including track titles and chat replies) always travels as JSON.
const GiroChannel=(()=>{
  let port,sequence=0;
  const pending=new Map();
  const offline=()=>new Error("Não foi possível acessar o Android. Feche e reabra o Giro.");
  function connect(onEvent) {
    return new Promise((resolve,reject)=>{
      if(window.top!==window || window.location.origin!=="https://giro.local" || port) {
        reject(offline());
        return;
      }
      const timeout=setTimeout(()=>{
        window.removeEventListener("message",receive);
        reject(offline());
      },15000);
      function receive(event) {
        if(event.data!=="giro-v1" || event.ports?.length!==1 || port) return;
        // Android-originated messages have no source window. Reject external frames.
        if(event.source && event.source!==window) return;
        if(event.origin && event.origin!=="null" && event.origin!==window.location.origin) return;
        window.removeEventListener("message",receive);
        clearTimeout(timeout);
        port=event.ports[0];
        port.onmessage=message=>{
          let data;
          try { data=JSON.parse(message.data); } catch { return; }
          if(!Array.isArray(data)) return;
          const [kind,id,ok,value]=data;
          if(kind==="event" && data.length===3) { onEvent(id,ok);return; }
          if(kind!=="reply" || data.length!==4 || typeof ok!=="boolean") return;
          const task=pending.get(id);
          if(!task)return;
          pending.delete(id);
          clearTimeout(task.timer);
          if(ok) task.resolve(value);
          else task.reject(new Error(String(value)));
        };
        resolve();
      }
      window.addEventListener("message",receive);
    });
  }
  function request(action,data) {
    return new Promise((resolve,reject)=>{
      if(!port) return reject(offline());
      const id=String(++sequence);
      const message=JSON.stringify([id,action,data]);
      if(message.length>131072) return reject(new Error("A solicitação é grande demais."));
      port.postMessage(message);
      const timer=setTimeout(()=>{
        pending.delete(id);
        reject(new Error("O Android demorou para responder. Confira o estado da operação antes de repetir."));
      },180000);
      pending.set(id,{resolve,reject,timer});
    });
  }
  return {connect,request};
})();
