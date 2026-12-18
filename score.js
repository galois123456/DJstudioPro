'use strict';
// A4 pages with self-contained raster images. No print dialog or external service required.
const SheetExport=(()=>{
 function download(doc,blob,name){
    const el=doc.createElement('a');el.href=URL.createObjectURL(blob);el.download=name.replace(/[\\/:*?"<>|]/g,'_');
    doc.body.append(el);el.click();el.remove();setTimeout(()=>URL.revokeObjectURL(el.href),60000)
 }
 async function raster(svg,w,h,format='image/png'){
    const c=document.createElement('canvas'),b=c.getContext('2d'),img=new Image();
    const link=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml;charset=utf-8'}));
    try{
      await new Promise((ok,fail)=>{img.onload=ok;img.onerror=()=>fail(Error('악보를 그리지 못했습니다.'));img.src=link});
      c.width=w;c.height=h;b.fillStyle='#fff';b.fillRect(0,0,w,h);b.drawImage(img,0,0,w,h);
      const blob=await new Promise(ok=>c.toBlob(ok,format,.955));if(!blob)throw Error('페이지를 저장할 메모리가 부족합니다.');
      return blob
    }finally{c.width=c.height=1;URL.revokeObjectURL(link)}
 }
 function pdf(images,width,height){
   const parts=[],offsets=[0];let n=0;
   function put(raw){const a=typeof raw==='string'?new TextEncoder().encode(raw):raw;n+=a.byteLength;parts.push(a)}
   function object(id,s,src=null){
     offsets[id]=n;put(id+' 0 obj\n'+s);
     if(src){put('\nstream\n');put(src);put('\nendstream')}
     put('\nendobj\n')
   }
   put('%PDF-1.4\n%âãÏÓ\n');object(1,'<< /Type /Catalog /Pages 2 0 R >>');
   object(2,'<< /Type /Pages /Count '+images.length+' /Kids ['+images.map((_,i)=>(3+i*3)+' 0 R').join(' ')+'] >>');
   for(const [i,data] of images.entries()){
      const id=3+3*i,draw='q 595.28 0 0 841.89 0 0 cm /Im0 Do Q';
      object(id,`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im0 ${id+1} 0 R >> >> /Contents ${id+2} 0 R >>`);
      object(id+1,`<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${data.byteLength} >>`,data);
      object(id+2,'<< /Length '+draw.length+' >>',new TextEncoder().encode(draw))
   }
   const position=n;put('xref\n0 '+offsets.length+'\n0000000000 65535 f \n');
   for(const offset of offsets.slice(1))put(String(offset).padStart(10,'0')+' 00000 n \n');
   put('trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+position+'\n%%EOF\n');
   return new Blob(parts,{type:'application/pdf'})
 }
 return {download,raster,pdf}
})();
function createScoreEditor(host,api){
 const K=ScoreKit,D=ScoreDraw,M=MidiKit,q=s=>host.querySelector(s);
 const box=document.createElement('section');box.id='scEditor';q('#pnBoard').before(box);
 const opt=(a,v)=>a.map(([x,t])=>`<option value="${x}" ${x==v?'selected':''}>${sanitize(t)}</option>`).join('');
 const buttons=(id,title,label,ico='')=>`<button id="sc${id}" aria-label="${title}" title="${title}">${ico?icon(ico):''}${label?'<span>'+label+'</span>':''}</button>`;
 const choices=[[32,'온음표'],[24,'점2분'],[16,'2분'],[12,'점4분'],[8,'4분'],[6,'점8분'],[4,'8분'],[8/3,'8분 셋잇단'],[3,'점16분'],[2,'16분'],[1,'32분']];
 box.innerHTML=`<div id="scTools">
   <div class="pnGroup">${buttons('Select','악보 선택과 이동','선택')+buttons('Write','악보 음표 입력','입력','pencil')+buttons('Erase','악보 음표 지우기','지우기')}</div>
   <select id="scLen" aria-label="입력할 음가">${opt(choices,8)}</select>
   <select id="scAlt" aria-label="입력할 임시표">${opt([['auto','조표대로'],['0','♮ 제자리'],['1','♯ 올림'],['-1','♭ 내림']],'auto')}</select>
   ${buttons('Set','선택한 음표에 음가와 임시표 적용','적용')+buttons('Rest','재생선부터 선택 음가만큼 쉼표 넣기','쉼표')}
   <i class="push"></i>
   ${buttons('Config','악보 설정','악보 설정','settings')+buttons('Read','악보 인식','악보 인식','scan')+buttons('Save','악보 내보내기','내보내기','download')}
 </div>
 <div id="scDesk"><div id="scPage"></div></div>
 <div class="scFoot">${buttons('Prev','이전 악보 페이지','','left')}<b id="scCount"></b>${buttons('Next','다음 악보 페이지','','right')}
 <button id="scInfo" title="박자·조표·표시 단위 설정"></button><span id="scHint"></span><i class="push"></i>
 ${buttons('Smaller','악보 축소','','minus')+buttons('Fit','악보 너비 맞춤','맞춤')+buttons('Bigger','악보 확대','','plus')}</div>`;
 const view=q('#scDesk'),page=q('#scPage'),len=q('#scLen'),alt=q('#scAlt');
 let visible=false,model=null,index=0,tool='Select',scale=1,playhead=null,lastPos=-1,manual=0,drag=null,lastTick=-1;
 const on=(id,f)=>q('#sc'+id).onclick=f;
 const list=()=>Array.from(api.sel).map(i=>api.p.notes[i]).filter(Boolean);
 function mode(t){
    tool=t;for(const id of ['Select','Write','Erase'])marked(q('#sc'+id),id===tool);
    view.dataset.tool=t;
    txt(q('#scHint'),t==='Write'?'오선 위를 눌러 입력 · 같은 위치에 화음 추가':t==='Erase'?'지울 음표를 누르세요':'음표를 끌어 이동 · 빈 곳을 눌러 재생선 이동')
 }
 function show(on,refresh=true){
    visible=on;host.classList.toggle('sheetMode',on);marked(q('#RollView'),!on);marked(q('#SheetView'),on);
    if(!refresh){model=null;index=0;lastTick=-1;scale=1;mode('Select');return}
    api.refresh();if(on)center()
 }
 q('#RollView').onclick=()=>show(false);q('#SheetView').onclick=()=>show(true);
 function sync(){
   if(!visible)return;
   for(const id of ['Write','Erase','Read','Config','Save','Rest','Info'])q('#sc'+id).disabled=api.busy;
   q('#scSet').disabled=api.busy||!api.sel.size;
   const n=list()[0];
   if(n&&tool==='Select'){const d=n[1]*8;len.value=choices.find(([v])=>d===v)?.[0]||choices.reduce((a,b)=>Math.abs(d-b[0])<Math.abs(d-a[0])?b:a)[0]}
   selection()
 }
 function selection(){
   if(!visible)return;
   for(const el of page.querySelectorAll('.scHead'))el.classList.toggle('selected',api.sel.has(+el.dataset.ni))
 }
 function render(){
   index=clamp(index,0,model.pages.length-1);const current=model.pages[index];
   page.innerHTML=D.page(model,index)+'<i id="scNeedle"></i>';playhead=q('#scNeedle');
   page.style.width=(scale*100)+'%';lastPos=-1;
   txt(q('#scCount'),(index+1)+' / '+model.pages.length);q('#scPrev').disabled=index===0;q('#scNext').disabled=index+1===model.pages.length;
   txt(q('#scInfo'),K.keyName(api.p)+'  ·  '+model.m.meter+'  ·  '+K.clefs[model.m.layout]+'  ·  1/'+model.m.res);
   selection()
 }
 function draw(){
    if(!visible)return;
    model=D.layout(K.project(api.p));render()
 }
 function center(){
    if(!model||!visible)return;
    const n=list()[0],t=n?n[0]:Math.max(0,api.state.beat);
    const bar=model.bars[clamp(Math.floor(t/model.m.beats),0,model.bars.length-1)];
    if(index!==bar.sys.page){index=bar.sys.page;render()}
    view.scrollTop=Math.max(0,(bar.sys.y-116)*page.offsetWidth/D.W);
    view.scrollLeft=Math.max(0,bar.x*page.offsetWidth/D.W-145)
 }
 function frame(s){
    if(!model||!visible||!playhead)return;
    const pos=Math.max(0,s.beat),m=model.m,b=clamp(Math.floor(pos/m.beats),0,model.bars.length-1);
    const bar=model.bars[b],sys=bar.sys;
    if(s.play&&sys.page!==index&&performance.now()-manual>1800){index=sys.page;render();view.scrollTop=0}
    playhead.hidden=sys.page!==index;
    if(playhead.hidden||pos===lastPos)return;
    lastPos=pos;
    const local=clamp(pos*K.D-b*m.len,0,m.len),j=Math.floor(local),x=bar.xs[j]+((bar.xs[j+1]??bar.xs[j])-bar.xs[j])*(local-j);
    const top=sys.y+sys.ss[0].y-22,hh=sys.ss.at(-1).y-sys.ss[0].y+91;
    const height=page.querySelector('svg').viewBox.baseVal.height;
    playhead.style.left=x/D.W*100+'%';playhead.style.top=top/height*100+'%';playhead.style.height=hh/height*100+'%';
    if(s.play&&performance.now()-manual>1800){
      const px=page.offsetWidth/D.W,sy=top*px,sx=x*px;
      if(sy<view.scrollTop||sy+hh*px>view.scrollTop+view.clientHeight-28)view.scrollTop=Math.max(0,sy-28);
      if(sx>view.scrollLeft+view.clientWidth-54||sx<view.scrollLeft)view.scrollLeft=Math.max(0,sx-105)
    }
 }
 function turn(v){index+=v;manual=performance.now();render();view.scrollTop=view.scrollLeft=0;frame(api.state)}
 function zoom(x){scale=clamp(x,.75,2.6);page.style.width=scale*100+'%';q('#scFit span').textContent=scale===1?'맞춤':Math.round(scale*100)+'%';center()}
 for(const k of ['Select','Erase','Write'])on(k,()=>mode(k));
 on('Prev',()=>turn(-1));on('Next',()=>turn(1));on('Smaller',()=>zoom(scale-.2));on('Bigger',()=>zoom(scale+.2));on('Fit',()=>zoom(1));
 function precision(p){if(+len.value===8/3)return;if(+len.value%2)p.resolution=32;else if(+len.value%4&&(p.resolution||16)<16)p.resolution=16}
 const sounding=n=>api.sound(n[2],n[3],.23,n[4]);
 on('Set',()=>{
    if(!api.sel.size||api.busy)return;
    const p=api.p,d=+len.value;
    api.change(()=>{precision(p);for(const n of list()){
      n[1]=d/8;if(alt.value!=='auto')n[2]=clamp(K.fromLine(K.pitch(n[2],p.key).line,p.key,+alt.value),0,127);
      p.bars=Math.max(p.bars,Math.ceil((n[0]+n[1]-1e-7)/M.bar(p)))
    }});
    if(list().length)sounding(list()[0])
 });
 on('Rest',()=>{
   if(api.busy)return;
   const p=api.p,a=Math.floor(Math.max(0,api.state.beat)*K.D+.0001)/K.D,b=Math.min(M.bar(p)*p.bars,a+len.value/8);
   if(b<=a){toast('마디 수를 늘리거나 재생선을 앞쪽에 놓으세요.');return}
   const ids=new Set(api.sel);
   api.change(()=>{
      const result=[];
      for(const [i,n] of p.notes.entries()){
         const end=n[0]+n[1];
         if(end<=a||n[0]>=b||ids.size&&!ids.has(i)){result.push(n);continue}
         if(n[0]<a-1e-6)result.push([n[0],a-n[0],...n.slice(2)]);
         if(end>b+1e-6)result.push([b,end-b,...n.slice(2)])
      }
      p.notes=result;api.select([])
   });
   api.jump(b);toast('쉼표 구간을 적용했습니다.')
 });
 function position(e){
    const r=page.querySelector('svg').getBoundingClientRect();
    return D.locate(model,index,(e.clientX-r.left)*D.W/r.width,(e.clientY-r.top)*D.W/r.width)
 }
 const snap=t=>{
   let d=Math.min(model.m.grid,+len.value*3);
   if(+len.value===8/3)d=8;else if(tool==='Write'&&+len.value%2)d=3;
   const origin=Math.floor(t/model.m.len)*model.m.len;
   return clamp(origin+Math.round((t-origin)/d)*d,0,model.bars.length*model.m.len-3)
 };
 function click(hit,e){
   if(!hit?.valid||api.busy)return;
   const tick=snap(hit.tick),p=api.p;api.jump(tick/K.D);
   if(tool!=='Write'){api.select([]);return}
   const pitch=K.fromLine(hit.line,p.key,alt.value==='auto'?null:+alt.value),d=+len.value/8;
   if(pitch<0||pitch>127){toast('MIDI 음역 밖입니다.');return}
   const same=p.notes.findIndex(n=>n[2]===pitch&&Math.abs(n[0]-tick/K.D)<.001);
   if(same!==-1){api.select([same]);sounding(p.notes[same]);return}
   api.change(()=>{
      precision(p);p.bars=Math.max(p.bars,Math.ceil((tick/K.D+d)/model.m.beats-1e-7));
      p.notes.push([tick/K.D,d,pitch,96,p.patch===5?9:0]);api.select([p.notes.length-1])
   });
   if(list().length)sounding(list()[0])
 }
 page.addEventListener('pointerdown',e=>{
    if(api.busy||e.button!==0||drag)return;
    const ni=e.target.closest('[data-ni]'),hit=position(e);
    if(!hit)return;
    if(!ni){
       drag={id:e.pointerId,x:e.clientX,y:e.clientY,hit,tap:true};page.setPointerCapture(e.pointerId);return
    }
    e.preventDefault();page.setPointerCapture(e.pointerId);
    const id=+ni.dataset.ni,n=api.p.notes[id];
    if(e.shiftKey||e.metaKey||e.ctrlKey){const ids=new Set(api.sel);if(!ids.delete(id))ids.add(id);api.select(ids);return}
    if(!api.sel.has(id)||tool==='Erase')api.select([id]);
    if(tool==='Erase'){api.remove();return}
    if(!api.state.play)api.jump(n[0]);
    sounding(n);
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,hit,ni,num:id,n,dp:0,dt:0}
 });
 page.addEventListener('pointermove',e=>{
    if(e.pointerId!==drag?.id||drag.tap)return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    if(!drag.moved&&Math.abs(dx)+Math.abs(dy)<5)return;
    const hit=position(e);if(!hit)return;
    const k=K.pitch(drag.n[2],api.p.key).line,step=Math.round(-dy*D.W/page.getBoundingClientRect().width/(D.S/2));
    const pitch=step?K.fromLine(k+step,api.p.key):drag.n[2];
    drag.moved=true;drag.dp=clamp(pitch,0,127)-drag.n[2];
    drag.dt=(snap(hit.tick)-snap(drag.hit.tick))/K.D;
    const z=D.W/page.getBoundingClientRect().width;
    drag.ni.setAttribute('transform',`translate(${dx*z} ${dy*z})`);
    txt(q('#scHint'),M.pitch(clamp(pitch,0,127))+' · '+(drag.dt>0?'+':'')+(+drag.dt.toFixed(3))+'박')
 });
 function endDrag(e){
    if(e.pointerId!==drag?.id)return;
    const d=drag;drag=null;
    if(e.type!=='pointerup'){if(d.moved){render();mode(tool)}return}
    if(d.tap){if(Math.abs(e.clientX-d.x)+Math.abs(e.clientY-d.y)<7)click(d.hit,e);return}
    if(!d.moved)return;
    mode(tool);
    api.change(()=>{for(const n of list()){n[0]+=d.dt;n[2]+=d.dp}});
    if(list().length)sounding(list()[0])
 }
 for(const t of ['pointerup','pointercancel','lostpointercapture'])page.addEventListener(t,endDrag);
 for(const t of ['wheel','touchmove'])view.addEventListener(t,()=>manual=performance.now(),{passive:true});
 function settings(){
   const p=api.p,k=model.m;
   modal('악보 설정',`<div class="scForm">
      <label>보표<select id="scClef">${opt(Object.entries(K.clefs),p.clef||'auto')}</select></label>
      <label>박자표<select id="scMeter">${opt(M.meters.map(n=>[n,n]),k.meter)}</select></label>
      <label>조표<select id="scKey">${opt(K.major.map((n,i)=>[i-7,n+' 장조 / '+K.minor[i]+' 단조']),p.key||0)}</select></label>
      <label>조성<select id="scMinor">${opt([[0,'장조'],[1,'단조']],+!!p.minor)}</select></label>
      <label>표시 단위<select id="scRes">${opt([[8,'8분음표'],[16,'16분음표'],[32,'32분음표']],k.res)}</select></label>
      <button class="soft ok" id="scChange">설정 적용</button></div>
      <p>표시 단위는 악보와 MusicXML에 적용됩니다. MIDI 연주 시점과 길이는 그대로 유지합니다. 조표를 바꾸면 음이름 표기가 달라집니다. 실제 이조는 음표 선택 후 아래의 반음 버튼을 사용하세요.</p>
      <p>자동 보표는 음역에 따라 선택하고 대보표는 가운데 도(C4)부터 위 오선에 표시합니다. 박자를 바꾸면 마지막 음까지 포함하도록 마디 수를 맞춥니다. 박자와 템포는 한 악구에 하나씩 지정합니다.</p>
      <p>쉼표는 선택한 음표에서 재생선부터 지정한 길이만큼 소리를 비웁니다. 선택이 없으면 모든 성부에 적용됩니다. 음표가 빽빽하면 확대하거나 8분음표 단위로 바꿔 보세요.</p>`);
   $('#scChange').onclick=()=>{
      const meter=$('#scMeter').value,bar=M.bar({meter}),end=Math.max(0,...p.notes.map(n=>n[0]+n[1]));
      const bars=meter===k.meter?p.bars:Math.max(1,Math.ceil((end||p.bars*k.beats)/bar-1e-7));
      if(bars>128){toast('128마디를 넘습니다. 악구를 줄이세요.');return}
      api.change(()=>Object.assign(p,{clef:$('#scClef').value,key:+$('#scKey').value,minor:!!+$('#scMinor').value,meter,bars,resolution:+$('#scRes').value}));
      dialog.close();center()
   }
 }
 on('Config',settings);on('Info',settings);
 on('Read',()=>{if(!api.busy){api.stop();openSheetReader(host,api)}});
 on('Save',()=>{
   const p=api.p,doc=host.ownerDocument,data=model;
   modal('악보 내보내기',`<p>${sanitize(p.name)} · ${p.bars}마디 · ${model.pages.length}쪽</p><div class="row"><button class="soft ok" id="scXml">MusicXML</button><button class="soft ok" id="scPDF">PDF 저장</button><button class="soft" id="scMidi">MIDI 저장</button></div>
       <p>MusicXML은 악보에 표시된 리듬과 성부를 기록합니다. MIDI는 편집한 실제 연주 시점을 보존합니다. PDF는 모든 쪽을 A4 크기로 만듭니다.</p><p id="scProgress"></p>`);
   const send=(blob,ext)=>SheetExport.download(doc,blob,(p.name||'Score')+ext);
   $('#scXml').onclick=()=>send(new Blob([K.musicXML(p)],{type:'application/vnd.recordare.musicxml+xml'}),'.musicxml');
   $('#scMidi').onclick=api.exportMidi;
   const b=$('#scPDF'),msg=$('#scProgress');
   b.onclick=async()=>{
     const images=[];b.disabled=true;
     try{
       for(let j=0;j<data.pages.length;j++){
          if(!dialog.open||!b.isConnected)return;
          txt(msg,`${j+1} / ${data.pages.length}쪽 처리 중…`);
          const blob=await SheetExport.raster(D.page(data,j,false,true),2200,3112,'image/jpeg');
          images.push(new Uint8Array(await blob.arrayBuffer()))
       }
       if(!dialog.open||!b.isConnected)return;
       send(SheetExport.pdf(images,2200,3112),'.pdf');txt(msg,'PDF를 만들었습니다.')
     }catch(e){txt(msg,e.message)}finally{b.disabled=false}
   }
 });
 function key(e){
    if(e.ctrlKey||e.metaKey||e.altKey||api.busy||e.target.closest('input,select'))return false;
    if(e.code==='ArrowLeft'||e.code==='ArrowRight'){
       e.preventDefault();const d=(e.code==='ArrowLeft'?-1:1)*(+len.value===8/3?1/3:model.m.grid/K.D);
       if(api.sel.size)api.change(()=>list().forEach(n=>n[0]+=d));else api.jump(api.state.beat+d);return true
    }
    return false
 }
 mode('Select');
 return {get visible(){return visible},show,draw,selection,sync,center,frame,key}
}
