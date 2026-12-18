// Execute via Node 18+ from the unzipped folder. Does not require a sound card.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const file=path.resolve(__dirname,'../../engine.js');
const pkg=fs.readFileSync(file,'utf8');
const {EngineBridge,mod,trackCode}=vm.runInThisContext(pkg+'\n;({EngineBridge,mod:new WebAssembly.Module(Uint8Array.from(atob(DSP64),c=>c.charCodeAt(0))),trackCode})');
let main=0,pfl=0,rec=0,peak=0,frames=0;
const sr=48000,eng=new EngineBridge(mod,sr,m=>{
 if(m.kind==='failed')throw Error(m.error);
 if(m.kind==='pcm')for(let i=0;i<m.pcm.length;i+=2){frames++;rec+=Math.abs(m.pcm[i]);peak=Math.max(peak,Math.abs(m.pcm[i]))}
});
const out=Array.from({length:4},()=>new Float32Array(128));
const evt=(id,c,a=0)=>eng.message({kind:'ctrl',id,c,a});
const src=vm.runInThisContext('(function(){let self={};'+trackCode+'\nreturn {music,analyze}})()');
for(let id=0;id<4;id++){
 const t=src.music(id);const a=src.analyze(t.pcm,t.sr,true);
 if(id<2)assert.equal(a.bpm,t.bpm);
 eng.message({...t,kind:'track',id,params:[]});
}
function run(n){while(n-->0)eng.process(out)}
eng.message({kind:'route',mode:1});evt(1,25,0);evt(1,19,1);evt(1,0);run(100);
eng.message({kind:'rec',on:true});
for(let j=0;j<350;j++){
 run(1);for(let k=0;k<128;k++){main+=Math.abs(out[0][k]);pfl+=Math.abs(out[1][k]);}
}
eng.message({kind:'rec',on:false});assert(main<.01&&pfl>500&&frames===44800&&rec===0);
console.log('PASS DJ mono split, zero PFL bleed in WAV data, samples',frames);
eng.message({kind:'route',mode:2});evt(1,19,1);run(20);assert(out[2].some(x=>Math.abs(x)>.0001));
evt(0,0);evt(1,9,0);evt(1,25,1);evt(2,0);evt(3,0);
for(let d=0;d<4;d++){evt(d,6,4);evt(d,26,.28)}
run(100);
assert.equal(eng.e.readDJ(1,2),.9375);assert(out[0].some(x=>Math.abs(x)>.005));
const samples=n=>Array.from({length:n},()=>{eng.process(out);return [...out[0]]}).flat();
const rms=a=>Math.sqrt(a.reduce((p,x)=>p+x*x,0)/a.length);
console.log('PASS four-channel bus, four decks, sync and main output');
for(let i=1;i<4;i++)evt(i,25,0);
evt(0,50,0);evt(0,26,0);run(80);let normal=rms(samples(750));
evt(0,21,0);evt(0,22,0);evt(0,23,0);run(80);let killed=rms(samples(750));
assert(normal>.01&&killed<.0001);console.log('PASS 3-band kill',normal,killed);
for(let i=0;i<4;i++){evt(i,25,.9);evt(i,21,1);evt(i,22,1);evt(i,23,1)}
evt(0,50,.5);evt(0,26,.35);evt(1,24,-.5);evt(2,24,.5);
const sec=+process.argv[2]||3;
const start=Date.now();let max=0,gaps=0;
for(let i=0;i<sec;i++){
 run(374);eng.process(out);
 for(let c of out)for(let x of c){assert(Number.isFinite(x));max=Math.max(Math.abs(x),max);}
 if(!out[0].some(x=>Math.abs(x)>1e-5))gaps++;
}
assert(max<=1&&max>0&&gaps===0);
console.log('PASS offline processing for',sec,'seconds at',sr,'Hz | peak',max,'| wall ms',Date.now()-start);
