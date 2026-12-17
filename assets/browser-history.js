"use strict";

// The web version reads only JSON members, directly from the selected Blob.
// No archive paths are extracted to disk, and no bytes leave the browser.
const browserHistoryIO=(()=>{
  const MiB=1024*1024;
  const maxMember=64*MiB, maxExpanded=256*MiB;
  const crcTable=Uint32Array.from({length:256},(_,n)=>{
    for (let i=0;i<8;i++) n=(n>>>1)^((n&1)?0xedb88320:0);
    return n;
  });
  const invalid=()=>new Error("O ZIP está incompleto ou corrompido. Baixe o arquivo novamente");
  const tooLarge=()=>new Error("No navegador, use até 64 MiB por JSON e 256 MiB de JSON por ZIP. Para arquivos maiores, use o APK");
  const readView=async(blob,start,size)=>new DataView(await blob.slice(start,start+size).arrayBuffer());
  const u16=(v,i)=>v.getUint16(i,true);
  const u32=(v,i)=>v.getUint32(i,true);
  const filename=(v,i,len)=>new TextDecoder().decode(new Uint8Array(v.buffer,i,len));

  async function directory(file) {
    // EOCD can be followed by a ZIP comment of at most 65535 bytes.
    const start=Math.max(0,file.size-65557);
    const tail=await readView(file,start,file.size-start);
    let end=tail.byteLength-22;
    while (end>=0 && (u32(tail,end)!==0x06054b50 || end+22+u16(tail,end+20)!==tail.byteLength)) end--;
    if (end<0) throw invalid();
    const count=u16(tail,end+10), size=u32(tail,end+12), pos=u32(tail,end+16);
    if (u16(tail,end+4) || u16(tail,end+6) || count!==u16(tail,end+8) ||
        count===65535 || size===0xffffffff || pos===0xffffffff)
      throw new Error("Para ZIP64 ou arquivos divididos, selecione os JSON já extraídos");
    if (count>5000 || size>8*MiB) throw new Error("O ZIP tem entradas demais. Selecione apenas os JSON de histórico");
    if (pos+size>start+end) throw invalid();
    const dir=await readView(file,pos,size);
    const entries=[];
    let total=0, offset=0;
    for (let i=0;i<count;i++) {
      const p=offset;
      if (p+46>size || u32(dir,p)!==0x02014b50) throw invalid();
      const nameLength=u16(dir,p+28);
      offset+=46+nameLength+u16(dir,p+30)+u16(dir,p+32);
      if (offset>size) throw invalid();
      const name=filename(dir,p+46,nameLength);
      if (!/\.json$/i.test(name) || /^__MACOSX\//i.test(name)) continue;
      const flags=u16(dir,p+8), method=u16(dir,p+10), crc=u32(dir,p+16);
      const packed=u32(dir,p+20), length=u32(dir,p+24), header=u32(dir,p+42);
      if ((flags&1) || (method!==0 && method!==8))
        throw new Error("Use um ZIP sem senha com compressão padrão ou selecione os JSON extraídos");
      if (header+30+nameLength+packed>pos || (method===0 && packed!==length)) throw invalid();
      total+=length;
      if (length>maxMember || packed>maxMember+MiB || total>maxExpanded) throw tooLarge();
      entries.push({name,nameLength,header,method,flags,crc,packed,length,limit:pos});
    }
    if (!entries.length) throw new Error("Nenhum arquivo JSON encontrado no ZIP");
    return entries;
  }

  async function unpack(file,entry) {
    const {header,name,nameLength,method,flags,crc,packed,length,limit}=entry;
    const local=await readView(file,header,30+nameLength);
    const pos=header+30+nameLength+u16(local,28);
    if (u32(local,0)!==0x04034b50 || u16(local,6)!==flags || u16(local,8)!==method ||
        u16(local,26)!==nameLength || filename(local,30,nameLength)!==name || pos+packed>limit) throw invalid();
    if (!(flags&8) && (u32(local,14)!==crc || u32(local,18)!==packed || u32(local,22)!==length)) throw invalid();
    let stream=file.slice(pos,pos+packed).stream();
    if (method===8) {
      try { stream=stream.pipeThrough(new DecompressionStream("deflate-raw")); }
      catch { throw new Error("Atualize o navegador para abrir ZIP ou selecione os JSON extraídos"); }
    }
    const output=new Uint8Array(length), reader=stream.getReader();
    let written=0, sum=-1;
    try {
      while (true) {
        const {done,value}=await reader.read();
        if (done) break;
        if (written+value.byteLength>length) throw invalid();
        for (let i=0;i<value.length;i++) sum=crcTable[(sum^value[i])&255]^(sum>>>8);
        output.set(value,written);
        written+=value.byteLength;
      }
    } catch {
      await reader.cancel().catch(()=>{});
      throw invalid();
    }
    if (written!==length || ((sum^-1)>>>0)!==crc) throw invalid();
    return output;
  }

  const text=value=>typeof value==="string"?value.trim().slice(0,1500):"";
  const normalized=s=>s.normalize("NFC").toLowerCase();

  // Date.parse alone normalizes an invalid February 30 to a day in March.
  function spotifyTime(date) {
    const parts=/^(\d{4})-(\d\d)-(\d\d)T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-]\d\d:?\d\d)$/.exec(date);
    if (!parts) return NaN;
    const year=Number(parts[1]), month=Number(parts[2]), day=Number(parts[3]);
    if (!month || month>12 || !day || day>new Date(Date.UTC(year,month,0)).getUTCDate()) return NaN;
    return Date.parse(date);
  }

  function appendJson(bytes,rows,archive) {
    let list;
    try { list=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes)); }
    catch { throw new Error("O JSON está inválido ou incompleto"); }
    if (!Array.isArray(list)) {
      if (archive) return; // Spotify also includes unrelated account data.
      throw new Error("O JSON selecionado não contém uma lista de escutas");
    }
    for (const item of list) {
      if (!item || typeof item!=="object") continue;
      const title=text(item.master_metadata_track_name || item.trackName);
      const artist=text(item.master_metadata_album_artist_name || item.artistName);
      if (!title || !artist) continue;
      const precise=!!text(item.ts);
      const date=precise?text(item.ts):text(item.endTime).replace(" ","T")+":00Z";
      const time=spotifyTime(date), elapsed=item.ms_played ?? item.msPlayed;
      if (typeof elapsed!=="number" && !(typeof elapsed==="string" && /^\d+$/.test(elapsed))) continue;
      const ms=Number(elapsed);
      if (!Number.isFinite(time) || time<=0 || time>=4102444800000 || !Number.isInteger(ms) || ms<0 || ms>86400000) continue;
      let flags=0;
      for (const [field,mask] of [["skipped",1],["shuffle",4],["offline",16]]) {
        const value=item[field];
        if (value===true || value==="true") flags|=3*mask;
        else if (value===false || value==="false") flags|=mask;
      }
      const uri=text(item.spotify_track_uri);
      // 9 and 10 match Android's source and duration kind. 11 tracks legacy minute precision.
      rows.push([time,ms,title,artist,text(item.master_metadata_album_album_name || item.albumName),
        /^spotify:track:[a-zA-Z0-9]{22}$/.test(uri)?uri:"",text(item.genre),flags,text(item.reason_end),0,0,Number(precise)]);
    }
  }

  async function readFile(file) {
    // Stage the entire archive before merging. A damaged last member cannot leave a partial import.
    const rows=[];
    if (/\.json$/i.test(file.name)) {
      if (file.size>maxMember) throw tooLarge();
      appendJson(await file.arrayBuffer(),rows,false);
    } else if (/\.zip$/i.test(file.name)) {
      for (const entry of await directory(file)) appendJson(await unpack(file,entry),rows,true);
    } else throw new Error("Selecione um ZIP ou JSON do Spotify");
    return rows;
  }

  function merge(existing, incoming) {
    const rows=existing.slice(), buckets=new Map(), genres=new Map();
    const result={added:0,updated:0,duplicate:0};
    function index(row,i) {
      const minute=Math.floor(row[0]/60000);
      if (!buckets.has(minute)) buckets.set(minute,[]);
      buckets.get(minute).push(i);
      if (row[6]) genres.set(normalized(row[3]),row[6]);
    }
    rows.forEach(index);
    for (const row of incoming) {
      const candidates=buckets.get(Math.floor(row[0]/60000)) || [];
      const id=candidates.find(i=>{
        const prior=rows[i];
        if (prior[1]!==row[1] || (prior[11]===row[11] && prior[0]!==row[0])) return false;
        if (prior[5] && row[5]) return prior[5]===row[5];
        return normalized(prior[2])===normalized(row[2]) && normalized(prior[3])===normalized(row[3]);
      });
      if (id===undefined) {
        const genre=genres.get(normalized(row[3]));
        if (genre) row[6]=genre;
        index(row,rows.length);
        rows.push(row);
        result.added++;
        continue;
      }
      const prior=rows[id];
      const combined=prior.slice();
      if (!prior[11] && row[11]) {
        combined[0]=row[0];
        combined[11]=1;
      }
      for (const field of [4,5,6,8]) if (!prior[field]) combined[field]=row[field];
      for (const mask of [1,4,16]) if (!(prior[7]&mask)) combined[7]|=row[7]&(3*mask);
      if (combined.some((v,i)=>v!==prior[i])) {
        rows[id]=combined;
        result.updated++;
      } else result.duplicate++;
    }
    rows.sort((a,b)=>b[0]-a[0]);
    return {rows,result};
  }

  // Chunked records stay below IndexedDB's per-value limit. A single transaction
  // replaces all chunks, so quota errors preserve the last successfully saved copy.
  function storage(mode,work) {
    return new Promise((resolve,reject)=>{
      const request=indexedDB.open("giro-history",1);
      request.onupgradeneeded=()=>request.result.createObjectStore("plays");
      request.onerror=()=>reject(request.error);
      request.onsuccess=()=>{
        const db=request.result;
        let tx;
        try {
          tx=db.transaction("plays",mode);
          const result=work(tx.objectStore("plays"));
          tx.oncomplete=()=>resolve(result?.result);
          tx.onabort=()=>reject(tx.error);
        } catch (error) {
          tx?.abort();
          reject(error);
        } finally { db.close(); }
      };
    });
  }
  return {readFile,merge,storage};
})();

