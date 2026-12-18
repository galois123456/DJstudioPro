'use strict';
// Reversible pitch and time editing. Marker pairs are [source, destination] fractions.
// The output is a fixed length stereo source. The two channels share every alignment.
function makeRegionAudio(){
 const limit=(x,a,b)=>Math.max(a,Math.min(b,x));
 const identity=fx=>!fx.pitch&&fx.points.every(([x,y])=>Math.abs(x-y)<1e-10);
 function valid(fx){
   if(!fx||!Number.isFinite(fx.pitch)||Math.abs(fx.pitch)>12||!Array.isArray(fx.points)||fx.points.length>64)return false;
   let a=0,b=0;
   for(const z of fx.points){
     if(!Array.isArray(z)||z.length!==2||!z.every(Number.isFinite)||z[0]<=a||z[0]>=1||z[1]<=b||z[1]>=1)return false;
     [a,b]=z
   }
   return true
 }
 function mapping(points){
    const list=[[0,0],...points,[1,1]];
    return (x,inverse=false)=>{
      const a=inverse?1:0,b=1-a;
      let i=1;while(i<list.length-1&&x>list[i][a])i++;
      const left=list[i-1],right=list[i];
      return left[b]+(right[b]-left[b])*(x-left[a])/(right[a]-left[a])
    }
 }
 function render(pcm,sr,fx,progress=()=>{}){
   if(!valid(fx)||!pcm.length||pcm.length%2)throw Error('음높이와 타이밍 마커를 확인하세요.');
   if(identity(fx))return pcm;
   const n=pcm.length/2,out=new Int16Array(pcm.length),rate=2**(fx.pitch/12);
   const at=mapping(fx.points),hop=Math.max(1,Math.min(Math.round(.016*sr),Math.floor(n/(4*Math.max(1,rate)))));
   const reach=Math.min(hop,Math.round(sr*.011)),stride=Math.max(1,Math.floor(hop/80)),coarse=Math.max(1,Math.round(sr/6500));
   const maxStart=Math.max(0,Math.floor(n-2*hop*rate-1)),tail=new Float32Array(2*hop);
   const fade=Float32Array.from({length:hop},(_,j)=>.5-.5*Math.cos(Math.PI*j/hop));
   // Fractional, band-limited read for pitch changes. A small polyphase table avoids per-sample trig.
   const taps=16,phases=256,coef=new Float32Array(taps*phases),cut=Math.min(1,1/rate);
   if(rate!==1)for(let phase=0;phase<phases;phase++){
      let sum=0;
      for(let k=0;k<taps;k++){
         const x=k-7-phase/phases;
         const a=(x?Math.sin(Math.PI*x*cut)/(Math.PI*x):cut)*(.5+.5*Math.cos(Math.PI*x/8));
         sum+=a;coef[phase*taps+k]=a
      }
      for(let k=0;k<taps;k++)coef[phase*taps+k]/=sum
   }
   let last=-1;
   for(let dst=0;dst<n;dst+=hop){
      // WSOLA. Match the previous half window near the desired source time.
      const center=Math.min(n,dst+hop),target=limit(Math.round(n*at(center/n,true)-(center-dst)*rate),0,maxStart);
      let pos=target;
      const straight=rate===1&&Math.abs(target-dst)<=1&&dst+2*hop<n;
      if(dst===0)pos=0;
      else if(!straight){
         const a=Math.max(0,target-reach),b=Math.min(maxStart,target+reach);
         let power=0,high=-Infinity;
         for(let j=0;j<hop;j+=stride)power+=tail[j*2]**2+tail[j*2+1]**2;
         const match=k=>{
            let dot=0,energy=0;
            for(let j=0;j<hop;j+=stride){
               const q=Math.round(k+j*rate)*2,l=pcm[q],r=pcm[q+1];
               dot+=l*tail[2*j]+r*tail[2*j+1];energy+=l*l+r*r
            }
            const score=2*dot/(power+energy+1)-.06*((k-target)/reach)**2;
            if(score>high){pos=k;high=score}
         };
         if(power>hop*8){
           match(target);for(let k=a;k<=b;k+=coarse)match(k);
           const best=pos;for(let k=Math.max(a,best-coarse);k<=Math.min(b,best+coarse);k++)match(k)
         }
      }else pos=dst;
      for(let j=0;j<hop*2;j++){
         const read=pos+j*rate,base=Math.floor(read);
         let l=0,r=0;
         if(rate===1){l=pcm[base*2]||0;r=pcm[base*2+1]||0}
         else{
           const offset=Math.floor((read-base)*phases)*taps;
           for(let k=0;k<taps;k++){
             const q=limit(base+k-7,0,n-1)*2,w=coef[offset+k];
             l+=pcm[q]*w;r+=pcm[q+1]*w
           }
         }
         if(j<hop){
           if(dst+j>=n)continue;
           const w=dst?fade[j]:1,idx=(dst+j)*2;
           out[idx]=limit(Math.round(tail[2*j]*(1-w)+l*w),-32768,32767);
           out[idx+1]=limit(Math.round(tail[2*j+1]*(1-w)+r*w),-32768,32767)
         }else{tail[(j-hop)*2]=l;tail[(j-hop)*2+1]=r}
      }
      const pct=Math.floor(100*(dst+hop)/n);
      if(pct!==last){progress(Math.min(pct,100));last=pct}
   }
   return out
 }
 return {valid,identity,mapping,render}
}
const RegionAudio=makeRegionAudio();
function regionWorker(){
 self.onmessage=({data:{pcm,sr,fx}})=>{
    try{
       const result=makeRegionAudio().render(pcm,sr,fx,pct=>self.postMessage({pct}));
       self.postMessage({pcm:result},[result.buffer])
    }catch(e){self.postMessage({error:e.message||'오디오 처리에 실패했습니다.'})}
 }
}
