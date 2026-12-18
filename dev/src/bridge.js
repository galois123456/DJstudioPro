// Same bridge for AudioWorklet and the compatibility path.
class EngineBridge {
  constructor(mod,rate,post){
    this.e=new WebAssembly.Instance(mod).exports;
    this.e.setup(rate);this.song=new SongDSP(rate);this.piano=new PianoSynth(rate,post);this.desk=false;this.micLive=false;this.take=null;
    this.start=Math.ceil(this.e.heap()/65536)*65536;
    this.blocks=[];this.fxTypes=new Uint8Array(45); this.post=post; this.rate=rate;
    this.route=0; this.wait=0; this.recording=false;
    this.updateViews();
  }
  updateViews(){
    let e=this.e;
    this.views=[0,1,2,3,4,5,6,7,8,9,10,11].map(i=>new Float32Array(e.memory.buffer,e.output(i),2048));
  }
  place(id,size){
    const used=this.blocks.filter((b,i)=>i!==id&&b).sort((a,b)=>a.pos-b.pos);
    let pos=this.start;
    for(const b of used){if(pos+size<=b.pos)break; pos=b.pos+b.size}
    if(pos+size>416*1024**2)throw Error("덱 메모리가 부족합니다. 다른 덱에 짧은 음원을 올린 뒤 다시 시도하세요.");
    let mem=this.e.memory, pages=Math.ceil((pos+size-mem.buffer.byteLength)/65536);
    if(pages>0){mem.grow(pages);this.updateViews()}
    this.blocks[id]={pos,size};
    return pos;
  }
  loadClips(m){
    // Reserve the entire edit before overwriting a playing clip, so a failed
    // multi-clip set load leaves the previous set intact.
    const prior=this.blocks.slice(), e=this.e;
    try{
      for(const c of m.clips){
        if(!Number.isInteger(c.id)||c.id<0||c.id>=64)throw Error('셀 번호 오류');
        delete this.blocks[40+c.id];
      }
      for(const c of m.clips)if(c.data){
        const midi=c.flags&7;
        if(!(c.data instanceof (midi?Float32Array:Int16Array))||c.data.byteLength% (midi?16:4)||!(c.beats>=.25&&c.beats<=64))throw Error('셀 데이터 형식 오류');
        this.place(40+c.id,c.data.byteLength);
      }
    }catch(err){this.blocks=prior;throw err}
    if(m.reset)e.liveEvent(3,0,0,0);
    for(const c of m.clips){
      if(!c.data){e.liveClip(c.id,0,0,0,0,0);continue}
      const p=this.blocks[40+c.id].pos;
      new c.data.constructor(e.memory.buffer,p,c.data.length).set(c.data);
      e.liveClip(c.id,p,c.data.length/(c.flags&7?4:2),c.beats,c.flags,c.gain);
    }
    this.wait=0;
  }
  fxMessage(m){
    const slot=m.a|0,idx=m.id*9+slot,e=this.e,key=112+idx;
    if(m.c===33)this.fxTypes[idx]=m.b;
    if(m.c===35&&m.b>0&&(m.id===4||(slot>=2&&slot<8))&&this.fxTypes[idx]<=5&&!this.blocks[key]){
      try{e.attachFX(m.id,slot,this.place(key,196608*8))}
      catch(err){
        e.eventDJ(m.id,35,slot,0);
        this.post({kind:'fxFailed',id:m.id,slot,error:err.message});return;
      }
    }
    e.eventDJ(m.id,m.c,slot,m.b||0);
  }
  finishTake(){
    if(!this.take)return;
    const t=this.take;this.take=null;this.song.recording=false;
    const pcm=t.data.slice(0,t.used);
    this.post({kind:'take',pcm,start:t.start,sr:this.rate,done:true},[pcm.buffer]);
  }
  capture(ins,n){
    const t=this.take;if(!t)return;
    const left=ins?.[0],right=ins?.[1]||left;
    if(!left&&!t.started)return;
    if(!t.started){
      t.started=true;t.start=this.song.pos/this.rate;
      this.song.command('take')
    }
    n=Math.min(n,t.left,600*this.rate-this.song.pos);
    for(let j=0;j<n;j++){
      const i=t.used;
      t.data[i]=Math.max(-32767,Math.min(32767,(left?.[j]||0)*32767));
      t.data[i+1]=Math.max(-32767,Math.min(32767,(right?.[j]||0)*32767));
      t.used+=2;
      if(t.used===t.data.length){
        const pcm=t.data;t.data=new Int16Array(32768);t.used=0;
        this.post({kind:'take',pcm,start:t.start,sr:this.rate,done:false},[pcm.buffer]);
      }
    }
    t.left-=n;
    if(t.left<=0){this.finishTake();this.song.command('pause')}
  }
  message(m){
    let e=this.e;
    switch(m.kind){
    case 'piano':this.piano.command(m);this.wait=0;break;
    case 'desk':
      for(const [i,k,v] of m.changes){
         if(i===10&&k===0)this.desk=!!v;
         if(i===10&&k===16)this.micLive=!!v;
         e.deskSet(i,k,v);
      }
      this.wait=0;break;
    case 'song':
      if(m.op==='update')this.song.update(m.project,m.added);
      else if(m.op==='take'){
        if(!this.take)this.take={start:this.song.pos/this.rate,used:0,data:new Int16Array(32768),started:false,left:Math.min(300*this.rate,m.maxFrames)};
      }else{
        if(this.take)this.finishTake();
        this.song.command(m.op,m.value)
      }
      this.wait=0;break;
    case 'live':e.liveEvent(m.c,m.id||0,m.a||0,m.b||0);this.wait=0;break;
    case 'liveBatch':
      try{this.loadClips(m);this.post({kind:'reply',key:m.key})}
      catch(err){this.post({kind:'reply',key:m.key,error:err.message})}
      break;
    case 'perf':e.performance(m.id,m.c,m.a||0,m.b||0);this.wait=0;break;
    case 'pattern':
      for(let j=0;j<128;j++)e.performance(8*m.id+(j>>4),10,j%16,m.data[j]);
      break;
    case 'padBuffer':case 'readPcm':case 'attach':case 'detach':{
      try{
        const id=m.id;let pcm;
        if(m.kind==='padBuffer'){
          const p=this.place(id+4,m.pcm.byteLength);
          new Int16Array(e.memory.buffer,p,m.pcm.length).set(m.pcm);
          e.padLoad(id,p,m.pcm.length/2,m.sr);
          for(const [c,a,b] of m.settings)e.performance(id,c,a,b);
        }else if(m.kind==='readPcm'){
          const block=this.blocks[id];
          if(!block||m.start<0||m.end>block.size/4||m.end<=m.start)throw Error('음원 범위를 확인하세요.');
          pcm=new Int16Array(e.memory.buffer,block.pos+4*m.start,2*(m.end-m.start)).slice();
        }else if(m.kind==='attach'){
          const len=m.parts[0].length;
          if(m.parts.length!==4||m.parts.some(x=>x.length!==len)||m.start<0||m.start+len/2>this.blocks[id].size/4)throw Error('분리 음원 길이가 맞지 않습니다.');
          const p=this.place(36+id,len*8);
          for(let j=0;j<4;j++)new Int16Array(e.memory.buffer,p+j*len*2,len).set(m.parts[j]);
          e.setParts(id,p,m.start,len/2);
        }else{
          e.setParts(id,0,0,0);delete this.blocks[36+id];
        }
        this.post({kind:'reply',key:m.key,pcm},pcm?[pcm.buffer]:[]);
      }catch(error){this.post({kind:'reply',key:m.key,error:error.message})}
      break;
    }
    case 'track':
      try{
        const p=this.place(m.id,m.pcm.byteLength);
        new Int16Array(e.memory.buffer,p,m.pcm.length).set(m.pcm);
        delete this.blocks[36+m.id];e.loadTrack(m.id,p,m.pcm.length>>1,m.sr,m.bpm,m.offset);
        for(let cmd of m.params)e.eventDJ(m.id,...cmd,0,0);
        this.post({kind:'loaded',id:m.id});this.wait=0;
      }catch(err){this.post({kind:'failed',id:m.id,error:err.message})}break;
    case 'ctrl':
      if(m.c>=33&&m.c<=36)this.fxMessage(m);
      else e.eventDJ(m.id,m.c,m.a||0,m.b||0);
      this.wait=0;break;
    case 'route':this.route=m.mode;e.eventDJ(0,55,0,0);break;
    case 'rec':if(m.on){this.rec=new Int16Array(32768);this.used=0;this.recording=true}
      else if(this.recording){this.flush(true);this.recording=false;}break;
    }
  }
  flush(done){
    const pcm=done?this.rec.slice(0,this.used):this.rec;
    this.post({kind:'pcm',pcm,done},[pcm.buffer]);
    this.used=0;if(!done)this.rec=new Int16Array(32768);
  }
  process(out,ins){
    const n=out[0].length,e=this.e,v=this.views;
    if(this.take)this.capture(ins,n);
    if(this.micLive&&this.desk&&ins?.[0]){
       v[6].set(ins[0]);v[7].set(ins[1]||ins[0]);
    }
    if(this.piano.rolling||this.piano.voices.length)this.piano.block(v[8],v[9],n);
    if(this.song.song)this.song.block(v[4],v[5],n);
    e.render(n);
    if(this.route===1){
      for(let j=0;j<n;j++){
        out[0][j]=(v[0][j]+v[1][j])*.5;out[1][j]=(v[2][j]+v[3][j])*.5;
      }
    }else{
      out[0].set(v[0].subarray(0,n));out[1].set(v[1].subarray(0,n));
      for(let j=2;j<out.length;j++)out[j].fill(0);
      if(this.route===3&&out.length>=6){
         out[2].set(v[2].subarray(0,n));out[3].set(v[3].subarray(0,n));
         out[4].set(v[10].subarray(0,n));out[5].set(v[11].subarray(0,n));
      }else if(this.route===4&&out.length>=4){
         for(let j=0;j<n;j++){out[2][j]=.5*(v[2][j]+v[3][j]);out[3][j]=.5*(v[10][j]+v[11][j]);}
      }else if(this.route===2&&out.length>=4){out[2].set(v[2].subarray(0,n));out[3].set(v[3].subarray(0,n));}
    }
    if(this.recording){
      for(let j=0;j<n;j++){
        this.rec[this.used++]=Math.round(32767*v[0][j]);
        this.rec[this.used++]=Math.round(32767*v[1][j]);
        if(this.used===this.rec.length)this.flush(false);
      }
    }
    this.wait-=n;
    if(this.wait<=0){
      this.wait=this.rate/35;
      const data=new Float64Array(4*17);
      for(let i=0;i<4;i++)if(this.blocks[i])for(let j=0;j<17;j++)data[i*17+j]=e.readDJ(i,j);
      const performance=new Int32Array(11);
      for(let j=0;j<11;j++)performance[j]=e.getPerf(j);
      const live=new Float64Array(40);
      for(let j=0;j<live.length;j++)live[j]=e.readLive(j);
      const desk=this.desk?Float32Array.from({length:15},(_,i)=>e.deskRead(i)):null;
      this.post({kind:'state',desk,piano:this.piano.state(),data,performance,live,song:this.song.song?this.song.state():null},[data.buffer,performance.buffer,live.buffer]);
    }
  }
}