async function loadBrowserRows() {
  try {
    const chunks=await browserHistoryIO.storage("readonly",store=>store.getAll());
    const loaded=[];
    for (const chunk of chunks) loaded.push(...chunk);
    return loaded;
  } catch {
    libraryStatus="Não foi possível abrir o histórico local. Verifique o armazenamento do navegador.";
    return [];
  }
}

async function saveBrowserRows(rows) {
  try {
    await browserHistoryIO.storage("readwrite",store=>{
      store.clear();
      for (let i=0;i<rows.length;i+=1024) store.put(rows.slice(i,i+1024),i);
    });
  } catch { throw new Error("Não foi possível salvar o histórico. Libere espaço ou habilite o armazenamento do navegador"); }
}

async function clearBrowserRows() {
  try { await browserHistoryIO.storage("readwrite",store=>store.clear()); }
  catch { throw new Error("Não foi possível apagar o histórico salvo no navegador."); }
}

async function browserImport(files) {
  if (importBusy) return;
  importBusy=true;
  libraryStatus="";
  const incoming=[], failures=[];
  let result={added:0,updated:0,duplicate:0};
  try {
    if (state.tab==="library") render();
    for (const file of files) {
      try {
        const batch=await browserHistoryIO.readFile(file);
        for (const row of batch) incoming.push(row);
      } catch (error) { failures.push(error.message); }
    }
    if (incoming.length) {
      const merged=browserHistoryIO.merge(browserRows,incoming);
      result=merged.result;
      if (result.added || result.updated) {
        try { await saveBrowserRows(merged.rows); }
        catch { failures.push("Sem espaço ou acesso ao armazenamento. Novos dados disponíveis só nesta aba"); }
        browserRows=merged.rows;
      }
    }
  } finally { importBusy=false; }
  await importDone({...result,errors:failures.length,error:[...new Set(failures)].join(" · ")});
}

if (typeof module!=="undefined" && module.exports) module.exports=browserHistoryIO;
