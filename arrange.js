'use strict';
const Arrange=(()=>{
 const T=SongTools,root=$('#arrange'),colors=['#38debd','#66adff','#9d91ff','#ef8add','#ff9a5e','#f6c95c','#8cde78','#62cbe8'];
 const q=s=>$(s,root),qa=s=>$$(s,root);
 const esc=sanitize;
 const fmtSec=x=>{const n=Math.round(x*100);return String(Math.floor(n/6000)).padStart(2,'0')+':'+(n%6000/100).toFixed(2).padStart(5,'0')};
 const fmtLen=n=>+(n.toFixed(4));
 const el=(id,label,pic='',caption='',extra='')=>`<button type="button" id="${id}" aria-label="${caption||label}" title="${caption||label}" ${extra}>${pic?icon(pic):''}${label?`<span>${label}</span>`:''}</button>`;
 const opts=(pairs,value)=>pairs.map(([k,n])=>`<option value="${k}" ${value===k?'selected':''}>${esc(n)}</option>`).join('');
 const on=(id,fn)=>$('#'+id).onclick=fn;
 const bind=(id,fn)=>$('#'+id).onchange=fn;
 const seq=n=>Array.from({length:n},(_,i)=>i);
 const post=(op,value)=>msg({kind:'song',op,value});
 let p,bank=new Map(),sent=new Set(),undo=[],redo=[],activeClip='',activeRow=0,opened=false,dirty=false;
 let state={time:0,levels:[],playing:false},cursor=0,scale=1,pps=60,bars=8,auto=false,slot=0;
 let board,rows,heads,ruler,needle,header,edit,grab=false,playTarget=false,loaded=false,token=0;
 let mic=null,ioBusy=false,exporter=null,follow=true,clipboard=null,hand=false,importAt=0;
 const current=()=>p?.clips.find(x=>x.id===activeClip);
 const kindLabel=k=>({midi:'MIDI',audio:'오디오',frozen:'오디오 고정',mixed:'혼합'})[k]||'오디오';
 const canEdit=c=>c&&p.tracks[c.row].kind!=='frozen'&&!!bank.get(c.src)?.score;
 const canMove=(c,i)=>p.tracks[c.row].kind===p.tracks[i].kind||p.tracks[i].kind===T.mediaKind(bank.get(c.src));
 const beat=()=>60/p.bpm;
 const snap=x=>clamp(p.snap?Math.round(x/(p.snap*beat()))*p.snap*beat():x,0,T.maxTime);
 const error=e=>toast(e.message||'작업을 완료할 수 없습니다.');
 function switchPossible(){
    if(mic||ioBusy){toast(mic?'트랙 녹음을 먼저 종료하세요.':'음원을 처리하고 있습니다.');return false}
    return true
 }
 function send(){
    const used=T.sources(p,bank),added=used.filter(m=>!sent.has(m.id));
    msg({kind:'song',op:'update',project:T.copy(p),added:added.map(({id,pcm,sr})=>({id,pcm,sr}))});
    sent=new Set(used.map(x=>x.id));
 }
 function prune(){
    const ids=new Set([clipboard?.src]);
    for(const song of [p,...undo,...redo])for(const x of song.clips)ids.add(x.src);
    for(const id of bank.keys())if(!ids.has(id))bank.delete(id)
 }
 function remember(prev){
    undo.push(prev);redo=[];if(undo.length>50)undo.shift();
    dirty=true;prune();
    while(T.bytes(bank)>T.maxBytes*1.35&&undo.length){undo.shift();prune()}
 }
 function commit(fn,added=[],sel=true){
    const before=T.copy(p),saveRow=activeRow,saveID=activeClip;
    try{
       for(const m of added)bank.set(m.id,m);
       const chosen=fn(p);TrackBatch.identify(p);
       for(const [i,t] of p.tracks.entries())if(t.kind==='frozen'&&!p.clips.some(c=>c.row===i))t.kind='midi';
       T.check(p,bank);
       if(sel&&chosen?.id){activeRow=chosen.row;activeClip=chosen.id}
       if(!current())activeClip='';
       if(before.tracks.length!==p.tracks.length)releasePickup();
       activeRow=clamp(activeRow,0,p.tracks.length-1);
    }catch(e){p=before;activeRow=saveRow;activeClip=saveID;prune();throw e}
    remember(before);send();paint();return true
 }
 function act(fn){
    if(!switchPossible())return;
    try{return commit(fn)}catch(e){error(e);paint()}
 }
 function rewind(forward=false){
    if(!switchPossible())return;
    const a=forward?redo:undo,b=forward?undo:redo;
    if(!a.length)return;
    b.push(p);p=a.pop();releasePickup();activeRow=clamp(activeRow,0,p.tracks.length-1);
    if(!current())activeClip='';else activeRow=current().row;
    dirty=true;send();paint()
 }
 function seek(t){
    if(mic)return;
    cursor=clamp(t,0,T.maxTime);post('seek',cursor);showTime()
 }
 function play(){
    if(mic){endTake();return}
    if(!p.clips.length&&!p.cycle){toast('음원을 가져오거나 트랙을 녹음하세요.');return}
    wake();playTarget=!playTarget;
    if(playTarget){follow=true;post('play')}else post('pause')
 }
 function stop(){
    if(!p)return;
    if(mic){endTake();return}
    playTarget=false;post('stop');cursor=0;
    if(opened){board.scrollLeft=0;showTime()}
 }
 function receive(s){
    if(!s)return;state=s;
    if(!grab)cursor=s.time;
    playTarget=s.playing
 }
 function reset(next){
    stop();releasePickup();p=next.p;bank=next.bank;T.identify(p,bank);T.check(p,bank);TrackBatch.identify(p);checked.clear();titlePick="";undo=[];redo=[];sent=new Set();dirty=false;auto=false;clipboard=null;
    activeRow=p.clips[0]?.row||0;activeClip=p.clips[0]?.id||'';hand=false;scale=1;cursor=0;follow=true;send();
    if(board){board.scrollLeft=board.scrollTop=0}
    paint()
 }
 function enter(){
    wake();opened=true;Windows.shell('Arrange').classList.add('arranging');
    if(!loaded){build();loaded=true}
    if(!p){
       try{reset(T.demo(true))}catch(e){reset({p:T.empty(),bank:new Map()});error(e)}
    }else paint();
    frame();Piano.resize()
 }
 function close(){
    if(mic)endTake();
    Piano.hidden();opened=false;Windows.shell('Arrange').classList.remove('arranging')
 }
 function build(){
   root.innerHTML=`<div class="songTransport">
    <button id="songMenu" title="멀티트랙만 열기와 저장" aria-label="멀티트랙 파일 메뉴">${icon('folder')}<span><small>MULTITRACK</small><b></b></span>${icon('right')}</button>
    <div class="songKeys">
     ${el('songStart','','begin','처음으로')+el('songPlay','','play','멀티트랙 재생')+el('songStop','','stop','멀티트랙 정지')+el('songMic','트랙 녹음','microphone','마이크로 새 트랙 녹음')}
    </div>
    <div class="songClock"><button id="songPos" title="재생 위치 입력"><b>001.1.1</b><small>00:00.00</small></button><button id="songTempo" title="템포 설정"><b></b><small>BPM</small></button></div>
    <div class="songKeys">${el('songCycle','','loop','구간 반복')+el('songClick','','metro','메트로놈')}</div>
    <i class="push"></i>
    <label id="songOut">${icon('volume')}<input id="songGain" type="range" aria-label="멀티트랙 출력" min="0" max="1.25" step=".01"></label>
    ${el('songWav','내보내기','download','트랙 및 전체 내보내기')}
   </div>
   <div class="songBar">
     <div class="toolGroup">${el('newTrack','트랙','plus','빈 트랙 추가')+el('bring','가져오기','folder')}</div>
     <div class="toolGroup">${el('songUndo','','undo','실행 취소')+el('songRedo','','redo','다시 실행')}</div>
     <div class="toolGroup">${el('cutClip','분할','split')+el('copyClip','복제','copy')+el('loopClip','반복','loop','클립 반복 복제')+el('deleteClip','','del','클립 삭제')}</div>
     ${el('toPiano','피아노 롤','piano','피아노 롤')+el('toScore','악보','notation','악보')+el('drawAuto','자동화','auto','볼륨 자동화')+el('songHand','','hand','손 도구 · 화면 이동')}
     <i class="push"></i>
     <label class="snapLabel">스냅<select id="songSnap" aria-label="편집 스냅">${opts([[0,'자유'],[.25,'¼박'],[.5,'½박'],[1,'1박'],[2,'2박'],[4,'1마디']],1)}</select></label>
     <div class="toolGroup">${el('smaller','','minus','축소')+el('fitSong','맞춤')+el('larger','','plus','확대')}</div>
   </div>
   <div id="songBoard" tabindex="0" aria-label="음악 타임라인">
     <div id="songCanvas"><div id="songCorner"><input type="checkbox" id="checkAllTracks" aria-label="트랙 전체 선택" title="전체 선택·해제"><b>TRACKS</b><button id="groupEdit" hidden>선택 편집</button><span></span></div><div id="songGrip" role="separator" tabindex="0" aria-orientation="vertical" aria-valuemin="168" aria-label="트랙 제목 너비" title="좌우로 끌어 너비 조절 · 두 번 클릭하면 초기화"></div><div id="barRuler"></div>
       <div id="songHeads"></div><div id="songLanes"></div><div id="songNeedle"><i></i></div></div>
   </div>
   <div id="songEdit"></div>
   <input type="file" hidden multiple id="songAudio" accept="audio/*,.mid,.midi,.mp3,.wav,.m4a,.aac,.ogg,.flac,.aif,.aiff">
   <input type="file" hidden id="songPick">`;
   board=q('#songBoard');rows=q('#songLanes');heads=q('#songHeads');header=q('#songCorner');ruler=q('#barRuler');needle=q('#songNeedle');edit=q('#songEdit');
   for(const [id,k] of Object.entries({songPlay:'play',songStop:'stop',songStart:'start',songCycle:'cycle',songClick:'click',songGain:'av16'}))q('#'+id).dataset.map='a.'+k;
   bindTrackPanel();
   on('songMenu',fileMenu);on('songPos',positionMenu);on('songTempo',tempoMenu);
   on('songStart',()=>{seek(0);board.scrollLeft=0;follow=true});on('songStop',stop);on('songPlay',play);
   on('songMic',()=>mic?endTake():micMenu());on('songCycle',()=>act(()=>{p.cycle=!p.cycle}));
   on('songClick',()=>act(()=>{p.click=!p.click}));on('songWav',()=>exportMix(true));
   on('songUndo',()=>rewind());on('songRedo',()=>rewind(true));on('cutClip',splitHere);
   on('copyClip',()=>act(()=>T.copies(p,activeClip)));on('loopClip',repeatMenu);on('deleteClip',erase);
   on('drawAuto',()=>{if(!switchPossible())return;hand=false;auto=!auto;paint()});
   on('songHand',()=>{hand=!hand;follow=false;refreshTools()});
   // Use a separate pan surface to leave clip and envelope gestures intact.
   const panSurface=document.createElement('div');
   panSurface.id='panSurface';rows.after(panSurface);
   gesture(panSurface,e=>{
      const x=board.scrollLeft+e.clientX,y=board.scrollTop+e.clientY;follow=false;
      return {move:v=>{board.scrollLeft=x-v.clientX;board.scrollTop=y-v.clientY}}
   });
   board.addEventListener('pointerdown',()=>{if(root.ownerDocument.activeElement===q('#songSnap'))q('#songSnap').blur()},true);
   on('newTrack',newTrack);
   on('bring',importMenu);on('toPiano',()=>showPiano(false));on('toScore',()=>showPiano(false,true));
   on('smaller',()=>zoom(scale/1.4));on('larger',()=>zoom(scale*1.4));on('fitSong',()=>{scale=1;paint();board.scrollLeft=0});
   bind('songSnap',e=>act(()=>{p.snap=+e.target.value}));
   attachFader(q('#songGain'),v=>p.volume=v);
   bind('songAudio',e=>{if(e.target.files.length)loadFiles([...e.target.files],addMode,importAt)});
   bind('songPick',e=>{if(e.target.files[0])loadProject(e.target.files[0])});
   board.addEventListener('wheel',()=>{follow=false},{passive:true});
   board.addEventListener('touchmove',()=>{if(!grab)follow=false},{passive:true});
   board.ondrop=e=>{
      e.preventDefault();if(!switchPossible())return;
      const files=[...e.dataTransfer.files];if(!files.length)return;
      const lane=e.target.closest('[data-lane-id]');if(lane)select(+lane.dataset.laneId,'');
      seek(timeAt(e));loadFiles(files,lane?'here':'new')
   };
   gesture(ruler,e=>{
      if(!switchPossible())return;
      const first=timeAt(e);seek(first);grab=true;
      let last=first;
      return {move:v=>{last=timeAt(v);if(Math.abs(last-first)>.02)drawCycle(Math.min(first,last),Math.max(first,last),true)},end:v=>{
         grab=false;
         if(v?.type==='pointerup'&&Math.abs(last-first)>.02){
           act(()=>{p.a=Math.min(first,last);p.b=Math.max(first,last);p.cycle=true});seek(p.a)
         }else{seek(first);drawCycle()}
      }}
   });
   let resized=0;
   new ResizeObserver(()=>{
     if(!opened||!p||resized)return;
     resized=requestAnimationFrame(()=>{
       resized=0;
       if(opened&&p&&board.clientWidth&&(board.clientWidth!==board._width||board.clientHeight!==board._height))paint()
     })
   }).observe(board)
 }
 function attachFader(el,setter){
   let before;
   el.oninput=()=>{if(!before)before=T.copy(p);setter(+el.value);send();dirty=true};
   el.onchange=()=>{if(before){remember(before);before=null;refreshTools()}}
 }
 function zoom(next){
    const x=(board.scrollLeft+.5*(board.clientWidth-header.offsetWidth))/pps;
    scale=clamp(next,.45,48);paint();
    board.scrollLeft=x*pps-.5*(board.clientWidth-header.offsetWidth)
 }
 function timeAt(e){return snap((e.clientX-ruler.getBoundingClientRect().left)/pps)}
 const checked=new Set();
 let titlePick='',panelWidth=+storage.get('trackWidth117',0)||0;
 const checkedRows=()=>TrackBatch.indexes(p,checked);
 function paintChecks(){
   const ids=checkedRows(),n=ids.length;
   const all=q('#checkAllTracks');all.checked=n===p.tracks.length;all.indeterminate=!!n&&!all.checked;
   all.setAttribute('aria-checked',all.indeterminate?'mixed':String(all.checked));
   const btn=q('#groupEdit');
   btn.hidden=!n;q('#songCorner b').hidden=!!n;
   txt(btn,'선택 편집 '+n);txt(q('#songCorner span'),p.tracks.length+' / 16');
   const out=q('#songWav');
   txt($('span',out),n?'내보내기 · '+n:'내보내기');
   out.title=n?'체크한 트랙 '+n+'개 내보내기':'트랙 및 전체 내보내기';
   out.setAttribute('aria-label',out.title);
   for(const [i,node] of Array.from(heads.children).entries()){
      const yes=ids.includes(i);$('.trackCheck',node).checked=yes;
      node.classList.toggle('batchOn',yes);rows.children[i].classList.toggle('batchOn',yes)
   }
 }
 function setTitleWidth(value){
   const max=Math.max(168,Math.min(540,Math.floor(board.clientWidth*.59)));
   const size=clamp(Math.round(value||board.clientWidth*.19),168,max);
   const canvas=q('#songCanvas'),grip=q('#songGrip');
   canvas.style.setProperty('--hd',size+'px');canvas.classList.toggle('narrowTitle',size<214);
   grip.setAttribute('aria-valuenow',size);grip.setAttribute('aria-valuemax',max);
   return size
 }
 function bindTrackPanel(){
   const grip=q('#songGrip');
   const finish=(value,anchor)=>{
     panelWidth=value;storage.set('trackWidth117',value);
     paint();board.scrollLeft=anchor*pps
   };
   gesture(grip,e=>{
     if(grab)return;
     const x=e.clientX,start=header.offsetWidth,anchor=board.scrollLeft/pps;
     let w=start;grab=true;grip.classList.add('moving');
     return {move:v=>{w=setTitleWidth(start+v.clientX-x)},end:v=>{
       grab=false;grip.classList.remove('moving');finish(v?.type==='pointerup'?w:panelWidth,anchor)
     }}
   });
   grip.ondblclick=()=>finish(0,board.scrollLeft/pps);
   grip.onkeydown=e=>{
     if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.code))return;
     e.preventDefault();e.stopPropagation();
     finish(e.code==='Home'?0:setTitleWidth(e.code==='End'?540:header.offsetWidth+(e.code==='ArrowLeft'?-12:12)),board.scrollLeft/pps)
   };
   q('#checkAllTracks').onchange=e=>{
      checked.clear();if(e.target.checked)for(const t of p.tracks)checked.add(t.laneKey);
      paintChecks()
   };
   on('groupEdit',groupMenu)
 }
 function groupMenu(){
   if(!switchPossible())return;
   const ids=checkedRows();if(!ids.length)return;
   const tri=(key,label)=>`<label>${label}<select id="grp${key}"><option value="">유지</option><option value="1">켜기</option><option value="0">끄기</option></select></label>`;
   const num=(key,label,min,max,step)=>`<label>${label}<input id="grp${key}" type="number" inputmode="decimal" step="${step}" min="${min}" max="${max}" placeholder="유지"></label>`;
   modal('선택 트랙 '+ids.length+'개 편집',`<div class="groupForm">
     <div class="groupNames">${ids.map(i=>`<span style="--tc:${colors[p.tracks[i].color]}">${i+1} · ${esc(p.tracks[i].name)}</span>`).join('')}</div>
     <div class="groupFields">${num('gain','트랙 음량 (%)',0,150,1)+num('pan','팬 (−100 ~ 100)',-100,100,1)+tri('mute','음소거')+tri('solo','솔로')+num('fi','페이드 인 (초)',0,600,.001)+num('fo','페이드 아웃 (초)',0,600,.001)+num('delta','시간 이동 (±초)',-600,600,.001)}
       <label>트랙 색상<select id="grpcolor"><option value="">유지</option>${opts(['민트','블루','보라','핑크','오렌지','골드','그린','하늘'].map((v,i)=>[i,v]),-1)}</select></label>
     </div>
     <p>입력한 항목만 선택 트랙 전체에 적용합니다. 이동할 때 자동화 지점도 함께 옮깁니다. 페이드는 각 리전 길이까지만 적용합니다.</p>
     <div class="row"><button class="soft" id="grpClear">체크 해제</button><button class="soft ok" id="grpApply">변경 적용</button></div>
     <hr><div class="row"><button class="soft" id="grpSplit" title="체크한 트랙에서 재생선과 만나는 리전 분할">${fmtSec(cursor)} 분할</button><button class="soft" id="grpDup">트랙 복제</button><button class="soft danger" id="grpDelete">트랙 삭제</button></div>
     <p id="grpErr" class="warn" role="status"></p></div>`);
   const point=cursor;
   function run(op,patch={}){
     try{
       if(!switchPossible())return;
       const lane=p.tracks[activeRow].laneKey;
       commit(()=>{
         TrackBatch.apply(p,ids,op,patch);
         if(op==='delete'){
           const i=p.tracks.findIndex(t=>t.laneKey===lane);
           if(i<0)activeClip='';activeRow=i<0?Math.min(ids[0],p.tracks.length-1):i
         }
       });
       dialog.close();toast(ids.length+'개 트랙 · '+({adjust:'변경 적용',split:'재생선에서 분할',duplicate:'복제',delete:'삭제'})[op]+' 완료')
     }catch(e){paint();txt($('#grpErr'),e.message)}
   }
   on('grpApply',()=>{
     const patch={};
     for(const key of ['gain','pan','delta','mute','solo','color','fi','fo']){
       const field=$('#grp'+key);
       if(!field.checkValidity()){field.reportValidity();return}
       if(field.value==='')continue;
       patch[key]=['mute','solo'].includes(key)?!!+field.value:['gain','pan'].includes(key)?+field.value/100:+field.value
     }
     if(!Object.keys(patch).length){txt($('#grpErr'),'변경할 값을 입력하세요.');return}
     run('adjust',patch)
   });
   on('grpSplit',()=>run('split',{at:point}));on('grpDup',()=>run('duplicate'));
   on('grpDelete',()=>{if(confirm('체크한 트랙 '+ids.length+'개와 그 안의 리전을 삭제할까요?'))run('delete')});
   on('grpClear',()=>{checked.clear();paintChecks();dialog.close()})
 }

 function drawCycle(a=p.a,b=p.b,on=p.cycle){
    const el=q('#cycleBand');if(!el)return;
    el.style.left=a*pps+'px';el.style.width=(b-a)*pps+'px';el.hidden=!on
 }
 function paint(){
    if(!opened||!p||!board.clientWidth)return;
    setTitleWidth(panelWidth);
    board._width=board.clientWidth;board._height=board.clientHeight;
    const width=Math.max(120,board.clientWidth-header.offsetWidth-1),bar=4*beat();
    const extent=Math.min(600,Math.max(bar*4,Math.ceil((T.end(p)-1e-7)/bar)*bar,p.cycle?p.b:0,cursor));
    pps=clamp(width/extent*scale,Math.max(.5,33/bar),480);
    const span=Math.min(600,Math.max(extent+bar*2,width/pps));
    const w=Math.ceil(span*pps);bars=Math.ceil(span/bar);
    const canvas=q('#songCanvas');
    const h=(board.clientHeight-header.offsetHeight-1)/Math.max(5,p.tracks.length);
    canvas.style.setProperty('--rh',clamp(Math.floor(h),board.clientWidth<600?70:60,116)+'px');
    canvas.style.setProperty('--span',w+'px');
    canvas.style.setProperty('--rows',p.tracks.length);
    canvas.style.setProperty('--bar',bar*pps+'px');
    canvas.style.setProperty('--step',bar*pps/4+'px');
    canvas.classList.toggle('showAuto',auto);
    ruler.innerHTML=`<div id="cycleBand" hidden></div>${seq(bars).map(j=>`<span style="left:${j*bar*pps}px">${j+1}</span>`).join('')}`;
    drawCycle();txt(q('#songCorner span'),p.tracks.length+' / 16');
    heads.innerHTML=p.tracks.map((t,j)=>`<div class="songHead" data-row="${j}" data-kind="${t.kind}" style="--tc:${colors[t.color]}">
      <input type="checkbox" class="trackCheck" aria-label="${j+1}번 ${esc(t.name)} 트랙 체크" title="선택 편집·내보내기">
      <button class="nameTrack" title="${esc(t.name)} · 한 번 선택, 다시 누르면 트랙 설정"><small>${String(j+1).padStart(2,'0')} · ${kindLabel(t.kind)}</small><b>${esc(t.name)}</b></button>
      <button class="trackM" aria-label="${esc(t.name)} 음소거">M</button><button class="trackS" aria-label="${esc(t.name)} 솔로">S</button>
      <div class="trackGain"><input type="range" aria-label="${esc(t.name)} 볼륨" min="0" max="1.5" step=".01" value="${t.gain}"><i></i></div>
    </div>`).join('');
    rows.innerHTML=p.tracks.map((t,r)=>`<div class="songLane" data-lane-id="${r}" style="--tc:${colors[t.color]}"></div>`).join('');
    p.tracks.forEach((t,i)=>{
       const node=heads.children[i],lane=rows.children[i];
       $('.trackCheck',node).onchange=e=>{
          if(e.target.checked)checked.add(t.laneKey);else checked.delete(t.laneKey);
          titlePick='';paintChecks()
       };
       $('.nameTrack',node).onclick=()=>{
          const open=titlePick===t.laneKey&&activeRow===i&&!activeClip;
          select(i,'');
          if(open)trackMenu(i);else titlePick=t.laneKey
       };
       node.onclick=e=>{if(e.target===node)select(i,'')};
       for(const [sel,k] of [['.trackM','mute'],['.trackS','solo']]){
          const btn=$(sel,node);btn.dataset.map='a.'+k[0]+i;marked(btn,t[k]);btn.onclick=()=>act(()=>{p.tracks[i][k]=!t[k]})
       }
       $('.trackGain input',node).dataset.map='a.av'+i;
       attachFader($('.trackGain input',node),v=>p.tracks[i].gain=v);
       node._level=$('.trackGain i',node);
       lane.onclick=e=>{if(!auto&&!grab&&e.target===lane){select(i,'');seek(timeAt(e))}};
       if(t.mute||(!t.solo&&p.tracks.some(r=>r.solo)))lane.classList.add('quiet');
    });
    for(const c of p.clips)drawClip(c);
    if(auto)p.tracks.forEach((t,i)=>drawAuto(i));
    q('#songGain').value=p.volume;q('#songSnap').value=p.snap;
    txt(q('#songTempo b'),p.bpm);select(activeRow,activeClip);paintChecks();
    showTime()
 }

 function showTime(){
    if(!opened||!p||!needle)return;
    const ticks=Math.floor(cursor/beat()*4+.0001);
    txt(q('#songPos b'),String(Math.floor(ticks/16)+1).padStart(3,'0')+'.'+(Math.floor(ticks/4)%4+1)+'.'+(ticks%4+1));
    txt(q('#songPos small'),fmtSec(cursor));
    needle.style.left=(header.offsetWidth+cursor*pps)+'px';
    const a=q('#songPlay');
    if(a._play!==state.playing){
      a.innerHTML=icon(state.playing?'pause':'play');a._play=state.playing;
      a.setAttribute('aria-label',state.playing?'멀티트랙 일시정지':'멀티트랙 재생');marked(a,state.playing)
    }
 }
 function frame(){
    $('#showArrange i').hidden=!state.playing&&!mic;
    if(!opened||!p)return;
    showTime();
    for(const [j,head] of Array.from(heads.children).entries())
       head._level.style.transform='scaleX('+Math.min(1,Math.sqrt(state.levels[j]||0))+')';
    if(state.playing&&!grab&&follow){
       const w=board.clientWidth-header.offsetWidth,x=cursor*pps-board.scrollLeft;
       if(x>w-3||x<0)board.scrollLeft=cursor*pps-20
    }
 }
 function select(row,id){
    titlePick='';activeRow=row;activeClip=id;
    [...heads.children,...rows.children].forEach(el=>el.classList.toggle('selected',+(el.dataset.row??el.dataset.laneId)===row));
    qa('.songClip').forEach(el=>{el.classList.toggle('picked',el.dataset.cid===id);el.setAttribute('aria-pressed',el.dataset.cid===id)});
    refreshTools()
 }
 function refreshTools(){
   const c=current();
   q('#songUndo').disabled=!undo.length;q('#songRedo').disabled=!redo.length;
   for(const k of ['cutClip','copyClip','loopClip','deleteClip'])q('#'+k).disabled=!c||auto;
   q('#songWav').disabled=!p.clips.length||!!exporter;
   const t=p.tracks[activeRow],midi=canEdit(c)||(!c&&t.kind==='midi');
   for(const [key,title] of [['toPiano','피아노 롤'],['toScore','악보']]){
     const b=q('#'+key),fresh=!midi;txt($('span',b),fresh?'＋ '+title:title);
     b.title=fresh?'별도 MIDI 트랙으로 '+title+' 열기':title;
     b.setAttribute('aria-label',b.title)
   }
   q('#songMenu b').textContent=p.name+(dirty?' •':'');
   marked(q('#songHand'),hand);q('#panSurface').hidden=!hand;
   marked(q('#drawAuto'),auto);marked(q('#songCycle'),p.cycle);marked(q('#songClick'),p.click);
   if(mic){
      edit.innerHTML='<b class="micWarn">● 마이크 녹음</b><span>트랙 녹음을 다시 누르면 새 트랙에 추가됩니다.</span>';return
   }
   if(hand){
      edit.innerHTML='<b>화면 이동</b><span>파형 위에서 좌우 또는 위아래로 끌어 보세요.</span><i class="push"></i>'+el('endHand','편집으로 돌아가기');
      on('endHand',()=>{hand=false;refreshTools()});return
   }
   if(auto){
      edit.innerHTML=`<b>볼륨 자동화</b><span>선을 눌러 점 추가 · 끌어서 이동 · 점을 다시 누르면 삭제</span><i class="push"></i>${el('clearPoints','선택 트랙 초기화')}`;
      on('clearPoints',()=>act(()=>{p.tracks[activeRow].auto=[]}));
   }else if(c){
      edit.innerHTML=`<i class="clipDot" style="background:${colors[p.tracks[c.row].color]}"></i><b>${esc(c.name)}</b>
       <span>${fmtSec(c.t)} → ${fmtSec(c.t+c.len)}</span><span class="editStats">${Math.round(c.amp*100)}%　${fmtLen(c.rate)}× ${c.rev?'역방향':''}</span>
       <i class="push"></i>${(canEdit(c)?el('editMidi','MIDI 편집','piano'):el('editAudio','오디오 편집')+el('fadeRegion','페이드')+(t.kind==='frozen'?'':el('toNotes','MIDI 변환','piano','새 MIDI 트랙으로 변환')))+(['midi','frozen'].includes(t.kind)?el('freezeTrack',t.kind==='midi'?'오디오로 고정':'고정 해제'):'')+el('playHere','여기부터','play','선택 클립 시작점에서 재생')+el('clipProps','리전 설정','settings')+el('saveRow','','download','이 트랙 내보내기')}`;
      on('clipProps',clipMenu);on('saveRow',()=>exportMix());
      if(q('#freezeTrack'))on('freezeTrack',()=>freezeRow(c.row));
      if(q('#editAudio'))on('editAudio',()=>openRegion(c));
      if(q('#fadeRegion'))on('fadeRegion',()=>fadeMenu(c));
      if(q('#editMidi'))on('editMidi',()=>showPiano(false));if(q('#toNotes'))on('toNotes',()=>showPiano(true));
      on('playHere',()=>{seek(c.t);if(!state.playing)play()})
   }else{
      edit.innerHTML=`<b>${esc(p.tracks[activeRow].name)}</b><span>클립을 끌어 이동 · 양끝을 끌어 길이 조절 · 눈금자를 끌어 구간 반복</span><i class="push"></i>${el('trackProps','트랙 설정','settings')}`;
      on('trackProps',()=>trackMenu(activeRow))
   }
 }
 function waveClip(el,c,preview=false){
    const m=bank.get(c.src),canvas=$('canvas',el),w=canvas.width=preview?960:clamp(Math.ceil(c.len*pps*1.7),12,4096),h=canvas.height=78;
    const ctx=canvas.getContext('2d'),samples=m.pcm;
    const frames=c.len*c.rate*m.sr,total=samples.length/2,start=Math.round(c.off*m.sr);
    ctx.fillStyle=colors[p.tracks[c.row].color];
    if(m.score&&p.tracks[c.row].kind!=='frozen'){
      const notes=[];TrackFiles.visible(c,m.score,(...n)=>notes.push(n));
      let lo=128,hi=0;
      for(const n of notes){lo=Math.min(lo,n[2]);hi=Math.max(hi,n[2])}
      const span=Math.max(12,hi-lo+3),center=(lo+hi)/2;
      for(const [x,d,n,v] of notes){
        ctx.globalAlpha=.46+.54*v/127;
        ctx.fillRect(x*w/c.len,h/2+(center-n)*h/span-3,Math.max(1,d*w/c.len-1),Math.max(3,Math.min(10,1.4*h/span)))
      }
      ctx.globalAlpha=1;return
    }
    for(let j=0;j<w;j++){
      const frac=(c.rev?w-j-1:j)/w,a=Math.min(total-1,start+Math.floor(frames*frac));
      const b=Math.min(total,Math.max(a+1,start+Math.floor(frames*(frac+1/w))));
      let peak=0;for(let n=a;n<b;n+=Math.max(1,Math.floor((b-a)/72)))peak=Math.max(peak,Math.abs(samples[2*n]),Math.abs(samples[2*n+1]));
      const fade=Math.min(1,c.fi?j/w*c.len/c.fi:1,c.fo?(1-j/w)*c.len/c.fo:1);
      const size=Math.max(1,Math.min(38,Math.sqrt(peak/32768*c.amp*fade)*39));
      ctx.fillRect(j,h/2-size,1,2*size)
    }
    if(c.fi||c.fo){
       ctx.beginPath();
       for(let x=0;x<=w;x++){
         const time=x*c.len/w,g=Math.min(1,c.fi?time/c.fi:1,c.fo?(c.len-time)/c.fo:1);
         ctx.lineTo(x,h-3-(h-6)*g)
       }
       ctx.lineWidth=preview?3:2;ctx.strokeStyle='#fff5c4';ctx.stroke()
    }
 }
 let priorTap=null;
 function openRegion(c){
    if(dialog.open||Piano.open||!c||!switchPossible()||auto)return;
    select(c.row,c.id);priorTap=null;
    if(canEdit(c)){showPiano(false);return}
    if(playTarget||state.playing){post('pause');playTarget=false}
    RegionEditor.open({clip:T.copy(c),media:bank.get(c.src),track:T.copy(p.tracks[c.row]),volume:p.volume,
      commit:(draft,asset,split)=>{
        if(!switchPossible())throw Error('현재 작업을 먼저 마치세요.');
        try{
          commit(()=>{
             const item=p.clips.find(x=>x.id===draft.id);
             if(!item||item.src!==c.src||canEdit(item))throw Error('오디오 리전을 다시 선택하세요.');
             Object.assign(item,draft);
             if(split!=null)return T.split(p,item.id,split);
             return item
          },asset?[asset]:[]);
          if(split!=null)seek(split);
          toast(split==null?'오디오 리전 편집을 적용했습니다.':'리전을 재생선에서 나눴습니다.')
        }catch(err){paint();throw err}
      }
    })
 }
 function drawClip(c){
   const el=document.createElement('button');
   el.className='songClip';el.dataset.cid=c.id;el.dataset.kind=p.tracks[c.row].kind;el.setAttribute('aria-label',c.name+' · '+fmtSec(c.t)+' 클립');
   el.style.left=c.t*pps+'px';el.style.width=Math.max(5,c.len*pps-1)+'px';
   el.innerHTML=`<b>${canEdit(c)?'♫ ':p.tracks[c.row].kind==='frozen'?'❄ ':''}${c.rev?'◀ ':''}${esc(c.name)}</b><canvas></canvas><i data-edge="in"></i><i data-edge="out"></i>`;
   rows.children[c.row].append(el);waveClip(el,c);
   el.onclick=e=>{if(!e.detail){select(c.row,c.id);seek(c.t)}};
   el.ondblclick=e=>{e.preventDefault();openRegion(c)};
   el.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();openRegion(c)}};
   el.title=c.name+' · 두 번 누르면 '+(canEdit(c)?'피아노 롤':'오디오 편집');
   gesture(el,e=>{
      if(auto||!switchPossible()||grab)return;
      const edge=e.target.dataset.edge;
      select(c.row,c.id);grab=true;
      let changed=false,temp={...c};
      const sx=e.clientX,sy=e.clientY,origin=board.scrollLeft;
      function move(v){
         if(!changed&&Math.hypot(v.clientX-sx,v.clientY-sy)<4)return;
         changed=true;const box=board.getBoundingClientRect();
         if(v.clientX>box.right-18)board.scrollLeft+=12;
         if(v.clientX<box.left+header.offsetWidth+18)board.scrollLeft-=12;
         let delta=(v.clientX-sx+board.scrollLeft-origin)/pps;
         const grid=x=>v.altKey?x:snap(x);
         const length=T.duration(bank.get(c.src)),pre=c.off/c.rate,postLen=(length-c.off)/c.rate-c.len;
         if(edge==='in'){
            const begin=clamp(grid(c.t+delta)-c.t,Math.max(-c.t,c.rev?-postLen:-pre),c.len-.01);
            temp=T.crop(c,begin,c.len);
         }else if(edge==='out'){
            const len=clamp(grid(c.t+c.len+delta)-c.t,.01,Math.min(600-c.t,c.len+(c.rev?pre:postLen)));
            temp=T.crop(c,0,len);
         }else{
            temp.t=clamp(grid(c.t+delta),0,600-c.len);
            temp.row=clamp(Math.floor((v.clientY-rows.getBoundingClientRect().top)/rows.children[0].offsetHeight),0,p.tracks.length-1)
         }
         const dy=rows.children[temp.row].offsetTop-rows.children[c.row].offsetTop;
         el.style.transform=`translate(${(temp.t-c.t)*pps}px,${dy}px)`;
         el.style.width=Math.max(5,temp.len*pps-1)+'px';el.classList.toggle('conflict',!canMove(c,temp.row)||T.conflict(p,temp));
         if(edge)waveClip(el,temp);
         txt($('span',edit),fmtSec(temp.t)+' → '+fmtSec(temp.t+temp.len))
      }
      return {move,end:v=>{
         grab=false;
         if(!changed){
            if(v?.type!=='pointerup'){priorTap=null;return}
            const now=performance.now();
            if(priorTap?.id===c.id&&now-priorTap.time<420&&Math.hypot(priorTap.x-sx,priorTap.y-sy)<24){
               priorTap=null;openRegion(c)
            }else priorTap={id:c.id,time:now,x:sx,y:sy};
            return
         }
         priorTap=null;
         if(v?.type!=='pointerup'){paint();return}
         act(()=>{Object.assign(c,temp);return c})
      }}
   })
 }
 function drawAuto(i){
    const lane=rows.children[i],t=p.tracks[i],overlay=document.createElement('div');
    overlay.className='autoLayer';lane.append(overlay);
    const plot=()=>{
       const h=overlay.clientHeight||65,w=overlay.clientWidth,top=g=>6+(1-g/1.5)*(h-12);
       const pts=t.auto;
       const points=['0,'+top(pts[0]?.[1]??1),...pts.map(([x,g])=>x*pps+','+top(g)),w+','+top(pts.at(-1)?.[1]??1)].join(' ');
       overlay.innerHTML=`<svg width="${w}" height="${h}"><polyline points="${points}" fill="none" stroke="#ffd16b" stroke-width="2"/></svg>`+
       pts.map(([x,g])=>`<i style="left:${x*pps}px;top:${top(g)}px" title="${Math.round(g*100)}%"></i>`).join('')
    };
    plot();
    gesture(overlay,e=>{
       if(!switchPossible()||grab)return;
       const before=T.copy(p);activeRow=i;activeClip='';grab=true;
       const box=overlay.getBoundingClientRect(),y=v=>clamp(1.5*(1-(v.clientY-box.top-6)/(box.height-12)),0,1.5);
       const point=t.auto.find(([x,g])=>Math.abs(x*pps-(e.clientX-box.left))<12&&Math.abs(g-y(e))<.35);
       const candidate=point||[timeAt(e),y(e)];let moved=false;
       if(!point)t.auto.push(candidate);
       const update=v=>{
          candidate[0]=timeAt(v);candidate[1]=Math.round(y(v)*100)/100;
          t.auto=t.auto.filter(pt=>pt===candidate||Math.abs(pt[0]-candidate[0])>.0001).sort((a,b)=>a[0]-b[0]);
          plot()
       };
       if(!point)update(e);
       return {move:v=>{if(Math.hypot(v.clientX-e.clientX,v.clientY-e.clientY)>4)moved=true;if(moved)update(v)},end:v=>{
          grab=false;
          if(!moved&&point)t.auto=t.auto.filter(a=>a!==candidate);
          if(v?.type!=='pointerup'||t.auto.length>512)p=before;
          else{remember(before);send()}
          paint()
       }}
    })
 }
 function splitHere(){act(()=>T.split(p,activeClip,cursor))}
 function erase(){if(current())act(()=>{p.clips=p.clips.filter(c=>c.id!==activeClip);activeClip=''})}
 function field(name,id,v,lo,hi,step='.001'){
    return `<label>${name}<input type="number" min="${lo}" max="${hi}" step="${step}" id="${id}" value="${fmtLen(v)}"></label>`
 }
 const val=id=>+$('#'+id).value;
 const exact=(id,n)=>val(id)===fmtLen(n)?n:val(id);
 function properties(title,controls,desc,accept,extra=''){
    if(!switchPossible())return;
    modal(title,`<div class="songForm">${controls}</div><p>${desc}</p><p class="warn" id="songError"></p><div class="row">${extra}<button class="soft ok" id="songOK">적용</button></div>`);
    on('songOK',()=>{try{accept();dialog.close()}catch(e){txt($('#songError'),e.message)}})
 }
 function clipMenu(){
    const c=current();if(!c)return;
    properties('리전 설정',`<label>이름<input id="acName" maxlength="70" value="${esc(c.name)}"></label>
     <label>트랙<select id="acRow">${opts(p.tracks.map((t,i)=>[i,t.name]).filter(([i])=>canMove(c,i)),c.row)}</select></label>
     ${field('시작 위치 (초)','acT',c.t,0,600)+field('클립 음량 (%)','acGain',c.amp*100,0,200,1)}
     ${field('페이드 인 (초)','acFi',c.fi,0,c.len)+field('페이드 아웃 (초)','acFo',c.fo,0,c.len)}
     ${field('속도 (배)','acRate',c.rate,.25,4,'.01')}
     <label>방향<select id="acRev">${opts([[0,'정방향'],[1,'역방향']],+c.rev)}</select></label>`,
     '속도를 바꾸면 음높이와 클립 길이가 함께 변합니다. 양끝 손잡이로 재생 구간을 조절하세요.',()=>commit(()=>{
       const c=current(),rate=exact('acRate',c.rate),len=c.rate===rate?c.len:c.len*c.rate/rate;
       Object.assign(c,{name:$('#acName').value.trim()||c.name,row:val('acRow'),t:exact('acT',c.t),amp:val('acGain')/100,rev:!!val('acRev'),rate,len,fi:clamp(exact('acFi',c.fi),0,len),fo:clamp(exact('acFo',c.fo),0,len)});
       return c
     }),'<button class="soft" id="acNew">새 트랙에 복사</button>');
    if($('#acNew'))on('acNew',()=>{if(act(()=>{
       const row=p.tracks.length;p.tracks.push({...T.row(c.name,row),kind:T.mediaKind(bank.get(c.src))});const clone={...c,row,id:T.uid()};p.clips.push(clone);return clone
    })){dialog.close();board.scrollTop=board.scrollHeight}})
 }
 function newTrack(){
    if(!switchPossible())return;
    if(p.tracks.length>=T.maxRows){toast('트랙은 16개까지 사용할 수 있습니다.');return}
    modal('트랙 추가',`<div class="outPanel"><div class="outGrid">
      <button id="addAudioRow" class="outChoice"><b>오디오 트랙</b><small>음원 · 녹음 · 페이드</small></button>
      <button id="addMidiRow" class="outChoice"><b>MIDI 트랙</b><small>건반 연주 · 피아노 롤 · 악보</small></button></div>
      <p>오디오는 파형으로, MIDI는 음표로 표시합니다. 오디오를 채보하면 새 MIDI 트랙에 추가할 수 있습니다.</p></div>`);
    for(const kind of ['audio','midi']){
       const midi=kind==='midi';
       on(midi?'addMidiRow':'addAudioRow',()=>{
          if(act(()=>{
              activeClip='';activeRow=p.tracks.length;
              p.tracks.push({...T.row((midi?'MIDI ':'Audio ')+String(activeRow+1).padStart(2,'0'),activeRow),kind})
          })){dialog.close();board.scrollTop=board.scrollHeight;if(midi)showPiano(false);else{addMode='here';toast('가져오기에서 음원을 선택해 이 트랙에 추가하세요.')}}
       })
    }
 }
 function freezeRow(r){
   const thaw=p.tracks[r].kind==='frozen';
   const keep=activeClip;
   if(act(()=>{
      const first=T.freeze(p,bank,r);
      return p.clips.find(c=>c.row===r&&c.id===keep)||first
   })){
      if(dialog.open)dialog.close();
      toast(thaw?'MIDI 고정 해제 · 음표를 편집할 수 있습니다.':'오디오로 고정했습니다. 고정 해제로 MIDI를 복원할 수 있습니다.')
   }
 }
 function fadeMenu(c){
    if(!c||!switchPossible())return;
    modal('오디오 리전 · 페이드',`<div class="fadeForm"><div class="outTitle"><b>${esc(c.name)}</b><span>${fmtSec(c.len)}</span></div>
     <canvas aria-label="페이드가 반영된 파형" width="960" height="150"></canvas>
     ${[['fi','페이드 인'],['fo','페이드 아웃']].map(([k,label])=>`<label>${label}<input aria-label="${label} 길이" type="range" min="0" max="${c.len}" step="any" value="${c[k]}" data-slide="${k}"><input aria-label="${label} 초" type="number" min="0" max="${c.len}" step=".001" value="${fmtLen(c[k])}" data-seconds="${k}">초</label>`).join('')}
     <div class="row"><button class="soft" id="noFades">초기화</button><button class="soft" id="shortFade">양끝 0.1초</button><button class="soft" id="longFade">양끝 1초</button><button class="soft ok" id="setFade">적용</button></div>
     <p>파형을 보며 페이드 길이를 정하세요. 적용하면 재생과 WAV에 반영됩니다. 원본 파일은 그대로 유지합니다.</p></div>`);
    const f=$('.fadeForm',content),temp={...c};
    const draw=()=>waveClip(f,temp,true);
    const update=(key,x,typing=false)=>{
       temp[key]=clamp(x||0,0,c.len);$('[data-slide='+key+']',f).value=temp[key];
       if(!typing)$('[data-seconds='+key+']',f).value=fmtLen(temp[key]);draw()
    };
    for(const key of ['fi','fo']){
       $('[data-slide='+key+']',f).oninput=e=>update(key,+e.target.value);
       const n=$('[data-seconds='+key+']',f);n.oninput=()=>update(key,+n.value,true);n.onchange=()=>update(key,+n.value)
    }
    for(const [id,t] of [['noFades',0],['shortFade',.1],['longFade',1]])on(id,()=>{for(const k of ['fi','fo'])update(k,Math.min(c.len*.5,t))});
    on('setFade',()=>{if(act(()=>{c.fi=temp.fi;c.fo=temp.fo;return c}))dialog.close()});
    draw()
 }

 function trackMenu(r){
    const t=p.tracks[r];if(!t)return;
    const has=p.clips.some(c=>c.row===r),canFreeze=has&&['midi','frozen'].includes(t.kind);
    properties(kindLabel(t.kind)+' 트랙 설정',`<label>이름<input id="atName" maxlength="50" value="${esc(t.name)}"></label>
     <label>색상<select id="atColor">${opts(['민트','블루','보라','핑크','오렌지','골드','그린','하늘'].map((n,j)=>[j,n]),t.color)}</select></label>
     ${field('볼륨 (%)','atGain',t.gain*100,0,150,1)+field('팬 (왼쪽 −100 ~ 오른쪽 100)','atPan',t.pan*100,-100,100,1)}`,
     '팬 0은 중앙입니다. 선택한 트랙의 모든 클립에 적용됩니다.',()=>commit(()=>{
       Object.assign(p.tracks[r],{name:$('#atName').value.trim()||t.name,color:val('atColor'),gain:val('atGain')/100,pan:val('atPan')/100})
     }),`<button class="soft danger" id="removeRow">트랙 삭제</button>${canFreeze?el('rowFreeze',t.kind==='midi'?'오디오로 고정':'고정 해제','','','class="soft"'):''}${has?el('rowExport','내보내기','','','class="soft"'):''}`);
    if(canFreeze)on('rowFreeze',()=>freezeRow(r));
    if(has)on('rowExport',()=>{dialog.addEventListener('close',()=>exportMix(),{once:true});dialog.close()});
    if($('#removeRow'))on('removeRow',()=>{if(act(()=>{
       p.tracks.splice(r,1);p.clips=p.clips.filter(c=>c.row!==r);
       for(const c of p.clips)if(c.row>r)c.row--;
       if(!p.tracks.length)p.tracks.push({...T.row('Audio 01'),kind:'audio'});activeClip=''
    }))dialog.close()})
 }
 function repeatMenu(){
    const c=current();if(!c)return;
    properties('클립 반복 복제',field('추가 횟수','acCount',3,1,64,1),'뒤에 이어 붙인 각 클립은 따로 편집할 수 있습니다.',()=>commit(()=>T.copies(p,activeClip,clamp(Math.round(val('acCount')),1,64))))
 }
 function tempoMenu(){
    properties('프로젝트 템포와 출력',field('BPM','atBpm',p.bpm,40,240,'.1')+field('멀티트랙 출력 (%)','atOut',p.volume*100,0,125,1)+`<label>오디오<select id="atFit"><option value="0">눈금만 변경</option><option value="1">속도도 함께 변경</option></select></label>`,
      '눈금만 바꾸면 음원과 재생 시각을 유지합니다. 속도를 함께 바꾸면 박자에 맞춰 길이와 음높이가 바뀝니다.',()=>commit(()=>{p.volume=val('atOut')/100;T.tempo(p,val('atBpm'),!!val('atFit'))}))
 }
 function positionMenu(){
    properties('재생 위치와 구간 반복',field('이동할 시간 (초)','atPos',cursor,0,600)+`<label>반복<select id="atCycle">${opts([[0,'끄기'],[1,'켜기']],+p.cycle)}</select></label>`+
      field('시작 (초)','atA',p.a,0,600)+field('끝 (초)','atB',p.b,0,600),'눈금자를 끌어 반복 구간을 직접 정할 수도 있습니다.',()=>{
       commit(()=>{p.a=val('atA');p.b=val('atB');p.cycle=!!val('atCycle')});seek(val('atPos'));paint();board.scrollLeft=Math.max(0,pps*cursor-50)
    })
 }

 let addMode='new';
 function usedBytes(){return T.sources(p,bank).reduce((n,m)=>n+m.pcm.byteLength,0)}
 function fits(size){
   if(usedBytes()+size>T.maxBytes)throw Error('사용자 음원 합계가 144 MiB를 초과합니다. 더 짧은 파일을 선택하세요.')
 }
 function insert(list,where='new',at=snap(cursor),mix=[],target=activeRow){
    if(!list.length)throw Error('추가할 리전이 없습니다.');
    if(where==='here'&&p.tracks[target]?.kind==='frozen')throw Error('고정 트랙에는 리전을 추가할 수 없습니다. 고정을 해제하거나 새 트랙을 선택하세요.');
    fits(list.reduce((n,m)=>n+m.pcm.byteLength,0));
    commit(()=>{
       let first=null;
       const blank=p.tracks.length===1&&!p.clips.length;
       for(const [j,m] of list.entries()){
          let idx=target;
          if(where==='new'||j){
             idx=blank&&!j?0:p.tracks.length;
             p.tracks[idx]={...T.row(m.name.slice(0,45),idx),kind:T.mediaKind(m)};
             if(mix[j]){const {clipGain,...settings}=mix[j];Object.assign(p.tracks[idx],settings)}
          }
          const c=T.clip(m,idx,at);if(m.score&&mix[j])c.amp=mix[j].clipGain??1;if(!first)first=c;
          p.clips.push(c)
       }
       return first
    },list);
    if(opened){board.scrollTop=Math.max(0,activeRow*rows.children[0].offsetHeight-30);board.scrollLeft=Math.max(0,current().t*pps-35)}
 }
 function importMenu(){
    if(!switchPossible())return;
    importAt=snap(cursor);
    if(p.tracks[activeRow].kind==='frozen'||current())addMode='new';
    const session=Live.session(),available=decks.filter(d=>d.ready&&d.track&&!d.loading);
    const takeEntries=history.slice(),take=takeEntries.map((t,i)=>[i,t.name]);
    const src=available.map(d=>[d.i,lettr(d.i)+' · '+d.name]);
    const stems=available.filter(d=>d.stems).map(d=>[d.i,lettr(d.i)+' · '+d.name]);
    const scenes=session.scenes.map((name,i)=>[i,(i+1)+' · '+name]).filter(([i])=>session.cells.some((c,j)=>c&&j%8===i));
    const group=(type,label,values,action)=>values.length?`<div class="inputLine"><label>${label}<select id="from${type}">${opts(values,values[0][0])}</select></label><button class="soft" data-fetch="${type}">${action}</button></div>`:'';
    modal('오디오와 MIDI 가져오기',`<div id="sourcePick">
     <div class="inputLine"><label>배치 위치 · ${fmtSec(importAt)}<select id="songAddTo">${opts([['new','새 트랙'],['here','선택 트랙 · '+p.tracks[activeRow].name]],addMode)}</select></label>
        <button class="soft ok" id="songFiles">${icon('folder')} 파일 선택</button></div>
     <p>오디오 및 .mid 파일을 종류별 트랙으로 가져옵니다. 여러 파일은 같은 위치에 놓입니다. 선택 트랙은 첫 파일에만 적용합니다.</p>
     ${group('deck','덱 원곡 또는 활성 루프',src,'덱 가져오기')}
     ${group('sample','샘플러 패드',seq(32).map(i=>[i,(i<16?'A':'B')+String(i%16+1).padStart(2,'0')+' · '+Remix.getSlot(i).name]),'패드 가져오기')}
     ${group('take','이 세션의 녹음 파일',take,'녹음 가져오기')}
     ${group('live','라이브 루프 · '+esc(session.name),scenes,'장면 펼치기')}
     ${group('stems','AI 분리 결과',stems,'4트랙 펼치기')}
     <p>장면과 AI 파트는 새 트랙으로 펼칩니다. MIDI 셀은 음표와 함께, 오디오 셀은 파형으로 한 주기씩 가져옵니다. FX는 포함하지 않습니다.${stems.length?'':' AI 분리 결과는 리믹스에서 먼저 준비하세요.'}</p>
     <p id="songImportStatus" class="warn"></p></div>`);
    bind('songAddTo',e=>addMode=e.target.value);
    on('songFiles',()=>{q('#songAudio').value='';q('#songAudio').click()});
    for(const b of $$('[data-fetch]',content))b.onclick=()=>importWork(async()=>{
       const key=b.dataset.fetch,i=val('from'+key),d=decks[i];
       if(key==='deck'){
          const a=d.st[3]?Math.round(d.st[4]*d.sr):0,end=d.st[3]?Math.round(d.st[5]*d.sr):Math.round(d.duration*d.sr);
          fits((end-a)*4);
          insert([T.media(d.name+(d.st[3]?' · Loop':''),await Remix.getAudio(d,a,end),d.sr)],addMode,importAt)
       }else if(key==='sample'){
          const pad=Remix.getSlot(i),m=pad.pcm?pad:Remix.synth(i);
          const pcm=m.pcm.slice(2*Math.floor(m.pcm.length/2*pad.from),2*Math.round(m.pcm.length/2*pad.to));
          insert([T.media(pad.name,pcm,m.sr)],addMode,importAt)
       }else if(key==='stems'){
          if(!d.stems)throw Error('먼저 AI 분리 결과를 준비하세요.');
          insert(d.stems.parts.map((pcm,j)=>T.media(['보컬','드럼','베이스','나머지 악기'][j],pcm,d.sr)),'new',importAt)
       }else if(key==='live'){
          const convert=T.renderer(session.bpm),list=[],mix=[];
          for(let k=0;k<8;k++){
             const c=session.cells[8*k+i],t=session.rows[k];if(!c)continue;
             const m=c.notes?T.midiMedia(T.liveScore(c,session.bpm)):convert(c);m.name=(t.name+' · '+c.name).slice(0,72);list.push(m);
             mix.push({name:t.name,gain:t.gain,pan:t.pan,mute:t.mute,color:k,clipGain:c.gain})
          }
          insert(list,'new',importAt,mix)
       }else{
          const t=takeEntries[i],file=await (await fetch(t.url)).blob();
          insert([await decode(file,t.name)],addMode,importAt)
       }
    })
 }
 async function decode(file,name){
    if(!file.size||file.size>160*1024**2)throw Error('160 MiB 이하의 오디오 파일을 선택하세요.');
    await wake();
    const buf=await audio.decodeAudioData(await file.arrayBuffer()),l=buf.getChannelData(0),r=buf.numberOfChannels>1?buf.getChannelData(1):l;
    fits(buf.length*4);
    const pcm=new Int16Array(2*buf.length);
    for(let j=0;j<buf.length;j++){pcm[j*2]=clamp(l[j]*32767,-32768,32767);pcm[j*2+1]=clamp(r[j]*32767,-32768,32767)}
    return T.media(name.replace(/\.[^.]*$/,'')||'Audio',pcm,buf.sampleRate)
 }
 async function importWork(fn){
    if(ioBusy||mic)return;
    ioBusy=true;
    const info=$('#songImportStatus'),buttons=$$('button,select',content);
    buttons.forEach(b=>b.disabled=true);
    if(info)txt(info,'트랙을 준비하고 있습니다…');
    try{
      await fn();
      if(info?.isConnected&&dialog.open)dialog.close();
      toast('타임라인에 추가했습니다.')
    }catch(e){
      const reason=e.name==='EncodingError'?'지원하지 않는 음원 형식입니다.':e.message;
      if(info?.isConnected&&dialog.open)txt(info,reason);else toast(reason)
    }finally{ioBusy=false;buttons.forEach(b=>b.disabled=false)}
 }
 function loadFiles(files,mode,at=snap(cursor)){
    importWork(async()=>{
       if(files.length>16)throw Error('한 번에 최대 16개 파일을 가져올 수 있습니다.');
       const list=[];let total=0;
       for(const f of files){
          const isMid=/\.midi?$/i.test(f.name)||/midi/i.test(f.type);
          if(isMid&&f.size>8*1024**2)throw Error('8 MiB 이하의 MIDI 파일을 선택하세요.');
          const m=isMid?T.midiMedia(MidiKit.parse(await f.arrayBuffer(),f.name).score):await decode(f,f.name);
          list.push(m);total+=m.pcm.byteLength;fits(total)
       }
       insert(list,mode,at)
    })
 }
 function download(blob,name){
    const link=document.createElement('a');
    link.href=URL.createObjectURL(blob);link.download=name.replace(/[\\/:*?"<>|]/g,'_');
    document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),60000)
 }
 const canReplace=()=>!dirty||confirm('저장하지 않은 멀티트랙 편집 내용을 닫고 다른 프로젝트를 열까요?');
 function fileMenu(){
    if(!switchPossible())return;
    modal('멀티트랙 파일',`<div class="row"><button class="soft ok" id="openAllProject">${icon('settings')} 전체 프로젝트 설정</button></div>
      <p>아래 메뉴는 멀티트랙만 저장하거나 불러옵니다. 덱과 루프 등 모든 화면을 함께 관리하려면 위 버튼을 누르세요.</p>
      <label class="row">이름<input maxlength="64" id="songTitle" value="${esc(p.name)}"></label>
      <p>${p.tracks.length}트랙 · ${p.clips.length}클립 · ${fmtSec(T.end(p))} · 원본 ${(usedBytes()/1048576).toFixed(1)} / 144 MiB</p>
      <div class="row"><select id="songSlot" aria-label="프로젝트 저장 위치">${opts(seq(8).map(i=>[i,'프로젝트 '+(i+1)]),slot)}</select>
        <button class="soft ok" id="songSave">기기 저장</button><button id="songLoad" class="soft">불러오기</button></div>
      <div class="row"><button class="soft" id="songSend">.djmix 내보내기</button><button class="soft" id="songOpen">파일 열기</button></div>
      <p>.djmix에는 음원과 편집 설정, 고정한 트랙의 원본 MIDI도 저장됩니다. 일반 플레이어로 들으려면 WAV를 사용하세요. 변경 내용은 직접 저장하세요.</p>
      <hr><div class="row"><button class="soft" id="blankSong">빈 멀티트랙</button><button class="soft" id="demoSong">데모 열기</button></div><p id="songFileStatus" class="warn"></p>`);
    on('openAllProject',()=>openPrefs('project'));
    bind('songSlot',e=>slot=+e.target.value);
    bind('songTitle',e=>{p.name=e.target.value.trim()||p.name;dirty=true;refreshTools()});
    const status=$('#songFileStatus');
    const task=fn=>async()=>{
      if(ioBusy)return;ioBusy=true;const nodes=$$('button,select,input',content);for(const n of nodes)n.disabled=true;
      try{await fn()}catch(e){txt(status,e.message||'저장 공간을 확인하세요.')}finally{ioBusy=false;for(const n of nodes)n.disabled=false}
    };
    on('songSave',task(async()=>{
       const key='arr113-'+slot;
       if(await Remix.local('kits','get',key)&&!confirm('프로젝트 '+(slot+1)+' 저장본을 덮어쓸까요?'))return;
       await Remix.local('kits','put',key,T.pack(p,bank));dirty=false;refreshTools();txt(status,'프로젝트 '+(slot+1)+'에 저장했습니다.')
    }));
    on('songLoad',task(async()=>{
       const f=await Remix.local('kits','get','arr113-'+slot);
       if(!f)throw Error('이 위치에는 저장된 프로젝트가 없습니다.');
       await loadProject(f)
    }));
    on('songSend',task(()=>{download(T.pack(p,bank),p.name+'.djmix');txt(status,'프로젝트 파일 내보내기를 요청했습니다.')}));
    on('songOpen',()=>{q('#songPick').value='';q('#songPick').click()});
    on('blankSong',()=>{if(canReplace()){dialog.close();reset({p:T.empty(),bank:new Map()})}});
    on('demoSong',()=>{if(canReplace()){dialog.close();reset(T.demo(true))}})
 }
 async function loadProject(file){
    const status=$('#songFileStatus');
    try{
      const next=await T.parse(file);
      if(!status?.isConnected||!dialog.open||!canReplace())return;
      dialog.close();reset(next);toast('프로젝트를 열었습니다.')
    }catch(e){if(status)txt(status,e.message);else error(e)}
 }
 function exportMix(useChecks=false){
    if(!switchPossible()||!p.clips.length||exporter)return;
    const chosen=checkedRows(),filtered=useChecks&&chosen.length>0;
    const all=TrackFiles.active(p),candidates=all.filter(i=>!filtered||chosen.includes(i));
    const selected=candidates.includes(activeRow)?activeRow:candidates[0];
    const scope=filtered?'체크한 트랙 '+candidates.length+'개':'전체 프로젝트';
    const summary=filtered?`<div class="groupNames">${candidates.map(i=>`<span style="--tc:${colors[p.tracks[i].color]}">${i+1} · ${esc(p.tracks[i].name)}</span>`).join('')}${chosen.length>candidates.length?'빈 트랙 '+(chosen.length-candidates.length)+'개 제외':''}</div>`:'';
    const duration=T.end(p),wavSize=(192000*duration+44)/1048576;
    const option=(mode,title,caption)=>`<button type="button" class="outChoice" data-export="${mode}"><b>${title}</b><small>${caption}</small></button>`;
    modal('멀티트랙 내보내기',`<div class="outPanel">
       <div class="outTitle"><b>${esc(p.name)}</b><span>${fmtSec(duration)} · ${candidates.length}트랙</span></div>
       ${chosen.length?`<div class="scopePicker"><b>${scope}</b><button class="soft" id="switchExport">${filtered?'전체 보기':'체크한 트랙만'}</button></div>${summary}`:''}
       <div class="outGroup"><h3>트랙 하나</h3>
       <select id="outRow" aria-label="내보낼 트랙">${opts(candidates.map(i=>[i, String(i+1).padStart(2,'0')+' · '+kindLabel(p.tracks[i].kind)+' · '+p.tracks[i].name]),selected)}</select>
       <div class="outGrid">${option('wav','선택 트랙 WAV','한 트랙의 소리 · '+wavSize.toFixed(1)+' MiB')+option('midi','선택 트랙 MIDI','모든 리전의 연주 정보 · .mid')}</div>
       <p id="outKind"></p></div>
       <div class="outGroup"><h3>${scope} · 일괄 내보내기</h3>
       ${option('mix',filtered?'체크한 트랙 믹스 WAV':'전체 믹스 WAV','음소거·솔로 반영 · 48 kHz 스테레오')}
       <div class="outGrid">${option('native','트랙별 원래 형식 ZIP','오디오 WAV + MIDI .mid')+option('stems','트랙별 WAV ZIP','각 트랙을 WAV로 · '+(wavSize*candidates.length).toFixed(1)+' MiB')}</div>
       <p>개별 파일은 음소거와 솔로를 무시하고 모두 0초부터 같은 길이로 만듭니다. 빈 트랙은 제외합니다. WAV에는 리전의 페이드와 트랙의 음량·팬·자동화, 멀티트랙 출력이 반영됩니다. 공연용 믹서 효과와 메트로놈은 제외합니다.</p></div>
       <div class="outState"><progress max="1" hidden></progress><output role="status">형식을 고르면 파일을 만듭니다.</output><a hidden class="outSave">저장</a><button id="cancelOut" class="soft" hidden>중지</button></div></div>`);
    const panel=$('.outPanel',content),row=$('#outRow'),status=$('output',panel),bar=$('progress',panel),link=$('a',panel),abort=$('#cancelOut');
    const buttons=$$('[data-export]',panel),toggle=$('#switchExport',panel);
    if(toggle)toggle.onclick=()=>{
       dialog.addEventListener('close',()=>exportMix(!filtered),{once:true});dialog.close()
    };
    let task=null,script='',file='';
    const ready=()=>{
       const midi=p.tracks[+row.value]?.kind==='midi';
       buttons.forEach(b=>b.disabled=!candidates.length||!!task||b.dataset.export==='midi'&&!midi);
       if(toggle)toggle.disabled=!!task;
       txt($('#outKind',panel),midi?'MIDI를 WAV로 저장해도 원래 음표는 유지됩니다.':'오디오 트랙은 WAV로 저장합니다. 고정한 트랙은 고정을 해제하면 MIDI도 저장할 수 있습니다.');
       row.disabled=!!task||!candidates.length;abort.hidden=bar.hidden=!task;
       if(!candidates.length){txt($('#outKind',panel),'체크한 트랙이 모두 비어 있습니다.');txt(status,'리전이 있는 트랙을 체크하거나 전체 보기를 누르세요.')}
    };
    const forget=()=>{if(file){const old=file;setTimeout(()=>URL.revokeObjectURL(old),60000);file=''}link.hidden=true;link.removeAttribute('href')};
    const stopTask=()=>{
       if(task){task.terminate();if(exporter===task)exporter=null;task=null}
       if(script)URL.revokeObjectURL(script);script='';
       if(panel.isConnected)ready();if(opened)refreshTools()
    };
    dialog.addEventListener('close',()=>{stopTask();forget()},{once:true});
    row.onchange=()=>{forget();ready();txt(status,'내보낼 형식을 선택하세요.')};
    abort.onclick=()=>{stopTask();txt(status,'내보내기를 중지했습니다.')};
    for(const b of buttons)b.onclick=()=>{
      if(task||!switchPossible())return;
      forget();
      const mode=b.dataset.export,r=+row.value;
      const clips=['wav','midi'].includes(mode)?TrackFiles.regions(p,r):p.clips.filter(c=>candidates.includes(c.row));
      const ids=[...new Set(clips.map(c=>c.src))];
      const media=ids.map(id=>{
         const m=bank.get(id);
         if(mode==='midi'||mode==='native'&&m.score&&!clips.some(c=>c.src===id&&p.tracks[c.row].kind!=='midi'))return {id,score:m.score};
         return {id,sr:m.sr,pcm:m.pcm,...(mode==='native'&&m.score?{score:m.score}:{})}
      });
      try{
         script=blobURL(SongDSP.toString()+'\n'+makeTrackFiles.toString()+'\n('+trackFileWorker.toString()+')()');
         const worker=exporter=task=new Worker(script);
         bar.value=0;ready();q('#songWav').disabled=true;txt(status,'내보내는 중…');
         worker.onmessage=({data})=>{
            if(worker!==task)return;
            if(data.progress!=null){bar.value=data.progress;txt(status,Math.floor(data.progress*100)+'% · '+data.label);return}
            stopTask();
            if(data.error){txt(status,data.error);return}
            file=URL.createObjectURL(data.blob);link.href=file;link.download=data.name;
            link.hidden=false;txt(link,'파일 저장 · '+(data.blob.size<104858?(data.blob.size/1024).toFixed(1)+' KiB':(data.blob.size/1048576).toFixed(1)+' MiB'));
            txt(status,data.name+' 준비 완료');
            if(mode==='mix'){
               history.unshift({name:data.name,blob:data.blob,duration,size:data.blob.size,url:URL.createObjectURL(data.blob)});
               txt($('#recCount'),history.length)
            }
            link.scrollIntoView({block:'nearest'});link.focus({preventScroll:true})
         };
         worker.onerror=()=>{if(worker!==task)return;stopTask();txt(status,'파일을 만들지 못했습니다. 기기의 여유 공간을 확인하세요.')};
         worker.postMessage({project:p,media,mode,row:r,selection:filtered?candidates:null})
      }catch(e){stopTask();txt(status,e.message)}
    };
    ready()
 }

 function micMenu(){
   if(!switchPossible())return;
   if(!navigator.mediaDevices?.getUserMedia){toast('마이크는 HTTPS와 녹음 권한이 필요합니다.');return}
   if(p.tracks.length>=16){toast('빈 트랙 공간이 필요합니다. 트랙 수를 줄이세요.');return}
   const startAt=cursor;if(playTarget||state.playing){playTarget=false;post('pause')}
   modal('마이크 · 새 트랙 녹음',`<p>현재 재생 위치부터 반주를 들으며 마이크 소리만 새 트랙으로 녹음합니다. 녹음 중에는 구간 반복을 끕니다. 스피커 소리가 함께 들어가지 않도록 헤드폰을 사용하세요.</p><p>녹음 시작을 누르면 기기의 마이크 권한을 요청합니다. 트랙 녹음을 다시 누르거나 화면을 바꾸면 녹음을 마칩니다. 한 번에 최대 5분입니다.</p>
   <button id="takeStart" class="soft ok">녹음 시작</button><p id="micErr" class="warn"></p>`);
   const go=$('#takeStart'),err=$('#micErr');
   go.onclick=async()=>{
     go.disabled=true;let stream;
     try{
       await wake();if(!node)throw Error('오디오 엔진을 확인하세요.');
       const maxFrames=Math.floor(Math.min((T.maxBytes-usedBytes())/4,audio.sampleRate*300));
       if(maxFrames<audio.sampleRate||startAt>599)throw Error('녹음할 공간이 부족합니다.');
       stream=await InputBus.open(endTake);
       if(!dialog.open||!go.isConnected||!opened){stream.stop();return}
       
       mic={stream,chunks:[],stopping:false};
       
       dialog.close();post('pause');post('seek',startAt);msg({kind:'song',op:'take',maxFrames});follow=true;
       q('#songMic').classList.add('rec');txt(q('#songMic span'),'녹음 종료');refreshTools();
       toast('마이크 녹음 시작 · 트랙 녹음을 다시 누르면 종료합니다.')
     }catch(e){
       stream?.stop();go.disabled=false;
       txt(err,e.name==='NotAllowedError'?'마이크 권한이 허용되지 않았습니다.':e.message)
     }
   }
 }
 function endTake(){
   if(!mic||mic.stopping)return;
   mic.stopping=true;post('pause');mic.stream.stop()
 }
 function receiveTake(m){
   if(!mic)return;
   mic.chunks.push(m.pcm);
   if(!m.done)return;
   const take=mic;mic=null;
   take.stream.stop();
   q('#songMic').classList.remove('rec');txt(q('#songMic span'),'트랙 녹음');
   const pcm=new Int16Array(take.chunks.reduce((n,c)=>n+c.length,0));
   let ptr=0;for(const c of take.chunks){pcm.set(c,ptr);ptr+=c.length}
   if(pcm.length<m.sr*.02){toast('마이크 입력이 너무 짧습니다.');if(opened)refreshTools();return}
   try{insert([T.media('Mic '+(1+p.clips.length),pcm,m.sr)],'new',m.start);toast('새 마이크 트랙을 추가했습니다.')}
   catch(e){error(e);download(wav([pcm],pcm.length/2,m.sr),'Mic.wav')}
 }
 let ccChange=null;
 function releasePickup(){
   ccChange=null;
   for(const key of Object.keys(mappings))if(mappings[key].startsWith('a.av')){touched.delete(key);lastCC.delete(key)}
 }
 function mapName(k){
   const names={play:'재생 / 일시정지',stop:'정지',start:'처음으로',cycle:'구간 반복',click:'메트로놈',av16:'전체 음량'};
   if(names[k])return '멀티트랙 · '+names[k];
   const vol=k.startsWith('av'),row=+k.slice(vol?2:1)+1;
   return '멀티트랙 '+row+' · '+(vol?'음량':k[0]==='m'?'음소거':'솔로')
 }
 function midiLevel(k,v,key){
   if(!p||ioBusy||grab||dialog.open||mic)return;
   const r=+k.slice(2),master=r===16,max=master?1.25:1.5;
   if(!master&&!p.tracks[r])return;
   const cur=(master?p.volume:p.tracks[r].gain)/max,prev=lastCC.get(key)??v;
   lastCC.set(key,v);
   if(!touched.has(key)&&Math.abs(cur-v)>.04&&(prev-cur)*(v-cur)>0)return;
   touched.add(key);
   const gain=Math.round(v*max*100)/100,now=performance.now();
   if((master?p.volume:p.tracks[r].gain)===gain)return;
   if(ccChange?.key!==key||ccChange.before!==undo.at(-1)||now-ccChange.at>550){
      const before=T.copy(p);remember(before);ccChange={key,before,at:now};
      if(opened)refreshTools()
   }
   ccChange.at=now;
   if(master)p.volume=gain;else p.tracks[r].gain=gain;
   if(opened)(master?q('#songGain'):$('.trackGain input',heads.children[r])).value=gain;
   send()
 }
 function midi(k){
   if(!p||grab||dialog.open||ioBusy)return;
   if(k==='stop'){stop();return}
   if(mic)return;
   if(k==='play'){play();return}
   if(k==='start'){seek(0);follow=true;if(opened)board.scrollLeft=0;return}
   if(k==='cycle'||k==='click'){act(()=>{p[k]=!p[k]});return}
   const t=p.tracks[+k.slice(1)],field=k[0]==='m'?'mute':'solo';
   if(t&&/^[ms]\d+$/.test(k))act(()=>{t[field]=!t[field]})
 }
 function showPiano(convert,score=false){
   if(!switchPossible())return;
   if(playTarget||state.playing){post('pause');playTarget=false}
   const t=p.tracks[activeRow],clip=current()||(t.kind==='midi'&&TrackFiles.regions(p,activeRow).find(c=>cursor>=c.t&&cursor<c.t+c.len))||null;
   const editable=!!canEdit(clip),source=clip?bank.get(clip.src):null;
   if(convert&&(!clip||editable||t.kind==='frozen'))return;
   const trimmed=editable&&(clip.rev||clip.rate!==1||clip.off>0||Math.abs(clip.len-T.duration(source))>1e-5);
   const target=!clip&&t.kind==='midi'?activeRow:null;
   Piano.enter({clip:editable||convert?clip:null,source:editable||convert?source:null,bpm:p.bpm,
     at:snap(cursor),whole:editable,trimmed,fresh:!editable,row:target},convert,score)
 }
 function applyScore(m,replace,id,where,target){
    if(!opened||!p||mic||ioBusy)throw Error('멀티트랙에서 다시 시도하세요.');
    if(replace){
       commit(()=>{
          const c=p.clips.find(n=>n.id===id);
          if(!canEdit(c))throw Error('편집할 MIDI 리전이 없습니다.');
          const full=!c.off&&Math.abs(c.len*c.rate-T.duration(bank.get(c.src)))<.0001;
          const len=full?T.duration(m)/c.rate:Math.min(c.len,(T.duration(m)-c.off)/c.rate);
          if(len<.01)throw Error('편집한 곡이 리전의 원본 시작점보다 짧습니다.');
          Object.assign(c,{name:m.name,src:m.id,len,fi:Math.min(c.fi,len),fo:Math.min(c.fo,len)});
          return c
       },[m])
    }else insert([m],target==null?'new':'here',where,[],target);
    return current().id
 }
 function fit(){if(opened){paint();if(current()){board.scrollTop=Math.max(0,activeRow*rows.children[0].offsetHeight-30);board.scrollLeft=Math.max(0,current().t*pps-35)}}}
 function keyboard(e){
   if(e.altKey||e.target.closest('select,textarea,[contenteditable],input:not([type=range])'))return false;
   const mod=e.ctrlKey||e.metaKey;
   let fn;
   if(mod){
      if(e.code==='KeyZ')fn=()=>rewind(e.shiftKey);
      if(e.code==='KeyY')fn=()=>rewind(true);
      if(e.code==='KeyD')fn=()=>act(()=>T.copies(p,activeClip));
      if(e.code==='KeyS')fn=fileMenu;
      if(e.code==='KeyC')fn=()=>{if(current()){clipboard={...current()};toast('클립을 복사했습니다. 빈 곳을 누른 뒤 붙여넣으세요.')}};
      if(e.code==='KeyV')fn=()=>act(()=>{
         if(!clipboard||!bank.has(clipboard.src))throw Error('먼저 클립을 복사하세요.');
         const c={...clipboard,id:T.uid(),row:activeRow,t:snap(cursor)};p.clips.push(c);return c
      })
   }else{
      if(e.code==='Space')fn=play;
      if(e.code==='KeyS')fn=splitHere;
      if(e.code==='Delete'||e.code==='Backspace')fn=erase;
      if(e.code==='Escape')fn=()=>workspace('Deck');
      if(e.code==='Home')fn=()=>{seek(0);board.scrollLeft=0};
      if(['ArrowLeft','ArrowRight'].includes(e.code)&&!e.target.closest('input'))fn=()=>seek(cursor+(e.code==='ArrowRight'?1:-1)*(p.snap*beat()||.05))
   }
   if(fn){e.preventDefault();if(!e.repeat||e.code.startsWith('Arrow'))fn()}
   return true
 }
 function ensureProject(){
   if(!loaded){build();loaded=true}
   if(!p)reset({p:T.empty(),bank:new Map()})
 }
 function saved(){
   const song=p?{p,bank}:T.demo(true);
   return {file:T.pack(song.p,song.bank),cursor,scale,activeClip,activeRow,panelWidth,auto,follow,checked:[...checked]}
 }
 function restoreProject(next,name){
   if(!loaded){build();loaded=true}
   reset(next?.song||{p:T.empty(name),bank:new Map()});
   if(next){
     if(p.clips.some(c=>c.id===next.activeClip))activeClip=next.activeClip;else if(!next.activeClip)activeClip='';
     activeRow=clamp(next.activeRow,0,p.tracks.length-1);
     for(const id of next.checked||[])checked.add(id);
     panelWidth=next.panelWidth;scale=next.scale;auto=!!next.auto;follow=!!next.follow;seek(next.cursor);paint()
   }
 }
 return {saved,restoreProject,get busy(){return !!(mic||ioBusy||exporter)},markSaved(){dirty=false;if(p&&opened)refreshTools()},
   addLoops(list){if(!switchPossible())throw Error('먼저 멀티트랙 작업을 종료하세요.');ensureProject();insert(list,'new',0)},
   findClip(id){const clip=p.clips.find(c=>c.id===id);return {clip,source:clip?bank.get(clip.src):null}},
   get open(){return opened},get running(){return !!mic||state.playing},get dirty(){return dirty},enter,close,frame,receive,receiveTake,keyboard,stop,mapName,midiLevel,midi,applyScore,fit}
})();

