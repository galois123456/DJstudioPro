'use strict';
// Original performance set. Audio loops share the sampler's drum voices, including recorded rim hits.
// The melodic cells stay as beat-domain note data until the audio engine plays them.
const LiveKit=(()=>{
const trackNames=['Kick','Snare','Hi-Hat','Bass','Keys','Arp','Lead','Texture'];
const sceneNames=['Intro','Groove','Build','Drop','Break','Drive','Outro','Custom'];
const colors=['#42e5ce','#66adff','#9a91ff','#ea88e7','#ff9462','#ffd15c','#84e188','#71d4fc'];
const voices=['','서브 베이스','일렉트릭 피아노','플럭','리드'];
const limit=(n,a,b)=>Math.max(a,Math.min(b,n));
const blank=()=>({name:'새 라이브 세트',bpm:120,quant:4,volume:.74,keep:false,
 rows:trackNames.map(name=>({name,gain:1,pan:0,mute:false,solo:false})),
 scenes:sceneNames.slice(),cells:Array(64).fill(null)});
function audioClip(name,pcm,sr,beats){
 return {name,pcm,sr,beats,gain:1,from:0,to:1,once:false,reverse:false};
}
function midiClip(name,notes,beats,voice=2){
 return {name,notes:notes.sort((a,b)=>a[0]-b[0]),beats,voice,gain:1,once:false,transpose:0};
}
function demo(synth){
 const x=blank(),sr=24000,beat=sr/2,drums=new Map();
 x.name='Neon Harbor';
 const set=(r,k,clip)=>{if(clip){clip.stock=r*8+k;x.cells[r*8+k]=clip}};
 const patterns=[
  ['X.......X.......','X...X...X...X...','X...X...X...X.o.','X...X..oX...X.o.',null,'X..o..X.X..o..X.','X.......X...X...'],
  [null,'....X.......X...','....X..o....X.oo','....X.o.....X..o',null,'....X....o..X.o.','............o...'],
  ['..o.......o.....','..X...X...X...X.','o.X.o.X.o.X.o.o.','ooxoXoxoXoxoXoxx','...o...o...o...o','o.Xo..Xo.oxo..Xo','..o...o........o'],
 ];
 const drumNames=[
  ['Pulse','Four','Push','Heavy','','Skips','Half'],
  ['','Clap','Lift','Snap','','Shuffle','Rim'],
  ['Dust','Open','Ticks','Sixteen','Sway','Shuffle','Soft']
 ];
 for(let r=0;r<3;r++)for(let k=0;k<7;k++){
    const pat=patterns[r][k];if(!pat)continue;
    const pcm=new Int16Array(8*beat);
    for(let t=0;t<pat.length;t++){
       const hit=pat[t];if(hit==='.')continue;
       const id=r===0?0:r===1?(hit==='X'?(k===1?2:1):6):(hit==='X'?4:hit==='x'?7:3);
       if(!drums.has(id))drums.set(id,synth(id).pcm);
       const arr=drums.get(id),g=[.74,.49,.29][r]*(hit==='X'?1:hit==='x'?.63:.49);
       const start=Math.round(t*beat/4+(t%2&&r?beat*.018:0))*2;
       for(let n=0;n<arr.length;n++){
          const j=(start+n)%pcm.length;
          pcm[j]=limit(pcm[j]+g*arr[n],-32767,32767);
       }
    }
    set(r,k,audioClip(drumNames[r][k],pcm,sr,4))
 }
 const chords=[[57,60,64,67],[53,57,60,64],[55,59,62,67],[52,55,59,62]];
 const bass=[33,29,31,28], scale=[69,72,76,79,81,83,84,88];
 for(let k=0;k<7;k++){
    let pads=[],low=[],arp=[],lead=[];
    for(let bar=0;bar<4;bar++){
      const chord=chords[bar],base=bass[bar],start=bar*4;
      const kicks=[[],[0,1.5,2.5,3.5],[0,.75,1.5,2,2.75,3.5],[.5,1.5,2.5,3.25,3.5],[],[0,.75,1.5,2,2.75,3,3.5],[0,2]][k];
      kicks.forEach((t,j)=>low.push([start+t,k===6?1.65:j===0?.55:.34,base+(t===3.5?12:0),k===6?.53:.81]));
      for(const t of [[0],[0,2.5],[0,1.5,3],[.5,1.5,2.5,3.5],[0],[0,1,2.5],[0]][k])
        chord.forEach((p,i)=>pads.push([start+t+.011*i, [3.9,1.17,.87,.37,3.86,.82,3.64][k],p+(k===4?12:0),.67-i*.035]));
      const seq=[[0,2,1,3],[0,2,3,1],[0,1,2,3],[0,1,2,1,3,2,1,2],[3,1],[2,3,1,2,3,2,1,0],[3,2,1,0]][k];
      const inc=k===2||k===5?.25:.5;
      for(let j=0;j<4/inc;j++){
        let note=chord[seq[j%seq.length]]+12;
        if(k===2&&j%4===3)note+=12;
        arp.push([start+j*inc,.87*inc,note,(j%4===0?.62:.38)*(k===0?.58:1)]);
      }
      let lick=([[0,4,2,1],[4,2,3,2],[1,2,3,4],[5,4,2,0]])[bar];
      const melody=k===4?[0,2.5]:k===3?[0,.75,1.5,2,3,3.5]:[0,1,1.5,2.75,3.5];
      melody.forEach((t,i)=>lead.push([start+t,k===4?1.2:t===0?.63:.34,scale[lick[(i+(k===5?1:0))%4]],.54]))
    }
    if(low.length)set(3,k,midiClip(['','Round','Octave','Bounce','','Steps','Long'][k],low,16,1));
    set(4,k,midiClip(['Glow','Felt','Chops','Stabs','Glass','Rhodes','Dusk'][k],pads,16,2));
    if(k!==1&&k!==4)set(5,k,midiClip(['Rain','','Climb','Prism','','Ripple','Fade'][k],arp,16,3));
    if(k>=2&&k!==6)set(6,k,midiClip(['','','Call','Hook','Echo','Neon'][k],lead,16,4));
    if(k!==1){
       const n=beat*8,pcm=new Int16Array(n*2);let seed=220+k,z=0,b=0;
       for(let j=0;j<n;j++){
          let t=j/n,r=((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/2147483648-1);
          const swell=k===2||k===5?t*t:k===3||k===6?(1-t)**3:Math.sin(t*Math.PI)**3;
          z+=(.03+.53*swell)*(r-z);b+=.015*(z-b);
          let y=(z-b)*.22+.037*Math.sin(j*2*Math.PI*(660+5*Math.sin(t*8))/sr);
          pcm[2*j]=y*swell*25000;pcm[2*j+1]=(z*.18-y*.15)*swell*25000;
       }
       const wind=audioClip(['Sea','','Rise','Crash','Cloud','Rush','Trail'][k],pcm,sr,8);
       wind.once=[2,3,6].includes(k);set(7,k,wind)
    }
 }
 return x
}
// Type 0 / 1 Standard MIDI File, positive PPQN. Merge note tracks to one musical cell.
function parseMidi(buffer,name='MIDI'){
 const a=new Uint8Array(buffer);let pos=0,hi=a.length;
 const bad=()=>{throw Error('MIDI 파일이 손상됐거나 지원하지 않는 형식입니다.')};
 const byte=()=>{if(pos>=hi)bad();return a[pos++]};
 const word=()=>byte()*256+byte(),dword=()=>word()*65536+word();
 const tag=()=>String.fromCharCode(byte(),byte(),byte(),byte());
 const vl=()=>{let v=0;for(let i=0;i<4;i++){let n=byte();v=v*128+(n&127);if(n<128)return v}bad()};
 if(tag()!=='MThd')bad();
 const size=dword(),type=word(),tracks=word(),ppqn=word();
 if(type>1||!ppqn||ppqn>32767||tracks>128||!tracks||size<6)bad();
 pos=8+size;let last=0;const notes=[];
 for(let track=0;track<tracks;track++){
    hi=a.length;if(tag()!=='MTrk')bad();
    const len=dword();hi=pos+len;if(hi>a.length)bad();
    let tick=0,status=0;const down=new Map();
    const finish=k=>{
       if(!down.has(k))return;
       const [start,n,v]=down.get(k);down.delete(k);
       if(tick>start)notes.push([start/ppqn,(tick-start)/ppqn,n,v/127]);
       last=Math.max(last,tick/ppqn);
       if(last>64.001||notes.length>512)throw Error('한 셀에는 64박, 512음까지 넣을 수 있습니다. 짧은 구간을 사용하세요.');
    };
    while(pos<hi){
       tick+=vl();let s=byte();
       if(s<128){if(!status)bad();s=status;pos--}
       if(s===255){status=0;const meta=byte(),bytes=vl();pos+=bytes;if(pos>hi)bad();if(meta===47)break;continue}
       if(s===240||s===247){status=0;const bytes=vl();pos+=bytes;if(pos>hi)bad();continue}
       if(s>=240)bad();
       status=s;let what=s>>4,n=byte(),v=what===12||what===13?0:byte();
       if(n>127||v>127)bad();
       if(what===8||what===9){
          const key=n+128*(s&15);finish(key);
          if(what===9&&v)down.set(key,[tick,n,v]);
       }
    }
    for(const key of down.keys())finish(key);
    pos=hi;
 }
 if(!notes.length)throw Error('연주할 MIDI 음표가 없습니다.');
 return midiClip(name,notes,limit(Math.ceil((last-.000001)/4)*4,4,64));
}
function pack(c,id){
 if(!c)return {id,data:null};
 let flags=(c.once?8:0),data;
 if(c.notes){
    flags|=c.voice;
    const n=c.notes.filter(n=>n[0]<c.beats);
    if(!n.length)throw Error('설정한 박자 안에 음표가 없습니다.');
    data=Float32Array.from(n.flatMap(([st,d,n,v])=>[st,d,440*2**((limit(n+c.transpose,0,127)-69)/12),v]));
 }else{
    const len=c.pcm.length/2,first=Math.min(len-1,Math.floor(c.from*len)),end=Math.max(first+1,Math.round(c.to*len));
    data=c.pcm.slice(2*first,2*end);
    if(c.reverse)flags|=16;
 }
 return {id,data,beats:c.beats,gain:c.gain,flags}
}
return {demo,blank,colors,voices,audioClip,midiClip,parseMidi,pack}
})();
