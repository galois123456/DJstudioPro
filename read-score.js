'use strict';
// Local optical music recognition. No file data or image pixels are sent off-device.
// This pure routine is also run by the release tests against rasterized fixtures.
function scanMusic({gray,w,h,sensitive=0}){
 if(w<130||h<45||w*h>11000000||gray.length!==w*h)throw Error('이미지의 크기를 확인하세요.');
 const sum=new Uint32Array((w+1)*(h+1)),W=w+1,ink=new Uint8Array(w*h);
 for(let y=0;y<h;y++){
    let r=0;
    for(let x=0;x<w;x++){r+=gray[y*w+x];sum[(y+1)*W+x+1]=sum[y*W+x+1]+r}
 }
 const radius=Math.min(60,Math.max(15,Math.round(w/66)));
 let count=0;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const l=Math.max(0,x-radius),r=Math.min(w,x+radius+1),t=Math.max(0,y-radius),b=Math.min(h,y+radius+1);
    const average=(sum[b*W+r]-sum[t*W+r]-sum[b*W+l]+sum[t*W+l])/((b-t)*(r-l));
    if(gray[y*w+x]<average*(.79+.035*sensitive)-5){ink[y*w+x]=1;count++}
 }
 if(count>w*h*.42||count<w*.52)throw Error('오선을 찾지 못했습니다. 흰 종이에 진하게 인쇄된 악보를 사용하세요.');
 const step=Math.max(1,Math.ceil(count/80000)),px=[],py=[];
 for(let i=0,j=0;i<ink.length;i++)if(ink[i]&&++j%step===0){px.push(i%w-w/2);py.push(Math.floor(i/w))}
 const rows=new Uint32Array(h+2*w);let best=0,slope=0;
 const angleTest=a=>{
    rows.fill(0);let peak=0;
    for(let i=0;i<px.length;i++)rows[Math.round(py[i]-px[i]*a)+w]++;
    for(const c of rows)peak+=c*c*c;
    if(peak>best){best=peak;slope=a}
 };
 angleTest(0);
 for(let i=1;i<=Math.ceil(.075*w/2);i++){angleTest(2*i/w);angleTest(-2*i/w)}
 const coarse=slope;for(let i=-5;i<=5;i++)angleTest(coarse+.35*i/w);
 const bits=new Uint8Array(w*h),projection=new Int32Array(h);
 for(let x=0;x<w;x++){
    const dy=Math.round((x-w/2)*slope);
    for(let y=Math.max(0,-dy);y<Math.min(h,h-dy);y++)if(ink[(y+dy)*w+x]){bits[y*w+x]=1;projection[y]++}
 }
 const val=(x,y)=>x<0||x>w-1?0:bits[Math.round(y)*w+Math.round(x)]||0;
 const peaks=[];
 const limit=w*(.22-sensitive*.025);
 for(let y=1;y<h-1;){
    if(projection[y]<limit){y++;continue}
    let a=y,v=0,mass=0,p=0;
    while(y<h&&projection[y]>=limit){
       const n=projection[y];p=Math.max(p,n);v+=y*n*n;mass+=n*n;y++
    }
    peaks.push({y:v/mass,n:p,th:y-a})
 }
 const packs=[];
 for(let i=0;i<peaks.length;i++){
    const start=peaks[i];
    for(let j=i+1;j<Math.min(peaks.length,i+5);j++){
       const d=peaks[j].y-start.y;if(d<4.8||d>Math.min(w/14,115))continue;
       const five=[start,peaks[j]];let error=0;
       for(let n=2;n<5;n++){
          const aim=start.y+n*d,tol=Math.max(1.8,d*.27);
          const c=peaks.slice(j+1,j+12).find(z=>Math.abs(z.y-aim)<=tol);
          if(!c)break;error+=Math.abs(c.y-aim)/d;five.push(c)
       }
       if(five.length!==5)continue;
       const mean=five.reduce((a,v)=>a+v.y,0)/5,g=(five[4].y-five[0].y)/4,t=mean-2*g;
       if(five.some((v,i)=>Math.abs(v.y-t-i*g)>Math.max(1.1,g*.14)||v.th>g*.52))continue;
       const strength=five.reduce((a,e)=>a+e.n,0)/w-error;
       packs.push({y:t,g,strength,th:five.map(v=>v.th).sort((a,b)=>a-b)[2]})
    }
 }
 let staves=[];
 for(const s of packs.sort((a,b)=>b.strength-a.strength)){
    if(!staves.some(z=>s.y<z.y+4.5*z.g&&s.y+4.5*s.g>z.y))staves.push(s)
 }
 staves.sort((a,b)=>a.y-b.y);staves=staves.slice(0,64);
 if(!staves.length)throw Error('5개의 오선이 선명하게 보이지 않습니다. 악보 부분만 잘라 다시 선택해 보세요.');
 const notes=[];
 for(const [staff,s] of staves.entries()){
   const {g,y}=s,bottom=y+4*g,skip=Math.max(.64,s.th*.54);
   const onLine=(Y,ledger=false)=>{const n=Math.round((Y-y)/g);return (ledger||n>=0&&n<=4)&&Math.abs(Y-y-n*g)<=(ledger?Math.max(skip,g*.107):skip)};
   let left=w,right=0;
   for(let x=0;x<w;x++){
      let n=0;for(let j=0;j<5;j++){let ok=0;
        for(let k=-Math.ceil(skip);k<=Math.ceil(skip);k++)if(val(x,y+j*g+k)){ok=1;break}
        n+=ok
      }
      if(n>=4){left=Math.min(x,left);right=x}
   }
   if(right-left<w*.15){s.left=0;s.right=w-1;continue}
   s.left=left;s.right=right;
   let low=0;
   for(let x=left;x<left+4*g;x++)for(let t=bottom+.48*g;t<bottom+1.65*g;t++)low+=val(x,t);
   s.clef=low>g*g*.21?'G':'F';
   const first=Math.round(left+g*3.65);
   const topScan=Math.max(0,Math.floor(y-5.7*g),staff?Math.floor(staves[staff-1].y+4.2*staves[staff-1].g):0),
    botScan=Math.min(h-1,Math.ceil(bottom+5.7*g),staves[staff+1]?Math.ceil(staves[staff+1].y-.22*staves[staff+1].g):h-1);
   const lines=[];
   for(let x=first;x<=right;x++){
      let best=null,a=topScan;
      for(let t=topScan;t<=botScan+1;t++){
         if(t<=botScan&&val(x,t))continue;
         if(t-a>g*2.34&&(!best||t-a>best.h))best={x,a,b:t-1,h:t-a};
         a=t+1
      }
      if(best){
         const last=lines.at(-1);
         if(last&&last.r===x-1&&Math.abs(last.a-best.a)<1.1*g){
           last.r=x;if(best.h>last.h)Object.assign(last,best)
         }else lines.push({...best,l:x,r:x})
      }
   }
   const bars=[];
   function mass(x,Y,rx,ry,ledger=false){
      let n=0,k=0;
      for(let u=Math.round(x-rx);u<=Math.round(x+rx);u++)for(let v=Math.round(Y-ry);v<=Math.round(Y+ry);v++)if(!onLine(v,ledger)){k++;n+=val(u,v)}
      return n/Math.max(1,k)
   }
   function head(cx,cy,stem,whole=false){
      const rx=(whole?.82:.596)*g,ry=g*.506;
      let inside=0,ni=0,rim=0,nr=0,out=0,no=0,top=0,nt=0,below=0,nb=0;
      for(let yy=Math.ceil(cy-.73*g);yy<=cy+.73*g;yy++){
         if(onLine(yy,whole&&(cy>bottom||cy<y)))continue;
         for(let xx=Math.ceil(cx-rx*1.38);xx<=cx+rx*1.38;xx++){
            if(stem&&xx>=stem.l-.04*g&&xx<=stem.r+.04*g)continue;
            const u=(xx-cx)/rx,v=(yy-cy)/ry,a=val(xx,yy);
            const dd=u*u+(v+(whole?-.2:.25)*u)**2;
            if(dd<.9){
               if(v<0){top+=a;nt++}else{below+=a;nb++}
               if(dd<.27){inside+=a;ni++}else{rim+=a;nr++}
            }else if(dd>1.4){out+=a;no++}
         }
      }
      const core=inside/Math.max(ni,1),border=rim/Math.max(nr,1),bg=out/Math.max(no,1),balance=Math.min(top/Math.max(nt,1),below/Math.max(nb,1));
      const filled=core>.7,hollow=!filled&&core<.61;
      if(whole&&(!hollow||core>.36)||!whole&&!filled&&!hollow)return null;
      if(balance<(filled?.57:.28)-sensitive*.03||border<(filled?.62:whole?.49:.44)-sensitive*.045||bg>.42+sensitive*.025)return null;
      const fit=border*.75+(filled?core:1-core)*.25-bg*.54;
      if(fit<(filled?.65:whole?.56:.455)-sensitive*.035)return null;
      return {fit,hollow}
   }
   function flags(l,up){
      let n=0;
      for(const side of [1,-1]){
        const step=up?1:-1,tip=up?l.a:l.b;
        let runs=0,width=0;
        for(let i=0;i<g*1.78;i++){
           const yy=tip+step*i;
           let a=0,k=0;
           for(let j=Math.ceil(.21*g);j<=g*.79;j++){a+=val(l.x+side*j,yy);k++}
           if(a>=k*.49&&k&&!onLine(yy))width++;
           else if(width){if(width>=Math.max(2,g*.17))runs++;width=0}
        }
        n=Math.max(n,runs)
      }
      return Math.min(2,n)
   }
   function candidate(cx,j,d,result){
      const cy=y+j*g/2;
      const yy=cy+(j%2===0?-g/2:0);
      const dotInk=mass(cx+1.04*g,yy,.088*g,.088*g);
      const dotted=dotInk>.5&&mass(cx+1.04*g,yy,.36*g,.31*g)<.36;
      const found={staff,x:cx,j,d:d*(dotted?1.5:1),fit:result.fit};
      const prev=notes.find(n=>n.staff===staff&&Math.abs(n.x-cx)<g*.85&&Math.abs(n.j-j)<=1);
      if(!prev)notes.push(found);else if(result.fit>prev.fit)Object.assign(prev,found)
   }
   for(const l of lines){
      if(l.r-l.l>g*.39||l.h>g*8.5)continue;
      l.x=(l.l+l.r)*.5;let has=false;
      for(const up of [true,false]){
         const end=up?l.b:l.a,j0=Math.round((end-y)*2/g);
         const cx=l.x+(up?-.52:.52)*g;
         for(let j=Math.max(-6,j0-1);j<=Math.min(14,j0+1);j++){
            const cy=y+j*g*.5,dist=(end-cy)*(up?1:-1);
            if(dist<-.27*g||dist>.66*g||cy<topScan||cy>botScan)continue;
            if(staff&&cy<(staves[staff-1].y+staves[staff-1].g*4+y)/2)continue;
            if(staves[staff+1]&&cy>(bottom+staves[staff+1].y)/2)continue;
            if(Math.abs(l.a-y)<g*.23&&Math.abs(l.b-bottom)<g*.23&&mass(cx,cy,.35*g,.29*g)<.56)continue;
            const result=head(cx,cy,l);
            if(result){has=true;candidate(cx,j,result.hollow?2:1/(2**flags(l,up)),result)}
         }
      }
      if(!has&&Math.abs(l.a-y)<g*.22&&Math.abs(l.b-bottom)<g*.22&&l.x>first+2*g&&l.x<right-g)bars.push(l.x)
   }
   // Stemless open note heads. A ring must be clear of neighboring ink on both sides.
   for(let j=-3;j<=11;j++){
     const cy=y+j*g/2;
     if(cy<topScan||cy>botScan)continue;
     for(let cx=first+g;cx<right-g;cx+=Math.max(1,g*.11)){
       if(mass(cx,cy,.1*g,.24*g,cy>bottom||cy<y)>.4||mass(cx-g*.575,cy,.085*g,.26*g)<.58||mass(cx+g*.575,cy,.085*g,.26*g)<.58)continue;
       if(notes.some(n=>n.staff===staff&&Math.abs(n.x-cx)<1.1*g&&Math.abs(n.j-j)<=2))continue;
       const result=head(cx,cy,null,true);
       if(result){candidate(cx,j,4,result);cx+=g}
     }
   }
   s.bars=bars.filter((x,j)=>!j||x-bars[j-1]>1.3*g);
 }
 if(notes.length>2500)throw Error('한 페이지의 기호가 너무 많습니다. 시스템별로 나누어 선택하세요.');
 return {slope,staves,notes:notes.sort((a,b)=>a.staff-b.staff||a.x-b.x)}
}

