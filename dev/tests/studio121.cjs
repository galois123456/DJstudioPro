// Integration checks, including the release WASM bridge. Run with node dev/tests/studio121.cjs
'use strict';
const assert=require('node:assert/strict');
const {rig,loop,codec}=require('./studio120.cjs');
async function lengths(sr){
 const {s,track,step,send,cmd}=rig(sr),bar=2*sr;
 const go=(bars,id=0,quant=false,match=false)=>send({...loop(id,1024,quant,bars),match});
 go(1);step(sr,.125);step(sr,-.125);
 const old=track(0).data;
 go(32,0,true,true);step(bar);
 assert.equal(track(0).job.written,0);
 assert.equal(s.info(false).tracks[0].target,64);
 for(let k=1;k<=32;k++){
   const info=s.info(false).tracks[0];
   assert.equal(info.bars,32);assert.equal(info.elapsed,(k-1)*2);
   assert.equal(info.progress,(k-1)/32);
   step(bar,k/256);
   if(k===1)assert.equal(track(0).job.written,bar)
 }
 const take=track(0).data;
 assert.equal(take.length,64*sr*2);assert.equal(track(0).job,null);
 for(let j=0;j<take.length;j++){
   const b=Math.floor(j/(bar*2))+1;
   assert.equal(take[j],old[j%(bar*2)]+128*b)
 }
 console.log('PASS',sr,'1 → 32 bars, 64s stereo, original repeated 32 times with 32 distinct layers, progress and auto-end');
 step(7*sr+21);cmd('undo');assert.equal(track(0).pos,sr+21);assert.strictEqual(track(0).data,old);
 step(256);cmd('redo');assert.strictEqual(track(0).data,take);assert.equal(track(0).pos,7*sr+277);
 const restored=await codec.decode(codec.encode(s.command({op:'snapshot'})));
 const r=rig(sr);r.send({...restored,kind:'station',op:'restore',params:Array(8).fill({}),bpm:120});
 r.cmd('undo');assert.deepEqual(r.track(0).data,old);r.cmd('redo');assert.deepEqual(r.track(0).data,take);
 go(1);step(bar);assert.equal(track(0).data.length,2*bar);cmd('undo');assert.strictEqual(track(0).data,take);
 go(2);step(sr,.25);cmd('undo');assert.strictEqual(track(0).data,take);
 go(0);step(sr,.125);go(0);assert.equal(track(0).data.length,2*sr);
 go(0,1,false,true);step(sr);assert.equal(track(1).data.length,2*sr);
 go(32,2,false,true);assert.equal(track(2).job.size,32*bar);cmd('undo',2);
 cmd('stopAll');step(1);go(32,3);step(bar*32,.03125);assert.equal(track(3).data.length,64*sr*2);
 console.log('PASS',sr,'undo, redo, snapshot, shortened and free DUB, cancel, first-loop mode, fresh 32 bars');
}
(async()=>{for(const sr of [44100,48000])await lengths(sr)})().catch(e=>{console.error(e);process.exitCode=1});
