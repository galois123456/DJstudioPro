// The timeline uses integer output frames. Source offsets and edits are in seconds.
// This renderer is shared by live playback, the offline mixdown and automated tests.
class SongDSP {
 constructor(rate){
   this.rate=rate;this.bank=new Map();this.pos=0;this.playing=false;this.recording=false;
   this.levels=new Float32Array(16);this.max=0;this.list=[];this.song=null;
 }
 update(song,added=[]){
   for(const media of added)this.bank.set(media.id,media);
   const used=new Set(song.clips.map(c=>c.src));
   for(const id of this.bank.keys())if(!used.has(id))this.bank.delete(id);
   const sr=this.rate,solo=song.tracks.some(t=>t.solo);
   this.list=song.clips.map(c=>{
     const t=song.tracks[c.row],m=this.bank.get(c.src);
     if(!t||!m||t.mute||(solo&&!t.solo))return null;
     const start=Math.round(c.t*sr),end=Math.round((c.t+c.len)*sr);
     const amp=t.gain*c.amp*song.volume/32768;
     return {row:c.row,start,end,pcm:m.pcm,base:c.off*m.sr,inc:c.rate*m.sr/sr,rev:c.rev,
       fi:Math.max(16,c.fi*sr),fo:Math.max(16,c.fo*sr),left:amp*(1-Math.max(0,t.pan)),right:amp*(1+Math.min(0,t.pan)),auto:t.auto};
   }).filter(Boolean);
   this.max=Math.round(sr*song.clips.reduce((m,c)=>Math.max(m,c.t+c.len),0));
   this.a=Math.round(sr*song.a);this.b=Math.max(this.a+1,Math.round(sr*song.b));this.song=song;
 }
 command(op,value){
    if(op==='seek')this.pos=Math.max(0,Math.round(value*this.rate));
    if(op==='pause'||op==='stop')this.playing=false;
    if(op==='stop')this.pos=0;
    if(op==='play'||op==='take'){
      this.playing=!!this.song;this.recording=op==='take';
      if(!this.song)return;
      if(this.recording)return;
      if(this.song.cycle&&(this.pos<this.a||this.pos>=this.b))this.pos=this.a;
      else if(!this.song.cycle&&this.pos>=this.max)this.pos=0
    }
 }
 block(l,r,n,metronome=true){
   l.fill(0,0,n);r.fill(0,0,n);
   const sr=this.rate,s=this.song;
   const decay=Math.exp(-n/(.1*sr));
   for(let j=0;j<16;j++)this.levels[j]*=decay;
   if(!s||!this.playing)return;
   const cycle=s.cycle&&!this.recording;
   let first=0;
   while(first<n){
     const stop=this.recording?sr*600:cycle?this.b:this.max;
     if(this.pos>=stop){
       if(cycle)this.pos=this.a;
       else{this.playing=false;break}
     }
     const pos=this.pos,len=Math.min(n-first,stop-pos);
     for(let k=0;k<this.list.length;k++){
       const c=this.list[k];
       if(c.start>=pos+len||c.end<=pos)continue;
       const from=Math.max(0,c.start-pos),to=Math.min(len,c.end-pos);
       let peak=this.levels[c.row],envelope=1,slope=0,until=Infinity,j=-1;
       if(c.auto.length)until=0;
       for(let i=from;i<to;i++){
         const frame=pos+i,p=frame-c.start;
         if(frame>=until){
            const pts=c.auto;
            while(j+1<pts.length&&Math.round(pts[j+1][0]*sr)<=frame)j++;
            const a=pts[Math.max(0,j)],b=pts[j+1];
            until=b?Math.round(b[0]*sr):Infinity;
            slope=j<0||!b?0:(b[1]-a[1])/(sr*(b[0]-a[0]));
            envelope=a[1]+slope*(frame-a[0]*sr);
         }
         let x=c.base+(c.rev?c.end-frame-1:p)*c.inc;
         x=Math.max(0,Math.min(x,c.pcm.length/2-1));
         const p0=Math.floor(x),q=2*p0,q2=Math.min(q+2,c.pcm.length-2),frac=x-p0;
         const g=envelope*Math.min(1,(p+1)/c.fi,(c.end-frame)/c.fo);
         envelope+=slope;
         const left=(c.pcm[q]+frac*(c.pcm[q2]-c.pcm[q]))*g*c.left;
         const right=(c.pcm[q+1]+frac*(c.pcm[q2+1]-c.pcm[q+1]))*g*c.right;
         l[first+i]+=left;r[first+i]+=right;
         peak=Math.max(peak,Math.abs(left),Math.abs(right));
       }
       this.levels[c.row]=peak
     }
     if(metronome&&s.click){
       const period=sr*60/s.bpm;
       for(let i=0;i<len;i++){
          const beat=Math.floor((pos+i)/period),t=(pos+i-period*beat)/sr;
          if(t<.044){
            const tick=.19*Math.exp(-100*t)*Math.sin(6.283185307*(beat%4?1020:1550)*t);
            l[first+i]+=tick;r[first+i]+=tick;
          }
       }
     }
     first+=len;this.pos+=len;
     if(this.pos>=stop){
       if(cycle)this.pos=this.a;
       else{this.playing=false;break}
     }
   }
   for(let i=0;i<n;i++){
      l[i]=SongDSP.limit(l[i]);r[i]=SongDSP.limit(r[i])
   }
 }
 static limit(x){
   const v=Math.abs(x);
   return v<=.91?x:Math.sign(x)*(.91+.09*(v-.91)/(.09+v-.91))
 }
 state(){return {time:this.pos/this.rate,playing:this.playing,recording:this.recording,levels:this.levels.slice()}}
}

