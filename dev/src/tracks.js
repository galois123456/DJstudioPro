// Original built-in music and analysis. Runs away from the transport.
const tau=2*Math.PI, clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
// One original record of dry sounds. Only normal PCM is produced here.
// Scratching is done later by the same signed reader as for an imported file.
function scratchPractice(){
 const sr=44100,pcm=new Int16Array(16*sr*2);
 let seed=11023;
 const noise=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/2147483648-1);
 const sine=(f,t)=>Math.sin(tau*f*t);
 for(let cue=0;cue<8;cue++){
   const start=(2*cue+1)*sr-Math.round(.235*sr);
   const len=sr,clipData=new Float32Array(len);
   const f0=[145,184,119,212,246,110,170,92][cue];
   const vowel=[[780,1260,2630],[475,1940,2740],[510,960,2495],[390,2170,3040]][cue];
   let harmonics=[];
   if(vowel)for(let h=1;h<=40;h++){
     const amp=vowel.reduce((p,f,j)=>p+Math.exp(-.5*((f-f0*h)/[98,120,210][j])**2)*[1,.71,.43][j],.25/h);
     harmonics.push(amp);
   }
   let ph=0,prev=0,peak=0;
   for(let i=0;i<len;i++){
     const t=i/sr,rand=noise(),bright=(rand-prev)*.5;
     prev=rand;
     ph+=f0*(1+.09*Math.exp(-t*19)-.055*t+.007*sine(5.1,t))/sr;
     let y=0;
     if(vowel){
       for(let k=0;k<harmonics.length;k++)y+=harmonics[k]*Math.sin(tau*ph*(k+1)+k*k*.77);
       y=y*(.88+.08*sine(3,t))+bright*(.15+1.7*Math.exp(-t*58));
     }else if(cue===4){
       y=(sine(246.94,t)+.68*sine(310.9,t)+.41*sine(370,t)+.16*sine(740,t))*Math.exp(-3*t);
     }else if(cue===5){
       y=Math.tanh(2*(Math.sin(tau*ph)+.58*Math.sin(tau*ph*2)+.3*Math.sin(tau*ph*5)))*Math.exp(-1.9*t);
     }else if(cue===6){
       y=(.82*rand+.25*bright+.26*sine(185,t))*Math.exp(-4*t)*(.85+.15*sine(34,t));
     }else{
       y=.6*Math.sin(tau*(t*91+24*t*t))+sine(1380,t)*(.22+rand*.25)+.28*sine(920,t);
       y*=.63+.37*sine(6,t);
     }
     y*=Math.min(1,i/(.009*sr),(len-i)/(.24*sr));clipData[i]=y;peak=Math.max(peak,Math.abs(y));
   }
   for(let i=0;i<len;i++)pcm[2*(start+i)]=pcm[2*(start+i)+1]=Math.round(clipData[i]*22400/peak);
 }
 return {pcm,sr,bpm:120,offset:0};
}

