// The platter sends timestamped signed displacements in source seconds.
// Read the actual record, never a stock scratch sound. No stretching on the slipmat.
struct Motion { double target; int frames; };
Motion path[32];
int front=0,queued=0,backlog=0,coast=0,coastLength=0;
double throwSpeed=0;
bool lifted=false;
double liftRate=0,liftTime=0;
void clearMotion(){
    if(lifted)grab=false;
    lifted=false;front=queued=backlog=coast=0;velocity=0;
}
void catchDisc(){
    if(lifted)pos=bound(hand);
    clearMotion();restart();
    grab=true;cursor=hand=pos;
}
void stroke(double signedTime,double seconds){
    if(!grab||lifted||!signedTime)return;
    double start=hand;
    hand=bound(hand+signedTime*sr);
    if(hand==start)return;
    int ticks=(int)max2(1,clip(seconds>0?seconds:.008,.00025,.027)*hz+.5);
    // Do not compress a fast stroke below the playback limit just because
    // a pointer sample and the release happened within one browser frame.
    int minTicks=(int)__builtin_ceil(__builtin_fabs(hand-start)*hz/(16*sr));
    ticks=(int)max2(ticks,min2(minTicks,hz*.028));
    // Avoid lag if pointer samples were batched or a frame was dropped.
    if(queued>=31||backlog+ticks>hz*.034){
        front=queued=backlog=0;
        ticks=(int)clip(__builtin_ceil(__builtin_fabs(hand-pos)*hz/(16*sr)),hz*.012,hz*.028);
    }
    path[(front+queued)&31]={hand,ticks};
    ++queued;backlog+=ticks;
}
void release(double v=0,double seconds=0){
    if(!grab)return;
    // Pointer events may arrive together between two audio callbacks. Play
    // the remaining signed motion before letting the motor take over. Slip
    // still returns to the hidden playhead immediately on lift.
    if(queued&&!(slip&&play)){
        lifted=true;liftRate=v;liftTime=seconds;return;
    }
    grab=false;clearMotion();restart();
    if(slip&&play)pos=loop?wrap(cursor):bound(cursor);
    else {
        pos=bound(hand);
        if(seconds>0&&__builtin_fabs(v)>.05){
            coast=coastLength=(int)(hz*clip(seconds,0,1.6));
            throwSpeed=clip(v,-14,14)*sr/hz;
        }
    }
    if(loop&&(pos<initial||pos>=finish))loop=false;
}
void platterStep(double normal){
    if(grab){
        if(play)cursor+=normal;
        if(!queued){velocity=0;return;}
        Motion &m=path[front];
        // Constant signed slope for the exact input interval, with a short
        // acceleration ramp on direction changes and a bounded correction.
        double want=(m.target-pos)/m.frames;
        double slew=min2(1.,max2(3100./hz,3./m.frames));
        velocity+=(want-velocity)*slew;
        double limit=16*sr/hz;
        velocity=clip(velocity,-limit,limit);
        pos=bound(pos+velocity);
        --backlog;
        if(--m.frames==0){
            if(__builtin_fabs(pos-m.target)<limit*1.5)pos=m.target;
            front=(front+1)&31;--queued;
        }
    }else if(coast>0){
        double u=double(coast)/coastLength;
        double motor=play?normal:0;
        velocity=motor+(throwSpeed-motor)*u*u;
        pos+=velocity;
        if(loop&&(pos<initial||pos>=finish))pos=wrap(pos);
        else if(pos<0||pos>=length){pos=bound(pos);coast=1;}
        --coast;
    }
}
void vinylAudio(float *v)const{
    // Cubic interpolation for slow hand motion and a short box prefilter
    // when a fast throw crosses multiple input samples per output sample.
    int n=(int)clip(__builtin_ceil(__builtin_fabs(velocity)),1,12);
    v[0]=v[1]=0;
    for(int j=0;j<n;j++){
        double p=pos+((j+.5)/n-.5)*velocity;
        if(!grab&&loop&&(p<initial||p>=finish))p=wrap(p);
        p=bound(p);int k=(int)p;
        float f=p-k;
        if(k<=0||k+2>=length){
            for(int c=0;c<2;c++)v[c]+=readAt(k,c);
        }else for(int c=0;c<2;c++){
            float a=readAt(k-1,c),b=readAt(k,c),q=readAt(k+1,c),r=readAt(k+2,c);
            v[c]+=b+.5f*f*((q-a)+f*(2*a-5*b+4*q-r+f*(3*(b-q)+r-a)));
        }
    }
    v[0]/=n;v[1]/=n;
}
