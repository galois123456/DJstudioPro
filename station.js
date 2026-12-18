'use strict';
function bindTempo(key,d){
 let pendingTap;
 key.onclick=e=>{
   if(!d.ready)return toast('덱에 음악을 먼저 불러오세요.');
   if(pendingTap){clearTimeout(pendingTap);pendingTap=null;ctrl(d.i,2,1);return}
   const edit=()=>{
     pendingTap=null;
     if(dialog.open)return;
     modal(lettr(d.i)+' 덱 · 템포',`<form id="tempoForm"><div class="tempoEntry">
       <input id="tempoValue" type="text" inputmode="decimal" autocomplete="off" maxlength="8" aria-label="재생 속도 퍼센트" value="${+(d.st[2]*100).toFixed(2)}"><b>%</b></div>
       <p id="resultBpm"></p><p>10~400% · 소수점 둘째 자리까지 입력합니다. KEY LOCK은 속도 차이가 클수록 음질이 달라질 수 있습니다.</p>
       <div class="row"><button class="soft" type="button" id="tempoHome">원속 100%</button><button class="soft ok" type="submit">적용</button></div></form>`);
     const input=$('#tempoValue'),v=()=>Number(input.value.trim().replace(',','.'));
     function show(){
       const n=v(),ok=/^\d{1,3}([.,]\d{0,2})?$/.test(input.value.trim())&&n>=10&&n<=400;
       txt($('#resultBpm'),ok?fmt(d.bpm)+' → '+fmt(d.bpm*n/100)+' BPM':'10에서 400 사이의 숫자를 입력하세요.');
       input.setAttribute('aria-invalid',String(!ok));return ok
     }
     input.oninput=show;show();input.focus();input.select();
     $('#tempoForm').onsubmit=ev=>{ev.preventDefault();if(show()){ctrl(d.i,2,Math.round(v()*100)/10000);dialog.close()}};
     $('#tempoHome').onclick=()=>{ctrl(d.i,2,1);dialog.close()}
   };
   if(!e.detail)edit();else pendingTap=setTimeout(edit,280)
 }
}
const Station=(()=>{
 const root=$('#station'),mini=$('#miniStation'),rec=$('#record'),q=s=>$(s,root),qa=s=>$$(s,root);
 const shades=['#50e8ca','#ffab70','#b09aff','#ff80af','#76c6ff','#f4cf75','#96de80','#91aaff'];
 const actions={record:'녹음 / 오버더빙',play:'재생',stop:'정지',undo:'실행 취소',redo:'다시 실행',mute:'음소거',solo:'솔로',playAll:'전체 재생',stopAll:'전체 정지',reverse:'거꾸로',prev:'이전 트랙',next:'다음 트랙'};
 const inputs=['MASTER','덱 A','덱 B','덱 C','덱 D','라이브 루프','샘플러','드럼 머신','멀티트랙','피아노 · MIDI','마이크 · 입력'];
 const tags={empty:'비어 있음',stop:'정지',wait:'대기',rec:'녹음',dub:'오버더빙',play:'재생'};
 const times=[1,2,4,8,16,32,-1,0];
 const nums=Array.from({length:8},(_,i)=>i),num=i=>String(i+1).padStart(2,'0');
 const defaults=()=>({mode:'wav',bpm:120,bars:4,match:false,quant:true,selected:0,mini:false,tracks:nums.map(i=>({name:'Loop '+num(i),mask:1,level:.84,pan:0,mute:false,solo:false,reverse:false,speed:1,fx:'off',wet:.3}))});
 const clock=()=>({held:false,beat:0,tracks:nums.map(()=>({mode:'empty',pos:0,length:0,progress:0,seconds:0}))});
 let config=defaults(),state=clock(),peaks=[],refs=[],open=false,mic=null,waiting=false,listen=false,notes=new Set();
 const send=(op,id=config.selected,x={})=>msg({kind:'station',id,op,...x});
 const io=(op,id,opts={})=>Remix.io({kind:'station',op,id,...opts});
 const pending=t=>['rec','dub','wait'].includes(t.mode);
 const busy=()=>waiting||state.tracks.some(pending);
 const opt=(v,s,y)=>`<option value="${v}" ${y?'selected':''}>${s}</option>`;
 const mapped=(op,i='x')=>`data-map="z.${i}_${op}" data-op="${op}" title="${actions[op]}" aria-label="${actions[op]}"`;
 const btn=(op,s,i='x')=>`<button ${mapped(op,i)}>${s}</button>`;
 const transport=(i='x')=>btn('record','<i></i><b>REC</b>',i)+btn('play',icon('play'),i)+btn('stop',icon('stop'),i);
 const source=p=>inputs.map((s,k)=>opt(1<<k,s,p.mask===(1<<k))).join('')+opt(-1,'입력 조합…',(p.mask&(p.mask-1))!==0);
 function plan(){
   if(config.bars)return {target:240*config.bars/config.bpm,bars:config.bars};
   const first=config.match&&state.tracks.filter(x=>x.length).sort((a,b)=>a.created-b.created)[0];
   return first?{target:first.length,bars:0}:{target:192,bars:0,free:true}
 }
 const duration=x=>(x.free?'최대 ':'')+x.target.toFixed(1)+'초';
 function counter(x){
   if(x.mode==='wait')return '대기 '+Math.ceil(x.wait)+'박';
   const bar=1+Math.floor(x.elapsed*config.bpm/240);
   return (x.bars?Math.min(x.bars,bar)+' / '+x.bars:bar)+'마디'
 }
 const left=x=>(x.free?'한도 ':'남은 ')+Math.max(0,x.target-x.elapsed).toFixed(1)+'초';
 function settings(showMode=true){
   return `${showMode?`<label>마스터 녹음<select data-ls="mode" ${recording?'disabled':''}>${opt('wav','일반 녹음 · WAV',config.mode==='wav')}${opt('station','루프 스테이션',config.mode==='station')}</select></label>
     <label class="lsTarget">녹음할 루프 트랙<select id="lsRecordTarget">${nums.map(i=>opt(i,num(i)+' · '+sanitize(config.tracks[i].name),i===config.selected)).join('')}</select></label>`:''}
     <label>BPM<input type="number" inputmode="decimal" min="40" max="240" step=".01" data-ls="bpm" value="${config.bpm}"></label>
     <label>길이<select data-ls="bars">${times.map(i=>opt(i,i<0?'첫 루프':i?i+'마디':'자유',(config.match?-1:config.bars)===i)).join('')}</select></label>
     <label>녹음 시작<select data-ls="quant">${opt(1,'다음 마디',config.quant)}${opt(0,'즉시',!config.quant)}</select></label>
     <output class="lsPlan" title="다음 녹음 예정 시간">예정 ${duration(plan())}</output>`
 }
 function bindSettings(host){
   const target=$('#lsRecordTarget',host);
   if(target)target.onchange=()=>select(+target.value);
   for(const el of $$('[data-ls]',host)){
     el.onchange=()=>{
       const k=el.dataset.ls;
       if(k==='bpm'){
         const v=Math.round(+el.value*100)/100;
         if(busy()||!(v>=40&&v<=240)){el.value=config.bpm;toast('녹음이 없을 때 40~240 BPM으로 설정하세요.');return}
         config.bpm=v;send('tempo',0,{bpm:v})
       }else if(k==='mode'){if(!recording)config.mode=el.value}
       else if(k==='bars'){
         config.match=el.value==='-1';config.bars=Math.max(0,+el.value)
       }
       else config.quant=!!+el.value;
       for(const item of $$('[data-ls="'+k+'"]'))item.value=k==='quant'?+config.quant:k==='bars'&&config.match?-1:config[k];
       status();display()
     }
   }
 }
 function status(){
   const live=config.mode==='station';
   rec.classList.toggle('lsMode',live);rec.title=live?'루프 '+num(config.selected)+' 녹음 / 오버더빙':'마스터 녹음 · WAV';
   rec.setAttribute('aria-label',rec.title);
   if(!recording)txt($('span',rec),live?'L'+num(config.selected):'녹음');
   if(!live)rec.removeAttribute('data-state');
   if(q('#lsMode'))txt(q('#lsMode'),live?'●  루프 '+num(config.selected):'●  WAV');
   marked($('#miniToggle'),config.mini);mini.hidden=!config.mini
 }
 function build(){
   root.innerHTML=`<div class="lsTop">
     <div class="lsClock"><small>LOOP STATION</small><output>001.1</output><div>${'<i></i>'.repeat(4)}</div></div>
     <div class="lsSettings">${settings(false)}</div>
     <div class="lsGroup">${btn('playAll',icon('play')+'전체')+btn('stopAll',icon('stop')+'전체')}
     <button id="lsToSong" title="모든 루프를 개별 오디오 트랙으로 복사">${icon('arrange')} 모두 보내기</button>
     <button id="lsMode" title="마스터 녹음 설정"></button></div>
   </div><div class="lsGrid">${nums.map(i=>{
     const p=config.tracks[i];
     return `<article class="lsCard" data-id="${i}" style="--h:${shades[i]}">
       <div class="lsLine"><button class="lsName" title="트랙 선택"><b>${num(i)}</b><span>${sanitize(p.name)}</span></button>
       <output class="lsStatus"></output></div>
       <div class="lsLine lsSource"><select aria-label="${i+1}번 입력">${source(p)}</select>${btn('mute','M',i)+btn('solo','S',i)}</div>
       <button class="lsRead" title="트랙 선택"><span class="lsRing"><b></b></span><span class="lsPlot"><canvas width="336" height="100"></canvas><i></i><span class="lsCount"><b></b><small></small></span></span></button>
       <div class="lsLine lsLevel"><small>VOL</small><input type="range" min="0" max="1.25" step=".005" aria-label="${i+1}번 음량" value="${p.level}"><output></output></div>
       <div class="lsLine lsControls">${transport(i)}</div>
     </article>`
   }).join('')}</div><section id="lsDetail"></section>`;
   bindSettings(root);refs=qa('.lsCard').map((card,i)=>{
     const get=s=>$(s,card);
     const sel=get('select'),level=get('input'),read=get('.lsLevel output');
     sel.onchange=()=>{if(+sel.value===-1){sel.innerHTML=source(config.tracks[i]);sources(i)}else set(i,'mask',+sel.value)};
     level.oninput=()=>{set(i,'level',+level.value);txt(read,Math.round(level.value*100)+'%')};txt(read,Math.round(level.value*100)+'%');
     card.onpointerdown=()=>select(i);
     const r={card,sel,status:get('.lsStatus'),name:get('.lsName span'),ring:get('.lsRing'),time:get('.lsRing b'),plot:get('.lsPlot'),count:get('.lsCount b'),left:get('.lsCount small'),canvas:get('canvas'),stop:get('[data-op=stop]'),rec:get('[data-op=record]'),play:get('[data-op=play]')};
     paintPeak(r,i);return r
   });
   q('#lsMode').onclick=()=>openPrefs('record');q('#lsToSong').onclick=()=>transfer(nums);
   mini.innerHTML=`<div class="lsLine"><button id="lsGo" title="루프 스테이션 열기">${icon('loopStation')}</button>${btn('prev','‹')}<select aria-label="미니 루퍼 대상">${nums.map(i=>opt(i,'L'+num(i),i===config.selected)).join('')}</select>${btn('next','›')}
     <div class="lsMiniTime"><span></span><i></i></div>${transport()}${btn('undo','취소')}<button id="lsHide" title="미니 루퍼 닫기">${icon('x')}</button></div>`;
   $('#lsGo').onclick=()=>workspace('Station');$('#lsHide').onclick=toggle;$('select',mini).onchange=e=>select(+e.target.value);
   select(config.selected,true)
 }
 function select(i,force=false){
   if(i===config.selected&&!force)return;
   config.selected=i;$('select',mini).value=i;if($('#lsRecordTarget'))$('#lsRecordTarget').value=i;
   for(const [j,r] of refs.entries())r.card.classList.toggle('chosen',i===j);
   detail();status();display()
 }
 function detail(){
   const i=config.selected,p=config.tracks[i],entry=q('#lsDetail');
   entry.style.setProperty('--h',shades[i]);
   entry.innerHTML=`<div class="lsGroup"><button id="lsRename" title="트랙 이름 변경">${num(i)} ${icon('pencil')}</button>
     ${btn('undo','실행 취소')+btn('redo','다시 실행')}
     <button id="lsSend" title="이 루프를 멀티트랙으로 복사">${icon('arrange')} 보내기</button>
     <button id="lsWav" title="이 루프의 원본 WAV 저장">WAV</button>
     <button id="lsClear">비우기</button></div>
     <div class="lsGroup"><button id="lsSources" title="여러 입력을 함께 녹음">입력 조합</button>
     ${btn('reverse','REV')}
     <select data-param="speed" aria-label="루프 속도">${[.5,1,2].map(s=>opt(s,s+'×',s===p.speed)).join('')}</select>
     <label>PAN <input type="range" data-param="pan" min="-1" max="1" step=".01" value="${p.pan}"></label></div>
     <div class="lsGroup">
     <label>FX <select data-param="fx" aria-label="효과">${[['off','OFF'],['echo','에코'],['filter','로우패스'],['drive','드라이브']].map(([k,s])=>opt(k,s,k===p.fx)).join('')}</select></label>
     <input data-param="wet" aria-label="효과 강도" type="range" min="0" max="1" step=".01" value="${p.wet}">
     <button id="lsKeys" title="연주 건반과 MIDI 입력">${icon('piano')} 건반</button><button id="lsMic" title="마이크 · 오디오 입력">${icon('microphone')} MIC</button></div>`;
   for(const e of qa('[data-param]'))e.oninput=()=>{let k=e.dataset.param;set(i,k,k==='fx'?e.value:+e.value)};
   q('#lsRename').onclick=()=>{
     modal('루프 '+num(i)+' 이름',`<form id="lsTitle" class="row"><input aria-label="루프 이름" maxlength="32" type="text" value="${sanitize(p.name)}"><button class="soft ok">적용</button></form>`);
     $('#lsTitle').onsubmit=e=>{e.preventDefault();p.name=$('#lsTitle input').value.trim()||'Loop '+num(i);txt(refs[i].name,p.name);dialog.close()}
   };
   q('#lsClear').onclick=()=>{if(confirm(num(i)+'번 루프와 이전 테이크를 비울까요?'))send('clear',i,{params:p})};
   q('#lsSources').onclick=()=>sources(i);q('#lsSend').onclick=()=>transfer([i]);
   q('#lsWav').onclick=async()=>{
     try{
       const a=await io('read',i),link=root.ownerDocument.createElement('a');
       link.href=URL.createObjectURL(wav([a],a.length/2,audio.sampleRate));
       link.download=p.name.replace(/[\\/:*?"<>|]/g,'_')+'.wav';
       root.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),60000)
     }catch(e){toast(e.message)}
   };
   q('#lsMic').onclick=connect;q('#lsKeys').onclick=keyboardPanel
 }

 function set(i,k,v){
   const p=config.tracks[i];p[k]=v;
   if(k==='mask'){refs[i].sel.innerHTML=source(p);refs[i].sel.title=inputs.filter((_,n)=>v&(1<<n)).join(' + ')}
   else send('set',i,{params:{[k]:v}});
   if(k!=='level'&&k!=='pan'&&k!=='wet')display()
 }
 function sources(i){
   const p=config.tracks[i];
   modal(num(i)+' · 녹음 입력',`<p>MASTER에는 루프 스테이션의 재생음이 들어가지 않습니다. 개별 입력은 마스터 음량과 별개로 녹음됩니다.</p>
     <div class="lsIn">${inputs.map((s,k)=>`<label><input type="checkbox" value="${1<<k}" ${p.mask&(1<<k)?'checked':''}>${s}</label>`).join('')}</div>
     <p>마이크나 오디오 인터페이스는 녹음 전에 권한을 요청합니다. 소리가 되울리지 않도록 헤드폰을 권장합니다.</p>
     <div class="row"><button class="soft ok" id="lsUse">입력 적용</button></div>`);
   const all=$$('.lsIn input'),use=$('#lsUse');
   for(const [j,a] of all.entries())a.onchange=()=>{
     if(a.checked)for(const [k,b] of all.entries())if(k!==j&&(!j||!k))b.checked=false;
     use.disabled=!all.some(b=>b.checked)
   };
   use.onclick=()=>{set(i,'mask',all.reduce((n,b)=>n+(b.checked?+b.value:0),0));dialog.close()}
 }
 function disconnect(){mic?.stop();mic=null;waiting=false;display()}
 async function connect(){
   if(waiting)return;
   if(mic){disconnect();toast('루퍼 입력 연결 해제');return}
   waiting=true;
   try{mic=await InputBus.open(()=>{disconnect();toast('녹음 장치 연결이 끊어졌습니다.')});toast('루퍼 입력 연결 · MIC를 누르면 해제합니다.')}
   catch(e){toast(e.message||'장치 사용 권한을 확인하세요.')}
   finally{waiting=false;display()}
 }
 async function run(op,i=config.selected){
   if(op==='prev'||op==='next'){select((i+(op==='prev'?7:1))%8);return}
   if(!op.endsWith('All'))select(i);
   const p=config.tracks[i],t=state.tracks[i];
   if(['mute','solo','reverse'].includes(op)){if(op!=='reverse'||!pending(t))set(i,op,!p[op]);return}
   await wake();
   if(!audio||!node)return;
   if(op==='record'){
     if(!pending(t)&&t.length&&plan().target<t.length-.001)toast('지정한 구간만 남습니다. 실행 취소로 이전 길이를 복원할 수 있습니다.');
     if(!pending(t)&&p.mask&1024&&!mic){await connect();if(!mic)return}
     const grids=decks.map(d=>d.ready?{bpm:d.bpm,offset:d.offset}:null);
     send('record',i,{grids,mask:p.mask,bars:config.bars,quant:config.quant,match:config.match});
     if(!open&&!config.mini)toggle()
   }else send(op,i)
 }
 async function transfer(ids){
   try{
     const list=[];
     for(const i of ids)if(state.tracks[i].length){
       const a=await io('read',i);
       list.push(SongTools.media(config.tracks[i].name,a,audio.sampleRate))
     }
     if(!list.length)throw Error('녹음된 루프가 없습니다.');
     Arrange.addLoops(list);toast(list.length+'개 원본 루프를 멀티트랙 시작점에 추가했습니다.')
   }catch(e){toast(e.message)}
 }
 function key(id,n,v){
   if(v){notes.add(id);wake();msg({kind:'piano',op:'on',id,n,vel:v})}
   else{notes.delete(id);msg({kind:'piano',op:'off',id})}
 }
 function hush(){for(const id of [...notes])key(id,0,0)}
 function keyboardPanel(){
   modal('루프 건반',`<p>건반을 누르거나 상단 MIDI에서 컨트롤러를 연결하세요. 입력을 ‘피아노 · MIDI’로 지정하면 건반 소리만 녹음됩니다.</p>
     <div id="lsKeyboard">${['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B','C'].map(n=>`<button class="${n.length>1?'sharp':''}">${n}</button>`).join('')}</div>
     <div class="row"><button id="lsListen" class="soft">MIDI 건반 수신</button><button id="lsPRec" class="soft" data-op="record">녹음</button><button class="soft" id="lsPStop">정지</button></div>`);
   const listenBtn=$('#lsListen');marked(listenBtn,listen);
   listenBtn.onclick=()=>{listen=!listen;hush();marked(listenBtn,listen)};
   $$('#lsKeyboard button').forEach((b,i)=>gesture(b,e=>{
      const id='lskey'+e.pointerId;key(id,60+i,100);marked(b,true);return {end(){key(id,0,0);marked(b,false)}}
   }));
   $('#lsPRec').onclick=()=>run('record');$('#lsPStop').onclick=()=>run('stop');
   dialog.addEventListener('close',hush,{once:true});display()
 }
 function paintPeak(r,i){
   const g=r.canvas.getContext('2d'),a=peaks[i];g.clearRect(0,0,336,100);g.fillStyle=shades[i];
   for(let j=0;j<112;j++){
     const v=a?.[j]||0,h=v?Math.min(49,2+Math.sqrt(v)*50):1;
     g.fillRect(j*3,50-h,2,2*h)
   }
 }
 function display(){
   if(!refs.length)return;
   $('#stationMicStop').hidden=!mic;
   const id=config.selected,t=state.tracks[id],p=config.tracks[id],held=state.held;
   const next=plan();
   if(open||dialog.open)for(const el of $$('.lsPlan'))txt(el,'예정 '+duration(next));
   const looping=state.tracks.some(x=>x.mode==='play'||pending(x));
   const label=x=>held&&(pending(x)||x.mode==='play')?'일시정지':x.mode==='wait'?Math.ceil(x.wait)+'박 후':tags[x.mode];
   const st=x=>held?'stop':x.mode;
   const progress=x=>(x.mode==='rec'||x.mode==='dub'?x.progress:x.pos)*100+'%';
   $('#showStation i').hidden=!looping||held;$('#miniToggle').classList.toggle('lsHot',looping&&!held);
   if(config.mode==='station')rec.dataset.state=st(t);
   if(open){
     txt(q('.lsClock output'),String(Math.floor(state.beat/4)+1).padStart(3,'0')+'.'+(1+Math.floor(state.beat%4)));
     qa('.lsClock i').forEach((b,i)=>light(b,looping&&i===Math.floor(state.beat%4)&&!held));
     for(const [i,r] of refs.entries()){
       const x=state.tracks[i],p=config.tracks[i];
       if(r.last===x.mode&&r.held===held&&p.solo===r.solo&&p.mute===r.mute&&r.seconds===x.seconds&&(held||x.mode==='empty'||x.mode==='stop'))continue;
       r.last=x.mode;r.held=held;r.solo=p.solo;r.mute=p.mute;r.seconds=x.seconds;
       r.card.dataset.state=st(x);r.card.toggleAttribute('data-paused',held&&pending(x));txt(r.status,label(x));
       r.sel.disabled=pending(x);r.play.disabled=!x.length&&!pending(x);r.stop.disabled=x.mode==='empty';
       marked($('[data-op=mute]',r.card),p.mute);marked($('[data-op=solo]',r.card),p.solo);
       r.ring.style.setProperty('--progress',progress(x));r.plot.style.setProperty('--pos',pending(x)?x.progress*100+'%':x.pos*100+'%');
       if(pending(x)){
         txt(r.count,counter(x));txt(r.left,x.mode==='wait'?'예정 '+duration(x):left(x))
       }
       r.plot.style.setProperty('--signal',Math.min(1,x.peak||0));
       txt(r.time,pending(x)?x.elapsed.toFixed(1)+'s':x.seconds?x.seconds.toFixed(1)+'s':'—');
       txt($('b',r.rec),pending(x)?x.mode==='wait'?'취소':'완료':x.length?'DUB':'REC')
     }
     q('[data-op=playAll]').disabled=!state.tracks.some(t=>t.length);
     q('[data-op=stopAll]').disabled=!looping;
     q('#lsSend').disabled=q('#lsWav').disabled=!t.length||pending(t);q('#lsToSong').disabled=busy()||!state.tracks.some(x=>x.length);
     q('#lsClear').disabled=t.mode==='empty';q('#lsSources').disabled=pending(t);
     q('[data-param=speed]').disabled=pending(t);q('[data-param=wet]').disabled=p.fx==='off';
     const rev=q('[data-op=reverse]');marked(rev,p.reverse);rev.disabled=pending(t);
     marked(q('#lsMic'),mic);marked(q('#lsKeys'),listen);
     q('[data-ls=bpm]').disabled=busy()
   }
   if(config.mini){
     $('[data-op=play]',mini).disabled=!t.length&&!pending(t);$('[data-op=stop]',mini).disabled=t.mode==='empty';
     mini.dataset.state=st(t);mini.style.setProperty('--progress',progress(t));
     txt($('.lsMiniTime span',mini),pending(t)?(held?'Ⅱ ':'')+counter(t)+' · '+left(t):label(t)+' · '+(t.seconds?t.seconds.toFixed(1)+'s':duration(next)));
     txt($('[data-op=record] b',mini),pending(t)?t.mode==='wait'?'취소':'완료':t.length?'DUB':'REC')
   }
   if(dialog.open&&$('#lsPRec'))txt($('#lsPRec'),'● '+num(id)+' · '+(pending(t)?counter(t)+' · '+left(t):label(t)));
   if(open||config.mini){
     for(const host of [mini,q('#lsDetail')]){
       const u=$('[data-op=undo]',host),r=$('[data-op=redo]',host);
       u.disabled=!t.undo&&!pending(t);if(r)r.disabled=!t.redo||pending(t)
     }
   }
 }
 function event(m){
   if(m.error){toast(m.error);return}
   peaks[m.id]=m.peaks;if(refs[m.id])paintPeak(refs[m.id],m.id)
 }
 function toggle(){config.mini=!config.mini;status();display();if(open)toast(config.mini?'다른 작업 화면에 미니 루퍼를 표시합니다.':'미니 루퍼를 닫았습니다.')}
 function init(){
   build();$('#stationMicStop').onclick=disconnect;$('#miniToggle').onclick=toggle;rec.dataset.map='z.x_master';
   for(const host of [root,mini])host.addEventListener('click',e=>{
     const el=e.target.closest('[data-op]'),r=e.target.closest('.lsCard');if(r)select(+r.dataset.id);
     if(el)run(el.dataset.op)
   });
   window.addEventListener('pagehide',()=>{mic?.stop();mic=null});window.addEventListener('blur',hush)
 }
 function midi(k){
   const [i,op]=k.split('_');
   if(op==='master')rec.click();else run(op,i==='x'?config.selected:+i)
 }
 function keyboard(e){
   if(/^Digit[1-8]$/.test(e.code)){select(+e.code.slice(-1)-1)}
   else{
     const op=({KeyR:'record',KeyZ:e.shiftKey?'redo':'undo',Space:state.tracks[config.selected].mode==='play'?'stop':'play',KeyS:'stopAll'})[e.code];
     if(!op)return;
     if(!e.repeat)run(op)
   }
   e.preventDefault()
 }
 async function snapshot(){
   const a=await io('snapshot',0);
   return {config:structuredClone(config),...a}
 }
 async function restore(s){
   disconnect();hush();listen=false;state=clock();peaks=[];config=s?.config||defaults();
   // Older files may set both a numeric length and the match checkbox.
   if(config.bars)config.match=false;
   build();
   await io('restore',0,{clock:s?.clock||0,tracks:s?.tracks||[],bpm:config.bpm,params:config.tracks})
 }
 return {init,event,settings,bindSettings,run,keyboard,hush,midi,snapshot,restore,
   get busy(){return busy()},get mode(){return config.mode},get active(){return !!mic||state.tracks.some(t=>pending(t)||t.mode==='play')},
   mapName:k=>{const [i,op]=k.split('_');return (i==='x'?'선택 루프':'루프 '+num(+i))+' · '+(actions[op]||'마스터 녹음')},
   instrument(s,n,v,k){const off=(s&240)===128||!v,id='ls'+k;
     if((s&240)===176||!(notes.has(id)||listen&&open))return false;
     key(id,n,off?0:v);return true},
   receive(s){
     if(!s)return;
     const idle=!s.held&&!s.tracks.some(x=>x.mode==='play'||pending(x));
     const changed=idle&&state.idle&&s.tracks.some((x,i)=>x.mode!==state.tracks[i].mode||x.undo!==state.tracks[i].undo||x.redo!==state.tracks[i].redo||x.length!==state.tracks[i].length);
     const skip=state.idle&&idle&&!changed;
     state=s;state.idle=idle;if(!skip)display()
   },
   enter(){open=true;Windows.shell('Station').classList.add('stationView');display()},
   close(){open=false;hush();Windows.shell('Station').classList.remove('stationView')}
 }
})();
