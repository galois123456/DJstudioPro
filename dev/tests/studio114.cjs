'use strict';
// node dev/tests/studio114.cjs [Night_Walk.mid] [Mixer.wav]  · Node 22+
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const text=f=>fs.readFileSync(path.resolve(__dirname,'../..',f+'.js'),'utf8');
const ui=text('studio'),remix=text('remix');
const {M,T,EngineBridge,SongDSP,PianoSynth,mod,midiAudioWorker}=new Function([text('engine'),text('midi-kit'),text('arrange-core'),
 'return {M:MidiKit,T:SongTools,EngineBridge,SongDSP,PianoSynth,midiAudioWorker,mod:new WebAssembly.Module(Uint8Array.from(atob(DSP64),c=>c.charCodeAt(0)))}'].join('\n'))();
const wav=new Function(ui.slice(ui.indexOf('function wav('),ui.indexOf('function onRecording('))+';return wav')();
const {sample,synth,settings,initial}=new Function('clamp',remix.slice(remix.indexOf('const names='),remix.indexOf('let rhythm='))+'\nreturn {sample,synth,settings,initial}')((v,a,b)=>Math.max(a,Math.min(v,b)));
const peak=arr=>arr.reduce((v,x)=>Math.max(v,Math.abs(x)),0);
function worker(data){
 let result;
 const self={postMessage:m=>{if(m.progress==null)result=m}};
 new Function('self','SongDSP','PianoSynth','('+midiAudioWorker.toString()+')()')(self,SongDSP,PianoSynth);
 self.onmessage({data});if(result.error)throw Error(result.error);return result
}
async function notes(){
 const score=M.demo(),bytes=M.encode(score),r=M.parse(bytes.buffer,'Night Walk.mid');
 assert.equal(r.score.notes.length,44);assert.equal(r.score.bars,4);assert.equal(r.score.bpm,120);
 assert.deepEqual(M.encode(r.score),bytes);
 assert.throws(()=>M.parse(bytes.slice(0,-1).buffer));assert.throws(()=>M.check({...score,bars:1}));
 const head=[77,84,104,100,0,0,0,6,0,1,0,2,0,96],track=a=>[77,84,114,107,0,0,0,a.length,...a];
 const file=Uint8Array.from([...head,...track([0,255,81,3,7,161,32,0,255,47,0]),
    ...track([0,144,60,104,0,64,90,0,176,64,127,96,128,60,0,0,64,0,96,176,64,0,0,255,47,0])]);
 const parsed=M.parse(file.buffer);assert.equal(parsed.simplified,true);
 assert.deepEqual(parsed.score.notes,[[0,2,60,104,0],[0,2,64,90,0]]);
 const {pcm,sr}=worker({score});assert.equal(pcm.length,16*24000);assert(peak(pcm)>1000);
 const m=T.media(score.name,pcm,sr);m.score=score;
 const bank=new Map([[m.id,m]]),p=T.empty();p.clips.push(T.clip(m,0,0));
 const next=await T.parse(T.pack(p,bank));assert.deepEqual(next.bank,bank);assert.deepEqual(next.p,p);
 const pitches=[60,64,67,72],source=Int16Array.from({length:sr*4},(_,i)=>{
   const t=(i>>1)/sr,sec=t%.5,n=pitches[Math.floor(t*2)];
   return sec<.4?15000*Math.sin(2*Math.PI*440*2**((n-69)/12)*sec):0
 });
 const task={source,sr,bpm:120,sensitivity:.55};
 assert.deepEqual(worker(task).notes.map(n=>n[2]),pitches);
 const hits=worker({...task,drums:true}).notes;assert.equal(hits.length,4);assert(hits.every(n=>n[4]===9));
 assert.throws(()=>worker({...task,source:new Int16Array(sr)}));
 console.log('PASS MIDI 0/1, sustain, running status, 44 notes, malformed data, audio to MIDI, MIDI to PCM, .djmix');
 if(process.argv[2])fs.writeFileSync(process.argv[2],bytes)
}
function recording(sr){
 const sent=[],s=new PianoSynth(sr,m=>sent.push(m)),run=n=>s.block(new Float32Array(n),new Float32Array(n),n);
 s.command({op:'data',score:M.empty(120)});s.command({op:'play',record:true,countIn:true});
 run(sr*2);s.command({op:'on',id:'a',n:62,vel:118,ch:1});run(sr/4);s.command({op:'off',id:'a'});s.command({op:'stop'});
 assert.deepEqual(sent,[{kind:'rollNote',note:[0,.5,62,118,1]},{kind:'rollEnd'}]);
 console.log('PASS count-in and live keyboard capture,',sr)
}
function controller(){
 const script=text('piano'),calls=[];
 const relay=new Function('down','up','held','Arrange','dialog',`
   let opened=true,listen=true;
   ${script.slice(script.indexOf('function midi('),script.indexOf('function receive('))}
   return midi`)((...v)=>calls.push(v),id=>calls.push([id]),new Map(),{open:true},{open:false});
 assert(relay(0x92,63,91,'hw'));
 assert(relay(0x82,63,0,'hw'));assert(!relay(0xb2,7,35,'cc'));
 assert.deepEqual(calls,[['midihw',63,91,2],['midihw']]);
 const cmd=[],desk=text('desk');
 const d=new Function('set','num',`
   let expert=true,device=null;
   const touched=new Set(),lastCC=new Map();
   ${desk.slice(desk.indexOf('function midi('),desk.indexOf('function mapName('))}
   return midi`)((...v)=>cmd.push(v),()=>.5);
 d('f6_10',.15,'CC');assert.equal(cmd.length,0);
 d('f6_10',.75,'CC');d('f6_10',0,'CC');d('b9_7',1,'note');
 assert.deepEqual(cmd,[[6,10,.75],[6,10,0]]);
 console.log('PASS simulated note-on/off and mixer MIDI CC pickup, no mic without permission')
}
function test(sr){
 const eng=new EngineBridge(mod,sr,()=>{}),out=Array.from({length:6},()=>new Float32Array(128));
 const desk=(...changes)=>eng.message({kind:'desk',changes}),route=mode=>eng.message({kind:'route',mode});
 const run=(n,a=.2,b=0)=>{
   for(let i=0;i<n;i++){
     for(const j of [4,5])eng.views[j].fill(a,0,128);
     eng.process(out,b?[new Float32Array(128).fill(b)]:[]);
   }
   return out.map(peak)
 };
 route(3);desk([10,0,1],[7,9,1]);
 let p=run(150);
 assert(p.every(x=>x>.01),p);
 desk([7,7,1]);p=run(120);assert(p[0]<1e-6&&p[2]>.01&&p[4]<1e-6,p);
 desk([7,7,0]);eng.e.eventDJ(0,51,0,0);p=run(140);assert(p[0]<1e-5&&p[2]>.01&&p[4]>.01,p);
 eng.e.eventDJ(0,51,.75,0);route(4);desk([7,9,1]);p=run(120);
 assert(p[0]>.01&&p[2]>.01&&p[3]>.01&&!p[4]&&!p[5],p);
 route(0);p=run(120);assert(p.slice(2).every(x=>x===0),p);
 const dry=p[0];
 // Level, pan, solo, send isolation and channel metering.
 desk([7,2,1]);p=run(90);assert(p[0]<.001&&p[1]>.1);
 desk([7,2,0],[7,0,.4]);p=run(90);assert(Math.abs(p[0]-dry*.4)<.0003);
 desk([7,0,1],[6,8,1]);p=run(90);assert(p[0]<.00001&&eng.e.deskRead(7)>.1);
 desk([6,8,0]);run(90);
 route(3);desk([10,14,2],[7,7,1]);p=run(100);assert(p[0]<1e-6&&p[4]>.03);
 desk([7,7,0],[10,14,0]);route(0);
 desk([10,16,1],[10,7,9],[10,11,0],[9,7,1],[7,12,1]);
 p=run(100,.2,.5);assert(p[0]<dry*.32&&eng.e.deskRead(12)>.65,p);
 desk([7,12,0]);p=run(150,0,.5);assert(p[0]<1e-6,p);
 desk([9,7,0]);p=run(150,0,.5);assert(p[0]>.1,p);
 desk([10,11,1]);p=run(150,0,.5);assert(p[0]<1e-4,p);
 desk([9,7,1],[10,16,0],[7,10,.9],[7,11,.8]);run(140);
 run(3,0);assert(eng.e.deskRead(10)>.01&&eng.e.deskRead(11)>.01);
 assert(run(10,0)[0]>.005);
 desk([7,10,0],[7,11,0]);run(120,0);desk([10,17,1]);run(10,0);
 for(let i=0;i<5;i++){
    desk([7,13,i],[7,14,.9]);let diff=0;
    for(let j=0;j<230;j++){
      const x=Math.sin(j*.34)*.19;
      run(1,x);if(j>180)diff+=Math.abs(out[0][1]-x*.75)
    }
    assert(diff>.05,'Color '+i+' '+diff)
 }
 desk([10,0,0]);assert(Math.abs(run(120)[0]-dry)<1e-4);
 console.log('PASS 10-channel desk, 4/6 outputs, cue/booth isolation, mic mute/HPF, duck, sends, 5 color FX, basic bypass',sr)
}
async function preview(){
 const chunks=[],sr=48000,e=new EngineBridge(mod,sr,m=>{if(m.error)throw Error(m.error);if(m.kind==='pcm')chunks.push(m.pcm)});
 const msg=(kind,v)=>e.message({kind,...v}),cmd=(c,a=0,b=0,id=0)=>msg('perf',{c,a,b,id});
 const desk=(...changes)=>msg('desk',{changes});
 const out=[new Float32Array(240),new Float32Array(240)];
 const run=n=>{for(let i=0;i<200*n;i++)e.process(out)};
 for(let i=0;i<8;i++){const p=sample(i,synth(i));msg('padBuffer',{id:i,pcm:p.pcm,sr:p.sr,settings:settings(p)})}
 const r=initial();r.patterns.forEach((data,id)=>msg('pattern',{data,id}));
 r.volume.forEach((v,i)=>cmd(15,v,0,i));cmd(8,r.samples,r.drum);cmd(9,120,0);
 desk([10,0,1],[8,0,.88],[5,0,.75]);run(.25);
 msg('rec',{on:true});msg('piano',{op:'data',score:M.demo(),loop:true});msg('piano',{op:'play'});cmd(16,-1);run(8);
 desk([10,7,10],[10,8,.055],[10,10,240],[8,12,.78],[8,10,.54],[8,11,.58],[5,11,.14],[10,2,.75]);
 run(8);const maxRed=e.e.deskRead(12);assert(maxRed>.05&&e.e.deskRead(10)>.001&&e.e.deskRead(11)>.001);
 msg('piano',{op:'stop'});cmd(17);run(2);msg('rec',{on:false});
 const audio=Buffer.from(await wav(chunks,18*sr,sr).arrayBuffer());
 const peaks=chunks.map(peak);assert.equal(audio.length,18*sr*4+44);
 assert(peaks.some(v=>v>1000));assert(!audio.subarray(44,44+8*4*sr).equals(audio.subarray(44+8*4*sr,44+16*4*sr)));
 console.log('PASS stereo recording 8s dry + 8s wet + 2s decay, peak',Math.max(...peaks),'final detector',maxRed);
 if(process.argv[3])fs.writeFileSync(process.argv[3],audio)
}
async function main(){controller();await notes();for(const sr of [44100,48000]){recording(sr);test(sr)}await preview()}
main().catch(e=>{console.error(e);process.exitCode=1});
