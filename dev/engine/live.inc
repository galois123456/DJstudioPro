// Shared audio-clock launcher. Launch times and clip positions use quarter notes.
// A column switch is a single command. Only one clip can run per row.
constexpr int LROWS=8,LCOLS=8,LCOUNT=LROWS*LCOLS,LPOLY=12;
struct LNote {float start,length,hz,velocity;};
struct LClip{
    const void *data;
    int n,flags;
    double beats;
    float gain;
};
static inline float lSine(double t){
    // Polynomial oscillator, phase in cycles. Avoid library calls in audio render.
    float x=float(t-__builtin_floor(t));
    x=4.f*x-2.f;
    float y=-x*(2.f-absf(x));
    return y*(.775f+.225f*absf(y));
}
struct LVoice{
    double phase,inc,off;
    float amp,env,decay;
    int sound;
    void start(const LNote &n,int instrument,double remain){
        inc=clip(n.hz/hz,.00001,.42);phase=0;off=min2(n.start+n.length,remain);
        env=0;amp=n.velocity;decay=1;sound=instrument;
    }
    float sample(double t){
        if(amp==0)return 0;
        if(t>=off){
            env-=float(1./(hz*.022));
            if(env<=0){amp=0;return 0;}
        }else env+=float((1.f-env)*min2(1.,(sound==2?54.:820.)/hz));
        float f=lSine(phase),x=f;
        switch(sound){
        case 1: x=(f+.25f*lSine(phase*2)+.18f*lSine(phase*3))*.8f;break;
        case 2: x=.52f*f+.24f*lSine(phase*1.005)+.17f*lSine(phase*2.001)+.09f*lSine(phase*3);break;
        case 3: x=.78f*f+.29f*lSine(phase*2.01)+.16f*lSine(phase*3);break;
        case 4: x=.62f*lSine(phase+.14*decay*lSine(phase*2))+.34f*lSine(phase*.997);break;
        }
        phase+=inc;
        decay*=1.f-float((sound==3?7.:sound==2?.32:sound==1?.82:1.9)/hz);
        return x*amp*env*decay;
    }
};
struct LLane {
    int now,next,cursor,steal;
    double at,start;
    Smooth level;
    float gain,pan,peak,previous[2],tail[2];
    bool mute,solo;
    LVoice voices[LPOLY];
    void init(){
        now=-1;next=-2;gain=1;pan=peak=0;level.reset(1);
    }
    void change(int id,double beat){
        for(auto &v:voices)v.amp=0;
        for(int c=0;c<2;c++)tail[c]=previous[c];
        cursor=steal=0;now=id;start=beat;
    }
    void step(const LClip *clips,double beat,double delta,bool anySolo,float* stereo){
        level.target=(mute||(anySolo&&!solo))?0:gain;
        if(next!=-2&&beat+1e-8>=at){
            if(now<0)level.reset(level.target);
            change(next,at);next=-2;
        }
        if(now<0&&absf(tail[0])+absf(tail[1])<.000001f){
            previous[0]=previous[1]=0;peak*=.9992f;return;
        }
        float v[2]={0,0};
        if(now>=0){
            const LClip& clip=clips[now];
            double local=max2(0,beat-start);
            if(local+1e-8>=clip.beats){
                change(clip.flags&8?-1:now,start+clip.beats);local=max2(0,beat-start);
            }
            if(now>=0){
                int inst=clip.flags&7;
                if(inst){
                    const LNote* notes=static_cast<const LNote*>(clip.data);
                    while(cursor<clip.n&&notes[cursor].start<=local+1.e-8){
                        int j=0;while(j<LPOLY&&voices[j].amp!=0)j++;
                        if(j==LPOLY){j=steal;steal=(steal+1)%LPOLY;}
                        voices[j].start(notes[cursor++],inst,clip.beats);
                    }
                    float y=0;for(auto &voice:voices)y+=voice.sample(local);
                    v[0]=v[1]=y*(inst==1?.48f:inst==2?.16f:.29f);
                }else{
                    const Frame* buf=static_cast<const Frame*>(clip.data);
                    double p=local/clip.beats*clip.n;
                    p=min2(clip.n-1,p);
                    if(clip.flags&16)p=clip.n-1-p;
                    int a=(int)p,b=a<clip.n-1?a+1:a;float frac=p-a;
                    for(int c=0;c<2;c++){
                        float x=buf[2*a+c];v[c]=(x+frac*(buf[2*b+c]-x))*(1.f/32768);
                    }
                }
                float env=clip.gain*min2(1,min2(local/(delta*32.),max2(0.,(clip.beats-local)/(delta*48.))));
                v[0]*=env;v[1]*=env;
            }
        }
        float g=level.tick();
        peak*=.99962f;
        for(int c=0;c<2;c++){
            float x=v[c]*g*(1-max2(0,c?-pan:pan))+tail[c];tail[c]*=.963f;
            previous[c]=x;stereo[c]+=x;peak=max2(peak,absf(x));
        }
    }
};
struct LiveGrid{
    LClip clips[LCOUNT];
    LLane lanes[LROWS];
    Insert fx[8];
    Smooth volume;
    float last[2],resume;
    double bpm,beat,tempo,quant,drift;
    int follow,scene,queued;
    bool run,waiting,keep,loaded;
    float peak;
    void init(){
        bpm=tempo=120;quant=4;follow=scene=queued=-1;
        for(auto &r:lanes)r.init();
        for(int j=0;j<8;j++)fx[j].init(j);
        volume.reset(.78f);resume=1;
    }
    void cancel(){
        for(auto &r:lanes)r.next=-2;
        queued=-1;
    }
    void stop(){
        cancel();for(auto &r:lanes)r.change(-1,0);
        scene=-1;run=false;waiting=false;beat=0;
    }
    void clear(int id){
        LLane& r=lanes[id/LCOLS];
        if(r.now==id){r.change(-1,beat);scene=-1;}
        if(r.next==id){r.next=-2;queued=-1;}
        clips[id]=LClip{};
    }
    bool source(double& speed,double& clock)const{
        speed=bpm;clock=0;
        if(follow>=0&&follow<N){
            auto &d=decks[follow];
            if(!d.audio)return false;
            speed=d.beats*d.speed;clock=(d.pos-d.offset)/d.size();
            return d.play&&!(heldBuses&(1<<follow))&&d.reverse>0;
        }
        if(follow==N){
            if(box.mode!=1||(heldBuses&32))return false;
            clock=box.phase*.25;speed=box.bpm;
            if(box.follow>=0){auto &d=decks[box.follow];speed=d.beats*d.speed;if(!d.play||(heldBuses&(1<<box.follow)))return false;}
        }
        return true;
    }
    double boundary(){
        if(!run){
            double t=0;source(tempo,t);
            beat=follow<0?0:modulo(t,16.);drift=0;
            run=true;
        }
        if(quant==0)return beat;
        return __builtin_ceil((beat-1.e-8)/quant)*quant;
    }
    void cell(int id){
        if(!clips[id].data)return;
        LLane& r=lanes[id/LCOLS];
        queued=-1;
        if(r.next==id||(r.now==id&&r.next==-1)){r.next=-2;return;}
        r.next=r.now==id?-1:id;r.at=boundary();
    }
    void column(int col){
        if(queued==col){cancel();return;}
        double due=boundary();queued=col;
        for(int k=0;k<LROWS;k++){
            int id=k*LCOLS+col;LLane &r=lanes[k];
            r.next=clips[id].data?id:(keep?-2:-1);r.at=due;
        }
    }
    void render(float* out){
        if(!loaded)return;
        double phase=0;
        bool ready=source(tempo,phase);
        waiting=run&&!ready;
        double delta=tempo/(60.*hz);
        float sound[2]={0,0};
        bool solo=false,any=false,scheduled=false,changed=false;
        for(auto &r:lanes)if(r.solo)solo=true;
        if(!waiting){
            for(auto &r:lanes){
                if(r.next!=-2&&beat+1e-8>=r.at)changed=true;
                r.step(clips,beat,delta,solo,sound);
                any|=r.now>=0;scheduled|=r.next!=-2;
            }
            if(changed){scene=queued;queued=-1;}
            // Compensated accumulation protects the boundary even in very long sets.
            if(run){
                const double step=delta-drift,advanced=beat+step;
                drift=(advanced-beat)-step;beat=advanced;
            }
            if(!any&&!scheduled){run=false;beat=0;scene=queued=-1;}
        }
        // At a paused sync source, hold musical time but ramp out of the last
        // sample. Ramping back in avoids a discontinuity on resume.
        if(waiting){
            resume=0;
            for(int c=0;c<2;c++){
                last[c]=absf(last[c])>1.e-7f?last[c]*.968f:0;
                sound[c]=last[c];
            }
        }else{
            resume=min2(1,resume+1.f/128);
            for(int c=0;c<2;c++){sound[c]*=resume;last[c]=sound[c];}
        }
        for(int k=0;k<8;k++)if(fx[k].active())fx[k].apply(N,k,sound,tempo/60.,beat);
        float gain=volume.tick();peak*=.99962f;
        for(int c=0;c<2;c++){
            float x=sound[c]*gain;peak=max2(peak,absf(x));out[c]+=x;
        }
    }
} stage;

