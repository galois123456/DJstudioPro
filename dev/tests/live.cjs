// Exercise the real released DSP, the demo generator and the .djloops codec (Node 18+).
// node dev/tests/live.cjs [preview.wav]
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const text=f=>fs.readFileSync(path.resolve(__dirname,'../..',f),'utf8');
const {EngineBridge,mod}=new Function(text('engine.js')+
 '\nreturn {EngineBridge,mod:new WebAssembly.Module(Uint8Array.from(atob(DSP64),c=>c.charCodeAt(0)))}')();
const remix=text('remix.js'),live=text('live.js'),ui=text('studio.js');
const cut=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i+1);assert(i>=0&&j>i,a);return s.slice(i,j)};
const synth=new Function('clamp',cut(remix,'function synth(','const sample=')+'\nreturn synth')((v,a,b)=>Math.max(a,Math.min(b,v)));
const kit=new Function(text('live-kit.js')+'\nreturn LiveKit')(),set=kit.demo(synth);
const clips=set.cells.map((c,i)=>kit.pack(c,i));
const mid=Buffer.from('4d546864000000060000000100604d54726b0000000c00903c6460803c0000ff2f00','hex');
const melody=kit.parseMidi(Uint8Array.from(mid).buffer,'MIDI');
assert.deepEqual(melody.notes,[[0,1,60,100/127]]);
assert.throws(()=>kit.parseMidi(new ArrayBuffer(9)));
const mid1=Buffer.concat([mid.subarray(0,14),Buffer.from('4d54726b0000000400ff2f00','hex'),mid.subarray(14)]);
mid1[9]=1;mid1[11]=2;
assert.deepEqual(kit.parseMidi(Uint8Array.from(mid1).buffer,'MIDI'),melody);
async function testFile(){
 const example=kit.demo(synth);
 example.cells[7]=kit.audioClip('사용자 1',synth(0).pcm,24000,1);example.cells[7].reverse=true;
 example.cells[15]=melody;example.cells[15].transpose=-12;
 example.rows[1].pan=.25;example.rows[6].mute=true;example.scenes[7]='두 번째 후렴';
 const codec=new Function('kit','set','defaults',
    cut(ui,'const fractions=','const freshFX=')+cut(ui,'const freshFX=','\n')+
    cut(live,'const timing=','function cellHTML(')+
    'const rack={fx:freshFX()}; rack.fx.push(...freshFX(),...freshFX(),...freshFX());rack.fx[7].enabled=true;\n'+
    cut(live,'function portable(','function askReplace(')+'\nreturn {portable,parseFile,rack}')(kit,example,set);
 const file=codec.portable(),restored=await codec.parseFile(file);
 assert.deepEqual(restored.x,example);assert.deepEqual(restored.fx,codec.rack.fx);
 await assert.rejects(codec.parseFile(file.slice(0,-1)));
 await assert.rejects(codec.parseFile(new Blob([new ArrayBuffer(52)])));
 console.log('PASS MIDI 0/1, 64-cell .djloops round trip including user audio, MIDI, rows and 8 FX. Invalid input rejected.');
}
function fixture(sr=48000){
 const pcm=[];
 const engine=new EngineBridge(mod,sr,m=>{
   if(m.error||m.kind==='failed')throw Error(m.error);
   if(m.kind==='pcm')pcm.push(Buffer.from(m.pcm.buffer));
 });
 const msg=(kind,args={})=>engine.message({kind,id:0,...args});
 const cmd=(c,id=0,a=0,b=0)=>msg('live',{c,id,a,b});
 const deck=(c,a=0,b=0,id=0)=>msg('ctrl',{c,id,a,b});
 const fx=(slot,type,wet,id=4,amount=.42,beats=.5)=>{
    deck(33,slot,type,id);deck(34,slot,beats,id);deck(36,slot,amount,id);deck(35,slot,wet,id)
 };
 const read=k=>engine.e.readLive(k);
 const out=Array.from({length:4},()=>new Float32Array(512));
 function render(frames){
   let sum=0;frames=Math.round(frames);
   while(frames>0){
     let n=Math.min(frames,512),buf=n===512?out:out.map(c=>c.subarray(0,n));engine.process(buf);
     for(let i=0;i<n;i++){
       const l=buf[0][i],r=buf[1][i];
       if(!(Math.abs(l)<=1&&Math.abs(r)<=1&&buf[2][i]===0&&buf[3][i]===0))throw Error('Non-finite/overflow or cue leakage');
       sum+=Math.abs(l)+Math.abs(r);
     }
     frames-=n
   }
   return sum
 }
 const source=()=>{msg('track',{pcm:Int16Array.from([...clips[0].data,...clips[1].data]),sr:24000,bpm:120,offset:0,params:[]});deck(39,0);deck(25,1);deck(0)};
 msg('route',{mode:2});msg('liveBatch',{clips,reset:true});cmd(8,0,set.volume,0);
 return {cmd,deck,read,render,fx,msg,pcm,source,engine};
}
function timing(sr){
 const {cmd,read,render,msg,source,deck,engine}=fixture(sr);
 assert.equal(read(0),0);
 cmd(1,0);assert(render(sr/2)>100);assert.equal(read(8),0);assert.equal(read(12),-1);
 cmd(1,3);assert.equal(read(7),4);assert.equal(read(4),3);
 render(sr*1.5);assert.equal(read(8),0);assert.equal(read(3),0);render(1);
 for(let i=0;i<8;i++)assert.equal(read(8+4*i),8*i+3);
 assert.equal(read(3),3);assert.equal(read(4),-1);
 cmd(0,1);assert.equal(read(9),1);cmd(0,1);assert.equal(read(9),-2);
 cmd(1,2);cmd(4);render(sr*4);assert.equal(read(3),3);
 assert.equal(read(36),-1,'one shot ends after 8 beats');
 cmd(5,0,120,0);cmd(8,0,.74,1);cmd(1,4);render(10);
 assert.equal(read(8),3);assert.equal(read(24),36);
 cmd(8,0,.74,0);cmd(1,4);render(10);assert.equal(read(8),-1);
 cmd(2,4);render(10);assert.equal(read(24),-1);
 cmd(3);render(sr);assert(render(120)<.0001);
 cmd(0,32);assert(render(sr/2)>10);
 cmd(7,4,1,0);render(sr/4);assert(render(120)<.0001);
 cmd(7,4,0,0);cmd(7,0,0,1);render(sr/4);assert(render(120)<.0001);
 cmd(7,0);assert(render(sr/4)>10);
 cmd(5,0,90,1);let before=read(1);render(sr);assert(Math.abs(read(1)-before-1.5)<1e-6);
 cmd(0,32);render(sr);assert.equal(read(0),0);
 cmd(5,0,120,4);cmd(9,0,0);source();render(sr/2);cmd(1,1);assert.equal(read(7),4);render(sr/4);
 assert.equal(read(8),-1);deck(0);render(sr/2);assert.equal(read(0),2);
 const held=read(1);render(512);assert.equal(held,read(1));
 deck(0);deck(2,1.2);render(sr*1.1);assert.equal(read(8),1);
 assert(Math.abs(read(2)-144)<.02);
 cmd(3);cmd(9,0,4);msg('perf',{c:9,a:120,b:0});msg('perf',{c:16,a:-1});
 render(sr/2);cmd(0,32);render(sr*1.5+1);assert.equal(read(24),32);assert.equal(read(5),4);
 cmd(3);msg('perf',{c:17});cmd(9,0,-1);
 cmd(0,0);render(500);
 assert.throws(()=>engine.loadClips({clips:[{id:0,data:null},{id:7,data:new Int16Array(1),beats:1}]}));
 assert.equal(read(8),0);
 msg('liveBatch',{clips:[{id:0,data:null}]});render(10);assert.equal(read(0),0);
 console.log('PASS',sr,'Hz: first frame of bar, scene/cell switch, cancel, one-shot, keep, mute, solo, stop, BPM, deck, drums, failed edit rollback.');
}
async function controllers(){
 const data=kit.blank(),messages=[];
 const {send,isAnalog}=new Function('set','command','setMix', 'const learn=false,dialog={open:false},decks=[],touched=new Set(),lastCC=new Map(),midiHeld=new Map(),lanes=[],root={},$=()=>null,init=async()=>{},error=e=>{throw e};let dirty=false;\n'+
 'const mappings={"Demo / 1 / CC / 1":"l.lv0","Demo / 1 / CC / 9":"l.lv8","Demo / 1 / Note / 43":"l.s3"};\n'+
 cut(live,'function midiLevel(','function midi(k)')+
 'const Live={midiLevel,midi:k=>{command(1,+k.slice(1))}};\n'+
 cut(ui,'function handleMidi(e)','function isAnalog(k)')+cut(ui,'function isAnalog(k)','\n')+
 '\nreturn {send:(s,n,v)=>handleMidi({data:[s,n,v],currentTarget:{name:"Demo"}}),isAnalog}')(data,(...args)=>messages.push(args),r=>messages.push([6,r,data.rows[r].gain]));
 assert(isAnalog('lv0')&&isAnalog('lv8')&&!isAnalog('s4'));
 send(176,1,5);await Promise.resolve();assert.equal(data.rows[0].gain,1);
 send(176,1,86);send(176,1,0);send(176,9,78);send(176,9,127);
 await Promise.resolve();assert.equal(data.rows[0].gain,0);assert.equal(data.volume,1.25);
 assert.deepEqual(messages.at(-1),[8,0,1.25,0]);
 send(144,43,127);send(144,43,110);send(128,43,0);send(144,43,80);
 assert.deepEqual(messages.filter(m=>m[0]===1),[[1,3],[1,3]]);
 console.log('PASS synthetic MIDI events: track and master CC pickup, zero, full scale, note edge/release.');
}
function longLoop(){
 const {cmd,render,read}=fixture();
 cmd(7,0,1,0);cmd(0,0);
 assert.equal(render(4800),0,'pre-muted lane must start silent');
 cmd(7,0,0,0);
 render(100*96000-4800);
 assert.equal(read(1),400);assert.equal(read(10),1);
 render(1);assert(Math.abs(read(10)-1/96000)<1e-11);
 cmd(3);render(24000);
 console.log('PASS 100 loops at 120 BPM: exact 9,600,000 frames at 48 kHz and pre-launch mute.');
}
function rackTest(id){
 const {cmd,deck,source,fx,render,msg,pcm,engine}=fixture();
 if(id!==4)source();
 else cmd(1,3);
 const types=[1,4,5,7,2,6,10,8];
 const take=()=>{
   msg('rec',{on:true});assert(render(36000)>10);
   msg('rec',{on:false});const data=Buffer.concat(pcm);pcm.length=0;
   assert.equal(data.length,144000);
   if(id===4){cmd(3);render(4800);cmd(1,3)}
   else{deck(1,0);render(4800);deck(1,0)}
   return data;
 };
 take();const dry=take(),dryRepeat=take();
 assert.deepEqual(dry.equals(dryRepeat),true);
 for(let slot=0;slot<8;slot++){
    fx(slot,types[slot],.43,id);
    const wet=take();
    assert(!dry.equals(wet),'no output change at '+slot);
    if(types[slot]<=5&&(id===4||slot>=2))assert(engine.blocks[112+id*9+slot]);
    deck(35,slot,0,id);take();assert(dry.equals(take()),'bypass mismatch at '+slot);
 }
 types.forEach((t,i)=>fx(i,t,.22,id));
 const full=take();assert(!dry.equals(full));
 if(id===0){fx(8,9,.6,0);assert(!take().equals(full));deck(35,8,0)}
 types.forEach((t,i)=>deck(35,i,0,id));take();assert(dry.equals(take()));
 console.log('PASS '+(id===4?'Live FX':'Deck FX + independent PAD FX')+': each slot changes rendered audio, 8 at once, dry bypass restored.');
}
function performanceWav(path){
 const sr=48000,{cmd,deck,read,render,fx,msg,pcm}=fixture(sr);
 cmd(5,0,120,4);deck(51,1);cmd(8,0,.9,0);
 const pans=[0,.08,-.24,0,.05,-.2,.21,.12];pans.forEach((p,r)=>cmd(6,r,1,p));
 msg('rec',{on:true});cmd(1,0);fx(1,4,.14);
 for(let sec=0;sec<34;sec++){
    const cue={3:1,7:2,11:3,19:4,23:5,29:6}[sec];
    if(cue!==undefined)cmd(1,cue);
    if(sec===7)fx(0,1,.15);
    if(sec===10)fx(2,5,.22);
    if(sec===12){deck(35,2,0,4);deck(35,0,.08,4)}
    if(sec===15)cmd(0,5);
    if(sec===17)cmd(0,3);
    if(sec===19){fx(0,1,.21);fx(1,4,.28)}
    if(sec===23){deck(35,0,.08,4);deck(35,1,.14,4)}
    if(sec===29){deck(35,0,.17,4);deck(35,1,.22,4)}
    if(sec>=32){
      for(let j=0;j<100;j++){cmd(8,0,.9*(1-((sec-32)*100+j)/200),0);render(sr/100)}
    }else assert(render(sr)>100);
    const expected={0:0,4:1,8:2,12:3,20:4,24:5,30:6}[sec];
    if(expected!==undefined)assert.equal(read(3),expected)
 }
 cmd(3);cmd(8,0,0,0);render(sr/4);msg('rec',{on:false});
 const audio=Buffer.concat(pcm);assert.equal(audio.length,34.25*4*sr);
 const header=Buffer.alloc(44);header.write('RIFF');header.writeUInt32LE(audio.length+36,4);
 header.write('WAVEfmt ',8);header.writeUInt32LE(16,16);header.writeUInt16LE(1,20);header.writeUInt16LE(2,22);
 header.writeUInt32LE(sr,24);header.writeUInt32LE(4*sr,28);header.writeUInt16LE(4,32);header.writeUInt16LE(16,34);
 header.write('data',36);header.writeUInt32LE(audio.length,40);
 fs.writeFileSync(path,Buffer.concat([header,audio]));
 console.log('PASS master recording, stereo 48k WAV, 34.25 s, seven scenes, individual kick edits, FX and fade.');
}
testFile().then(controllers).then(()=>{
 timing(44100);timing(48000);longLoop();rackTest(4);rackTest(0);
 if(process.argv[2])performanceWav(process.argv[2])
}).catch(error=>{console.error(error);process.exitCode=1});
