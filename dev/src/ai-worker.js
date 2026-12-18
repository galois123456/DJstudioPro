'use strict';
// SCNet normalized rectangular STFT at 44.1 kHz. The model processes
// complex stereo spectra. No model-specific work runs in the audio thread.
const N=4096,H=1024,F=2049,T=174,L=176400,STRIDE=154350,FS=44100;
const order=new Uint16Array(N),co=new Float64Array(N/2),si=new Float64Array(N/2);
for(let i=0;i<N;i++){
 order[i]=(order[i>>1]>>1)|((i&1)<<11);
 if(i<N/2){co[i]=Math.cos(2*Math.PI*i/N);si[i]=Math.sin(2*Math.PI*i/N)}
}
function fft(re,im,inv){
 for(let i=0;i<N;i++){
   let j=order[i];if(i<j){let a=re[i],b=im[i];re[i]=re[j];im[i]=im[j];re[j]=a;im[j]=b}
 }
 for(let d=1;d<N;d*=2){
   const stride=N/(2*d);
   for(let i=0;i<N;i+=d*2)for(let j=i,k=0;j<i+d;j++,k+=stride){
     let u=j+d,c=co[k],s=inv?si[k]:-si[k],r=c*re[u]-s*im[u],q=s*re[u]+c*im[u];
     re[u]=re[j]-r;im[u]=im[j]-q;re[j]+=r;im[j]+=q;
   }
 }
}
function mirror(i,n){
 if(n<=1)return 0;
 if(i>=0&&i<n)return i;
 i=Math.abs(i)%(2*n-2);return i<n?i:2*n-2-i
}
const re=new Float64Array(N),im=new Float64Array(N);
function features(ch){
 const spec=new Float32Array(4*F*T);
 for(let c=0;c<2;c++){
   const x=ch[c],base=2*c*F*T;
   for(let t=0;t<T;t++){
     const p=t*H-N/2;
     for(let i=0;i<N;i++)re[i]=x[mirror(p+i,x.length)];
     im.fill(0);fft(re,im,false);
     for(let k=0,j=base+t;k<F;k++,j+=T){spec[j]=re[k]/64;spec[j+F*T]=im[k]/64}
   }
 }
 return spec
}
function inverse(spec,index){
 const out=new Float32Array(L),base=index*2*F*T;
 for(let t=0;t<T;t++){
   for(let k=0,j=base+t;k<F;k++,j+=T){
    re[k]=spec[j];im[k]=(k===0||k===N/2)?0:spec[j+F*T];
    if(k&&k<N/2){re[N-k]=re[k];im[N-k]=-im[k]}
   }
   fft(re,im,true);
   const p=t*H-N/2;
   for(let i=Math.max(0,-p);i<Math.min(N,L-p);i++)out[p+i]+=re[i]/64;
 }
 for(let i=0;i<L;i++)out[i]/=i<H||i>=(T-2)*H?3:4;
 return out
}
function resampleAt(pcm,p,c){
 const n=pcm.length>>1;
 let j=Math.floor(p),a=pcm[2*mirror(j-1,n)+c],b=pcm[2*mirror(j,n)+c],v=pcm[2*mirror(j+1,n)+c],d=pcm[2*mirror(j+2,n)+c],f=p-j;
 return b+f*.5*(v-a+f*(2*a-5*b+4*v-d+f*(3*(b-v)+d-a)))
}
const limiter=x=>Math.max(-32768,Math.min(32767,Math.round(x)));
async function separate(ort,model,pcm,sr,report){
 const frames=pcm.length/2,n=Math.round(frames*FS/sr);
 let sum=0,sq=0;
 for(let j=0;j<pcm.length;j+=2){let a=(pcm[j]+pcm[j+1])/2;sum+=a;sq+=a*a}
 const mean=sum/frames,scale=Math.max(1,Math.sqrt(Math.max(0,sq/frames-mean*mean)));
 ort.env.wasm.numThreads=1;ort.env.wasm.proxy=false;
 const session=await ort.InferenceSession.create(model,{executionProviders:['wasm'],graphOptimizationLevel:'all',enableMemPattern:false});
 const parts=Array.from({length:4},()=>new Int16Array(pcm.length));
 const total=1+Math.ceil(Math.max(0,n-L)/STRIDE);
 try{
  for(let block=0;block<total;block++){
   report(block,total);
   const s=block*STRIDE,stop=block===total-1?frames:Math.round((s+L)*sr/FS);
   const start=Math.round(s*sr/FS),overlap=Math.round((L-STRIDE)*sr/FS);
   const ch=[new Float32Array((T-1)*H),new Float32Array((T-1)*H)];
   for(let i=0;i<L;i++){
     const p=(s+i)*sr/FS;
     if(p>=frames&&n-s<L/2)break;
     for(let c=0;c<2;c++)ch[c][i]=(resampleAt(pcm,p,c)-mean)/scale;
   }
   const input=new ort.Tensor('float32',features(ch),[1,4,F,T]);
   const {stems_spec:tar}=await session.run({mix_spec:input});
   if(tar.data.length!==16*F*T)throw Error('모델 출력 크기가 맞지 않습니다.');
   // SCNet order = drums, bass, other, vocals. Console order = vocals, drums, bass, other.
   for(let a=0;a<4;a++)for(let c=0;c<2;c++){
     const buf=inverse(tar.data,[3,0,1,2][a]*2+c),dest=parts[a];
     for(let j=start;j<stop;j++){
       const f=Math.min(L-1,Math.max(0,j*FS/sr-s)),k=Math.floor(f);
       const sample=(buf[k]+(buf[Math.min(k+1,L-1)]-buf[k])*(f-k))*scale;
       if(!Number.isFinite(sample))throw Error('분리 결과에 유효하지 않은 값이 있습니다.');
       let w=block?Math.min(1,(j-start+.5)/overlap):1;
       dest[2*j+c]=limiter(dest[2*j+c]*(1-w)+sample*w);
     }
   }
   input.dispose();tar.dispose();
  }
  report(total,total);
 }finally{await session.release()}
 return parts
}
if(typeof self!=='undefined')self.onmessage=async({data:m})=>{
 try{
   const rt=URL.createObjectURL(new Blob([m.runtime],{type:'text/javascript'}));
   const ort=await import(rt);URL.revokeObjectURL(rt);
   // Blob modules have no relative directory. Pass both absolute URLs so
   // Emscripten receives locateFile even when the app is opened offline.
   const wasm=URL.createObjectURL(new Blob([m.wasm],{type:'application/wasm'}));
   const mjs=URL.createObjectURL(new Blob([m.glue],{type:'text/javascript'}));
   ort.env.wasm.wasmPaths={mjs,wasm};
   const parts=await separate(ort,m.model,m.pcm,m.sr,(done,total)=>self.postMessage({done,total}));
   self.postMessage({parts},parts.map(b=>b.buffer));
 }catch(err){self.postMessage({fail:String(err?.message||err).slice(0,280)})}
};
