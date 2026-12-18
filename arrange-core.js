'use strict';
// Non-destructive arrangement. Only metadata is copied into history.
const SongTools=(()=>{
 const maxTime=600,maxRows=16,maxClips=512,maxBytes=144*1024**2;
 let num=0;
 const uid=()=>Date.now().toString(36)+'-'+(++num).toString(36);
 const row=(name,color=0)=>({name,color:color%8,gain:1,pan:0,mute:false,solo:false,auto:[]});
 const empty=(name='새 프로젝트')=>({name,bpm:120,snap:1,volume:.82,cycle:false,click:false,a:0,b:8,tracks:[row('Audio 01')],clips:[]});
 const media=(name,pcm,sr)=>({id:uid(),name:name.slice(0,72),pcm,sr});
 const duration=m=>m.pcm.length/(2*m.sr);
 const clip=(m,r,t)=>({id:uid(),name:m.name,src:m.id,row:r,t,off:0,len:duration(m),rev:false,rate:1,amp:1,fi:0,fo:0});
 const end=p=>p.clips.reduce((n,c)=>Math.max(n,c.t+c.len),0);
 const copy=p=>JSON.parse(JSON.stringify(p));
 const bytes=bank=>Array.from(new Set([...bank.values()].flatMap(m=>m.dry?[m.pcm,m.dry]:[m.pcm]))).reduce((n,a)=>n+a.byteLength,0);
 const sources=(p,bank)=>Array.from(new Set(p.clips.map(c=>c.src)),id=>bank.get(id));
 const conflict=(p,c)=>p.clips.some(x=>x.row===c.row&&x.id!==c.id&&x.t<c.t+c.len-.00001&&x.t+x.len>c.t+.00001);
 // A MIDI region always has its rendered stereo PCM alongside the note data.
 // Freezing detaches the score from the editable source. The PCM is immutable and shared for undo.
 const mediaKind=m=>m?.frozenScore?'frozen':m?.score?'midi':'audio';
 function identify(p,bank){
   const original=p.tracks.length;
   for(let i=0;i<original;i++){
      const t=p.tracks[i],list=p.clips.filter(c=>c.row===i);
      if(t.kind&&t.kind!=='mixed')continue;
      const types=[...new Set(list.map(c=>mediaKind(bank.get(c.src))))];
      t.kind=types[0]||'audio';
      if(types.length<2)continue;
      if(p.tracks.length+types.length-1>maxRows){t.kind='mixed';continue}
      for(const kind of types.slice(1)){
        const j=p.tracks.length;
        p.tracks.push({...copy(t),kind,name:t.name.slice(0,80)+' · '+(kind==='midi'?'MIDI':'오디오')});
        for(const c of list)if(mediaKind(bank.get(c.src))===kind)c.row=j
      }
   }
   return p
 }
 function freeze(p,bank,index){
    const t=p.tracks[index],clips=p.clips.filter(c=>c.row===index);
    if(!clips.length||!['midi','frozen'].includes(t?.kind))throw Error('연주가 있는 MIDI 트랙을 선택하세요.');
    const toAudio=t.kind==='midi',map=new Map();
    for(const c of clips){
       const src=bank.get(c.src);
       if(mediaKind(src)!==t.kind)throw Error('리전의 원본 형식이 다릅니다.');
       if(!map.has(src.id)){
         const {score,frozenScore,...audio}=src;
         if(!toAudio&&audio.dry){audio.pcm=audio.dry;delete audio.fx;delete audio.dry}
         const next={...audio,id:uid(),...(toAudio?{frozenScore:score}:{score:frozenScore})};
         bank.set(next.id,next);map.set(src.id,next.id)
       }
       c.src=map.get(src.id)
    }
    t.kind=toAudio?'frozen':'midi';
    return clips[0]
 }
 function liveScore(c,bpm){
    const s=MidiKit.empty(bpm);s.name=c.name.slice(0,70);s.bars=Math.max(1,Math.ceil(c.beats/4));s.patch=[0,1,0,3,4][c.voice]||0;
    s.notes=c.notes.filter(n=>n[0]<c.beats).map(([x,len,n,v])=>[x,Math.min(len,c.beats-x),Math.min(127,Math.max(0,Math.round(n+(c.transpose||0)))),Math.min(127,Math.max(1,Math.round(v*127))),0]);
    return MidiKit.check(s)
 }
 function midiMedia(score){
    MidiKit.check(score);
    const sr=24000,s=new PianoSynth(sr);
    s.command({op:'data',score});s.command({op:'play'});
    if(s.end*4>maxBytes||s.end>maxTime*sr)throw Error('MIDI 길이가 10분을 초과합니다.');
    const pcm=new Int16Array(2*s.end),l=new Float32Array(1024),r=new Float32Array(1024);
    for(let a=0;a<s.end;a+=1024){
       const n=Math.min(s.end-a,1024);s.block(l,r,n);
       for(let j=0;j<n;j++){
          const fade=Math.min(1,(s.end-a-j)/192);
          pcm[2*(a+j)]=Math.round(l[j]*32767*fade);pcm[2*(a+j)+1]=Math.round(r[j]*32767*fade)
       }
    }
    return {...media(score.name,pcm,sr),score}
 }
 function crop(c,first,last){
    const x={...c};x.t+=first;x.len=last-first;x.off=Math.max(0,x.off+c.rate*(c.rev?c.len-last:first));
    x.fi=Math.min(x.len,Math.max(0,c.fi-Math.max(0,first)));x.fo=Math.min(x.len,Math.max(0,c.fo-Math.max(0,c.len-last)));
    return x
 }
 function split(p,id,t){
    const c=p.clips.find(x=>x.id===id);
    if(!c||t<c.t+.01||t>c.t+c.len-.01)throw Error('분할할 클립 안으로 재생선을 옮기세요.');
    const second={...crop(c,t-c.t,c.len),id:uid()};
    Object.assign(c,crop(c,0,t-c.t));p.clips.push(second);return second
 }
 function copies(p,id,n=1){
    let c=p.clips.find(x=>x.id===id);if(!c)throw Error('클립을 먼저 선택하세요.');
    for(let k=0;k<n;k++){
       c={...c,t:c.t+c.len,id:uid()};
       if(conflict(p,c))throw Error('오른쪽에 다른 클립이 있습니다. 빈 공간으로 이동하거나 빈 트랙에 복사하세요.');
       p.clips.push(c)
    }
    return c
 }
 function tempo(p,bpm,rescale){
    if(rescale){
       const f=p.bpm/bpm;
       for(const c of p.clips){c.t*=f;c.len*=f;c.rate/=f;c.fi*=f;c.fo*=f}
       for(const t of p.tracks)for(const pt of t.auto)pt[0]*=f;
       p.a*=f;p.b*=f;
    }
    p.bpm=bpm
 }
 function check(p,bank){
   const valid=(v,msg='프로젝트 형식 또는 설정 범위를 확인하세요.')=>{if(!v)throw Error(msg)};
   const number=(v,a,b)=>Number.isFinite(v)&&v>=a-1e-7&&v<=b+1e-7;
   const word=v=>typeof v==='string'&&v.length>0&&v.length<=110;
   valid(p&&word(p.name)&&number(p.bpm,40,240)&&number(p.volume,0,1.25)&&[0,.25,.5,1,2,4].includes(p.snap));
   valid(typeof p.cycle==='boolean'&&typeof p.click==='boolean'&&number(p.a,0,maxTime)&&number(p.b,p.a+.02,maxTime),'반복 구간의 시작과 끝을 확인하세요.');
   valid(Array.isArray(p.tracks)&&p.tracks.length>=1&&p.tracks.length<=maxRows,'최대 16개 트랙을 사용할 수 있습니다.');
   valid(Array.isArray(p.clips)&&p.clips.length<=maxClips,'최대 512개 클립을 사용할 수 있습니다.');
   for(const t of p.tracks){
     valid(t.kind===undefined||['audio','midi','frozen','mixed'].includes(t.kind),'트랙 형식을 확인하세요.');
     valid(word(t.name)&&Number.isInteger(t.color)&&number(t.color,0,7)&&number(t.gain,0,1.5)&&number(t.pan,-1,1));
     valid(typeof t.mute==='boolean'&&typeof t.solo==='boolean'&&Array.isArray(t.auto)&&t.auto.length<=512);
     let past=-1;
     for(const pt of t.auto){
        valid(Array.isArray(pt)&&number(pt[0],0,maxTime)&&pt[0]-past>.0001&&number(pt[1],0,1.5));
        past=pt[0]
     }
   }
   const ids=new Set();
   for(const c of p.clips){
     const m=bank.get(c.src);
     valid(m&&word(c.id)&&word(c.name)&&!ids.has(c.id)&&Number.isInteger(c.row)&&number(c.row,0,p.tracks.length-1));ids.add(c.id);
     const kind=p.tracks[c.row].kind;
     valid(!kind||kind==='mixed'||kind===mediaKind(m),'다른 형식의 트랙으로 옮길 수 없습니다. 같은 형식의 트랙을 선택하세요.');
     valid(number(c.t,0,maxTime)&&number(c.len,.01,maxTime)&&number(c.t+c.len,0,maxTime),'클립 길이는 최소 0.01초, 프로젝트는 최대 10분입니다.');
     valid(number(c.rate,.25,4)&&number(c.off,0,duration(m))&&c.off+c.len*c.rate<=duration(m)+.00001,'원본 구간 또는 속도 범위(0.25~4배)를 확인하세요.');
     valid(number(c.amp,0,2)&&number(c.fi,0,c.len)&&number(c.fo,0,c.len)&&typeof c.rev==='boolean');
     valid(!conflict(p,c),'같은 트랙의 다른 클립과 겹칩니다. 빈 곳이나 다른 트랙으로 이동하세요.')
   }
   const used=sources(p,bank);
   valid(used.reduce((n,m)=>n+m.pcm.byteLength+(m.dry?.byteLength||0),0)<=maxBytes,'프로젝트 음원은 스테레오 PCM 기준 144 MiB까지입니다.');
   for(const m of used)if(m.fx||m.dry){
     valid(!m.score&&m.dry instanceof Int16Array&&m.dry.length===m.pcm.length&&RegionAudio.valid(m.fx),'오디오 리전의 원본 또는 타이밍 정보를 확인하세요.')
   }
   let events=0;
   for(const m of used)if(m.score||m.frozenScore){
     valid(!(m.score&&m.frozenScore));
     const s=MidiKit.check(m.score||m.frozenScore);events+=s.notes.length
   }
   valid(events<=48000,'프로젝트에 포함된 MIDI 원본은 합계 48,000음까지 사용할 수 있습니다.');
   for(const m of used)valid(word(m.name)&&word(m.id)&&m.pcm instanceof Int16Array&&m.pcm.length>0&&m.pcm.length%2===0&&number(m.sr,8000,192000));
 }
 function pack(project,bank){
   check(project,bank);
   const list=sources(project,bank),info=list.map(m=>({id:m.id,name:m.name,sr:m.sr,n:m.pcm.length,...(m.fx?{fx:m.fx}:{}),...(m.score?{score:m.score}:m.frozenScore?{frozenScore:m.frozenScore}:{})}));
   const json=new TextEncoder().encode(JSON.stringify({version:1,project,info}));
   if(json.length>4194304)throw Error('프로젝트의 MIDI 정보가 너무 많습니다.');
   const h=new DataView(new ArrayBuffer(8));h.setUint32(0,0x444a4131);h.setUint32(4,json.length,true);
   return new Blob([h,json,...list.flatMap(m=>m.dry?[m.pcm,m.dry]:[m.pcm])],{type:'application/octet-stream'})
 }
 async function parse(file){
   const invalid=()=>{throw Error('정상적인 .djmix 프로젝트 파일을 선택하세요.')};
   if(!file||file.size<12||file.size>maxBytes+4194312)invalid();
   const h=new DataView(await file.slice(0,8).arrayBuffer()),size=h.getUint32(4,true);
   if(h.getUint32(0)!==0x444a4131||size>4194304)invalid();
   let at=8+size,o;
   try{o=JSON.parse(await file.slice(8,at).text())}catch{invalid()}
   if(o.version!==1||!Array.isArray(o.info)||o.info.length>maxClips)invalid();
   const bank=new Map();
   for(const {id,name,sr,n,score,frozenScore,fx} of o.info){
     if(!Number.isInteger(n)||n<2||n%2||at+n*2>file.size||bank.has(id))invalid();
     bank.set(id,{id,name,sr,...(score?{score:MidiKit.check(score)}:frozenScore?{frozenScore:MidiKit.check(frozenScore)}:{}),pcm:new Int16Array(await file.slice(at,at+n*2).arrayBuffer())});
     at+=n*2;
     if(fx){
       if(at+n*2>file.size||!RegionAudio.valid(fx)||score)invalid();
       Object.assign(bank.get(id),{fx,dry:new Int16Array(await file.slice(at,at+n*2).arrayBuffer())});
       at+=n*2
     }
   }
   if(at!==file.size)invalid();
   check(o.project,bank);if(sources(o.project,bank).length!==bank.size)invalid();
   return {p:o.project,bank}
 }
 // Render isolated Live Loops clips with the same synth and transport as the stage.
 function renderer(bpm){
    const sr=24000,mod=new WebAssembly.Module(Uint8Array.from(atob(DSP64),c=>c.charCodeAt(0)));
    const e=new EngineBridge(mod,sr,m=>{if(m.error)throw Error(m.error)});
    const x=e.e,cmd=(c,i=0,a=0,b=0)=>x.liveEvent(c,i,a,b);
    x.eventDJ(0,51,1,0);cmd(8,0,1);cmd(5,0,bpm,0);
    const block=512;
    return c=>{
       cmd(3);x.render(2048);x.render(2048);
       e.loadClips({clips:[LiveKit.pack(c,0)]});
       const frames=Math.round(c.beats*60/bpm*sr),pcm=new Int16Array(2*frames);
       cmd(0);
       for(let i=0;i<frames;i+=block){
          const len=Math.min(block,frames-i);x.render(len);
          for(let k=0;k<len;k++)for(let s=0;s<2;s++)pcm[2*(i+k)+s]=Math.round(32767*e.views[s][k]);
       }
       return media(c.name,pcm,sr)
    }
 }
 function demo(editable=false){
   const p=empty('Harbor Lights'),bank=new Map(),kit=LiveKit.demo(Remix.synth);
   const toPCM=renderer(p.bpm);
   p.tracks=['Kick','Rim & Clap','Hi-Hat','Bass','Electric Keys','Pluck','Lead'].map((n,i)=>row(n,[0,1,2,3,4,5,6][i]));
   p.tracks[2].gain=.8;p.tracks[2].pan=-.2;p.tracks[4].pan=.1;p.tracks[5].pan=-.21;
   p.tracks[6].auto=[[7.98,.55],[10,1],[14,1],[16,.35]];
   function use(m,r,places){
     bank.set(m.id,m);
     for(const t of places)p.clips.push(clip(m,r,t))
   }
   const add=(r,col,places)=>{
      const cell=kit.cells[8*r+col];
      const m=editable&&cell.notes?midiMedia(liveScore(cell,p.bpm)):toPCM(cell);
      use(m,r,places)
   };
   add(0,0,[0,2]);add(0,1,[4,6]);add(0,3,[8,10,12]);add(0,6,[14]);
   add(1,1,[4,6]);add(1,3,[8,10,12]);add(1,6,[14]);
   const hit=Remix.synth(6);use(media('Rim Deep',hit.pcm,hit.sr),1,[.5,1.5,2.5,3.5]);
   add(2,0,[0,2]);add(2,2,[4,6]);add(2,3,[8,10,12,14]);
   add(3,1,[0]);add(3,3,[8]);add(4,0,[0]);add(4,3,[8]);
   add(5,0,[0]);add(5,3,[8]);add(6,3,[8]);
   for(const c of p.clips){
      if(c.row===1&&c.t<4){c.amp=.48;c.len=Math.min(c.len,.48);c.fo=.025}
      if(c.row===3&&!c.t){c.t=4;c.off=4;c.len=4}
      if(c.row===5&&c.t===0){c.len=6;c.fo=1}
      if(c.t===8&&c.len===8)c.fo=.35
   }
   p.b=16;p.volume=.75;if(editable)identify(p,bank);
   check(p,bank);return {p,bank}
 }
 return {mediaKind,identify,freeze,liveScore,midiMedia,maxTime,maxRows,maxClips,maxBytes,uid,row,empty,media,duration,clip,end,copy,bytes,sources,conflict,crop,split,copies,tempo,check,pack,parse,renderer,demo}
})();
// Runs in a throwaway worker. Export is always the whole timeline, without the click track.
function mixWorker(){
 self.onmessage=({data:{project,bank,sr}})=>{
   const engine=new SongDSP(sr);
   engine.update({...project,cycle:false,click:false},bank);engine.command('play');
   const frames=engine.max,n=2048,l=new Float32Array(n),r=new Float32Array(n);
   const pcm=new Int16Array(2*frames);
   for(let i=0;i<frames;i+=n){
      const count=Math.min(n,frames-i);engine.block(l,r,count,false);
      for(let j=0;j<count;j++){
        pcm[2*(i+j)]=Math.round(l[j]*32767);pcm[2*(i+j)+1]=Math.round(r[j]*32767);
      }
      if(!(i%(n*64)))self.postMessage({progress:i/frames});
   }
   self.postMessage({pcm},[pcm.buffer])
 }
}

