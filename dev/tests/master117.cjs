// node dev/tests/master117.cjs. Verify pauses against an uninterrupted second engine.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const text=f=>fs.readFileSync(path.resolve(__dirname,'../..',f+'.js'),'utf8');
const {EngineBridge,mod,T,K}=new Function(['engine','live-kit','midi-kit','arrange-core'].map(text).join('\n')+
 '\nreturn {EngineBridge,T:SongTools,K:LiveKit,mod:new WebAssembly.Module(Uint8Array.from(atob(DSP64),c=>c.charCodeAt(0)))}')();
const u=text('remix');
const synth=new Function('clamp',u.slice(u.indexOf('function synth('),u.indexOf('const sample='))+'\nreturn synth')((x,a,b)=>Math.max(a,Math.min(x,b)));
const demo=K.demo(synth),clips=demo.cells.map((c,i)=>K.pack(c,i));
const first=demo.cells.flatMap((v,i)=>v&&i%8===0?[i]:[]);
assert(first.length>0);
const channels=6;
function rig(sr,n){
 let state;
 const b=new EngineBridge(mod,sr,m=>{if(m.error)throw Error(m.error);if(m.kind==='state')state=m});
 const send=(kind,opts={})=>b.message({kind,...opts}),e=b.e,ctrl=(id,c)=>send('ctrl',{id,c});
 const out=Array.from({length:channels},()=>new Float32Array(n));
 const pcm=Int16Array.from({length:4*sr},(_,i)=>Math.round(4000*Math.sin(2*Math.PI*(225+i%2*16)*(i>>1)/sr)));
 send('route',{mode:3});
 for(let id=0;id<4;id++){
    send('track',{id,pcm,sr,bpm:120,offset:0,params:[]});
    if(id!==1)ctrl(id,0)
 }
 send('liveBatch',{clips,reset:true});
 send('live',{c:1,id:0});
 for(const id of [0,31]){
   send('padBuffer',{id,pcm,sr,settings:[[3,.4,0],[4,1,0],[5,2,0],[6,0,sr*2]]});
   send('perf',{id,c:0,a:1})
 }
 send('perf',{id:0,c:10,a:0,b:100});send('perf',{c:16,id:0,a:-1,b:0});
 const project=T.empty(),m=T.media('Tone',pcm,sr);
 project.clips.push(T.clip(m,0,0));send('song',{op:'update',project,added:[m]});send('song',{op:'play'});
 send('piano',{op:'data',score:{bpm:120,bars:2,patch:0,notes:[[0,2,64,84,0],[2,2,69,84,0]]}});
 send('piano',{op:'play'});
 const render=(k,silent=false)=>{
    for(let step=0;step<k;step++){
      b.process(out);
      if(silent)for(const block of out)assert(block.every(x=>x===0))
    }
    return out
 };
 const pos=()=>[e.readDJ(0,0),e.readDJ(2,0),e.readDJ(3,0),e.readLive(1),e.getPerf(11),e.getPerf(42),e.getPerf(1),b.song.pos,b.piano.pos];
 const hold=stop=>send('transport',{stop});
 return {b,e,send,ctrl,render,pos,hold,get s(){return state}}
}
for(const [sr,n] of [[44100,128],[48000,128],[48000,1024]]){
  const a=rig(sr,n),ref=rig(sr,n),count=Math.floor(sr*.286/n);
  assert.deepEqual(a.render(count),ref.render(count));const pos=a.pos();
  assert.deepEqual(Array.from({length:8},(_,i)=>a.e.readLive(i*4+8)).filter(x=>x>=0),first);
  assert(pos[0]>0&&pos[2]>0&&pos[5]>0&&pos[7]>0&&pos[8]>0);
  a.hold(true);a.render(count,true);assert(a.s.held&&a.s.parked);
  assert(!a.s.data[1]&&!a.s.data[17*2+1]&&!a.s.live[0]&&!a.s.performance[0]&&!a.s.song.playing&&!a.s.piano.play);
  assert(!a.s.performance[8]&&!a.s.performance[9]);
  a.hold(true);a.render(count,true);assert.deepEqual(a.pos(),pos);
  a.hold(false);
  for(let j=0;j<12;j++)assert.deepEqual(a.render(1),ref.render(1));
  assert.deepEqual(a.pos(),ref.pos());assert(!a.s.held&&a.s.live[0]&&a.s.performance[0]&&a.s.piano.play&&a.s.song.playing);
  assert(!a.e.readDJ(1,1)&&a.e.readDJ(0,1)&&a.e.readDJ(2,1)&&a.e.readDJ(3,1));
  a.hold(true);a.render(1,true);const then=a.pos();
  a.ctrl(0,0);a.render(count);
  assert.deepEqual(then.slice(1),a.pos().slice(1));assert(a.pos()[0]>then[0]);assert(a.s.held&&!a.s.parked);
  assert(a.s.data[1]&&!a.s.data[2*17+1]&&!a.s.song.playing&&!a.s.piano.play);
  a.send('song',{op:'stop'});a.send('piano',{op:'stop'});a.send('live',{c:3,id:0});a.ctrl(3,49);
  a.hold(false);a.render(count);assert(!a.s.held&&!a.s.song.playing&&!a.s.piano.play&&!a.s.live[0]);
  assert(!a.e.readDJ(1,1)&&!a.e.readDJ(3,1)&&a.e.readDJ(2,1));
  console.log('PASS',sr+'Hz',n+' frames: master silence on 6 buses, exact PCM resume, independent release, previous idle/stop preserved, first scene',first.join(','))
}
{
 const ui=text('studio'),calls=[];
 const handle=new Function('MasterTransport',`
   const learn=false,dialog={open:false},midiHeld=new Map(),
    mappings={'Demo / 1 / Note / 36':'g.halt','Demo / 1 / CC / 19':'g.resume'};
   ${ui.slice(ui.indexOf('function handleMidi(e)'),ui.indexOf('function isAnalog(k)'))}
   return (s,n,v)=>handleMidi({currentTarget:{name:'Demo'},data:[s,n,v]})
 `)({request:stop=>calls.push(stop)});
 handle(144,36,100);handle(144,36,100);handle(128,36,64);
 handle(176,19,127);handle(176,19,100);handle(176,19,0);
 handle(144,36,127);handle(144,36,0);
 assert.deepEqual(calls,[true,false,true]);console.log('PASS master MIDI Learn note, CC and key release')
}
