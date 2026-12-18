'use strict';
// One self-contained document per project. The same byte stream is used by
// IndexedDB and .djstudio. PCM and the original files never pass through base64.
const StudioDocument=(()=>{
 const magic=0x444a5332,limit=32*1024*1024;
 const types={Int16Array,Float32Array,Uint8Array,Float64Array,Int32Array};
 function require(ok){if(!ok)throw Error('프로젝트가 손상되었거나 지원하지 않는 형식입니다.')}
 function encode(data){
   const list=[],chunks=[],known=new Map();
   const json=JSON.stringify(data,(k,a)=>{
     if(!ArrayBuffer.isView(a)&&!(a instanceof Blob))return a;
     if(!known.has(a)){
       const id=list.length;known.set(a,id);
       if(a instanceof Blob)list.push({type:'blob',size:a.size,mime:a.type,name:a.name,modified:a.lastModified});
       else{
         const type=a.constructor.name;require(Object.hasOwn(types,type));
         list.push({type,size:a.byteLength})
       }
       chunks.push(a)
     }
     return {__dj:known.get(a)}
   });
   const header=new TextEncoder().encode(JSON.stringify(list)+'\n'+json);
   if(header.length>limit)throw Error('프로젝트의 편집 정보가 32 MiB를 초과했습니다.');
   const h=new DataView(new ArrayBuffer(12));h.setUint32(0,magic);h.setUint32(4,header.length,true);h.setUint32(8,checksum(header),true);
   return new Blob([h,header,...chunks],{type:'application/octet-stream'})
 }
 function checksum(data){let h=2166136261;for(let i=0;i<data.length;i++)h=Math.imul(h^data[i],16777619);return h>>>0}
 async function decode(file){
   require(file instanceof Blob&&file.size>=16);
   const h=new DataView(await file.slice(0,12).arrayBuffer()),size=h.getUint32(4,true);
   require(h.getUint32(0)===magic&&size<=limit&&size+12<=file.size);
   const bytes=new Uint8Array(await file.slice(12,12+size).arrayBuffer());
   require(checksum(bytes)===h.getUint32(8,true));
   const text=new TextDecoder().decode(bytes),split=text.indexOf('\n'),list=JSON.parse(text.slice(0,split)),chunks=[];
   let offset=size+12,total=0;
   require(Array.isArray(list)&&list.length<=10000);
   for(const r of list){
     require(Number.isSafeInteger(r.size)&&r.size>=0&&offset+r.size<=file.size);
     if(r.type!=='blob')total+=r.size;
     require(total<=800*1024**2);offset+=r.size
   }
   require(offset===file.size);offset=size+12;
   for(const r of list){
     const chunk=file.slice(offset,offset+r.size,r.mime||'application/octet-stream');
     offset+=r.size;
     if(r.type==='blob')chunks.push(typeof r.name==='string'?new File([chunk],r.name,{type:r.mime,lastModified:r.modified}):chunk);
     else{
       require(Object.hasOwn(types,r.type)&&!(r.size%types[r.type].BYTES_PER_ELEMENT));
       chunks.push(new types[r.type](await chunk.arrayBuffer()))
     }
   }
   return JSON.parse(text.slice(split+1),(k,v)=>{
      require(!['__proto__','prototype','constructor'].includes(k));
      if(v&&typeof v==='object'&&Object.hasOwn(v,'__dj')){
        require(Number.isInteger(v.__dj)&&v.__dj>=0&&v.__dj<chunks.length);
        return chunks[v.__dj]
      }
      return v
   })
 }
 function convert(a,ratio){
    if(!a||ratio===1)return a;
    const b=new Int16Array(Math.round(a.length/2*ratio)*2);
    for(let j=0;j<b.length/2;j++){
      const x=j/ratio,k=Math.floor(x),f=x-k;
      for(let c=0;c<2;c++)b[2*j+c]=Math.round(a[k*2+c]*(1-f)+a[(k*2+2)%a.length+c]*f)
    }
    return b
 }
 function validateBindings(arr){
   if(arr==null)return Array(32).fill(null);
   require(Array.isArray(arr)&&arr.length===32);
   for(const a of arr)if(a!==null){
     require(a&&['hot','roll','jump','fx','deck'].includes(a.type));
     require(Number.isInteger(a.deck)&&a.deck>=-1&&a.deck<=3);
     require(Number.isInteger(a.key)&&a.key>=0&&a.key<=7);
     if(a.depth!=null)require(Number.isFinite(a.depth)&&a.depth>=0&&a.depth<=1)
   }
   return arr
 }
 function validate(s,sr){
   const num=(n,min,max)=>require(Number.isFinite(n)&&n>=min&&n<=max);
   const int=(n,min,max)=>{require(Number.isInteger(n));num(n,min,max)};
   const list=(a,l)=>require(Array.isArray(a)&&a.length===l);
   const name=n=>require(typeof n==='string'&&n.length<=1024);
   const sample=a=>require(a instanceof Int16Array&&a.length>0&&a.length%2===0);
   const bool=b=>require(typeof b==='boolean');
   const fxCheck=a=>{
     int(a.length,2,8);
     for(const f of a){int(f.type,1,10);num(f.wet,0,1);num(f.amount,0,1);num(f.beat,.0625,4);bool(f.enabled)}
   };
   require(s.format===120);name(s.name);require(s.name.trim()&&s.name.length<=80);list(s.decks,4);list(s.active,2);list(s.surfaces,2);
   require([0,2].includes(s.active[0])&&[1,3].includes(s.active[1]));int(s.side,0,1);int(s.route,0,4);
   num(s.phoneVol,0,1);num(s.phoneMix,0,1);num(s.zoom,.5,8);bool(s.muted);
   for(const t of s.library){
      name(t.name);name(t.key);
      if(t.demo)int(t.id,0,5);else require(t.file instanceof File);
      if(t.bpm!=null)num(t.bpm,1,2000)
   }
   for(const w of s.recordings){require(w.blob instanceof Blob&&w.blob.type==='audio/wav');num(w.duration,0,10000);name(w.name)}
   for(const p of s.surfaces){bool(p.show);int(p.bank,0,1);num(p.level,.1,1);num(p.roll,0,1)}
   for(const d of s.decks){
     if(d===null)continue;
     sample(d.pcm);int(d.track,0,s.library.length-1);num(d.sr,8000,192000);
     require(d.peaks instanceof Uint8Array);int(d.stride,1,999999);
     list(d.st,17);d.st.forEach(n=>num(n,-1e7,1e7));num(d.st[2],.1,4);
     list(d.hot,8);for(const n of d.hot)if(n!=null)num(n,0,1e6);
     num(d.bpm,1,2000);num(d.offset,-1e6,1e6);num(d.len,.0001,100000);num(d.semi,-12,12);int(d.bank,0,4);
     for(const v of [d.grid,d.slip,d.vinyl,d.rev,d.lock,d.rack])bool(v);
     int(d.fxPage,0,4);
     if(d.stems){
       const a=d.stems;list(a.parts,4);list(a.rows,4);
       int(a.start,0,d.pcm.length/2);name(a.method);
       for(const part of a.parts){sample(part);require(a.start+part.length/2<=d.pcm.length/2&&part.length===a.parts[0].length)}
       for(const row of a.rows)for(const v of [row.vol,row.filter,row.echo])num(v,-3,3)
     }
   }
   const r=s.remix;validateBindings(r.bindings);list(r.slots,32);int(r.bank,0,1);int(r.kit,0,1);int(r.source,0,3);int(r.selected,0,15);int(r.tab,0,2);
   int(r.edit,0,3);int(r.follow,-1,3);int(s.live.follow,-1,4);
   for(const p of r.slots){
     name(p.name);if(p.pcm){sample(p.pcm);num(p.sr,8000,192000)}
     num(p.from,0,1);num(p.to,0,1);require(p.from<p.to);
     for(const x of [p.gain,p.pan,p.mode,p.pitch,p.sync,p.choke])num(x,-1000,1000)
   }
   list(r.rhythm.patterns,4);for(const a of r.rhythm.patterns){list(a,128);for(const n of a)num(n,0,255)}
   list(r.rhythm.volume,8);for(const n of [...r.rhythm.volume,r.rhythm.tempo,r.rhythm.swing,r.rhythm.mask,r.rhythm.samples,r.rhythm.drum])num(n,-100,1000);
   const mix=s.mixer;list(mix.slots,8);int(mix.slot,0,7);int(mix.panel,0,5);int(mix.page,0,2);
   const configFields=(object,keys)=>{require(Object.keys(object).length===keys.length);for(const k of keys)require(Object.hasOwn(object,k))};
   for(const scene of [mix.scene,...mix.slots.filter(Boolean)]){
     name(scene.name);num(scene.masterVol,0,1.3);num(scene.mixVal,0,1);list(scene.channels,4);list(scene.config.strips,10);list(scene.config.master,16);
     for(const ch of scene.channels){
       fxCheck(ch.fx);
       configFields(ch.values,Object.keys(defaults()));configFields(ch.ch,Object.keys(newChannel(0)));
       for(const k of Object.keys(ch.values)){require(Object.hasOwn(defaults(),k));num(ch.values[k],0,1)}
       for(const v of Object.values(ch.ch))require(typeof v==='boolean'||Number.isFinite(v))
     }
     for(const c of scene.config.strips){list(c,15);for(const v of c)num(v,-1000,10000)}
     for(const n of scene.config.master)num(n,-10000,10000);
     configFields(scene.bus,Object.keys(busDefaults()));
     for(const v of Object.values(scene.bus))require(typeof v==='boolean'||Number.isFinite(v))
   }
   num(s.arrange.scale,.01,1000);num(s.arrange.cursor,0,600);int(s.arrange.activeRow,0,15);num(s.arrange.panelWidth,0,2000);
   if(s.piano){MidiKit.check(s.piano.score);num(s.piano.step,0,16);num(s.piano.qAmount,0,100)}
   let st=s.station,c=st.config;
   int(st.sr,8000,192000);num(c.bpm,40,240);int(c.selected,0,7);list(c.tracks,8);list(st.tracks,8);
   require(['wav','station'].includes(c.mode)&&[0,1,2,4,8,16,32].includes(c.bars));
   bool(c.match);bool(c.quant);bool(c.mini);
   for(const p of c.tracks){
     name(p.name);int(p.mask,1,2046);require(p.mask===1||!(p.mask&1));
     num(p.level,0,1.25);num(p.pan,-1,1);num(p.wet,0,1);bool(p.mute);bool(p.solo);bool(p.reverse);
     require([.5,1,2].includes(p.speed)&&['off','drive','echo','filter'].includes(p.fx))
   }
   const ratio=sr/st.sr;
   let total=0;
   for(const t of st.tracks)if(t.data){
      for(const a of [t.data,t.old,t.redo])if(a){sample(a);require(a.length<=st.sr*193*2);total+=a.byteLength}
      num(t.pos,0,t.data.length/2);if(t.offset!=null)num(t.offset,0,st.sr*193);int(t.created,0,1e9)
   }
   if(total*ratio>240*1024**2)throw Error('이 기기의 샘플레이트에서 루프가 240 MiB를 초과합니다.');
   for(const t of st.tracks)if(t.data&&ratio!==1){
      for(const k of ['data','old','redo'])t[k]=convert(t[k],ratio);
      if(t.offset)t.offset*=ratio;
      t.pos=Math.round(t.pos*ratio)%(t.data.length/2)
   }
   if(st.clock!=null){num(st.clock,0,1e15);st.clock=Math.round(st.clock*ratio)}
   st.sr=sr;
   return s
 }
 return {encode,decode,validate,validateBindings}
})();


