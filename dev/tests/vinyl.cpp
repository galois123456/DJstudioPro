#include <cmath>
#include <cstdio>
#include <cassert>
#include <vector>
#include "../engine/dj.cpp"
static void act(int c,double a=0,double b=0){eventDJ(0,c,a,b);}
int main(){
 for(int sr:{44100,48000}){
    setup(sr);
    const int chunk=int(sr/100);
    // Stereo quadrature test tone. Sign of phase increment distinguishes reverse playback.
    std::vector<short> pcm(sr*10*2);
    for(int i=0;i<sr*10;i++){
        pcm[i*2]=short(15000*std::sin(i*2.*3.141592653589793*330/sr));
        pcm[i*2+1]=short(15000*std::cos(i*2.*3.141592653589793*330/sr));
    }
    loadTrack(0,pcm.data(),sr*10,sr,120,0);
    act(1,4);act(14);
    double expect=4;
    for(double ratio:{1.,2.,-1.,-2.,.5,-.5,3.,-3.}){
        double phase=0,x=0,y=0;
        for(int j=0;j<25;j++){
            act(15,.01*ratio,.01);render(chunk);expect+=.01*ratio;
            for(int k=0;k<chunk;k++){
                double a=output(0)[k],b=output(1)[k];
                if(j>0)phase+=std::atan2(y*a-x*b,x*a+y*b);
                x=a;y=b;
            }
        }
        double measured=phase/(2*3.141592653589793*.24);
        printf("%d Hz | motion %+.2fx, signed tone %.2f Hz, position %.5f s\n",sr,ratio,measured,readDJ(0,0));
        assert(std::abs(measured-330*ratio)<.7);assert(std::abs(expect-readDJ(0,0))<.00002);
    }
    for(int n=0;n<10;n++)render(chunk);
    assert(std::abs(output(0)[chunk-1])<.00001);
    act(16,-4,.4);for(int n=0;n<42;n++)render(chunk);
    assert(readDJ(0,0)<3.5&&readDJ(0,0)>3.44);auto end=readDJ(0,0);render(chunk);assert(readDJ(0,0)==end);
    // A short back-and-forth, including pointerup, can arrive as one batch.
    act(1,4);act(14);act(15,.015,.01);act(15,-.015,.01);act(16);
    for(int turn=0;turn<2;turn++){
        render(chunk);
        double area=0,power=0;
        for(int k=1;k<chunk;k++){
            float *l=output(0),*r=output(1);
            power+=l[k]*l[k];area+=r[k-1]*l[k]-l[k-1]*r[k];
        }
        assert(power>1);assert(turn?area<-.1:area>.1);
    }
    render(chunk);assert(std::abs(readDJ(0,0)-4)<.00002 && !readDJ(0,8));
    act(14);act(15,-.02,.01);act(16);act(1,3);render(chunk);
    assert(readDJ(0,0)==3 && !readDJ(0,8));
    puts("PASS sub-frame forward and reverse strokes, immediate lift and seek");
    act(1,4);act(0);act(12,1);act(14);
    for(int n=0;n<100;n++){act(15,-.01,.01);render(chunk);}
    act(16,-3,.35);assert(std::abs(readDJ(0,0)-5)<.0001);
    puts("PASS stopped hand, flick inertia, slip return");
 }
}
