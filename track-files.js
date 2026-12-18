'use strict';
// Regions are time in seconds. MIDI is reconstructed at the project tempo and exported from time zero.
function makeTrackFiles(){
 const utf=s=>new TextEncoder().encode(s);
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 const clean=s=>String(s).replace(/[\\/:*?"<>|\x00-\x1f]/g,'_').trim().slice(0,72)||'Track';
 const tag=(t,i)=>String(i+1).padStart(2,'0')+'_'+clean(t.name);
 function regions(p,i){return p.clips.filter(c=>c.row===i).sort((a,b)=>a.t-b.t)}
 const active=p=>p.tracks.map((_,i)=>i).filter(i=>p.clips.some(c=>c.row===i));
 // Keep the actual source note and its cropped playback interval. Reverse reflects the entire interval.
 function visible(c,score,fn){
    const sec=60/score.bpm,lo=c.off,hi=lo+c.len*c.rate;
    for(const [t,d,n,v,ch] of score.notes){
       const a=Math.max(lo,t*sec),b=Math.min(hi,(t+d)*sec);
       if(b-a<1e-8)continue;
       const start=c.rev?(hi-b)/c.rate:(a-lo)/c.rate;
       fn(start,(b-a)/c.rate,n,v,score.patch===5?9:ch)
    }
 }
 function midi(p,i,bank){
    const track=p.tracks[i],clips=regions(p,i);
    if(track.kind!=='midi'||!clips.length)throw Error('음표가 있는 MIDI 트랙을 선택하세요.');
    const ppqn=960,programs=[4,33,48,25,80,0],events=[],notes=new Map();
    const us=Math.round(60000000/p.bpm),tick=t=>Math.round(t*1000000*ppqn/us);
    const put=(at,z,...bytes)=>events.push({at,z,bytes});
    const label=utf(clean(track.name)),first=bank.get(clips[0].src).score;
    const [top,unit]=(first.meter||'4/4').split('/').map(Number);
    put(0,0,255,3,...vl(label.length),...label);
    put(0,0,255,81,3,us>>16,(us>>8)&255,us&255);
    put(0,0,255,88,4,top,Math.log2(unit),unit===8&&top%3===0&&top>3?36:24,8);
    if(first.key!=null)put(0,0,255,89,2,first.key&255,+!!first.minor);
    let count=0;
    for(const c of clips){
       const s=bank.get(c.src)?.score;
       if(!s)throw Error('MIDI 원본을 찾을 수 없습니다.');
       const channels=new Set();
       visible(c,s,(x,d,pitch,vel,ch)=>{
          if(++count>500000)throw Error('트랙의 음표가 너무 많습니다. 리전을 나누어 내보내세요.');
          if(ch!==9&&!channels.has(ch)){put(tick(c.t),2,192+ch,programs[s.patch]);channels.add(ch)}
          const n=ch===9?pitch:clamp(pitch+Math.round(12*Math.log2(c.rate)),0,127);
          const start=tick(c.t+x),end=Math.max(start+1,tick(c.t+x+d)),key=n+128*ch;
          if(!notes.has(key))notes.set(key,[]);
          notes.get(key).push({start,end,n,ch,vel})
       })
    }
    for(const list of notes.values()){
       list.sort((a,b)=>a.start-b.start);
       let prev;
       for(const e of list){
          if(prev&&prev.start===e.start){prev.end=Math.max(prev.end,e.end);prev.vel=Math.max(prev.vel,e.vel);continue}
          if(prev)write(prev,Math.min(prev.end,e.start));
          prev=e
       }
       if(prev)write(prev,prev.end)
    }
    function write(e,end){put(e.start,3,144+e.ch,e.n,e.vel);put(end,1,128+e.ch,e.n,0)}
    function vl(x){const a=[x&127];while((x>>>=7))a.unshift((x&127)|128);return a}
    events.sort((a,b)=>a.at-b.at||a.z-b.z);
    put(Math.max(events.at(-1).at,tick(Math.max(...p.clips.map(c=>c.t+c.len)))),4,255,47,0);
    let last=0;const bytes=[];
    for(const {at,bytes:b} of events){bytes.push(...vl(at-last),...b);last=at}
    const size=bytes.length,h=Uint8Array.of(77,84,104,100,0,0,0,6,0,0,0,1,ppqn>>8,ppqn&255,77,84,114,107,size>>>24,size>>>16,size>>>8,size);
    const out=new Uint8Array(size+h.length);out.set(h);out.set(bytes,h.length);return out
 }
 function pcmHeader(frames,sr){
    const u=new Uint8Array(44),v=new DataView(u.buffer);
    u.set(utf('RIFF'));u.set(utf('WAVEfmt '),8);u.set(utf('data'),36);
    for(const [i,n] of [[4,36+frames*4],[16,16],[24,sr],[28,sr*4],[40,frames*4]])v.setUint32(i,n,true);
    for(const [i,n] of [[20,1],[22,2],[32,4],[34,16]])v.setUint16(i,n,true);
    return u
 }
 const table=Uint32Array.from({length:256},(_,x)=>{for(let k=0;k<8;k++)x=(x&1)?(x>>>1)^0xedb88320:x>>>1;return x>>>0});
 function file(name,zip){
    const pieces=[];let length=0,crc=-1;
    return {push(u){
        const bytes=new Uint8Array(u.buffer,u.byteOffset,u.byteLength);
        if(zip)for(let j=0;j<bytes.length;j++)crc=(crc>>>8)^table[(crc^bytes[j])&255];
        pieces.push(new Blob([bytes]));length+=bytes.length
    },finish(){return {name,length,crc:(~crc)>>>0,blob:new Blob(pieces,{type:name.endsWith('.mid')?'audio/midi':'audio/wav'})}}}
 }
 // Store uncompressed media. Chunks are immutable blobs, not a second whole-project byte array.
 function archive(files){
    let offset=0;const chunks=[],central=[];
    for(const {name,length,crc,blob} of files){
       const label=utf(name),header=(size,dir)=>{
          const a=new Uint8Array(size+label.length),v=new DataView(a.buffer),d=dir?2:0;
          v.setUint32(0,dir?0x02014b50:0x04034b50,true);
          if(dir){v.setUint16(4,20,true);v.setUint32(42,offset,true)}
          v.setUint16(4+d,20,true);v.setUint16(6+d,2048,true);v.setUint16(12+d,33,true);
          v.setUint32(14+d,crc,true);v.setUint32(18+d,length,true);v.setUint32(22+d,length,true);
          v.setUint16(26+d,label.length,true);a.set(label,size);return a
       };
       const h=header(30,false);chunks.push(h,blob);central.push(header(46,true));offset+=h.length+length
    }
    const end=new Uint8Array(22),v=new DataView(end.buffer);
    v.setUint32(0,0x06054b50,true);v.setUint16(8,files.length,true);v.setUint16(10,files.length,true);
    v.setUint32(12,central.reduce((n,c)=>n+c.length,0),true);v.setUint32(16,offset,true);
    return new Blob([...chunks,...central,end],{type:'application/zip'})
 }
 function render(p,bank,mode,row,rate=48000,progress=()=>{},selection=null){
    const batch=mode==='native'||mode==='stems',all=active(p).filter(i=>!selection||selection.includes(i));
    const projectName=clean(p.name)+(selection?'_Selected':'');
    const rows=batch?all:[mode==='mix'?-1:row];
    if(!all.length||!batch&&mode!=='mix'&&!all.includes(row))throw Error('비어 있지 않은 트랙을 선택하세요.');
    const files=[],frames=Math.round(rate*Math.max(...p.clips.map(c=>c.t+c.len)));
    for(const [j,i] of rows.entries()){
       const mix=i===-1,isMidi=!mix&&(mode==='midi'||mode==='native'&&p.tracks[i].kind==='midi');
       const name=(mix?projectName+'_Mix':tag(p.tracks[i],i))+(isMidi?'.mid':'.wav');
       const out=file(name,batch);
       progress(j/rows.length,name);
       if(isMidi){out.push(midi(p,i,bank));progress((j+1)/rows.length,name)}
       else{
          const tracks=p.tracks.map((t,k)=>mix&&(!selection||all.includes(k))?t:{...t,mute:false,solo:false});
          const clips=mix?p.clips.filter(c=>all.includes(c.row)):regions(p,i);
          const dsp=new SongDSP(rate);
          dsp.update({...p,tracks,clips,click:false,cycle:false},Array.from(new Set(clips.map(c=>bank.get(c.src)))));
          dsp.command('play');out.push(pcmHeader(frames,rate));
          const size=4096,l=new Float32Array(size),r=new Float32Array(size);
          for(let k=0;k<frames;){
             const end=Math.min(frames,k+rate*4),part=new Int16Array((end-k)*2);
             for(let idx=0;k<end;){
                const n=Math.min(size,end-k);
                if(dsp.pos<dsp.max){
                   dsp.block(l,r,n,false);
                   for(let z=0;z<n;z++){
                      part[idx+2*z]=Math.round(l[z]*32767);part[idx+2*z+1]=Math.round(r[z]*32767)
                   }
                }
                k+=n;idx+=2*n
             }
             out.push(part);progress((j+k/frames)/rows.length,name)
          }
       }
       files.push(out.finish())
    }
    return batch?{name:projectName+(mode==='native'?'_Tracks':'_Stems')+'.zip',blob:archive(files)}:{name:files[0].name,blob:files[0].blob}
 }
 return {render,active,visible,regions,midi,clean}
}
const TrackFiles=makeTrackFiles();
function trackFileWorker(){
 self.onmessage=({data:{project,media,mode,row,selection}})=>{
    try{
       const bank=new Map(media.map(m=>[m.id,m]));
       const result=makeTrackFiles().render(project,bank,mode,row,48000,(progress,label)=>self.postMessage({progress,label}),selection);
       self.postMessage(result)
    }catch(e){self.postMessage({error:e.message||'파일을 만들지 못했습니다. 기기의 여유 공간을 확인하세요.'})}
 }
}
