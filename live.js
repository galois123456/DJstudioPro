'use strict';
// Live performance surface. State comes back from the audio engine, including queued launches.
const Live=(()=>{
const root=$('#live'),tab=$('#showLive'),kit=LiveKit;
const rack={i:4,fx:freshFX(),fxPage:0};
const opt=(v,title,sel=false)=>`<option value="${v}" ${sel?'selected':''}>${sanitize(title)}</option>`;
const range=(v,min,max,step,label)=>`<input aria-label="${sanitize(label)}" type="range" min="${min}" max="${max}" step="${step}" value="${v}">`;
const textBtn=(id,text,cla='')=>`<button id="${id}" class="soft ${cla}">${text}</button>`;
const seq=n=>Array.from({length:n},(_,i)=>i);
const index=i=>String(i+1).padStart(2,'0'),pct=v=>Math.round(v*100)+'%';
const command=(c,id=0,a=0,b=0)=>msg({kind:'live',c,id,a,b});
let set,defaults,ready,opening=false,opened=false,editing=false,follow=-1,dirty=false,clipboard=null,undo=null,slot=0;
let state=new Float64Array(40),buttons=[],lanes=[],columns=[],ui={},taps=[];
state[3]=state[4]=state[5]=state[7]=-1;
for(let j=0;j<8;j++){state[8+j*4]=-1;state[9+j*4]=-2}
function error(e){toast(e?.message||'작업을 완료하지 못했습니다.')}
function setMix(r){
 const t=set.rows[r];command(6,r,t.gain,t.pan);command(7,r,+t.mute,+t.solo);
}
function controls(){
 command(5,0,set.bpm,set.quant);command(8,0,set.volume,+set.keep);
 command(9,0,follow);set.rows.forEach((_,j)=>setMix(j));
}
function transfer(clips,reset=false){
 return Remix.io({kind:'liveBatch',clips,reset},clips.filter(c=>c.data).map(c=>c.data.buffer))
}
async function replace(next){
 const clips=next.cells.map((c,i)=>kit.pack(c,i));
 await transfer(clips,true);
 set=next;follow=-1;editing=false;undo=null;dirty=false;controls();
 for(const key of Object.keys(mappings))if(mappings[key].startsWith('l.lv')){touched.delete(key);lastCC.delete(key)}
 if(opened)draw()
}
function init(){
 wake();
 if(!ready){
   defaults=kit.demo(Remix.synth);
   const base={...defaults,cells:defaults.cells.slice(),rows:defaults.rows.map(t=>({...t})),scenes:defaults.scenes.slice()};
   set=base;opening=true;
   ready=replace(base).catch(e=>{ready=null;throw e}).finally(()=>{opening=false})
 }
 return ready
}
function open(){
 cancelPointers();opened=true;editing=false;
 Windows.shell('Live').classList.add('loopView');marked(tab,true);

 if(!ready)root.innerHTML='<div class="preparing">라이브 세트 준비 중…</div>';
 init().then(()=>{if(opened&&!$('#loopBoard'))draw();else if(opened){mode();reflectFX(rack)}}).catch(e=>{
   root.innerHTML='<div class="preparing">라이브 세트를 열지 못했습니다. 덱을 누른 뒤 다시 열어 주세요.</div>';error(e)
 })
}
function close(){
 cancelPointers();opened=false;Windows.shell('Live').classList.remove('loopView');marked(tab,false);

}

function stop(){if(ready)command(3)}
function firstScene(){
 if(!set)return -1;
 for(let col=0;col<8;col++)if(set.cells.some((c,j)=>c&&j%8===col))return col;
 return -1
}
function toggleRun(){
 if(state[0]){stop();return}
 if(!ready||opening){toast('라이브 세트를 준비하고 있습니다.');return}
 const col=firstScene();
 if(col<0){toast('빈 세트입니다. 셀의 ＋를 눌러 음원을 넣으세요.');return}
 wake();scene(col)
}
function checkClock(){
 if(follow>=0&&follow<4){
    const d=decks[follow];
    if(!d.st[1]||d.rev||d.loading){toast(lettr(follow)+' 덱을 먼저 정방향으로 재생하세요.');return false}
 }
 if(follow===4&&Remix.drum!==1){toast('리믹스에서 드럼 머신을 먼저 재생하세요.');return false}
 return true
}
function launch(i){
 if(!set.cells[i]){if(opened)editCell(i);return}
 if(checkClock())command(0,i)
}
function scene(i){
 if(!set.cells.some((c,j)=>c&&j%8===i)){toast('빈 장면입니다. 셀의 ＋를 눌러 소리를 넣으세요.');return}
 if(checkClock())command(1,i)
}
function tapTempo(){
 let t=performance.now();if(t-taps.at(-1)>1600)taps=[];
 taps.push(t);if(taps.length>7)taps.shift();
 if(taps.length>1){
   set.bpm=clamp(Math.round(60000*(taps.length-1)/(t-taps[0])*10)/10,40,240);
   if($('#loopBPM'))$('#loopBPM').value=set.bpm;command(5,0,set.bpm,set.quant);dirty=true
 }
}
function hit(el,fn){
 // Wide grids launch at touch-down. On a scrolled grid a swipe must not trigger audio.
 const scrollable=()=>el.matches('.loopCell,.launchCol')&&el.ownerDocument.defaultView.matchMedia('(max-width:765px)').matches;
 el.addEventListener('pointerdown',e=>{
   if(e.button!==0||el.disabled||scrollable())return;
   e.preventDefault();
   const focus=el.ownerDocument.activeElement;if(focus?.matches('input,select'))focus.blur();
   fn()
 });
 el.onclick=e=>{if(!el.disabled&&(scrollable()||(!e.detail&&!e.pointerType)))fn()}
}
function preview(canvas,c,color){
 if(!canvas||!c)return;
 let w=canvas.width=340,h=canvas.height=88,ctx=canvas.getContext('2d');
 ctx.fillStyle=color;
 if(c.notes){
   const pitches=c.notes.map(n=>n[2]),lo=Math.min(...pitches),hi=Math.max(...pitches);
   for(const [a,len,n,v] of c.notes){
      const y=(hi===lo?.5:(hi-n)/(hi-lo))*(h-15)+2;
      ctx.globalAlpha=.55+v*.45;ctx.fillRect(w*a/c.beats,y,Math.max(6,w*len/c.beats-3),11)
   }
 }else{
   const n=c.pcm.length/2,first=Math.floor(c.from*n),span=(c.to-c.from)*n;
   let peaks=[],peak=1;
   for(let i=0;i<85;i++){
      let a=0,st=first+Math.floor(i*span/85),end=first+Math.floor((i+1)*span/85);
      for(let j=st;j<end;j+=Math.max(1,Math.floor((end-st)/84)))a=Math.max(a,Math.abs(c.pcm[2*j]),Math.abs(c.pcm[2*j+1]));
      peak=Math.max(a,peak);peaks.push(a)
   }
   if(c.reverse)peaks.reverse();
   peaks.forEach((v,i)=>{const high=Math.max(2,Math.sqrt(v/peak)*(h-4));ctx.fillRect(i*4,(h-high)/2,3,high)})
 }
}
const timing=[[0,'즉시'],[.25,'¼박'],[.5,'½박'],[1,'1박'],[2,'2박'],[4,'1마디'],[8,'2마디'],[16,'4마디']];
function cellHTML(r,k){
 const id=8*r+k,c=set.cells[id],kind=c?.notes?'MIDI':'AUDIO';
 const info=c?c.name+' · '+kind+' · '+c.beats+'박'+(c.once?' · 한 번':' · 반복'):'빈 셀 추가';
 return `<button class="loopCell ${c?'':'vacant'}" data-lc="${id}" data-map="l.c${id}" style="--tone:${kit.colors[r]}" aria-label="${sanitize(set.rows[r].name+' '+(k+1)+'열 '+info)}" title="${sanitize(info)}">
 ${c?`<span class="clipInk"></span><span class="clipLabel"><b>${sanitize(c.name)}</b><small>${c.once?'1×':c.beats+'♩'}</small></span><canvas></canvas><i class="clipNeedle"></i><i class="clipCue"></i>`:icon('plus')}</button>`
}
function draw(){
 const tempoOptions=[[-1,'자체 BPM'],...[0,1,2,3].map(i=>[i,lettr(i)+' 덱 동기화']),[4,'드럼 동기화']];
 root.innerHTML=`<div class="loopHead">
  <div class="loopBrand"><b>LIVE LOOPS</b><span id="setName">${sanitize(set.name)}</span></div>
  <div class="beatClock" aria-label="마디와 박자"><b id="beatValue">001.1</b><div>${'<i></i>'.repeat(4)}</div></div>
  <button id="loopStop" data-map="l.stop" class="stopKey readyKey">${icon('play')} 재생</button>
  <div class="loopTempo"><input id="loopBPM" type="number" min="40" max="240" step="0.1" value="${set.bpm}" aria-label="라이브 BPM"><span>BPM</span></div>
  <button id="loopTap" title="여러 번 눌러 템포 지정" data-map="l.tap">TAP</button>
  <select id="loopSync" aria-label="동기화 기준">${tempoOptions.map(([n,s])=>opt(n,s,n===follow)).join('')}</select>
  <label class="loopQuant">전환<select id="loopQuant" aria-label="전환 간격">${timing.map(([n,s])=>opt(n,s,n===set.quant)).join('')}</select></label>
  <div class="loopFlex"></div>
  <button id="liveFX" title="라이브 루프 전용 이펙터">FX</button>
  <button id="setMenu">${icon('save')} 세트</button>
 </div>
 <div class="loopViewport">
 <div id="loopBoard">
  <div class="loopCorner"><span>TRACK</span><span>SCENE ${icon('right')}</span></div>
  ${set.scenes.map((s,k)=>`<button class="launchCol" data-col-live="${k}" data-map="l.s${k}" aria-label="장면 ${k+1} ${sanitize(s)}"><span>${icon('play')}${index(k)}</span><b>${sanitize(s)}</b></button>`).join('')}
  ${set.rows.map((row,r)=>`<div class="loopRow" style="--tone:${kit.colors[r]}">
    <button class="lTrack" title="트랙 이름과 팬 조절" aria-label="${sanitize(row.name)} 트랙 설정"><i></i><b>${sanitize(row.name)}</b></button>
    <button class="lMute" data-map="l.m${r}" aria-label="${sanitize(row.name)} 음소거">M</button>
    <button class="lSolo" data-map="l.o${r}" aria-label="${sanitize(row.name)} 솔로">S</button>
    <button class="lStop" data-map="l.x${r}" aria-label="${sanitize(row.name)} 트랙 정지">${icon('stop')}</button>
    <div class="lVolume" data-map="l.lv${r}">${range(row.gain,0,1.5,.01,row.name+' 볼륨')}<i></i></div></div>
    ${seq(8).map(k=>cellHTML(r,k)).join('')}`).join('')}
 </div></div>
 <div class="loopFoot">
   <button id="loopEdit">${icon('pen')} 셀 편집</button>
   <button id="loopUndo" title="마지막 셀 편집 되돌리기" ${undo?'':'disabled'}>되돌리기</button>
   <span id="loopHint"></span><div class="loopFlex"></div>
   <button id="cancelLaunch">예약 취소</button>
   <label class="loopGain" data-map="l.lv8">${icon('volume')} 루프${range(set.volume,0,1.25,.01,'라이브 루프 전체 음량')}<output>${pct(set.volume)}</output></label>
 </div>`;
 buttons=$$('[data-lc]',root);lanes=$$('.loopRow',root);columns=$$('.launchCol',root);
 ui={num:$('#beatValue'),dots:$$('.beatClock i'),bpm:$('#loopBPM'),hint:$('#loopHint'),sync:$('#loopSync'),cancel:$('#cancelLaunch'),board:$('#loopBoard')};
 for(const [i,b] of buttons.entries()){
   if(set.cells[i])preview($('canvas',b),set.cells[i],kit.colors[i>>3]);
   hit(b,()=>{if(editing)editCell(i);else launch(i)})
 }
 columns.forEach((b,j)=>hit(b,()=>editing?editScene(j):scene(j)));
 lanes.forEach((el,r)=>{
   const row=set.rows[r];
   $('.lTrack',el).onclick=()=>editTrack(r);
   $('.lMute',el).onclick=()=>toggle(r,'mute');
   $('.lSolo',el).onclick=()=>toggle(r,'solo');
   hit($('.lStop',el),()=>command(2,r));
   el._meter=$('.lVolume i',el);
   $('input',el).oninput=e=>{row.gain=+e.target.value;setMix(r);dirty=true};
   flags(r)
 });
 ui.run=$('#loopStop');hit(ui.run,toggleRun);hit($('#loopTap'),tapTempo);
 ui.bpm.onchange=e=>{set.bpm=clamp(+e.target.value||120,40,240);e.target.value=set.bpm;dirty=true;command(5,0,set.bpm,set.quant)};
 ui.sync.onchange=e=>{follow=+e.target.value;command(9,0,follow);syncUI()};
 $('#loopQuant').onchange=e=>{set.quant=+e.target.value;dirty=true;command(5,0,set.bpm,set.quant)};
 $('#loopEdit').onclick=()=>{editing=!editing;mode()};
 $('#loopUndo').onclick=async()=>{
   if(!undo)return;
   const item=undo;try{await changeClip(item.id,item.c,false)}catch(e){error(e)}
 };
 $('#setMenu').onclick=setMenu;
 ui.cancel.onclick=()=>command(4);
 $('.loopGain input').oninput=e=>{set.volume=+e.target.value;txt($('.loopGain output'),pct(set.volume));dirty=true;command(8,0,set.volume,+set.keep)};
 $('#liveFX').onclick=()=>{
    modal('라이브 루프 · FX','<div class="liveRack" id="liveRack"></div><p>왼쪽 위 1번부터 순서대로 적용합니다. 효과를 추가해도 직접 켜기 전에는 소리가 바뀌지 않습니다.</p>');
    displayRack(rack)
 };
 mode();syncUI();reflectFX(rack);frame()
}
function syncUI(){
 ui.bpm.disabled=follow>=0;$('#loopTap').disabled=follow>=0;
 if(follow<0)ui.bpm.value=set.bpm
}
function flags(r){
 const el=lanes[r];if(!el)return;
 const t=set.rows[r];marked($('.lMute',el),t.mute);marked($('.lSolo',el),t.solo);
}
function toggle(r,key){
 let t=set.rows[r];t[key]=!t[key];setMix(r);flags(r);dirty=true
}
function mode(){
 marked($('#loopEdit'),editing);if(ui.board)ui.board.classList.toggle('editing',editing);
 $('#loopEdit').innerHTML=editing?'편집 완료':icon('pen')+' 셀 편집';
}

function frame(){
 const active=!!state[0],armed=state[7]>=0;
 $('i',tab).hidden=!active;
 if(!opened||!ui.num||opening)return;
 if(ui.run._running!==active){
    ui.run._running=active;
    ui.run.innerHTML=icon(active?'stop':'play')+(active?' 정지':' 재생');
    ui.run.classList.toggle('readyKey',!active);
    ui.run.title=active?'라이브 루프 전체 정지':'맨 왼쪽 장면 재생';
    ui.run.setAttribute('aria-label',ui.run.title)
 }
 const beat=state[1]+1e-7,b=Math.floor(beat),count=Math.floor(b/4)+1;
 txt(ui.num,String(count).padStart(3,'0')+'.'+(b%4+1));
 if(follow>=0)ui.bpm.value=+state[2].toFixed(2);
 ui.sync.disabled=active;ui.cancel.disabled=!armed;
 ui.dots.forEach((el,j)=>el.classList.toggle('pulse',active&&b%4===j));
 let hint=editing?'편집할 셀 또는 장면 제목을 누르세요.':state[0]===2?'동기화 대상 재생 대기 중':armed?
   (state[4]>=0?set.scenes[state[4]]+' · ':'')+'전환까지 '+Math.max(0,state[7]-beat).toFixed(1)+'박':
   active?(state[3]>=0?'장면 '+index(state[3])+' · '+set.scenes[state[3]]:'개별 셀 연주 중'):'장면 제목 또는 셀을 눌러 연주하세요.';
 txt(ui.hint,hint);ui.hint.classList.toggle('queue',armed);
 columns.forEach((el,k)=>{
   el.classList.toggle('playing',state[3]===k);el.classList.toggle('queued',state[4]===k)
 });
 const solo=set.rows.some(t=>t.solo);
 lanes.forEach((el,r)=>{
    const base=8+4*r,now=state[base],next=state[base+1],pos=state[base+2],silent=set.rows[r].mute||solo&&!set.rows[r].solo;
    el._meter.style.transform='scaleX('+Math.min(1,Math.sqrt(state[base+3]))+')';
    if(el._now!==now||el._next!==next||el._silent!==silent){
       el._now=now;el._next=next;el._silent=silent;
       for(let k=r*8;k<(r+1)*8;k++){
         const key=buttons[k],playing=now===k,queued=next===k||playing&&next===-1;
         marked(key,playing);key.classList.toggle('queued',queued);
         key.classList.toggle('stopping',playing&&next===-1);
         key.classList.toggle('quiet',silent);
       }
       el.classList.toggle('flow',now>=0)
    }
    if(now>=0)buttons[now].style.setProperty('--progress',(100*pos).toFixed(2)+'%');
 })
}
function editScene(col){
 modal('장면 '+index(col),`<label class="row">장면 이름<input id="sceneName" maxlength="22" value="${sanitize(set.scenes[col])}"></label>
 <p>이 열에 있는 셀을 한 번에 시작합니다. 비어 있는 칸의 동작은 세트 메뉴에서 바꿀 수 있습니다.</p>
 ${textBtn('sceneSave','적용','ok')}`);
 $('#sceneSave').onclick=()=>{set.scenes[col]=$('#sceneName').value.trim()||'Scene '+index(col);dirty=true;dialog.close();draw()}
}
function editTrack(r){
 const t=set.rows[r];
 modal('트랙 '+index(r),`<label class="row">이름<input id="laneName" maxlength="24" value="${sanitize(t.name)}"></label>
 <label class="row">팬 ${range(t.pan,-1,1,.01,'좌우 팬')}<output id="lanePan"></output></label>
 <p>트랙 이름과 좌우 위치는 이 행의 모든 셀에 적용됩니다.</p>${textBtn('laneSave','적용','ok')}`);
 const pan=$('input[type=range]',content);
 pan.oninput=()=>{const v=+pan.value;txt($('#lanePan'),v?(v<0?'L ':'R ')+Math.round(Math.abs(v)*100):'중앙')};pan.oninput();
 $('#laneSave').onclick=()=>{t.name=$('#laneName').value.trim()||'Track '+index(r);t.pan=+pan.value;setMix(r);dirty=true;dialog.close();draw()}
}
async function changeClip(id,c,remember=true){
 const prior=set.cells[id];
 await transfer([kit.pack(c,id)]);
 undo=remember?{id,c:prior}:null;set.cells[id]=c;dirty=true;
 if(opened)draw();
}
function nearest(sec){return clamp(2**Math.round(Math.log2(Math.max(.25,sec*state[2]/60))),.25,64)}
function loadAudio(name,pcm,sr,beats){
 if(!pcm.length)throw Error('빈 구간입니다.');
 if(pcm.length>sr*64)throw Error('한 셀은 32초까지 지원합니다. 덱에서 더 짧은 루프를 선택하세요.');
 return kit.audioClip(name.slice(0,60),pcm,sr,clamp(beats||nearest(pcm.length/2/sr),.25,64))
}
async function fileClip(file){
 const name=file.name.replace(/\.[^.]+$/,'');
 if(/\.(mid|midi)$/i.test(file.name)){
    if(file.size>5*1024*1024)throw Error('5 MiB 이내의 MIDI 파일을 선택하세요.');
    return kit.parseMidi(await file.arrayBuffer(),name.slice(0,60))
 }
 if(file.size>120*1024*1024)throw Error('120 MiB 이내의 음원을 선택하세요.');
 await wake();const d=await audio.decodeAudioData(await file.arrayBuffer());
 const n=Math.min(d.length,32*d.sampleRate),pcm=new Int16Array(2*n);
 const left=d.getChannelData(0),right=d.getChannelData(d.numberOfChannels>1?1:0);
 for(let j=0;j<n;j++){
   pcm[j*2]=clamp(left[j]*32767,-32768,32767);pcm[j*2+1]=clamp(right[j]*32767,-32768,32767)
 }
 return loadAudio(name,pcm,d.sampleRate)
}
function editCell(id){
 if(dialog.open)return;
 const old=set.cells[id],row=id>>3,col=id%8;
 let c=old?{...old}:null,busy=false;
 const src=decks.find(d=>d.st[3])||decks.find(d=>d.stems)||decks[active[0]];
 modal('셀 편집 · '+set.rows[row].name+' / '+index(col),`<div class="clipSources">
  ${textBtn('clipFile',icon('folder')+' 파일')}
  ${textBtn('clipDeck','덱 루프')}
  ${textBtn('clipPad','샘플러')}
  ${textBtn('clipStem','AI 파트')}
  <input type="file" id="clipPick" accept="audio/*,.wav,.mp3,.m4a,.aif,.aiff,.flac,.mid,.midi" hidden>
 </div><div id="clipSource"></div><div id="clipBody"></div>
 <div class="clipTools">${textBtn('clipCopy','복사')}${textBtn('clipPaste','붙여넣기')}${textBtn('clipRestore','기본음')}${textBtn('clipRemove','지우기','danger')}</div>
 <p class="warn" id="clipMsg"></p>${textBtn('clipApply','셀에 적용','ok')}`);
 const status=$('#clipMsg'),apply=$('#clipApply'),area=$('#clipSource'),body=$('#clipBody');
 const err=s=>txt(status,s);
 function hold(flag){
   busy=flag;
   for(const b of $$('.clipSources button,.clipTools button,#clipSource button,#clipApply',content))b.disabled=flag;
   if(!flag)enable()
 }
 function enable(){
   $('#clipCopy').disabled=!c;$('#clipPaste').disabled=!clipboard;
   $('#clipRestore').disabled=!defaults.cells[id];$('#clipRemove').disabled=!c;
   apply.disabled=!c&&!old;txt(apply,c?'셀에 적용':old?'셀 비우기':'소리를 선택하세요')
 }
 function fill(){
    enable();
    if(!c){
      body.innerHTML=old?'<p>적용하면 이 칸을 비웁니다. 되돌리기로 마지막 편집을 복구할 수 있습니다.</p>':'<p>오디오 파일, MIDI 파일, 덱 루프, 샘플 또는 분리한 파트를 선택하세요. 오디오 파일은 앞 32초까지 가져옵니다.</p>';return
    }
    body.innerHTML=`<div class="clipMeta"><b>${c.notes?'MIDI · '+c.notes.length+'음':'AUDIO · '+(c.pcm.length/(2*c.sr)).toFixed(2)+'초'}</b><input type="text" aria-label="셀 이름" maxlength="60" id="clipName" value="${sanitize(c.name)}"></div>
     <div class="clipScope"><canvas></canvas></div>
     <div class="clipParams">
     <label>길이 (박)<input type="number" id="clipBeats" step=".25" min=".25" max="64" value="${c.beats}"></label>
     <label>재생<select id="clipMode">${opt(0,'반복',!c.once)}${opt(1,'한 번',c.once)}</select></label>
     <label>음량 <output id="clipLevel"></output>${range(c.gain,0,2,.01,'셀 음량')}</label>
     ${c.notes?`<label>악기<select id="clipVoice">${kit.voices.slice(1).map((v,k)=>opt(k+1,v,k+1===c.voice)).join('')}</select></label>
     <label>이조 (반음)<input id="clipTrans" type="number" step="1" min="-24" max="24" value="${c.transpose}"></label>`:
     `<label>재생 방향<select id="clipReverse">${opt(0,'정방향',!c.reverse)}${opt(1,'역방향',c.reverse)}</select></label>
     <label>시작 <output id="clipFrom"></output>${range(c.from,0,1,.0001,'셀 시작')}</label>
     <label>끝 <output id="clipTo"></output>${range(c.to,0,1,.0001,'셀 끝')}</label>`}
     </div><p>${c.notes?'세트 BPM에 맞춰 연주합니다. 설정한 길이를 넘는 음표는 잘립니다.':'지정한 길이에 맞춰 재생 속도와 음높이가 함께 바뀝니다. 4박이 한 마디입니다.'}</p>`;
    const update=()=>{
       if(!c.notes){
         let sec=c.pcm.length/(c.sr*2);
         txt($('#clipFrom'),(sec*c.from).toFixed(3)+'s');txt($('#clipTo'),(sec*c.to).toFixed(3)+'s')
       }
       txt($('#clipLevel'),pct(c.gain));preview($('canvas',body),c,kit.colors[row])
    };
    const sliders=$$('input[type=range]',body);
    sliders[0].oninput=e=>{c.gain=+e.target.value;update()};
    $('#clipName').oninput=e=>c.name=e.target.value;
    $('#clipMode').onchange=e=>c.once=!!+e.target.value;
    $('#clipBeats').onchange=e=>{c.beats=clamp(Math.round((+e.target.value||4)*4)/4,.25,64);e.target.value=c.beats;update()};
    if(c.notes){
       $('#clipVoice').onchange=e=>c.voice=+e.target.value;
       $('#clipTrans').onchange=e=>{c.transpose=clamp(Math.round(+e.target.value),-24,24);e.target.value=c.transpose}
    }else{
       $('#clipReverse').onchange=e=>{c.reverse=!!+e.target.value;update()};
       const gap=Math.min(.5,.008*c.sr/c.pcm.length);
       sliders[1].oninput=e=>{c.from=Math.min(+e.target.value,c.to-gap);e.target.value=c.from;update()};
       sliders[2].oninput=e=>{c.to=Math.max(+e.target.value,c.from+gap);e.target.value=c.to;update()}
    }
    update()
 }
 async function take(fn){
    if(busy)return;
    hold(true);err('소리 준비 중…');
    try{
       const result=await fn();if(!dialog.open||!body.isConnected)return;
       c=result;area.replaceChildren();fill();err('셀에 적용을 누르면 편집을 완료합니다.')
    }catch(e){if(body.isConnected)err(e.name==='EncodingError'?'지원하지 않는 파일입니다.':e.message)}
    finally{if(body.isConnected)hold(false)}
 }
 $('#clipFile').onclick=()=>{$('#clipPick').value='';$('#clipPick').click()};
 $('#clipPick').onchange=e=>{const file=e.target.files[0];if(file)take(()=>fileClip(file))};
 function selectSource(type){
    err('');
    const pad=type==='pad',stem=type==='stem';
    const opts=pad?seq(32).map(i=>opt(i,(i<16?'A':'B')+index(i%16)+' · '+Remix.getSlot(i).name)).join(''):
       decks.map(d=>opt(d.i,lettr(d.i)+' · '+(d.track?d.name:'비어 있음'),d===src)).join('');
    area.innerHTML=`<div class="row"><select id="clipInput" aria-label="가져올 소리">${opts}</select>
     ${stem?`<select aria-label="분리 파트" id="clipPart">${['보컬','드럼','베이스','나머지 악기'].map((n,i)=>opt(i,n)).join('')}</select>`:''}
     ${textBtn('collectClip',pad?'패드 가져오기':stem?'파트 가져오기':'루프 가져오기')}</div>
     <p>${pad?'패드에서 지정한 시작과 끝 구간을 복사합니다.':stem?'분리한 구간의 앞 32초까지 사용합니다.':'덱에서 LOOP로 지정한 원곡 구간을 복사합니다. 최대 32초입니다.'}</p>`;
    $('#collectClip').onclick=()=>take(async()=>{
      const i=+$('#clipInput').value;
      if(pad){
         const p=Remix.getSlot(i),a=p.pcm? p : {...p,...Remix.synth(i)};
         const buf=a.pcm.slice(2*Math.floor(a.from*a.pcm.length/2),2*Math.round(a.to*a.pcm.length/2));
         return loadAudio(a.name,buf,a.sr,a.sync)
      }
      let d=decks[i];if(!d.ready||d.loading)throw Error('먼저 덱에 곡을 불러오세요.');
      if(stem){
         if(!d.stems)throw Error('리믹스 → AI 음원 분리에서 해당 덱을 먼저 분석하세요.');
         const n=$('#clipPart'),data=d.stems.parts[+n.value].slice(0,d.sr*64);
         return loadAudio(n.selectedOptions[0].textContent+' · '+d.name,data,d.sr,Math.max(.25,Math.round(data.length/2/d.sr*d.bpm/15)/4))
      }
      if(!d.st[3])throw Error('선택한 덱에서 LOOP를 먼저 켜세요.');
      const start=Math.round(d.st[4]*d.sr),end=Math.round(d.st[5]*d.sr);
      if(end-start>32*d.sr)throw Error('32초 이내로 루프를 줄여 주세요.');
      const pcm=await Remix.getAudio(d,start,end);
      return loadAudio(lettr(i)+' · '+d.name,pcm,d.sr,Math.round((end-start)/d.sr*d.bpm/15)/4)
    })
 }
 $('#clipPad').onclick=()=>selectSource('pad');$('#clipStem').onclick=()=>selectSource('stem');$('#clipDeck').onclick=()=>selectSource('deck');
 $('#clipCopy').onclick=()=>{clipboard={...c};enable();err('복사했습니다. 다른 셀을 열어 붙여넣으세요.')};
 $('#clipPaste').onclick=()=>{c={...clipboard};fill();err('붙여넣었습니다. 적용하면 저장됩니다.')};
 $('#clipRestore').onclick=()=>{c={...defaults.cells[id]};fill();err('기본음으로 되돌렸습니다. 적용하면 저장됩니다.')};
 $('#clipRemove').onclick=()=>{c=null;fill();err('')};
 apply.onclick=async()=>{
    if(busy)return;
    if(c)c.name=c.name.trim()||'Clip '+index(col);
    hold(true);
    try{await changeClip(id,c);if(body.isConnected)dialog.close();toast('셀 편집 완료')}
    catch(e){err(e.message);if(body.isConnected)hold(false)}
 };
 fill()
}

// A portable set contains a length-prefixed JSON directory followed by little-endian PCM.
// Preset data is referenced by ID. Only user sounds need to travel with the file.
function portable(setData=set){
 let body=[],offset=0;
 const cells=setData.cells.map(c=>{
   if(!c)return null;
   const {pcm,...meta}=c;
   if(c.stock!=null)delete meta.notes;
   else if(pcm){meta.offset=offset;meta.samples=pcm.length;offset+=pcm.byteLength;body.push(pcm)}
   return meta
 });
 const json=new TextEncoder().encode(JSON.stringify({...setData,cells,fx:rack.fx,format:'DJL1'}));
 if(offset>128*1024*1024||json.length>4*1024*1024)throw Error('세트의 사용자 음원을 128 MiB 이내로 줄여주세요.');
 const head=new DataView(new ArrayBuffer(8));head.setUint32(0,0x444a4c31);head.setUint32(4,json.length,true);
 return new Blob([head,json,...body],{type:'application/octet-stream'})
}
async function parseFile(file){
 if(file.size<12||file.size>133*1024*1024)throw Error('세트 파일 크기를 확인하세요.');
 const head=new DataView(await file.slice(0,8).arrayBuffer()),sz=head.getUint32(4,true);
 if(head.getUint32(0)!==0x444a4c31||sz>4*1024*1024)throw Error('DJ Studio Pro 세트 파일을 선택하세요.');
 const a=JSON.parse(await file.slice(8,8+sz).text());
 const valid=ok=>{if(!ok)throw Error('세트 형식이나 범위가 올바르지 않습니다.')};
 const num=(x,min,max)=>{valid(Number.isFinite(x)&&x>=min&&x<=max);return x};
 const name=s=>{valid(typeof s==='string'&&s.length<=100);return s};
 const whole=(x,min,max)=>{valid(Number.isInteger(x));return num(x,min,max)};
 valid(a.format==='DJL1'&&Array.isArray(a.rows)&&a.rows.length===8&&Array.isArray(a.scenes)&&a.scenes.length===8&&Array.isArray(a.cells)&&a.cells.length===64);
 const x={name:name(a.name),bpm:num(a.bpm,40,240),quant:num(a.quant,0,16),volume:num(a.volume,0,1.25),keep:!!a.keep,
    rows:a.rows.map(t=>({name:name(t.name),pan:num(t.pan,-1,1),gain:num(t.gain,0,1.5),solo:!!t.solo,mute:!!t.mute})),scenes:a.scenes.map(name),cells:[]};
 valid(timing.some(([q])=>q===x.quant));
 let bytes=0;
 for(const c of a.cells){
   if(!c){x.cells.push(null);continue}
   let src;
   if(c.stock!=null){
     src=defaults.cells[whole(c.stock,0,63)];valid(src);src={...src}
   }else if(c.notes){
     valid(Array.isArray(c.notes)&&c.notes.length>0&&c.notes.length<=512);
     const list=c.notes.map(v=>[num(v[0],0,64),num(v[1],0,64),whole(v[2],0,127),num(v[3],0,1)]);
     src=kit.midiClip('',list,c.beats)
   }else{
     const limit=whole(c.sr,8000,192000);whole(c.samples,2,limit*64);
     valid(c.offset===bytes&&!(c.samples%2));
     const start=8+sz+bytes;bytes+=2*c.samples;
     valid(bytes<=128*1024*1024&&8+sz+bytes<=file.size);
     const pcm=new Int16Array(await file.slice(start,start+c.samples*2).arrayBuffer());
     src=kit.audioClip('',pcm,limit,c.beats)
   }
   if(src.notes){src.voice=whole(c.voice,1,4);src.transpose=whole(c.transpose,-24,24)}
   else{src.from=num(c.from,0,1);src.to=num(c.to,0,1);valid(src.to>src.from);src.reverse=!!c.reverse}
   x.cells.push({...src,name:name(c.name),beats:num(c.beats,.25,64),gain:num(c.gain,0,2),once:!!c.once})
 }
 valid(8+sz+bytes===file.size);
 valid(Array.isArray(a.fx)&&a.fx.length>=2&&a.fx.length<=8);
 const fx=a.fx.map(f=>{
    valid(fractions.some(([b])=>b===f.beat));
    return {type:whole(f.type,1,10),beat:f.beat,wet:num(f.wet,0,1),amount:num(f.amount,0,1),enabled:!!f.enabled}
 });
 return {x,fx}
}
function askReplace(){return !dirty||confirm('현재 세트의 저장하지 않은 편집을 닫고 새 구성을 열까요?')}
async function restore(x,fx){
 await replace(x);fxOff(rack);rack.fx=fx;rack.fxPage=0;
 rack.fx.forEach((_,i)=>sendFX(rack,i));dirty=false;
}
function setMenu(){
 modal('라이브 세트',`<label class="row">이름<input id="setRename" maxlength="50" value="${sanitize(set.name)}"></label>
  <label class="row"><span>빈 셀이 있는 장면</span><select id="setKeep">${opt(0,'해당 트랙 정지',!set.keep)}${opt(1,'이전 셀 계속 연주',set.keep)}</select></label>
  <p>세트를 불러오면 라이브 루프만 멈추고 자체 BPM으로 돌아옵니다. 덱과 드럼 머신은 계속 연주합니다.</p>
  <div class="row"><select aria-label="세트 저장 위치" id="setSlot">${seq(8).map(i=>opt(i,'세트 '+index(i),i===slot)).join('')}</select>${textBtn('setSave','기기 저장','ok')}${textBtn('setLoad','불러오기')}</div>
  <div class="row">${textBtn('setSend',icon('download')+' 파일 내보내기')}${textBtn('setOpen',icon('folder')+' 파일 열기')}</div>
  <input type="file" id="setPick" hidden>
  <p>사용자 음원과 MIDI, 트랙 설정, 라이브 FX를 함께 보관합니다. 컴퓨터와 아이패드 간 이동에는 .djloops 파일을 사용하세요. 공연 소리는 상단 녹음으로 저장합니다.</p>
  <hr><div class="row">${textBtn('setNew','빈 세트')}${textBtn('setDemo','데모 세트 복원')}</div><p class="warn" id="setStatus"></p>`);
 const msgBox=$('#setStatus');
 const rename=()=>{set.name=$('#setRename').value.trim()||'Live Set';txt($('#setName'),set.name);dirty=true};
 $('#setRename').onchange=rename;
 $('#setKeep').onchange=e=>{set.keep=!!+e.target.value;command(8,0,set.volume,+set.keep);dirty=true};
 $('#setSlot').onchange=e=>{slot=+e.target.value;txt(msgBox,'')};
 const work=fn=>async()=>{
   const nodes=$$('button,select,input',content);
   nodes.forEach(b=>b.disabled=true);txt(msgBox,'');
   try{await fn()}catch(e){txt(msgBox,e.message||'작업을 완료할 수 없습니다.')}
   finally{for(const b of nodes)b.disabled=false}
 };
 const switchSet=async(x,fx)=>{
   if(!msgBox.isConnected||!dialog.open||!askReplace())return;
   await restore(x,fx);if(msgBox.isConnected)dialog.close();toast(set.name+' · 세트 열기 완료')
 };
 $('#setSave').onclick=work(async()=>{
   const key='live112-'+slot,exists=await Remix.local('kits','get',key);
   if(exists&&!confirm('세트 '+index(slot)+'의 기존 저장본을 덮어쓸까요?'))return;
   await Remix.local('kits','put',key,portable());
   dirty=false;txt(msgBox,'세트 '+index(slot)+'에 저장했습니다.')
 });
 $('#setLoad').onclick=work(async()=>{
   const blob=await Remix.local('kits','get','live112-'+slot);
   if(!blob)throw Error('비어 있는 저장 위치입니다.');
   const {x,fx}=await parseFile(blob);await switchSet(x,fx)
 });
 $('#setSend').onclick=work(async()=>{
   const link=document.createElement('a'),blob=portable();
   link.href=URL.createObjectURL(blob);link.download=set.name.replace(/[\\/:*?"<>|]/g,'_')+'.djloops';
   document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),60000)
 });
 $('#setOpen').onclick=()=>{$('#setPick').value='';$('#setPick').click()};
 $('#setPick').onchange=work(async()=>{
   const f=$('#setPick').files[0];if(!f)return;
   const {x,fx}=await parseFile(f);await switchSet(x,fx)
 });
 $('#setNew').onclick=work(()=>switchSet(kit.blank(),freshFX()));
 $('#setDemo').onclick=work(()=>switchSet({...defaults,rows:defaults.rows.map(r=>({...r})),scenes:defaults.scenes.slice(),cells:defaults.cells.slice()},freshFX()))
}
function keyboard(e){
 if(!opened)return false;
 if(e.code==='Escape'){if(editing){editing=false;mode()}else workspace('Deck');return true}
 if(e.code==='Space'){e.preventDefault();if(!e.repeat)toggleRun();return true}
 if(/^Digit[1-8]$/.test(e.code)){
    e.preventDefault();if(!e.repeat&&!editing&&!opening&&ready)scene(+e.code.slice(-1)-1);return true
 }
 return false
}
function mapName(k){
 if(k.startsWith('lv'))return k==='lv8'?'루프 전체 음량':'트랙 '+index(+k.slice(2))+' 음량';
 if(k==='stop')return '첫 장면 재생 / 루프 정지';if(k==='tap')return '템포 탭';
 const n=+k.slice(1);if(k[0]==='c')return '셀 '+index(n>>3)+' / '+index(n%8);
 return ({s:'장면',m:'음소거',o:'솔로',x:'트랙 정지'}[k[0]]||'트랙')+' '+index(n)
}
function midiLevel(k,value,key){
 // Absolute CC pickup. Never jump to a stale physical fader value on set load.
 init().then(()=>{
   const r=+k.slice(2),master=r===8,max=master?1.25:1.5;
   const cur=(master?set.volume:set.rows[r].gain)/max;
   const prior=lastCC.get(key)??value;
   lastCC.set(key,value);
   if(!touched.has(key)&&Math.abs(cur-value)>.04&&(prior-cur)*(value-cur)>0)return;
   touched.add(key);
   const vol=Math.round(value*max*100)/100;
   if(master){
     set.volume=vol;command(8,0,vol,+set.keep);
     const el=$('.loopGain input',root);if(el){el.value=vol;txt($('.loopGain output',root),pct(vol))}
   }else{
     set.rows[r].gain=vol;setMix(r);
     if(lanes[r])$('input',lanes[r]).value=vol
   }
   dirty=true
 }).catch(error)
}
function midi(k){
 if(k==='stop'){if(ready)toggleRun();else init().then(toggleRun).catch(error);return}
 init().then(()=>{
   if(k==='tap'){if(follow<0)tapTempo();return}
   const n=+k.slice(1);
   if(k[0]==='c'&&set.cells[n])launch(n);
   if(k[0]==='s')scene(n);
   if(k[0]==='m')toggle(n,'mute');
   if(k[0]==='o')toggle(n,'solo');
   if(k[0]==='x')command(2,n)
 }).catch(error)
}
function baseSet(){if(!defaults)defaults=kit.demo(Remix.synth);return defaults}
return {saved:()=>({file:portable(set||baseSet()),follow,slot}),get busy(){return opening},markSaved(){dirty=false},
  async parseProject(file){baseSet();return parseFile(file)},
  async restoreProject(s){
    baseSet();clipboard=null;slot=s?.slot||0;
    ready=restore(s?.data.x||kit.blank(),s?.data.fx||freshFX());await ready;
    follow=s?.follow??-1;controls();if(opened)draw();else{root.replaceChildren();buttons=[];columns=[];lanes=[]}
  },
  get open(){return opened},get running(){return !!state[0]},enter:open,session:()=>set||kit.demo(Remix.synth),close,stop,receive:s=>{if(s)state=s},frame,keyboard,mapName,midi,midiLevel,rack,changed:()=>dirty=true}
})();
