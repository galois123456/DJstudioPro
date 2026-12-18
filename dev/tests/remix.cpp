// Native DJ Studio Pro v1.11. No device access or external dependencies.
#include <cassert>
#include <cstdio>
#include <cmath>
#include <vector>
#include "../engine/dj.cpp"
void run(int n){while(n>0){int k=n>BLOCK?BLOCK:n;render(k);n-=k;}}
void perf(int action,double a=0,double b=0,int id=0){performance(id,action,a,b);}
void ctrl(int action,double a=0,double b=0){eventDJ(0,action,a,b);}
int main(){
 for(int sr:{44100,48000}){
    setup(sr);
    std::vector<Frame> pcm(2*sr*8,10000);
    padLoad(0,pcm.data(),sr,sr);padLoad(1,pcm.data(),sr,sr);
    perf(0,1);run(sr/2);assert(getPerf(8)==1);
    assert(output(0)[0]>.02f && output(2)[0]==0.f);
    perf(1);run(sr/2+2);assert(!getPerf(8));
    // Gate, loop, trim and choke.
    // GATE repeats the selected interval as long as note-on is held.
    perf(5,1);perf(6,sr/4,sr/2);perf(0,1);run(sr+800);
    assert(getPerf(8)==1&&std::abs(box.voices[0].pos-sr/4-800)<1e-6);
    perf(1);run(200);
    assert(!box.voices[0].live);
    perf(5,2,1);perf(6,sr/4,sr/2);perf(0,1);run(sr+7);
    assert(getPerf(8)==1&&std::abs(box.voices[0].pos-sr/4-7)<1e-6);
    perf(5,0,1,1);perf(0,1,0,1);run(400);assert(getPerf(8)==2);
    perf(0,1);run(400);assert(getPerf(8)==1);
    perf(0,1);run(400);assert(!getPerf(8));
    perf(5,0);perf(6,0,sr);perf(4,2);perf(0,1);run(sr/2+5);
    assert(!getPerf(8));
    perf(4,2,4);perf(0,1);run(sr);assert(std::abs(box.voices[0].pos-sr/2)<.001);
    run(sr+4);assert(!getPerf(8));
    // One second equals eight steps at 120 BPM.
    perf(4,1);perf(10,0,126);perf(16,-1);
    run(sr*2);assert(getPerf(6)==16);perf(11,0,0,1);assert(getPerf(3)==1);
    run(1);assert(getPerf(6)==17&&getPerf(2)==1&&getPerf(1)==0);
    perf(13,1);run(sr*2);assert(getPerf(2)==3&&getPerf(4)==0);
    run(sr*2);assert(getPerf(2)==1);
    perf(12,1);run(sr*2);assert(getPerf(2)==2);
    perf(17);perf(12,0);perf(11);perf(9,120,.25);
    perf(10,0,233);perf(16,-1);run(int(sr*.09));
    assert(box.voices[NP].pos<sr*.02); // second hit
    run(int(sr*.04));assert(getPerf(1)==0);
    run(int(sr*.04));assert(getPerf(1)==1);
    perf(17);perf(9,120,0);
    // An aligned preview containing four constant, independently weighted signals.
    loadTrack(0,pcm.data(),sr*8,sr,120,0);
    const int len=4*sr;
    std::vector<Frame> stems(len*2*4);
    for(int i=0;i<len*2*4;i++)stems[i]=1000*(i/(2*len)+1);
    setParts(0,stems.data(),0,len);
    for(int i=1;i<4;i++)perf(21,i,0);
    run(sr/4);auto &d=decks[0];
    assert(std::abs(d.readAt(sr,0)-1000)<1);
    assert(d.readAt(5*sr,0)==10000);
    perf(20,0);run(sr/4);assert(std::abs(d.readAt(sr,1)-10000)<1);
    perf(20,1);for(int i=1;i<4;i++)perf(21,i,1);
    ctrl(1,.25);ctrl(0);perf(16,0,1);assert(getPerf(0)==2);
    run(sr*7/4);assert(getPerf(0)==2&&std::abs(d.readAt(sr,0)-10000)<1);
    run(1);assert(getPerf(0)==1&&getPerf(1)==0&&getPerf(5)==0);
    assert(std::abs(d.readAt(sr,1)-8000)<2);
    run(2*sr+2);assert(getPerf(0)==0&&getPerf(5)<0);
    assert(std::abs(d.readAt(sr,1)-10000)<2);
    // Audition must end at a sample boundary, regardless of UI render rate.
    ctrl(13,1);ctrl(6,2);ctrl(48,1,2);run(sr-1);
    assert(d.play&&!d.loop&&d.reverse==1);
    render(1);assert(!d.play&&readDJ(0,0)==1);
    ctrl(48,7,8);run(sr);assert(!d.play&&readDJ(0,0)==7);
    ctrl(48,1,2);ctrl(1,3);run(sr);assert(d.play&&readDJ(0,0)==4);
    ctrl(49);assert(!d.play);
    setParts(0,nullptr,0,0);assert(!d.parts&&d.readAt(sr,0)==10000);
    std::printf("PASS sampler, clock, fill, chain, swing, roll, 4 parts, audition, drum replacement at %d Hz\n",sr);
 }
}
