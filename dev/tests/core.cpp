#include <cassert>
#include <cstdio>
#include <cmath>
#include <vector>
#include "../engine/dj.cpp"
void run(int n){while(n>0){int k=n>BLOCK?BLOCK:n; render(k);n-=k;}}
void act(int i,int c,double a=0,double b=0){eventDJ(i,c,a,b);}
int main(){
 for(int hz:{44100,48000}){
    setup(hz);
    std::vector<short> buf(2*hz*12);
    for(int i=0;i<hz*12;i++){buf[i*2]=buf[i*2+1]=(short)(15600*sin(2.*3.141592653589793*440*i/hz));}
    loadTrack(0,buf.data(),hz*12,hz,120,0);
    act(0,6,4);act(0,0);run(hz*200);
    assert(readDJ(0,0)==0 && readDJ(0,5)==2);
    act(0,6,16);run(8*hz);assert(readDJ(0,0)==0&&readDJ(0,5)==8);
    act(0,6,0);
    loadTrack(1,buf.data(),hz*12,hz,128,0);
    act(1,9,0);act(1,0); run(hz);
    assert(readDJ(1,2)==.9375&&readDJ(1,0)==.9375);
    act(0,12,1);act(0,14);act(0,15,.8);run(2*hz);act(0,16);
    assert(readDJ(0,0)==3);
    act(0,12,0);act(0,14);act(0,15,-.3);run(hz/10);act(0,16);assert(fabs(readDJ(0,0)-2.7)<1e-6);
    act(0,25,0);act(1,25,0);act(1,19,1);run(hz);
    double mix=0,pfl=0;for(int i=0;i<120;i++){mix+=fabs(output(0)[i]);pfl+=fabs(output(2)[i]);}
    assert(mix<.00001&&pfl>1);
    act(1,3);act(1,4);assert(readDJ(1,1)==0);act(1,3);run(128);act(1,4);assert(readDJ(1,0)==0);
    act(1,3);act(1,0);act(1,4);assert(readDJ(1,1)==1);
    for(int i=0;i<4;i++){loadTrack(i,buf.data(),hz*12,hz,120,0);act(i,6,4);act(i,0);act(i,26,.55);}
    run(hz*4);for(int j=0;j<4;j++){assert(readDJ(j,0)==0&&readDJ(j,14)>.1);for(int i=0;i<120;i++) assert(fabs(output(j)[i])<=1.0);}
    printf("PASS %dHz | 100 x 4 beats, 16 beats, sync 0.9375, slip, PFL isolation, cue, four-deck FX\n",hz);
 }
}
