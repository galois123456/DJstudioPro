'use strict';
const Piano=(()=>{
 const M=MidiKit,root=$('#arrange'),clone=SongTools.copy,noteNames=['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'];
 const q=s=>$(s,root),qa=s=>$$(s,root);
 const options=(list,v)=>list.map(([k,n])=>`<option value="${k}" ${k===v?'selected':''}>${sanitize(n)}</option>`).join('');
 const btn=(name,title,img='',text='')=>`<button id="${name}" aria-label="${title}" title="${title}">${img?icon(img):''}${text?`<span>${text}</span>`:''}</button>`;
 const send=(op,p={})=>msg({kind:'piano',op,...p});
 let opened=false,dirty=false,ctx,p,display,grid,keys,head,parts,vel,seekLine,board,host;
 let undo=[],redo=[],sel=new Set(),clipboard=[],step=.25,scale=1,bw=60,rh=20,rows=128;
 let qPart='both',qAmount=100;const qLabels={both:'시작과 길이',start:'시작만',length:'길이만'};
 let full=false,largeHeight=28,details=false;
 let sheet;let state={play:false,beat:0,rec:false},click=false,loop=true,listen=false,arm=false,tool='pen',multi=false,job=null,recorded=[],lastTouch=0,hasDemo=false;
 const held=new Map(),pressed=new Map();
 const letters=['KeyA','KeyW','KeyS','KeyE','KeyD','KeyF','KeyT','KeyG','KeyY','KeyH','KeyU','KeyJ','KeyK','KeyO','KeyL','KeyP','Semicolon'];
 let octave=60;
 const tints=['#57e8c7','#69aeff','#b2a1fa','#ffe28a','#eb9fdb','#ff9f7f'];
 const snap=v=>step?Math.round(v/step)*step:Math.round(v*960)/960;
 const total=()=>M.bar(p)*p.bars, end=n=>n[0]+n[1];
 const selection=()=>[...sel].map(i=>p.notes[i]).filter(Boolean);
 const editable=()=>!job&&!arm;
 const publish=()=>send('data',{score:p,loop,click});
 const sound=(n,v=90,seconds=.24,ch=0)=>send('on',{id:'audition',n,vel:v,seconds,ch});
 function change(fn){
   if(!editable())return;
   const prior=clone(p);
   try{fn();M.check(p);remember(prior);return true}catch(e){p=prior;sel.clear();paint();toast(e.message);return false}
 }
 function remember(prior){
   undo.push(prior);if(undo.length>40)undo.shift();redo=[];dirty=true;publish();paint()
 }
 function restore(forward){
    if(!editable())return;
    const a=forward?redo:undo,b=forward?undo:redo;if(!a.length)return;
    b.push(p);p=a.pop();sel.clear();dirty=true;publish();paint()
 }
 function stop(){if(opened){send('stop');releaseAll();state.play=false;state.beat=0}}
 function hidden(){if(opened){if(state.held&&!arm)releaseAll();else stop();listen=false;status()}}
 function play(){
   wake();if(arm){stop();return}
   if(state.play){send('pause');state.play=false}
   else{publish();send('play');state.play=true}
   status()
 }
 function record(){
    if(arm){stop();return}
    if(job)return;
    wake();releaseAll();recorded=[];arm=true;publish();send('play',{record:true,countIn:true});status();
    toast('연주 녹음 · 처음에서 시작하면 한 마디를 준비합니다.')
 }
 function down(id,n,v,ch=0){
   if(!opened||!Arrange.open||held.has(id)||job)return;
   wake();held.set(id,n);send('on',{id,n,vel:v,ch});q('[data-key="'+n+'"]')?.classList.add('lit');
 }
 function up(id){
    const n=held.get(id);if(n==null)return;
    send('off',{id});held.delete(id);
    if(!Array.from(held.values()).includes(n))q('[data-key="'+n+'"]')?.classList.remove('lit')
 }
 function releaseKeys(){for(const key of pressed.keys())up('pc'+key);pressed.clear()}
 function releaseAll(){for(const id of [...held.keys()])up(id);pressed.clear()}
 function midi(s,n,v,key){
    const id='midi'+key;
    if(((s&240)===128||!v)&&held.has(id)){up(id);return true}
    if(!opened||!listen||!Arrange.open||dialog.open||(s&240)===176)return false;
    if((s&240)===144&&v>0)down(id,n,v,s&15);else up(id);
    return true
 }
 function receive(m){
   if(m.kind==='rollNote'){recorded.push(m.note);return}
   if(m.kind==='rollEnd'){
      arm=false;
      if(recorded.length){
         const list=recorded.slice(0,8192-p.notes.length);
         change(()=>{const base=p.notes.length;p.notes.push(...list);sel=new Set(list.map((_,j)=>base+j))});
         toast(list.length+'개 음표 녹음 완료');recorded=[]
      }else{status();toast('녹음한 음표가 없습니다. 준비 박자가 끝나고 연주하세요.')}
   }else if(m.piano){
     const before=state.play;state=m.piano;
     if(opened&&before!==state.play)status()
   }
 }
 function frame(){
   if(!opened||!Arrange.open||!p)return;
   const x=Math.max(0,state.beat),px=x*bw+64;
   seekLine.style.left=px+'px';
   if(sheet?.visible)sheet.frame(state);
   const len=M.bar(p),unit=+(p.meter||'4/4').split('/')[1]/4,local=(x%len)*unit,beat=1+Math.floor(local);
   txt(q('#pnTime'),state.beat<0?'준비 '+Math.ceil(-state.beat*unit):String(1+Math.floor(x/len)).padStart(3,'0')+'.'+beat+'.'+(1+Math.floor(local*4)%4));
   if(state.play&&performance.now()-lastTouch>1300&&(px-board.scrollLeft>board.clientWidth-8||px<board.scrollLeft+64))board.scrollLeft=Math.max(0,px-95);
   if(arm)txt(q('#pnStatus'),recorded.length+'음 · 연주 녹음 중')
 }
 function jump(beat){if(arm)return;state.beat=clamp(beat,0,total());send('seek',{beat:state.beat});frame()}
 function build(){
    host=document.createElement('section');host.id='pianoRoll';
    host.innerHTML=`<div class="pnTransport">
        ${btn('pnBack','멀티트랙으로','left','멀티트랙')}
        ${btn('pnFull','편집기 전체화면','expand','전체화면')}
        <div class="mainTransport inEditor"><button data-master="stop" title="마스터 정지" aria-label="마스터 정지">${icon('stop')}</button><button data-master="play" title="마스터 이어서 재생" aria-label="마스터 이어서 재생">${icon('play')}</button></div>
        <input id="pnName" maxlength="60" aria-label="MIDI 이름">
        <div class="pnGroup">${btn('pnHome','처음으로','begin')+btn('pnPlay','피아노 롤 재생','play')+btn('pnStop','피아노 롤 정지','stop')+btn('pnRec','연주 녹음','','●')+btn('pnLoop','피아노 롤 반복','loop')+btn('pnMetro','피아노 롤 메트로놈','metro')}</div>
        <b id="pnTime">001.1.1</b>
        <label><input id="pnTempo" type="number" min="40" max="240" step=".1" aria-label="피아노 BPM"> BPM</label>
        <label><input id="pnBars" type="number" min="1" max="128" aria-label="마디 수"> 마디</label>
        <i class="push"></i>${btn('pnFile','MIDI 파일과 변환','folder','MIDI 파일')+btn('pnApply','멀티트랙에 적용','plus','트랙에 적용')}
      </div>
      <div class="pnActions">
        <div class="pnGroup scTabs">${btn('RollView','피아노 롤 보기','piano','피아노 롤')+btn('SheetView','악보 보기','notation','악보')}</div>
        <div class="pnGroup editSize">
         <select class="pnOnly" id="pnHeight" aria-label="피아노 롤 한 칸 높이" title="한 칸 높이">
           ${options([20,24,28,32,36,40].map(n=>[n,'칸 '+n+'px']),largeHeight)}
         </select>
         ${btn('pnDetails','하단 음표 편집 도구','','세부 편집')}
        </div>
        <select aria-label="가상 악기" id="pnVoice">${options(M.patches.map((v,i)=>[i,v]),0)}</select>
        <div class="pnGroup pnOnly">${btn('pnPen','그리기와 이동','pencil')+btn('pnSelect','영역 선택','','선택')+btn('pnHand','화면 이동','hand')}</div>
        <div class="pnGroup">${btn('pnUndo','실행 취소','undo')+btn('pnRedo','다시 실행','redo')+btn('pnDup','선택 음표 복제','copy')+btn('pnDel','선택 음표 삭제','del')}</div>
        ${btn('pnAll','모든 음표 선택','','전체')}
        <div class="pnGroup qPanel">${btn('pnQuant','퀀타이즈 · 선택한 음표 또는 전체 정렬 (Q)','','퀀타이즈')}
        <select aria-label="격자 간격" id="pnSnap">${options([[1,'1/4'],[.5,'1/8'],[1/3,'1/8 셋잇단'],[.25,'1/16'],[.125,'1/32'],[0,'자유']],step)}</select>
        ${btn('pnQMode','퀀타이즈 설정','','100% ▾')}</div>
        <i class="push"></i>${btn('pnListen','실물 MIDI 건반 입력','midi','건반 입력')}
        <div class="pnGroup">${btn('pnOut','가로 축소','minus')+btn('pnFit','음표 위치 맞춤','','맞춤')+btn('pnIn','가로 확대','plus')}</div>
      </div>
      <div id="pnBoard" aria-label="피아노 롤 편집 영역" tabindex="0">
        <div id="pnCanvas">
          <div class="pnCorner">PIANO</div><div id="pnRuler"></div>
          <div id="pnKeys"></div><div id="pnGrid"><div id="pnNotes"></div><div id="pnBox" hidden></div></div>
          <div id="pnLine"><i></i></div>
        </div>
      </div>
      <div id="pnDynamics"><label>VEL</label><div id="pnVClip"><div id="pnVelocity"></div></div></div>
      <div class="pnBottom">
       <b id="pnStatus"></b><label>세기 <input aria-label="음표 세기" type="range" id="pnLoud" min="1" max="127"><output id="pnV"></output></label>
       <div class="pnGroup">${btn('pnLower','반음 내리기','','−1')+btn('pnRaise','반음 올리기','', '+1')+btn('pn12dn','옥타브 내리기','','−12')+btn('pn12up','옥타브 올리기','','+12')}</div>
       <i class="push"></i><span class="pnHint">건반 A–K · 옥타브 Z/X</span>${btn('pnHelp','피아노 롤 사용법','help')}
      </div>
      <input type="file" hidden id="pnImport" accept=".mid,.midi,audio/midi"><input type="file" hidden id="pnAudio" accept="audio/*,.wav,.mp3,.m4a,.flac">`;
    root.append(host);
    sheet=createScoreEditor(host,{
      get p(){return p},get sel(){return sel},get state(){return state},get busy(){return !editable()},
      select(ids){sel=new Set(ids);status()},change,remove,sound,jump,play,stop,
      refresh(){paint();if(!sheet.visible)center()},
      load(score){stop();ctx.whole=false;reset(score,true);sheet.show(true)},
      append(score){
         const from=total(),first=p.notes.length;
         const combined=M.appendScore(p,score);
         if(!change(()=>{p=combined;sel=new Set(score.notes.map((_,i)=>first+i))}))return false;
         jump(from);sheet.center();return true
      },
      confirm:()=>replace(),status,exportMidi
    });
    board=q('#pnBoard');display=q('#pnCanvas');grid=q('#pnGrid');parts=q('#pnNotes');keys=q('#pnKeys');head=q('#pnRuler');vel=q('#pnVelocity');seekLine=q('#pnLine');
    const on=(id,fn)=>q('#pn'+id).onclick=fn;
    MasterTransport.bind(q('.mainTransport'));
    on('Full',()=>setFull(!full));
    on('Details',()=>setFull(full,!details));
    q('#pnHeight').onchange=e=>{largeHeight=+e.target.value;setFull(true,details)};
    on('Back',back);on('Apply',apply);on('Play',play);on('Stop',stop);on('Home',()=>jump(0));on('Rec',record);
    on('Loop',()=>{loop=!loop;publish();status()});on('Metro',()=>{click=!click;publish();status()});
    on('File',()=>menu());on('Help',help);
    on('Listen',()=>{
      if(!listen&&(!midiAccess||![...midiAccess.inputs.values()].some(port=>port.state==='connected'))){openMidi();toast('MIDI 연결 후 건반 입력을 한 번 더 켜세요.');return}
      listen=!listen;releaseAll();status()
    });
    on('Undo',()=>restore(false));on('Redo',()=>restore(true));
    on('In',()=>zoom(1.35));on('Out',()=>zoom(1/1.35));on('Fit',()=>{scale=1;paint();center()});
    on('Dup',duplicate);on('Del',remove);on('Quant',quantize);on('QMode',quantizeOptions);on('All',all);
    for(const [key,n] of [['Lower',-1],['Raise',1],['12dn',-12],['12up',12]])on(key,()=>transpose(n));
    for(const key of ['Pen','Select','Hand'])on(key,()=>{tool=key.toLowerCase();status()});
    q('#pnSnap').onchange=e=>{step=+e.target.value;paint()};
    q('#pnVoice').onchange=e=>change(()=>{
       const next=+e.target.value;
       if(p.patch===5&&next!==5&&p.notes.every(n=>n[4]===9))for(const n of p.notes)n[4]=0;
       p.patch=next
    });
    q('#pnName').onchange=e=>change(()=>{p.name=e.target.value.trim()||'MIDI'});
    q('#pnTempo').onchange=e=>change(()=>{p.bpm=clamp(+e.target.value,40,240)});
    q('#pnBars').onchange=e=>change(()=>{
       const bars=clamp(Math.round(+e.target.value),1,128);if(p.notes.some(n=>end(n)>bars*M.bar(p)+1e-7))throw Error('마지막 음표를 먼저 앞쪽으로 옮기세요.');p.bars=bars
    });
    q('#pnLoud').oninput=e=>txt(q('#pnV'),e.target.value);
    q('#pnLoud').onchange=e=>change(()=>{for(const n of selection())n[3]=+e.target.value});
    q('#pnImport').onchange=e=>{const f=e.target.files[0];if(f)loadMidi(f)};
    q('#pnAudio').onchange=e=>{const f=e.target.files[0];if(f)analyze(f)};
    keys.innerHTML=Array.from({length:rows},(_,j)=>{
       const n=127-j,black=noteNames[n%12].includes('♯');
       return `<button data-key="${n}" aria-label="${M.pitch(n)}" class="${black?'black':''}">${n%12===0?M.pitch(n):''}</button>`
    }).join('');
    for(const b of qa('[data-key]'))gesture(b,e=>{
      const id='touch'+e.pointerId,n=+b.dataset.key;down(id,n,96);return {end:()=>up(id)}
    });
    board.onscroll=()=>{vel.style.transform='translateX('+(-board.scrollLeft)+'px)'};
    board.addEventListener('wheel',()=>lastTouch=performance.now(),{passive:true});
    gesture(head,e=>{const go=v=>jump(snap((v.clientX-head.getBoundingClientRect().left)/bw));go(e);return {move:go}});
    gesture(grid,gridDown);gesture(vel,velocityDown);
    new ResizeObserver(()=>{if(opened&&board.clientWidth&&board.clientWidth!==board._w)paint()}).observe(board)
 }
 function status(){
   if(!host||!opened)return;
   sheet?.sync();
   q('#pnPlay').innerHTML=icon(state.play?'pause':'play');
   q('#pnPlay').setAttribute('aria-label',state.play?'피아노 롤 일시정지':'피아노 롤 재생');
   for(const [id,x] of Object.entries({Loop:loop,Metro:click,Rec:arm,Listen:listen,Pen:tool==='pen',Select:tool==='select',Hand:tool==='hand'}))marked(q('#pn'+id),x);
   grid.style.cursor=tool==='hand'?'grab':tool==='select'?'crosshair':'cell';
   for(const k of ['Dup','Del','Lower','Raise','12dn','12up','Loud'])q('#pn'+k).disabled=!sel.size||arm;
   q('#pnUndo').disabled=!undo.length||arm;q('#pnRedo').disabled=!redo.length||arm;
   for(const k of ['Bars','Tempo','Voice','Name','File','Loop','Metro','Apply','Back','Home','Quant'])q('#pn'+k).disabled=arm||!!job;
   q('#pnQuant').disabled=!step||!editable()||!p.notes.length;
   q('#pnQMode').disabled=q('#pnSnap').disabled=!editable();
   txt(q('#pnQMode span'),(qPart==='both'?'':qLabels[qPart]+' ')+qAmount+'% ▾');
   q('#pnQMode').title='퀀타이즈 설정 · '+qLabels[qPart]+' · '+qAmount+'%';
   const actionName=ctx.whole?'리전에 적용':ctx.row!=null?'트랙에 적용':'새 MIDI 트랙';
   q('#pnApply span').textContent=actionName;q('#pnApply').setAttribute('aria-label',actionName);q('#pnApply').title=actionName;
   const n=p.notes[sel.values().next().value];q('#pnLoud').value=n?.[3]||92;txt(q('#pnV'),n?.[3]||'—');
   txt(q('#pnStatus'),sel.size===1&&n?M.pitch(n[2])+' · '+(+n[1].toFixed(3))+'박':sel.size?sel.size+'음 선택':p.notes.length+'음'+(dirty?' •':''))
 }
 function paint(){
    if(!opened||!p||!host.clientWidth)return;
    if(sheet.visible){
       q('#pnVoice').value=p.patch;q('#pnTempo').value=p.bpm;q('#pnBars').value=p.bars;q('#pnName').value=p.name;
       sheet.draw();status();frame();return
    }
    if(!board.clientWidth)return;
    board._w=board.clientWidth;bw=clamp((board.clientWidth-67)/Math.min(total(),16)*scale,9,255);
    display.style.setProperty('--bar',bw*M.bar(p)+'px');display.style.setProperty('--beat',bw+'px');display.style.setProperty('--sub',bw*(step||.25)+'px');
    display.style.setProperty('--pw',bw*total()+'px');display.style.setProperty('--rh',rh+'px');
    display.style.setProperty('--tint',tints[p.patch]);
    head.innerHTML=Array.from({length:p.bars},(_,i)=>`<b style="left:${M.bar(p)*i*bw}px">${i+1}</b>`).join('');
    q('#pnVoice').value=p.patch;q('#pnTempo').value=p.bpm;q('#pnBars').value=p.bars;q('#pnName').value=p.name;
    q('#pnVClip').style.marginRight=(board.offsetWidth-board.clientWidth)+'px';
    vel.style.width=bw*total()+'px';vel.style.transform='translateX('+(-board.scrollLeft)+'px)';
    notes();frame();
 }
 function notes(){
   if(sheet.visible){sheet.selection();status();return}
   const cells=[],bars=[];
   for(const [i,n] of p.notes.entries()){
     const x=n[0]*bw,w=Math.max(5,n[1]*bw-1),selected=sel.has(i)?' picked':'';
     cells.push(`<div data-pn="${i}" class="pnNote${selected}" style="left:${x}px;top:${(127-n[2])*rh+1}px;width:${w}px;--strength:${.42+n[3]/220}" title="${M.pitch(n[2])} · ${n[3]}">${w>36?M.pitch(n[2]):''}<i></i></div>`);
     bars.push(`<i data-v="${i}" class="${selected}" style="left:${x}px;height:${n[3]/127*95}%" title="${n[3]}"></i>`)
   }
   parts.innerHTML=cells.join('');vel.innerHTML=bars.join('');status()
 }
 function center(){
    if(sheet.visible){sheet.center();return}
    const mean=p.notes.length?p.notes.reduce((n,a)=>n+a[2],0)/p.notes.length:65;
    board.scrollTop=Math.max(0,(127-mean)*rh-(board.clientHeight-34)/2);
    board.scrollLeft=p.notes.length?Math.max(0,bw*(Math.min(...p.notes.map(n=>n[0]))-.75)):0;
 }
 function zoom(f){const x=(board.scrollLeft+(board.clientWidth-64)*.5)/bw;scale=clamp(scale*f,.15,12);paint();board.scrollLeft=x*bw-(board.clientWidth-64)*.5}
 function setFull(next,extra=false){
    if(!opened)return;
    const visible=!!board.clientHeight;
    const before=visible?(board.scrollTop+(board.clientHeight-34)/2)/rh:null;
    const beat=visible?(board.scrollLeft+(board.clientWidth-64)/2)/bw:0;
    const scroll=q('#scDesk'),page=q('#scPage');
    const centerY=sheet.visible?(scroll.scrollTop+scroll.clientHeight/2)/Math.max(1,page.offsetWidth):0;
    const centerX=sheet.visible?(scroll.scrollLeft+scroll.clientWidth/2)/Math.max(1,page.offsetWidth):0;
    full=next;details=next&&extra;rh=full?largeHeight:20;
    host.classList.toggle('wideEditor',full);host.classList.toggle('showDetails',details);
    const button=q('#pnFull'),label=full?'전체화면 닫기':'전체화면';
    button.innerHTML=icon(full?'shrink':'expand')+'<span>'+label+'</span>';
    button.title=label;button.setAttribute('aria-label',full?label:'편집기 전체화면');
    marked(button,full);marked(q('#pnDetails'),details);
    paint();
    if(visible){
      board.scrollTop=before*rh-(board.clientHeight-34)/2;
      board.scrollLeft=beat*bw-(board.clientWidth-64)/2
    }else if(sheet.visible){
      scroll.scrollTop=centerY*page.offsetWidth-scroll.clientHeight/2;
      scroll.scrollLeft=centerX*page.offsetWidth-scroll.clientWidth/2
    }
    q('.pnTransport').scrollLeft=0
 }
 function resize(){if(opened)paint()}

 function gridDown(e){
   if(!editable()||grid._drag)return;
   const nEl=e.target.closest('[data-pn]'),origin=grid.getBoundingClientRect(),x=e.clientX,y=e.clientY;
   if(tool==='hand'){
      const left=board.scrollLeft,top=board.scrollTop;
      return {move:v=>{lastTouch=performance.now();board.scrollLeft=left+x-v.clientX;board.scrollTop=top+y-v.clientY}}
   }
   const start=clamp((x-origin.left)/bw,0,total()),pitch=clamp(127-Math.floor((y-origin.top)/rh),0,127);
   const tick=step||1/32;
   if(tool==='select'&&!nEl){
     const box=q('#pnBox'),prev=e.shiftKey?new Set(sel):new Set();
     const plot=v=>{
       const a=Math.min(v.clientX,x)-origin.left,b=Math.min(v.clientY,y)-origin.top,w=Math.abs(v.clientX-x),h=Math.abs(v.clientY-y);
       box.hidden=false;box.style.cssText=`left:${a}px;top:${b}px;width:${w}px;height:${h}px`;
       sel=new Set(prev);p.notes.forEach((n,i)=>{
         const top=(127-n[2])*rh;
         if(end(n)*bw>=a&&n[0]*bw<=a+w&&top+rh>=b&&top<=b+h)sel.add(i)
       });
       qa('[data-pn]').forEach(b=>b.classList.toggle('picked',sel.has(+b.dataset.pn)))
     };
     plot(e);return {move:plot,end:()=>{box.hidden=true;notes()}}
   }
   const before=clone(p);let id,modified=false,edge=!nEl||e.target.tagName==='I';
   if(nEl){
     id=+nEl.dataset.pn;
     if(e.shiftKey||tool==='select'&&!edge){
        if(sel.has(id))sel.delete(id);else sel.add(id);notes();return
     }
     if(!sel.has(id))sel=new Set([id]);
     const n=p.notes[id];sound(n[2],n[3],.22,n[4])
   }else{
     if(p.notes.length>=8192){toast('음표 한도에 도달했습니다.');return}
     const at=clamp(step?Math.floor(start/step)*step:snap(start),0,total()-tick);
     id=p.notes.length;p.notes.push([at,tick,pitch,96,p.patch===5?9:0]);sel=new Set([id]);modified=true;sound(pitch)
   }
   notes();
   const data=[...sel].map(i=>[i,p.notes[i].slice(),parts.children[i],vel.children[i]]);
   const src=p.notes[id].slice(),min=Math.min(...data.map(d=>d[1][0])),max=Math.max(...data.map(d=>end(d[1])));
   const lo=Math.min(...data.map(d=>d[1][2])),hi=Math.max(...data.map(d=>d[1][2]));
   let previousPitch=src[2];
   const move=v=>{
      if(Math.abs(v.clientX-x)+Math.abs(v.clientY-y)<4&&!modified)return;
      const dx=(v.clientX-x)/bw,dp=clamp(Math.round((y-v.clientY)/rh),-lo,127-hi);
      const delta=clamp(v.altKey?dx:snap(dx),-min,total()-max);
      for(const [i,n,cell,b] of data){
        const cur=p.notes[i];
        if(edge){
           const d=nEl?n[1]+dx:(v.clientX-origin.left)/bw-n[0];
           cur[1]=clamp(v.altKey?d:snap(d),Math.min(step||1/96,total()-n[0]),total()-n[0]);
           cell.style.width=Math.max(5,cur[1]*bw-1)+'px'
        }else{
           cur[0]=n[0]+delta;cur[2]=n[2]+dp;cell.style.left=b.style.left=cur[0]*bw+'px';cell.style.top=(127-cur[2])*rh+1+'px';
        }
      }
      const n=p.notes[id];if(n[2]!==previousPitch){sound(n[2],n[3],.1,n[4]);previousPitch=n[2]}
      modified=true;txt(q('#pnStatus'),M.pitch(n[2])+' · '+(+n[1].toFixed(3))+'박')
   };
   return {move,end:v=>{
     if(!modified)return;
     if(v?.type!=='pointerup'){p=before;sel.clear();notes();return}
     try{M.check(p);remember(before)}catch(e){p=before;sel.clear();paint();toast(e.message)}
   }}
 }
 function velocityDown(e){
   if(!editable())return;
   const el=e.target.closest('[data-v]'),r=vel.getBoundingClientRect(),u=(e.clientX-r.left)/bw;
   let idx=el?+el.dataset.v:p.notes.findIndex(n=>Math.abs(n[0]-u)*bw<9);
   if(idx<0)return;
   const prior=clone(p);if(!sel.has(idx))sel=new Set([idx]);
   const move=v=>{
      const x=clamp(Math.round(127*(r.bottom-v.clientY)/r.height),1,127);
      for(const i of sel){p.notes[i][3]=x;vel.children[i].style.height=(x/127*95)+'%'}
      q('#pnLoud').value=x;txt(q('#pnV'),x)
   };
   move(e);return {move,end:v=>{if(v?.type==='pointerup')remember(prior);else{p=prior;notes()}}}
 }
 function all(){sel=new Set(p.notes.map((_,i)=>i));notes()}
 function remove(){if(sel.size)change(()=>{p.notes=p.notes.filter((_,i)=>!sel.has(i));sel.clear()})}
 function transpose(d){if(sel.size)change(()=>{for(const n of selection())n[2]=clamp(n[2]+d,0,127);const n=selection()[0];sound(n[2],n[3],.25,n[4])})}
 function quantizeOptions(){
    if(!editable())return;
    modal('퀀타이즈 설정',`<div class="scForm">
       <label>정렬 대상<select id="qPart">${options(Object.entries(qLabels),qPart)}</select></label>
       <label>강도 <output id="qValue">${qAmount}%</output><input type="range" id="qStrength" min="1" max="100" step="1" value="${qAmount}"></label>
       <button id="qStore" class="soft ok">설정 적용</button></div>
       <p>연주의 느낌을 남기려면 ‘시작만’과 50~80%를 써 보세요. 100%는 가장 가까운 격자에 맞춥니다. 설정 후 퀀타이즈 또는 Q로 음표를 바꿉니다.</p>
       <p>선택한 음표가 없으면 전체에 적용합니다. 자유 격자에서는 꺼집니다. 악보 표시 단위는 악보 설정에서 따로 지정합니다.</p>`);
    $('#qStrength').oninput=e=>txt($('#qValue'),e.target.value+'%');
    $('#qStore').onclick=()=>{qAmount=+$('#qStrength').value;qPart=$('#qPart').value;dialog.close();status()}
 }
 function quantize(){
   if(!editable())return;
   if(!step){toast('퀀타이즈하려면 자유 대신 격자 간격을 고르세요.');return}
   if(!p.notes.length)return;
   const next=clone(p),count=M.quantize(next,sel,step,qPart,qAmount);
   if(!count){toast('이미 선택한 격자에 맞아 있습니다.');return}
   if(step===.125)next.resolution=32;
   else if(step===.25&&next.resolution===8)next.resolution=16;
   const prior=p;p=next;remember(prior);
   toast((sel.size?'선택 ':'전체 ')+count+'음 수정 · '+qLabels[qPart]+' · '+qAmount+'%')
 }
 function paste(items,at){
   if(!items.length)return;
   change(()=>{
      const d=at-Math.min(...items.map(n=>n[0]));
      sel.clear();
      for(const x of items){const n=x.slice();n[0]+=d;sel.add(p.notes.length);p.notes.push(n)}
      p.bars=Math.max(p.bars,Math.ceil((Math.max(...items.map(end))+d-1e-8)/M.bar(p)))
   })
 }
 function duplicate(){if(sel.size)paste(selection(),Math.max(...selection().map(end)))}
 function reset(score,edited=false){
   M.check(score);stop();p=score;undo=[];redo=[];sel.clear();dirty=edited;tool='pen';scale=1;
   publish();paint();center()
 }
 function enter(c,convert,score=false){
    if(!host)build();
    ctx=c;opened=true;root.classList.add('pianoOpen');listen=false;sheet.show(score,false);
    if(c.source?.score)reset(clone(c.source.score));
    else if(!hasDemo&&!convert&&!c.fresh){const demo=M.demo();demo.bpm=c.bpm;reset(demo)}
    else reset(M.empty(c.bpm));
    hasDemo=true;
    if(convert)menu();else if(c.trimmed)toast('원본 MIDI를 편집합니다. 적용할 때 리전의 시작점과 재생 구간은 유지됩니다.')
 }
 function back(){
    if(!editable())return;
    if(dirty&&!confirm('적용하지 않은 음표 변경을 버리고 멀티트랙으로 돌아갈까요?'))return;
    if(full)setFull(false);stop();opened=dirty=listen=false;root.classList.remove('pianoOpen');Arrange.fit()
 }
 const replace=()=>!dirty||confirm('편집한 음표를 새 내용으로 바꿀까요?');
 function help(){
   modal('피아노 롤 사용법',`<h3>전체화면</h3><p>왼쪽 위 전체화면은 편집기를 창 높이만큼 넓힙니다. 피아노 롤의 칸 높이를 바꾸거나 세부 편집으로 하단 도구를 켤 수 있습니다. 악보는 아래쪽 ＋와 −로 확대·축소합니다. 전체화면 닫기 또는 Esc로 돌아옵니다.</p><h3>그리기와 이동</h3><p>연필을 켜고 빈 곳을 눌러 음표를 추가하세요. 누른 채 오른쪽으로 끌면 길어집니다. 가운데를 끌어 옮기고 오른쪽 끝을 끌어 길이를 바꿉니다. 위쪽 숫자를 누르면 재생 위치가 바뀝니다.</p>
   <h3>여러 음표 편집</h3><p>선택 도구로 범위를 긋거나 음표를 하나씩 선택한 뒤 연필로 돌아오세요. 아래 VEL 막대나 세기 슬라이더로 강약을 바꿉니다. 퀀타이즈는 선택한 음표의 시작과 길이를 현재 격자에 맞춥니다. 선택이 없으면 전체가 대상입니다. 옆의 % 버튼으로 정렬 대상과 강도를 조절합니다.</p>
   <h3>악보 편집</h3><p>피아노 롤과 악보는 같은 MIDI를 편집합니다. 악보에서 입력을 고르고 오선의 선이나 칸을 누르세요. 선택한 음표의 음가·임시표는 적용 버튼으로 반영합니다. 퀀타이즈(Q)는 소리도 바꾸며 악보 설정의 표시 단위는 연주를 유지합니다.</p><h3>연주 녹음</h3><p>●을 누르고 왼쪽 건반, 컴퓨터 A~K 키 또는 연결한 MIDI 건반으로 연주합니다. Z/X로 입력 옥타브를 조절합니다. 실물 건반은 상단 MIDI에서 연결하고 건반 입력을 켜세요. 녹음 중은 마지막 마디에서 자동 정지합니다.</p>
   <h3>저장</h3><p>트랙에 적용하면 음표와 렌더링한 소리가 함께 들어갑니다. 다시 열려면 해당 클립의 MIDI 편집을 누릅니다. 멀티트랙에서 프로젝트를 저장하세요. 외부 프로그램으로 옮기려면 MIDI 파일 메뉴에서 .mid를 저장합니다.</p>`)
 }
 function menu(){
   if(!editable())return;
   const live=Live.session(),sources=live.cells.map((c,i)=>[i,c]).filter(([,c])=>c?.notes);
   modal('MIDI 파일과 오디오 변환',`<div class="row"><button class="soft" id="newNotes">새 MIDI</button><button class="soft" id="demoNotes">데모</button>
     <button class="soft" id="readNotes">.mid 열기</button><button class="soft ok" id="writeNotes">.mid 저장</button></div>
     <p>표준 MIDI 0·1의 음표, 채널, 세기와 첫 템포를 읽어 하나의 롤로 편집합니다. 첫 박자표와 조표를 반영하며 채널 10은 드럼입니다. 저장은 형식 0입니다.</p>
     ${sources.length?`<div class="inputLine"><label>라이브 루프의 MIDI 셀<select id="cellNotes">${options(sources.map(([i,c])=>[i,live.rows[i>>3].name+' · '+c.name]),-1)}</select></label><button class="soft" id="readCell">셀 열기</button></div>`:''}
     <h3>오디오 → MIDI</h3>
     <div class="inputLine"><label>분석 방식<select id="pnMethod"><option value="0">단선율 · 보컬 / 베이스 / 독주</option><option value="1">리듬 · 타격 시점과 드럼 추정</option></select></label>
       <label>감도<input type="range" min="0" max="1" step=".05" value=".55" id="pnSense"></label></div>
     <p>깨끗한 단일 악기나 AI로 분리한 파트가 적합합니다. 여러 악기가 섞인 음악의 화음은 인식하지 못합니다. 최대 90초, 현재 템포의 128마디까지 분석합니다.</p>
     <div class="row"><button class="soft" id="anFile">음원 파일 선택</button>
       ${ctx.source&&!ctx.source.score?`<button class="soft ok" id="anClip">선택 클립 변환</button>`:''}</div>
     ${ctx.source&&!ctx.source.score?`<p>선택한 원본 구간 · ${sanitize(ctx.clip.name)}<br>클립 속도와 방향을 반영합니다. 변환 후 새 트랙에 추가합니다.</p>`:''}
     <p class="warn" id="pnError"></p>`);
   const on=(id,fn)=>{const b=$('#'+id);if(b)b.onclick=fn};
   const pick=id=>{const el=q('#'+id);el.value='';el.click()};
   on('newNotes',()=>{if(replace()){ctx.whole=false;reset(M.empty(p.bpm));dialog.close()}});
   on('demoNotes',()=>{if(replace()){ctx.whole=false;reset(M.demo());dialog.close()}});
   on('readNotes',()=>pick('pnImport'));on('anFile',()=>pick('pnAudio'));
   on('anClip',()=>analyze(null));on('writeNotes',exportMidi);
   on('readCell',()=>{
     if(!replace())return;
     const c=live.cells[+$('#cellNotes').value],s=M.empty(clamp(live.bpm,40,240));
     s.name=c.name;s.bars=Math.max(1,Math.ceil(c.beats/4));s.patch=[0,1,0,3,4][c.voice]||0;
     s.notes=c.notes.filter(n=>n[0]<c.beats).map(([x,len,n,v])=>[x,Math.min(len,c.beats-x),clamp(Math.round(n+c.transpose),0,127),clamp(Math.round(v*127),1,127),0]);
     ctx.whole=false;reset(s,true);dialog.close()
   })
 }
 function exportMidi(){
   try{
     const blob=new Blob([M.encode(p)],{type:'audio/midi'}),url=URL.createObjectURL(blob),doc=host.ownerDocument,a=doc.createElement('a');
     a.download=(p.name||'DJ Studio').replace(/[\\/:*?"<>|]/g,'_')+'.mid';a.href=url;doc.body.append(a);a.click();a.remove();
     setTimeout(()=>URL.revokeObjectURL(url),60000);toast('MIDI 파일 저장 요청 완료')
   }catch(e){error(e)}
 }
 function error(e){const el=$('#pnError');if(dialog.open&&el)txt(el,e.message);else toast(e.message)}
 async function loadMidi(file){
    try{
      if(!replace())return;
      if(file.size>8388608)throw Error('8 MiB 이하의 MIDI 파일을 사용하세요.');
      const {score,simplified}=M.parse(await file.arrayBuffer(),file.name);
      if(!opened)return;ctx.whole=false;reset(score,true);dialog.close();
      toast(simplified?'트랙을 합쳐 첫 템포와 지원하는 첫 박자표로 열었습니다.':'MIDI 파일을 열었습니다.')
    }catch(e){error(e)}
 }

 function run(task,title,complete){
   if(job)return;
   const url=blobURL(SongDSP.toString()+'\n'+PianoSynth.toString()+'\n('+midiAudioWorker.toString()+')()');
   modal(title,'<p id="pnWork">처리 중…</p><button id="pnCancel" class="soft">취소</button>');
   const indicator=$('#pnWork');
   function cancel(){
      if(!job)return;
      job.terminate();job=null;URL.revokeObjectURL(url);dialog.removeEventListener('close',cancel);status()
   }
   try{
     job=new Worker(url);status();
     const fail=e=>{cancel();txt(indicator,e.message||'처리할 수 없습니다. 길이와 메모리를 확인하세요.');txt($('#pnCancel'),'닫기')};
     $('#pnCancel').onclick=()=>{cancel();dialog.close()};
     dialog.addEventListener('close',cancel);
     job.onerror=fail;
     job.onmessage=({data})=>{
       if(data.progress!=null){txt(indicator,Math.round(data.progress*100)+'%');return}
       if(data.error){fail(Error(data.error));return}
       cancel();try{complete(data);if(dialog.open)dialog.close()}catch(e){fail(e)}
     };
     job.postMessage(task,task.source?[task.source.buffer]:[])
   }catch(e){cancel();URL.revokeObjectURL(url);dialog.close();error(e)}
 }
 async function analyze(file){
    if(!replace()||job)return;
    const drums=+$('#pnMethod').value===1,sensitivity=+$('#pnSense').value,guard=$('#pnError'),bpm=p.bpm;
    try{
      let pcm,sr,name;const maxSeconds=Math.min(90,128*240/bpm);
      if(!file){
        const {source:m,clip:c}=ctx;
        if(!m||c.len>maxSeconds)throw Error('클립을 먼저 '+Math.floor(maxSeconds)+'초 이내로 잘라 주세요.');
        sr=m.sr;name=c.name;const len=Math.floor(c.len*sr);pcm=new Int16Array(len*2);
        for(let j=0;j<len;j++){
          const pos=Math.min(m.pcm.length/2-1,Math.floor(c.off*sr+(c.rev?len-1-j:j)*c.rate));
          pcm[2*j]=m.pcm[2*pos];pcm[2*j+1]=m.pcm[2*pos+1]
        }
      }else{
        if(file.size>64*1024**2)throw Error('64 MiB 이하의 파일을 사용하세요.');
        txt(guard,'음원 읽는 중…');await wake();const b=await audio.decodeAudioData(await file.arrayBuffer());
        if(!guard.isConnected||!dialog.open||!opened)return;
        if(b.duration>maxSeconds)throw Error('이 템포에서는 '+Math.floor(maxSeconds)+'초 이하의 구간을 사용하세요.');
        const l=b.getChannelData(0),r=b.numberOfChannels>1?b.getChannelData(1):l;
        sr=b.sampleRate;name=file.name;pcm=new Int16Array(b.length*2);
        for(let i=0;i<b.length;i++){pcm[2*i]=clamp(l[i]*32767,-32768,32767);pcm[2*i+1]=clamp(r[i]*32767,-32768,32767)}
      }
      stop();
      run({source:pcm,sr,bpm,drums,sensitivity},'오디오 → MIDI',({notes})=>{
         if(!notes.length)throw Error('뚜렷한 음표를 찾지 못했습니다. 단일 악기 구간이나 리듬 모드를 사용하세요.');
         const score=M.empty(bpm);score.name=name.slice(0,56)+' MIDI';score.patch=drums?5:0;
         score.notes=notes;score.bars=Math.max(1,Math.ceil(Math.max(...notes.map(end))/4-1e-7));
         M.check(score);ctx.whole=false;if(!file)ctx.at=ctx.clip.t;
         reset(score,true);toast(notes.length+'음 추정 · 들어 보고 격자와 음높이를 조정하세요.')
      })
    }catch(e){error(e)}
 }
 function apply(){
   if(!editable())return;
   if(!p.notes.length){toast('음표를 하나 이상 입력하세요.');return}
   const duration=total()*60/p.bpm,at=ctx.whole?ctx.clip.t:ctx.at;
   if((!ctx.whole||!ctx.trimmed)&&at+duration>600.000001){toast('타임라인 10분 안에 들어가도록 마디 수를 줄이세요.');return}
   stop();run({score:p},'MIDI와 연주 음원 준비',({pcm,sr})=>{
     const m=SongTools.media(p.name,pcm,sr);m.score=clone(p);
     let replaced=!!ctx.whole;
     try{Arrange.applyScore(m,ctx.whole,ctx.clip?.id,at,ctx.row)}
     catch(e){if((!ctx.whole&&ctx.row==null)||!confirm(e.message+' 새 트랙에 추가할까요?'))throw e;replaced=false;Arrange.applyScore(m,false,null,at)}
     dirty=false;back();toast(replaced?'MIDI 리전에 변경 사항을 적용했습니다.':'멀티트랙에 추가했습니다. MIDI 편집으로 다시 열 수 있습니다.')
   })
 }
 function keyUp(e){if(pressed.has(e.code)){up('pc'+e.code);pressed.delete(e.code)}}
 function keyboard(e){
   if(full&&e.code==='Escape'&&!dialog.open){e.preventDefault();setFull(false);return true}
   if(e.target.closest('input:not([type=range]),textarea')||e.target.closest('select')&&e.code!=='KeyQ')return true;
   if(e.target.closest('input[type=range]')&&/^(Arrow|Page|Home|End)/.test(e.code))return true;
   if(sheet?.visible&&sheet.key(e))return true;
   const code=e.code,idx=letters.indexOf(code),mod=e.ctrlKey||e.metaKey;
   let fn=null;
   if(mod){
      if(code==='KeyZ')fn=()=>restore(e.shiftKey);
      if(code==='KeyY')fn=()=>restore(true);
      if(code==='KeyA')fn=all;
      if(code==='KeyD')fn=duplicate;
      if(code==='KeyC')fn=()=>{clipboard=clone(selection());toast(clipboard.length+'음 복사')};
      if(code==='KeyV')fn=()=>paste(clipboard,snap(Math.max(0,state.beat)));
      if(code==='KeyS')fn=exportMidi;
      if(!fn)return true
   }else if(idx>=0)fn=()=>{pressed.set(code,true);down('pc'+code,octave+idx,98)};
   else if(code==='KeyX'||code==='KeyZ')fn=()=>{octave=clamp(octave+(code==='KeyX'?12:-12),12,108);toast('A 키 · '+M.pitch(octave))};
   else if(code==='Space')fn=play;
   else if(code==='Home')fn=()=>jump(0);
   else if(code==='Delete'||code==='Backspace')fn=remove;
   else if(code==='ArrowUp'||code==='ArrowDown')fn=()=>transpose((code==='ArrowUp'?1:-1)*(e.shiftKey?12:1));
   else if(code==='Escape')fn=back;
   else if(code==='KeyQ')fn=quantize;
   else if(code==='KeyR')fn=record;
   if(fn){e.preventDefault();if(!e.repeat)fn()}
   return true
 }
 window.addEventListener('blur',releaseKeys);
 function saved(){
   if(!opened)return null;
   const {clip,source,...fields}=ctx;
   return {fields,id:clip?.id||'',score:clone(p),sheet:sheet.visible,dirty,full,step,click,loop,qPart,qAmount}
 }
 function closeProject(){
   hasDemo=true;releaseAll();clipboard=[];
   if(!opened)return;
   if(full)setFull(false);stop();opened=dirty=listen=false;root.classList.remove('pianoOpen')
 }
 function restoreProject(x){
   if(!x)return;
   step=x.step;click=!!x.click;loop=!!x.loop;qPart=x.qPart;qAmount=x.qAmount;
   enter({...x.fields,...Arrange.findClip(x.id)},false,x.sheet);
   reset(x.score,!!x.dirty);if(x.full)setFull(true)
 }
 return {saved,closeProject,restoreProject,get busy(){return !!(arm||job)},get open(){return opened},get dirty(){return dirty||arm},enter,frame,resize,hidden,keyboard,keyUp,receive,midi,stop,releaseAll,releaseKeys}
})();

