'use strict';
// The two physical sides retain their layout through A/C and B/D switches.
// Sound assignments are the same 32 slots used by the Remix sampler.
const PerformancePads=(()=>{
 const prefs=storage.get('padSurface116',[])||[],sides=[0,1].map(side=>{
   const s=prefs[side]||{};
   return {side,show:s.show===true,bank:[0,1].includes(s.bank)?s.bank:side,level:clamp(Number(s.level)||1,.1,1),roll:0,edit:false,last:-1}
 });
 const palette=['#48e4cc','#47ceff','#a893ff','#ff89bb','#ffc15c','#ff9370','#fd809b','#f3b36d',
   '#6fcbff','#859cff','#af91ff','#de8bff','#67e2a7','#6dd4dc','#95a5ff','#ff94af'];
 const keys='12345678QWERTYUI';
 const letter=i=>'AB'[i>>4]+String(1+i%16).padStart(2,'0');

 const pending=new Map(),memo=new WeakMap();
 const idx=(s,j)=>s.bank*16+j;
 function hit(s,j,v=1){
   const i=idx(s,j),tempo=s.deck.bpm*s.deck.st[2]||120;
   const end=Remix.routeHit(i,clamp(s.level*v,.01,1),s.roll?60*s.roll/tempo:0);
   const release=()=>{if(pending.get(i)===release){pending.delete(i);end()}};
   pending.set(i,release);return release
 }
 function stop(s){
   for(let j=0;j<16;j++){
      const i=idx(s,j);pending.delete(i);Remix.releaseRoute(i);Remix.halt(i)
   }
 }
 function shape(p){
   if(!p.pcm)return '';
   const old=memo.get(p.pcm);
   if(old?.from===p.from&&old.to===p.to)return old.path;
   const lo=Math.floor(p.from*p.pcm.length/2),hi=Math.floor(p.to*p.pcm.length/2);
   let path='';
   for(let x=0;x<48;x++){
     const a=Math.floor(lo+(hi-lo)*x/48),b=Math.floor(lo+(hi-lo)*(x+1)/48);
     let peak=0;
     for(let k=a;k<b;k+=Math.max(1,Math.floor((b-a)/100)))peak=Math.max(peak,Math.abs(p.pcm[2*k]),Math.abs(p.pcm[2*k+1]));
     const y=Math.max(.5,Math.round(9*Math.sqrt(peak/32768)));
     path+='M'+(x*2+1)+' '+(10-y)+'v'+2*y
   }
   memo.set(p.pcm,{from:p.from,to:p.to,path});return path
 }
 function refresh(){
   for(const s of sides){
     if(!s.show||!s.buttons)continue;
     s.last=-1;
     s.buttons.forEach((b,j)=>{
       const i=idx(s,j),p=Remix.prepareSlot(i),key=(s.side?'⇧':'')+keys[j],mode=['1 SHOT','GATE','LOOP'][p.mode];
       const meta=Remix.actionInfo(i);
       b.style.setProperty('--ink',meta?.tone||palette[j]);
       b.classList.toggle('isRoute',!!meta);
       if(meta){
         b.title=meta.title;b.setAttribute('aria-label',meta.title);
         $('em',b).textContent=letter(i);$('b',b).textContent=meta.tag+' · '+meta.name;
         $('small',b).textContent=s.edit?'할당 편집':meta.hint;
         $('kbd',b).textContent=key;$('path',b).setAttribute('d','');return
       }
       const caption=s.edit?'편집':s.roll?'ROLL 1/'+(4/s.roll):mode;
       b.setAttribute('aria-label',letter(i)+' · '+p.name+' · '+caption);
       b.title=letter(i)+' · '+p.name+' · '+caption+' · '+key;
       $('em',b).textContent=letter(i);$('b',b).textContent=p.name;
       $('small',b).textContent=caption;
       $('kbd',b).textContent=key;$('path',b).setAttribute('d',shape(p))
     })
   }
 }
 function frame(state){
   for(const s of sides){
     if(!s.show||!s.buttons)continue;
     s.last=state[8+s.bank];
     s.buttons.forEach((b,j)=>b.classList.toggle('sounding',Remix.routedLive(idx(s,j))))
   }
 }
 function attach(d){
   const side=d.i%2,s=sides[side],root=d.view,art=$('.art',root);
   const dir=side?'오른쪽':'왼쪽';
   s.deck=d;s.edit=false;s.last=-1;
   const panel=document.createElement('section');panel.className='padPanel';panel.setAttribute('aria-label',dir+' 샘플러 패드');
   panel.innerHTML=`<div class="surfaceBar">
      <div class="surfaceBank"><button title="뱅크 A" aria-label="뱅크 A">A</button><button title="뱅크 B" aria-label="뱅크 B">B</button></div>
      <label title="패드 타격 세기">${icon('volume')}<input type="range" min=".1" max="1" step=".01" value="${s.level}" aria-label="${dir} 패드 세기"></label>
      <select aria-label="${dir} 패드 반복" title="패드를 누르는 동안 덱 템포에 맞춰 반복">
        <option value="0">반복 끔</option><option value="0.5">1/8</option><option value="0.25">1/16</option><option value="0.125">1/32</option></select>
      <button class="surfaceEdit">편집</button><button class="surfaceStop" title="현재 뱅크의 샘플 정지">${icon('stop')}<span>정지</span></button></div>
      <div class="surfaceGrid">${Array.from({length:16},(_,j)=>`<button class="surfaceHit" style="--ink:${palette[j]}" data-map="r.side${side}_${j}">
         <span><em></em><kbd></kbd></span><b></b><svg viewBox="0 0 96 20" preserveAspectRatio="none" aria-hidden="true"><path/></svg><small></small>
      </button>`).join('')}</div>`;
   $('.track',root).after(panel);
   s.buttons=$$('.surfaceHit',panel);
   const banks=$$('.surfaceBank button',panel),edit=$('.surfaceEdit',panel),roll=$('select',panel);
   const sync=()=>{
     root.classList.toggle('hasPad',s.show);
     const title=dir+' · '+(s.show?'턴테이블로 전환':'4×4 샘플러 패드로 전환');
     art.title=title;art.setAttribute('aria-label',title);art.setAttribute('aria-pressed',s.show);
     banks.forEach((b,i)=>marked(b,i===s.bank));
     roll.value=String(s.roll);marked(edit,s.edit);edit.textContent=s.edit?'완료':'편집';
     panel.classList.toggle('editing',s.edit);refresh()
   };
   art.onclick=()=>{
     cancelPointers();
     if(d.rack){d.rack=false;displayRack(d)}
     s.show=!s.show;s.edit=false;
     if(s.show)Remix.init();else s.roll=0;
     sync();
     if(s.show)toast(dir+' 패드 · '+(s.side?'Shift + ':'')+'1~8 / Q~I · 편집을 켜고 패드를 누르면 소리 설정')
   };
   banks.forEach((b,i)=>b.onclick=()=>{cancelPointers();s.bank=i;sync()});
   roll.onchange=()=>{cancelPointers();s.roll=+roll.value;sync();roll.blur()};
   const level=$('input',panel);
   level.oninput=()=>{s.level=+level.value;level.title='세기 '+Math.round(s.level*100)+'%'};
   level.onchange=()=>{level.blur()};
   edit.onclick=()=>{cancelPointers();s.edit=!s.edit;sync()};
   $('.surfaceStop',panel).onclick=()=>stop(s);
   s.buttons.forEach((b,j)=>{
     gesture(b,e=>{
       if(s.edit){editor(s,j);return}
       const end=hit(s,j,e.pointerType==='pen'&&e.pressure?e.pressure:1);return {end}
     });
     b.onclick=e=>{
       if(e.detail||e.pointerType)return;
       if(s.edit)editor(s,j);else{const end=hit(s,j);setTimeout(end,180)}
     }
   });
   sync()
 }
 function keyboard(e){
    const s=sides[+e.shiftKey];
    if(!s.show||s.deck.rack)return false;
    const key=e.code.replace(/^(Digit|Key)/,''),j=key.length===1?keys.indexOf(key):-1;
    if(j<0)return false;
    e.preventDefault();if(!e.repeat&&!heldKeys.has(e.code))heldKeys.set(e.code,hit(s,j));
    return true
 }
 function midi(k,v){
    const [a,b]=k.slice(4).split('_').map(Number);
    if(a>=0&&a<2&&b>=0&&b<16)return hit(sides[a],b,v)
 }
 function label(k){
    const [a,b]=k.slice(4).split('_').map(Number);return (a?'오른쪽':'왼쪽')+' 패드 '+(b+1)
 }

 function editor(s,j){
   Remix.init();
   const i=idx(s,j),p=Remix.getSlot(i),d=s.deck;
   if(Remix.actionInfo(i)){Remix.editBinding(i);return}
   if(!p.pcm){toast('패드를 준비하고 있습니다.');return}
   const dur=p.pcm.length/(2*p.sr);
   const choices=(key,values)=>`<select data-p="${key}">${values.map((v,n)=>`<option value="${n}" ${p[key]===n?'selected':''}>${v}</option>`).join('')}</select>`;
   const slider=(key,name,lo,hi,step)=>`<label>${name}<input type="range" data-p="${key}" min="${lo}" max="${hi}" step="${step}" value="${p[key]}"><output></output></label>`;
   modal('패드 '+letter(i)+' · 샘플 설정',`<div class="surfaceForm">
     <div class="row"><input type="text" aria-label="샘플 이름" maxlength="54" value="${sanitize(p.name)}"><button class="soft" id="spFile">파일 열기</button>
      <input type="file" hidden accept="audio/*,.wav,.mp3,.flac"><button class="soft" id="spLoop">${lettr(d.i)} 덱 루프</button></div>
     <div class="surfaceSelect"><label>재생 방식${choices('mode',['원샷','누르는 동안 반복','루프'])}</label><label>소리 끊기${choices('choke',['독립','그룹 1','그룹 2','그룹 3','그룹 4'])}</label></div>
     ${slider('gain','음량',0,1.5,.01)+slider('pan','좌우 팬',-1,1,.01)+slider('pitch','음높이',-24,24,1)+slider('from','시작점',0,1,.0001)+slider('to','끝점',0,1,.0001)}
     <p>같은 그룹에 있는 다른 패드를 치면 앞 소리가 멈춥니다. ${p.sync?'음높이를 변경하면 박자 맞춤이 꺼집니다. ':''}파일·덱 루프·기본음은 선택 즉시 이 샘플을 교체합니다. 양쪽 덱과 리믹스에서 소리를 공유합니다. 보관하려면 리믹스 → 샘플러 → 뱅크 저장을 누르세요.</p>
     <div class="row"><button class="soft" id="spReset">기본음 복원</button><button class="soft" id="spHear">미리 듣기</button><button class="soft" id="spStop">정지</button><button class="soft ok" id="spApply">적용</button></div></div>`);
   const f=$('.surfaceForm',content),sel=k=>$('[data-p="'+k+'"]',f),file=$('[type=file]',f);
   const patch=()=>{
      const values={name:$('[type=text]',f).value.trim()||p.name};
      for(const item of $$('[data-p]',f))values[item.dataset.p]=+item.value;
      if(values.pitch!==p.pitch)values.sync=0;
      return values
   };
   let original=null;
   const rollback=()=>{
      Remix.halt(i);
      if(original&&Remix.getSlot(i)===p)Remix.updateSlot(i,original);original=null
   };
   dialog.addEventListener('close',rollback,{once:true});
   for(const item of $$('input[type=range]',f)){
     const key=item.dataset.p;
     item.oninput=()=>{
        const min=Math.min(.5,.004/dur);
        if(key==='from')item.value=Math.min(+item.value,+sel('to').value-min);
        if(key==='to')item.value=Math.max(+item.value,+sel('from').value+min);
        const x=+item.value;
        item.nextElementSibling.textContent=key==='pitch'?x+' 반음':key==='pan'?(x===0?'C':(x>0?'R ':'L ')+Math.round(Math.abs(x)*100)):key==='gain'?Math.round(x*100)+'%':(x*dur).toFixed(3)+'초'
     };item.oninput()
   }
   const run=async fn=>{try{await fn()}catch(e){toast(e.message)}};
   $('#spFile').onclick=()=>file.click();
   file.onchange=()=>{if(file.files[0]){rollback();dialog.close();Remix.sampleFile(i,file.files[0])}};
   $('#spLoop').onclick=()=>run(async()=>{
      if(!d.st[3]||d.loading)throw Error('먼저 이 덱에서 LOOP를 켜세요.');
      const a=Math.round(d.st[4]*d.sr),b=Math.round(Math.min(d.duration,d.st[5])*d.sr);
      if(b-a>30*d.sr)throw Error('루프를 30초 이내로 줄여 주세요.');
      rollback();dialog.close();
      const sr=d.sr,name=lettr(d.i)+' · '+d.name,pcm=await Remix.getAudio(d,a,b);
      await Remix.putSample(i,{pcm,sr,name,mode:2})
   });
   $('#spReset').onclick=()=>run(async()=>{rollback();dialog.close();await Remix.resetSlot(i);toast(letter(i)+' 기본음 복원')});
   $('#spStop').onclick=()=>Remix.halt(i);
   $('#spHear').onclick=()=>run(()=>{
      rollback();original={...p};Remix.updateSlot(i,patch());Remix.hit(i,s.level,0)
   });
   $('#spApply').onclick=()=>run(()=>{
      rollback();Remix.updateSlot(i,patch());dialog.close()
   })
 }
 return {attach,refresh,frame,keyboard,midi,label,
    snapshot:()=>sides.map(({show,bank,level,roll})=>({show,bank,level,roll})),
    restore(a){pending.clear();sides.forEach((s,i)=>Object.assign(s,{show:false,bank:i,level:1,roll:0,edit:false,last:-1},a?.[i]))}
 }
})();
