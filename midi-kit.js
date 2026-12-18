'use strict';
// MIDI notes are [quarter-note position, duration, pitch, velocity, channel 0..15].
const MidiKit=(()=>{
 const meters=['2/4','3/4','4/4','5/4','6/4','2/2','3/8','5/8','6/8','7/8','9/8','12/8'];
 const bar=p=>{const [n,d]=(p.meter||'4/4').split('/');return n*4/d};
 const patches=['일렉트릭 피아노','베이스','스트링','플럭','신스 리드','드럼 키트'];
 const programs=[4,33,48,25,80,0];
 const clamp=(x,l,h)=>Math.max(l,Math.min(h,x));
 const pitch=n=>['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'][n%12]+(Math.floor(n/12)-1);
 const empty=(bpm=120)=>({name:'새 MIDI',bpm,bars:4,patch:0,notes:[]});
 function demo(){
   const p=empty();p.name='Night Walk';p.resolution=8;p.key=-1;p.minor=true;
   [[50,57,60,65],[46,53,57,62],[41,48,52,57],[48,55,58,64]].forEach((chord,j)=>{
      chord.forEach((n,i)=>{p.notes.push([j*4+i*.025,i?1.65:3.6,n,73+i*3,0]);if(i)p.notes.push([j*4+2.5,i===3?.46:.72,n,67,0])});
      [chord[3]+7,chord[3]+5,chord[3]+2,chord[3]].forEach((n,i)=>p.notes.push([j*4+[0,1,1.5,3][i],[.8,.4,.9,.7][i],n,105-i*4,0]))
   });return p
 }
 function check(p){
    const good=(x,a,b)=>Number.isFinite(x)&&x>=a&&x<=b;
    if(!p||typeof p.name!=='string'||p.name.length>100||!good(p.bpm,40,240)||!Number.isInteger(p.bars)||!good(p.bars,1,128)||!Number.isInteger(p.patch)||!good(p.patch,0,5)||!Array.isArray(p.notes)||p.notes.length>8192)throw Error('피아노 롤은 40~240 BPM, 1~128마디, 8,192음까지 지원합니다.');
    if((p.minor!=null&&typeof p.minor!=='boolean')||(p.meter!=null&&!meters.includes(p.meter))||(p.key!=null&&(!Number.isInteger(p.key)||Math.abs(p.key)>7))||(p.clef!=null&&!['auto','treble','bass','grand'].includes(p.clef))||(p.resolution!=null&&![8,16,32].includes(p.resolution)))throw Error('박자, 조표 또는 보표 설정을 확인하세요.');
    const total=p.bars*bar(p);
    for(const n of p.notes)if(!Array.isArray(n)||n.length!==5||!good(n[0],0,total-.000001)||!good(n[1],.000001,total)||n[0]+n[1]>total+.000001||!Number.isInteger(n[2])||!good(n[2],0,127)||!Number.isInteger(n[3])||!good(n[3],1,127)||!Number.isInteger(n[4])||!good(n[4],0,15))throw Error('음표가 편집 범위를 벗어났습니다.');
    return p
 }
 // Snap to each measure's downbeat. Partial strength keeps some of the original groove.
 function quantize(score,ids,grid,part='both',strength=100){
    check(score);
    if(!grid||!score.notes.length)return 0;
    if(![1,.5,1/3,.25,.125].includes(grid)||!['both','start','length'].includes(part)||
       !(strength>=1&&strength<=100))throw Error('퀀타이즈 설정을 확인하세요.');
    const size=bar(score),end=size*score.bars,selected=ids?.size?ids:null;
    const snap=t=>Math.round(t/grid)*grid;
    const blend=(t,u)=>t+(u-t)*(strength/100);
    let count=0;
    for(const [i,n] of score.notes.entries()){
       if(selected&&!selected.has(i))continue;
       const [t,d]=n,base=Math.floor(t/size)*size;
       let pos=part==='length'?t:blend(t,base+Math.min(size,snap(t-base)));
       let dur=part==='start'?d:blend(d,Math.max(grid,snap(d)));
       // Start-only edits preserve note length, even when the onset is near the end of the song.
       if(part!=='length')pos=Math.min(pos,end-(part==='start'?d:Math.min(grid,dur)));
       dur=Math.min(dur,end-pos);
       if(Math.abs(pos-t)>1e-8||Math.abs(dur-d)>1e-8){n[0]=Math.max(0,pos);n[1]=dur;count++}
    }
    return count
 }
 function appendScore(current,addition){
    check(current);check(addition);
    if((current.meter||'4/4')!==(addition.meter||'4/4'))throw Error('기존 악보와 같은 박자표로 맞춰 주세요.');
    const from=bar(current)*current.bars,notes=current.notes.concat(addition.notes.map(([x,...n])=>[x+from,...n]));
    return check({...current,bars:current.bars+addition.bars,notes})
 }
 function parse(buffer,name='MIDI'){
   const a=new Uint8Array(buffer);
   let pos=0,end=a.length;
   function bad(){throw Error('지원하지 않거나 손상된 MIDI 파일입니다. 표준 형식 0·1, PPQN 파일을 사용하세요.')}
   const next=()=>{if(pos>=end)bad();return a[pos++]};
   const word=()=>256*next()+next(),long=()=>65536*word()+word(),tag=()=>String.fromCharCode(next(),next(),next(),next());
   const vl=()=>{let v=0;for(let i=0;i<4;i++){const n=next();v=128*v+(n&127);if(n<128)return v}bad()};
   if(a.length>8*1024**2||tag()!=='MThd')bad();
   const header=long(),fmt=word(),tracks=word(),ppq=word();
   if(fmt>1||!tracks||tracks>256||ppq<=0||ppq>=32768||header<6)bad();
   pos=8+header;const score=empty();score.name=name.replace(/\.midi?$/i,'').slice(0,70)||'MIDI';
   let max=0,tempo=false,program=false,polytempo=false,signature=false;
   for(let j=0;j<tracks;j++){
     end=a.length;if(tag()!=='MTrk')bad();const length=long();end=pos+length;if(end>a.length)bad();
     let tick=0,status=0;const active=new Map(),sustain=new Set();
     function finish(id){
        const n=active.get(id);if(!n)return;
        const d=tick/ppq-n[0];
        if(d>0)score.notes.push([n[0],d,n[1],n[2],n[3]]);
        if(score.notes.length>8192)throw Error('음표가 8,192개를 초과했습니다.');
        max=Math.max(max,tick/ppq);active.delete(id)
     }
     while(pos<end){
       tick+=vl();let s=next();if(s<128){pos--;if(!status)bad();s=status}
       if(s===255||s===240||s===247){
         status=0;const type=s===255?next():-1,sz=vl(),to=pos+sz;if(to>end)bad();
         if(type===81&&sz===3){
           const us=next()*65536+next()*256+next();if(us===0)bad();
           if(!tempo){score.bpm=clamp(Math.round(600000000/us)/10,40,240);tempo=true}
           else polytempo=true;
         }
         if(type===88&&sz>=2){
           const m=a[pos]+'/'+(2**a[pos+1]);if(!score.meter&&meters.includes(m)&&!tick)score.meter=m;else if(m!==(score.meter||'4/4'))signature=true
         }
         if(type===89&&sz>=2){
           const v=a[pos]>127?a[pos]-256:a[pos];
           if(!tick&&score.key==null&&Math.abs(v)<=7){score.key=v;score.minor=a[pos+1]===1}else signature=true
         }
         pos=to;if(type===47){max=Math.max(max,tick/ppq);break}continue
       }
       if(s>=240)bad();status=s;
       const kind=s>>4,ch=s&15,n=next(),v=kind===12||kind===13?0:next();if(n>127||v>127)bad();
       const id=n+128*ch;
       if(kind===9&&v){finish(id);active.set(id,[tick/ppq,n,v,ch,false])}
       else if(kind===8||kind===9){
          if(sustain.has(ch)&&active.has(id))active.get(id)[4]=true;else finish(id)
       }else if(kind===11&&n===64){
          if(v>=64)sustain.add(ch);else{sustain.delete(ch);for(const [k,h] of active)if(h[3]===ch&&h[4])finish(k)}
       }else if(kind===12&&ch!==9&&!program){score.patch=Math.max(0,programs.indexOf(n));program=true}
     }
     for(const id of active.keys())finish(id);pos=end
   }
   if(!score.notes.length)throw Error('MIDI 음표를 찾지 못했습니다.');
   score.bars=Math.max(1,Math.ceil(max/bar(score)-1e-8));score.notes.sort((a,b)=>a[0]-b[0]);
   if(score.notes.every(n=>n[4]===9))score.patch=5;
   return {score:check(score),simplified:polytempo||signature||tracks>1}
 }
 function encode(score){
   check(score);if(!score.notes.length)throw Error('내보낼 음표가 없습니다.');
   const ppqn=960,events=[],bytes=[];
   const word=n=>[n>>8&255,n&255],long=n=>[...word(n>>>16),...word(n)];
   const put=(tick,priority,...data)=>events.push({tick,priority,data});
   const us=Math.round(6e7/score.bpm);
   put(0,0,255,81,3,us>>16,(us>>8)&255,us&255);const [beats,unit]=(score.meter||'4/4').split('/').map(Number);
   put(0,0,255,88,4,beats,Math.log2(unit),unit===8&&beats%3===0&&beats>3?36:24,8);
   if(score.key!=null)put(0,0,255,89,2,score.key&255,+!!score.minor);
   const label=Array.from(new TextEncoder().encode(score.name)).slice(0,126);put(0,0,255,3,label.length,...label);
   const channels=new Set(),seen=new Map();
   for(const [s,d,n,v,channel] of score.notes.slice().sort((a,b)=>a[0]-b[0]||a[4]-b[4]||a[2]-b[2])){
     const c=score.patch===5?9:channel,t=Math.round(s*ppqn),to=Math.max(t+1,Math.round((s+d)*ppqn));
     if(!channels.has(c)&&c!==9){put(0,0,192+c,programs[score.patch]);channels.add(c)}
     const id=n+128*c,prev=seen.get(id);
     if(prev&&prev.off.tick>t){
        if(prev.on.tick===t){prev.off.tick=Math.max(prev.off.tick,to);prev.on.data[2]=Math.max(prev.on.data[2],v);continue}
        prev.off.tick=t;
     }
     put(t,2,144+c,n,v);const on=events.at(-1);put(to,1,128+c,n,0);
     seen.set(id,{on,off:events.at(-1)})
   }
   put(score.bars*bar(score)*ppqn,3,255,47,0);events.sort((a,b)=>a.tick-b.tick||a.priority-b.priority);
   let last=0;for(const e of events){
      let v=e.tick-last;const delta=[v&127];while((v>>=7))delta.unshift(128|(v&127));
      bytes.push(...delta,...e.data);last=e.tick
   }
   return new Uint8Array([77,84,104,100,0,0,0,6,0,0,0,1,...word(ppqn),77,84,114,107,...long(bytes.length),...bytes])
 }
 return {empty,check,parse,encode,quantize,appendScore,demo,pitch,patches,meters,bar}
})();
// Local monophonic pitch tracking and transient extraction. Runs off the UI thread.
function midiAudioWorker(){
 function transcribe(pcm,sr,bpm,drums,sensitivity){
   const rate=12000,step=120,beat=60/bpm,len=Math.floor(pcm.length/2*rate/sr);
   const a=new Float32Array(len+1024),power=new Float32Array(Math.ceil(len/step)),hi=new Float32Array(power.length);
   let peak=0;
   for(let i=0;i<len;i++){
     const j=Math.floor(i*sr/rate),end=Math.max(j+1,Math.floor((i+1)*sr/rate));let v=0;
     for(let k=j;k<end;k++)v+=(pcm[2*k]+pcm[2*k+1])/65536;
     a[i]=v/(end-j);power[Math.floor(i/step)]+=a[i]*a[i];hi[Math.floor(i/step)]+=Math.abs(a[i]-(a[i-1]||0))
   }
   for(let i=0;i<power.length;i++){
     power[i]=Math.sqrt(power[i]/step);peak=Math.max(peak,power[i]);
   }
   if(peak<.0001)throw Error('입력 소리가 너무 작습니다.');
   const min=peak*(.006+.2*(1-sensitivity)**2),notes=[];
   const note=(from,to,n,loud,ch=0)=>{
     if(to>from)notes.push([from*.01/beat,(to-from)*.01/beat,n,Math.max(18,Math.min(127,Math.round(117*Math.sqrt(loud/peak)))),ch])
   };
   if(drums){
      let prior=-10;
      for(let i=0;i<power.length;i++){
        let local=0;for(let j=1;j<=6;j++)local+=power[i-j]||0;
        if(i-prior<6||power[i]<min||power[i]<local/6*(2.7-1.35*sensitivity)+min*.35)continue;
        let k=i;for(let j=i;j<i+4&&j<power.length;j++)if(power[j]>power[k])k=j;
        const brightness=hi[k]/(step*power[k]);
        note(i,Math.min(i+6,power.length),brightness<.105?36:brightness>.78?42:38,power[k],9);
        prior=i
      }
      return notes
   }
   // YIN difference with cumulative normalization and parabolic lag refinement.
   const d=new Float32Array(268),track=new Int16Array(power.length);let last=-1;
   for(let t=0;t<power.length;t+=2){
     if(t%400===0)self.postMessage({progress:t/power.length});
     if(power[t]<min)continue;
     const base=Math.max(0,t*step-144);let sum=0,pick=-1;
     for(let lag=1;lag<267;lag++){
        let diff=0;for(let k=base;k<base+384;k+=2){const z=a[k]-a[k+lag];diff+=z*z}
        sum+=diff;d[lag]=sum?diff*lag/sum:1;
        if(lag>=10&&d[lag-1]<.095+.21*sensitivity&&d[lag]>d[lag-1]){pick=lag-1;break}
     }
     if(pick<0)continue;
     const w=d[pick-1]+d[pick+1]-2*d[pick],f=rate/(pick+(w?.5*(d[pick-1]-d[pick+1])/w:0));
     const n=Math.round(69+12*Math.log2(f/440));
     if(n>=28&&n<=89){track[t]=track[t+1]=n;last=n}
   }
   let cur=0,on=0,loud=0;
   for(let t=0;t<=track.length;t++){
      const n=track[t]||0;
      const hit=cur===n&&t-on>=9&&power[t]>Math.max(min*2,2.35*(power[t-3]||0));
      if(n!==cur||hit){
          if(!hit&&cur&&n!==cur&&track[t+2]===cur)continue;
          if(cur&&t-on>=5)note(on,t,cur,loud);
          cur=n;on=t;loud=0
      }
      loud=Math.max(loud,power[t]||0)
   }
   return notes
 }
 self.onmessage=({data:m})=>{
   try{
     if(m.source){
        const notes=transcribe(m.source,m.sr,m.bpm,m.drums,m.sensitivity);self.postMessage({notes});return
     }
     const s=m.score,sr=24000,e=new PianoSynth(sr);e.command({op:'data',score:s});e.command({op:'play'});
     const count=e.end,pcm=new Int16Array(count*2),l=new Float32Array(1024),r=new Float32Array(1024);
     for(let p=0;p<count;p+=1024){
        const n=Math.min(1024,count-p);e.block(l,r,n);
        for(let k=0;k<n;k++){
           const fade=Math.min(1,(count-p-k)/192);
           pcm[(p+k)*2]=Math.round(l[k]*32767*fade);pcm[(p+k)*2+1]=Math.round(r[k]*32767*fade)
        }
        if(p%131072===0)self.postMessage({progress:p/count})
     }
     self.postMessage({pcm,sr},[pcm.buffer])
   }catch(e){self.postMessage({error:e.message})}
 }
}
