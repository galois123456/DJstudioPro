// Reproducible performance and integration test. Node 18+, no external audio.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const bundle=fs.readFileSync(path.join(__dirname,'../../engine.js'),'utf8');
const {EngineBridge,trackCode,mod}=vm.runInThisContext(bundle+
  '\n;({EngineBridge,trackCode,mod:new WebAssembly.Module(Uint8Array.from(atob(DSP64),c=>c.charCodeAt(0)))})');
const sr=48000,n=240,dt=n/sr,secs=16,raw=[];
let track;
const self={postMessage:m=>{track=m}};
vm.runInNewContext(trackCode,{self});
const engine=new EngineBridge(mod,sr,m=>{
  if(m.kind==='failed')throw Error(m.error);
  if(m.kind==='pcm')raw.push(Buffer.from(m.pcm.buffer));
});
const outputs=[new Float32Array(n),new Float32Array(n)];
const event=(id,c,a=0,b=0)=>engine.message({kind:'ctrl',id,c,a,b});
const left=(c,a=0,b=0)=>event(0,c,a,b);
for(const [id,source] of [[0,4],[1,0]]){
  self.onmessage({data:{id,demo:true,source,token:1}});
  assert(!track.error);assert.equal(track.bpm,120);
  assert.equal(track.pcm.length/(2*track.sr),id?96:16);
  engine.message({...track,kind:'track',params:[]});
}
engine.message({kind:'rec',on:true});
left(51,1);left(20,1.05);left(25,1);event(1,25,.94);
left(1,.765);left(0);
const pi=Math.PI;
let last;
for(let frame=0;frame<secs*sr/n;frame++){
  const sec=Math.floor(frame*dt),off=frame%(sr/n),t=off*dt;
  if(sec===4&&!off){event(1,0);left(20,.8)}
  // First second at normal speed. Each next phrase is a set of
  // signed angular displacements supplied to the normal platter controls.
  if(sec>=1){
    const [cue,sweeps,span,cut]=[
      [0,1,.245,0],[0,2,.226,0],[0,3,.17,0],
      [0,2,.235,0],[0,1,.23,0],[0,3,.19,1],[0,4,.14,2],
      [1,2,.24,0],[2,3,.18,0],[3,2,.21,1],[5,4,.13,2],
      [0,1,.22,0],[0,2,.22,0],[0,4,.155,1],[0,1,.23,0]
    ][sec-1];
    if(!off){
      if(sec===1)left(0);else left(16);
      last=1+cue*2-span;
      left(1,last);left(14);
    }
    const phase=(t+dt)*sweeps;
    const groove=sec<4?phase:phase+.052*Math.sin(phase*pi*2)+.095*Math.sin((t+dt)*pi*2);
    const at=1+cue*2-span*Math.cos(2*pi*groove);
    const angle=(at-last)*2*pi/1.8;
    left(15,angle*1.8/(2*pi),dt);
    last=at;
    if(cut)left(25,(phase%1)<(cut===1?.51:.71)?1:0);else if(!off)left(25,1);
    if(sec===15&&t>=.65)left(51,Math.max(0,(1-t-dt)/.35));
  }
  engine.process(outputs);
  if(sec===1||sec===2)assert(Math.abs(engine.e.readDJ(0,0)-last)<.00005);
}
left(16);engine.message({kind:'rec',on:false});
const pcm=Buffer.concat(raw),wav=Buffer.alloc(44+pcm.length);
assert.equal(pcm.length,sr*secs*4);
wav.write('RIFF');wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);
wav.writeUInt16LE(1,20);wav.writeUInt16LE(2,22);wav.writeUInt32LE(sr,24);wav.writeUInt32LE(sr*4,28);
wav.writeUInt16LE(4,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(pcm.length,40);pcm.copy(wav,44);
const rms=[];
let peak=0;
for(let s=0;s<secs;s++){
  let sum=0;
  for(let i=0;i<sr*2;i++){
    const v=pcm.readInt16LE(s*sr*4+i*2)/32768;sum+=v*v;peak=Math.max(peak,Math.abs(v));
  }
  rms.push(Math.sqrt(sum/(sr*2)).toFixed(4));
}
assert(peak<1&&rms.every(v=>v>.012));
console.log('PASS 16 s · dry, scratch, two-deck mix · peak',peak,'RMS',rms.join(' '));
if(process.argv[2])fs.writeFileSync(process.argv[2],wav);

