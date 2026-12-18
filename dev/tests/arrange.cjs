'use strict';
// Node 22+. Optional arguments: path to the 16s demo, path to the 8s rim comparison.
const fs=require('fs'),path=require('path'),assert=require('node:assert/strict');
const text=f=>fs.readFileSync(path.resolve(__dirname,'../..',f+'.js'),'utf8');
const u=text('remix'),ui=text('studio');
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const {synth,rimTake}=new Function('clamp',u.slice(u.indexOf('function synth('),u.indexOf('const sample='))+';return {synth,rimTake}')(clamp);
const {T,EngineBridge,SongDSP,mod,mixWorker}=new Function('Remix',[text('engine'),text('live-kit'),text('arrange-core'),
 'return {T:SongTools,EngineBridge,SongDSP,mod:new WebAssembly.Module(Uint8Array.from(atob(DSP64),c=>c.charCodeAt(0))),mixWorker}'].join('\n'))({synth});
const wav=new Function(ui.slice(ui.indexOf('function wav('),ui.indexOf('function onRecording('))+';return wav')();
const peak=arr=>arr.reduce((v,x)=>Math.max(v,Math.abs(x)),0);
const equal=(x,y,d=.00001)=>assert(Math.abs(x-y)<d, x+' != '+y);
const stereo=n=>[new Float32Array(n),new Float32Array(n)];
const sr=48000;
function legacy(){
 const rate=24000,len=2880,pcm=new Int16Array(2*len);
 let seed=187+6*171;
 for(let j=0;j<len;j++){
   const t=j/rate,w=t*(2*Math.PI),r=((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/2147483648-1);
   const x=(.54*Math.sin(492*w)+.4*Math.sin(1540*w)+.16*r)*Math.exp(-47*t);
   pcm[2*j]=pcm[2*j+1]=clamp(x*Math.min(1,j/15,(len-j)/180)*30300,-32767,32767);
 }
 return pcm
}
async function output(filename,pcm,rate){
 const bin=Buffer.from(await wav([pcm],pcm.length/2,rate).arrayBuffer());
 assert.equal(bin.readUInt32LE(24),rate);assert.equal(bin.readUInt32LE(40),pcm.length*2);
 if(filename)fs.writeFileSync(filename,bin)
}
function mix(p,bank){
 let audio;
 const self={postMessage:m=>{if(m.pcm)audio=m.pcm}};
 new Function('self','SongDSP','('+mixWorker.toString()+')()')(self,SongDSP);
 self.onmessage({data:{project:p,bank:T.sources(p,bank),sr}});
 return audio
}
function controls(){
 let song=T.empty();song.volume=1;
 const media=T.media('A',new Int16Array(48000).fill(8192),24000);
 const bank=new Map([[media.id,media]]),c=T.clip(media,0,0);song.clips.push(c);
 const engine=new SongDSP(sr),testAt=t=>{
   T.check(song,bank);engine.update(song,[media]);engine.command('seek',t);engine.command('play');
   const [l,r]=stereo(256);engine.block(l,r,l.length);
   return [l[0],r[0]]
 };
 const t=song.tracks[0];
 assert.deepEqual(testAt(.1),[.25,.25]);t.pan=-1;assert.deepEqual(testAt(.25),[.25,0]);
 t.pan=1;t.gain=.5;assert.deepEqual(testAt(.25),[0,.125]);
 t.pan=0;t.gain=1;t.auto=[[0,0],[.5,1],[.75,.25]];
 equal(testAt(.25)[0],.125);equal(testAt(.625)[1],.15625);
 t.auto=[];c.fi=.25;c.fo=.25;equal(testAt(.125)[0],.125,.00003);equal(testAt(.875)[0],.125);
 t.mute=true;assert.deepEqual(testAt(.5),[0,0]);t.mute=false;
 song.tracks.push(T.row('B',1));song.tracks[1].solo=true;assert.deepEqual(testAt(.5),[0,0]);
 const extra=T.clip(media,1,0);song.clips.push(extra);assert.deepEqual(testAt(.5),[.25,.25]);
 song.tracks[1].solo=false;assert.deepEqual(testAt(.5),[.5,.5]);
 song.clips.pop();song.tracks.pop();c.fi=c.fo=0;
 song.a=.1;song.b=.25;song.cycle=true;testAt(.249);assert.equal(engine.pos,4800+256-48);
 engine.command('stop');assert(!engine.playing&&engine.pos===0);
 const baseline=mix(song,bank);song.click=true;
 assert.deepEqual(mix(song,bank),baseline);assert.equal(baseline.length,sr*2);
 song.click=song.cycle=false;
 for(let i=0;i<24000;i++)media.pcm[2*i]=media.pcm[2*i+1]=i;
 c.rev=true;equal(testAt(.125)[0],(21000-.5)/32768);
 const part=T.split(song,c.id,.4);T.check(song,bank);equal(c.off,.6);equal(part.off,0);
 equal(testAt(.625)[1],(9000-.5)/32768);const cut=T.crop(part,.1,.45);equal(cut.t,.5);equal(cut.len,.35);equal(cut.off,.15);
 const restore=T.crop(cut,-.1,.5);equal(restore.off,0);equal(restore.t,.4);equal(restore.len,.6);
 equal(restore.fi,0);equal(restore.fo,0);
 T.copies(song,part.id,2);T.check(song,bank);equal(T.end(song),2.2);
 T.tempo(song,150,true);equal(c.rate,1.25);equal(T.end(song),1.76);T.check(song,bank);
 T.tempo(song,120,false);equal(T.end(song),1.76);
 const bad=T.copy(song);bad.clips[1].t=0;assert.throws(()=>T.check(bad,bank));
 const tooLong=T.copy(song);tooLong.clips[0].t=600;assert.throws(()=>T.check(tooLong,bank));
 const tooMany=T.copy(song);while(tooMany.tracks.length<17)tooMany.tracks.push(T.row('A'));assert.throws(()=>T.check(tooMany,bank));
 console.log('PASS edit, reverse, trim, repeat, grid & tempo, fade, solo, mute, balance, volume curves, wrap, click exclusion and bounds');
}
function routing(p,bank){
 const pcm=[],takes=[];
 const engine=new EngineBridge(mod,sr,m=>{if(m.kind==='pcm')pcm.push(m.pcm);if(m.kind==='take')takes.push(m)});
 const signal=(op,more={})=>engine.message({kind:'song',op,...more});
 signal('update',{project:p,added:T.sources(p,bank)});signal('play');
 engine.message({kind:'route',mode:2});engine.message({kind:'rec',on:true});
 const out=[...stereo(128),...stereo(128)];let left=0,right=0;
 for(let i=0;i<400;i++){
    engine.process(out);left=Math.max(left,peak(out[0]));right=Math.max(right,peak(out[1]));
    assert.equal(peak(out[2])+peak(out[3]),0)
 }
 engine.message({kind:'rec',on:false});
 assert(left>.05&&right>.05);assert.equal(pcm.reduce((n,c)=>n+c.length,0),400*256);
 assert(peak(pcm[0])>1200);
 signal('stop');signal('seek',{value:.25});signal('take',{maxFrames:sr});
 const testIn=new Float32Array(128).fill(.25);
 for(let i=0;i<132;i++)engine.process(out,[testIn]);
 signal('pause');
 assert.equal(takes.length,2);assert(takes[1].done);assert.equal(takes[0].start,.25);
 assert.equal(takes[0].pcm.length+takes[1].pcm.length,132*256);
 assert(takes.every(t=>t.pcm.every(x=>x===8191)));
 signal('take',{maxFrames:197});
 for(let i=0;i<2;i++)engine.process(out,[testIn,new Float32Array(128).fill(-.5)]);
 assert(takes.at(-1).done);assert.equal(takes.at(-1).pcm.length,2*197);
 assert.equal(takes.at(-1).pcm[1],-16383);assert(!engine.song.playing);
 console.log('PASS master record, silent PFL, timed mono/stereo test-input recording and chunk assembly');
}
function controllers(){
 const p=T.empty(),wire=[],edit=text('arrange'),t=T.row('MIDI',2);p.tracks.push(t);
 const {input,releasePickup,isAnalog,undo}=new Function('T','p','send',`
    const learn=false,dialog={open:false},decks=[],touched=new Set(),lastCC=new Map(),midiHeld=new Map(),undo=[];
    const mappings={'Check / 1 / CC / 7':'a.av1','Check / 1 / CC / 8':'a.av16','Check / 1 / Note / 37':'a.m1','Check / 1 / Note / 38':'a.s1','Check / 1 / Note / 39':'a.cycle','Check / 1 / Note / 40':'a.play'};
    const play=()=>send('play'),act=fn=>fn(),remember=s=>undo.push(s),opened=false,grab=false,ioBusy=false,mic=null;
    ${edit.slice(edit.indexOf('let ccChange='),edit.indexOf('function keyboard('))}
    const Arrange={midi,midiLevel};
    ${ui.slice(ui.indexOf('function handleMidi('),ui.indexOf("$('#midi').onclick="))}
    return {input:(s,n,v)=>handleMidi({data:[s,n,v],currentTarget:{name:'Check'}}),releasePickup,isAnalog,undo}
 `)(T,p,(v)=>wire.push(v));
 assert(isAnalog('av15')&&isAnalog('av16')&&!isAnalog('av17'));
 input(176,7,3);assert.equal(t.gain,1);input(176,7,86);input(176,7,127);assert.equal(t.gain,1.5);assert.equal(undo.length,1);
 input(176,8,83);input(176,8,0);assert.equal(p.volume,0);
 releasePickup();input(176,7,0);assert.equal(t.gain,1.5);
 input(144,37,127);input(144,37,120);assert(t.mute);input(128,37,0);input(144,37,120);assert(!t.mute);
 input(144,38,90);assert(t.solo);input(144,39,80);assert(p.cycle);
 input(144,40,100);assert.equal(wire.at(-1),'play');
 console.log('PASS synthetic MIDI controls: CC pickup, undo grouping, mute, solo, cycle, transport');
}
async function main(){
 controls();controllers();
 const {p,bank}=T.demo();T.check(p,bank);assert.equal(p.tracks.length,7);assert.equal(p.clips.length,33);assert.equal(T.end(p),16);
 const file=T.pack(p,bank),next=await T.parse(file);
 assert.deepEqual(next.p,p);assert.deepEqual(next.bank,bank);
 await assert.rejects(()=>T.parse(file.slice(0,-1)));await assert.rejects(()=>T.parse(new Blob(['invalid'])));
 const demo=mix(p,bank);assert.equal(demo.length,32*sr);assert.deepEqual(demo,mix(next.p,next.bank));
 for(let j=0;j<7;j++){
   const only=T.copy(p);only.tracks[j].solo=true;
   assert(peak(mix(only,bank))>100,'silent track '+j)
 }
 console.log('PASS .djmix round trip, corruption rejection and 7 non-silent tracks, 16 s, peak',peak(demo));
 routing(p,bank);await output(process.argv[2],demo,48000);
 const comparison=new Int16Array(8*24000*2);
 const hits=[legacy(),synth(6).pcm,synth(22).pcm,rimTake(2).pcm];
 assert.deepEqual(hits[1],rimTake(0).pcm);assert.deepEqual(hits[2],rimTake(1).pcm);
 for(const [i,hit] of hits.entries()){
   assert(peak(hit)>3000&&peak(hit)<32768&&hit.length<48000);
   if(i)assert.notDeepEqual(hit,hits[i-1]);
   comparison.set(hit,96000*i+2400);comparison.set(hit,96000*i+50400);
 }
 await output(process.argv[3],comparison,24000);
 console.log('PASS rim A/B: v1.12 / Deep / Open / Side Stick, 2 hits per sound. Peaks',hits.map(peak));
}
main().catch(e=>{console.error(e.message.slice(0,300),e.stack.split('\n').filter(x=>/ at /.test(x)).slice(0,3));process.exitCode=1});
