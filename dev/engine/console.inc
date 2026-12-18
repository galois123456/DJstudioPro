// Performance console. All delay lines and detector storage are statically bounded.
// Inputs A-D, pads, drums, live, arrangement, instrument and mic.
constexpr int CHANNELS=10,DLEN=196608,SHORT=65536;
static float delays[DLEN][2], rooms[4][16384], colorsMem[CHANNELS][SHORT][2];
struct Channel {
    Smooth gain,level,balance,send[2],duck,color,gates,bands[3],comp;
    Tone eq[2];float hp[2],state[2],env,meter,hold[2];
    int type,count,tape,written;
    bool muted,solo,cue;
    void init(){
       gain.reset(1);level.reset(1);gates.reset(1);
       for(auto &e:bands)e.reset(1);
    }
    void clear(){
       state[0]=state[1]=hold[0]=hold[1]=0;
       tape=written=count=0;
    }
    void process(int i,float *p,float rnd,bool filter,float hpCut,float tempo){
       if(i>=4){
          const float g=gain.tick(),l=bands[0].tick(),m=bands[1].tick(),h=bands[2].tick();
          for(int c=0;c<2;c++){
             float v=p[c]*g;
             if(i==9){hp[c]+=hpCut*(v-hp[c]);if(filter)v-=hp[c];}
             p[c]=eq[c].apply(v,l,m,h,1,0,false);
          }
          float pk=max2(absf(p[0]),absf(p[1])),a=comp.tick();
          env+=(pk-env)*(pk>env?.015f:.00032f);
          float limit=.55f-a*.49f;
          float scale=env>limit?(limit+(env-limit)*(1-.94f*a))/env:1;
          float pan=balance.tick();
          p[0]*=scale*(1-max2(0,pan));p[1]*=scale*(1+min2(0,pan));
       }
       float v=color.tick(),w=absf(v);
       if(w<.0001f){
          if(written)clear();
          return;
       }
       if(type==0||type==1){
          // Bipolar sweep and signal-keyed noise. A zero input cannot open the noise gate.
          const float f=v<0?1-w:w;
          const float k=coeff(42+15600*f*f*f);
          const float dry=1-min2(w*8,1);
          const float ns=rnd*min2(1,(absf(p[0])+absf(p[1]))*6)*.44f;
          for(int c=0;c<2;c++){
             float x=type==1?ns:p[c];
             state[c]+=k*(x-state[c]);hold[c]+=k*(state[c]-hold[c]);
             float y=v>0?x-state[c]:hold[c];
             if(type==0)p[c]=x*dry+(1-dry)*y;
             else p[c]+=y*w;
          }
       }else if(type==2){
          // Dub echo, left = eighth, right = dotted eighth.
          int d=(int)clip(hz*60/tempo*(v<0?.5:.75),1,SHORT-1),r=(tape+SHORT-d)%SHORT;
          for(int c=0;c<2;c++){
             float y=written>=d?colorsMem[i][r][c]:0;
             state[c]+=.33f*(y-state[c]);
             colorsMem[i][tape][c]=clip(p[c]+state[c]*(.22f+.61f*w),-2,2);
             p[c]+=state[c]*w;
          }
          tape=(tape+1)%SHORT;if(written<SHORT)written++;
       }else if(type==3){
          for(int c=0;c<2;c++){
             float x=p[c],z=x*(1+23*w);
             float y=v<0?driveSoft(z):clip(z,-.72,.72);
             p[c]+=w*(y-x);
          }
       }else{
          if(--count<=0){
             count=1+(int)(w*w*42);
             const float res=2048/(1+200*w*w);
             for(int c=0;c<2;c++)hold[c]=v>0?__builtin_floorf(p[c]*res+.5f)/res:p[c];
          }
          for(int c=0;c<2;c++)p[c]+=w*(hold[c]-p[c]);
       }
    }
};
struct Console {
    bool active,filter,mic,solo,boothMic;
    int key,monitor,delayIndex,delayWritten,roomIndex,roomWritten;
    unsigned random;
    float threshold,attack,release,attackMS,releaseMS,hpf,tempo,division,detector,reduction,delayLength;
    float x[CHANNELS][2],post[CHANNELS],kick,booth[2],boothOffset[2],returns[2],damp[4],echoFilter[2],boothPeak,cuePeak;
    Smooth ret[2],feedback,decay,boothGain;
    Channel strips[CHANNELS];
    void init(){
        for(auto &s:strips)s.init();
        strips[9].muted=true;strips[9].gates.reset(0);tempo=120;division=.5f;feedback.reset(.42f);decay.reset(.57f);
        ret[0].reset(.55f);ret[1].reset(.5f);
        filter=true;hpf=coeff(100);key=10;threshold=.08f;
        attack=1/(hz*.005);release=1/(hz*.19);boothGain.reset(.5f);random=7853567;
    }
    void resetTails(){
        delayIndex=roomIndex=delayWritten=roomWritten=0;delayLength=detector=reduction=0;
        for(float &s:damp)s=0;
        for(float &s:echoFilter)s=0;
        for(auto &s:strips)s.clear();
    }
    void setupFrame(int j){
        for(int i=0;i<CHANNELS;i++){
           x[i][0]=x[i][1]=0;post[i]=1;
        }
        x[7][0]=out[4][j];x[7][1]=out[5][j];
        x[8][0]=out[8][j];x[8][1]=out[9][j];
        if(mic){x[9][0]=out[6][j];x[9][1]=out[7][j];}
        kick=0;
    }
    void wet(float* p,float* a,float* b){
        const float fb=feedback.tick(),room=decay.tick();
        float len=clip(hz*60/tempo*division,1,DLEN-2);
        if(!delayLength)delayLength=len;
        delayLength+=.0014f*(len-delayLength);
        int d=(int)delayLength,r=(delayIndex+DLEN-d)%DLEN;
        float f=delayLength-d,v=ret[0].tick(),pk=0;
        for(int c=0;c<2;c++){
           float y=delayWritten>d?delays[r][c]+f*(delays[r?r-1:DLEN-1][c]-delays[r][c]):0;
           echoFilter[c]+=.65f*(y-echoFilter[c]);
           p[c]+=y*v;pk=max2(pk,absf(y*v));
        }
        for(int c=0;c<2;c++)delays[delayIndex][c]=clip(a[c]+fb*echoFilter[1-c],-2,2);
        if(++delayIndex==DLEN)delayIndex=0;if(delayWritten<DLEN)delayWritten++;
        returns[0]=max2(pk,returns[0]*.99986f);
        const double times[4]={.02973,.03711,.04151,.04373};
        float sum=0;
        for(int k=0;k<4;k++){
           int delay=(int)min2(16383,hz*times[k]);
           float y=roomWritten>=delay?rooms[k][(roomIndex+16384-delay)%16384]:0;
           damp[k]+=.51f*(y-damp[k]);sum+=damp[k];
        }
        v=ret[1].tick();pk=0;
        for(int k=0;k<4;k++){
           rooms[k][roomIndex]=.46f*b[k%2]+(.5f*sum-damp[k])*(.42f+.54f*room);
        }
        for(int c=0;c<2;c++){
           float z=v*(damp[c]+damp[c+2]);
           p[c]+=z;pk=max2(pk,absf(z));
        }
        returns[1]=max2(pk,returns[1]*.99986f);
        roomIndex=(roomIndex+1)%16384;if(roomWritten<16384)roomWritten++;
    }
    void sum(float* p,float* cue){
        random=1664525u*random+1013904223u;
        const float noise=(int)random*(1.f/2147483648.f);
        for(int i=0;i<CHANNELS;i++){
           Channel& s=strips[i];s.process(i,x[i],noise,filter,hpf,tempo);
           if(i==9&&!mic)x[9][0]=x[9][1]=0;
           if(i>=4){
             s.gates.target=(!s.muted&&(!solo||s.solo))?1:0;
             post[i]=s.gates.tick()*s.level.tick();
           }
           float peak=max2(absf(x[i][0]),absf(x[i][1]));
           s.meter=max2(s.meter*.99986f,peak);
        }
        const float hit=key==10?kick:max2(absf(x[key][0]),absf(x[key][1]));
        detector=max2(hit,detector*(1-release));
        float target=detector>threshold?1-threshold/detector:0;
        reduction+=(target-reduction)*(target>reduction?attack:release);
        float a[2]={},b[2]={},voice[2]={};
        for(int i=0;i<CHANNELS;i++){
           Channel& s=strips[i];const float da=s.duck.tick(),f=post[i]*(i==key?1:1-da*reduction);
           float echo=s.send[0].tick(),reverb=s.send[1].tick();
           for(int c=0;c<2;c++){
              if(s.cue)cue[c]+=x[i][c];
              float z=x[i][c]*f;p[c]+=z;
              a[c]+=echo*z;b[c]+=reverb*z;
              if(i==9)voice[c]=z;
           }
        }
        wet(p,a,b);
        float amp=boothGain.tick();
        for(int c=0;c<2;c++){
           float v=monitor==1?cue[c]:monitor==2?x[7][c]:monitor==3?x[6][c]:p[c]-(boothMic?0:voice[c]);
           boothOffset[c]=v-p[c];
           booth[c]=safe(v*amp);
           boothPeak=max2(boothPeak*.99993f,absf(booth[c]));
        }
    }
} desk;