// Keep track identity stable when a row above it is removed, and through undo.
const TrackBatch=(()=>{
 const T=SongTools;
 function identify(p){
   const used=new Set();
   for(const t of p.tracks){
     if(typeof t.laneKey!=='string'||!t.laneKey||t.laneKey.length>80||used.has(t.laneKey))t.laneKey=T.uid();
     used.add(t.laneKey)
   }
 }
 const indexes=(p,checked)=>p.tracks.flatMap((t,i)=>checked.has(t.laneKey)?[i]:[]);
 function apply(p,indices,op,patch={}){
    const ids=[...new Set(indices)].sort((a,b)=>a-b),rows=new Set(ids);
    if(!ids.length||ids.some(i=>!p.tracks[i]))throw Error('체크한 트랙을 확인하세요.');
    const clips=p.clips.filter(c=>rows.has(c.row));
    switch(op){
      case 'adjust':{
        for(const i of ids){
          const t=p.tracks[i];
          for(const k of ['gain','pan','mute','solo','color'])if(patch[k]!=null)t[k]=patch[k];
          if(patch.delta)for(const pt of t.auto)pt[0]+=patch.delta
        }
        for(const c of clips){
          if(patch.delta)c.t+=patch.delta;
          for(const k of ['fi','fo'])if(patch[k]!=null)c[k]=Math.min(c.len,patch[k])
        }
        if(patch.delta&&ids.some(i=>p.tracks[i].auto.some(pt=>pt[0]<0||pt[0]>T.maxTime))||
           clips.some(c=>c.t<0||c.t+c.len>T.maxTime+.000001))throw Error('리전과 자동화 지점은 0초부터 10분 사이에 있어야 합니다.');
        break
      }
      case 'split':{
        const at=patch.at,cuts=clips.filter(c=>at>=c.t+.01&&at<=c.t+c.len-.01);
        if(!cuts.length)throw Error('재생선을 체크한 리전 안에 놓고 다시 시도하세요.');
        for(const c of cuts)T.split(p,c.id,at);
        break
      }
      case 'duplicate':
        if(p.tracks.length+ids.length>T.maxRows)throw Error('복제 후 트랙이 16개를 넘습니다.');
        for(const i of ids){
          const row=p.tracks.length,t=p.tracks[i];
          p.tracks.push({...T.copy(t),laneKey:T.uid(),name:t.name.slice(0,72)+' 복사'});
          for(const c of clips)if(c.row===i)p.clips.push({...T.copy(c),id:T.uid(),row})
        }
        break;
      case 'delete':{
        const mapping=new Map(),tracks=[];
        for(const [i,t] of p.tracks.entries())if(!rows.has(i)){mapping.set(i,tracks.length);tracks.push(t)}
        if(!tracks.length)tracks.push({...T.row('Audio 01'),kind:'audio',laneKey:T.uid()});
        p.tracks=tracks;p.clips=p.clips.filter(c=>!rows.has(c.row));
        for(const c of p.clips)c.row=mapping.get(c.row);
        break
      }
      default:throw Error('작업을 선택하세요.')
    }
 }
 return {identify,indexes,apply}
})();
