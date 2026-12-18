// Rebuild the included demonstration from the app's original live set.
'use strict';
const fs=require('fs'),path=require('path');
const root=path.resolve(__dirname,'../..');
const read=k=>fs.readFileSync(path.join(root,k+'.js'),'utf8');
const part=(file,start,end)=>{const source=read(file),a=source.indexOf(start),b=source.indexOf(end,a+1);if(a<0||b<0)throw Error(file);return source.slice(a,b)};
const {SongTools:T,LiveKit:K,Remix:R,C,defaults,freshFX,busDefaults,newChannel,stationInit,fresh,portable}=new Function([
  read('engine'),read('live-kit'),read('midi-kit'),read('arrange-core'),
  'const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));',
  part('studio','const defaults=','const decks='),
  part('studio','const freshFX=','const extra='),
  part('studio','const busDefaults=','let bus='),
  part('desk','const names=','let config='),
  'const Remix=(()=>{',part('remix','const names=','const settings='),part('remix','const starters=','let rhythm='),
  'return {initial,slots,synth}})();',
  'const stationInit=(()=>{',part('station','const nums=','const clock='),'return defaults})();',
  'const rack={fx:freshFX()};',part('live','function portable(','async function parseFile('),
  read('project').split('const Projects=')[0],
  'return {SongTools,LiveKit,Remix,C:StudioDocument,defaults,freshFX,busDefaults,newChannel,stationInit,fresh,portable}'
 ].join('\n'))();
const x=K.demo(R.synth),render=T.renderer(x.bpm),config=stationInit(),name='Harbor · Loop Session';
Object.assign(config,{mode:'station',bpm:x.bpm,selected:6,bars:4,mini:true});
const layers=['Kick','Clap','Hi-Hat','Bass','Keys','Pluck'];
const tracks=config.tracks.map((p,i)=>{
 if(i>=layers.length){
   Object.assign(p,{name:i===6?'Sampler':'Keys · MIDI',mask:i===6?64:512});
   return {pos:0,created:0,data:null,old:null,redo:null}
 }
 const clip=x.cells[8*i+2];
 Object.assign(p,{name:layers[i],mask:32,level:[.92,.81,.76,.78,.8,.57][i],pan:[0,.08,-.13,0,-.1,.15][i]});
 const m=render(clip);if(!m.pcm.some(v=>v!==0))throw Error('Silent stem '+i);
 return {pos:0,created:i+1,data:m.pcm,old:null,redo:null}
});
const p=T.empty(name),bank=new Map(),lead=T.midiMedia(T.liveScore(x.cells[50],x.bpm));
p.tracks=[{...T.row('Lead · MIDI',2),kind:'midi'}];bank.set(lead.id,lead);p.clips=[T.clip(lead,0,0)];
const scene={name:'Harbor',config:fresh(),bus:busDefaults(),mixVal:.5,masterVol:.75,channels:Array.from({length:4},(_,i)=>({ch:newChannel(i),values:defaults(),fx:freshFX()}))};
const library=['Midnight Tide','Solar Drift','Violet Air','Rose Atlas'].map((name,id)=>({id,name,key:'demo-v1-'+id,demo:true,bpm:[120,128,116,124][id]}));
const slots=R.slots;slots[0]={...slots[0],name:'Pulse · GATE',mode:1,pcm:x.cells[0].pcm,sr:24000,custom:true};
const doc={
  format:120,name,library,decks:Array(4).fill(null),active:[0,1],side:0,zoom:1,view:'Station',phoneVol:.5,phoneMix:0,muted:false,route:0,
  surfaces:[0,1].map(bank=>({show:!bank,bank,level:1,roll:0})),
  station:{config,sr:24000,tracks},mixer:{expert:false,slot:0,panel:0,page:0,scene,slots:Array(8).fill(null)},
  remix:{slots,rhythm:R.initial(),kit:0,bank:0,selected:0,edit:0,tool:0,chain:false,follow:-1,selectedPreset:0,source:0,tab:0,scope:'preview',target:1},
  live:{file:portable(x),follow:-1,slot:0},
  arrange:{file:T.pack(p,bank),activeRow:0,activeClip:p.clips[0].id,cursor:0,scale:1,panelWidth:0,checked:[],follow:true,auto:false},
  piano:null,recordings:[]
};
(async()=>{
 const file=C.encode(C.validate(doc,24000));
 for(const rate of [44100,48000]){
   const s=C.validate(await C.decode(file),rate);
   const {p}=await T.parse(s.arrange.file);
   if(s.station.tracks[0].data.length!==4*rate||s.station.tracks[3].data.length!==16*rate||p.tracks[0].kind!=='midi')throw Error('example length')
 }
 fs.writeFileSync(path.join(root,'dev/examples/Harbor_Loop.djstudio'),Buffer.from(await file.arrayBuffer()));
 console.log('PASS Harbor_Loop.djstudio · 6 layers + MIDI · 24 → 44.1 / 48 kHz, '+file.size+' bytes')
})().catch(e=>{console.error(e.stack.slice(0,420));process.exitCode=1});
