'use strict';
// node dev/tests/session117.cjs [existing output directory] (Node 22+)
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const text=f=>fs.readFileSync(path.resolve(__dirname,'../..',f+'.js'),'utf8');
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b)),u=text('remix'),s=text('studio');
const {synth}=new Function('clamp',u.slice(u.indexOf('function synth('),u.indexOf('const sample='))+';return {synth}')(clamp);
const {deckRate,ratePosition,rateLabel}=new Function('clamp',s.slice(s.indexOf('function deckRate('),s.indexOf('function slider('))+';return {deckRate,ratePosition,rateLabel}')(clamp);
const {R,T,B,F,mod,EngineBridge,SongDSP,trackFileWorker,makeTrackFiles}=new Function('Remix',
 ['engine','live-kit','region-dsp','midi-kit','arrange-core','track-files'].map(text).join('\n')+
 '\nreturn {R:RegionAudio,T:SongTools,B:TrackBatch,F:TrackFiles,mod:new WebAssembly.Module(Uint8Array.from(atob(DSP64),c=>c.charCodeAt(0))),EngineBridge,SongDSP,trackFileWorker,makeTrackFiles}')({synth});
const sr=48000,tone=rate=>Int16Array.from({length:4*rate},(_,i)=>Math.round(15500*Math.sin(2*Math.PI*440*(i>>1)/rate)));
const dry=tone(sr),fx={pitch:3,points:[[.4,.475],[.75,.75]]};
const near=(x,y,eps=1e-5)=>assert(Math.abs(x-y)<eps, x+' expected '+y+' ± '+eps);
function pitchAndTime(){
 for(const rate of [24000,44100,48000]){
   const pcm=tone(rate);
   for(const pitch of [-12,-5,0,7,12]){
     const result=R.render(pcm,rate,{pitch,points:[]});
     assert.equal(result.length,pcm.length);
     if(!pitch)assert.equal(result,pcm);
     let crossings=0;
     for(let j=rate/4;j<rate*1.75;j++){
        if(result[2*j-2]<0&&result[2*j]>=0)crossings++;
        assert.equal(result[j*2],result[j*2+1])
     }
     near(crossings/1.5,440*2**(pitch/12),1.8)
   }
 }
 const pulse=new Int16Array(sr*4);pulse[sr*2]=29000;
 const warped=R.render(pulse,sr,{pitch:0,points:[[.5,.65]]});
 const max=warped.reduce((j,v,i)=>Math.abs(v)>Math.abs(warped[j])?i:j,0);
 near(max/(2*sr),1.3,.015);assert.equal(max%2,0);
 assert(!R.valid({pitch:0,points:[[.1,.7],[.4,.6]]}));assert(!R.valid({pitch:13,points:[]}));
 const f=R.mapping(fx.points);
 for(let i=0;i<100;i++)near(f(f(i/100),true),i/100);
 console.log('PASS pitch, duration, stereo alignment and time markers. Transient peak (s)',max/(2*sr))
}
function transport(){
 let state;
 const io=Array.from({length:4},()=>new Float32Array(120)),e=new EngineBridge(mod,sr,m=>{
    if(m.error)throw Error(m.error);if(m.kind==='state')state=m
 });
 const play=n=>{let max=0;while(n--){e.process(io);for(const z of io[0])max=Math.max(max,Math.abs(z))}return max};
 const send=(c,a=0,b=0)=>e.message({kind:'perf',id:5,c,a,b});
 e.message({kind:'track',params:[],id:0,pcm:dry,sr,bpm:120,offset:0});
 for(const [x,want] of [[0,.5],[.25,.75],[.5,1],[.75,1.5],[1,2]]){
    const r=deckRate(x);near(r,want);near(ratePosition(r),x);assert.equal(rateLabel(r),String(100*want)+'%');
    e.message({kind:'ctrl',id:0,c:2,a:r});near(e.e.readDJ(0,2),want)
 }
 e.message({kind:'padBuffer',id:5,sr,pcm:dry,settings:[[3,1,0],[4,1,0],[5,0,0],[6,9600,sr]]});
 send(0,1);assert(play(40)>.01);near(e.e.getPerf(16),14400,2);assert(state.performance[16]>9600);
 send(26,24000,1);play(40);near(e.e.getPerf(16),28800,2);
 send(4,2);send(26,100,1);play(40);near(e.e.getPerf(16),19200,2);
 send(5,2);send(4,1);send(26,45600,1);play(40);near(e.e.getPerf(16),12000,2);
 send(7);play(60);
 const p=T.empty(),media=T.media('preview',R.render(dry,sr,fx),sr);p.clips.push(T.clip(media,0,0));
 e.message({kind:'audition',key:'test',project:p,media,offset:.1});assert(play(100)>.01);
 assert(state.preview.playing&&state.preview.key==='test');near(state.preview.t,.35,.05);
 e.message({kind:'audition'});play(60);assert.equal(state.preview,null);
 console.log('PASS tempo endpoints and centre, pad playback, seek, pitch, loop, preview audio and clock')
}
async function tracks(){
 const {p,bank}=T.demo(true);B.identify(p);
 const sel=[0,4],checked=new Set(sel.map(k=>p.tracks[k].laneKey));
 const base=T.copy(p);B.apply(base,sel,'adjust',{delta:.1,pan:.5,gain:.73,fo:.2});
 near(base.tracks[0].gain,.73);near(base.tracks[4].gain,.73);near(base.tracks[1].gain,p.tracks[1].gain);
 assert(base.clips.filter(c=>sel.includes(c.row)).every(c=>c.t>=.1&&c.fo===Math.min(.2,c.len)));T.check(base,bank);
 B.apply(base,sel,'duplicate');B.identify(base);assert.deepEqual(B.indexes(base,checked),sel);T.check(base,bank);
 B.apply(base,[7,8],'delete');assert.equal(base.tracks.length,7);T.check(base,bank);
 B.apply(base,sel,'split',{at:1.1});assert.equal(base.clips.length,p.clips.length+2);T.check(base,bank);
 B.apply(base,[1],'delete');assert.deepEqual(B.indexes(base,checked),[0,3]);T.check(base,bank);
 const write=async(mode)=>{
    const msgs=[],self={postMessage:m=>msgs.push(m)};
    new Function('self',SongDSP.toString()+'\n'+makeTrackFiles.toString()+'\n('+trackFileWorker.toString()+')()')(self);
    self.onmessage({data:{project:p,media:[...bank.values()],mode,row:0,selection:sel}});
    const res=msgs.pop();assert(!res.error,res.error);assert(res.name.includes('_Selected'));
    const raw=Buffer.from(await res.blob.arrayBuffer());
    assert.equal(raw.readUInt16LE(raw.length-12),2);assert(raw.includes('01_Kick.wav'));
    assert(raw.includes('05_Electric Keys.'+(mode==='native'?'mid':'wav')));
    if(process.argv[2])fs.writeFileSync(path.join(process.argv[2],res.name),raw);
 };
 await write('native');await write('stems');
 const mix=async rows=>Buffer.from(await F.render(p,bank,'mix',0,sr,()=>{},rows).blob.arrayBuffer());
 const orig=await mix(sel);p.tracks[1].solo=true;assert(orig.equals(await mix(sel)));assert(!orig.equals(await mix(null)));
 const q=T.empty(),m=T.media('Pitch',R.render(dry,sr,fx),sr);
 Object.assign(m,{fx,dry});q.clips.push({...T.clip(m,0,0),amp:.86,fi:.15,fo:.1});
 T.split(q,q.clips[0].id,1);const bundle=new Map([[m.id,m]]);
 T.check(q,bundle);const loaded=await T.parse(T.pack(q,bundle));
 const back=loaded.bank.get(m.id);
 assert.deepEqual(back.fx,fx);assert.deepEqual(back.pcm,m.pcm);assert.deepEqual(back.dry,m.dry);
 assert.deepEqual(loaded.p.clips,q.clips);
 const wav=async project=>Buffer.from(await F.render(project,bundle,'wav',0).blob.arrayBuffer());
 const wet=await wav(q);assert.equal(wet.length,44+8*sr);
 m.pcm=m.dry;assert(!wet.equals(await wav(q)));
 console.log('PASS checked edits, track identity, selected mix and ZIP workers, edited WAV, split and project restore')
}
(async()=>{pitchAndTime();transport();await tracks()})().catch(e=>{console.error(e.stack.slice(0,850));process.exitCode=1})
