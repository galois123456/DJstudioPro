// Clip memory belongs to the bridge. The engine never allocates during render.
void liveClip(int id,const void* data,int n,double beats,int flags,double gain){
    if(id<0||id>=LCOUNT)return;
    stage.clear(id);
    if(!data||n<1)return;
    stage.loaded=true;
    auto &c=stage.clips[id];
    c.data=data;c.n=n;c.beats=clip(beats,.25,64);c.flags=flags;c.gain=clip(gain,0,2);
}
void liveEvent(int action,int i,double a,double b){
    int index=(int)clip(i,0,7);auto &r=stage.lanes[index];
    switch(action){
    case 0:if(i>=0&&i<LCOUNT)stage.cell(i);break;
    case 1:stage.column(index);break;
    case 2:
        if(stage.run){
            stage.queued=-1;
            if(r.now<0||r.next==-1)r.next=-2;
            else{r.next=-1;r.at=stage.boundary();}
        }
        break;
    case 3:stage.stop();break;
    case 4:stage.cancel();break;
    case 5:stage.bpm=clip(a,40,240);stage.quant=clip(b,0,16);break;
    case 6:r.gain=clip(a,0,1.5);r.pan=clip(b,-1,1);break;
    case 7:r.mute=a!=0;r.solo=b!=0;break;
    case 8:stage.volume.target=clip(a,0,1.25);stage.keep=b!=0;break;
    case 9:if(!stage.run)stage.follow=(int)clip(a,-1,4);break;
    }
}
double readLive(int k){
    switch(k){
    case 0:return stage.run?(stage.waiting?2:1):0;
    case 1:return stage.beat;
    case 2:return stage.tempo;
    case 3:return stage.scene;
    case 4:return stage.queued;
    case 5:return stage.follow;
    case 6:return stage.peak;
    case 7:{double t=-1;for(auto &r:stage.lanes)if(r.next!=-2&&(t<0||r.at<t))t=r.at;return t;}
    }
    if(k>=8&&k<40){
        LLane& r=stage.lanes[(k-8)/4];
        switch(k%4){
        case 0:return r.now;case 1:return r.next;
        case 2:return r.now<0?0:clip((stage.beat-r.start)/stage.clips[r.now].beats,0,1);
        case 3:return r.peak;
        }
    }
    return 0;
}
void attachFX(int deck,int slot,float *p){
#ifdef __wasm__
    if(deck>=0&&deck<=N&&slot>=0&&slot<SLOTS)auxFX[deck][slot]=(float(*)[2])p;
#endif
}
