'use strict';
// Single input connection, shared by the dry take recorder and the opt-in microphone strip.
const InputBus=(()=>{
 let device=null,request=null;const clients=new Set();
 async function open(ended){
   await wake();if(!node||!navigator.mediaDevices?.getUserMedia)throw Error('마이크는 HTTPS와 기기 권한이 필요합니다.');
   if(!request)request=navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,autoGainControl:false,noiseSuppression:false}}).then(stream=>{
      try{
        const src=audio.createMediaStreamSource(stream);src.connect(node);device={src,stream};
        for(const track of stream.getTracks())track.onended=()=>{for(const c of [...clients]){c.stop();c.ended()}};
      }catch(e){stream.getTracks().forEach(t=>t.stop());throw e}
   }).catch(e=>{request=null;throw e});
   await request;
   const c={ended,stop:()=>{
     if(!clients.delete(c))return;
     if(!clients.size&&device){
       device.src.disconnect();for(const t of device.stream.getTracks()){t.onended=null;t.stop()}
       device=request=null
     }
   }};
   clients.add(c);return c
 }
 return {open}
})();
const Desk=(()=>{
 const root=$('#controlRoom'),q=(s,r=root)=>$(s,r),qa=(s,r=root)=>$$(s,r);
 const names=['덱 A','덱 B','덱 C','덱 D','샘플러','드럼','라이브','멀티트랙','피아노','마이크'];
 const tints=['#40edd0','#ffa768','#7da8ff','#e093ff','#f88aca','#ff7c75','#b0e276','#6fceff','#ae9fff','#ffd158'];
 const chKeys=['vol','gain','pan','lo','mid','hi','comp','mute','solo','cue','echoSend','verb','duck','type','color'];
 const caption=['VOL','TRIM','PAN','LOW','MID','HIGH','COMP','M','S','CUE','ECHO','VERB','DUCK','COLOR','COLOR'];
 const fresh=()=>({strips:names.map((n,i)=>[i===9?.6:1,.5,.5,.5,.5,.5,0,+(i===9),0,0,0,0,0,0,.5]),
   master:[0,120,.5,.42,.55,.57,.5,10,-22,5,190,1,100,.5,0,0]});
 let config=fresh(),expert=!!storage.get('advanced114',false),page=0,panel=0,slot=0,slots=storage.get('scenes114',Array(8).fill(null)),device=null,acquiring=false;
 let levels=new Float32Array(15),controls=[],meters=[],strips=[],metersBus=[],last=0;
 const emit=(...changes)=>msg({kind:'desk',changes});
 const num=(i,k)=>{
   if(i<4&&k<=9){
      const d=decks[i];return +(k===9?d.st[10]:k===7||k===8||k===6||k===2?d.ch[chKeys[k]]:d.values[chKeys[k]])
   }
   return config.strips[i][k]
 };
 const output=(i,k,v)=>[i,k,k===1?v*2:k===2||k===14?2*v-1:k>=3&&k<=5?eqGain(v):v];
 const shared=(k,v)=>[10,k,k===8?10**(v/20):v];
 function send(){
   const items=[[10,0,+expert],[10,16,+(device!=null&&expert)]];
   if(expert){
     config.master.forEach((v,k)=>{if(k)items.push(shared(k,v))});
     config.strips.forEach((ch,i)=>ch.forEach((v,k)=>{if(i>=4||k>=10)items.push(output(i,k,v))}))
   }
   emit(...items)
 }
 function set(i,k,v){
   if(i<4&&k<=9){
     const d=decks[i],key=chKeys[k];
     if(k===9){if(actionable(d))command(d,'pfl');return}
     if([7,8,2,6].includes(k)){
        d.ch[key]=k===7||k===8?!!v:v;ctrl(i,({7:37,8:38,2:40,6:41})[k],k===2?v*2-1:v);mixerUpdate(d);
     }else setValue(d,key,v);
   }else {
      if(k===9&&v&&!route){openPrefs();return}
      config.strips[i][k]=v;emit(output(i,k,v));if(i===9&&k===7)micBadge()
   }
 }
 function setShared(k,v){config.master[k]=v;emit(shared(k,v))}
 function label(i,k,v){
   if(k===14)return Math.abs(v-.5)<.005?'OFF':(v>.5?'+':'−')+Math.round(Math.abs(v-.5)*200);
   return k===1||k===2||k>=3&&k<=5?readout(chKeys[k],v):Math.round(v*100)+'%'
 }
 const opt=(a,value)=>a.map(([k,n])=>`<option value="${k}" ${+k===+value?'selected':''}>${sanitize(n)}</option>`).join('');
 const select=(name,options,v,id)=>`<label class="dsSelect">${name}<select id="${id}">${opt(options,v)}</select></label>`;
 function fader(i,k,vertical=false){
   const name=names[i]+' '+caption[k],v=num(i,k);
   const map=i<4&&[0,1,3,4,5].includes(k)?i+'.'+chKeys[k]:'x.f'+i+'_'+k;
   if(vertical)return `<div class="dsFader"><div class="fader" role="slider" tabindex="0" data-map="${map}" aria-label="${name}"><i></i><s></s></div><div class="meter"></div></div><output data-vol>${label(i,k,v)}</output>`;
   return `<div class="dsParam"><button data-home="${k}" title="${name} 기본값">${caption[k]}</button><output>${label(i,k,v)}</output><input type="range" data-map="${map}" data-param="${k}" min="0" max="1" step=".005" aria-label="${name}" value="${v}"></div>`
 }
 function strip(i){
   const bank=page===0?[10,11,12]:page===1?[1,5,4,3]:[2,6,12];
   return `<article class="dsChannel" style="--accent:${tints[i]}">
     <div class="dsName">${i<4?`<button class="dsLoad" title="${names[i]} 곡 열기">${names[i]} ${icon('folder')}</button><button class="dsPlay" aria-label="${names[i]} 재생·일시정지"></button>`:`<small>${String(i+1).padStart(2,'0')}</small>${names[i]}`}</div>
     <div class="dsParams">${bank.map(k=>fader(i,k)).join('')}
     ${page===0?`<select data-fx aria-label="${names[i]} 사운드 컬러">${opt(['Sweep','Noise','Dub Echo','Drive','Crush'].map((n,i)=>[i,n]),num(i,13))}</select>${fader(i,14)}`:''}
     ${page===2?(i<4?`<div class="dsKeys">${['L','THRU','R'].map((n,j)=>`<button data-route="${j-1}">${n}</button>`).join('')}</div>`:fader(i,1)):''}
     </div>
     <div class="dsKeys">${[7,8,9].map(k=>`<button aria-label="${names[i]} ${['음소거','솔로','미리듣기'][k-7]}" data-map="x.b${i}_${k}" data-gate="${k}">${caption[k]}</button>`).join('')}</div>
     ${fader(i,0,true)}</article>`
 }
 function refresh(){
    for(const f of controls)f()
 }
 function buildStrips(){
   controls=[];meters=[];
   const host=q('.dsChannels');host.innerHTML=names.map((_,i)=>strip(i)).join('');
   strips=qa('.dsChannel');
   strips.forEach((el,i)=>{
      if(i<4){
        q('.dsLoad',el).onclick=()=>pick(i);
        const play=q('.dsPlay',el),d=decks[i];
        play.onclick=()=>{if(actionable(d))command(d,'play')};
        controls.push(()=>{if(play._run!==!!d.st[1]){play._run=!!d.st[1];play.innerHTML=icon(play._run?'pause':'play');marked(play,play._run)}})
      }
      const sliderEl=q('.fader',el),value=q('[data-vol]',el);
      meters.push(q('.meter',el));slider(sliderEl,()=>num(i,0),v=>set(i,0,v),i<4?.9:i===9?.6:1);
      controls.push(()=>{const v=num(i,0);setFader(sliderEl,1-v);txt(value,label(i,0,v));el.classList.toggle('dsQuiet',!!num(i,7))});
      for(const input of qa('[data-param]',el)){
         const k=+input.dataset.param,o=q('output',input.parentNode);
         input.oninput=()=>{set(i,k,+input.value);txt(o,label(i,k,+input.value))};
         q('button',input.parentNode).onclick=()=>{input.value=[1,2,3,4,5,14].includes(k)?.5:0;input.oninput()};
         controls.push(()=>{const v=num(i,k);if(+input.value!==v)input.value=v;txt(o,label(i,k,v))})
      }
      for(const btn of qa('[data-gate]',el)){
        const k=+btn.dataset.gate;
        btn.onclick=()=>{if(i===9&&!device){showPanel(3);toast('먼저 마이크를 연결하세요.');return}set(i,k,+!num(i,k));refresh()};
        controls.push(()=>marked(btn,num(i,k)))
      }
      for(const b of qa('[data-route]',el)){
         b.onclick=()=>{ctrl(i,39,decks[i].ch.assign=+b.dataset.route);mixerUpdate(decks[i]);refresh()};
         controls.push(()=>marked(b,+b.dataset.route===decks[i].ch.assign))
      }
      const fx=q('[data-fx]',el);if(fx)fx.onchange=()=>set(i,13,+fx.value)
   });refresh()
 }
 const range=(name,k,lo,hi,step,unit='%',mult=100,v=config.master[k])=>`<label class="dsLine"><span>${name}<output></output></span><input data-main="${k}" data-unit="${unit}" data-scale="${mult}" type="range" aria-label="${name}" value="${v}" min="${lo}" max="${hi}" step="${step}"></label>`;
 const sharedRange=(name,k)=>range(name,k,0,1,.01);
 const check=(n,k)=>`<button class="dsToggle" data-switch="${k}">${n}</button>`;
 const meterPair=(label,i)=>`<div class="dsBar"><span>${label}</span><div class="level" data-level="${i}"></div></div>`;
 const phoneOptions=['스테레오 마스터','분리 케이블 · 모노','마스터 + CUE','마스터 + CUE + 부스','마스터 + 모노 CUE·부스'];
 function showPanel(j){
    panel=j;const el=q('.dsPage'),g=config.master;el.scrollTop=0;
    if(j===3){const sc=q('.dsChannels');sc.scrollLeft=sc.scrollWidth}
    qa('[data-panel]').forEach((b,n)=>marked(b,n===j));
    if(j===0)el.innerHTML=`<h4>MASTER BUS</h4>${['hi','mid','lo'].map(k=>range(k.toUpperCase(),'eq'+k,0,1,.005,'',1,bus[k])).join('')}
     ${select('리미터 상한',[[1,'0 dB'],[.891251,'−1 dB'],[.707946,'−3 dB'],[.501187,'−6 dB']],bus.ceil,'dsCeil')}
     ${select('크로스페이더',[[0,'파워'],[1,'선형'],[2,'컷']],bus.curve,'dsCurve')}
     <div class="dsRow"><button id="dsMono">MONO</button><button id="dsReverse">CF 반전</button></div>
     <div class="dsRow"><button id="dsDry">FX 해제</button><button id="dsReset">초기화</button></div>`;
    if(j===1)el.innerHTML=`<h4>A　에코 리턴</h4>${meterPair('A',10)}
       <div class="dsRow"><label>BPM <input id="dsBpm" aria-label="에코 BPM" type="number" min="40" max="240" value="${g[1]}"></label><button id="dsTap">TAP</button></div>
       ${select('딜레이 박자',fractions,g[2],'dsBeats')}${range('피드백',3,0,.9,.01)}${range('에코 리턴',4,0,1.25,.01)}
       <h4>B　리버브 리턴</h4>${meterPair('B',11)}${sharedRange('잔향 길이',5)}${range('리버브 리턴',6,0,1.25,.01)}
       <p>채널의 ECHO · VERB로 페이더를 거친 신호를 보냅니다.</p>`;
    if(j===2)el.innerHTML=`<h4>SIDECHAIN</h4>${select('감지 신호',[...names,'킥 · 드럼 1번'].map((n,i)=>[i,n]),g[7],'dsKey')}
      ${range('기준 레벨',8,-54,-2,1,' dB',1)}${range('어택',9,1,80,1,' ms',1)}${range('릴리스',10,20,1500,5,' ms',1)}
      ${meterPair('감쇠',12)}<p>줄이고 싶은 채널의 DUCK을 올리세요. 감지 신호는 페이더 앞에서 읽습니다.</p>
      <button id="dsPump">킥 → 음악 펌핑</button><button id="dsOff">사이드체인 해제</button>`;
    if(j===3)el.innerHTML=`<h4>MIC INPUT</h4>${meterPair('IN',9)}
       <button id="dsMic" ${acquiring?'disabled':''} class="${device?'hot':''}">${device?'입력 연결 해제':acquiring?'권한 대기 중':'마이크 연결'}</button>
       ${device?`<button id="micAir" class="${num(9,7)?'':'hot'}">${num(9,7)?'송출 시작':'송출 중 · 음소거'}</button>`:''}
       ${check('저역 차단 필터',11)}${range('차단 주파수',12,50,300,5,' Hz',1)}
       <button id="dsTalk">말할 때 배경음 낮추기</button>
       <p>첫 연결은 음소거 상태입니다. 피드백을 피하려면 헤드폰을 착용하세요. 10번 채널에서 음량과 EQ, 컴프레서, 잔향을 조절합니다.</p>`;
    if(j===4)el.innerHTML=`<h4>MONITOR</h4><button id="dsRoute">${phoneOptions[route]}　›</button>
       ${meterPair('CUE',14)}${range('헤드폰 음량','phones',0,1,.01,'%',100,phoneVol)}${range('CUE ↔ MASTER','mix',0,1,.01,'%',100,phoneMix)}
       <h4>BOOTH</h4>${meterPair('OUT',13)}${select('소스',[[0,'메인 믹스'],[1,'CUE'],[2,'멀티트랙'],[3,'라이브 루프']],g[14],'dsBooth')}
       ${range('부스 음량',13,0,1.25,.01)}${check('부스에 마이크 원음 포함',15)}
       <p>${route===3?'1·2 마스터 / 3·4 CUE / 5·6 부스':route===4?'1·2 마스터 / 3 모노 CUE / 4 모노 부스':'부스 단독 출력에는 4채널 이상 장치와 부스 출력 설정이 필요합니다.'}</p>`;
    if(j===5)el.innerHTML=`<h4>MIXER SCENES</h4><div class="dsScenes">${slots.map((s,i)=>`<button data-scene="${i}" class="${i===slot?'on':''}"><small>${i+1}</small> ${sanitize(s?.name||'비어 있음')}</button>`).join('')}</div>
     <input aria-label="장면 이름" id="dsName" maxlength="32" value="${sanitize(slots[slot]?.name||('장면 '+(slot+1)))}">
     <div class="dsRow"><button id="dsStore">저장</button><button id="dsRecall" ${slots[slot]?'':'disabled'}>불러오기</button></div>
     <p>덱 믹스·FX, 전체 채널과 마스터 설정을 이 브라우저에 저장합니다. 곡과 재생 위치, 마이크 송출 및 모니터 경로는 유지됩니다.</p>`;
    bindPanel(el);
 }

 function bindPanel(el){
    metersBus=qa('[data-level]',el);
    const on=(id,fn)=>{const b=q('#'+id);if(b)b.onclick=fn};
    for(const input of qa('[data-main]',el)){
       const k=input.dataset.main;
       const render=()=>txt(q('output',input.parentNode),k.startsWith('eq')?readout(k.slice(2),+input.value):Math.round(input.value*input.dataset.scale)+input.dataset.unit);
       input.oninput=()=>{const x=+input.value;
         if(k.startsWith('eq')){const s=k.slice(2);bus[s]=x;ctrl(0,59+busEQ.indexOf(s),eqGain(x));displayBus()}
         else if(k==='phones')ctrl(0,52,phoneVol=x);
         else if(k==='mix')ctrl(0,53,phoneMix=x);
         else setShared(+k,x);render()
       };render()
    }
    for(const b of qa('[data-switch]',el)){
       const k=+b.dataset.switch;marked(b,config.master[k]);
       b.onclick=()=>{setShared(k,+!config.master[k]);marked(b,config.master[k])}
    }
    const bind=(id,fn)=>{const e=q('#'+id);if(e)e.onchange=()=>fn(+e.value)};
    bind('dsCeil',v=>{bus.ceil=v;ctrl(0,62,v);displayBus()});
    bind('dsCurve',v=>{bus.curve=v;ctrl(0,56,v);displayBus()});
    bind('dsBeats',v=>setShared(2,v));bind('dsKey',v=>setShared(7,v));bind('dsBooth',v=>setShared(14,v));
    bind('dsBpm',v=>{q('#dsBpm').value=v=clamp(v,40,240);setShared(1,v)});
    let taps=[];
    on('dsTap',()=>{const now=performance.now();if(now-(taps.at(-1)||0)>1600)taps=[];taps.push(now);if(taps.length>6)taps.shift();if(taps.length>1){
       const bpm=clamp(Math.round(60000*(taps.length-1)/(now-taps[0])),40,240);
       setShared(1,bpm);q('#dsBpm').value=bpm
    }});
    for(const [id,k,c] of [['dsMono','mono',58],['dsReverse','reverse',57]]){
       marked(q('#'+id),bus[k]);on(id,()=>{ctrl(0,c,+(bus[k]=!bus[k]));displayBus();marked(q('#'+id),bus[k])})
    }
    on('dsReset',()=>{if(!confirm('채널과 효과를 기본 설정으로 되돌릴까요?'))return;reset();clearMix();build()});
    on('dsDry',()=>{decks.forEach(fxOff);fxOff(Live.rack);config.strips.forEach((s,i)=>{for(const k of [10,11,12,14])set(i,k,k===14?.5:0)});emit([10,17,1]);refresh();toast('FX와 잔향을 해제했습니다.')});
    function preset(source){
       setShared(7,source);setShared(8,source===9?-34:-24);setShared(9,4);setShared(10,source===9?425:190);
       for(let i=0;i<10;i++)set(i,12,i===9||source===10&&i===5?0:source===9?.73:.69);
       showPanel(2);refresh()
    }
    on('dsPump',()=>preset(10));on('dsTalk',()=>preset(9));on('dsOff',()=>{for(let i=0;i<10;i++)set(i,12,0);refresh()});
    on('dsRoute',openPrefs);
    on('dsMic',async()=>{
       if(device){disconnect();showPanel(3);return}
       acquiring=true;showPanel(3);
       try{
         const lease=await InputBus.open(()=>{disconnect();if(fullMixer&&panel===3)showPanel(3);toast('마이크 입력 연결이 종료되었습니다.')});
         if(!expert){lease.stop();return}
         device=lease;set(9,7,1);emit([10,16,1]);toast('마이크 연결 완료 · 헤드폰 확인 후 송출을 켜세요.')
       }catch(e){toast(e.name==='NotAllowedError'?'마이크 권한이 거부되었습니다.':e.message)}
       finally{acquiring=false;if(fullMixer&&expert&&panel===3)showPanel(3)}
    });
    on('micAir',()=>{set(9,7,+!num(9,7));refresh();syncMic()});
    qa('[data-scene]').forEach(b=>b.onclick=()=>{slot=+b.dataset.scene;showPanel(5)});
    on('dsStore',()=>{
       if(slots[slot]&&!confirm('저장한 장면을 덮어쓸까요?'))return;
       const prev=slots[slot],name=q('#dsName').value.trim()||'장면 '+(slot+1);
       slots[slot]=capture(name);
       if(!storage.set('scenes114',slots)){slots[slot]=prev;toast('기기 저장 공간을 확인하세요.');return}
       showPanel(5);toast(name+' 저장 완료')
    });
    on('dsRecall',()=>{if(slots[slot]){restore(slots[slot]);toast(slots[slot].name+' 적용 완료')}});
 }
 function micBadge(){
   for(const key of $$('.micStop')){
     key.hidden=!device;
     if(device){
       const active=!num(9,7);key.classList.toggle('hot',active);
       txt(key,active?'● MIC ON  ×':'MIC 대기  ×');
       key.title='라이브 마이크 연결 해제';
       key.setAttribute('aria-label',(active?'마이크 송출 중':'마이크 대기 중')+' · 라이브 마이크 연결 해제');
       key.onclick=()=>{disconnect();if(fullMixer&&panel===3)showPanel(3);toast('라이브 마이크 연결 해제')}
     }
   }
 }
 function syncMic(){
    const b=q('#micAir');if(!b)return;
    const live=device&&!num(9,7);b.classList.toggle('hot',!!live);txt(b,live?'송출 중 · 음소거':'송출 시작')
 }
 function capture(name){
    return SongTools.copy({name,config,bus,mixVal,masterVol,channels:decks.map(d=>({values:d.values,ch:d.ch,fx:d.fx}))})
 }
 function restore(s){
   const snap=SongTools.copy(s),old=config;
   config=snap.config;
   for(const k of [13,14,15])config.master[k]=old.master[k];
   config.strips.forEach((c,i)=>c[9]=old.strips[i][9]);
   for(const k of [7,8])config.strips[9][k]=old.strips[9][k];
   bus=snap.bus;
   ctrl(0,56,+bus.curve);ctrl(0,57,+bus.reverse);ctrl(0,58,+bus.mono);
   busEQ.forEach((k,j)=>ctrl(0,59+j,eqGain(bus[k])));ctrl(0,62,bus.ceil);
   decks.forEach((d,i)=>{
      fxOff(d);const c=snap.channels[i];d.ch=c.ch;d.fx=c.fx;d.fxPage=0;
      for(const [k,v] of Object.entries(c.values))if(k!=='echo')setValue(d,k,v);
      for(const [k,v] of [d.ch.mute,d.ch.solo,d.ch.assign,d.ch.pan*2-1,d.ch.comp,d.ch.kills].entries())ctrl(i,37+k,+v);
      d.fx.forEach((f,j)=>sendFX(d,j));if(d.view)displayRack(d);mixerUpdate(d)
   });
   setCross(snap.mixVal);setVolume(snap.masterVol);send();touched.clear();lastCC.clear();build()
 }
 function disconnect(){
    device?.stop();device=null;set(9,7,1);set(9,8,0);set(9,9,0);emit([10,16,0])
 }
 function reset(){disconnect();config=fresh();send();emit([10,17,1])}
 function build(){
   Windows.shell('Mixer').classList.toggle('expert',expert&&fullMixer);
   if(!fullMixer||!expert){root.replaceChildren();controls=[];return}
   root.innerHTML=`<div class="dsTop"><strong>${icon('mix')} 통합 믹서</strong>
      <nav>${['센드 · 컬러 FX','트림 · EQ','팬 · 컴프'].map((s,i)=>`<button data-page="${i}">${s}</button>`).join('')}</nav>
      <div class="dsScroll" hidden><button id="dsLeft" aria-label="앞 채널 보기">${icon("left")}</button><button id="dsRight" aria-label="뒤 채널 보기">${icon("right")}</button></div><span class="dsMicStatus"></span><button id="dsPrefs">${icon('settings')} 설정</button></div>
    <div class="dsChannels"></div>
    <aside class="dsMaster"><div class="dsStereo"><b>MASTER</b><div><div class="level"></div><div class="level"></div></div></div>
    <input id="dsMasterVol" type="range" data-map="g.master" min="0" max="1.25" step=".005" aria-label="통합 마스터 음량">
    <nav>${['마스터','리턴','사이드체인','마이크','모니터','장면'].map((s,i)=>`<button data-panel="${i}">${s}</button>`).join('')}</nav><div class="dsPage"></div></aside>
    <div class="dsCross"><b>L</b><input data-map="g.cross" aria-label="통합 크로스페이더" min="0" max="1" step=".002" type="range"><b>R</b><button>중앙</button></div>`;
   q('#dsPrefs').onclick=()=>openPrefs('audio');q('#dsMasterVol').oninput=e=>setVolume(+e.target.value);
   q('.dsCross input').oninput=e=>setCross(+e.target.value);q('.dsCross button').onclick=()=>setCross(.5);
   qa('[data-page]').forEach((b,i)=>{marked(b,page===i);b.onclick=()=>{page=i;qa('[data-page]').forEach((n,j)=>marked(n,j===i));buildStrips()}});
   qa('[data-panel]').forEach((b,i)=>b.onclick=()=>showPanel(i));
   const ch=q('.dsChannels');
   q('#dsLeft').onclick=()=>{ch.scrollLeft-=ch.clientWidth*.85};
   q('#dsRight').onclick=()=>{ch.scrollLeft+=ch.clientWidth*.85};
   buildStrips();showPanel(panel);frame(performance.now(),true)
 }
 function frame(now,force=false){
   if(!expert||!fullMixer||!root.firstChild)return;
   meters.forEach((el,i)=>level(el,levels[i]||0));
   metersBus.forEach(el=>level(el,levels[+el.dataset.level]||0));
   level(q('.dsStereo .level'),decks[0].st[15]);level(q('.dsStereo .level:last-child'),decks[0].st[16]);
   if(!force&&now-last<65)return;last=now;
   const sc=q('.dsChannels'),nav=q('.dsScroll'),hidden=sc.clientWidth>=sc.scrollWidth-2;
   if(nav.hidden!==hidden)nav.hidden=hidden;
   if(!hidden){q('#dsLeft').disabled=sc.scrollLeft<2;q('#dsRight').disabled=sc.scrollLeft+sc.clientWidth>=sc.scrollWidth-2}
   refresh();syncMic();q('#dsMasterVol').value=masterVol;q('.dsCross input').value=mixVal;
   const status=q('.dsMicStatus');txt(status,device?(num(9,7)?'MIC · 대기':'● MIC ON'):'');status.classList.toggle('hot',!!device&&!num(9,7))
 }
 function enable(x){
   expert=x;storage.set('advanced114',x);
   if(!expert){disconnect();if(route>=3)setRoute(0);else config.strips.forEach(s=>s[9]=0)}
   send();build()
 }
 function routed(){
   config.strips.forEach(s=>s[9]=0);
   if(fullMixer&&expert&&panel===4)showPanel(4)
 }
 function midi(k,x,key){
   if(!expert)return;
   const [i,j]=k.slice(1).split('_').map(Number);if(i===9&&!device)return;
   if(k[0]==='b'){if(i===9&&j===7&&!device)return;set(i,j,+!num(i,j));return}
   const prev=lastCC.get(key)??x,cur=num(i,j);lastCC.set(key,x);
   if(!touched.has(key)&&Math.abs(cur-x)>.04&&(prev-cur)*(x-cur)>0)return;
   touched.add(key);set(i,j,x)
 }
 function mapName(k){const [i,j]=k.slice(1).split('_').map(Number);return names[i]+' · '+caption[j]}
 function saved(){return {expert,slots:SongTools.copy(slots),slot,scene:capture('Project'),panel,page}}
 function restoreProject(s){
   disconnect();expert=!!s?.expert;slots=s?.slots||Array(8).fill(null);slot=s?.slot||0;
   panel=s?.panel||0;page=s?.page||0;
   config=s?.scene.config||fresh();config.strips[9][7]=1;config.strips[9][8]=0;
   if(!route)config.strips.forEach(c=>c[9]=0);
   if(!s){bus=busDefaults();setCross(.5);setVolume(.75)}
   restore(s?.scene||capture('New'));if(fullMixer)renderMixer();build()
 }
 return {saved,restoreProject,get busy(){return acquiring},build,frame,enable,reset,micBadge,init:send,routed,disconnect,midi,mapName,receive:l=>{if(l)levels=l},get expert(){return expert},get mic(){return !!device}}
})();
