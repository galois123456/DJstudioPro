'use strict';
// Scalable score. Use the same layout for hit testing, playback cursor, print and PDF.
const ScoreDraw=(()=>{
 const K=ScoreKit,S=12,W=1100,H=1556,L=65,R=W-48;
 const line=(x,y,u,v,w=1,extra='')=>`<path d="M${x} ${y}L${u} ${v}" fill="none" stroke="currentColor" stroke-width="${w}" ${extra}/>`;
 const text=(x,y,content,size=16,anchor='start',more='')=>`<text x="${x}" y="${y}" text-anchor="${anchor}" font-size="${size}" ${more}>${K.esc(content)}</text>`;
 const width=(k,gap=S)=>MusicSymbols[k][0]*gap/250;
 const symbol=(k,x,y,size=S)=>`<path fill="currentColor" transform="translate(${x} ${y})scale(${size/250} ${-size/250})" d="${MusicSymbols[k][1]}"/>`;
 function digits(n,x,y){
   const s=String(n),size=S*.96;let a=x-[...s].reduce((v,d)=>v+width(d,size),0)/2,t='';
   for(const d of s){t+=symbol(d,a,y,size);a+=width(d,size)}
   return t
 }
 const topLine=c=>K.bottom(c)+8;
 const noteY=(c,y,ln)=>y+(topLine(c)-ln)*S/2;
 function prefix(m,sys,y,c){
    let x=L+12,parts=[symbol(c,x,y+(c==='G'?3:1)*S)];
    x+=46;
    const list=m.key>0?[0,3,-1,2,5,1,4]:[4,1,5,2,6,3,7];
    for(let j=0;j<Math.abs(m.key);j++){
       parts.push(symbol(m.key>0?'sharp':'flat',x,y+(list[j]+(c==='F'?2:0))*S/2));x+=14
    }
    if(!sys.first){x+=15;parts.push(digits(m.num,x,y+S),digits(m.den,x,y+3*S))}
    return parts.join('')
 }
 const estimate=(m,k)=>{
    const cols=new Set([0,k.len]);let heavy=0;
    for(const st of m.staves)for(const e of st.events){
       if(!e.rest||!e.voice)cols.add(e.t);
       if(e.heads.some(h=>h.acc!=null))heavy++
    }
    return {m,cols:[...cols].sort((a,b)=>a-b),width:Math.max(180,42+cols.size*33+heavy*9,k.len*1.6)}
 };
 function layout(model){
    const m=model,pages=[],systems=[],bars=[],prefixW=58+Math.abs(m.key)*14;
    const all=m.measures.map(b=>estimate(b,m));
    for(let first=0;first<all.length;){
       const left=L+prefixW+(first===0?35:0),available=R-left,group=[];
       let total=0;
       while(first+group.length<all.length&&group.length<4){
          const next=all[first+group.length];
          if(group.length&&total+next.width>available)break;
          group.push(next);total+=next.width
       }
       if(first+group.length===all.length-1&&group.length>2)total-=group.pop().width;
       const ss=m.staff.map((c,i)=>{
          const heads=group.flatMap(b=>b.m.staves[i].events.flatMap(e=>e.heads));
          let above=0,below=0;
          for(const h of heads){const t=noteY(c,0,h.line);above=Math.max(above,-t);below=Math.max(below,t-S*4)}
          return {c,above,below}
       });
       let offset=27;
       for(let j=0;j<ss.length;j++){const s=ss[j];offset+=Math.max(40,s.above+24);s.y=offset;offset+=4*S+Math.max(32,s.below+20)+(j===0&&ss.length>1?60:8)}
       const height=offset+32;
       let page=pages.at(-1);
       if(!page||page.h+height>H-60){page={index:pages.length,systems:[],h:page?62:103};pages.push(page)}
       const sys={first,ss,group,left,page:page.index,y:page.h,h:height};
       page.systems.push(sys);page.h+=height;systems.push(sys);
       let x=left;
       const space=group.length===1&&first>0?Math.min(available,Math.max(440,total*1.3)):available;
       for(const item of group){
          const width=item.width/total*space,b=item.m.bar;
          const slots=item.cols.slice(1).map((v,i)=>Math.sqrt(v-item.cols[i])+1.65);
          const weights=slots.reduce((a,b)=>a+b,0),xs=[];
          const start=x+28,finish=x+width-10;
          let leftX=start;
          for(let i=0;i<slots.length;i++){
             const dx=(finish-start)*slots[i]/weights;
             for(let t=item.cols[i];t<item.cols[i+1];t++)xs[t]=leftX+dx*(t-item.cols[i])/(item.cols[i+1]-item.cols[i]);
             leftX+=dx
          }
          xs[m.len]=finish;item.box={sys,x,xs,width,end:x+width,b};bars[b]=item.box;x+=width
       }
       sys.right=x;first+=group.length
    }
    return {m,pages,systems,bars,W,H,S}
 }
 function ledger(x,y,staffY){
    let t='';
    if(y<=staffY-S)for(let a=staffY-S;a>=y;a-=S)t+=line(x-12,a,x+12,a,1.4);
    if(y>=staffY+5*S)for(let a=staffY+S*5;a<=y;a+=S)t+=line(x-12,a,x+12,a,1.4);
    return t
 }
 const dot=(x,y)=>`<circle cx="${x}" cy="${y}" r="2.05" fill="currentColor"/>`;
 function beams(lane,m){
   const runs=[];let batch=[];
   function flush(){if(batch.length>1)runs.push(batch);batch=[]}
   for(const e of lane){
      if(e.idx<3||e.rest){flush();continue}
      if(batch.length&&(batch[0].triplet!==e.triplet||(e.triplet?e.t%K.D===0:Math.floor(e.t/m.unit)!==Math.floor(batch[0].t/m.unit))))flush();
      batch.push(e)
   }
   flush();return runs
 }
 function measure(data,item,interactive){
    const {m}=data,{box}=item,{sys,x,xs,b,end}=box;let s='';
    for(const [i,st] of item.m.staves.entries()){
       const {y,c}=sys.ss[i];
       const collisions=new Map();
       for(const lane of st.voices){
          const stems=new Map();
          for(const run of beams(lane,m)){
             const up=run[0].multi?run[0].up:run.filter(e=>e.up).length>=run.length/2;
             const edge=run.flatMap(e=>e.heads.map(h=>noteY(c,y,h.line)));
             const stem=up?Math.min(...edge)-S*3.25:Math.max(...edge)+S*3.25;
             for(const e of run)stems.set(e,{stem,up,run})
          }
          for(const e of lane){
             const x0=e.measure?(x+end)/2:xs[e.t],group=stems.get(e),up=group?.up??e.up;
             if(e.rest){
                if(e.voice&&st.voices.length>2)continue;
                let yy=y+(e.idx===0?1:2)*S;
                if(e.multi)yy+=up?-3.66*S:4.1*S;
                s+=symbol('rest'+e.idx,x0-width('rest'+e.idx)/2,yy);
                if(e.dot)s+=dot(x0+13,yy-6);
                continue
             }
             const head=e.idx===0?'whole':e.idx===1?'half':'black',w=width(head);
             let xc=x0;
             const hit=collisions.get(e.t)||[];
             if(hit.some(n=>e.heads.some(h=>Math.abs(h.line-n)<2)))xc+=up?-14:14;
             collisions.set(e.t,hit.concat(e.heads.map(h=>h.line)));
             const hs=e.heads.slice().sort((a,b)=>up?a.line-b.line:b.line-a.line);
             const ys=hs.map(h=>noteY(c,y,h.line));
             const u=up?1:-1,sx=xc+(w*.5-.75)*u,tip=group?.stem??(ys.at(-1)-u*S*(e.idx>=4?3.9:3.35));
             let prev=-90,prevAcc=-100,shift=false;
             for(const [j,h] of hs.entries()){
               shift=Math.abs(h.line-prev)===1&&!shift;prev=h.line;
               const xx=xc+(shift?u*(w-1.5):0),yy=ys[j];
               s+=ledger(xx,yy,y);
               if(interactive)s+=`<g data-ni="${h.id}" data-time="${b*m.len+e.t}" class="scHead" aria-label="${MidiKit.pitch(h.n)} · ${b+1}마디"><title>${MidiKit.pitch(h.n)} · ${b+1}마디 · 세기 ${h.v}</title><circle class="scHalo" cx="${xx}" cy="${yy}" r="12" fill="transparent"/>`;
               if(h.acc!=null){
                 const glyph=['flat','natural','sharp'][h.acc+1];
                 const column=Math.abs(prevAcc-yy)<33?1:0;
                 s+=symbol(glyph,xx-w/2-width(glyph)-4-14*column,yy);
                 prevAcc=column?-100:yy
               }
               s+=symbol(head,xx-w/2,yy);
               if(e.dot)s+=dot(xx+w/2+6,yy-((h.line-K.bottom(c))%2===0?6:0));
               if(interactive)s+='</g>';
               const curve=up?1:-1,cy=yy+curve*8;
               const tie=(a,z)=>`<path d="M${a} ${cy} q${(z-a)/2} ${curve*13} ${z-a} 0 q${(a-z)/2} ${curve*9} ${a-z} 0Z" fill="currentColor"/>`;
               if(e.give){
                 if(e.t+e.d<m.len)s+=tie(xx+4,xs[e.t+e.d]-4);
                 else {const next=data.bars[b+1];s+=tie(xx+4,next?.sys===sys?next.xs[0]-4:end-1)}
               }
               if(e.take&&e.t===0&&b===sys.first)s+=tie(x+1,xx-3)
             }
             if(e.idx>0){
                s+=line(sx,ys[0],sx,tip,1.55);
                if(group){group.x=sx}
                else if(e.idx>=3)s+=symbol('flag'+((e.idx-3)*2+(up?0:1)),sx-.75,tip);
             }
          }
          for(let a=0;a<lane.length;a++){
             const e=lane[a];if(!e.triplet||e.t%K.D)continue;
             const run=lane.slice(a,a+3),ends=run.flatMap(k=>k.heads.map(h=>noteY(c,y,h.line)));
             const left=xs[e.t]-5,right=xs[e.t+16]+5,mid=(left+right)/2;
             const yy=Math.min(y-19,...ends.map(v=>v-55));
             s+=text(mid,yy,'3',15,'middle','font-weight="bold" font-style="italic"');
             if(!stems.has(e)||run.some(k=>k.rest))s+=line(left,yy-5,mid-8,yy-5)+line(mid+8,yy-5,right,yy-5)+line(left,yy-5,left,yy+1)+line(right,yy-5,right,yy+1)
          }
          for(const [e,g] of stems){
             const j=g.run.indexOf(e),u=g.up?1:-1;
             for(let k=0;k<e.idx-2;k++){
                const at=g.stem+u*(2.3+7.8*k);
                if(g.run[j+1]?.idx>k+2)s+=line(g.x-.7,at,stems.get(g.run[j+1]).x+.7,at,4.75);
                else if(!(g.run[j-1]?.idx>k+2))s+=line(g.x,at,g.x+(j>0?-10:10),at,4.75)
             }
          }
       }
    }
    const top=sys.ss[0].y,bottom=sys.ss.at(-1).y+S*4;
    s+=line(end,top,end,bottom,b===m.score.bars-1?4:1.25);
    if(b===m.score.bars-1)s+=line(end-7,top,end-7,bottom,1.5);
    return s
 }
 function page(data,index=0,interactive=true,full=false){
   const {m,pages}=data,p=pages[index],title=m.score.name||'MIDI',h=full?H:Math.min(H,p.h+38);
   let v=`<svg xmlns="http://www.w3.org/2000/svg" class="scSheet" data-page="${index}" viewBox="0 0 ${W} ${h}" width="${W}" height="${h}" color="#19212d" fill="currentColor" font-family="Arial, sans-serif"><rect width="100%" height="100%" fill="white"/>`;
   if(!index){
      v+=text(W/2,58,title,Math.max(16,Math.min(35,1210/(title.length||1))),'middle','font-weight="bold" font-family="Georgia, serif"');
      v+=symbol('black',L+2,89,9.3)+line(L+12.2,89,L+12.2,64,1.25)+text(L+22,91,'= '+m.score.bpm,19,'start','font-weight="bold"');
      v+=text(R,89,K.keyName(m.score)+'   /   '+m.meter,16,'end','fill="#637082"')
   }else v+=text(W/2,42,title,17,'middle','font-weight="bold"');
   for(const sys of p.systems){
      const top=sys.ss[0].y,low=sys.ss.at(-1).y+4*S;
      v+=`<g transform="translate(0 ${sys.y})">`;
      v+=line(L,top,L,low,1.35)+text(L-7,top-14,sys.first+1,13,'end','fill="#627184"');
      if(sys.ss.length===2)v+=`<path fill="currentColor" transform="translate(${L-22} ${low}) scale(.216 ${(top-low)/997})" d="${MusicSymbols.brace[1]}"/>`;
      for(const {y,c} of sys.ss){
        for(let j=0;j<5;j++)v+=line(L,y+j*S,sys.right,y+j*S,1.05);
        v+=prefix(m,sys,y,c)
      }
      for(const bar of sys.group)v+=measure(data,bar,interactive);
      v+='</g>'
   }
   v+=text(R,h-17,'DJ STUDIO PRO    ·    '+(index+1)+' / '+pages.length,11.5,'end','fill="#6b7789" letter-spacing="1.5"');
   return v+'</svg>'
 }
 function locate(data,page,x,y){
   const {m}=data;
   let near=1e8,current=null;
   for(const sys of data.pages[page].systems)for(const [i,s] of sys.ss.entries()){
      const local=y-sys.y-s.y,dist=Math.abs(local-2*S);
      if(dist>=near)continue;
      const bar=(sys.group.find(g=>x<=g.box.end)||sys.group.at(-1)).box;
      let t=0;for(let j=1;j<m.len;j++)if(Math.abs(x-bar.xs[j])<Math.abs(x-bar.xs[t]))t=j;
      near=dist;current={bar:bar.b,staff:i,tick:bar.b*m.len+t,line:topLine(s.c)-Math.round(local*2/S),valid:x>sys.left-2&&x<=sys.right+4&&y>sys.y&&y<sys.y+sys.h}
   }
   return current
 }
 return {layout,page,locate,W,H,S}
})();
