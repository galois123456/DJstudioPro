// Integration tests + optional 20 s live mix of Stem Lab, using the release audio engine.
// node dev/tests/separate.cjs stemtest 4 && node dev/tests/remix.cjs stemtest preview.wav
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const text=f=>fs.readFileSync(path.resolve(__dirname,'../..',f),'utf8');
const {EngineBridge,mod}=new Function(text('engine.js')+
 '\nreturn {EngineBridge,mod:new WebAssembly.Module(Uint8Array.from(atob(DSP64),c=>c.charCodeAt(0)))}')();
const remix=text('remix.js'),synthCode=remix.slice(remix.indexOf('const names='),remix.indexOf('let rhythm='));
const {sample,synth,settings,initial}=new Function('clamp',synthCode+'\nreturn {sample,synth,settings,initial}')((v,a,b)=>Math.max(a,Math.min(v,b)));
const rec=[],sr=48000,frames=240,out=Array.from({length:4},()=>new Float32Array(frames));
let reply;
const e=new EngineBridge(mod,sr,m=>{
 if(m.error||m.kind==='failed')throw Error(m.error);
 if(m.kind==='pcm')rec.push(Buffer.from(m.pcm.buffer));
 if(m.kind==='reply')reply=m;
});
const msg=(kind,v={})=>e.message({id:0,kind,...v});
const cmd=(c,a=0,b=0,id=0)=>msg('perf',{c,a,b,id});
const deck=(c,a=0,b=0)=>msg('ctrl',{c,a,b});
const record=on=>msg('rec',{on});
function run(n){
 let energy=0;
 for(let j=0;j<n*sr/frames;j++){
    e.process(out);
    for(let k=0;k<frames;k++){
      assert(Number.isFinite(out[0][k])&&Math.abs(out[0][k])<=1);
      assert(!out[2][k]&&!out[3][k]);
      energy+=Math.abs(out[0][k]);
    }
 }
 return energy
}
msg('route',{mode:2});
for(let i=0;i<32;i++){
 const p=sample(i,synth(i));assert(p.pcm.some(x=>x!==0));
 msg('padBuffer',{id:i,pcm:p.pcm,sr:p.sr,settings:settings(p)});
}
const r=initial();r.patterns.forEach((data,id)=>msg('pattern',{data,id}));
r.volume.forEach((v,i)=>cmd(15,v,0,i));cmd(8,r.samples,r.drum);cmd(9,120,0);
record(true);cmd(0,1);assert(run(1)>200);
cmd(16,-1);assert(run(2)>500);cmd(17);record(false);
const raw=Buffer.concat(rec);
assert(raw.length===sr*3*4&&raw.subarray(0,sr*4).some(x=>x)&&raw.subarray(sr*4).some(x=>x));
assert(e.e.getPerf(6)===16);
console.log('PASS all 32 pads allocated, nonzero sampler + drum WAV bus at 48 kHz, empty cue output');
run(1);rec.length=0;
const srcRate=24000,count=srcRate*4;
function from(k){
 if(!process.argv[2])return Int16Array.from({length:count*2},(_,i)=>Math.round(Math.sin((i>>1)*.008*(k+1))*3700));
 const b=fs.readFileSync(process.argv[2]+k+'.pcm');assert.equal(b.length,count*4);
 return new Int16Array(b.buffer,b.byteOffset,b.byteLength/2);
}
const pcm=from(0),parts=[1,2,3,4].map(from);
msg('track',{pcm,sr:srcRate,bpm:120,offset:0,params:[]});
msg('readPcm',{start:20,end:80,key:9});assert.deepEqual(reply.pcm,pcm.slice(40,160));
msg('attach',{start:0,parts});
deck(39,0);deck(25,1);deck(51,.95);
cmd(8,.41,.365);
const mix=levels=>levels.forEach((v,i)=>cmd(21,i,v));
record(true);
for(let section=0;section<5;section++){
  cmd(20,section?1:0);
  mix([[1,1,1,1],[1,0,0,0],[0,1,1,1],[1,1,1,1],[1,1,1,1]][section]);
  deck(48,0,4);
  if(section>=3){cmd(11,0,0,section===3?1:2);cmd(16,0,1)}
  if(section===4){
    cmd(0,.6,0,14);run(1);
    cmd(0,.7,0,10);run(.5);cmd(0,.65,0,10);run(.5);
    cmd(11,0,0,3);run(.5);cmd(0,.48,0,15);run(1.5);
  }else assert(run(4)>100);
  assert(!e.e.readDJ(0,1)&&e.e.readDJ(0,0)===0);
  cmd(17);
}
record(false);msg('detach',{});assert(!e.blocks[36]);
const audio=Buffer.concat(rec);assert(audio.length===sr*20*4);
console.log('PASS mix, 4 stems, 5 region auditions, drum replacement, recording length, release');
if(process.argv[2]&&process.argv[3]){
 const header=Buffer.alloc(44);header.write('RIFF');header.writeUInt32LE(audio.length+36,4);
 header.write('WAVEfmt ',8);header.writeUInt32LE(16,16);header.writeUInt16LE(1,20);header.writeUInt16LE(2,22);
 header.writeUInt32LE(sr,24);header.writeUInt32LE(4*sr,28);header.writeUInt16LE(4,32);header.writeUInt16LE(16,34);
 header.write('data',36);header.writeUInt32LE(audio.length,40);
 fs.writeFileSync(process.argv[3],Buffer.concat([header,audio]));
}
