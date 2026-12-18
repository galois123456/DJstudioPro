// Four PCM lanes in one block, aligned to the original source clock.
const Frame *parts;
int beginPart,endPart;
bool partOn;
Smooth amounts[4],partFilter[4],partDelay[4],partMix;
float weight[4],timbre[4],echo[4],wet;
void attach(const Frame* data,int from,int count){
    auditionEnd=0;parts=data;beginPart=from;endPart=from+count;partOn=data!=nullptr;
    for(int k=0;k<4;k++){amounts[k].reset(1);partFilter[k].reset(0);partDelay[k].reset(0);}
    partMix.reset(0);wet=0;
}
void advanceParts(bool drop){
    if(!parts)return;
    partMix.target=partOn?1:0;wet=partMix.tick();
    for(int j=0;j<4;j++){
        weight[j]=amounts[j].tick();if(j==1&&drop)weight[j]=0;
        timbre[j]=partFilter[j].tick();echo[j]=partDelay[j].tick();
    }
}
float readPart(const Frame *base,int local,int c,float tone)const{
    float x=base[local*2+c];
    if(absf(tone)<.0001f)return x;
    int len=endPart-beginPart;
    // Symmetric low-pass FIR has no phase shift when scratching backwards.
    auto pair=[&](int w){
        return float(base[2*(local>=w?local-w:0)+c])+base[2*(local+w<len?local+w:len-1)+c];
    };
    float smooth=(70*x+56*pair(1)+28*pair(2)+8*pair(3)+pair(4))*(1.f/256);
    if(tone<0)return x+(smooth-x)*(-tone);
    return x-smooth*tone;
}
float readAt(int k,int c)const{
    float dry=audio[2*k+c];
    if(!parts||wet<.00001f||k<beginPart||k>=endPart)return dry;
    int len=endPart-beginPart,ix=k-beginPart;
    float result=0;
    for(int j=0;j<4;j++)if(weight[j]>.00001f){
       auto base=parts+2*len*j;
       float v=readPart(base,ix,c,timbre[j]);
       if(echo[j]>.0001f){
         int dt=(int)(size()*.5);
         if(ix>=dt)v+=echo[j]*.68f*base[2*(ix-dt)+c];
         if(ix>=2*dt)v+=echo[j]*.31f*base[2*(ix-2*dt)+c];
       }
       result+=weight[j]*v;
    }
    float kfade=wet*min2(1.,min2(beginPart?ix/128.:1.,endPart<length?(len-ix)/128.:1.));
    return dry+kfade*(result-dry);
}
