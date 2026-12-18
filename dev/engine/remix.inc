// Pad voices and musical time run in the same callback as the master.
// Units for lengths/trim: source frames. Sequencer phase: 16th notes.
constexpr int NP=32,LANES=8;
struct PadBuffer {
 const Frame* audio;
 int n,from,to,mode,choke;
 double sr,rate,beats;
 float gain,pan;
 void load(const Frame* src,int frames,double rateHz){
    audio=src;n=to=frames;from=mode=choke=0;sr=rateHz;gain=.8f;rate=1;pan=beats=0;
 }
};
struct PadVoice {
 bool live,releasing,gateHeld;
 int slot;
 double pos;
 float env,loud,tail[2],prev[2];
 void start(int id,const PadBuffer& p,float a){
    slot=id;pos=p.from;live=true;releasing=gateHeld=false;env=0;loud=a;
    for(int c=0;c<2;c++)tail[c]=prev[c];
 }
 void step(const PadBuffer& p,float *out,double bpm,float volume,bool drums,bool roll=false){
    if(!live)return;
    if(!p.audio||p.to<=p.from){live=false;return;}
    if(pos<p.from)pos=p.from;
    if(pos>=p.to){
       if(!drums&&((p.mode==1&&(gateHeld||roll))||(!roll&&p.mode==2))&&!releasing)pos=p.from+modulo(pos-p.from,p.to-p.from);
       else {live=false;prev[0]=prev[1]=0;return;}
    }
    const int k=(int)pos,k2=k+1<p.to?k+1:k;
    float f=pos-k;
    double inc=p.rate*p.sr/hz;
    if(!drums&&p.beats>0)inc=(p.to-p.from)*bpm/(60.*hz*p.beats);
    env+=releasing?-.009f:.024f;
    if(env>1)env=1;
    if(env<=0){live=false;prev[0]=prev[1]=0;return;}
    float fade=(float)min2(1.,(p.to-pos)/(inc*64.));
    if(!drums&&p.mode!=0)fade*=min2(1.,(pos-p.from)/(inc*32.));
    for(int c=0;c<2;c++){
       float sample=p.audio[2*k+c]*(1-f)+p.audio[2*k2+c]*f;
       const float bal=1.f-max2(0,c?-p.pan:p.pan);
       float v=sample*(1.f/32768)*env*fade*p.gain*bal*loud+tail[c];
       tail[c]*=.93f;
       out[c]+=v*volume;prev[c]=v;
    }
    pos+=inc;
 }
};
// Master hold preserves individual transports and all fractional phase counters.
int heldBuses=0;
unsigned heldPads=0;
struct BeatBox {
 PadBuffer pads[NP];PadVoice voices[NP+LANES];
 // Each held roll owns a fractional output-frame countdown. No UI timer jitter.
 double period[NP],nextHit[NP];float strength[NP];
 int bank,pattern,pending,fillReturn,follow,replace,stepIndex,mode,armedFill;
 int mask,cell[4][LANES][16],tickSerial;
 float sampleLevel,drumLevel,swing,channel[LANES];
 double bpm,phase,wait;
 bool chain;
 void init(){
    pending=fillReturn=follow=replace=stepIndex=-1;mode=0;bpm=120;
    sampleLevel=.8f;drumLevel=.74f;for(auto &x:channel)x=1;
 }
 void trigger(int index,int id,float val){
    auto &p=pads[id];if(!p.audio)return;
    if(p.choke)for(auto &v:voices)if(v.live&&pads[v.slot].choke==p.choke)v.releasing=true;
    voices[index].start(id,p,val);
 }
 void stop(){
    mode=armedFill=0;stepIndex=-1;replace=-1;phase=wait=0;
    if(fillReturn>=0)pattern=fillReturn;
    if(pending>=0)pattern=pending;
    fillReturn=pending=-1;
    for(int j=NP;j<NP+LANES;j++)voices[j].releasing=true;
 }
 void drumStep(int step,bool half){
    for(int j=0;j<LANES;j++){
       int data=cell[pattern][j][step];
       if((mask&(1<<j))||!(data&127)||(half&&data<128))continue;
       trigger(NP+j,16*bank+j,(data&127)*(half?.0062f:.007875f));
    }
 }
 void rollBar(){
    if(fillReturn>=0){pattern=fillReturn;fillReturn=-1;}
    else if(armedFill){fillReturn=pattern;pattern=3;armedFill=0;}
    else if(pending>=0){pattern=pending;pending=-1;}
    else if(chain)pattern=(pattern+1)&3;
 }
 bool halfDone;
 void clock(double tempo,bool playing){
    if(!mode||!playing)return;
    const double delta=tempo/(15.*hz);
    if(mode==2){
      if(wait>1.e-7){wait-=delta;return;}
      mode=1;phase=0;
    }
    if(phase>=16.-1.e-8){phase=max2(0,phase-16);rollBar();stepIndex=-1;}
    int next=stepIndex+1;
    if(next<16&&phase>=next+(next%2?swing:0)-1.e-8){
      stepIndex=next;halfDone=false;drumStep(stepIndex,false);++tickSerial;
    }
    if(!halfDone&&phase>=stepIndex+.5+.5*swing){
       halfDone=true;drumStep(stepIndex,true);
    }
    phase+=delta;
 }
 void process(float* out,double tempo,bool playing,float* drums=nullptr,float* key=nullptr){
    if(!(heldBuses&32))clock(tempo,playing);
    for(int k=0;k<NP+LANES;k++){
       if(k<NP?bool(heldPads&(1u<<k)):bool(heldBuses&32))continue;
       const bool roll=k<NP&&period[k]>0;
       if(roll){
          if(nextHit[k]<=1.e-6){trigger(k,k,strength[k]);nextHit[k]+=period[k];}
          nextHit[k]-=1;
       }
       auto &v=voices[k];if(!v.live)continue;
       bool drum=k>=NP;
       float level=drum?((mask&(1<<(k-NP)))?0:drumLevel*channel[k-NP]):sampleLevel;
       float* target=drums&&drum?drums:out;
       v.step(pads[v.slot],target,tempo,level,drum,roll);
       if(k==NP&&key)*key=max2(absf(target[0]),absf(target[1]));
    }
 }
} box;
