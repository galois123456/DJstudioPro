// Run with node dev/tests/studio120.cjs. Uses the released WASM and the actual AudioWorklet bridge.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../..');
const src=n=>fs.readFileSync(path.resolve(root,n+'.js'),'utf8');
const {Bridge,mod,Station,T,K}=new Function(['engine','live-kit','midi-kit','arrange-core'].map(src).join('\n')+
  '\nreturn {Station:StationDSP,Bridge:EngineBridge,T:SongTools,K:LiveKit,mod:new WebAssembly.Module(Uint8Array.from(atob(DSP64),c=>c.charCodeAt(0)))}')();
const codec=new Function(src('project').split('const Projects=')[0]+';return StudioDocument')();
const max=a=>a.reduce((m,x)=>Math.max(m,Math.abs(x)),0);
const loop=(i,mask,quant=false,bars=1)=>({kind:'station',op:'record',id:i,mask,bars,quant});
function rig(sr){
 const history=[],e=new Bridge(mod,sr,m=>{if(m.error)throw Error(m.error);if(m.kind==='pcm')history.push(m.pcm)});
 const send=m=>e.message(m);
 const s=e.station,track=i=>s.tracks[i];
 const cmd=(op,id=0,params={})=>send({kind:'station',op,id,params});
 function step(n,input=0){
   let peak=0;
   while(n>0){
     const len=Math.min(n,128),out=[new Float32Array(len),new Float32Array(len)];
     e.process(out,[new Float32Array(len).fill(input)]);
     for(let i=0;i<len;i++){const v=out[0][i];assert(Number.isFinite(v));peak=Math.max(Math.abs(v),peak)}
     n-=len
   }
   return peak
 }
 return {e,s,step,send,cmd,track,history}
}
function transport(sr){
 const {e,s,step,send,cmd,track,history}=rig(sr);
 send(loop(0,1024,true));step(2*sr,.8);
 assert.equal(track(0).job.written,0);
 step(2*sr,.125);
 assert.equal(track(0).data.length,4*sr);
 assert(track(0).data.every(x=>x===4096));assert.equal(track(0).pos,0);
 assert(step(256)>.05);
 send(loop(1,1));step(2*sr);
 assert.equal(max(track(1).data),0,'MASTER must exclude all looper returns');
 send({kind:'rec',on:true});step(400);send({kind:'rec',on:false});
 assert(max(history.at(-1))>1200,'WAV master includes loops');
 send({kind:'desk',changes:[[10,0,1]]});step(700);
 assert(max(e.views[10].subarray(0,128))>.01,'main booth includes loops');
 send({kind:'desk',changes:[[10,0,0]]});
 send({kind:'ctrl',id:0,c:54,a:1});step(4096);assert(step(1024)<.000001);
 send({kind:'ctrl',id:0,c:54,a:0});step(2400);
 const prev=track(0).data;
 send(loop(0,1024));step(881,.25);
 const pos=track(0).pos,phase=s.clock;
 send({kind:'transport',stop:true});assert(e.parked);assert.equal(step(1024,.5),0);
 assert.equal(track(0).pos,pos);assert.equal(s.clock,phase);assert.equal(track(0).job.written,881);
 send({kind:'transport',stop:false});step(sr*2-881,.25);
 assert.equal(track(0).mode,'play');assert(track(0).data.every(x=>x===12288));
 cmd('undo');assert.strictEqual(track(0).data,prev);
 cmd('redo');assert(track(0).data.every(x=>x===12288));
 cmd('set',0,{speed:.5,reverse:true});const p=track(0).pos;step(101);assert.equal(track(0).pos,p-50.5);
 cmd('set',0,{speed:2,reverse:false});step(17);assert.equal(track(0).pos,p-16.5);
 cmd('set',0,{mute:true});step(1100);assert(step(400)<1e-5);
 cmd('set',0,{mute:false});cmd('set',1,{solo:true});assert(step(300)<1e-5);
 cmd('set',1,{solo:false});assert(step(300)>.12);
 cmd('stopAll');assert(!s.active);cmd('playAll');assert(s.active);
 cmd('clear',0);cmd('clear',1);
 send(loop(0,1024,false,0));step(6000,.12);send(loop(0,1024));assert.equal(track(0).data.length,12000);
 send({...loop(1,1024,false,0),match:true});step(6000,.1);assert.equal(track(1).data.length,12000);
 cmd('stopAll');send(loop(3,1024,true));step(512);cmd('undo',3);assert.equal(track(3).mode,'empty');
 send({kind:'perf',c:16,id:0,a:-1});step(3501);send(loop(3,128,true));step(2*sr-3501);
 assert.equal(track(3).job.written,0);step(1);assert.equal(track(3).job.written,1,'align next drum downbeat');
 console.log('PASS',sr,'quantized punch, free length + follow, stereo PCM, no feedback, undo, redo, respeed, mute, solo, WAV, global hold and resume')
}
function taps(sr){
 const {e,s,step,send,cmd,track}=rig(sr);
 const pcm=Int16Array.from({length:sr*6},(_,i)=>Math.round(10800*Math.sin((i>>1)*440*2*Math.PI/sr)));
 for(let id=0;id<4;id++){
   send({kind:'track',id,pcm,sr,bpm:120,offset:0,params:[[0]]});
   send(loop(id,2<<id))
 }
 send({kind:'liveBatch',reset:true,clips:[K.pack(K.audioClip('click',pcm,sr,4),0)]});
 send({kind:'live',c:1,id:0});
 send({kind:'padBuffer',id:0,sr,pcm,settings:[[5,1,0],[6,0,Math.floor(sr/20)]]});
 const perf=(c,a,b=0)=>send({kind:'perf',c,id:0,a,b});
 perf(0,1);perf(10,0,120);perf(16,-1);
 const media=T.media('sine',pcm,sr),p=T.empty();p.clips=[T.clip(media,0,0)];
 send({kind:'song',op:'update',project:p,added:[media]});send({kind:'song',op:'play'});
 for(let i=4;i<8;i++)send(loop(i,2<<i));
 step(sr/2);
 assert(e.e.getPerf(8)&1);perf(1);step(256);assert(!(e.e.getPerf(8)&1));step(3*sr/2-256);
 for(let i=0;i<8;i++)assert(max(track(i).data)>1000,'missing isolated bus '+i);
 const gate=track(5).data;
 assert(max(gate.slice(Math.round(.68*sr),Math.round(.92*sr)))>500);
 assert.equal(max(gate.slice(Math.round(sr+512))),0);
 perf(26,0,1);step(sr/6);assert(!(e.e.getPerf(8)&1),'GATE waveform preview must end without a held note');
 cmd('clear',1);cmd('clear',2);
 send({kind:'piano',op:'on',id:'m',n:60,vel:92});send(loop(1,512));send(loop(2,1024|512));step(2*sr,.05);
 assert(max(track(1).data)>700);assert(Math.abs(track(2).data[100]-track(1).data[100]-1638)<2);
 step(200);
 send({kind:'resetProject',key:9});assert(!e.station.active);assert.equal(e.blocks.length,0);assert.equal(step(512),0);
 console.log('PASS',sr,'8 simultaneous isolated tracks, deck A–D, live, sampler, drums, multitrack, MIDI synth, input combination, gate release, reset')
}
async function test(){
 for(const sr of [44100,48000]){transport(sr);taps(sr)}
 const one=new Int16Array([701,-1049,1112,-80]);
 const saved=codec.encode({name:'스튜디오',pcm:one,b:new Uint8Array([42]),a:new Blob(['sound'],{type:'audio/wav'}),dup:one});
 const restored=await codec.decode(saved);
 assert.equal(restored.name,'스튜디오');assert.deepEqual(restored.pcm,one);
 assert.equal(restored.dup,restored.pcm);assert.equal(await restored.a.text(),'sound');assert.equal(restored.b[0],42);
 await assert.rejects(()=>codec.decode(saved.slice(0,saved.size-3)));
 await assert.rejects(()=>codec.decode(new Blob([saved.slice(0,15),'X',saved.slice(16)])));
 console.log('PASS portable binary roundtrip, WAV, typed array identity and malformed/truncated project rejection')
}
module.exports={rig,loop,codec};
if(require.main===module)test().catch(err=>{console.error(err.stack?.slice(0,680));process.exitCode=1})
