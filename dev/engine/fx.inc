// 8 serial inserts per deck and on the Live Loops bus. Slot 8 is the momentary deck pad.
// Only the original delay lines are reserved on start. Other lines are allocated by
// the WASM bridge when a time-based insert is actually requested.
constexpr int SLOTS=9, MEMORY=196608;
#ifdef __wasm__
static float fxMemory[N][3][MEMORY][2];
static float (*auxFX[N+1][SLOTS])[2];
#else
static float fxMemory[N+1][SLOTS][MEMORY][2];
#endif
static float tri(float t){return 1-4*absf(t-.5f);}
static float driveSoft(float x){return x/(1+absf(x));}
struct Insert {
    int type,head,valid,countdown;
    float beats,phase,feedback[2],ap[2][4],hold[2],damp[4],pulse,readTime;
    Smooth depth,amount;
    void select(int v){
        if(type==v)return;
        type=v;phase=0;valid=head=countdown=0;readTime=0;
        for(auto &c:ap)for(float &s:c)s=0;
        for(float &s:damp)s=0;
        for(float &s:feedback)s=0;
    }
    void init(int k){
        type=k==1?4:1;beats=k==1?1.f:.5f;amount.reset(.47f);depth.reset(0);
    }
    bool active()const{return depth.target!=0||depth.value>0;}
    void apply(int i,int slot,float *x,float beatHz,double beatPos){
        float wet=depth.tick(),amt=amount.tick();
        if(wet<.00001f&&depth.target==0){
            depth.value=0;valid=0;countdown=0;readTime=0;
            for(auto &c:ap)for(float &s:c)s=0;
            for(auto &s:damp)s=0;
            for(auto &s:feedback)s=0;
            return;
        }
#ifdef __wasm__
        float (*z)[2]=(i<N&&(slot<2||slot==8))?fxMemory[i][slot==8?2:slot]:auxFX[i][slot];
        if(type<=5&&!z)return;
#else
        float (*z)[2]=fxMemory[i][slot];
#endif
        float fx[2]={0,0};
        int ring=MEMORY;
        if(type<=3){
            // Echo, alternating stereo delay, single tap delay
            float delay=clip(hz*beats/beatHz,1,MEMORY-2);
            if(!readTime)readTime=delay;
            readTime+=.002f*(delay-readTime);
            int k=int(readTime);float f=readTime-k;
            int a=head-k;if(a<0)a+=ring;int b=a?a-1:ring-1;
            float fb=type==3?0.f:amt*.88f;
            for(int c=0;c<2;c++){
                if(valid>k)fx[c]=z[a][c]+f*(z[b][c]-z[a][c]);
                if(type==3)fx[c]*=(.3f+.7f*amt);
            }
            for(int c=0;c<2;c++){
                float input=type==2?(c==0?.5f*(x[0]+x[1]):0.f):x[c];
                z[head][c]=clip(input+fb*fx[type==2?1-c:c],-3,3);
                x[c]=x[c]*(1-.20f*wet)+wet*fx[c]*.87f;
            }
        }else if(type==4){
            // Four decorrelated delay lines with an orthogonal feedback matrix.
            ring=16384;
            const float times[4]={.02973f,.03711f,.04151f,.04373f};
            float y[4],sum=0;
            for(int k=0;k<4;k++){
                int delay=(int)(hz*times[k]);if(delay>=ring)delay=ring-1;
                int r=head-delay;if(r<0)r+=ring;
                float u=valid>=delay?z[r+ring*k][0]:0;
                damp[k]+=.54f*(u-damp[k]);y[k]=damp[k];sum+=damp[k];
            }
            for(int k=0;k<4;k++)z[head+ring*k][0]=.48f*x[k%2]+(.5f*sum-y[k])*(.44f+.52f*amt);
            x[0]=x[0]*(1-.45f*wet)+wet*(y[0]+y[2]);
            x[1]=x[1]*(1-.45f*wet)+wet*(y[1]+y[3]);
        }else if(type==5){
            // Flanger, fractional delay with feedback.
            phase+=beatHz/(hz*beats*4);if(phase>=1)phase-=1;
            float time=float(hz)*(.0023f+.0019f*tri(phase));
            int k=(int)time,a=head-k;if(a<0)a+=ring;int b=a?a-1:ring-1;
            for(int c=0;c<2;c++){
                float v=valid>k?z[a][c]+(time-k)*(z[b][c]-z[a][c]):0;
                z[head][c]=x[c]+v*.74f*amt;x[c]=x[c]*(1-.38f*wet)+v*.67f*wet;
            }
        }else if(type==6){
            // Sweeping four-stage allpass phaser
            phase+=beatHz/(hz*beats*4);if(phase>=1)phase-=1;
            float a=.12f+.84f*(.5f+.5f*tri(phase));
            for(int c=0;c<2;c++){
                float w=x[c]+feedback[c]*amt*.58f;
                for(float &reg:ap[c]){float y=reg-a*w;reg=w+a*y;w=y;}
                feedback[c]=w;x[c]+=.52f*wet*(w-x[c]);
            }
        }else if(type==7){
            float p=modulo(beatPos/beats,1);
            pulse+=.023f*((p<(.1f+.8f*amt)?1.f:0.f)-pulse);
            for(int c=0;c<2;c++)x[c]*=1-wet*(1-pulse);
        }else if(type==8){
            if(countdown--<=0){
                countdown=(int)(amt*amt*38);float res=256.f/(1+amt*amt*58);
                for(int c=0;c<2;c++)hold[c]=__builtin_floorf(x[c]*res+.5f)/res;
            }
            for(int c=0;c<2;c++)x[c]+=wet*(hold[c]-x[c]);
        }else if(type==9){
            for(int c=0;c<2;c++)x[c]+=wet*(.79f*driveSoft(x[c]*(2+amt*24))-x[c]);
        }else if(type==10){
            float bal=tri((float)modulo(beatPos/beats,1))*(.15f+.85f*amt);
            x[0]*=1-wet*max2(bal,0);x[1]*=1-wet*max2(-bal,0);
        }
        if(type<=5){if(++head>=ring)head=0;if(valid<ring)++valid;}
    }
};
struct Bus {
    int curve;bool reverse,mono; Smooth bands[3],ceiling;
    Tone tone[2];
    void init(){for(auto &eq:bands)eq.reset(1);ceiling.reset(1);}
    void process(float *p,float volume){
        float lo=bands[0].tick(),mid=bands[1].tick(),hi=bands[2].tick(),maxLevel=ceiling.tick();
        if(mono)p[0]=p[1]=(p[0]+p[1])*.5f;
        for(int c=0;c<2;c++)p[c]=safe(tone[c].apply(p[c],lo,mid,hi,1,0,false)*volume/maxLevel)*maxLevel;
    }
}bus;
