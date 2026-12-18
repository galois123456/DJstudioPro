// i=10 addresses shared effects and routing.
void deskSet(int i,int k,double a){
 if(i==10){
   switch(k){
    case 0:desk.active=a!=0;if(!desk.active){desk.resetTails();desk.mic=false;}break;
    case 1:desk.tempo=clip(a,40,240);break;
    case 2:desk.division=clip(a,.0625,2);break;
    case 3:desk.feedback.target=clip(a,0,.9);break;
    case 4:desk.ret[0].target=clip(a,0,1.25);break;
    case 5:desk.decay.target=clip(a,0,1);break;
    case 6:desk.ret[1].target=clip(a,0,1.25);break;
    case 7:desk.key=(int)clip(a,0,10);desk.detector=0;break;
    case 8:desk.threshold=clip(a,.001,1);break;
    case 9:desk.attack=1/(hz*clip(a,.2,100)*.001);break;
    case 10:desk.release=1/(hz*clip(a,15,1800)*.001);break;
    case 11:desk.filter=a!=0;break;
    case 12:desk.hpf=coeff(clip(a,50,300));break;
    case 13:desk.boothGain.target=clip(a,0,1.25);break;
    case 14:desk.monitor=(int)clip(a,0,3);break;
    case 15:desk.boothMic=a!=0;break;
    case 16:desk.mic=a!=0&&desk.active;if(!desk.mic)desk.strips[9].clear();break;
    case 17:desk.resetTails();break;
   }
   return;
 }
 if(i<0||i>=CHANNELS)return;
 auto& s=desk.strips[i];
 switch(k){
  case 0:s.level.target=clip(a,0,1.25);break;
  case 1:s.gain.target=clip(a,0,3);break;
  case 2:s.balance.target=clip(a,-1,1);break;
  case 3:case 4:case 5:s.bands[k-3].target=clip(a,0,3.5);break;
  case 6:s.comp.target=clip(a,0,1);break;
  case 7:s.muted=a!=0;if(i==9&&s.muted)s.gates.reset(0);break;
  case 8:s.solo=a!=0;break;
  case 9:s.cue=a!=0;break;
  case 10:case 11:s.send[k-10].target=clip(a,0,1);break;
  case 12:s.duck.target=clip(a,0,1);break;
  case 13:if(s.type!=(int)a){s.type=(int)clip(a,0,4);s.clear();}break;
  case 14:s.color.target=clip(a,-1,1);break;
 }
}
float deskRead(int n){
 if(n<0)return 0;if(n<CHANNELS)return desk.strips[n].meter;
 switch(n){
  case 10:case 11:return desk.returns[n-10];
  case 12:return desk.reduction;
  case 13:return desk.boothPeak;
  case 14:return desk.cuePeak;
 }
 return 0;
}
