// Stereo looper. All scheduling and loop positions live on the render clock.
// Source mask: 1 = pre-master mix, 2..512 = isolated pairs, 1024 = device.
class StationDSP {
 constructor(sr,post){
   this.sr=sr;this.post=post;this.clock=0;this.bpm=120;this.count=0;
   this.tracks=Array.from({length:8},(_,i)=>this.blank(i));
 }
 blank(i){
   return {i,mode:'empty',pos:0,data:null,old:null,redo:null,job:null,created:0,offset:0,
    level:.84,pan:0,mute:false,solo:false,reverse:false,speed:1,fx:'off',wet:.3,peak:0,
    lpL:0,lpR:0,echo:null,head:0,ampl:0};
 }
 get active(){return this.tracks.some(t=>t.job||t.mode==='play')}
 get bar(){return this.sr*240/this.bpm}
 get busy(){return this.tracks.some(t=>t.job)}
 error(error){this.post({kind:'stationEvent',error})}
 wave(t){
   const peaks=new Float32Array(112),d=t.data;
   const stride=d?2*Math.max(1,Math.floor(d.length/96000)):2;
   if(d)for(let i=0;i<d.length;i+=stride){
     let k=Math.floor(i*peaks.length/d.length);
     peaks[k]=Math.max(peaks[k],Math.abs(d[i])/32768,Math.abs(d[i+1])/32768)
   }
   this.post({kind:'stationEvent',id:t.i,peaks},[peaks.buffer])
 }
 info(held){
   return {bpm:this.bpm,held,beat:this.clock*4/this.bar,tracks:this.tracks.map(t=>{
     const j=t.job,n=t.data?.length/2||0;
     return {mode:j?(j.start>this.clock?'wait':j.layer?'dub':'rec'):t.mode,
       wait:j?Math.max(0,(j.start-this.clock)*4/this.bar):0,
       pos:n?t.pos/n:j?j.written/j.size:0,seconds:(n||j?.written||0)/this.sr,
       created:t.created,elapsed:(j?.written||0)/this.sr,target:(j?.size||0)/this.sr,
       free:!!j?.free,bars:j?.bars||0,length:n/this.sr,progress:j?j.written/j.size:0,undo:!!t.old,redo:!!t.redo,peak:t.peak}
   })}
 }
 apply(t,p){
   for(const k of ['level','pan','mute','solo','fx','wet','reverse','speed']){
     if(!(k in p))continue;
     if(t.job&&(k==='speed'||k==='reverse'))continue;
     if(k==='fx'&&p[k]!==t.fx){
       t.lpL=t.lpR=t.head=0;t.echo=p[k]==='echo'?new Float32Array(2*Math.round(30*this.sr/this.bpm)):null
     }
     t[k]=p[k]
   }
 }
 memory(){
   let n=0;
   for(const t of this.tracks)for(const a of [t.old,t.data,t.redo,t.job?.pcm])if(a)n+=a.byteLength;
   return n
 }
 arm(t,m){
   if(t.job){this.finish(t);return}
   const layer=!!t.data;
   if(layer&&(t.speed!==1||t.reverse))return this.error('오버더빙은 정방향 1×에서 시작하세요.');
   const first=this.tracks.filter(x=>x.data).sort((a,b)=>a.created-b.created)[0];
   // A numeric target always wins, even when a legacy message has match set.
   const bars=m.bars||0,follow=!bars&&m.match&&first;
   const free=!bars&&!follow;
   const size=bars?Math.round(bars*this.bar):follow?first.data.length/2:192*this.sr;
   if(!(size>0&&size<=this.sr*193)||this.memory()+size*4>240*1024**2)return this.error('루프 메모리 한도입니다. 더 짧은 마디를 선택하거나 트랙을 비워 주세요.');
   // Same-size punches keep the original downbeat and any unplayed tail.
   // Resized takes start at the punch point and write a continuous new timeline.
   const inplace=layer&&size===t.data.length/2&&!free;
   const pcm=inplace?t.data.slice():new Int16Array(size*2);
   if(!this.active)this.clock=Math.max(0,Math.round(m.phase||0));
   const start=m.quant?Math.round((Math.floor(this.clock/this.bar+1e-7)+1)*this.bar):this.clock;
   t.job={layer,bars,free,inplace,origin:0,size,pcm,written:0,start,mask:m.mask};
 }
 finish(t,cancel=false){
   const j=t.job;if(!j)return;
   t.job=null;
   if(cancel||!j.written||(!j.inplace&&j.written<this.sr*.025)){
     if(!t.data)t.mode='empty';
     return
   }
   if(j.layer){t.old=t.data;t.redo=null;t.offset=j.origin}
   else{t.pos=0;t.created=++this.count}
   t.data=j.inplace||j.written===j.size?j.pcm:j.pcm.slice(0,j.written*2);
   if(!j.inplace)t.pos=0;
   t.mode='play';this.wave(t)
 }
 swap(t,from,to){
   // Map the playhead to the correct source phase, and remember which repeat
   // it came from. Undo → redo can return to bar 31, not just bar 1.
   const old=t.data,next=t[from],p=t.pos;
   t.pos=(p+t.offset)%(next.length/2);
   t.offset=((p-t.pos)%(old.length/2)+old.length/2)%(old.length/2);
   t[to]=old;t.data=next;t[from]=null;
   this.wave(t)
 }
 command(m){
   const t=this.tracks[m.id||0];
   switch(m.op){
    case 'tempo':
     if(this.busy){this.error('녹음이 끝나면 BPM을 변경하세요.');break}
     this.clock=Math.round(this.clock*this.bpm/m.bpm);this.bpm=m.bpm;break;
    case 'set':this.apply(t,m.params);break;
    case 'record':this.arm(t,m);break;
    case 'stop':case 'play':case 'stopAll':case 'playAll':
     for(const x of (m.op.endsWith('All')?this.tracks:[t])){
       if(x.job)this.finish(x);
       if(!x.data)continue;
       if(m.op.startsWith('stop')){
         x.pos=0;x.mode='stop';x.peak=x.ampl=x.lpL=x.lpR=0;x.echo?.fill(0)
       }else x.mode='play'
     }
     if(!this.active)this.clock=0;
     break;
    case 'clear':
     this.tracks[t.i]=Object.assign(this.blank(t.i),{level:t.level,pan:t.pan,mute:t.mute,solo:t.solo});
     this.apply(this.tracks[t.i],m.params);this.wave(this.tracks[t.i]);break;
    case 'undo':
     if(t.job){this.finish(t,true);break}
     if(t.old)this.swap(t,'old','redo');break;
    case 'redo':
     if(!t.job&&t.redo)this.swap(t,'redo','old');break;
    case 'snapshot':
     if(this.busy)throw Error('대기 중이거나 녹음 중인 루프를 먼저 마무리하세요.');
     return {sr:this.sr,clock:this.clock,tracks:this.tracks.map(x=>({data:x.data,old:x.old,redo:x.redo,pos:x.pos,created:x.created,offset:x.offset}))};
    case 'read':if(!t.data||t.job)throw Error('녹음을 마친 뒤 다시 시도하세요.');return t.data.slice();
    case 'restore':
     this.bpm=m.bpm;this.clock=m.clock||0;this.count=0;
     for(let i=0;i<8;i++){
       const x=this.tracks[i]=this.blank(i),s=m.tracks[i];
       this.apply(x,m.params[i]);
       if(s?.data){
         x.mode='stop';x.pos=s.pos%(s.data.length/2);x.offset=s.offset||0;x.data=s.data;x.old=s.old;x.redo=s.redo;x.created=s.created;
         this.count=Math.max(this.count,s.created)
       }
       this.wave(x)
     }
     break;
   }
 }
 process(v,ins,n){
   const solo=this.tracks.some(t=>t.solo),sr=this.sr;
   // Accumulate all returns separately until every input has been sampled.
   for(let k=0;k<n;k++,this.clock++){
     let sumL=0,sumR=0;
     for(let i=0;i<8;i++){
       const t=this.tracks[i],j=t.job,writing=j&&this.clock>=j.start;
       if(writing&&j.layer&&t.mode!=='play')t.mode='play';
       if(!writing&&t.mode!=='play')continue;
       let l=0,r=0;
       if(t.data&&t.mode==='play'){
         const a=t.data,len=a.length/2,p=Math.floor(t.pos),f=t.pos-p,q=(p+1)%len;
         l=(a[p*2]+(a[q*2]-a[p*2])*f)/32768;
         r=(a[p*2+1]+(a[q*2+1]-a[p*2+1])*f)/32768;
         if(writing){
           if(j.inplace)j.index=p;
           else{
             // Read dry PCM before the track's FX, mute, level and pan. A full
             // turn of the source never wraps the new destination cursor.
             if(!j.written)j.origin=t.pos;
             j.pcm[j.written*2]=Math.round(l*32768);
             j.pcm[j.written*2+1]=Math.round(r*32768)
           }
         }
         t.pos+=t.reverse?-t.speed:t.speed;
         if(t.pos<0)t.pos+=len;
         if(t.pos>=len)t.pos-=len;
         const w=t.wet;
         if(t.fx==='echo'&&t.echo){
           const z=t.echo,h=t.head,dl=z[h],dr=z[h+1];z[h]=l+dl*.42;z[h+1]=r+dr*.42;
           t.head=(h+2)%z.length;l+=dl*w;r+=dr*w
         }else if(t.fx==='filter'){
           const a=.004+.96*(1-w)**4;t.lpL+=a*(l-t.lpL);t.lpR+=a*(r-t.lpR);l=t.lpL;r=t.lpR
         }else if(t.fx==='drive'){
           const a=1+w*14;l=l*a/(1+(a-1)*Math.abs(l));r=r*a/(1+(a-1)*Math.abs(r))
         }
         t.ampl+=.018*((t.mute||(solo&&!t.solo)?0:t.level)-t.ampl);
         l*=t.ampl*(1-Math.max(0,t.pan));r*=t.ampl*(1+Math.min(0,t.pan));
         sumL+=l;sumR+=r
       }
       if(writing){
         const mask=j.mask;
         l=mask&1?v[0][k]:0;r=mask&1?v[1][k]:0;
         for(let b=0;b<9;b++)if(mask&(2<<b)){l+=v[12+b*2][k];r+=v[13+b*2][k]}
         if(mask&1024){l+=ins?.[0]?.[k]||0;r+=(ins?.[1]||ins?.[0])?.[k]||0}
         const a=j.pcm,p=2*(j.inplace?j.index:j.written);
         a[p]=Math.max(-32768,Math.min(32767,a[p]+Math.round(l*32768)));
         a[p+1]=Math.max(-32768,Math.min(32767,a[p+1]+Math.round(r*32768)));
         if(++j.written>=j.size)this.finish(t)
       }
       t.peak=Math.max(t.peak*.9997,Math.abs(l),Math.abs(r))
     }
     v[0][k]+=sumL;v[1][k]+=sumR
   }
 }
}
