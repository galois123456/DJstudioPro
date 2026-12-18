void padLoad(int i,const Frame *p,int len,double sr){
 if(i<0||i>=NP)return;
 for(auto& v:box.voices)if(v.slot==i)v=PadVoice{};
 box.period[i]=0;box.pads[i].load(p,len,sr);
}
void setParts(int deck,const Frame *p,int from,int n){
 auto &d=decks[deck];
 if(p&&(from<0||n<=0||n>d.length-from))return;
 d.attach(p,from,n);
 if(box.replace==deck)box.stop();
}
void performance(int i,int action,double a,double b){
 if(i<0||i>=NP)return;
 auto &p=box.pads[i];
 auto &v=box.voices[i];
 switch(action){
  case 0:
   box.period[i]=0;if(p.mode==2&&v.live&&!v.releasing){v.releasing=true;break;}
   box.trigger(i,i,clip(a,0,1));break;
  case 1:if(p.mode==1)v.releasing=true;break;
  case 2:box.period[i]=0;v.releasing=true;break;
  case 3:p.gain=clip(a,0,1.5);p.pan=clip(b,-1,1);break;
  case 4:p.rate=clip(a,.25,4);p.beats=clip(b,0,64);break;
  case 5:p.mode=(int)clip(a,0,2);p.choke=(int)clip(b,0,4);break;
  case 6:p.from=(int)clip(a,0,p.n-1);p.to=(int)clip(b,p.from+1,p.n);break;
  case 7:for(int j=0;j<NP;j++){box.period[j]=0;box.voices[j].releasing=true;}break;
  case 8:box.sampleLevel=clip(a,0,1);box.drumLevel=clip(b,0,1);break;
  case 9:box.bpm=clip(a,45,240);box.swing=clip(b,0,.48);break;
  case 10:box.cell[i/8][i%8][(int)clip(a,0,15)]=(int)clip(b,0,255);break;
  case 11:
   if(box.mode==1){box.pending=i%4;box.chain=false;}
   else box.pattern=i%4;
   break;
  case 12:box.chain=a!=0;if(box.chain)box.pending=-1;break;
  case 13:box.armedFill=a!=0;break;
  case 14:box.mask=(int)a;box.bank=(int)clip(b,0,1);break;
  case 15:box.channel[i%8]=clip(a,0,1.5);break;
  case 16:{
    box.stop();box.follow=(int)clip(a,-1,3);
    if(b<0)break;
    if(box.follow>=0){
       auto &d=decks[box.follow];if(!d.audio)return;
       double beat=(d.pos-d.offset)/d.size();
       double base=modulo(beat,4.);
       box.wait=(base<.000001?0:(4.-base)*4.);
       box.mode=2;
       if(b==1&&d.parts&&d.partOn)box.replace=box.follow;
    }else box.mode=1;
    break;
  }
  case 17:box.stop();break;
  case 18:box.trigger(NP+(i%8),box.bank*16+(i%8),clip(a,0,1));break;
  case 19:if(!box.mode)box.follow=(int)clip(a,-1,3);break;
  case 20:if(i<4){auto& d=decks[i];d.partOn=a!=0;if(!d.partOn&&box.replace==i)box.stop();}break;
  case 21:if(i<4)decks[i].amounts[(int)clip(a,0,3)].target=clip(b,0,1.5);break;
  case 22:if(i<4)decks[i].partFilter[(int)clip(a,0,3)].target=clip(b,-1,1);break;
  case 24:
   box.period[i]=clip(a,.015,3)*hz;box.nextHit[i]=0;
   box.strength[i]=clip(b,0,1);break;
  case 25:if(box.period[i]>0){box.period[i]=0;v.releasing=true;}break;
  case 23:if(i<4)decks[i].partDelay[(int)clip(a,0,3)].target=clip(b,0,1);break;
 }
}
int getPerf(int k){
 switch(k){
 case 0:return box.mode;case 1:return box.stepIndex;case 2:return box.pattern;
 case 3:return box.pending;case 4:return box.armedFill;case 5:return box.replace;
 case 6:return box.tickSerial;case 7:return box.follow;
 case 8:case 9:case 10:{
   int bits=0;
   for(int j=0;j<(k==10?8:16);j++){
     auto &v=box.voices[16*(k-8)+j];if(v.live&&!v.releasing)bits|=1<<j;
   }
   return bits;
 }
 }
 return 0;
}