function sheetExercise(){
 const p=MidiKit.empty();p.name='First Light';p.bars=8;p.clef='treble';p.key=0;
 let t=0;
 const song=[[[60,1],[62,1],[64,1],[67,1]],[[69,2],[67,2]],[[65,1],[64,1],[62,1],[60,1]],[[67,4]],[[64,.5],[65,.5],[67,1],[69,1],[71,1]],[[72,2],[69,1],[67,1]],[[65,1],[64,1],[62,2]],[[60,4]]];
 for(const [n,d] of song.flat()){p.notes.push([t,d,n,96,0]);t+=d}
 return p
}
function readPitch(r,n,key,clef){
 const c=clef==='pair'?(n.staff%2?'F':'G'):clef==='auto'?r.staves[n.staff].clef||'G':clef;
 return Math.min(127,Math.max(0,ScoreKit.fromLine(ScoreKit.bottom(c)+8-n.j,key)+(n.adjust||0)))
}
function scannedScore(r,opts){
 const {key,clef,bpm,meter,name}=opts,p=MidiKit.empty(bpm);
 Object.assign(p,{meter,key,clef:clef==='pair'?'grand':clef==='G'?'treble':clef==='F'?'bass':'auto',name:name.slice(0,55)||'스캔 악보'});
 const bar=MidiKit.bar(p);let cursor=0;
 const increment=clef==='pair'?2:1;
 for(let i=0;i<r.staves.length;i+=increment){
    let next=cursor;
    for(let k=i;k<i+increment&&k<r.staves.length;k++){
       const s=r.staves[k],events=r.notes.filter(n=>n.staff===k).sort((a,b)=>a.x-b.x);
       if(!events.length)continue;
       let t=cursor,lastX=-999,start=t,lastBar=0,gate=0;
       for(const n of events){
          const b=(s.bars||[]).filter(x=>x<n.x-s.g*.3).length;
          if(b>lastBar){lastBar=b;t=Math.max(t,cursor+b*bar);lastX=-999}
          const newTime=n.x-lastX>s.g*.53;
          if(newTime){start=t+(n.delay||0);gate=0;lastX=n.x}
          const pitch=readPitch(r,n,key,clef);
          p.notes.push([start,n.d,pitch,90,0]);gate=Math.max(gate,n.d);t=start+gate;
       }
       next=Math.max(next,t)
    }
    cursor=Math.ceil(next/bar-1e-7)*bar
 }
 if(!p.notes.length)throw Error('가져올 음표를 선택하거나 추가하세요.');
 p.notes.sort((a,b)=>a[0]-b[0]||a[2]-b[2]);p.bars=Math.max(1,Math.ceil(cursor/bar-1e-7));
 return MidiKit.check(p)
}
let scorePdfLoader;
async function scorePDF(){
 if(!scorePdfLoader)scorePdfLoader=(async()=>{
    if(!window.DJSheetPDF)await new Promise((ok,no)=>{
       const s=document.createElement('script');s.src='./notation/pdf-local.js';s.onload=ok;s.onerror=()=>no(Error('PDF 모듈을 열지 못했습니다. notation 폴더를 확인하세요.'));document.head.appendChild(s)
    });
    const [main,worker]=window.DJSheetPDF,link=blobURL(main);
    try{
       const pdf=await import(link);
       pdf.GlobalWorkerOptions.workerSrc=blobURL(worker);
       return pdf
    }finally{URL.revokeObjectURL(link)}
 })().catch(e=>{scorePdfLoader=null;throw e});
 return scorePdfLoader
}
function openSheetReader(host,api){
 const K=ScoreKit,M=MidiKit;
 const opts=(a,v)=>a.map(([k,n])=>`<option value="${k}" ${k==v?'selected':''}>${sanitize(n)}</option>`).join('');
 const lengths=[[4,'온음표'],[3,'점2분'],[2,'2분'],[1.5,'점4분'],[1,'4분'],[.75,'점8분'],[.5,'8분'],[.375,'점16분'],[.25,'16분'],[.125,'32분']];
 modal('악보 인식 · OMR',`<section class="omBox">
   <div class="omBar"><button id="omLoad">${icon('folder')} 사진 · PDF 선택</button><button id="omExample">이미지 예제</button><button id="omPdfExample">PDF 예제</button>
    <label id="omPageRow" hidden>PDF <input id="omPage" type="number" min="1" value="1"><span id="omTotal"></span><button id="omGo">이 쪽 열기</button></label>
    <input id="omFile" type="file" hidden accept="image/png,image/jpeg,image/webp,image/heic,image/heif,.pdf,application/pdf">
    <span id="omSource"></span></div>
   <p>선명하게 인쇄된 단선율 악보가 적합합니다. 기기에서 한 쪽씩 읽습니다. 다음 쪽을 추가할 때는 ‘기존 악보 뒤에 추가’를 누르세요.</p>
   <div class="omRow">
    <label>음자리표<select id="omClef">${opts([['auto','오선별 추정'],['G','높은음자리'],['F','낮은음자리'],['pair','위·아래 한 쌍']],'auto')}</select></label>
    <label>조표<select id="omKey">${opts(K.major.map((n,i)=>[i-7,n+' / '+K.minor[i]+'m']),0)}</select></label>
    <label>박자<select id="omMeter">${opts(M.meters.map(n=>[n,n]),api.p.meter||'4/4')}</select></label>
    <label>감도<select id="omSense">${opts([[-1,'낮음'],[0,'보통'],[1,'높음']],0)}</select></label>
    <button id="omAgain" disabled>다시 인식</button>
   </div>
   <div id="omMessage" role="status">인식 예제로 먼저 시험해 보세요. 음표를 누르면 음을 듣고 수정할 수 있습니다.</div>
   <div id="omView" hidden><div id="omPaper"><canvas id="omImage"></canvas><canvas id="omOverlay"></canvas></div></div>
   <div class="omRow" id="omControls" hidden>
     <button id="omPick" class="on">선택</button><button id="omAdd">음표 추가</button>
     <button id="omMin" aria-label="인식 화면 축소">−</button><button id="omMax" aria-label="인식 화면 확대">＋</button>
     <button id="omBefore" aria-label="이전 인식 음표">‹</button><output id="omNote">—</output><button id="omAfter" aria-label="다음 인식 음표">›</button>
     <button id="omLow">−1</button><button id="omHigh">+1</button>
     <label>음가<select id="omLen">${opts(lengths,1)}</select></label>
     <label>앞 쉼<select id="omWait">${opts([[0,'없음'],[.25,'16분'],[.5,'8분'],[1,'4분'],[1.5,'점4분'],[2,'2분'],[4,'온쉼표']],0)}</select></label>
     <button id="omDelete">삭제</button><button id="omUndo" disabled>되돌리기</button>
   </div>
   <div class="omBar"><button id="omTake" disabled>악보로 가져오기</button><button id="omAppend" disabled title="현재 박자와 템포를 유지하고 뒷마디에 추가">기존 악보 뒤에 추가</button><span id="omResults"></span></div>
   <p>초록 원은 검출한 음표, 주황 원은 재확인이 필요한 후보입니다. 조표·박자는 위에서 지정합니다. 음가와 음높이는 추정값입니다. 빠진 음표는 추가하고 임시표와 쉼표는 직접 교정하세요. 화음, 붙임줄과 여러 성부는 정확히 복원하기 어렵습니다.</p>
 </section>`);
 const q=id=>content.querySelector('#om'+id),on=(id,fn)=>q(id).onclick=fn;
 const panel=q('View'),paper=q('Paper'),src=q('Image'),overlay=q('Overlay'),msg=q('Message'),input=q('File');
 const ref=Object.fromEntries(Array.from(content.querySelectorAll('[id^=om]'),n=>[n.id.slice(2),n]));
 let doc=null,task=null,worker=null,url=null,closed=false,idx=0,result=null,adding=false,ratio=1,changes=[],busy=false,source='Score';
 const alive=()=>!closed&&msg.isConnected&&dialog.open;
 const update=(s,error=false)=>{txt(msg,s);msg.classList.toggle('warn',error)};
 const active=()=>result?.notes[idx];
 const settings=()=>({key:+q('Key').value,clef:q('Clef').value,meter:q('Meter').value,bpm:api.p.bpm,name:source});
 function clear(){
    if(worker){worker.terminate();worker=null}
    if(url){URL.revokeObjectURL(url);url=null}
 }
 function close(){
    closed=true;clear();
    if(task)task.destroy().catch(()=>{});doc=task=null;
    src.width=src.height=overlay.width=overlay.height=1;dialog.removeEventListener('close',close)
 }
 dialog.addEventListener('close',close);
 function lock(value){
    busy=value;
    for(const id of ['Load','Example','PdfExample','Go','Sense','Page'])ref[id].disabled=value;
    ref.Again.disabled=value||!src.dataset.ready;
    ref.Take.disabled=value||!result?.notes.length;ref.Append.disabled=ref.Take.disabled||!api.p.notes.length
 }
 function error(e){
    if(!alive())return;
    clear();update(e.name==='PasswordException'?'암호가 없는 PDF를 선택하세요.':e.message||'페이지를 읽지 못했습니다. PNG 또는 JPG로 바꾸어 다시 시도하세요.',true);lock(false)
 }
 const py=(s,x,j)=>s.y+s.g*j*.5+(x-src.width/2)*result.slope;
 const tone=n=>readPitch(result,n,+q('Key').value,q('Clef').value);
 function refresh(){
    if(!result||!alive())return;
    const notes=result.notes,cur=active();
    const b=overlay.getContext('2d');b.clearRect(0,0,src.width,src.height);
    for(const [i,n] of notes.entries()){
       const st=result.staves[n.staff],cx=n.x,cy=py(st,cx,n.j);
       b.beginPath();b.arc(cx,cy,st.g*(i===idx?.98:.73),0,Math.PI*2);b.lineWidth=Math.max(2,st.g*.145);
       b.strokeStyle=i===idx?'#793cde':n.fit<.65?'#df761e':'#019a78';b.fillStyle=b.strokeStyle+'44';b.fill();b.stroke()
    }
    for(const id of ['Before','After','High','Low','Delete','Len','Wait'])q(id).disabled=!cur;
    q('Undo').disabled=!changes.length;
    q('Take').disabled=busy||!notes.length;
    txt(q('Note'),cur?(idx+1)+' · '+M.pitch(tone(cur)):'—');
    if(cur){q('Len').value=cur.d;q('Wait').value=cur.delay||0}
    try{
       const p=scannedScore(result,settings());
       txt(q('Results'),p.notes.length+'음 · '+p.bars+'마디 · '+p.bpm+' BPM')
    }catch(e){q('Take').disabled=true;txt(q('Results'),e.message)}
    q('Append').disabled=q('Take').disabled||!api.p.notes.length;
    update('오선 '+result.staves.length+'개 · 음표 '+notes.length+'개 · '+(adding?'빠진 음표의 중심을 누르세요.':'선택한 음표는 보라색입니다. 음높이와 길이를 확인하세요.'))
 }
 function preview(scroll=false){
    const n=active();if(!n)return;
    api.sound(tone(n),86,.28);
    if(scroll){
       const r=paper.clientWidth/src.width,y=py(result.staves[n.staff],n.x,n.j)*r,x=n.x*r;
       if(y<panel.scrollTop+35||y>panel.scrollTop+panel.clientHeight-35)panel.scrollTop=y-panel.clientHeight/2;
       if(x<panel.scrollLeft+18||x>panel.scrollLeft+panel.clientWidth-18)panel.scrollLeft=x-panel.clientWidth/2
    }
 }
 function scan(){
   clear();result=null;changes=[];idx=0;adding=false;lock(true);q('Controls').hidden=true;panel.hidden=false;
   overlay.width=src.width;overlay.height=src.height;
   const w=src.width,h=src.height,gray=new Uint8Array(w*h);
   const rgba=src.getContext('2d').getImageData(0,0,w,h).data;
   for(let i=0;i<w*h;i++)gray[i]=(rgba[i*4]*3+rgba[i*4+1]*6+rgba[i*4+2])*.1;
   update('오선 기울기와 음표 위치를 분석하는 중…');
   url=blobURL(scanMusic.toString()+'\nself.onmessage=e=>{try{self.postMessage(scanMusic(e.data))}catch(err){self.postMessage({error:err.message})}}');
   worker=new Worker(url);worker.onerror=error;worker.onmessage=({data})=>{
      if(!alive())return;
      clear();if(data.error){error(Error(data.error));return}
      result=data;lock(false);q('Controls').hidden=false;
      marked(q('Add'),false);marked(q('Pick'),true);refresh();
      if(!data.notes.length)update('오선을 찾았지만 음표가 없습니다. 감도를 바꾸거나 음표를 직접 추가하세요.',true);
      if(active())panel.scrollTop=Math.max(0,py(result.staves[active().staff],active().x,active().j)*paper.clientWidth/w-panel.clientHeight/2)
   };
   worker.postMessage({gray,w,h,sensitive:+q('Sense').value},[gray.buffer])
 }
 function canvas(width,height){
   src.width=width;src.height=height;
   const g=src.getContext('2d',{willReadFrequently:true});g.fillStyle='white';g.fillRect(0,0,width,height);return g
 }
 async function image(file){
    const img=new Image(),u=URL.createObjectURL(file);
    try{
      await new Promise((ok,no)=>{img.onload=ok;img.onerror=()=>no(Error('이 브라우저에서 사진을 열 수 없습니다. JPG나 PNG를 사용하세요.'));img.src=u});
      if(!alive())return;
      const a=Math.min(2,2400/img.naturalWidth,3400/img.naturalHeight);
      const g=canvas(Math.round(img.naturalWidth*a),Math.round(img.naturalHeight*a));
      g.drawImage(img,0,0,src.width,src.height)
    }finally{URL.revokeObjectURL(u)}
 }
 function reset(){
   result=null;changes=[];ratio=1;paper.style.width='100%';src.dataset.ready='';
   panel.hidden=true;q('Controls').hidden=true;txt(q('Results'),'');lock(true);update('페이지를 읽는 중…')
 }
 async function pdfPage(){
    reset();const number=clamp(Math.round(+q('Page').value),1,doc.numPages);q('Page').value=number;
    const page=await doc.getPage(number);if(!alive())return;
    const viewport=page.getViewport({scale:1}),scale=Math.min(2400/viewport.width,3400/viewport.height,5);
    const vp=page.getViewport({scale}),ctx=canvas(Math.ceil(vp.width),Math.ceil(vp.height));
    await page.render({canvasContext:ctx,viewport:vp,background:'white'}).promise;
    page.cleanup();if(!alive())return;
    src.dataset.ready='1';scan()
 }
 async function load(file,demo=false){
   if(busy)return;
   reset();q('PageRow').hidden=true;
   if(task){await task.destroy().catch(()=>{});doc=task=null}
   if(!alive())return;
   if(demo){
      const p=sheetExercise(),z=ScoreDraw.layout(ScoreKit.project(p));
      source=p.name;
      if(demo==='pdf'){
         const jpg=await SheetExport.raster(ScoreDraw.page(z,0,false,true),1760,2490,'image/jpeg');
         file=SheetExport.pdf([new Uint8Array(await jpg.arrayBuffer())],1760,2490)
      }else file=await SheetExport.raster(ScoreDraw.page(z,0,false),1760,Math.round((z.pages[0].h+38)*1.6));
      if(!alive())return;
      q('Key').value=0;q('Clef').value='auto';q('Meter').value='4/4'
   }else source=file.name.replace(/\.[^.]+$/,'');
   txt(q('Source'),source.slice(0,47));
   if(file.size>50*1024**2)throw Error('50 MiB 이하의 파일을 선택하세요.');
   if(file.type==='application/pdf'||/\.pdf$/i.test(file.name||'')){
      const pdf=await scorePDF(),data=await file.arrayBuffer();if(!alive())return;
      task=pdf.getDocument({data,isEvalSupported:false,enableXfa:false,useWasm:false,useSystemFonts:true,disableFontFace:false});
      doc=await task.promise;if(!alive())return;
      q('PageRow').hidden=false;q('Page').value=1;q('Page').max=doc.numPages;txt(q('Total'),'/ '+doc.numPages);
      return pdfPage()
   }
   await image(file);if(!alive())return;
   src.dataset.ready='1';scan()
 }
 function snapshot(){
    changes.push({notes:result.notes.map(n=>({...n})),idx});if(changes.length>30)changes.shift()
 }
 function edit(fn){if(!active())return;snapshot();fn(active());refresh();preview()}
 function zoom(mult){
   ratio=clamp(ratio*mult,1,5);paper.style.width=(ratio*100)+'%';preview(true)
 }
 on('Load',()=>{input.value='';input.click()});input.onchange=()=>{if(input.files[0])load(input.files[0]).catch(error)};
 on('Example',()=>load(null,true).catch(error));on('PdfExample',()=>load(null,'pdf').catch(error));on('Go',()=>pdfPage().catch(error));
 on('Again',()=>{try{scan()}catch(e){error(e)}});
 on('Max',()=>zoom(1.5));on('Min',()=>zoom(1/1.5));
 on('Before',()=>{idx=Math.max(0,idx-1);refresh();preview(true)});
 on('After',()=>{idx=Math.min(result.notes.length-1,idx+1);refresh();preview(true)});
 on('Low',()=>edit(n=>n.adjust=(n.adjust||0)-1));on('High',()=>edit(n=>n.adjust=(n.adjust||0)+1));
 on('Delete',()=>edit(()=>{result.notes.splice(idx,1);idx=Math.max(0,Math.min(idx,result.notes.length-1))}));
 on('Undo',()=>{const prior=changes.pop();if(prior){result.notes=prior.notes;idx=prior.idx;refresh()}});
 for(const id of ['Key','Meter','Clef'])q(id).onchange=refresh;
 for(const id of ['Pick','Add'])on(id,()=>{adding=id==='Add';marked(q('Pick'),!adding);marked(q('Add'),adding);refresh()});
 q('Len').onchange=e=>edit(n=>n.d=+e.target.value);
 q('Wait').onchange=e=>edit(n=>n.delay=+e.target.value);
 overlay.onclick=e=>{
    if(!result)return;
    const rect=src.getBoundingClientRect(),x=(e.clientX-rect.left)*src.width/rect.width,y=(e.clientY-rect.top)*src.height/rect.height;
    if(adding){
       let best=Infinity,next;
       for(const [i,s] of result.staves.entries()){
          const dist=Math.abs(y-py(s,x,4))/s.g;
          if(dist<best&&dist<6){best=dist;next={x,j:Math.round((y-py(s,x,0))*2/s.g),staff:i,fit:1,d:1}}
       }
       if(!next)return;
       snapshot();result.notes.push(next);result.notes.sort((a,b)=>a.staff-b.staff||a.x-b.x);idx=result.notes.indexOf(next)
    }else{
       let min=Infinity;
       for(const [i,n] of result.notes.entries()){
          const s=result.staves[n.staff],d=Math.hypot(x-n.x,y-py(s,n.x,n.j))/s.g;
          if(d<min){min=d;idx=i}
       }
    }
    refresh();preview()
 };
 on('Append',()=>{
    if(!result||busy||!api.p.notes.length)return;
    try{
       const song=scannedScore(result,settings());
       if(!api.append(song))return;
       dialog.close();toast(song.bars+'마디 추가 · 원래 악보의 조표와 템포를 유지합니다.')
    }catch(e){update(e.message,true)}
 });
 on('Take',()=>{
    if(!result||!api.confirm())return;
    try{const song=scannedScore(result,settings());api.load(song);dialog.close();toast(song.notes.length+'음 가져오기 완료 · 재생하고 음표와 쉼표를 확인하세요.')}
    catch(e){error(e)}
 })
}
