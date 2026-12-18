'use strict';
// node dev/tests/production116.cjs [output_directory]   Node 22+
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const text=f=>fs.readFileSync(path.resolve(__dirname,'../..',f+'.js'),'utf8');
const u=text('remix'),clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const {synth}=new Function('clamp',u.slice(u.indexOf('function synth('),u.indexOf('const sample='))+';return {synth}')(clamp);
const {T,F,M,mod,EngineBridge,SongDSP,trackFileWorker,makeTrackFiles}=new Function('Remix',
 ['engine','live-kit','midi-kit','arrange-core','track-files'].map(text).join('\n')+
 '\nreturn {T:SongTools,F:TrackFiles,M:MidiKit,mod:new WebAssembly.Module(Uint8Array.from(atob(DSP64),c=>c.charCodeAt(0))),EngineBridge,SongDSP,trackFileWorker,makeTrackFiles}')({synth});
function exportInWorker(project,bank,mode,row){
 const data={project,media:[...bank.values()],mode,row},msgs=[];
 const self={postMessage:r=>msgs.push(r)};
 new Function('self',SongDSP.toString()+'\n'+makeTrackFiles.toString()+'\n('+trackFileWorker.toString()+')()')(self);
 self.onmessage({data});
 const result=msgs.pop();assert(!result.error,result.error);assert(msgs.at(-1).progress===1);
 return result
}
function wavCheck(bytes,dur){
 assert.equal(bytes.toString('ascii',0,4),'RIFF');
 assert.equal(bytes.readUint32LE(4)+8,bytes.length);assert.equal(bytes.readUint16LE(22),2);
 assert.equal(bytes.readUint32LE(24),48000);assert.equal(bytes.readUint16LE(34),16);
 assert.equal(bytes.length-44,Math.round(dur*48000)*4);
 assert(bytes.subarray(44).some(x=>x))
}
const audio=async blob=>Buffer.from(await blob.arrayBuffer());
async function tracks(){
 const {p,bank}=T.demo(true);
 const modes=p.tracks.map(t=>t.kind);
 console.log('Demo',modes,T.end(p));
 assert.deepEqual(modes,['audio','audio','audio','midi','midi','midi','midi']);
 assert.throws(()=>F.midi(p,0,bank));const dur=T.end(p);
 const file=async(name,bytes)=>{if(process.argv[2])fs.writeFileSync(path.resolve(process.argv[2],name),bytes)};
 for(const i of F.active(p)){
   const wav=await audio(exportInWorker(p,bank,'wav',i).blob);wavCheck(wav,dur);
   if(i===4)await file('Keys.wav',wav);
   if(i<3)continue;
   const smf=exportInWorker(p,bank,'midi',i),raw=await smf.blob.arrayBuffer();
   const parsed=M.parse(raw).score;assert(parsed.notes.length>0);
   if(i===4)await file('Keys.mid',Buffer.from(raw));
   if(i===6){
     assert(wav.subarray(44,44+8*48000*4).every(x=>!x));
     assert(parsed.notes.every(n=>n[0]>=16))
   }
 }
 for(const mode of ['mix','native','stems']){
   const result=exportInWorker(p,bank,mode),b=await audio(result.blob);
   if(mode==='mix')wavCheck(b,dur);else {assert.equal(b.readUInt32LE(),0x04034b50);assert.equal(b.readUInt16LE(b.length-12),7)}
   await file(result.name,b)
 }
 const r=4,clips=F.regions(p,r),src=clips.map(c=>bank.get(c.src).score);
 const wrong=T.copy(p);wrong.tracks[r].kind='audio';assert.throws(()=>T.check(wrong,bank));
 const old=T.copy(p);old.tracks.forEach(t=>delete t.kind);old.clips.find(c=>c.row===r).row=1;
 T.identify(old,bank);assert.equal(old.tracks.length,8);assert.equal(old.tracks[7].kind,'midi');T.check(old,bank);
 const midi=F.midi(p,r,bank);
 const wave=await audio(F.render(p,bank,'wav',r).blob);
 p.tracks[r].mute=true;p.tracks[0].solo=true;T.freeze(p,bank,r);T.check(p,bank);
 assert.equal(p.tracks[r].kind,'frozen');assert.throws(()=>F.midi(p,r,bank));
 assert(clips.every(c=>!bank.get(c.src).score&&bank.get(c.src).frozenScore));
 const next=await T.parse(T.pack(p,bank));
 assert(wave.equals(await audio(F.render(next.p,next.bank,'wav',r).blob)));
 const clip=F.regions(next.p,r)[0];clip.fi=1;clip.fo=1;
 const faded=await audio(F.render(next.p,next.bank,'wav',r).blob);
 assert(!wave.equals(faded));T.freeze(next.p,next.bank,r);T.check(next.p,next.bank);
 assert.deepEqual(F.regions(next.p,r).map(c=>next.bank.get(c.src).score),src);
 assert.deepEqual(midi,F.midi(next.p,r,next.bank));
 assert(faded.equals(await audio(F.render(next.p,next.bank,'wav',r).blob)));
 const mix=await audio(F.render(next.p,next.bank,'mix',0).blob);
 assert(mix.equals(await audio(F.render(next.p,next.bank,'wav',0).blob)));
 const notes=[];F.visible({len:1,rate:2,rev:true,off:1},{bpm:120,patch:0,notes:[[0,3,62,90,0],[7,1,46,90,0]]},(...n)=>notes.push(n));
 assert.deepEqual(notes,[[.75,.25,62,90,0]]);
 console.log('PASS WAV/MIDI/ZIP workers, native kinds, mixed legacy split, trimmed notes, mute/solo, fades, freeze/save/load/unfreeze exact PCM and notes')
}
function pads(){
 const sr=48000,frame=120,io=Array.from({length:4},()=>new Float32Array(frame));
 const e=new EngineBridge(mod,sr,m=>{if(m.error)throw Error(m.error)});
 const pcm=new Int16Array(960).fill(14000);
 const send=(c,a=0,b=0,id=0)=>e.message({id,kind:'perf',c,a,b});
 e.message({kind:'padBuffer',id:0,sr,pcm,settings:[[3,1,0],[4,1,0],[5,2,0],[6,0,480]]});
 const play=n=>Array.from({length:n},()=>{e.process(io);return io[0].reduce((s,y)=>s+Math.abs(y),0)});
 send(24,.125,.9);const power=play(200);
 const loc=power.flatMap((x,i)=>x>.3&&(!i||power[i-1]<=.3)?[i]:[]);
 assert.equal(loc.length,4,loc.toString());assert.deepEqual(loc.map(v=>v-loc[0]),[0,50,100,150]);
 send(25);assert(play(100).slice(15).every(x=>x<.05));
 send(24,.125,.8);play(20);send(7);assert(play(100).slice(15).every(x=>x<.05));
 console.log('PASS sample-accurate pad roll, loop override, release and panic')
}
tracks().then(pads).catch(e=>{console.error(e.stack.slice(0,880));process.exitCode=1})
