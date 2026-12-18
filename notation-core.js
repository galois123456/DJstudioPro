'use strict';
// All roll events use quarter-note time. Notation views project to 24 ticks per quarter, enough for straight 32nds and eighth triplets.
const ScoreKit=(()=>{
 const D=24,natural=[0,2,4,5,7,9,11],order=[3,0,4,1,5,2,6],pitchNames='CDEFGAB';
 const major=['C♭','G♭','D♭','A♭','E♭','B♭','F','C','G','D','A','E','B','F♯','C♯'];
 const minor=['A♭','E♭','B♭','F','C','G','D','A','E','B','F♯','C♯','G♯','D♯','A♯'];
 const clefs={auto:'자동 보표',grand:'피아노 대보표',treble:'높은음자리',bass:'낮은음자리'};
 const values=[32,16,8,4,2,1],types=['whole','half','quarter','eighth','16th','32nd'];
 const esc=x=>String(x).replace(/[^\t\n\r\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/gu,'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
 const mod=(x,d)=>(x%d+d)%d;
 const keyName=p=>(p.minor?minor:major)[(p.key||0)+7]+(p.minor?'m':'');
 const degree=(key,i)=>{const j=order.indexOf(mod(i,7));return key>0?+(j<key):key<0?-(j>=7+key):0};
 const fromLine=(line,key=0,alter=null)=>Math.floor(line/7)*12+natural[mod(line,7)]+(alter??degree(key,line));
 // Staff bottom lines are E4 and G2. Diatonic line 35 is C4 (MIDI 60).
 const bottom=clef=>clef==='F'?25:37;
 function pitch(n,key=0){
   let best=Infinity,result;
   for(let i=Math.floor(n/12)*7-1;i<=Math.floor(n/12)*7+7;i++){
     const alt=n-fromLine(i),pref=degree(key,i);
     if(Math.abs(alt)>1)continue;
     const cost=3*Math.abs(alt-pref)+Math.abs(alt)+(key<0?alt>0:alt<0)*.6;
     if(cost<best){best=cost;result={step:pitchNames[mod(i,7)],oct:Math.floor(i/7)-1,alter:alt,line:i}}
   }
   return result
 }
 function info(p){
   let layout=p.clef||'auto';
   if(layout==='auto'){
     const low=p.notes.some(n=>n[2]<56),high=p.notes.some(n=>n[2]>62);
     layout=low&&high?'grand':low?'bass':'treble'
   }
   const meter=p.meter||'4/4',[num,den]=meter.split('/').map(Number);
   return {layout,staff:layout==='grand'?['G','F']:[layout==='bass'?'F':'G'],num,den,meter,
     beats:MidiKit.bar(p),len:MidiKit.bar(p)*D,unit:(den===8&&num>3&&num%3===0)?36:96/den,
     key:p.key||0,res:p.resolution||16,grid:96/(p.resolution||16)}
 }
 function project(p){
   MidiKit.check(p);
   const k=info(p),max=k.len*p.bars;
   // Only complete quarter beats with exact triplet boundaries use a ternary subdivision.
   const thirds=new Set();
   const beat=t=>Math.floor(t/k.len)*k.len+Math.floor((t%k.len)/D)*D;
   for(const [start,d] of p.notes)for(const time of [start,start+d]){
     const t=Math.round(time*D),origin=beat(t);
     if((t-origin===8||t-origin===16)&&Math.abs(t-time*D)<=.024&&origin%k.len+D<=k.len)thirds.add(origin)
   }
   const grid=t=>thirds.has(beat(t))?8:k.grid;
   const round=t=>{const x=t*D,a=beat(x);return a+Math.round((x-a)/grid(x))*grid(x)};
   const notes=p.notes.map(([start,dur,n,v,ch],id)=>{
     const a=Math.min(max-grid(max-1),round(start)),b=Math.min(max,Math.max(a+grid(a),round(start+dur)));
     const staff=k.staff.length>1&&n<60?1:0;
     return {a,b,n,v,ch,id,staff,...pitch(n,k.key)}
   }).sort((a,b)=>a.a-b.a||b.n-a.n||b.b-a.b);
   const measures=Array.from({length:p.bars},(_,bar)=>({bar,staves:k.staff.map(()=>({voices:[],events:[]}))}));
   const groups=new Map();
   for(const n of notes){
     const tag=n.staff+':'+n.a+':'+n.b;
     if(!groups.has(tag))groups.set(tag,{a:n.a,b:n.b,staff:n.staff,heads:[]});
     groups.get(tag).heads.push(n)
   }
   const ends=k.staff.map(()=>[]);
   for(const g of groups.values()){
     const slots=ends[g.staff];let voice=slots.findIndex(t=>t<=g.a);
     if(voice<0)voice=slots.length;
     slots[voice]=g.b;
     for(let bar=Math.floor(g.a/k.len);bar<Math.ceil(g.b/k.len);bar++){
       const st=measures[bar].staves[g.staff];
       const t=bar*k.len;
       st.events.push({v:voice,start:Math.max(0,g.a-t),end:Math.min(k.len,g.b-t),give:g.b>t+k.len,take:g.a<t,heads:g.heads})
     }
   }
   const base=[48,32,24,16,12,8,6,4,3,2,1].map(x=>x*3);
   function split(start,end,g,out,tri){
      while(start<end){
        const left=end-start,rest=!g,offset=start%k.unit;
        let cap=offset&&left>k.unit-offset?k.unit-offset:left;
        for(const t of tri)if(start<t&&t<start+cap)cap=t-start;
        const triplet=tri.has(Math.floor(start/D)*D);
        const d=triplet?8:base.find(n=>n<=cap);
        if(!d||d>left)throw Error('악보 리듬을 나눌 수 없습니다. 표시 단위를 확인하세요.');
        const kind=triplet?3:values.indexOf(d/3),dot=kind<0;
        const idx=dot?values.indexOf(d*2/9):kind;
        out.push({t:start,d,idx,dot,triplet,rest,heads:g?g.heads.map(h=>({...h})):[],
            take:!!g&&(g.take||start>g.start),give:!!g&&(g.give||start+d<end)});
        start+=d
      }
   }
   for(const m of measures)for(const [s,st] of m.staves.entries()){
     const vs=[...new Set(st.events.map(g=>g.v))].sort((a,b)=>a-b);
     if(!vs.length)vs.push(0);
     for(const v of vs){
       const lane=[],tri=new Set(),events=st.events.filter(e=>e.v===v);let t=0;
       for(const e of events)for(const x of [e.start,e.end])if(x%3!==0)tri.add(Math.floor(x/D)*D);
       for(const e of events){split(t,e.start,null,lane,tri);split(e.start,e.end,e,lane,tri);t=e.end}
       if(!t)lane.push({t:0,d:k.len,rest:true,measure:true,heads:[],idx:0,dot:false});
       else split(t,k.len,null,lane,tri);
       const voice=st.voices.length;
       for(const e of lane){
          e.voice=voice;e.multi=vs.length>1;e.staff=s;
          e.up=e.multi?voice%2===0:!e.rest&&(e.heads[0].line+e.heads.at(-1).line)/2<bottom(k.staff[s])+4
       }
       st.voices.push(lane)
     }
     st.events=st.voices.flat().sort((a,b)=>a.t-b.t||a.voice-b.voice);
     const changes=new Map();
     for(const e of st.events)for(const h of e.heads){
       const prev=changes.get(h.line)??degree(k.key,h.line);
       if(!e.take&&prev!==h.alter)h.acc=h.alter;
       if(!e.take)changes.set(h.line,h.alter)
     }
   }
   return {...k,measures,notes,score:p}
 }
 // Each staff/voice covers exactly one measure; chords advance time only once.
 function musicXML(p){
   const model=project(p),{staff,num,den,key,len,measures}=model;
   const instrument=MidiKit.patches[p.patch];
   const out=['<?xml version="1.0" encoding="UTF-8"?>','<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">',
    '<score-partwise version="4.0"><work><work-title>'+esc(p.name)+'</work-title></work>',
    '<identification><encoding><software>DJ Studio Pro v1.16</software></encoding></identification>',
    '<part-list><score-part id="P1"><part-name>'+instrument+'</part-name><score-instrument id="P1-I1"><instrument-name>'+instrument+'</instrument-name></score-instrument>',
    '<midi-instrument id="P1-I1"><midi-channel>'+(p.patch===5?10:1)+'</midi-channel><midi-program>'+[5,34,49,26,81,1][p.patch]+'</midi-program></midi-instrument></score-part></part-list><part id="P1">'];
   for(const m of measures){
      out.push(`<measure number="${m.bar+1}">`);
      if(!m.bar){
        out.push(`<attributes><divisions>${D}</divisions><key><fifths>${key}</fifths><mode>${p.minor?'minor':'major'}</mode></key><time><beats>${num}</beats><beat-type>${den}</beat-type></time><staves>${staff.length}</staves>`);
        staff.forEach((c,i)=>out.push(`<clef number="${i+1}"><sign>${c}</sign><line>${c==='G'?2:4}</line></clef>`));
        out.push(`</attributes><direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>${p.bpm}</per-minute></metronome></direction-type><sound tempo="${p.bpm}"/></direction>`)
      }
      for(const [s,st] of m.staves.entries())for(const [v,lane] of st.voices.entries()){
         if(v||s)out.push(`<backup><duration>${len}</duration></backup>`);
         for(const e of lane)for(const [j,h] of (e.rest?[null]:e.heads).entries()){
            out.push(h?'<note dynamics="'+(h.v*100/90).toFixed(1)+'">':'<note>');
            if(j)out.push('<chord/>');
            if(h)out.push(`<pitch><step>${h.step}</step>${h.alter?'<alter>'+h.alter+'</alter>':''}<octave>${h.oct}</octave></pitch>`);
            else out.push(e.measure?'<rest measure="yes"/>':'<rest/>');
            out.push(`<duration>${e.d}</duration>`);
            const tie=tag=>(e.take?'<'+tag+' type="stop"/>':'')+(e.give?'<'+tag+' type="start"/>':'');
            if(h)out.push(tie('tie'));
            out.push(`<voice>${s*100+v+1}</voice>`);
            if(!e.measure)out.push('<type>'+types[e.idx]+'</type>'+(e.dot?'<dot/>':''));
            if(h&&h.acc!=null)out.push('<accidental>'+['flat','natural','sharp'][h.acc+1]+'</accidental>');
            if(e.triplet)out.push('<time-modification><actual-notes>3</actual-notes><normal-notes>2</normal-notes></time-modification>');
            out.push('<staff>'+(s+1)+'</staff>');
            const bracket=e.triplet&&!j&&e.t%D!==8?'<tuplet type="'+(e.t%D===0?'start':'stop')+'"/>':'';
            const marks=(h?tie('tied'):'')+bracket;
            if(marks)out.push('<notations>'+marks+'</notations>');
            out.push('</note>')
         }
      }
      if(m.bar===p.bars-1)out.push('<barline location="right"><bar-style>light-heavy</bar-style></barline>');
      out.push('</measure>')
   }
   return out.join('\n')+'\n</part></score-partwise>\n'
 }
 return {D,major,minor,clefs,values,esc,keyName,degree,fromLine,bottom,pitch,info,project,musicXML}
})();
