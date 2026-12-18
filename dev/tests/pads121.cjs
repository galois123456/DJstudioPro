// Run with node dev/tests/pads121.cjs. Uses the real pad handlers and released WASM.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {rig,codec}=require('./studio120.cjs');
const source=name=>fs.readFileSync(path.join(__dirname,'../..',name+'.js'),'utf8');
const part=(file,start,end)=>{
 const s=source(file),a=s.indexOf(start),b=s.indexOf(end,a+1);
 assert(a>=0&&b>a);return s.slice(a,b)
};
const handlers=new Function('ctrl','decks',[
 'const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v)),actionable=d=>d.ready;',
 'const refreshPads=()=>{},refreshRoutes=()=>{},lightRoutes=()=>{},remember=()=>{};let source=0;',
 part('studio','const padFX=','const fractions='),
 part('studio','function padEffect(','function sendFX('),
 part('studio','function command(d,key)','function refreshPads('),
 part('remix','const padModes=','function routedLive('),
 'return {bindings,routeHit,releaseRoutes,follow(d){source=d}}'
].join('\n'));
function run(sr){
 const {e,send,step}=rig(sr),ctrl=(id,c,a=0,b=0)=>send({kind:'ctrl',id,c,a,b});
 const decks=Array.from({length:4},(_,i)=>({i,bank:2,clear:true,bpm:120,duration:12,ready:true,sr,track:{},rollHeld:[],padHeld:[],st:Array(17).fill(0),hot:Array(8).fill(null)}));
 const signal=Int16Array.from({length:sr*24},(_,j)=>Math.round(4800*Math.sin(Math.PI*440*(j>>1)/sr)));
 for(const d of decks)send({kind:'track',id:d.i,pcm:signal,sr,bpm:120,offset:0,params:[]});
 const {bindings:r,routeHit:hit,follow,releaseRoutes}=handlers(ctrl,decks);
 const val=(i,k)=>e.e.readDJ(i,k);
 r[0]={type:'hot',key:6,deck:2};decks[2].st[0]=1.5;
 hit(0)();assert.equal(decks[2].hot[6],1.5);assert.equal(decks[2].bank,2);assert.equal(decks[2].clear,true);
 hit(0)();assert.equal(val(2,1),1);assert.equal(val(2,0),1.5);assert(!val(0,1));
 r[1]={type:'jump',key:6,deck:2};hit(1)();assert.equal(val(2,0),5.5);
 r[2]={type:'roll',key:4,deck:-1};r[3]={type:'roll',key:1,deck:2};
 follow(2);const lift=hit(2);follow(0);
 assert(val(2,11));assert.equal(val(2,5)-val(2,4),.25);
 step(sr/2);const end=hit(3);step(sr/4);assert(val(2,11));
 end();assert(val(2,11));step(sr/4);lift();assert(!val(2,11));assert.equal(val(2,0),6.5);
 assert(!decks[2].rollHeld.length);assert(!val(0,11));
 r[4]={type:'deck',key:0,deck:2};hit(4)();assert(!val(2,1));
 r[5]={type:'deck',key:0,deck:3};hit(5)();step(256);assert(val(3,1));
 const dry=step(sr/4);
 r[6]={type:'fx',key:6,deck:3,depth:1};r[7]={type:'fx',key:4,deck:3};
 const fx=hit(6);const wet=step(sr/4);assert(wet>dry*1.3);
 const gate=hit(7);assert.equal(decks[3].padHeld.length,2);gate();assert.equal(decks[3].padHeld.length,1);
 fx();step(sr/4);assert(Math.abs(step(sr/4)-dry)<.01);
 hit(2);hit(6);releaseRoutes();assert(!val(0,11)&&!decks[3].padHeld.length);
 assert.equal(e.e.getPerf(8)|e.e.getPerf(9),0);
 codec.validateBindings(r);
 r[0].deck=10;assert.throws(()=>codec.validateBindings(r));
 console.log('PASS',sr,'cue save/recall, untouched native pad mode, beat jump, overlapping rolls, held target, transport, FX samples (dry/wet)',dry.toFixed(3),wet.toFixed(3),'release all, no sampler bleed')
}
for(const sr of [44100,48000])run(sr)