// Manual persistence only. No last-opened key, timestamp index or unload save.
const Projects=(()=>{
 const demos=library.map(x=>({...x}));
 let name='나의 첫 세트',savedAs='',db,working=false;
 const dataKey='projects';
 async function store(action,key,value){
   if(!globalThis.indexedDB)throw Error('기기 저장을 지원하지 않습니다. 파일 내보내기를 이용하세요.');
   if(!db)db=await new Promise((resolve,reject)=>{
     const req=indexedDB.open('dj-studio-documents',1);
     req.onupgradeneeded=()=>req.result.createObjectStore(dataKey);
     req.onerror=()=>reject(Error('기기 저장소를 열 수 없습니다. .djstudio 파일을 사용하세요.'));
     req.onsuccess=()=>resolve(req.result)
   });
   return new Promise((resolve,reject)=>{
     const tx=db.transaction(dataKey,['put','delete'].includes(action)?'readwrite':'readonly'),s=tx.objectStore(dataKey);
     const request=action==='put'?s.put(value,key):action==='get'?s.get(key):action==='delete'?s.delete(key):s.getAllKeys();
     tx.oncomplete=()=>resolve(request.result);
     tx.onabort=tx.onerror=()=>reject(Error('기기 저장 공간을 확인하거나 .djstudio 파일로 내보내세요.'))
   })
 }
 function title(n){
    name=n.trim().slice(0,80)||'이름 없는 프로젝트';
    txt($('#projectCaption'),name);document.title=name+' · DJ Studio Pro v1.21';
    if($('#projectName'))$('#projectName').value=name
 }
 function assertReady(){
    if(recording||recordPending||Station.busy||Arrange.busy||Piano.busy||Live.busy||Remix.busy||Desk.busy||decks.some(d=>d.loading||d.track&&!d.ready))
      throw Error('진행 중인 녹음, 음원 처리 또는 불러오기를 마친 후 다시 시도하세요.')
 }
 async function capture(){
    await wake();if(!node)throw Error('오디오 엔진이 준비되지 않았습니다.');
    assertReady();
    const station=await Station.snapshot();
    const media=[];
    for(const d of decks){
       if(!d.track){media.push(null);continue}
       const {peaks,stride,bpm,sr,offset,grid,slip,vinyl,rev,len,bank,hot,lock,semi,stems,rack,fxPage}=d;
       const pcm=await Remix.getAudio(d,0,Math.round(d.duration*sr));
       media.push({track:library.indexOf(d.track),pcm,peaks,stride,bpm,sr,offset,grid,slip,vinyl,rev,len,bank,hot,lock,semi,stems,rack,fxPage,st:Array.from(d.st)})
    }
    const s={format:120,name,library,decks:media,active,side:deckFocus,zoom,view,phoneVol,phoneMix,muted,route,
       surfaces:PerformancePads.snapshot(),mixer:Desk.saved(),remix:Remix.saved(),live:Live.saved(),arrange:Arrange.saved(),
       piano:Piano.saved(),station,recordings:history.map(({name,blob,duration})=>({name,blob,duration}))};
    StudioDocument.validate(s,audio.sampleRate);return StudioDocument.encode(s)
 }
 async function prepare(file){
    if(!file)throw Error('프로젝트 파일을 찾을 수 없습니다.');
    await wake();if(!node)throw Error('오디오 엔진을 시작할 수 없습니다.');
    const s=StudioDocument.validate(await StudioDocument.decode(file),audio.sampleRate);
    s.arrange.song=await SongTools.parse(s.arrange.file);
    s.live.data=await Live.parseProject(s.live.file);
    let bytes=0;
    for(const d of s.decks)if(d){bytes+=d.pcm.byteLength;for(const p of d.stems?.parts||[])bytes+=p.byteLength}
    for(const [i,p] of s.remix.slots.entries())bytes+=Remix.prepareSlot(i,p).pcm.byteLength;
    s.live.data.x.cells.forEach((c,i)=>{bytes+=LiveKit.pack(c,i).data?.byteLength||0});
    for(const [i,ch] of [...s.mixer.scene.channels,s.live.data].entries())for(const [j,f] of ch.fx.entries())
      if((i===4||j>=2)&&f.enabled&&f.type<=5)bytes+=196608*8;
    const mod=await WebAssembly.compile(Uint8Array.from(atob(DSP64),c=>c.charCodeAt(0)));
    const available=416*1024**2-Math.ceil(new WebAssembly.Instance(mod).exports.heap()/65536)*65536;
    if(bytes>available)throw Error('덱과 라이브 세트의 합계가 엔진 용량을 초과합니다.');
    return s
 }
 function resetDeck(d){
   const i=d.i,token=d.token+1;
   Object.assign(d,extra(i),{name:'빈 덱 '+lettr(i),values:defaults(),duration:0,track:null,token,ready:false,loading:false,
     bpm:120,offset:0,grid:true,slip:false,vinyl:true,rev:false,len:4,bank:0,clear:false,hot:Array(8).fill(null),
     st:[0,0,1,0,0,0,0,-1,0,0,0,0,0,1,0,0,0],view:null,refs:null,stems:null,hand:null,undo:null,next:null,peaks:null,sr:0});
   delete d.rollback
 }
 async function install(s,projectName){
    cancelPointers();Piano.closeProject();Desk.disconnect();
    for(const fn of midiHeld.values())fn?.();midiHeld.clear();
    await Remix.io({kind:'resetProject'});
    MasterTransport.receive({held:false,parked:false});
    demoLoad=false;zoom=s?.zoom||1;
    library=s?.library||demos.map(t=>({...t}));
    txt($('#count'),library.length);
    for(const t of history)URL.revokeObjectURL(t.url);
    history.length=0;
    for(const t of s?.recordings||[])history.push({...t,size:t.blob.size,url:URL.createObjectURL(t.blob)});
    txt($('#recCount'),history.length);
    for(const d of decks)resetDeck(d);
    PerformancePads.restore(s?.surfaces);
    const saved=s?.decks||[];
    for(const [i,item] of saved.entries())if(item){
       const {track,st,pcm,stems,...fields}=item,d=decks[i],t=library[track];
       const a=st.slice();for(const k of [1,8,11,12,14,15,16])a[k]=0;
       Object.assign(d,fields,{st:a,name:t.name,track:t,duration:pcm.length/(2*item.sr)});
       const params=[[2,st[2]],[10,+d.grid],[12,+d.slip],[13,+d.rev],[29,st[6]],[31,+d.lock],[32,2**(d.semi/12)],[44,st[9]],[1,st[0]]];
       if(st[3]&&!st[11])params.push([43,st[4],st[5]]);
       await Remix.io({kind:'track',id:i,pcm,sr:d.sr,bpm:d.bpm,offset:d.offset,params})
    }
    for(const [i,item] of saved.entries())if(item&&item.st[7]>=0)ctrl(i,45,item.st[7]);
    setupScope();active=s?.active.slice()||[0,1];choose(active[0]);choose(active[1]);switchView(s?.side||0);
    const out=s?.route||0,valid=channels>=[2,2,4,6,4][out];
    setRoute(valid?out:0);ctrl(0,52,phoneVol=s?.phoneVol??.5);ctrl(0,53,phoneMix=s?.phoneMix??0);
    muted=!s?.muted;$('#mute').click();
    Desk.restoreProject(s?.mixer);
    if(route)for(const [i,item] of saved.entries())if(item?.st[10])ctrl(i,19,1);
    await Remix.restoreProject(s?.remix,saved);
    await Live.restoreProject(s?.live);
    Arrange.restoreProject(s?.arrange,projectName);
    Piano.restoreProject(s?.piano);
    await Station.restore(s?.station);
    const next=s?.view||'Deck';if(!panelsOut.has(next))workspace(next);
    title(projectName);updateStatus();
    return valid
 }
 function tabs(){
   return `<nav class="prefsTabs"><button data-pref="project">프로젝트</button><button data-pref="record">마스터 녹음</button><button data-pref="audio">오디오 · 믹서</button></nav>
   <section data-prefs-pane="project" id="projectPane">
     <label class="prName">프로젝트 이름<input type="text" id="projectName" value="${sanitize(name)}" maxlength="80" autocomplete="off"></label>
     <div class="prActions"><button class="soft" id="projectNew">새 프로젝트</button><button class="soft ok" id="projectSave">프로젝트 저장</button><button class="soft" id="projectAs">다른 이름으로 저장</button></div>
     <div id="projectNewRow" class="prChoose" hidden><label><span></span><input type="text" id="projectNextName" maxlength="80"></label><button class="soft ok" id="projectConfirm">확인</button><button class="soft" id="projectCancel">취소</button></div>
     <p>덱, 라이브 루프, 루프 스테이션, 멀티트랙, 리믹스, 믹서와 녹음 파일을 함께 저장합니다. 변경한 작업은 직접 저장하세요.</p>
     <hr><h3>이 브라우저에 저장한 프로젝트</h3>
     <div class="prChoose"><select id="projectList" aria-label="기기에 저장한 프로젝트"></select><button class="soft" id="projectLoad">불러오기</button><button class="soft" id="projectRemove">삭제</button></div>
     <hr><h3>다른 기기에서 이어서 작업</h3>
     <div class="prActions prFiles"><button class="soft" id="projectExport">${icon('download')}파일 내보내기</button><button class="soft" id="projectImport">${icon('folder')}파일 불러오기</button></div>
     <input type="file" hidden id="projectFile">
     <p>원본 음원과 편집 정보를 담은 .djstudio 파일입니다. 브라우저의 사이트 데이터를 지우기 전에 파일로 백업하세요.</p>
     <div id="projectNote" role="status"></div>
   </section>
   <section data-prefs-pane="record" id="recordPane"><div class="lsSettings">${Station.settings()}</div>
     <p>일반 녹음은 루프를 포함한 마스터 출력을 스테레오 WAV로 기록합니다. 상단 ●을 다시 누르면 녹음 파일 목록이 열립니다.</p>
     <p>루프 스테이션 모드에서는 상단 ●이 선택한 트랙을 녹음합니다. DUB도 선택한 길이만큼 녹음합니다. 1마디 위에 32마디를 녹음하면 원래 소리가 32번 반복됩니다. 더 짧게 지정하면 해당 구간만 남습니다. 실행 취소로 이전 길이와 소리를 복원합니다.</p>
     <p>4/4박자 기준입니다. 길이에서 ‘첫 루프’를 선택하면 가장 먼저 완성한 루프의 길이를 따릅니다. 기준 루프가 없거나 ‘자유’를 선택했다면 직접 완료합니다(최대 192초). BPM은 새 녹음의 길이와 시작 시점을 정합니다. 기존 루프 속도는 트랙별로 바꾸세요.</p>
     <button class="soft ok" id="goStation">루프 스테이션 열기</button></section>`
 }
 function bind(page){
    const el=id=>$('#project'+id,content),feedback=(s,fail=false)=>{txt(el('Note'),s);el('Note').classList.toggle('warn',fail)};
    const show=key=>{
      for(const b of $$('[data-pref]',content))marked(b,key===b.dataset.pref);
      for(const a of $$('[data-prefs-pane]',content))a.hidden=a.dataset.prefsPane!==key
    };
    for(const b of $$('[data-pref]',content))b.onclick=()=>show(b.dataset.pref);
    show(page);Station.bindSettings($('#recordPane'));$('#goStation').onclick=()=>{dialog.close();workspace('Station')};
    const list=el('List'),value=()=>el('Name').value.trim()||'이름 없는 프로젝트';
    el('Name').onchange=()=>title(value());
    const refresh=async()=>{
      let keys=[];
      try{keys=await store('keys')}catch(e){if(list.isConnected)feedback(e.message,true)}
      if(!list.isConnected)return;
      list.replaceChildren();for(const k of keys)list.append(new Option(k,k));
      if(!keys.length)list.append(new Option('저장된 프로젝트 없음',''));
      if(keys.includes(savedAs))list.value=savedAs;
      el('Load').disabled=el('Remove').disabled=!keys.length
    };
    async function work(message,fn){
      if(working)return;
      working=true;
      const elements=$$('button,input,select',dialog).filter(b=>!b.disabled);
      elements.forEach(b=>b.disabled=true);feedback(message);
      try{await wake();if(!node)throw Error('오디오 엔진이 준비되지 않았습니다.');await fn()}
      catch(e){console.warn(e);feedback(e.message||'작업을 마칠 수 없습니다.',true)}
      finally{
        working=false;for(const b of elements)b.disabled=false;
        if(dialog.open&&list.isConnected)refresh()
      }
    }
    function done(){Arrange.markSaved();Live.markSaved()}
    function saveAs(n){
      work('프로젝트를 저장하고 있습니다…',async()=>{
        if((await store('keys')).includes(n)&&!confirm('‘'+n+'’에 저장한 내용을 현재 작업으로 덮어쓸까요?')){feedback('저장을 취소했습니다.');return}
        title(n);const doc=await capture();await store('put',n,doc);
        savedAs=n;done();el('NewRow').hidden=true;feedback('저장 완료 · '+n+' · '+(doc.size/1048576).toFixed(1)+' MiB')
      })
    }
    async function switchTo(file,n,local=false){
      assertReady();
      const data=file?await prepare(file):null,next=data?.name||n;
      if(!confirm('‘'+next+'’ 프로젝트를 '+(data?'불러올까요?':'만들까요?')+'\n모든 화면을 교체합니다. 저장하지 않은 변경 사항은 사라집니다.')){feedback('취소했습니다.');return}
      assertReady();
      const routed=await install(data,next);
      savedAs=local?n:'';
      dialog.close();toast((data?'불러오기 완료':'새 프로젝트')+' · '+next+(routed?'':' · 기본 스테레오로 연결'))
    }
    function ask(isNew){
      const row=el('NewRow'),field=el('NextName');row.hidden=false;
      txt($('span',row),isNew?'새 프로젝트 이름':'저장할 이름');field.value=isNew?'새 프로젝트':value()+' 복사본';
      field.focus();field.select();
      el('Confirm').onclick=()=>{
         const n=field.value.trim().slice(0,80);if(!n){field.focus();return}
         if(isNew)work('새 프로젝트 준비 중…',()=>switchTo(null,n));else saveAs(n)
      };
      field.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();el('Confirm').click()}}
    }
    el('Cancel').onclick=()=>el('NewRow').hidden=true;
    el('New').onclick=()=>ask(true);el('As').onclick=()=>ask(false);
    el('Save').onclick=()=>saveAs(value());
    el('Load').onclick=()=>work('프로젝트를 확인하고 있습니다…',async()=>{
      const file=await store('get',list.value);
      if(!file)throw Error('기기에 저장한 프로젝트가 없습니다.');
      await switchTo(file,list.value,true)
    });
    el('Remove').onclick=()=>{const n=list.value;if(n&&confirm('이 브라우저에 저장한 ‘'+n+'’을 삭제할까요?'))work('삭제 중…',async()=>{
      await store('delete',n);if(n===savedAs)savedAs='';feedback('기기 저장본을 삭제했습니다. 현재 작업은 열려 있습니다.')
    })};
    el('Export').onclick=()=>work('음원과 편집 정보를 묶고 있습니다…',async()=>{
       title(value());const file=await capture(),url=URL.createObjectURL(file);
       const a=dialog.ownerDocument.createElement('a');a.download=name.replace(/[\\/:*?"<>|]/g,'_')+'.djstudio';a.href=url;
       a.textContent=a.download;feedback('파일이 준비되었습니다. 다운로드가 시작되지 않으면 파일명을 누르세요. ');
       el('Note').append(a);a.click();setTimeout(()=>URL.revokeObjectURL(url),600000)
    });
    el('Import').onclick=()=>{el('File').value='';el('File').click()};
    el('File').onchange=e=>{const f=e.target.files[0];if(f)work('프로젝트 파일을 확인하고 있습니다…',()=>switchTo(f))};
    refresh()
 }
 title(name);$('#projectCaption').onclick=()=>openPrefs();
 dialog.addEventListener('cancel',e=>{if(working)e.preventDefault()});
 return {tabs,bind,get working(){return working}}
})();
