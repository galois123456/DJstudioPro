// v1.10. Run from Node, no sound card needed.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const pathToBundle=[path.resolve(__dirname,'../../engine.js'),path.resolve(__dirname,'../dist/engine.js')].find(f=>fs.existsSync(f));
const pkg=fs.readFileSync(pathToBundle,'utf8');
const {EngineBridge,mod}=vm.runInThisContext(pkg+'\n;({EngineBridge,mod:new WebAssembly.Module(Uint8Array.from(atob(DSP64),c=>c.charCodeAt(0)))})');
const rms=x=>Math.sqrt(x.reduce((p,v)=>p+v*v,0)/x.length);
const pitch=x=>{
  let crossings=[];
  for(let i=0;i<x.length-1;i++)if(x[i]<0&&x[i+1]>=0)crossings.push(i-x[i]/(x[i+1]-x[i]));
  return (crossings.length-1)/(crossings.at(-1)-crossings[0]);
};
for(const sr of [44100,48000]){
 const br=new EngineBridge(mod,sr,()=>{}),out=[new Float32Array(128),new Float32Array(128)];
 const ctrl=(c,a=0,b=0,id=0)=>br.message({kind:'ctrl',id,c,a,b});
 const load=(freq=440,rate=sr,id=0)=>{
    let pcm=new Int16Array(rate*2*16);
    for(let j=0;j<pcm.length/2;j++)pcm[j*2]=pcm[j*2+1]=13500*Math.sin(2*Math.PI*freq*j/rate);
    br.message({kind:'track',id,pcm,sr:rate,bpm:120,offset:0,params:[]});ctrl(0,0,0,id);
 };
 function collect(blocks=450){
   const data=[[],[]];
   for(let j=0;j<blocks;j++){
     br.process(out);
     if(j>=50){data[0].push(...out[0]);data[1].push(...out[1])}
   }return data;
 }
 for(const [ratio,lock,semi,source] of [[.84,1,0,sr],[1.16,1,0,sr],[.9375,1,0,24000],[1.16,0,0,sr],[.84,0,0,sr],[1.08,1,3,sr],[.9375,1,-4,sr]]){
   load(440,source);ctrl(31,lock);ctrl(32,2**(semi/12));ctrl(2,ratio);
   const samples=collect(770)[0], hz=pitch(samples)*sr;
   console.log(sr,ratio,lock?'LOCK':'VINYL',semi,'=>',hz.toFixed(4),'Hz');
   assert(Math.abs(hz-440*(lock?2**(semi/12):ratio))<.45);
   assert(rms(samples)>.08);
 }
 load();let dry=collect(420)[0];
 for(let fx=1;fx<=10;fx++){
   load();ctrl(33,0,fx);ctrl(34,0,.25);ctrl(36,0,.64);ctrl(35,0,.86);
   const y=collect(420)[0],diff=rms(y.map((a,k)=>a-dry[k]));
   console.log('FX',fx,'rms delta',diff.toFixed(4));assert(diff>.002);
 }
 load();ctrl(40,1);let [l,r]=collect();assert(rms(l)<.00001&&rms(r)>.05);
 ctrl(37,1);assert(rms(collect()[1])<.00001);
 load();ctrl(50,1);assert(rms(collect()[0])<.00001);
 ctrl(57,1);assert(rms(collect()[0])>.05);ctrl(57,0);
 ctrl(39,0);assert(rms(collect()[0])>.05);
 ctrl(42,7);assert(rms(collect()[0])<.00001);
 ctrl(42,0);ctrl(40,-1);ctrl(58,1);[l,r]=collect();assert(rms(l)>.01&&rms(l.map((x,k)=>x-r[k]))<.000001);
 ctrl(59,0);ctrl(60,0);ctrl(61,0);assert(rms(collect()[0])<.0001);
 console.log('PASS pan, mute, routing, reverse, kill, mono and master isolator');
}
