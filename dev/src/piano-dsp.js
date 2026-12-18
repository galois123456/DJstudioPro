// Small deterministic polyphonic instrument. One score unit is a quarter note.
class PianoSynth{
 constructor(sr,send=()=>{}){
   this.sr=sr;this.send=send;this.voices=[];this.pos=0;this.loop=false;this.rolling=false;this.armed=false;
   this.patch=0;this.notes=[];this.bpm=120;this.event=0;this.bar=0;this.start=0;this.stop=sr*8;
   this.measure=4;this.pulse=1;this.step=sr/2;this.click=false;this.end=sr*8;this.count=false;
   this.sine=Float32Array.from({length:4096},(_,i)=>Math.sin(i*Math.PI/2048));
 }
 note(id,n,v,dur,chan=0,late=0){
   if(this.voices.length>=48)this.voices.shift();
   const patch=chan===9?5:this.patch;
   const f=440*2**((n-69)/12),inc=f*4096/this.sr;
   const gain=Math.sqrt(v/127)*[.21,.29,.17,.23,.16,.48][patch];
   const release=patch===2?.22:patch===5?.02:.052;
   this.voices.push({id,n,chan,v,start:this.pos,record:id!=null&&this.armed&&this.pos>=0,
     patch,inc,phase:late*inc,age:late,dur:dur,amp:gain,rel:1/(release*this.sr),tail:1,
     seed:471+n,pan:(n-60)/260})
 }
 off(voice){
   if(voice.record){
     const x=voice.start/this.step,len=Math.max(1/48,(this.pos-voice.start)/this.step);
     if(x<this.end/this.step)this.send({kind:'rollNote',note:[x,Math.min(len,(this.end-voice.start)/this.step),voice.n,voice.v,voice.chan]});
     voice.record=false;
   }
   voice.dur=Math.min(voice.dur,voice.age);
 }
 finish(){
   for(const v of this.voices)this.off(v);
   if(this.armed)this.send({kind:'rollEnd'});
   this.rolling=this.armed=false
 }
 index(){
   this.event=0;
   this.voices=this.voices.filter(v=>v.id!=null);
   while(this.event<this.notes.length){
      const [s,d,n,v,ch]=this.notes[this.event],late=this.pos-Math.round(s*this.step);
      if(late<=0)break;
      if(late<d*this.step)this.note(null,n,v,Math.round(d*this.step),ch,late);
      this.event++;
   }
 }
 command(m){
   switch(m.op){
     case 'data':{
       const p=m.score,beat=this.pos/this.step;this.patch=p.patch;this.step=this.sr*60/p.bpm;
       this.bpm=p.bpm;this.notes=p.notes.slice().sort((a,b)=>a[0]-b[0]);
       const [num,den]=(p.meter||'4/4').split('/').map(Number);
       this.measure=num*4/den;this.pulse=den===8&&num%3===0&&num>3?1.5:4/den;
       this.end=Math.round(p.bars*this.measure*this.step);this.pos=Math.min(this.end,Math.round(beat*this.step));
       this.loop=!!m.loop;this.click=!!m.click;if(this.rolling)this.index();break
     }
     case 'seek':this.pos=Math.round(m.beat*this.step);if(this.rolling)this.index();break;
     case 'play':
       this.rolling=true;this.armed=!!m.record;
       if(this.pos>=this.end||this.pos<0)this.pos=0;
       if(m.record&&m.countIn&&this.pos===0)this.pos=-Math.round(this.measure*this.step);
       this.index();break;
     case 'stop':case 'pause':this.finish();if(m.op==='stop'||this.pos<0)this.pos=0;break;
     case 'on':
       for(const v of this.voices)if(v.id===m.id)this.off(v);
       this.note(m.id,m.n,m.vel,m.seconds?m.seconds*this.sr:Infinity,m.ch||0);break;
     case 'off':for(const v of this.voices)if(v.id===m.id)this.off(v);break;
     case 'hush':for(const v of this.voices)if(v.id!=null)this.off(v);break
   }
 }
 block(left,right,len){
    const S=this.sine,sr=this.sr,voices=this.voices;
    for(let i=0;i<len;i++){
      let l=0,r=0;
      if(this.rolling){
        while(this.event<this.notes.length&&Math.round(this.notes[this.event][0]*this.step)<=this.pos){
           const [,d,n,v,ch]=this.notes[this.event++];
           this.note(null,n,v,Math.round(d*this.step),ch)
        }
        if(this.click||this.pos<0){
           const beat=Math.floor(this.pos/(this.step*this.pulse)),t=(this.pos-beat*this.step*this.pulse)/sr;
           if(t<.042)l=r=.15*Math.exp(-100*t)*S[Math.floor(4096*(beat%(this.measure/this.pulse)?1050:1540)*t)&4095]
        }
      }
      for(let k=voices.length-1;k>=0;k--){
        const v=voices[k],t=v.age/sr,phase=v.phase,a=S[phase&4095];
        if(v.age>=v.dur)v.tail-=v.rel;
        if(v.tail<=0){voices[k]=voices[voices.length-1];voices.pop();continue}
        let x,env,inc=v.inc;
        switch(v.patch){
          case 0:x=.85*a+.33*S[(phase*2.002)&4095]+.17*S[(phase*3.009)&4095]+.1*S[(phase*4.021)&4095]/(1+10*t);
             env=Math.min(1,t*310)/((1+1.7*t)*(1+t*.38));break;
          case 1:x=.96*a+.27*S[(phase*2)&4095]+.12*S[(phase*3)&4095];env=Math.min(1,130*t)/(1+.48*t);break;
          case 2:x=.59*a+.53*S[(phase*1.003)&4095]+.31*S[(phase*1.998)&4095]+.11*S[(phase*3.98)&4095];env=Math.min(1,t*6.5);break;
          case 3:x=a+.58*S[(phase*2.001)&4095]+.33*S[(phase*5.01)&4095];env=Math.min(1,500*t)/((1+5*t)*(1+4*t));break;
          case 4:x=.65*a+.45*S[(phase*2)&4095]+.31*S[(phase*3)&4095]+.25*S[(phase*4)&4095]+.2*S[(phase*5)&4095];env=Math.min(1,125*t)*.75;break;
          default:{
            v.seed=(Math.imul(1664525,v.seed)+1013904223)|0;
            const rnd=v.seed/2147483648, kick=v.n<=36,sn=v.n<41;
            inc=4096*(kick?48+122/(1+160*t):sn?187:6890)/sr;
            x=kick?a:sn?.43*a+.69*rnd:(.72*rnd+.18*a);
            env=Math.min(1,1400*t)/(1+(kick?14:sn?24:v.n===46?18:72)**2*t*t);
          }
        }
        v.phase+=inc;v.age++;const z=x*env*v.amp*v.tail;
        l+=z*(1-v.pan);r+=z*(1+v.pan)
      }
      left[i]=SongDSP.limit(l);right[i]=SongDSP.limit(r);
      if(this.rolling&&++this.pos>=this.end){
         if(this.loop&&!this.armed){this.pos=0;this.event=0;for(const v of voices)if(v.id==null)this.off(v)}
         else this.finish()
      }
    }
 }
 state(){return {beat:this.pos/this.step,play:this.rolling,rec:this.armed}}
}