function music(id){
  if(id===4)return scratchPractice();
  if(id===5){
    // A rendered stereo mix. Only the mix goes to the separation worker.
    const bed=music(0),voice=scratchPractice(),sr=bed.sr,pcm=bed.pcm.slice(0,16*sr);
    for(let i=0;i<pcm.length;i++){
       const vi=2*Math.floor((i>>1)*voice.sr/sr)+(i%2);
       const x=pcm[i]*.65+voice.pcm[vi]*.52;
       pcm[i]=clamp(x*Math.min(1,(pcm.length-i)/(sr*.08)),-32768,32767)
    }
    return {pcm,sr,bpm:120,offset:0}
  }
  const sr=24000,bpm=[120,128,116,124][id], b=Math.round(sr*60/bpm), n=b*4*48;
  const side=id%2, pcm=new Int16Array(n*2), go=(f,t)=>Math.sin(tau*f*t);
  let seed=531+id*919;const rand=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/2147483648-1);
  const tones=new Map();
  const freq=m=>440*2**((m-69)/12);
  function voice(midi,kind,len){
    let k=midi*100+kind;
    if(tones.has(k))return tones.get(k);
    let samples=new Float32Array(len),f=freq(midi);
    for(let i=0;i<len;i++){
      let t=i/sr, a=Math.min(1,(len-i)/410),u=t*bpm/60;
      if(kind===0)samples[i]=a*Math.min(1,i/85)*Math.exp(-2*u)*(.8*go(f,t)+.28*go(2*f,t)+.1*go(3*f,t));
      if(kind===1)samples[i]=a*Math.min(1,i/600)*Math.exp(-u*.46)*(.63*go(f,t)+.27*go(f*1.004,t)+.18*go(2.002*f,t));
      if(kind===2)samples[i]=a*Math.min(1,i/95)*Math.exp(-4.4*u)*(go(f,t)+.27*go(f*2.005,t)+.16*go(3*f,t));
    }
    tones.set(k,samples);return samples;
  }
  let kick=new Float32Array(b),hat=new Float32Array(b),clap=new Float32Array(b);
  let prev=0;
  for(let i=0;i<b;i++){
    let t=i/sr,no=rand(),hi=no-prev;prev=no;
    kick[i]=.77*Math.exp(-10*t)*Math.sin(tau*((side?51:46)*t+2.75*(1-Math.exp(-49*t))))+.085*no*Math.exp(-210*t);
    hat[i]=.075*hi*Math.exp(-t*(side?31:26));
    clap[i]=(.225*no+.07*go(191,t))*Math.exp(-19*t)*(.8+.2*go(55,t));
  }
  let L=new Float32Array(n),R=new Float32Array(n);
  function put(s,t,vol,pan=0,lim=s.length){
    let z=Math.round(t*b),l=vol*(1-pan),r=vol*(1+pan);
    for(let i=0,max=Math.min(n-z,s.length,lim);i<max;i++){L[z+i]+=s[i]*l;R[z+i]+=s[i]*r;}
  }
  const progression=side?[[29,4,7],[31,4,7],[33,3,7],[36,4,7]]:[[33,3,7],[29,4,7],[36,4,7],[31,4,7]];
  for(let bar=0;bar<48;bar++){
    let kickOn=bar<16||bar>=20,drop=bar>=20&&bar<40;
    const t=bar*4,ch=progression[(bar+Math.floor(id/2))%4],notes=[ch[0],ch[0]+ch[1],ch[0]+ch[2],ch[0]+12];
    for(let q=0;q<4;q++){
      if(kickOn||bar===19&&q===3)put(kick,t+q,q===0?1:.88);
      if(q%2===1&&(bar<16||bar>=19))put(clap,t+q,side?.85:1);
      put(hat,t+q+.5,side?.96:.8,side?-.18:.25);
      if(drop||bar%4===3)put(hat,t+q+.75,.45,-.3,b*.245);
      if(q===3&&bar%4===3)for(let l=1;l<4;l++)put(clap,t+q+l/4,.21*l,.1);
      if(kickOn&&bar<44){
        let m=ch[0]-(ch[0]>34?12:0)+(q===3&&bar%2?7:0);
        put(voice(m,0,b),t+q+(side?.5:.25),side?.31:.27);
      }
      if((bar>=4||q===0)&&bar<44){
        const melody=side?[2,1,3,0,2,1,3,2]:[3,2,0,1,2,3,1,2];
        let note=notes[melody[q+bar%2*4]]+24;
        let st=t+q+(side?.25:0);
        put(voice(note,2,b*2),st,drop?.11:.085,-.19);
        put(voice(note,2,b*2),st+.75,.035,.48);
        if(drop&&q%2===1)put(voice(note+12,2,b*2),st+.5,.05,.25);
      }
    }
    if(bar<44)for(let z=0;z<3;z++)put(voice(notes[z]+24,1,b*4),t,.072,(z-1)*.36);
  }
  for(let i=0;i<n;i++){
    const a=Math.min(1,(n-i)/(b*.6)),amp=29300*a;
    pcm[i*2]=clamp(L[i]*amp,-32767,32767);pcm[i*2+1]=clamp(R[i]*amp,-32767,32767);
  }
  return {pcm,sr,bpm,offset:0};
}
function analyze(pcm,sr,find){
  const frames=pcm.length/2, stride=Math.round(sr/200),steps=Math.ceil(frames/stride);
  let peaks=new Uint8Array(steps*2),env=new Float32Array(steps),last=0,old=0;
  for(let j=0;j<steps;j++){
    let hi=0,r=0,sum=0;
    for(let i=j*stride,end=Math.min(frames,i+stride);i<end;i++){
      const v=(pcm[i*2]+pcm[2*i+1])/65536;
      hi+=Math.abs(v-last);last=v;r=Math.max(r,Math.abs(pcm[i*2]),Math.abs(pcm[i*2+1]));sum+=v*v;
    }
    peaks[2*j]=Math.min(255,Math.sqrt(r/32768)*255);
    peaks[2*j+1]=Math.min(255,Math.sqrt(hi/stride)*570);
    const w=Math.sqrt(sum/stride)+hi/stride*.23;
    env[j]=Math.max(0,w-old);old=w;
  }
  let bpm=0,offset=0,confidence=0;
  if(find&&steps>500){
    let rate=sr/stride,l=Math.floor(rate*60/185),h=Math.ceil(rate*60/72),max=0,energy=0;
    const stop=Math.min(steps,Math.floor(rate*110)),score=new Float64Array(h+2);
    for(let i=1;i<stop;i++)energy+=env[i]**2;
    for(let k=l;k<=h;k++)for(let j=k;j<stop;j++)score[k]+=env[j]*env[j-k];
    let lag=l;
    for(let k=l;k<=h;k++){
      let s=(score[k]+.36*(score[k-1]+score[k+1]))*(k>rate*.71?.87:1);
      if(s>max){max=s;lag=k;}
    }
    if(max>0){
      let a=score[lag-1],b=score[lag],c=score[lag+1];
      let raw=rate*60/(lag+clamp((a-c)/(2*(a+c-2*b)||1),-.5,.5));
      bpm=Math.round(raw);confidence=max/(energy||1);
      let best=0;
      for(let p=bpm-1;p<=bpm+1;p+=.1){
        const size=rate*60/p,phase=new Float32Array(Math.round(size));
        for(let k=0;k<stop;k++)phase[Math.round(k%size)%phase.length]+=env[k];
        for(let k=0;k<phase.length;k++){
          let s=phase[k]+.72*(phase[(k+phase.length-1)%phase.length]+phase[(k+1)%phase.length]);
          if(s>best){best=s;raw=p;offset=k/rate;}
        }
      }
      bpm=+raw.toFixed(1);
    }
  }
  return {peaks,stride,bpm,offset,confidence};
}
self.onmessage=({data:m})=>{
  try{
    let t;
    if(m.demo)t=music(m.source??m.id);
    else{
      const L=m.l,R=m.r||m.l,pcm=new Int16Array(L.length*2);
      for(let j=0;j<L.length;j++){pcm[2*j]=clamp(L[j]*32767,-32768,32767);pcm[2*j+1]=clamp(R[j]*32767,-32768,32767)}
      t={pcm,sr:m.sr};
    }
    const res={...analyze(t.pcm,t.sr,!m.demo),...t,id:m.id,token:m.token,demo:m.demo};
    self.postMessage(res,[res.pcm.buffer,res.peaks.buffer]);
  }catch(error){self.postMessage({id:m.id,token:m.token,error:error.message})}
};

