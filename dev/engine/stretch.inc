// Similarity-guided overlap between short grains. The transport (pos) always
// follows tempo. The grain reader advances at the selected musical pitch.
// Both stereo channels use the same match to keep their spatial relationship.
bool keyLock=true;
double pitch=1., readPos=0,priorPos=0;
int hop=0,overlap=0;
inline void restart(){hop=overlap=0;}
inline void sample(double pos0,float *v)const {
    if(loop&&(pos0<initial||pos0>=finish))pos0=wrap(pos0);
    if(pos0<0||pos0>=length){v[0]=v[1]=0;return;}
    int t=(int)pos0, u=t+1<length?t+1:t;
    if(loop&&u>=finish)u=(int)initial;
    if(parts&&wet>.00001f){
        float a=readAt(t,0),b=readAt(t,1),f=pos0-t;
        v[0]=a+f*(readAt(u,0)-a);v[1]=b+f*(readAt(u,1)-b);return;
    }
    const Frame *p=audio+2*t,*q=audio+2*u;
    float f=pos0-t;
    v[0]=p[0]+f*(q[0]-p[0]);v[1]=p[1]+f*(q[1]-p[1]);
}
double match(double guess,double reference,double step)const{
    constexpr int M=60;
    // Correlate ~10 ms of the most energetic stereo channel with the next grain.
    const int stride=(int)max2(1,sr*.009/M);
    const int dir=step<0?-1:1;
    const int reach=(M-1)*stride+1;
    int lower=loop?(int)__builtin_ceil(initial):0,upper=loop?(int)finish:length;
    if(dir<0)lower+=reach;else upper-=reach;
    if(upper<=lower||reference<lower||reference>=upper||guess<lower||guess>=upper)return guess;
    const int r0=(int)reference,s=dir*stride*2;
    float p0=0,p1=0;
    for(int k=0,j=r0*2;k<M;k++,j+=s){
        float a=audio[j],b=audio[j+1];p0+=a*a;p1+=b*b;
    }
    int chan=p1>p0;
    float rp=chan?p1:p0;
    if(rp<300)return guess;
    const Frame* r=audio+2*r0+chan;
    const int rad=(int)(sr*.012);
    const int first=(int)max2(lower,(int)guess-rad),last=(int)min2(upper-1,(int)guess+rad);
    auto score=[&](int idx){
        const Frame* z=audio+2*idx+chan;
        float corr=0,bp=0;
        for(int k=0,j=0;k<M;k++,j+=s){
            const float b=z[j];
            corr+=r[j]*b;bp+=b*b;
        }
        float distance=float(idx-guess)/rad;
        return corr/__builtin_sqrtf(1.f+rp*bp)-.035f*distance*distance;
    };
    const int coarse=(int)max2(1,sr/10000);
    int best=(int)guess;
    float top=score(best);
    for(int idx=first;idx<=last;idx+=coarse){
        float v=score(idx);if(v>top){top=v;best=idx;}
    }
    int mid=best;
    for(int idx=mid-coarse;idx<=mid+coarse;idx++){
        if(idx<first||idx>last)continue;
        float v=score(idx);if(v>top){top=v;best=idx;}
    }
    // Subsample interpolation of the peak limits the pitch error on long tones.
    double delta=0;
    if(best>first&&best<last){
        double a=score(best-1),b=score(best+1),curve=a+b-2*top;
        if(curve<-.000000001)delta=clip(.5*(a-b)/curve,-.5,.5);
    }
    return best+delta+(reference-r0);
}
void source(float *v){
    if(!play||grab||!keyLock||(rate==1&&pitch==1&&bend.target==1&&__builtin_fabs(speed-1)<.0001)){
        restart();sample(pos,v);return;
    }
    const double inc=pitch*sr/hz*reverse;
    const int span=(int)(hz*.010);
    if(hop==0){
        readPos=pos;hop=(int)(hz*.026);
    }else if(hop<0){
        priorPos=readPos;
        if(loop&&(priorPos<initial||priorPos>=finish))priorPos=wrap(priorPos);
        if(priorPos<0||priorPos>=length){readPos=pos;overlap=0;}
        else{readPos=match(pos,priorPos,inc);overlap=span;}
        hop=(int)(hz*.026);
    }
    sample(readPos,v);
    if(overlap){
        float previous[2];sample(priorPos,previous);
        const float u=float(overlap--)/span,fade=u*u*(3-2*u);
        for(int c=0;c<2;c++)v[c]+=fade*(previous[c]-v[c]);
        priorPos+=inc;
    }
    readPos+=inc;
    if(--hop==0)hop=-1;
}
