// DJ Studio Pro - common stereo engine. No allocation, I/O or framework calls in render().
using Frame = short;
static_assert(sizeof(Frame)==2,"16 bit PCM required");
static inline double max2(double a,double b){return a>b?a:b;}
static inline double min2(double a,double b){return a<b?a:b;}
static inline double clip(double x,double a,double b){return min2(b,max2(a,x));}
static inline double modulo(double x,double y){return x-y*__builtin_floor(x/y);}
static inline float absf(float x){return x<0?-x:x;}
static inline float safe(float x){
    float a=absf(x);
    if(a<.82f)return x;
    float v=(a-.82f)/.18f;
    return (x<0?-1:1)*(.82f+.18f*v/(1+v));
}
#ifdef __wasm__
extern "C" void *memset(void *p,int v,unsigned long n){
    for(unsigned long i=0;i<n;i++) ((unsigned char*)p)[i]=v;
    return p;
}
extern "C" unsigned char __heap_base;
extern "C" unsigned heap(){return (unsigned long)&__heap_base;}
#endif
namespace {
constexpr int N=4, BLOCK=2048;
double hz=48000;
float out[34][BLOCK], meter[6];
float cross=.5f,crossTarget=.5f,volume=.75f,volTarget=.75f,phones=.5f,mix=0;
bool mute=false;
float bLo,bHi;
inline float coeff(double f){return float(6.283185307*f/(hz+6.283185307*f));}
struct Smooth {
    float value,target;
    void reset(float v){value=target=v;}
    float tick(){return value+=.008f*(target-value);}
};
struct Tone {
    float lo,wide,z,z2;
    float apply(float x,float low,float mid,float high,float cut,float blend,bool hp){
        lo+=bLo*(x-lo);wide+=bHi*(x-wide);
        x=lo*low+(wide-lo)*mid+(x-wide)*high;
        z+=cut*(x-z);z2+=cut*(z-z2);
        return x + ((hp?x-z:z2)-x)*blend;
    }
};
#include "fx.inc"
#include "remix.inc"
#include "console.inc"
struct Deck {
    const Frame* audio;
    double sr, pos, rate, speed, beats, offset, point, initial, finish, cuePos, hand, cursor, velocity, parked, auditionStart, auditionEnd;
    int length, master, reverse, assign, kills;
    bool muted,solo;float env; Smooth pan,comp,onAir,band[3],routeLevel;
    Insert insert[SLOTS];
    bool play,preview,loop,grab,slip,pfl,grid,rolling;
    Tone tone[2];
    Smooth gain, level, low, mid, high, blend, cut, gate,bend;
    bool hp;
    #include "parts.inc"
    #include "stretch.inc"
    void init(){
        master=-1;reverse=1;rate=speed=1;level.reset(.9);gain.reset(1);low.reset(1);mid.reset(1);high.reset(1);
        cut.reset(1);blend.reset(0);bend.reset(1);
        onAir.reset(1);routeLevel.reset(1);pan.reset(0);comp.reset(0);
        for(int j=0;j<SLOTS;j++)insert[j].init(j);
        for(auto &b:band)b.reset(1);
    }
    double size()const{return 60.*sr/beats;}
    double snap(double x)const{return grid?offset+size()*__builtin_floor(.5+(x-offset)/size()):x;}
    double bound(double x)const{return clip(x,0,max2(0,length-1));}
    double wrap(double p)const{return initial+modulo(p-initial,finish-initial);}
    void jump(double p){
        auditionEnd=0;restart();clearMotion();pos=cursor=hand=bound(p);
        if(pos<initial||pos>=finish)loop=false;
    }
    void align(Deck& src){
        if(!audio||!src.audio)return;
        rate=clip(src.beats*src.rate/beats,.1,4);
        speed=rate;
        if(!src.play)return;
        double step=size(),dist=(src.pos-src.offset)/src.size()-(pos-offset)/step;
        double next=pos+(dist-__builtin_floor(dist+.5))*step;
        if(next<0)next+=step;
        if(next>=length)next-=step;
        jump(loop?wrap(next):next);
    }
    void startLoop(double n){
        auditionEnd=0;restart();
        if(n<=0){loop=false;return;}
        double len=n*size();
        if(len>length+.001)return;
        if(!loop)initial=grid?offset+size()*__builtin_floor((pos-offset)/size()+.00001):pos;
        initial=clip(initial,0,max2(0,length-len));finish=initial+len;
        loop=true;
        if(pos<initial||pos>=finish)pos=wrap(pos);
    }
    void stopPreview(){if(preview){play=false;preview=false;jump(cuePos);}}
    #include "vinyl.inc"
};
Deck decks[N];
#include "live.inc"
}
extern "C" {
#include "performance.inc"
#include "console-api.inc"
#include "live-api.inc"
void setup(double sr){
    heldBuses=0;heldPads=0;
    stage=LiveGrid{};stage.init();
    box=BeatBox{};box.init();bus=Bus{};bus.init();for(auto &m:meter)m=0;hz=sr;desk=Console{};desk.init();bLo=coeff(235);bHi=coeff(3400);
    for(Deck& d:decks){d=Deck{};d.init();}
    cross=crossTarget=.5f;volume=volTarget=.75f;phones=.5f;mix=0;mute=false;
}
float* output(int i){return out[i];}
void loadTrack(int i,const Frame* ptr,int n,double sr,double bpm,double offset){
    Deck& d=decks[i];
    if(box.follow==i)box.stop();
    if(stage.follow==i)stage.stop();
    d=Deck{};d.init();
    meter[i+2]=0;d.assign=i%2?1:-1;d.sr=sr;d.audio=ptr;d.length=n;d.beats=bpm;d.offset=offset*sr;d.grid=true;
    for(auto& other:decks)if(other.master==i)other.master=-1;
}
// Times at this boundary are in seconds. Beat counts use quarter notes.
void eventDJ(int i,int action,double a,double b){
    if(action>=33&&action<=36&&i>=0&&i<=N){
        int slot=(int)clip(a,0,i==N?7:SLOTS-1);
        auto &f=i==N?stage.fx[slot]:decks[i].insert[slot];
        if(action==33)f.select((int)clip(b,1,10));
        if(action==34)f.beats=clip(b,.0625,4);
        if(action==35)f.depth.target=clip(b,0,1);
        if(action==36)f.amount.target=clip(b,0,1);
        return;
    }
    if(action>=50){
        switch(action){
            case 50:crossTarget=clip(a,0,1);break;
            case 51:volTarget=clip(a,0,1.3);break;
            case 52:phones=clip(a,0,1);break;
            case 53:mix=clip(a,0,1);break;
            case 54:mute=a!=0;break;
            case 55:for(auto& d:decks)d.pfl=false;for(auto& s:desk.strips)s.cue=false;break;
            case 56:bus.curve=(int)clip(a,0,2);break;
            case 57:bus.reverse=a!=0;break;
            case 58:bus.mono=a!=0;break;
            case 59:case 60:case 61:bus.bands[action-59].target=clip(a,0,3.5);break;
            case 62:bus.ceiling.target=clip(a,.25,1);break;
            case 63:heldBuses=(int)a;heldPads=(unsigned)b;break;
        }
        return;
    }
    Deck& d=decks[i];
    if(!d.audio)return;
    switch(action){
        case 0: // toggle, or latch a cue audition
            if(d.preview){d.preview=false;d.play=true;break;}
            d.auditionEnd=0;d.play=!d.play;
            d.restart();if(d.play&&d.master>=0)d.align(decks[d.master]);
            break;
        case 1:d.jump(a*d.sr);break;
        case 2:d.rate=clip(a,.1,4);d.master=-1;break;
        case 3:
            if(d.play){d.play=d.preview=false;d.jump(d.cuePos);}
            else if(__builtin_fabs(d.pos-d.cuePos)>.0005*d.sr){d.cuePos=d.bound(d.snap(d.pos));d.jump(d.cuePos);}
            else{d.jump(d.cuePos);d.play=d.preview=true;}
            break;
        case 4:d.stopPreview();break;
        case 5:d.jump(a*d.sr);d.play=true;d.preview=false;break;
        case 6:d.startLoop(a);break;
        case 7:d.point=d.bound(d.snap(d.pos));break;
        case 8:{
            double last=d.bound(d.snap(d.pos));
            if(last>d.point+.01*d.sr){d.initial=d.point;d.finish=last;d.loop=true;d.pos=d.initial;}
            break;}
        case 9:if(a<0 || (int)a==i){d.master=-1;break;}
            if((int)a>=N||!decks[(int)a].audio)break;
            d.master=(int)a;decks[d.master].master=-1;d.align(decks[d.master]);break;
        case 10:d.grid=a!=0;break;
        case 11:d.beats=clip(a,35,320);d.offset=b*d.sr;break;
        case 12:d.slip=a!=0;break;
        case 13:d.auditionEnd=0;d.restart();d.reverse=a?-1:1;break;
        case 14:d.auditionEnd=0;d.catchDisc();break;
        case 15:d.stroke(a,b);break;
        case 16:d.release(a,b);break;
        case 17:d.bend.target=clip(a,.4,1.6);break;
        case 18:d.jump(d.pos+a*d.size());break;
        case 19:d.pfl=a!=0;break;
        case 20:d.gain.target=clip(a,0,2);break;
        case 21:d.low.target=clip(a,0,3.5);break;
        case 22:d.mid.target=clip(a,0,3.5);break;
        case 23:d.high.target=clip(a,0,3.5);break;
        case 24:{
            d.hp=a>0;double m=clip(__builtin_fabs(a),0,1);
            d.blend.target=clip(m*8,0,1);
            double p=1-m;
            d.cut.target=coeff(d.hp?25+7100*m*m*m:65+15500*p*p*p);
            break;}
        case 25:d.level.target=clip(a,0,1);break;
        case 26:d.insert[0].depth.target=clip(a,0,1);break;
        case 27:if(!d.rolling&&!d.loop){d.rolling=true;d.parked=d.pos;d.startLoop(a);}break;
        case 28:if(d.rolling){d.loop=d.rolling=false;d.jump(d.parked);}break;
        case 29:d.cuePos=d.bound(a*d.sr);break;
        case 30:d.preview=false;d.play=false;d.jump(d.cuePos);break;
        case 31:d.keyLock=a!=0;d.restart();break;
        case 32:d.pitch=clip(a,.5,2);d.restart();break;
        case 37:d.muted=a!=0;break;
        case 38:d.solo=a!=0;break;
        case 39:d.assign=(int)clip(a,-1,1);break;
        case 40:d.pan.target=clip(a,-1,1);break;
        case 41:d.comp.target=clip(a,0,1);break;
        case 43: // Restore raw loop bounds without moving or snapping the saved position.
            if(a>=0&&b>a&&b*d.sr<=d.length+.01){d.initial=a*d.sr;d.finish=min2(b*d.sr,d.length);d.loop=true;}
            break;
        case 44:d.point=d.bound(a*d.sr);break;
        case 45:if(a>=0&&a<N&&(int)a!=i&&decks[(int)a].audio)d.master=(int)a;break;
        case 48: // Region audition uses the audio clock, even in a background tab.
            d.loop=d.rolling=d.preview=false;d.reverse=1;d.jump(a*d.sr);
            d.auditionStart=d.pos;d.auditionEnd=clip(b*d.sr,d.pos+1,d.length);d.play=true;
            break;
        case 49:
            d.auditionEnd=0;d.play=d.grab=d.preview=false;d.restart();d.clearMotion();break;
        case 42:d.kills=(int)clip(a,0,7);for(int k=0;k<3;k++)d.band[k].target=(d.kills&(1<<k))?0:1;break;
    }
}
double readDJ(int i,int param){
    Deck& d=decks[i];
    if(param==14)return meter[i+2];
    if(param==15)return meter[0];
    if(param==16)return meter[1];
    if(!d.audio)return 0;
    switch(param){
        case 0:return d.pos/d.sr; case 1:return d.play;case 2:return d.rate;
        case 3:return d.loop;case 4:return d.initial/d.sr;case 5:return d.finish/d.sr;
        case 6:return d.cuePos/d.sr;case 7:return d.master;case 8:return d.grab;
        case 9:return d.point/d.sr;case 10:return d.pfl;case 11:return d.rolling;
        case 12:return d.preview;case 13:return d.reverse;
    }
    return 0;
}
void renderSources(int frames,int taps){
    bool solo=false;
    for(auto &d:decks)if(d.audio&&d.solo)solo=true;
    if(desk.active){
        for(int i=4;i<CHANNELS;i++)if(desk.strips[i].solo&&(i!=9||desk.mic))solo=true;
        desk.solo=solo;
    }
    for(int j=0;j<frames;j++) {
        cross+=(crossTarget-cross)*.009f;
        if(absf(cross-crossTarget)<.00001f)cross=crossTarget;
        volume+=((mute?0:volTarget)-volume)*.007f;
        float u=bus.reverse?1-cross:cross,gl=1-u,gr=u;
        if(bus.curve==0){gl=__builtin_sqrtf(gl);gr=__builtin_sqrtf(gr);}
        else if(bus.curve==2){gl=min2(1,gl*20);gr=min2(1,gr*20);}
        // Buses 4-5 carry the timeline submix, before master processing and recording.
        float stereo[2]={out[4][j],out[5][j]},cue[2]={0,0};
        if(taps){
            for(int i=12;i<26;i++)out[i][j]=0;
            for(int c=0;c<2;c++){out[26+c][j]=out[4+c][j];out[28+c][j]=out[8+c][j];}
        }
        if(desk.active){desk.setupFrame(j);stereo[0]=stereo[1]=0;}
        else{stereo[0]+=out[8][j];stereo[1]+=out[9][j];}
        for(int k=4;k<10;k++)out[k][j]=0;
        double tempo=box.bpm;bool running=true;
        if(box.follow>=0){
            Deck& src=decks[box.follow];
            if(src.audio){tempo=src.beats*src.speed;running=src.play&&!(heldBuses&(1<<box.follow));}
            else running=false;
            // A short separated clip must never double the drums of the dry song.
            if(box.replace>=0&&(!src.parts||!src.partOn||
                src.pos>=src.endPart||(box.mode==1&&src.pos+1<src.beginPart)))box.stop();
        }
        if(desk.active){
            if(!(heldBuses&16))stage.render(desk.x[6]);
            box.process(desk.x[4],tempo,running,desk.x[5],&desk.kick);
            if(taps)for(int c=0;c<2;c++){
                out[20+c][j]=desk.x[6][c];out[22+c][j]=desk.x[4][c];out[24+c][j]=desk.x[5][c];
            }
        }else if(taps){
            float live[2]={},pads[2]={},drums[2]={};
            if(!(heldBuses&16))stage.render(live);
            box.process(pads,tempo,running,drums);
            for(int c=0;c<2;c++){
                out[20+c][j]=live[c];out[22+c][j]=pads[c];out[24+c][j]=drums[c];
                stereo[c]+=live[c]+pads[c]+drums[c];
            }
        }else{if(!(heldBuses&16))stage.render(stereo);box.process(stereo,tempo,running);}
        for(int i=0;i<N;i++){
            Deck& d=decks[i]; if(!d.audio||(heldBuses&(1<<i)))continue;
            if(d.master>=0){Deck& m=decks[d.master];d.rate=clip(m.beats*m.rate/d.beats,.1,4);}
            d.speed+=(d.rate-d.speed)*.007;
            double inc=d.speed*d.bend.tick()*d.sr/hz*d.reverse;
            d.advanceParts(box.mode==1&&box.replace==i);
            if(d.lifted&&!d.queued)d.release(d.liftRate,d.liftTime);
            bool vinyl=d.grab||d.coast;
            if(vinyl)d.platterStep(inc);
            d.gate.target=vinyl?clip(__builtin_fabs(d.velocity)*hz/d.sr*19,0,1):(d.play?1:0);
            float scale=d.gate.tick()*d.gain.tick()*(1.f/32768);
            if(d.auditionEnd>0)scale*=clip((d.auditionEnd-d.pos)/(128.*inc),0.,1.);
            int k=(int)d.pos;if(k>=d.length||k<0){d.jump(0);k=0;d.play=false;}
            float x[2];if(vinyl)d.vinylAudio(x);else d.source(x);
            float low=d.low.tick()*d.band[0].tick(),mid=d.mid.tick()*d.band[1].tick(),high=d.high.tick()*d.band[2].tick();
            float cut=d.cut.tick(),blend=d.blend.tick();
            for(int c=0;c<2;c++)x[c]=d.tone[c].apply(x[c]*scale,low,mid,high,cut,blend,d.hp);
            const float detector=max2(absf(x[0]),absf(x[1])),amount=d.comp.tick();
            d.env+=(detector-d.env)*(detector>d.env?.014f:.00027f);
            if(amount>0){
                float limit=.58f-.48f*amount;
                float reduction=d.env>limit?(limit+(d.env-limit)*(1-.92f*amount))/d.env:1;
                float ratio=(1+.36f*amount)*reduction;
                x[0]*=ratio;x[1]*=ratio;
            }
            const float beats=d.beats*d.rate/60.;
            for(int k=0;k<SLOTS;k++)if(d.insert[k].active())d.insert[k].apply(i,k,x,beats,(d.pos-d.offset)/d.size());
            d.onAir.target=(!d.muted&&(!solo||d.solo))?1:0;
            float pan=d.pan.tick();
            d.routeLevel.target=d.assign<0?gl:(d.assign>0?gr:1);
            float lvl=d.level.tick()*d.routeLevel.tick()*d.onAir.tick();
            float peak=0;
            for(int c=0;c<2;c++){
                float y=x[c]*(1.f-max2(0,c==0?pan:-pan));
                if(absf(y)>peak)peak=absf(y);
                if(taps)out[12+2*i+c][j]=y; // Post insert, pre fader.
                if(desk.active){desk.x[i][c]=y;desk.post[i]=lvl;desk.strips[i].cue=d.pfl;}
                else{stereo[c]+=y*lvl;if(d.pfl)cue[c]+=y;}
            }
            meter[i+2]=max2(meter[i+2]*.99986f,peak);
            if(d.play&&!vinyl){
                d.pos+=inc;if(d.rolling)d.parked+=inc;
                if(d.auditionEnd>0&&d.pos>=d.auditionEnd-1.e-7){
                    d.play=false;d.gate.reset(0);d.jump(d.auditionStart);
                }
                if(d.loop&&(d.pos>=d.finish||d.pos<d.initial))d.pos=d.wrap(d.pos);
                if(d.pos>=d.length||d.pos<0){if(box.replace==i)box.stop();d.restart();d.pos=d.reverse==1?0:d.length-1;d.play=d.preview=false;}
            }
        }
        if(desk.active)desk.sum(stereo,cue);
        out[30][j]=volume;
        out[33][j]=(taps&&desk.active&&desk.monitor==0)?desk.boothGain.value:-1;
        if(out[33][j]>=0)for(int c=0;c<2;c++)out[31+c][j]=desk.boothOffset[c];
        for(int c=0;c<2;c++){
            out[c][j]=stereo[c];out[2+c][j]=cue[c];
            out[10+c][j]=desk.active?desk.booth[c]:0;
        }
    }
}
// The station records from sources first. Its return enters the common
// master processing and master WAV only once, without a feedback path.
void finishMix(int frames){
    for(int j=0;j<frames;j++){
        float stereo[2]={out[0][j],out[1][j]},cue[2]={out[2][j],out[3][j]};
        // The main booth option hears the looper before master volume.
        if(out[33][j]>=0)for(int c=0;c<2;c++){
            out[10+c][j]=safe((stereo[c]+out[31+c][j])*out[33][j]);
            desk.boothPeak=max2(desk.boothPeak,absf(out[10+c][j]));
        }
        bus.process(stereo,out[30][j]);
        for(int c=0;c<2;c++){
            float v=stereo[c];
            out[c][j]=v;
            out[c+2][j]=safe((cue[c]*(1-mix)+stereo[c]*mix)*phones);
            if(desk.active)desk.cuePeak=max2(desk.cuePeak*.99993f,absf(out[c+2][j]));
            meter[c]=max2(meter[c]*.99986f,absf(v));
        }
    }
}
void render(int frames){renderSources(frames,0);finishMix(frames);}
}
