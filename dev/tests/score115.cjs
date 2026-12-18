'use strict';
// Node 22+. The fixture is a zlib-compressed, 1760px wide 8-bit scan of the printed exercise.
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict');
const at=n=>path.resolve(__dirname,n),read=n=>fs.readFileSync(at('../../'+n+'.js'),'utf8');
const {M,K,D,T,PianoSynth,SheetExport,sheetExercise,scannedScore,scanMusic,midiAudioWorker}=new Function(
  ['engine','midi-kit','arrange-core','notation-core','engravings','score-render','read-score','score'].map(read).join('\n')+
  '\nreturn {M:MidiKit,K:ScoreKit,D:ScoreDraw,T:SongTools,PianoSynth,SheetExport,sheetExercise,scannedScore,scanMusic,midiAudioWorker}')();
const fixture=sheetExercise();
function sound(score){
 let result;const self={postMessage:m=>{if(m.progress==null)result=m}};
 new Function('self','PianoSynth','('+midiAudioWorker.toString()+')()')(self,PianoSynth);
 self.onmessage({data:{score}});if(result.error)throw Error(result.error);return result
}
function verify(p){
 const saved=JSON.stringify(p),k=K.project(p),d=D.layout(k),xml=K.musicXML(p);
 assert.equal(saved,JSON.stringify(p));assert.equal(k.measures.length,p.bars);
 assert.equal(d.bars.length,p.bars);assert.equal(k.notes.length,p.notes.length);
 assert(!/NaN|undefined/.test(xml));
 for(const bar of k.measures)for(const s of bar.staves)for(const lane of s.voices){
   let cur=0;for(const e of lane){assert.equal(e.t,cur);assert(e.idx>=0&&e.d>0);cur+=e.d}
   assert.equal(cur,k.len)
 }
 const hit=new Set();
 for(let j=0;j<d.pages.length;j++){
    const page=D.page(d,j);assert(!/NaN|undefined|Infinity/.test(page));assert(d.pages[j].h<=D.H);
    for(const m of page.matchAll(/data-ni="(\d+)"/g))hit.add(+m[1]);
    assert(!D.page(d,j,false).includes('data-ni='))
 }
 assert.equal(hit.size,p.notes.length);return {k,d,xml}
}
function quant(){
 const p={...M.empty(120),bars:1,notes:[[.08,.65,60,88,0],[1.21,.43,73,52,1],[3.99,.01,62,100,0]]};
 assert.equal(M.quantize(p,new Set([0]),.25,'start',50),1);assert.equal(p.notes[0][0],.04);assert.equal(p.notes[0][1],.65);
 assert.equal(p.notes[1][0],1.21);assert.equal(M.quantize(p,new Set([1]),.25,'length'),1);assert.equal(p.notes[1][0],1.21);
 assert.equal(p.notes[1][1],.5);M.quantize(p,new Set(),.25);assert.deepEqual(p.notes,[[0,.75,60,88,0],[1.25,.5,73,52,1],[3.75,.25,62,100,0]]);
 assert.equal(M.quantize(p,new Set(),.25),0);assert.equal(M.quantize(p,null,0),0);
 const t={...M.empty(),bars:1,notes:[0,.35,.7].map((x,i)=>[x,.29,60+i*2,87,0])};
 M.quantize(t,null,1/3);const {xml}=verify(t);
 assert.equal((xml.match(/<actual-notes>3/g)||[]).length,3);assert(xml.includes('<tuplet type="start"'));assert(xml.includes('<tuplet type="stop"'));
 assert.equal(M.parse(M.encode(t)).score.notes[2][0],2/3);
 console.log('PASS quantize selection, strength, start-only, length-only, end guard, eighth-note triplets');
}
async function core(){
 const piece={...M.empty(),name:'Piano & <Clips>',meter:'3/4',key:-3,minor:true,bars:2,clef:'grand',resolution:16,
   notes:[[0,3,48,65,0],[0,1,60,86,0],[0,1,64,65,0],[.5,1.5,67,88,1],[2.5,1,72,110,0],[4.008,.6,53,99,2]]};
 const {xml,k,d}=verify(piece);
 for(const str of ['Piano &amp; &lt;Clips&gt;','<backup>','<chord/>','<tie type="start"/>','<tie type="stop"/>','<dot/>','<rest','<mode>minor</mode>'])assert(xml.includes(str),str);
 const b=d.bars[1],s=b.sys;
 const hit=D.locate(d,s.page,b.xs[0],s.y+s.ss[0].y+5*D.S);
 assert.equal(hit.tick,k.len);assert.equal(K.fromLine(hit.line),60);
 for(let key=-7;key<=7;key++)for(let x=0;x<=127;x++){
    const h=K.pitch(x,key);assert.equal(K.fromLine(h.line,key,h.alter),x)
 }
 for(const [i,meter] of M.meters.entries()){
    const p={...piece,meter,key:i-6,minor:!!(i%2),bars:6};const x=M.parse(M.encode(p)).score;
    for(const field of ['meter','key','minor','bars'])assert.equal(x[field],p[field],field);
    verify(p);const synth=new PianoSynth(48000);
    synth.command({op:'data',score:p});assert.equal(synth.end,p.bars*M.bar(p)*24000);
    synth.command({op:'play',record:true,countIn:true});assert.equal(synth.pos,-M.bar(p)*24000)
 }
 for(const fail of [{minor:5},{key:-8},{resolution:9},{clef:'X'},{meter:'0/8'}])assert.throws(()=>M.check({...piece,...fail}));
 const long={...piece,bars:128,notes:Array.from({length:128},(_,i)=>[i*3,1,60+i%12,90,0])};
 assert(verify(long).d.pages.length>1);verify(M.demo());verify(M.empty());
 const {pcm,sr}=sound(piece);assert.equal(pcm.length,2*3*sr);assert(pcm.some(x=>Math.abs(x)>1000));
 const m=T.media('Piano',pcm,sr);m.score=piece;
 const bank=new Map([[m.id,m]]),song=T.empty();song.clips.push(T.clip(m,0,0));
 const result=await T.parse(T.pack(song,bank));assert.deepEqual(result.bank.get(m.id).score,piece);
 console.log('PASS 12 meters, key signatures, ties, chords, independent voices, cursor, multipage SVG, 3/4 audio, .djmix')
}
function recognize(){
 const gray=zlib.inflateSync(fs.readFileSync(at('first-light.gray.z'))),w=1760,h=gray.length/w;
 const opts={meter:'4/4',key:0,bpm:120,clef:'auto',name:'First Light'};
 const r=scanMusic({gray,w,h});assert.equal(r.staves.length,2);
 const p=scannedScore(r,opts);assert.equal(p.bars,8);
 assert.deepEqual(p.notes.map(n=>n.slice(0,3)),fixture.notes.map(n=>n.slice(0,3)));
 r.notes[0].adjust=1;r.notes[1].delay=.5;r.notes[1].d=.5;
 const joined=M.appendScore(fixture,p);
 assert.equal(joined.notes.length,46);assert.equal(joined.bars,16);
 assert.equal(joined.notes[23][0],32);assert.equal(fixture.notes.length,23);
 assert.throws(()=>M.appendScore(fixture,{...p,meter:'6/4'}));
 assert.throws(()=>M.appendScore({...fixture,bars:128},p));
 const fixed=scannedScore(r,opts);assert.equal(fixed.notes[0][2],61);assert.deepEqual(fixed.notes[1].slice(0,2),[1.5,.5]);
 assert.throws(()=>scanMusic({w:230,h:160,gray:new Uint8Array(230*160).fill(255)}));
 console.log('PASS scan from pixels: 2 staves, 8 measures, 23 pitches/durations/onsets, user corrections and blank rejection')
}
(async()=>{
 quant();await core();recognize();
 const blob=SheetExport.pdf([Uint8Array.of(1),Uint8Array.of(2)],1,1);
 const out=Buffer.from(await blob.arrayBuffer()).toString('latin1');
 assert(out.includes('/Count 2'));assert(out.slice(+out.match(/startxref\n(\d+)/)[1]).startsWith('xref'));
 const bytes=M.encode(fixture);assert.equal(M.parse(bytes).score.notes.length,23);
 if(process.argv[2]){fs.writeFileSync(process.argv[2]+'.mid',bytes);fs.writeFileSync(process.argv[2]+'.musicxml',K.musicXML(fixture))}
 console.log('PASS PDF index and sample MIDI')
})().catch(e=>{console.error(e);process.exitCode=1})

