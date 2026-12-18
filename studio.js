'use strict';
const panelsOut=new Map();
const $=(s,root=document)=>{
 const own=root.querySelector(s);if(own||root!==document)return own;
 for(const p of panelsOut.values()){const child=p.doc.querySelector(s);if(child)return child}
 return null
};
const $$=(s,root=document)=>{const list=[...root.querySelectorAll(s)];if(root===document)for(const p of panelsOut.values())list.push(...p.doc.querySelectorAll(s));return list};
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)), fmt=x=>x.toFixed(2), lettr=i=>'ABCD'[i];
const sanitize=s=>String(s).replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
const icons={
 loopStation:'M8 12a4 4 0 1 1 8 0 4 4 0 0 1-8 0M4 8a9 9 0 1 1-1 6M4 3v5h5',
 notation:'M2 5h20M2 9h20M2 13h20M2 17h20M15 17V3m0 14a3 2.5 0 1 1-6 0 3 2.5 0 1 1 6 0',
 scan:'M3 8V3h5m8 0h5v5m0 8v5h-5m-8 0H3v-5m-1-4h20M8 8h8m-8 8h8',
 windows:'M8 4h13v11h-3M3 9h13v11H3zM6 12h7',
 piano:'M3 4h18v16H3zM7 4v10h2V4M15 4v10h2V4M8 14v6M16 14v6',
 pencil:'M4 16 16 4l4 4L8 20H4zM13 7l4 4',

 hand:'M8 12V5a1.5 1.5 0 0 1 3 0v6-8a1.5 1.5 0 0 1 3 0v8-6a1.5 1.5 0 0 1 3 0v7-4a1.5 1.5 0 0 1 3 0v7c0 4-3 7-7 7-3 0-5-1-7-4l-3-5q-1-3 2-2l3 3z',
 microphone:'M9 6a3 3 0 0 1 6 0v5a3 3 0 0 1-6 0zM5 11a7 7 0 0 0 14 0m-7 7v3m-4 0h8',
 metro:'M5 20 9 4h6l4 16H5zm6-5 8-10M7 16h10',
 deck:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0m-6 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0m3 0q0 4-4 5.6M6 12q0-4 4-5.6',
 arrange:'M3 4h12v4H3zM8 10h13v4H8zM3 16h8v4H3zM15 16h6v4h-6z',
 split:'M4 4a3 3 0 1 0 4 4 3 3 0 0 0-4-4zm0 12a3 3 0 1 0 4 4 3 3 0 0 0-4-4zM8 8l13 12M8 16 21 4',
 copy:'M8 8h12v13H8zM4 16H3V3h12v1',
 undo:'M9 5 3 11l6 6M4 11h10a6 6 0 0 1 6 6v2',redo:'M15 5l6 6-6 6m5-6H10a6 6 0 0 0-6 6v2',
 begin:'M5 5v14M19 5 8 12l11 7z',del:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15m-8 4v7m4-7v7',
 auto:'M2 16l6-7 7 6 7-11M6 9a2 2 0 1 0 4 0 2 2 0 0 0-4 0M13 15a2 2 0 1 0 4 0 2 2 0 0 0-4 0',
 launch:'M3 3h4v4H3zM10 3h4v4h-4zM17 3h4v4h-4zM3 10h4v4H3zM10 10h4v4h-4zM3 17h4v4H3zM11 17v4m6-10v10l6-5z',
 left:'m15 5-7 7 7 7',right:'m9 5 7 7-7 7',stop:'M6 6h12v12H6z',
 pen:'m4 15 12-12 5 5L9 20l-6 1zM13 6l5 5',
 save:'M3 3h14l4 4v14H3zM7 3v6h9V3M7 21v-7h10v7',
 sound:'M3 12h1m3-4v8m4-13v18m4-16v14m4-11v8m3-4h1',
 pads:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 mix:'M4 3v8m0 4v6m8-18v3m0 5v10m8-18v12m0 4v2M2 11h4v4H2zM10 6h4v5h-4zM18 15h4v4h-4z',
 volume:'M11 4 5 9H2v6h3l6 5ZM15 8q4 4 0 8M18 5q7 7 0 14',
 muted:'M11 4 5 9H2v6h3l6 5ZM16 9l6 6m-6 0 6-6',
 plus:'M12 5v14M5 12h14',minus:'M5 12h14',x:'M6 6l12 12M6 18 18 6',
 midi:'M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0m5-1v1m2-5v1m3-2v1m3 0v1m2 3v1m-7 9v-4h4v4',
 settings:'M4 6h3m4 0h9M4 12h9m4 0h3M4 18h4m4 0h8M7 4h4v4H7zM13 10h4v4h-4zM8 16h4v4H8z',
 help:'M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0m7-3a3 3 0 1 1 4 3q-1 .4-1 2m0 3v.1',
 shrink:'M9 4v5H4m11-5v5h5M4 15h5v5m6 0v-5h5',
 expand:'M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5',grid:'M4 4v16M9 7v10M14 4v16M19 7v10',
 phones:'M3 15v-3a9 9 0 1 1 18 0v3M3 14h4v7H5q-2 0-2-2ZM21 14h-4v7h2q2 0 2-2Z',
 library:'M4 4v16M9 4v16M14 5l4-1 4 15-4 1Z',wave:'M3 10v4m4-8v12m5-15v18m5-14v10m4-7v4',
 folder:'M3 19V5h7l3 3h8v3M3 19h16l3-8H6ZM3 19l3-8',
 play:'M6 4v16l13-8Z',pause:'M6 5h4v14H6zM14 5h4v14h-4z',
 loop:'M4 11V9q0-3 3-3h12m-3-3 3 3-3 3m4 4v2q0 3-3 3H5m3 3-3-3 3-3',
 erase:'M2 12l7-8h13v16H9ZM12 9l6 6m-6 0 6-6',
 download:'M12 3v11m-4-4 4 4 4-4M4 15v5h16v-5'
};
function icon(k){return `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[k]}"/></svg>`}
$$('[data-icon]').forEach(b=>{b.insertAdjacentHTML('afterbegin',icon(b.dataset.icon));if(b.title)b.setAttribute('aria-label',b.title)});
let uid=0;
function artwork(i){
  const id='art'+(++uid), right=i%2;
  const [a,b,c,d]=[['#071b33','#0e897e','#9df9cf','#032033'],['#460f42','#ef5349','#ffda70','#300f30'],['#200d55','#7557e0','#c7d6ff','#170938'],['#471d3f','#c74b8e','#ffd3b4','#201327']][i];
  let stars='',sea='';
  for(let j=0;j<30;j++)stars+=`<circle cx="${(j*73.2)%98}" cy="${j*j*1.9%48}" r="${.22+j%4*.1}" fill="white" opacity=".7"/>`;
  for(let j=0;j<21;j++)sea+=`<path d="M${j*31%91} ${73+j*1.35}h${5+j%4*7}" stroke="${c}" opacity="${.6-j*.024}" stroke-width=".7"/>`;
  return `<svg viewBox="0 0 100 100" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${a}"/><stop offset=".46" stop-color="${b}"/><stop offset=".68" stop-color="${c}"/><stop offset="1" stop-color="${a}"/></linearGradient></defs><rect width="100" height="100" fill="url(#${id})"/>${stars}<circle cx="${right?56:46}" cy="42" r="${right?24:18}" fill="${c}"/><path fill="${a}" opacity=".63" d="M0 65V35L22 53 31 47 40 55 51 51 67 57 89 37 100 42V69Z"/><path fill="${a}" d="M0 62V48L12 42 36 61 53 58 63 62 81 51 100 55V68H0Z"/><path fill="${d}" d="M0 48L14 54 21 61 39 65 55 69 71 62 78 64 100 45V72H0Z"/>${sea}<path fill="${d}" d="M0 70L27 75 34 82 71 86 100 71V100H0Z" opacity=".76"/></svg>`;
}
const colors=['#47edce','#ff995a','#bba0ff','#ff78ac'];
const pads=['#39e6c6','#50b9ff','#ad95ff','#ff8a8c','#ffba5d','#fa78bf','#72dc84','#ffd86b'];
const names=['Midnight Tide','Solar Drift','Violet Air','Rose Atlas'];
const bpms=[120,128,116,124];
let demoLoad=true;
let library=names.map((name,id)=>({name,id,bpm:bpms[id],demo:true,key:'demo-v1-'+id})), active=[0,1];
library.push({id:4,name:'Scratch Lab · 스크래치 연습',key:'scratch-lab-110',bpm:120,demo:true,practice:true});
const stemLesson={id:5,name:'Stem Lab · AI 분리 연습',key:'stem-lab-111',bpm:120,demo:true,lesson:true};
library.push(stemLesson);
const knobs=[['gain','TRIM',20],['hi','HIGH',23],['mid','MID',22],['lo','LOW',21],['filter','FILTER',24],['echo','FX 1',26]];
const defaults=()=>({gain:.5,hi:.5,mid:.5,lo:.5,filter:.5,echo:0,vol:.9});
const decks=names.map((name,i)=>({i,name,values:defaults(),duration:0,track:null,token:0,
  bpm:bpms[i],offset:0,grid:true,slip:false,vinyl:true,rev:false,len:4,bank:0,clear:false,loading:false,hot:Array(8).fill(null),
  st:[0,0,1,0,0,0,0,-1,0,0,0,0,0,1,0,0,0]}));
const storage={get(k,def){try{return JSON.parse(localStorage.getItem('dj1:'+k))??def}catch{return def}},set(k,v){try{localStorage.setItem('dj1:'+k,JSON.stringify(v));return true}catch{return false}}};
const dialog=$('#dialog'), content=$('#content');
// v1.10 performance controls
const effectNames=['','Echo','Ping Pong','Delay','Reverb','Flanger','Phaser','Gate','Crush','Drive','Auto Pan'];
const parameters=['','피드백','피드백','반복음','잔향','피드백','피드백','게이트 폭','해상도 감소','게인','이동 폭'];
const padFX=[['ECHO',1,.5,.77,.65],['PING',2,.25,.82,.72],['VERB',4,1,.86,.77],['FLG',5,.5,.95,.54],['GATE',7,.25,1,.5],['CRSH',8,1,.8,.68],['DRV',9,1,.83,.47],['PAN',10,1,.99,1]];
const fractions=[[.125,'⅛'],[.25,'¼'],[1/3,'⅓'],[.5,'½'],[.75,'¾'],[1,'1'],[1.5,'1½'],[2,'2']];
const freshFX=()=>[{type:1,beat:.5,amount:.47,wet:.38,enabled:false},{type:4,beat:1,amount:.47,wet:.26,enabled:false}];
const newChannel=i=>({mute:false,solo:false,pan:.5,comp:0,kills:0,assign:i%2?1:-1});
const extra=i=>({lock:true,semi:0,fx:freshFX(),ch:newChannel(i),rollHeld:[],padHeld:[],rack:false,fxPage:0});
let fullMixer=false;
const busDefaults=()=>({curve:0,reverse:false,mono:false,ceil:1,lo:.5,mid:.5,hi:.5});
let bus=busDefaults();
function marked(button,v){
 if(!button)return;
 button.classList.toggle('on',!!v);
 button.setAttribute('aria-pressed',!!v);
}
function keyLock(d,on){
 d.lock=on;ctrl(d.i,31,+on);showPitch(d);
}
function showPitch(d){
 if(d.view){
   const btn=$('.key',d.view);marked(btn,d.lock);
   btn.textContent=d.lock&&d.semi?'KEY '+(d.semi>0?'+':'')+d.semi:'KEY LOCK';
 }
}
function padEffect(d,j,depth){
 const token={j,depth};d.padHeld.push(token);
 function apply(){
   if(!d.padHeld.length){ctrl(d.i,35,8,0);return}
   const top=d.padHeld.at(-1),[,type,beat,wet,amount]=padFX[top.j];
   ctrl(d.i,33,8,type);ctrl(d.i,34,8,beat);ctrl(d.i,36,8,amount);ctrl(d.i,35,8,top.depth??wet);
 }
 apply();
 return ()=>{d.padHeld=d.padHeld.filter(k=>k!==token);apply()};
}
function sendFX(d,slot){
 if(d.i===4)Live.changed();
 const f=d.fx[slot],level=f.enabled?f.wet:0;
 ctrl(d.i,33,slot,f.type);ctrl(d.i,34,slot,f.beat);
 ctrl(d.i,36,slot,f.amount);ctrl(d.i,35,slot,level);
 if(slot===0&&d.i!==4){d.values.echo=level;if(d.view)showValue(d,'echo')}
 reflectFX(d);
}
function fxOff(d){
 d.fx.forEach((f,k)=>{f.enabled=false;sendFX(d,k)});
 if(d.i!==4){d.padHeld=[];ctrl(d.i,35,8,0)}
}
function fxRoot(d){return d.i===4?$('#liveRack'):d.view?$('.rack',d.view):null}
function reflectFX(d){
 const active=d.fx.filter(f=>f.enabled&&f.wet>0).length;
 if(d.i===4){
   const key=$('#liveFX');if(key){marked(key,active>0);txt(key,active?'FX · '+active:'FX')}
 }else{
   if(!d.view)return;
   const toggle=$('.rackToggle',d.view);
   toggle.classList.toggle('processing',active>0);
   txt(toggle,d.rack?'JOG':active?'FX '+active:'FX');
   if(!d.rack)return;
 }
 const rack=fxRoot(d);if(!rack)return;
 const cards=$$('.processor',rack);
 cards.forEach(card=>{
   const k=+card.dataset.slot,f=d.fx[k],btn=$('.fxSwitch',card),hasBeat=[1,2,3,5,6,7,10].includes(f.type);
   if(!f)return;marked(btn,f.enabled);btn.textContent=(k+1)+(f.enabled?' ON':' OFF');
   card.classList.toggle('running',f.enabled);
   $('.fxParam',card).textContent=parameters[f.type];
   const select=$('.fxBeats',card);
   select.disabled=!hasBeat;
   select.value=hasBeat?f.beat:'-';
   for(const param of ['wet','amount']){
     let v=Math.round(100*f[param]);$('input[data-fx='+param+']',card).value=v;
     $('output.'+param,card).textContent=v+'%';
   }
 });
}
const MAX_FX=8;
function displayRack(d){
 const rack=fxRoot(d);if(!rack)return;
 if(d.i!==4){
   const r=d.view;
   const button=$('.rackToggle',r);marked(button,d.rack);
   button.classList.toggle('hasParts',!!d.stems?.active);
   button.title=d.rack?(r.classList.contains('hasPad')?'패드로 돌아가기':'조그 휠로 돌아가기'):'이펙터 열기';
   r.classList.toggle('expandFX',d.rack);
   if(!d.rack){rack.replaceChildren();reflectFX(d);return}
 }
 const pages=Math.ceil(d.fx.length/2);
 d.fxPage=clamp(d.fxPage||0,0,pages-1);
 const start=2*d.fxPage;
 rack.innerHTML=`<div class="racktop">
 <strong>${d.i===4?'LIVE':lettr(d.i)} FX</strong>
 <div class="fxNav"><button aria-label="이전 효과" ${!start?'disabled':''} data-prev>${icon('left')}</button>
 <span>${start+1}${d.fx[start+1]?'–'+(start+2):''} / ${d.fx.length}</span>
 <button aria-label="다음 효과" ${d.fxPage+1===pages?'disabled':''} data-next>${icon('right')}</button></div>
 <button class="soft" data-fx-add aria-label="효과 추가" ${d.fx.length>=MAX_FX?'disabled':''}>＋ FX</button>
 <button class="soft" data-dry>전체 해제</button></div>
 ${d.fx.map((f,k)=>k<start||k>=start+2?'':`<div class="processor" data-slot="${k}">
  <div class="fxHead">
   <button class="fxSwitch hard" title="효과 ${k+1} 켜기·끄기"></button>
   <select aria-label="효과 ${k+1} 종류" class="fxType">${effectNames.slice(1).map((v,j)=>`<option value="${j+1}" ${f.type===j+1?'selected':''}>${v}</option>`).join('')}</select>
   <select aria-label="효과 ${k+1} 박자" class="fxBeats"><option hidden value="-">고정</option>${fractions.map(([n,l])=>`<option value="${n}">${l} 박</option>`).join('')}</select>
   ${k>=2?`<button data-fx-del title="효과 ${k+1} 삭제" aria-label="효과 ${k+1} 삭제">${icon('x')}</button>`:''}
  </div>
  <div class="fxLine">
   <label><span>효과량 <output class="wet"></output></span><input data-fx="wet" type="range" min="0" max="100"></label>
   <label><span><b class="fxParam"></b><output class="amount"></output></span><input data-fx="amount" type="range" min="0" max="100"></label>
  </div>
 </div>`).join('')}`;
 if(d.fx.length-start===1)rack.insertAdjacentHTML('beforeend',`<button class="fxEmpty">${icon('plus')} 효과 추가</button>`);
 const add=()=>{
   if(d.fx.length>=MAX_FX)return;
   if(d.i===4)Live.changed();
   d.fx.push({type:[1,4,5,7,2,6,10,8][d.fx.length],beat:.5,amount:.45,wet:.3,enabled:false});
   d.fxPage=Math.floor((d.fx.length-1)/2);displayRack(d);
 };
 $('[data-prev]',rack).onclick=()=>{d.fxPage--;displayRack(d)};
 $('[data-next]',rack).onclick=()=>{d.fxPage++;displayRack(d)};
 $('[data-fx-add]',rack).onclick=add;
 if($('.fxEmpty',rack))$('.fxEmpty',rack).onclick=add;
 $('[data-dry]',rack).onclick=()=>fxOff(d);
 $$('.processor',rack).forEach(card=>{
   const k=+card.dataset.slot,f=d.fx[k];
   const del=$('[data-fx-del]',card);
   if(del)del.onclick=()=>{
     if(d.i===4)Live.changed();
     d.fx.splice(k,1);ctrl(d.i,35,d.fx.length,0);
     rack.replaceChildren();
     for(let j=k;j<d.fx.length;j++)sendFX(d,j);
     displayRack(d)
   };
   $('.fxSwitch',card).onclick=()=>{f.enabled=!f.enabled;if(!f.wet)f.wet=.35;sendFX(d,k)};
   $('.fxType',card).onchange=e=>{f.type=+e.target.value;sendFX(d,k)};
   $('.fxBeats',card).onchange=e=>{f.beat=+e.target.value;sendFX(d,k)};
   $$('input',card).forEach(n=>n.oninput=()=>{f[n.dataset.fx]=n.value/100;if(n.dataset.fx==='wet')f.enabled=f.wet>0;sendFX(d,k)});
 });reflectFX(d);
}
function clearMix(){
 for(const d of decks){
   fxOff(d);
   d.ch=newChannel(d.i);
   for(let [k,v] of Object.entries(defaults()))setValue(d,k,v);
   for(const [cmd,v] of [[37,0],[38,0],[39,d.ch.assign],[40,0],[41,0],[42,0]])ctrl(d.i,cmd,v);
   if(d.view)mixAlert(d);
 }
 bus=busDefaults();for(let c=56;c<63;c++)ctrl(0,c,c>=59?1:0);
 setVolume(.75);setCross(.5);displayBus();
 if(fullMixer)renderMixer();
}
function mixAlert(d){
 if(!d.view)return;
 const item=$('.trackInfo small',d.view);
 const soloOther=decks.some(x=>x.ch.solo)&&!d.ch.solo;
 const alerts=[d.ch.mute?'MUTE':d.ch.solo?'SOLO':soloOther?'SOLO 대기':'',d.ch.kills?'EQ KILL':'',d.ch.assign===0?'THRU':d.ch.assign===(d.i%2?1:-1)?'':d.ch.assign===1?'CF R':'CF L'].filter(Boolean);
 item.classList.toggle('mixAlert',!!alerts.length);
 item.textContent=alerts.length?alerts.join(' · '):d.track?(d.track.demo?'Studio Originals  ·  DEMO':d.track.file.name.split('.').pop().toUpperCase()+'  ·  '+time(d.duration)):(demoLoad?'DEMO':'음원 없음');
}

const busEQ=['lo','mid','hi'];
const rangeUI=(name,key,x,label,reset=.5)=>`<div class="stripRange">
 <div><button data-restore="${key}" title="${label} 기본값" data-reset="${reset}">${label}</button><output data-ind="${key}"></output></div>
 <input type="range" data-control="${key}" min="0" max="100" value="${Math.round(x*100)}" aria-label="${name} ${label}">
</div>`;
function readout(k,val){
 let percent=Math.round(100*val);
 if(k==='pan')return percent===50?'C':(percent<50?'L ':'R ')+Math.abs(percent*2-100);
 if(['comp','vol','master'].includes(k))return percent+'%';
 const linear=k==='gain'?val*2:eqGain(val);
 if(!linear)return 'KILL';
 return (val>.5?'+':'')+(20*Math.log10(linear)).toFixed(1)+' dB';
}
function mixerUpdate(d){
 for(let x of decks)mixAlert(x);
 const root=d.strip;if(!root||!fullMixer)return;
 const ch=d.ch;
 for(let k of ['gain','lo','mid','hi','comp','pan','vol']){
    let v=k in ch?ch[k]:d.values[k];
    const input=$('[data-control='+k+']',root);
    if(input)input.value=Math.round(v*100);
    txt($('[data-ind='+k+']',root),readout(k,v));
 }
 setFader($('.proVolume',root),1-d.values.vol);
 for(const b of $$('[data-route]',root))marked(b,+b.dataset.route===ch.assign);
 for(const b of $$('[data-kill]',root))marked(b,ch.kills&(+b.dataset.kill));
 marked($('.proMute',root),ch.mute);marked($('.proSolo',root),ch.solo);
 $('.proName',root).textContent=d.track?d.name:d.loading?'준비 중':'곡 열기';
 $('.proName',root).title=d.track?d.name+' · 곡 열기':'곡 열기';
 for(const btn of $$('button,input',root))if(!btn.matches('.proName'))btn.disabled=!d.track||d.loading;
}
function channelStrip(d){
 const name=lettr(d.i),ch=d.ch;
 return `<section class="strip" data-strip="${d.i}" style="--accent:${colors[d.i]}">
  <div class="stripTop"><b>${name}</b><button class="proName"></button><button class="proPlay" title="${name} 재생·일시정지">${icon('play')}</button></div>
  <div class="stripModes"><button class="proMute">MUTE</button><button class="proSolo">SOLO</button><button class="proCue">CUE</button></div>
  <div class="stripBody">
   <div class="stripEq">${[['gain','TRIM'],['hi','HIGH'],['mid','MID'],['lo','LOW'],['pan','PAN'],['comp','COMP']].map(([k,l])=>rangeUI(name,k,k in ch?ch[k]:d.values[k],l,k==='comp'?0:.5)).join('')}</div>
   <div class="stripVolume"><span>VOL</span><div class="volumeRow"><div class="fader proVolume" tabindex="0" role="slider" aria-label="${name} 채널 볼륨"><i></i><s></s></div><div class="meter"></div></div><output data-ind="vol"></output></div>
  </div>
  <div class="stripModes"><small>KILL</small><button data-kill="1">LO</button><button data-kill="2">MID</button><button data-kill="4">HI</button></div>
  <div class="stripModes"><small>CF</small><button data-route="-1">L</button><button data-route="0">THRU</button><button data-route="1">R</button></div>
 </section>`;
}
function displayBus(){
 const crossLabel=$('.xfade span');
 crossLabel.textContent=bus.reverse?'CF · REVERSE':'CROSSFADER';
 crossLabel.style.color=bus.reverse?'#ffc077':'';
 if(!fullMixer)return;
 const root=$('.busStrip');
 for(const k of [...busEQ,'master']){
  const v=k==='master'?masterVol/1.25:bus[k];
  $('[data-control='+k+']',root).value=Math.round(v*100);
  txt($('[data-ind='+k+']',root),readout(k,k==='master'?masterVol:v));
 }
 marked($('#mono'),bus.mono);marked($('#reverseCF'),bus.reverse);
 $('#curve').value=bus.curve;$('#ceiling').value=bus.ceil;
 for(const b of $$('.xfade b'))b.style.opacity=1;
}
function bindStrip(root,d){
 const isChannel=!!d;
 $$('[data-control]',root).forEach(el=>{
   const k=el.dataset.control;
   if(isChannel&&['hi','lo','mid','gain'].includes(k))el.dataset.map=d.i+'.'+k;
   el.oninput=()=>{
     const x=+el.value/100;
     if(isChannel){
       if(k==='comp'||k==='pan'){d.ch[k]=x;ctrl(d.i,k==='comp'?41:40,k==='comp'?x:x*2-1);mixerUpdate(d)}
       else setValue(d,k,x);
     }else{
       if(k==='master')setVolume(x*1.25);
       else{bus[k]=x;ctrl(0,59+busEQ.indexOf(k),eqGain(x))}
       displayBus();
     }
   };
   let home=$('[data-restore='+k+']',root);home.onclick=()=>{el.value=+home.dataset.reset*100;el.oninput()};
 });
 if(!d)return;
 const i=d.i;
 $('.proName',root).onclick=()=>pick(i);
 $('.proPlay',root).onclick=()=>{if(actionable(d))command(d,'play')};
 $('.proMute',root).onclick=()=>{ctrl(i,37,+(d.ch.mute=!d.ch.mute));mixerUpdate(d)};
 $('.proSolo',root).onclick=()=>{ctrl(i,38,+(d.ch.solo=!d.ch.solo));mixerUpdate(d)};
 $('.proCue',root).onclick=()=>command(d,'pfl');
 const vol=$('.proVolume',root);vol.dataset.map=i+'.vol';slider(vol,()=>d.values.vol,v=>setValue(d,'vol',v),.9);
 for(const b of $$('[data-kill]',root))b.onclick=()=>{ctrl(i,42,d.ch.kills^=+b.dataset.kill);mixerUpdate(d)};
 for(const b of $$('[data-route]',root))b.onclick=()=>{ctrl(i,39,d.ch.assign=+b.dataset.route);mixerUpdate(d)};
 d.strip=root;d.meter=$('.meter',root);d.toggle=$('.proPlay',root);d.monitor=$('.proCue',root);
 mixerUpdate(d);
}
function renderMixer(){
 const view=$('#proMixer');
 view.innerHTML=decks.map(channelStrip).join('')+`<section class="strip busStrip">
  <div class="stripTop"><b>MASTER</b><div class="masterMeters"><div class="level"></div><div class="level"></div></div></div>
  <div class="stripModes"><button id="mono">MONO</button><button id="dryAll">FX 해제</button></div>
  <div class="masterEq">${[['hi','HIGH'],['mid','MID'],['lo','LOW'],['master','VOLUME']].map(([k,v])=>rangeUI('마스터',k,bus[k]??.6,v,k==='master'?.6:.5)).join('')}</div>
  <div class="busRule"><label for="ceiling">리미터 상한</label><select id="ceiling"><option value="1">0 dB</option><option value="0.891251">−1 dB</option><option value="0.707946">−3 dB</option><option value="0.501187">−6 dB</option></select></div>
  <div class="busRule"><label for="curve">페이더 곡선</label><select id="curve"><option value="0">파워</option><option value="1">선형</option><option value="2">컷</option></select></div>
  <div class="stripModes"><button id="reverseCF">CF 반전</button><button id="resetMix">초기화</button></div>
  <div class="busCross"><span>L</span><div role="slider" tabindex="0" aria-label="4채널 크로스페이더" class="xfader" id="wideCross"><i></i><s></s></div><span>R</span></div>
 </section>`;
 for(const d of decks)bindStrip($('[data-strip="'+d.i+'"]'),d);
 bindStrip($('.busStrip'));
 $('#ceiling').onchange=e=>ctrl(0,62,bus.ceil=Number(e.target.value));
 $('#curve').onchange=e=>ctrl(0,56,bus.curve=+e.target.value);
 $('#reverseCF').onclick=()=>{ctrl(0,57,+(bus.reverse=!bus.reverse));displayBus()};
 $('#mono').onclick=()=>{ctrl(0,58,+(bus.mono=!bus.mono));displayBus()};
 $('#dryAll').onclick=()=>{decks.forEach(fxOff);toast('모든 덱의 FX를 해제했습니다.')};
 $('#resetMix').onclick=()=>{clearMix();toast('믹서를 기본값으로 되돌렸습니다.')};
 slider($('#wideCross'),()=>mixVal,setCross,.5,'cross');setFader($('#wideCross'),mixVal);displayBus();
}
function toggleMixer(){
 cancelPointers();fullMixer=!fullMixer;
 Windows.shell('Mixer').classList.toggle('wide',fullMixer);

 if(fullMixer){renderMixer();for(const d of decks)if(demoLoad&&!d.loading&&!d.track)load(d,library[d.i])}else $('#proMixer').replaceChildren();
 Desk.build();
}
function updateProFrame(st){
 if(!fullMixer)return;
 for(const d of decks){
   level(d.meter,d.st[14]);marked(d.monitor,d.st[10]);
   if(d.toggle._play!==d.st[1]){d.toggle._play=d.st[1];d.toggle.innerHTML=icon(d.st[1]?'pause':'play');marked(d.toggle,d.st[1])}
 }
 if(st){level($('.masterMeters .level'),st[15]);level($('.masterMeters .level:last-child'),st[16])}
}

// Position controls the artwork immediately, while DSP receives angle and elapsed time.
const vinylPrefs=Object.assign({rpm:33,coast:.42},storage.get('platter',{}));
const turnSeconds=()=>vinylPrefs.rpm===45?60/45:1.8;
function connectPlatter(d,jog){
 const i=d.i,angle=(x,y)=>Math.atan2(y,x);
 jog.oncontextmenu=e=>e.preventDefault();
 gesture(jog,e=>{
   if(!actionable(d))return;
   const rect=jog.getBoundingClientRect(),r=rect.width/2,cx=rect.left+r,cy=rect.top+r;
   const scratch=d.vinyl;
   let lastX=e.clientX-cx,lastY=e.clientY-cy,lastT=e.timeStamp,stop,velocity=0;
   const arm=d.hand={p:d.st[0],text:'HOLD',scratch};
   jog.classList.add('held');
   if(scratch)ctrl(i,14);
   const sample=ev=>{
     const x=ev.clientX-cx,y=ev.clientY-cy;
     if(x===lastX&&y===lastY)return;
     const near=Math.min(Math.hypot(lastX,lastY),Math.hypot(x,y));
     let a=angle(x,y)-angle(lastX,lastY);
     a=Math.atan2(Math.sin(a),Math.cos(a));
     // A finger crossing the spindle must never generate an accidental half-turn.
     if(near<r*.105||Math.abs(a)>2.7)a=0;
     const age=Math.max(.35,ev.timeStamp-lastT),dt=clamp(age,.35,27);
     const delta=a*turnSeconds()/(2*Math.PI);
     if(scratch){
       const actual=clamp(arm.p+delta,0,d.duration)-arm.p;
       arm.p+=actual;
       if(actual)ctrl(i,15,actual,dt*.001);
       const now=clamp(actual*1000/dt,-14,14);
       velocity=age>51||velocity*now<0?now:velocity*.34+now*.66;
       arm.text=(velocity<-.025?'REV ':velocity>.025?'FWD ':'')+(Math.abs(velocity)<.025?'HOLD':Math.abs(velocity).toFixed(2)+'×');
     }else{
       ctrl(i,17,1+clamp(a*17/dt,-.45,.45));
       arm.text='BEND';
     }
     clearTimeout(stop);stop=setTimeout(()=>{arm.text='HOLD';if(!scratch)ctrl(i,17,1)},48);
     lastX=x;lastY=y;lastT=ev.timeStamp;
   };
   return {move(ev){
      const events=ev.getCoalescedEvents?.();
      if(events?.length)for(const point of events)sample(point);
      sample(ev);
      if(d.refs&&scratch)drawSpindle(d,d.refs,d.st);
   },end(ev){
      // Some touch devices send the last movement only with pointerup.
      if(scratch&&ev?.type==='pointerup'&&Math.hypot(ev.clientX-cx-lastX,ev.clientY-cy-lastY)>1.25)sample(ev);
      clearTimeout(stop);jog.classList.remove('held');d.hand=null;
      if(!scratch){ctrl(i,17,1);return}
      const throwIt=ev?.type==='pointerup'&&ev.timeStamp-lastT<43&&Math.abs(velocity)>1.45&&!d.slip;
      const time=throwIt?vinylPrefs.coast*clamp(Math.abs(velocity)/4,.25,1):0;
      ctrl(i,16,throwIt?velocity:0,time);
   }};
 });
}
function drawSpindle(d,r,st){
 const p=d.hand?.scratch?d.hand.p:st[0];
 const degrees=(p%turnSeconds())*360/turnSeconds();
 const rotation='rotate('+degrees+'deg)';
 r.platter.style.transform=rotation;r.label.style.transform=rotation;
 const read=d.hand?.text||'';
 if(r.motion.textContent!==read)r.motion.textContent=read;
}


for(const d of decks)Object.assign(d,extra(d.i));
let view='Deck';
const studioTabs=['Deck','Live','Station','Arrange','Remix','Mixer'];
function workspace(next){
 if(!studioTabs.includes(next))return;
 if(panelsOut.has(next)){Windows.focus(next);return}
 if(next===view)return;
 cancelPointers();Windows.deactivate(view);view=next;Windows.activate(view);Windows.mark()
}
for(const k of studioTabs){
 const el=$('#show'+k);marked(el,view===k);el.onclick=()=>workspace(k)
}
let mixMeters=null,timer,zoom=1,route=0,recording=false,recordPending=false,mixVal=.5,masterVol=.75,muted=false,phoneVol=.5,phoneMix=0;
function toast(s){let t=$('#toast');t.textContent=s;t.classList.add('show');for(const {doc} of panelsOut.values()){const status=doc.querySelector('.notice');if(status)status.textContent=s}clearTimeout(timer);timer=setTimeout(()=>t.classList.remove('show'),2600)}
function modal(title,s){cancelPointers();Windows.placeDialog();$('.dialogHead h2').textContent=title;content.innerHTML=s;dialog.showModal();dialog.scrollTop=0}
$('#close').onclick=()=>dialog.close();
dialog.addEventListener('click',e=>{if(e.target===dialog&&!Projects.working){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()}});
function time(s,tenth=false){s=Math.max(0,s)||0;return String(Math.floor(s/60)).padStart(2,'0')+':'+String(Math.floor(s%60)).padStart(2,'0')+(tenth?'.'+Math.floor(s*10)%10:'')}
function blobURL(s){return URL.createObjectURL(new Blob([s],{type:'text/javascript'}))}
function setStatus(s){$('#status span').textContent=s}
let audio,node,send,boot,backend,channels=2,worker;
const pending=[],history=[];
function msg(v,transfer=[]){if(send)send(v,transfer);else pending.push([v,transfer])}
const MasterTransport=(()=>{
 let held=false,parked=false;
 function reflect(root){
   const pause=$('[data-master="stop"]',root),play=$('[data-master="play"]',root);
   if(!pause||!play)return;
   play.disabled=false;play.setAttribute('aria-disabled',String(!held));play.classList.toggle('available',held);
   pause.classList.toggle('parked',parked);
   pause.setAttribute('aria-pressed',String(parked))
 }
 function bind(root){
   for(const button of $$('[data-master]',root)){
      const stop=button.dataset.master==='stop';
      button.dataset.map=stop?'g.halt':'g.resume';
      button.onclick=()=>request(stop)
   }
   reflect(root)
 }
 function receive(s){
   if(held===s.held&&parked===s.parked)return;
   const changed=parked!==s.parked;
   held=!!s.held;parked=!!s.parked;
   for(const root of $$('.mainTransport'))reflect(root);
   if(changed&&parked)toast('마스터 정지 · ▶로 이어서 재생');
   if(audio)updateStatus()
 }
 function request(stop){
   if(!stop&&!held)return;
   wake();msg({kind:'transport',stop})
 }
 return {bind,receive,request,get held(){return held},get parked(){return parked}}
})();
MasterTransport.bind($('#masterTransport'));
function ctrl(i,c,a=0,b=0){msg({kind:'ctrl',id:i,c,a,b})}
async function initialize(){
  audio=new (window.AudioContext||window.webkitAudioContext)({latencyHint:'interactive'});
  const raw=Uint8Array.from(atob(DSP64),v=>v.charCodeAt(0));
  const mod=await WebAssembly.compile(raw);
  const dest=audio.destination;
  if(dest.maxChannelCount>=4)try{dest.channelInterpretation='discrete';const count=dest.maxChannelCount>=6?6:4;dest.channelCount=count;channels=count}catch{}
  let url=blobURL(workletCode);
  try{
    await audio.audioWorklet.addModule(url);
    node=new AudioWorkletNode(audio,'dj-mix',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[channels],processorOptions:{module:mod}});
    node.port.onmessage=e=>receive(e.data);
    node.onprocessorerror=()=>toast('오디오 엔진이 중단되었습니다. 녹음 파일을 확인하고 다시 열어 주세요.');
    send=(m,arr)=>node.port.postMessage(m,arr);
    backend='AudioWorklet';
  }catch(err){
    console.warn("Using compatibility audio",err);
    const bridge=new EngineBridge(mod,audio.sampleRate,receive);
    node=audio.createScriptProcessor(1024,2,channels);
    node.onaudioprocess=ev=>{let outs=[];for(let c=0;c<channels;c++)outs.push(ev.outputBuffer.getChannelData(c));bridge.process(outs,[ev.inputBuffer.getChannelData(0),ev.inputBuffer.getChannelData(1)])};
    send=m=>bridge.message(m);backend='호환 모드';
  }finally{URL.revokeObjectURL(url)}
  node.connect(dest);for(const p of pending.splice(0))send(...p);
  audio.onstatechange=updateStatus;
  updateStatus();
}
function updateStatus(){setStatus((MasterTransport.parked?'마스터 정지':MasterTransport.held?'일부 정지':audio.state==='running'?'오디오 활성':'재생 준비')+'  ·  '+(audio.sampleRate/1000)+' kHz')}
function wake(){
  if(!boot)boot=initialize().catch(e=>{console.error(e);setStatus('엔진 오류');toast('오디오를 시작하지 못했습니다. 최신 브라우저에서 다시 열어 주세요.')});
  if(audio && audio.state!=='running')audio.resume().catch(()=>{});
  return boot;
}
function receive(m){
  if(m.kind==='stationEvent'){Station.event(m);return}
  if(m.kind==='rollNote'||m.kind==='rollEnd'){Piano.receive(m);return}
  if(m.kind==='take'){Arrange.receiveTake(m);return}
  if(m.kind==='reply'){Remix.reply(m);return}
  if(m.kind==='fxFailed'){
    const d=m.id===4?Live.rack:decks[m.id];if(d.fx[m.slot]){d.fx[m.slot].enabled=false;reflectFX(d)}
    toast(m.error);return;
  }
  if(m.kind==='state'){mixMeters=m.meters;MasterTransport.receive(m);Station.receive(m.station);RegionEditor.receive(m.preview);Desk.receive(m.desk);Piano.receive(m);Remix.receive(m.performance);Live.receive(m.live);Arrange.receive(m.song)}
  if(m.kind==='state'){for(let i=0;i<4;i++)if(decks[i].ready)decks[i].st=m.data.subarray(17*i,17*i+17);return}
  if(m.kind==='pcm'){onRecording(m);return}
  const d=decks[m.id];
  if(m.kind==='loaded'){
    if(m.key)Remix.reply(m);
    d.ready=true;d.loading=false;Remix.loaded(d);
    if(d.rollback)delete d.rollback;
    mixerUpdate(d);
    if(d.view){d.view.classList.remove('loading');drawLabels(d);refreshPads(d);}
  }
  if(m.kind==='failed'){if(m.key)Remix.reply(m);if(d.rollback){let view=d.view,refs=d.refs;Object.assign(d,d.rollback,{view,refs});delete d.rollback;if(view){drawLabels(d);refreshPads(d);bindMixer(d.i%2)}}fail(d,m.error)}
}
const url=blobURL(trackCode);
worker=new Worker(url);worker.addEventListener('message',()=>URL.revokeObjectURL(url),{once:true});
worker.onmessage=({data:m})=>finishTrack(m);
worker.onerror=e=>{console.error(e);decks.filter(d=>d.loading).forEach(d=>fail(d,'음원 처리기를 시작하지 못했습니다.'))};
function fail(d,message){d.loading=false;mixerUpdate(d);d.view?.classList.remove('loading');toast(message);setStatus('불러오기 실패')}
function remember(d){
  if(d.track)d.track.gridMemo={bpm:d.bpm,offset:d.offset,hot:d.hot.slice()};
}
function eqGain(x){return x<.5?x*2:Math.pow(10,(x-.5)*.9)}
function valParam(key,x){
 if(key==='gain')return 2*x;
 if(key==='filter')return 2*x-1;
 return ['lo','mid','hi'].includes(key)?eqGain(x):x;
}
function finishTrack(m){
 const d=decks[m.id];
 if(m.token!==d.token)return;
 if(m.error){fail(d,'음원을 처리할 수 없습니다.');return}
 const t=d.next, duration=m.pcm.length/(2*m.sr);
 const prev=t.gridMemo||(demoLoad?storage.get('grid:'+t.key,null):null);
 let bpm=prev?.bpm||t.sourceGrid?.bpm||m.bpm||120;
 let offset=prev?.offset??t.sourceGrid?.offset??m.offset??0;
 let hot=prev?.hot||Array.from({length:8},(_,j)=>t.lesson?(j<4?2*j:null):t.practice?1+2*j:m.demo&&j<4?j*32*60/bpm:null);
 d.rollback={...d};delete d.rollback.rollback;
 Object.assign(d,extra(d.i),{track:t,duration,peaks:m.peaks,sr:m.sr,stride:m.stride,name:t.name,ready:false,bpm,offset,hot,undo:null,grid:true,rev:false,slip:false,clear:false,bank:0,len:4,values:defaults(),st:[0,0,1,0,0,0,0,-1,0,0,0,0,0,1,0,0,0]});
 t.bpm=bpm;t.duration=duration;
 msg({kind:'track',id:d.i,pcm:m.pcm,sr:m.sr,bpm,offset,params:t.practice?[[1,1],[29,1]]:[]},[m.pcm.buffer]);
 if(t.practice)toast("일시정지 상태에서 원판을 앞뒤로 돌려 보세요. 1~8번 핫큐에서 소리가 바뀝니다.");
 if(!send){d.loading=false;d.view?.classList.remove('loading');}
 if(d.view){displayRack(d);showPitch(d);drawLabels(d);refreshPads(d);bindMixer(d.i%2)}mixerUpdate(d);
 if(!m.demo&&!t.sourceGrid)toast(m.bpm?'BPM 추정값 '+bpm+' · 숫자를 눌러 그리드를 조정하세요.':'자동 분석이 어려워 120 BPM으로 설정했습니다. BPM을 확인하세요.');
 if(!audio&&!decks[0].loading&&!decks[1].loading)setStatus('데모 준비 완료');
}
async function load(d,t){
 if(d.loading)return;
 if(d.st[1]||d.st[8]){toast('재생 중인 덱입니다. 일시정지 후 교체하세요.');return}
 d.next=t;d.loading=true;mixerUpdate(d);d.view?.classList.add('loading');
 const token=++d.token;
 if(t.demo){worker.postMessage({id:d.i,demo:true,token,source:t.id});return}
 await wake();
 try{
   if(t.file.size>180*1024*1024)throw Error('too big');
   let buf=await audio.decodeAudioData(await t.file.arrayBuffer());
   if(buf.length*4>180*1024*1024)throw Error('too big');
   let l=buf.getChannelData(0).slice(),r=buf.numberOfChannels>1?buf.getChannelData(1).slice():null;
   worker.postMessage({id:d.i,demo:false,sr:buf.sampleRate,l,r,token},r?[l.buffer,r.buffer]:[l.buffer]);
 }catch(e){fail(d,e.message==='too big'?'곡이 너무 깁니다. 더 짧은 파일을 선택하세요.':'읽을 수 없는 음원입니다. MP3나 WAV 파일로 다시 시도하세요.')}
}
function addFiles(list,target,sourceGrid=null){
 let files=[...list].filter(f=>f.type.startsWith('audio/')||/\.(wav|mp3|flac|aac|aiff?|m4a|opus|ogg)$/i.test(f.name));
 if(!files.length){toast('음악 파일을 선택하세요.');return}
 let items=files.map(f=>{
   let key=[f.name,f.size,f.lastModified].join('|'), t=library.find(t=>t.key===key);
   if(!t){t={file:f,name:f.name.replace(/\.[^.]+$/,''),key};library.push(t)}
   return t;
 });
 $('#count').textContent=library.length;
 if(sourceGrid)items[0].sourceGrid=sourceGrid;
 if(target!=null)load(decks[target],items[0]);else openLibrary();
}
let pickTarget;
function pick(id=null){pickTarget=id;$('#pick').value='';$('#pick').click()}
$('#pick').onchange=e=>{if(e.target.files.length)addFiles(e.target.files,pickTarget)};
document.addEventListener('dragover',e=>e.preventDefault());document.addEventListener('drop',e=>e.preventDefault());

// Console layout. Each deck keeps its audio identity when the visible layer changes.
let pointers=new Map(), heldKeys=new Map();
function cancelPointers(){
  for(const fn of [...pointers.values()])fn();
  for(const fn of heldKeys.values())fn();
  heldKeys.clear();
}
function gesture(el,down){
  el.addEventListener('pointerdown',e=>{
    if(e.button!==0||el.disabled||pointers.has(e.pointerId))return;
    if(el.hasAttribute('data-busy'))return;
    e.preventDefault();
    const res=down(e);if(!res)return;
    el.setAttribute('data-busy','');el.setPointerCapture?.(e.pointerId);
    function move(ev){if(ev.pointerId===e.pointerId)res.move?.(ev)}
    function finish(ev){
      if(ev&&ev.pointerId!==e.pointerId)return;
      el.removeAttribute('data-busy');pointers.delete(e.pointerId);
      el.removeEventListener('pointermove',move);
      for(const type of ['pointercancel','lostpointercapture','pointerup'])el.removeEventListener(type,finish);
      res.end?.(ev);
    }
    pointers.set(e.pointerId,finish);el.addEventListener('pointermove',move);
    for(const type of ['pointercancel','lostpointercapture','pointerup'])el.addEventListener(type,finish);
  })
}
window.addEventListener('blur',cancelPointers);
document.addEventListener('visibilitychange',()=>{if(document.hidden)cancelPointers()});
document.addEventListener('pointerdown',e=>{if(!learn)wake()},true);
document.addEventListener('touchend',()=>{if(audio&&audio.state!=='running')wake()},{passive:true});
function actionable(d){
 if(d.loading||!d.track){toast(d.loading?'음원을 준비하고 있습니다.':'곡 열기에서 음원을 선택하세요.');return false}
 wake();return true;
}
function button(d,k,el,fn){
 el.dataset.map=d.i+'.'+k;el.onclick=()=>{if(actionable(d))fn()}
}
function press(d,k,el,fn){
 el.dataset.map=d.i+'.'+k;
 gesture(el,()=>{if(!actionable(d))return;const up=fn();el.classList.add('held');return {end(){el.classList.remove('held');up?.()}}});
 el.addEventListener('click',e=>{if(!e.detail&&!e.pointerType&&actionable(d)){const up=fn();if(up)setTimeout(up,120)}})
}
function command(d,key){
 const i=d.i;
 if(key==='play')ctrl(i,0);
 if(key==='cue'){ctrl(i,3);return ()=>ctrl(i,4)}
 if(key==='sync'){
    const m=decks[active[1-i%2]];
    if(d.st[7]>=0){ctrl(i,9,-1);return}
    if(!m.track||m.loading){toast('반대편 덱에 곡을 먼저 올려 주세요.');return}
    const r=m.bpm*m.st[2]/d.bpm;
    if(r<.1||r>4){toast('BPM 범위를 벗어났습니다. 두 곡의 박자를 확인하세요.');return}
    ctrl(i,9,m.i);toast(lettr(i)+' → '+lettr(m.i)+'  ·  '+fmt(m.bpm*m.st[2])+' BPM');
 }
 if(key==='loop'){if(!d.st[3]&&d.len*60/d.bpm>d.duration+.00001){toast('곡보다 긴 루프입니다. 루프 길이를 줄이세요.');return}ctrl(i,6,d.st[3]?0:d.len)}
 if(key==='less'||key==='more'){
   const wanted=clamp(d.len*(key==='less'?.5:2),1/32,64);
   if(key==='more'&&wanted*60/d.bpm>d.duration+.00001){toast('곡보다 긴 루프입니다.');return}
   d.len=wanted;
   if(d.st[3])ctrl(i,6,d.len);if(d.view)drawLabels(d);
 }
 if(key==='slip'){d.slip=!d.slip;ctrl(i,12,+d.slip)}
 if(key==='reverse'){d.rev=!d.rev;ctrl(i,13,+d.rev)}
 if(key==='vinyl')d.vinyl=!d.vinyl;
 if(key==='key')keyLock(d,!d.lock);
 if(key==='pfl'){
   if(!route){openPrefs('audio');return}
   ctrl(i,19,!d.st[10]?1:0);
 }
 if(key.startsWith('pad'))return triggerPad(d,+key.slice(3));
 if(key==='power')ctrl(i,2,1);
}
const beatLabel=n=>n<1?'1/'+Math.round(1/n):String(n);
function triggerPad(d,j,bank=d.bank,clear=d.clear,depth){
  if(bank===4)return Remix.deckPad(d,j);
  if(bank===3)return padEffect(d,j,depth);
  if(bank===0){
    if(clear){
      if(d.hot[j]!==null){d.undo=[j,d.hot[j]];d.hot[j]=null;toast('핫큐 삭제 · 그리드 설정에서 복원 가능')}
      d.clear=false;remember(d);refreshPads(d);return;
    }
    if(d.hot[j]!=null){ctrl(d.i,5,d.hot[j]);return}
    const step=60/d.bpm;
    d.hot[j]=clamp(d.grid?Math.round((d.st[0]-d.offset)/step)*step+d.offset:d.st[0],0,d.duration-1/d.sr);
    remember(d);refreshPads(d);
  }else if(bank===1){
    if(d.st[3]&&!d.st[11]&&!d.rollHeld.length){toast('기존 루프를 먼저 해제하세요.');return}
    const token={beats:2**(j-5)};
    if(d.rollHeld.length)ctrl(d.i,28);
    d.rollHeld.push(token);ctrl(d.i,27,token.beats);
    return ()=>{
      const k=d.rollHeld.indexOf(token);if(k<0)return;
      d.rollHeld.splice(k,1);
      if(k===d.rollHeld.length){
        ctrl(d.i,28);if(k)ctrl(d.i,27,d.rollHeld[k-1].beats)
      }
    };
  }else ctrl(d.i,18,[-16,-8,-4,-1,1,4,8,16][j]);
}
function refreshPads(d){
  if(!d.view)return;
  const root=d.view;
  $$('.mode',root).forEach((b,j)=>b.classList.toggle('selected',d.bank===j));
  const clear=$('.clear',root);
  clear.classList.toggle('on',d.clear);clear.style.visibility=d.bank===0?'visible':'hidden';
  $$('.pad',root).forEach((b,j)=>{
    b.classList.toggle('effectPad',d.bank>=3);
    if(d.bank===4){Remix.labelPad(d,j,b);return}
    b.textContent=d.bank===3?padFX[j][0]:d.bank===0?j+1:d.bank===1?beatLabel(2**(j-5)):['−16','−8','−4','−1','+1','+4','+8','+16'][j];
    b.classList.toggle('lit',!d.bank&&d.hot[j]!=null);
    b.style.setProperty('--tone',d.bank===0?pads[j]:colors[d.i]);
    b.title=d.bank===3?effectNames[padFX[j][1]]+' · 누르는 동안 효과':!d.bank?(d.hot[j]==null?'현재 위치 저장':time(d.hot[j],true)+' 이동'):d.bank===1?'누르는 동안 롤':'박자 이동';
  });
}
function drawLabels(d){
 const r=d.view;if(!r)return;
 $('.trackInfo strong',r).textContent=d.name;
 $('.trackInfo small',r).textContent=d.track?(d.track.demo?'Studio Originals  ·  DEMO':d.track.file.name.split('.').pop().toUpperCase()+'  ·  '+time(d.duration)):(demoLoad?'DEMO':'음원 없음');
 $('.loop span',r).textContent=beatLabel(d.len)+' LOOP';
 $('.art',r).innerHTML=artwork(d.i);$('.discLabel',r).innerHTML=artwork(d.i);
 r.classList.toggle('loading',d.loading);mixAlert(d);
}
// Half of the fader travel covers 80–120%. Centre detent = unity.
function deckRate(x){return Math.round(clamp(x<.25?.1+2.8*x:x<=.75?.6+.8*x:1.2+11.2*(x-.75),.1,4)*10000)/10000}
function ratePosition(r){return clamp(r<.8?(r-.1)/2.8:r<=1.2?(r-.6)/.8:.75+(r-1.2)/11.2,0,1)}
function rateLabel(r){return (r*100).toFixed(2).replace(/\.00$/,'').replace(/(\.\d)0$/,'$1')+'%'}
function slider(el,read,write,home,kind='vertical'){
 const horizontal=kind==='cross',tempo=kind==='tempo';
 el.setAttribute('aria-valuemin',tempo?10:0);el.setAttribute('aria-valuemax',tempo?400:100);
 gesture(el,e=>{
   const rect=el.getBoundingClientRect();
   const get=ev=>horizontal?(ev.clientX-rect.left)/rect.width:(ev.clientY-rect.top)/rect.height;
   let p=get(e),o=horizontal?read():1-read();
   const offset=Math.abs(p-o)<(horizontal?.12:.18)?o-p:0;
   const move=ev=>{let v=clamp(get(ev)+offset,0,1);if((horizontal||tempo)&&Math.abs(v-.5)<.015)v=.5;write(horizontal?v:1-v)};
   move(e);return {move};
 });
 el.ondblclick=()=>write(home);
 el.onkeydown=e=>{if(['ArrowLeft','ArrowDown','ArrowRight','ArrowUp','Home'].includes(e.key)){e.preventDefault();
   const sign=e.key==='ArrowLeft'||e.key==='ArrowDown'?-1:1;
   write(e.key==='Home'?home:tempo?ratePosition(deckRate(read())+sign*(e.shiftKey?.001:.01)):clamp(read()+sign*.01,0,1))}};
}
function setFader(el,v){
 let p=clamp(v*100,0,100).toFixed(2)+'%';
 if(el._prev===p)return;el._prev=p;el.style.setProperty('--p',p);el.setAttribute('aria-valuenow',Math.round((el.classList.contains('fader')?1-v:v)*100));
}
function setValue(d,key,x){
 x=clamp(x,0,1);d.values[key]=x;
 if(key==='echo'){const f=d.fx[0];f.wet=x;f.enabled=!!x;sendFX(d,0);return}
 const c=key==='vol'?25:knobs.find(row=>row[0]===key)[2];
 ctrl(d.i,c,valParam(key,x));if(d.view)showValue(d,key);if(fullMixer)mixerUpdate(d);
}
function showValue(d,key){
 const side=d.i%2,x=d.values[key];
 if(key==='vol'){setFader($('#ch'+side+' .fader'),1-x);return}
 const el=$('#'+key+side),dial=$('.dial',el),start=key==='echo'?0:135,angle=x*270;
 dial.style.setProperty('--ang',angle-135+'deg');
 dial.style.setProperty('--s',Math.min(start,angle)+'deg');dial.style.setProperty('--len',Math.max(start,angle)+'deg');
 let text;
 if(key==='filter')text=Math.abs(x-.5)<.001?'OFF':(x>.5?'HP ':'LP ')+Math.round(Math.abs(x-.5)*200)+'%';
 else if(key==='echo')text=Math.round(x*100)+'%';
 else text=x?(20*Math.log10(valParam(key,x))).toFixed(1)+' dB':'KILL';
 el.title=(key==='echo'?'FX 1 · '+effectNames[d.fx[0].type]:key.toUpperCase())+' '+text;el.setAttribute('aria-valuenow',Math.round(x*100));$('.bubble',el).textContent=text;
}
function knobEvents(el,key,side){
 const cur=()=>decks[active[side]],def=key==='echo'?0:.5;
 gesture(el,e=>{
   const d=cur(),org=d.values[key],y=e.clientY;el.classList.add('adjust');
   return {move(ev){let v=clamp(org+(y-ev.clientY)/(ev.shiftKey?550:145),0,1);if(def&&Math.abs(v-.5)<.018)v=.5;setValue(d,key,v)},end:()=>el.classList.remove('adjust')};
 });
 el.ondblclick=()=>setValue(cur(),key,def);
 el.onwheel=e=>{e.preventDefault();const d=cur();setValue(d,key,d.values[key]-Math.sign(e.deltaY)*.025)};
 el.onkeydown=e=>{const d=cur();if(e.key==='Home')setValue(d,key,def);else if(e.key.includes('Arrow')){e.preventDefault();setValue(d,key,d.values[key]+(/Up|Right/.test(e.key)?.025:-.025))}};
}
function setupMixer(){
 $('#knobs').innerHTML=knobs.map(([key,label])=>{
   const part=s=>`<div class="knobBox" role="slider" aria-label="${s?'오른쪽':'왼쪽'} ${label}" tabindex="0" id="${key}${s}" data-key="${key}"><div class="dial"><div class="grip"><div class="pointer"></div></div></div><span class="bubble"></span></div>`;
   return `<div class="knobrow">${part(0)}<span class="legend">${label}</span>${part(1)}</div>`
 }).join('');
 $('#scale').innerHTML=['10','8','6','4','2','0'].map(x=>'<span>'+x+'</span>').join('');
 for(let s=0;s<2;s++){
   knobs.forEach(([k])=>knobEvents($('#'+k+s),k,s));
   const root=$('#ch'+s);
   root.innerHTML=`<button class="phones" title="헤드폰 미리듣기">${icon('phones')} CUE</button><div class="volumeRow"><div class="fader" role="slider" tabindex="0" aria-label="${s?'오른쪽':'왼쪽'} 볼륨"><i></i><s></s></div><div class="meter"></div></div>`;
   $('.phones',root).onclick=()=>command(decks[active[s]],'pfl');
   slider($('.fader',root),()=>decks[active[s]].values.vol,v=>setValue(decks[active[s]],'vol',v),.9);
 }
 $('#cross').dataset.map='g.cross';$('#master').dataset.map='g.master';
 slider($('#cross'),()=>mixVal,setCross,.5,'cross');
 setFader($('#cross'),.5);
}
function setCross(v){mixVal=v;if(fullMixer)setFader($('#wideCross'),v);setFader($('#cross'),v);ctrl(0,50,v)}
function bindMixer(s){
 const d=decks[active[s]], str=d.i+'.',color=colors[d.i];
 const xf=$$('.xfade b')[s];xf.textContent=lettr(d.i);xf.style.color=color;
 const tab=$$('#switcher button')[s];tab.textContent=(s?'오른쪽  ':'왼쪽  ')+lettr(d.i);

 const indicator=$(s?'#onRight':'#onLeft');
 indicator.textContent=lettr(d.i);indicator.style.setProperty('--accent',color);
 for(const [key] of knobs){
   const el=$('#'+key+s);el.dataset.map=str+key;el.style.setProperty('--accent',color);showValue(d,key);
 }
 const root=$('#ch'+s);root.style.setProperty('--accent',color);
 $('.phones',root).dataset.map=str+'pfl';$('.fader',root).dataset.map=str+'vol';showValue(d,'vol');
}

function choose(i){
 const side=i%2, d=decks[i],old=decks[active[side]];
 if(old.view&&i===old.i)return;
 if(old.view) {cancelPointers();old.view=null}
 active[side]=i;
 const wave=$('#scope'+side),root=$('#well'+side);
 const label=lettr(i);
 wave.style.setProperty('--accent',colors[i]);$('.waveTime strong',wave).textContent=label;
 const layer=[side,side+2].map(k=>`<button data-id="${k}" class="${k===i?'current':''}" title="${lettr(k)} 덱">${lettr(k)}</button>`).join('');
 root.innerHTML=`<section class="deck ${side?'right':''}" style="--accent:${colors[i]}" aria-label="${label} 덱">
  <div class="track">
   <button type="button" class="art" aria-label="턴테이블과 샘플러 패드 전환"></button><div class="trackInfo"><strong></strong><small></small></div>
   <button class="rackToggle hard" title="이펙터 열기">FX</button><button class="load" title="음악 파일 열기">${icon('folder')}<span>곡 열기</span></button><div class="switch">${layer}</div>
  </div>
  <div class="overview"><canvas aria-label="전체 파형"></canvas></div>
  <div class="stage">
    <div class="vspeed"><span>TEMPO</span><small>400%</small><div class="fader" role="slider" tabindex="0" aria-label="${label} 템포"><i></i><s></s></div><small>10%</small><button class="speedReset" title="템포 직접 입력 · 두 번 누르면 100%">100%</button></div>
    <div class="discSpace"><div class="platter" title="VINYL 켜짐 · 원판 전체 스크래치 / 꺼짐 · 속도 보정"><div class="disc"><div class="recordGroove"></div><div class="discLabel"></div><div class="needle"></div><div class="spindle"></div><div class="motion"></div></div></div></div>
    <div class="tower"><button class="hard sync" title="반대편 덱에 박자와 템포 맞추기">SYNC</button><button class="hard key" title="템포 변경 시 음높이 유지">KEY LOCK</button><button class="hard vinyl on" title="윗면 스크래치 모드">VINYL</button><button class="hard slip" title="스크래치 후 원래 박자로 복귀">SLIP</button><button class="hard reverse" title="역재생">REV</button></div>
  </div>
  <div class="rack"></div>
  <div class="buttons">
    <button class="transport cue" title="큐 설정 및 복귀">CUE</button>
    <button class="transport play" aria-label="${label} 재생·일시정지">${icon('play')}</button>
    <div class="loopGroup">
     <button class="hard less" title="루프 절반">${icon('minus')}</button><button class="hard loop" title="루프 실행·해제">${icon('loop')}<span>4 LOOP</span></button><button class="hard more" title="루프 두 배">${icon('plus')}</button>
    </div>
  </div>
  <div class="padbar"><button class="mode">HOT CUE</button><button class="mode">ROLL</button><button class="mode">JUMP</button><button class="mode">PAD FX</button><button class="mode">SAMPLER</button><button class="clear" title="삭제 모드">${icon('erase')}삭제</button></div>
  <div class="pads">${Array.from({length:8},()=>'<button class="pad"></button>').join('')}</div>
 </section>`;
 d.view=$('.deck',root);
 drawLabels(d);refreshPads(d);bindMixer(side);
 $$('.switch button',root).forEach(b=>b.onclick=()=>choose(+b.dataset.id));
 $('.load',root).onclick=()=>pick(i);
 $('.rackToggle',root).onclick=()=>{if(!actionable(d))return;cancelPointers();d.rack=!d.rack;displayRack(d)};displayRack(d);showPitch(d);PerformancePads.attach(d);
 root.ondragover=e=>{e.preventDefault();d.view.classList.add('drop')};
 root.ondragleave=()=>d.view.classList.remove('drop');
 root.ondrop=e=>{e.preventDefault();d.view.classList.remove('drop');addFiles(e.dataTransfer.files,i)};
 for(const k of ['sync','key','vinyl','slip','reverse','loop','more','less','play'])button(d,k,$('.'+k,root),()=>command(d,k));
 press(d,'cue',$('.cue',root),()=>command(d,'cue'));
 $$('.mode',root).forEach((b,j)=>b.onclick=()=>{d.bank=j;d.clear=false;refreshPads(d)});
 $('.clear',root).onclick=()=>{d.clear=!d.clear;refreshPads(d);if(d.clear)toast('삭제할 핫큐 패드를 누르세요.')};
 $$('.pad',root).forEach((b,j)=>press(d,'pad'+j,b,()=>triggerPad(d,j)));
 const tf=$('.fader',root);
 tf.dataset.map=i+'.tempo';slider(tf,()=>ratePosition(d.st[2]),x=>ctrl(i,2,deckRate(x)),.5,'tempo');
 bindTempo($('.speedReset',root),d);
 const jog=$('.platter',root);
 connectPlatter(d,jog);
 gesture($('.overview',root),e=>{
   const r=e.currentTarget.getBoundingClientRect(),move=ev=>ctrl(i,1,d.duration*clamp((ev.clientX-r.left)/r.width,0,1));
   move(e);return {move}
 });
 d.refs={wave,label:$('.discLabel',root),motion:$('.motion',root),platter:$('.needle',root),time:$('.waveTime .now',wave),total:$('.waveTime small',wave),bpm:$('.bpm strong',wave),speed:$('.speedReset',root),tempo:tf,
   big:$('canvas',wave),mini:$('.overview canvas',root),meter:$('#ch'+side+' .meter'),phones:$('#ch'+side+' .phones')};
 for(let k of ['play','reverse','slip','vinyl','loop','sync'])d.refs[k]=$('.'+k,root);
 if(side===deckFocus)d.refs.play.setAttribute('aria-keyshortcuts','Space');
 if(demoLoad&&!d.track&&!d.loading)load(d,library[i]);
}
function setupScope(){
 $('#scopes').innerHTML=[0,1].map(s=>`<div id="scope${s}" class="waveRow"><div class="waveTime"><strong></strong><span><span class="now">00:00.0</span><small>−00:00</small></span></div><div class="wavePlace"><canvas aria-label="확대 음원 파형"></canvas></div><button class="bpm" title="박자 그리드와 수동 루프 설정"><strong>120.00</strong><small>BPM ${icon('grid')}</small></button></div>`).join('');
 for(let s=0;s<2;s++){
  const el=$('#scope'+s);
  el.addEventListener('pointerdown',()=>{if(!learn&&!dialog.open&&(view==='Deck'||panelsOut.has('Deck')))switchView(s)},true);
  $('.bpm',el).onclick=()=>openGrid(decks[active[s]]);
  gesture($('.wavePlace',el),e=>{
   const d=decks[active[s]],r=e.currentTarget.getBoundingClientRect(),origin=d.st[0],{start,range:seconds}=viewport(d);
   let dragged=false;
   return {move(ev){let dx=ev.clientX-e.clientX;if(Math.abs(dx)>3)dragged=true;if(dragged)ctrl(d.i,1,origin-dx/r.width*seconds)},end(){if(!dragged)ctrl(d.i,1,start+(e.clientX-r.left)/r.width*seconds)}};
  });
 }
 const setZoom=v=>{zoom=clamp(v,.5,8);$('#zoomIn').disabled=zoom===8;$('#zoomOut').disabled=zoom===.5};
 $('#zoomIn').onclick=()=>setZoom(zoom*2);$('#zoomOut').onclick=()=>setZoom(zoom/2);
}
// Beat distance uses real playback time, including the current tempo ratio.
function viewport(d){
 const t=d.st[0],range=14*d.st[2]/zoom;
 const other=decks[active[1-d.i%2]];
 let head=.5;
 if(!d.st[1]||!other.st[1])head=clamp(t/range,0,.5);
 return {start:t-range*head,range};
}
function wave(d,mini){
 const cvs=mini?d.refs.mini:d.refs.big,ratio=Math.min(2,devicePixelRatio||1);
 const w=Math.round(cvs.clientWidth*ratio),h=Math.round(cvs.clientHeight*ratio);
 if(!w||!h)return;
 const t=d.st[0],{start,range}=mini?{start:0,range:d.duration}:viewport(d);
 const stamp=[w,h,mini?d.duration:zoom,range,mini?0:d.st[1],mini?0:decks[active[1-d.i%2]].st[1],d.st[3],d.st[4],d.st[5],d.bpm,d.offset,d.st[6],d.hot.join(','),d.name].join('|');
 if(cvs._stamp===stamp&&cvs._t===t)return;
 const c=cvs.getContext('2d'),color=colors[d.i];
 if(cvs.width!==w||cvs.height!==h){cvs.width=w;cvs.height=h}
 const map=sec=>(sec-start)*w/range,x=map(t),mid=h*.5;
 if(!cvs._base)cvs._base=document.createElement('canvas');
 let base=cvs._base;
 if(cvs._stamp!==stamp||cvs._start!==start){
   if(base.width!==w||base.height!==h){base.width=w;base.height=h}
   const g=base.getContext('2d');g.clearRect(0,0,w,h);
   const sep=60/d.bpm;
   if(!mini){
     g.fillStyle=color+'06';g.fillRect(0,0,w,h);
     g.font=`${10*ratio}px "DJ Mono",monospace`;
     for(let k=Math.ceil((Math.max(0,start)-d.offset)/sep);k<=(start+range-d.offset)/sep;k++){
       let xx=Math.round(map(d.offset+k*sep));
       const bar=k%4===0;
       g.fillStyle=bar?'#b5cad144':'#b5cad119';g.fillRect(xx,0,bar?ratio:1,h);
       if(bar){g.fillStyle='#adb9c5';g.fillText(Math.floor(k/4)+1,xx+4*ratio,11*ratio)}
     }
   }
   let bins=d.sr/d.stride,dx=mini?ratio:Math.max(1,Math.round(ratio*1.25)),unit=bins*range/w;
   g.fillStyle=color+'5a';g.fillRect(0,mid,w,1);
   for(let p=0;p<w;p+=dx){
      let k0=Math.floor(start*bins+unit*p),k1=Math.max(k0+1,Math.ceil(start*bins+unit*(p+dx))),amp=0,high=0;
      if(k0<0)continue;if(k0*2>=d.peaks.length)break;
      for(let k=k0;k<k1&&k*2<d.peaks.length;k++){
       amp=Math.max(amp,d.peaks[2*k]);high=Math.max(high,d.peaks[2*k+1]);
      }
      const a=Math.max(1,amp/255*mid*(mini?.95:.9));
      g.fillStyle=color+(mini?'99':'c4');g.fillRect(p,mid-a,dx,2*a);
      g.fillStyle=color;g.fillRect(p,mid-.6*a,dx,a*1.2);
      if(!mini&&high>34){const b=a*Math.min(.96,high/210);g.fillStyle=d.i%2?'#ffdc9c':'#b7fff6';g.fillRect(p,mid-b,dx,b*2)}
   }
   if(d.st[3]){
     g.fillStyle='#f4d05c33';g.fillRect(map(d.st[4]),0,map(d.st[5])-map(d.st[4]),h);
     g.fillStyle='#fbd572';for(const p of [4,5])g.fillRect(map(d.st[p]),0,2*ratio,h);
   }
   d.hot.forEach((val,k)=>{
     if(val===null)return;
     const p=map(val);g.fillStyle=pads[k];
     g.fillRect(p,0,ratio,h);g.beginPath();g.moveTo(p,h);g.lineTo(p+7*ratio,h);g.lineTo(p,h-7*ratio);g.fill();
   });
   if(d.st[6]){g.fillStyle='#ffe697';g.fillRect(map(d.st[6]),0,ratio*1.6,h)}
   cvs._stamp=stamp;cvs._start=start;
 }
 c.clearRect(0,0,w,h);c.drawImage(base,0,0);
 c.fillStyle='#04060962';c.fillRect(0,0,x,h);
 c.fillStyle='#fff';c.fillRect(Math.max(0,x-ratio),0,ratio*1.8,h);
 c.beginPath();c.moveTo(x-5*ratio,0);c.lineTo(x+5*ratio,0);c.lineTo(x,7*ratio);c.fill();cvs._t=t;
}
function light(el,on){el.classList.toggle('on',!!on)}
function level(el,v){
 const x=Math.round(clamp(-Math.log10(Math.max(.00001,v))*39,0,100));
 if(x!==el._off){el._off=x;el.style.setProperty('--off',x+'%')}
}
function txt(el,s){if(el.textContent!==s)el.textContent=s}
let lastFrame=0;
function frame(){requestAnimationFrame(frame);drawStudio(performance.now())}
function drawStudio(now){
 if(now-lastFrame<21)return;lastFrame=now;
 if(dialog.open&&$('#list')){
   const lock=decks.map(d=>!!(d.loading||d.st[1]||d.st[8]));
   const mask=lock.map(Number).join('');
   if($('#list').dataset.mask!==mask){
     $('#list').dataset.mask=mask;
     for(const b of $$('[data-song]'))b.disabled=lock[+b.dataset.deck];
   }
 }
 if(view==='Deck'||panelsOut.has('Deck')||(!panelsOut.has('Deck')&&((view==='Mixer'&&!Desk.expert)||view==='Remix')))for(const i of active){
   const d=decks[i],r=d.refs,st=d.st;
   if(!r)continue;
   if(d.track){wave(d,false);wave(d,true)}
   drawSpindle(d,r,st);
   txt(r.time,time(st[0],true));txt(r.total,'−'+time(d.duration-st[0]));
   txt(r.bpm,fmt(d.bpm*st[2]));txt(r.speed,rateLabel(st[2]));
   setFader(r.tempo,1-ratePosition(st[2]));
   r.tempo.setAttribute('aria-valuenow',+(st[2]*100).toFixed(2));
   r.tempo.setAttribute('aria-valuetext',rateLabel(st[2])+' · '+fmt(d.bpm*st[2])+' BPM');
   if(r.play._playing!==st[1]){r.play._playing=st[1];r.play.innerHTML=icon(st[1]?'pause':'play');light(r.play,st[1])}
   light(r.reverse,d.rev);light(r.slip,d.slip);light(r.vinyl,d.vinyl);light(r.loop,st[3]);light(r.sync,st[7]>=0);light(r.phones,st[10]);
   level(r.meter,st[14]);for(const el of $$('.switch button',d.view))el.classList.toggle('live',!!decks[+el.dataset.id].st[1]);
 }
 let st=decks.find(d=>d.ready)?.st;
 if(!st&&mixMeters)st={15:mixMeters[0],16:mixMeters[1]};
 if(st){level($('#vuL'),st[15]);level($('#vuR'),st[16])}
 updateProFrame(st);Remix.frame(now);Live.frame();Arrange.frame();Desk.frame(now);Piano.frame();
 if(recording)txt($('#record span'),time(recFrames/audio.sampleRate));
}

function openGrid(d){
 if(!actionable(d))return;
 modal(lettr(d.i)+'  ·  비트 그리드',`
 <p>원곡 BPM과 첫 박을 조절합니다. 템포를 바꾸면 메인 화면에는 재생 중인 BPM이 표시됩니다.</p>
 <div class="row"><input type="number" aria-label="원곡 BPM" id="editBpm" min="35" max="320" step="0.01" value="${d.bpm}"><button class="soft compact" id="half">÷ 2</button><button class="soft compact" id="twice">× 2</button><button class="soft" id="tap">TAP</button></div>
 <div class="row"><label for="gridStart">첫 박 (초)</label><input type="number" step=".001" min="0" id="gridStart" value="${d.offset.toFixed(4)}"><button class="soft" id="currentBeat">현재 위치</button></div>
 <div class="row"><button id="snap" class="soft ${d.grid?'on':''}">박자에 맞추기 ${d.grid?'ON':'OFF'}</button><button class="soft ok" id="gridSave">그리드 적용</button></div>
 <hr><h3>음높이 조절</h3>
 <div class="row"><button class="soft compact" id="pitchLess">−</button><button id="semi" class="soft">원키</button><button id="pitchMore" class="soft compact">+</button><button id="keymode" class="soft">KEY LOCK</button></div>
 <p>±12반음 · 숫자를 누르면 원키로 돌아갑니다. 반음을 바꾸면 KEY LOCK이 켜집니다.</p>
 <hr><h3>수동 루프</h3><div class="row"><button class="soft" id="lin">IN 시작</button><button class="soft" id="lout">OUT 끝</button><button class="soft" id="lexit">루프 해제</button></div>
 <p id="loopMsg">재생 중 첫 지점에서 IN, 끝 지점에서 OUT을 누르세요.</p>
 <div class="row"><button class="soft" id="back0">곡 처음으로</button><button class="soft" id="undoPad" ${d.undo?'':'disabled'}>핫큐 삭제 취소</button></div>`);
 const showKey=()=>{marked($('#keymode'),d.lock);$('#semi').textContent=d.semi?(d.semi>0?'+':'')+d.semi+' 반음':'원키';$('#keymode').textContent=d.lock?'KEY LOCK ON':'KEY LOCK OFF'};
 const shift=n=>{d.semi=clamp(n,-12,12);keyLock(d,true);ctrl(d.i,32,2**(d.semi/12));showKey()};
 $('#pitchLess').onclick=()=>shift(d.semi-1);$('#pitchMore').onclick=()=>shift(d.semi+1);$('#semi').onclick=()=>shift(0);
 $('#keymode').onclick=()=>{keyLock(d,!d.lock);showKey()};showKey();
 const inp=$('#editBpm'),off=$('#gridStart');let taps=[],grid=d.grid;
 $('#half').onclick=()=>inp.value=clamp(+inp.value/2,35,320);
 $('#twice').onclick=()=>inp.value=clamp(+inp.value*2,35,320);
 $('#tap').onclick=()=>{let t=performance.now();if(t-taps.at(-1)>1850)taps=[];taps.push(t);if(taps.length>9)taps.shift();if(taps.length>1)inp.value=clamp(60000*(taps.length-1)/(t-taps[0]),35,320).toFixed(2);$('#tap').textContent='TAP '+taps.length};
 $('#currentBeat').onclick=()=>off.value=d.st[0].toFixed(4);
 $('#snap').onclick=()=>{grid=!grid;light($('#snap'),grid);$('#snap').textContent='박자에 맞추기 '+(grid?'ON':'OFF');d.grid=grid;ctrl(d.i,10,+grid)};
 $('#gridSave').onclick=()=>{d.bpm=clamp(+inp.value||120,35,320);d.offset=clamp(+off.value,0,d.duration);d.track.bpm=d.bpm;ctrl(d.i,11,d.bpm,d.offset);remember(d);dialog.close()};
 $('#lin').onclick=()=>{ctrl(d.i,7);$('#loopMsg').textContent='시작점  '+time(d.st[0],true)+'  ·  다음 박자 이후 OUT을 누르세요.'};
 $('#lout').onclick=()=>{ctrl(d.i,8);setTimeout(()=>{const p=$('#loopMsg');if(!p)return;p.textContent=d.st[3]?'반복 중  '+time(d.st[4],true)+' – '+time(d.st[5],true):'끝 지점을 시작점보다 뒤에 설정하세요.'},150)};
 $('#lexit').onclick=()=>{ctrl(d.i,6,0);$('#loopMsg').textContent='루프를 해제했습니다.'};
 $('#back0').onclick=()=>{ctrl(d.i,1,0);dialog.close()};
 $('#undoPad').onclick=()=>{d.hot[d.undo[0]]=d.undo[1];delete d.undo;remember(d);refreshPads(d);dialog.close()};
}
function setRoute(v){
 route=v;msg({kind:'route',mode:v});Desk.routed();
 $('#output').innerHTML=icon('phones')+['스테레오','분리 출력','4채널 출력','6채널 출력','4채널 부스'][v];
}
function openPrefs(page='project'){
 modal('설정',`${Projects.tabs()}<div id="prefsAudio" data-prefs-pane="audio"><label class="settingsFlag"><input id="advancedToggle" type="checkbox" ${Desk.expert?'checked':''}>고급 믹서</label>
 <p>켜면 4CH 믹서에서 10채널 통합 믹서와 고급 효과를 엽니다. 끄면 추가 처리를 우회하고 라이브 마이크 연결과 부스 출력을 해제합니다.</p>
 <div class="row"><button id="popPrefs" class="soft">${icon('windows')} 추가 창 관리</button></div><hr><h3>턴테이블</h3>
 <div class="row"><label for="rpm">회전 속도</label><select id="rpm"><option value="33">33⅓ RPM</option><option value="45">45 RPM</option></select></div>
 <div class="row"><label for="coast">관성 <output id="coastTime"></output></label><input type="range" id="coast" min="0" max="1.4" step=".01" value="${vinylPrefs.coast}"></div>
 <p>빠르게 튕겨서 놓았을 때 속도가 돌아오는 시간입니다. 0초에서 즉시 복귀합니다. SLIP을 켜면 관성 대신 원래 박자로 복귀합니다.</p>
 <hr><h3>마스터와 미리듣기</h3>
 <p>하나의 스테레오 출력에서는 기본적으로 관객용 소리만 나갑니다. 헤드폰 CUE는 아래에서 출력 분리를 선택한 뒤 사용할 수 있습니다.</p>
 <select id="route" aria-label="출력 방식"><option value="0">기본 · 스테레오 마스터</option><option value="1">DJ 분리 케이블 · 왼쪽 마스터 / 오른쪽 CUE</option><option value="2" ${channels>=4?'':'disabled'}>4채널 · 1–2 마스터 / 3–4 CUE ${channels>=4?'':'(미감지)'}</option>
 ${Desk.expert?`<option value="3" ${channels>=6?'':'disabled'}>6채널 · 1–2 마스터 / 3–4 CUE / 5–6 부스 ${channels>=6?'':'(미감지)'}</option>
 <option value="4" ${channels>=4?'':'disabled'}>4채널 · 1–2 마스터 / 3 모노 CUE / 4 모노 부스 ${channels>=4?'':'(미감지)'}</option>`:''}</select>
 <p class="warn" id="routeInfo"></p><div class="row"><button class="soft ok" id="commitRoute">출력 변경 적용</button></div>
 <hr>
 <div class="row"><label>마스터 음량</label><input type="range" id="outLevel" min="0" max="1.25" step=".005" value="${masterVol}"></div>
 <div class="row"><label>헤드폰 음량</label><input type="range" id="phoneVol" min="0" max="1" step=".01" value="${phoneVol}"></div>
 <div class="row"><label>CUE</label><input type="range" aria-label="미리듣기 비율" id="phoneMix" min="0" max="1" step=".01" value="${phoneMix}"><label>MASTER</label></div>
 <div class="row"><button class="soft" id="muteAll">${muted?'마스터 음소거 해제':'마스터 음소거'}</button><button class="soft" id="reset">믹서 기본값 복원</button></div>
 <p>${backend||'엔진 준비 중'} · ${audio?.sampleRate||'—'} Hz · ${channels}채널<br>녹음은 출력 분리 전 마스터를 사용합니다. 장치를 바꾼 뒤에는 배선을 확인하세요.</p></div>`);
 Projects.bind(typeof page==='string'?page:'project');
 $('#advancedToggle').onchange=e=>{Desk.enable(e.target.checked);dialog.close();toast(Desk.expert?'고급 믹서 켜짐 · 4CH 믹서에서 확인하세요.':'기본 4채널 믹서로 돌아왔습니다.')};
 $('#popPrefs').onclick=()=>{dialog.close();Windows.menu()};
 const showCoast=()=>txt($('#coastTime'),vinylPrefs.coast.toFixed(2)+'초');showCoast();
 $('#rpm').value=vinylPrefs.rpm;$('#rpm').onchange=e=>{vinylPrefs.rpm=+e.target.value;storage.set('platter',vinylPrefs)};
 $('#coast').oninput=e=>{vinylPrefs.coast=+e.target.value;showCoast();storage.set('platter',vinylPrefs)};
 const routeEl=$('#route');routeEl.value=route;
 const info=()=>{$('#routeInfo').textContent=['헤드폰 미리듣기를 끄고 좌우 스테레오로 출력합니다.','반드시 좌우를 분리하는 DJ 케이블을 사용하세요. 일반 스피커에 연결하면 오른쪽에서 미리듣기가 나옵니다.','오디오 인터페이스의 실제 채널 배선을 확인하세요.','헤드폰과 부스 스피커를 서로 다른 스테레오 출력에 연결하세요.','3번과 4번은 서로 다른 모노 신호입니다. 헤드폰과 부스 출력을 확인하세요.'][routeEl.selectedIndex]};
 info();routeEl.onchange=info;
 $('#commitRoute').onclick=()=>{setRoute(+routeEl.value);dialog.close();toast('출력 변경 완료 · 헤드폰 CUE 선택이 초기화됐습니다.')};
 $('#outLevel').oninput=e=>setVolume(+e.target.value);
 $('#phoneVol').oninput=e=>ctrl(0,52,phoneVol=+e.target.value);
 $('#phoneMix').oninput=e=>ctrl(0,53,phoneMix=+e.target.value);
 $('#muteAll').onclick=()=>{$('#mute').click();dialog.close()};
 $('#reset').onclick=()=>{Desk.reset();clearMix();Desk.build();dialog.close()};
}
function setVolume(x){$('#master').value=masterVol=x;ctrl(0,51,x);displayBus()}
$('#master').oninput=e=>setVolume(+e.target.value);
$('#mute').onclick=()=>{muted=!muted;ctrl(0,54,+muted);$('#mute').classList.toggle('muted',muted);$('#mute').innerHTML=icon(muted?'muted':'volume')};
$('#output').onclick=()=>openPrefs('audio');$('#prefs').onclick=()=>openPrefs();
navigator.mediaDevices?.addEventListener?.('devicechange',()=>{if(route){setRoute(0);toast('출력 장치 변경 감지 · CUE를 껐습니다.')}});

function openLibrary(){
 modal('음악 보관함',`<div class="row"><input id="search" placeholder="곡 제목 검색" type="search"><button id="import" class="soft ok">${icon('folder')}파일 추가</button></div>
 <p>곡 옆의 덱을 누르면 바로 불러옵니다. 설정에서 프로젝트를 저장하면 보관함 음원이 포함됩니다. 음원은 서버로 전송되지 않습니다.</p><div id="list"></div>`);
 $('#import').onclick=()=>pick();
 const draw=()=>{
   const q=$('#search').value.toLowerCase();
   $('#list').innerHTML=library.map((t,k)=>!t.name.toLowerCase().includes(q)?'':`<div class="entry"><div class="trackInfo"><strong>${sanitize(t.name)}</strong><small>${t.demo?'DEMO':'LOCAL'} ${t.bpm?' · '+t.bpm+' BPM':''}</small></div>${decks.map(d=>`<button class="soft" data-song="${k}" data-deck="${d.i}" style="color:${colors[d.i]}" ${d.st[1]||d.loading||d.st[8]?'disabled':''}>${lettr(d.i)}</button>`).join('')}</div>`).join('')||'<p>검색 결과가 없습니다.</p>';
   $$('[data-song]').forEach(b=>b.onclick=()=>{
     const i=+b.dataset.deck,d=decks[i],t=library[+b.dataset.song];dialog.close();
     if(d.st[1]||d.loading)return;
     if(d.track!==t)load(d,t);else if(t.practice)ctrl(d.i,1,1);
     choose(i);switchView(i%2);if(fullMixer)renderMixer();if(Remix.open)Remix.focus(i);
   });
 };$('#search').oninput=draw;draw();
}
$('#library').onclick=openLibrary;
let recFrames=0,chunks=[];
function wav(chunks,n,sr){
 const head=new DataView(new ArrayBuffer(44));
 const str=(i,s)=>[...s].forEach((c,j)=>head.setUint8(i+j,c.charCodeAt(0))),u32=(i,s)=>head.setUint32(i,s,true),u16=(i,s)=>head.setUint16(i,s,true);
 str(0,'RIFF');u32(4,36+n*4);str(8,'WAVE');str(12,'fmt ');u32(16,16);u16(20,1);u16(22,2);u32(24,sr);u32(28,sr*4);u16(32,4);u16(34,16);str(36,'data');u32(40,n*4);
 return new Blob([head,...chunks],{type:'audio/wav'});
}
function onRecording(m){
 if(m.pcm.length){chunks.push(m.pcm);recFrames+=m.pcm.length/2}
 if(m.done){
   recording=recordPending=false;
   const result=wav(chunks,recFrames,audio.sampleRate);
   const stamp=new Date(),local=new Date(+stamp-stamp.getTimezoneOffset()*60000);
   const name='DJ_Mix_'+local.toISOString().slice(0,19).replace(/[T:]/g,'-')+'.wav';
   history.unshift({name,blob:result,url:URL.createObjectURL(result),duration:recFrames/audio.sampleRate,size:result.size});
   chunks=[];$('#record').classList.remove('recording');txt($('#record span'),'녹음');txt($('#recCount'),history.length);
   if(dialog.open)dialog.close();openRecordings();
 }else if(recFrames/audio.sampleRate>=900&&!recordPending){stopRec()}
}
function openRecordings(){
 modal('녹음 파일',`<p>마스터 녹음과 멀티트랙 출력 · 16비트 스테레오 WAV<br>창을 닫기 전에 파일을 저장하세요. 마스터 녹음은 한 번에 최대 15분입니다.</p>
 ${history.map((t,j)=>`<div class="entry"><div class="trackInfo"><strong>${sanitize(t.name)}</strong><small>${time(t.duration,true)} · ${(t.size/1048576).toFixed(1)} MB</small></div><a class="soft" download="${sanitize(t.name)}" href="${t.url}">저장</a><button class="soft" data-trash="${j}">삭제</button></div><audio controls preload="none" style="width:100%" src="${t.url}"></audio>`).join('')||'<p>아직 녹음한 파일이 없습니다.</p>'}`);
 $$('[data-trash]').forEach(b=>b.onclick=()=>{if(b.textContent==='삭제'){b.textContent='삭제 확인';return}URL.revokeObjectURL(history.splice(+b.dataset.trash,1)[0].url);txt($('#recCount'),history.length);openRecordings()});
}
dialog.addEventListener('close',()=>{$$('audio',content).forEach(a=>a.pause())});
function stopRec(){recordPending=true;msg({kind:'rec',on:false})}
$('#record').onclick=async()=>{
 if(!recording&&Station.mode==='station')return Station.run('record');
 if(recordPending)return;await wake();
 if(recording){stopRec();return}
 if(!send||audio.state!=='running'){toast('오디오를 시작한 뒤 녹음을 다시 누르세요.');return}
 chunks=[];recFrames=0;recording=true;
 $('#record').classList.add('recording');msg({kind:'rec',on:true});toast('마스터 녹음 시작 · 다시 누르면 종료합니다.');
};
$('#recordings').onclick=openRecordings;
window.addEventListener('beforeunload',e=>{if(recording||Station.active||MasterTransport.held||Piano.dirty||Desk.mic||Live.running||Arrange.running||Arrange.dirty||decks.some(d=>d.st[1])){e.preventDefault();e.returnValue=''}});

// MIDI Learn uses the incoming port, channel, note or CC. No fixed hardware assignments.
let midiAccess=null, learn=false, selection='', mappings=storage.get('midi',{}), midiHeld=new Map(),midiErr='',touched=new Set(),lastCC=new Map();
function mapLabel(key){
 const [id,k]=key.split('.');
 if(id==='z')return Station.mapName(k);
 if(id==='r')return Remix.mapName(k);
 if(id==='l')return Live.mapName(k);
 if(id==='x')return Desk.mapName(k);
 if(id==='a')return Arrange.mapName(k);
 const text={halt:'전체 정지',resume:'이어서 재생',key:'KEY LOCK',echo:'FX 1',play:'재생',cue:'기준 큐',sync:'동기화',pfl:'헤드폰',less:'루프 절반',more:'루프 두 배',cross:'크로스페이더',master:'마스터 음량',vol:'볼륨'};
 return (id==='g'?'마스터':lettr(+id)+' 덱')+' · '+(k.startsWith('pad')?'패드 '+(+k.slice(3)+1):(text[k]||k.toUpperCase()));
}
function openMidi(){
 const list=midiAccess?[...midiAccess.inputs.values()].filter(p=>p.state==='connected'):[];
 modal('MIDI 컨트롤러',`<p>${!navigator.requestMIDIAccess?'이 환경에서는 Web MIDI를 사용할 수 없습니다. 지원되는 PC 브라우저에서 HTTPS로 열어 보세요.':'컨트롤러를 연결한 뒤 MIDI 연결을 누르고 브라우저의 권한 요청을 허용하세요.'}</p>
 <div class="row"><button id="connectMidi" class="soft" ${navigator.requestMIDIAccess?'':'disabled'}>MIDI 연결</button><button class="soft ok" id="startLearn" ${list.length?'':'disabled'}>MIDI Learn</button></div>
 <p id="ports">${list.length?list.map(p=>sanitize(p.name)).join(' · '):'연결된 장치 없음'}</p><p id="signal" class="warn">${sanitize(midiErr)}</p>
 <p>화면에서 조작부를 선택하고 실제 버튼이나 노브를 움직이세요. 버튼은 Note 또는 스위치 CC, 연속 조절은 절대값 CC를 지원합니다. 페이더는 화면 값과 만날 때 연결됩니다.</p>
 <h3>저장된 매핑</h3><div id="assignments">${Object.entries(mappings).map(([k,v],j)=>`<div class="entry"><div class="trackInfo"><strong>${sanitize(mapLabel(v))}</strong><small>${sanitize(k)}</small></div><button class="soft" data-del="${j}">해제</button></div>`).join('')||'<p>매핑이 없습니다.</p>'}</div>`);
 $('#startLearn').onclick=()=>{dialog.close();Piano.releaseAll();learn=true;dialog.ownerDocument.body.append($('#learnBar'));for(const {doc} of panelsOut.values())doc.body.classList.add('learning');$('#learnBar').hidden=false;$('#learnBar span').textContent='연결할 조작부를 선택하세요.';document.body.classList.add('learning')};
 $('#connectMidi').onclick=async()=>{
   try{
     midiAccess=await navigator.requestMIDIAccess({sysex:false});midiErr='';
     const connect=()=>{
       for(const p of midiAccess.inputs.values())p.onmidimessage=handleMidi;
       if([...midiAccess.inputs.values()].some(p=>p.state==='disconnected')||!midiAccess.inputs.size){for(let f of midiHeld.values())f?.();midiHeld.clear();Station.hush();Piano.releaseAll()}
       light($('#midi'),[...midiAccess.inputs.values()].some(p=>p.state==='connected'));
     };
     midiAccess.onstatechange=e=>{
       if(e.port.state==='disconnected'){for(let f of midiHeld.values())f?.();midiHeld.clear();Station.hush();Piano.releaseAll();touched.clear()}
       connect();
       if(dialog.open&&$('#ports'))$('#ports').textContent=[...midiAccess.inputs.values()].map(p=>p.name).join(' · ')||'연결된 장치 없음';
     };connect();openMidi();
   }catch(e){midiErr='MIDI 연결 권한을 확인하세요. '+e.name;openMidi()}
 };
 $$('[data-del]').forEach(b=>b.onclick=()=>{delete mappings[Object.keys(mappings)[+b.dataset.del]];storage.set('midi',mappings);openMidi()});
}
function endLearn(){for(const {doc} of panelsOut.values())doc.body.classList.remove('learning');const bar=$('#learnBar');if(bar.ownerDocument!==document)document.body.append(bar);learn=false;selection='';$('#learnBar').hidden=true;document.body.classList.remove('learning');$$('.selectMap').forEach(e=>e.classList.remove('selectMap'))}
$('#learnBar button').onclick=endLearn;
function learnClicks(doc){for(const name of ['pointerdown','click'])doc.addEventListener(name,e=>{
 if(!learn||e.target.closest('#learnBar'))return;
 e.preventDefault();e.stopImmediatePropagation();
 const el=e.target.closest('[data-map]');if(!el)return;
 selection=el.dataset.map;$$('.selectMap').forEach(n=>n.classList.remove('selectMap'));el.classList.add('selectMap');
 $('#learnBar span').textContent=mapLabel(selection)+' · 장치에서 신호를 보내세요.';
},true)}
learnClicks(document);
function handleMidi(e){
 if(typeof Projects!=='undefined'&&Projects.working)return;
 const [s,n,v]=e.data,type=s&240;
 if(![128,144,176].includes(type))return;
 const key=[e.currentTarget?.name||'MIDI',1+(s&15),type===176?'CC':'Note',n].join(' / ');
 const off=type===128||v===0;
 if(dialog.open&&$('#signal'))$('#signal').textContent=key+' · '+v;
 if(learn){
   if(!selection||type===128||type===144&&v===0)return;
   const k=selection.split('.')[1];
   if(isAnalog(k)&&type!==176){$('#learnBar span').textContent='연속 조절은 CC 신호를 보내세요.';return}
   mappings[key]=selection;touched.delete(key);lastCC.delete(key);storage.set('midi',mappings);endLearn();toast('MIDI 연결 · '+key);return;
 }
 if(mappings[key]==='g.halt'||mappings[key]==='g.resume'){
    if(off)midiHeld.delete(key);
    else if(!midiHeld.has(key)){
      midiHeld.set(key,undefined);MasterTransport.request(mappings[key]==='g.halt')
    }
    return
 }
 if(mappings[key]?.startsWith('z.')){
    if(off)midiHeld.delete(key);else if(!midiHeld.has(key)){midiHeld.set(key,undefined);Station.midi(mappings[key].slice(2))}
    return
 }
 if(!mappings[key]&&Station.instrument(s,n,v,key))return;
 if(typeof Piano!=='undefined'&&Piano.midi(s,n,v,key))return;
 if(!Object.hasOwn(mappings,key))return;
 const [target,k]=mappings[key].split('.'),d=decks[+target];
 if(target==='l'&&/^lv[0-8]$/.test(k)){if(type===176)Live.midiLevel(k,v/127,key);return}
 if(target==='x'){
    if(k[0]==='f'){if(type===176)Desk.midi(k,v/127,key);return}
    if(off)midiHeld.delete(key);else if(!midiHeld.has(key)){midiHeld.set(key,undefined);Desk.midi(k,v/127,key)}
    return
 }
 if(target==='a'){
    if(/^av\d+$/.test(k)){if(type===176)Arrange.midiLevel(k,v/127,key);return}
    if(off)midiHeld.delete(key);
    else if(!midiHeld.has(key)){midiHeld.set(key,undefined);Arrange.midi(k)}
    return
 }
 if(target==='r'||target==='l'){
    if(off){midiHeld.get(key)?.();midiHeld.delete(key)}
    else if(!midiHeld.has(key))midiHeld.set(key,target==='r'?Remix.midi(k,v/127):Live.midi(k));
    return;
 }
 if(isAnalog(k)){
   const a=v/127,cur=k==='cross'?mixVal:k==='master'?masterVol/1.25:k==='tempo'?ratePosition(d.st[2]):d.values[k];
   const prior=lastCC.get(key)??a;lastCC.set(key,a);
   if(!touched.has(key)&&Math.abs(cur-a)>.06&&(prior-cur)*(a-cur)>0)return;
   touched.add(key);
   if(k==='cross')setCross(a);else if(k==='master')setVolume(a*1.25);else if(k==='tempo')ctrl(d.i,2,v===63||v===64?1:deckRate(a));else setValue(d,k,a);
 }else if(off){midiHeld.get(key)?.();midiHeld.delete(key)}
 else if(!midiHeld.has(key)&&d&&actionable(d))midiHeld.set(key,command(d,k));
}
function isAnalog(k){return /^f\d+_/.test(k)||/^av(?:[0-9]|1[0-6])$/.test(k)||/^lv[0-8]$/.test(k)||['gain','lo','mid','hi','filter','echo','tempo','vol','cross','master'].includes(k)}
$('#midi').onclick=openMidi;
let deckFocus=0;
function switchView(v){
 const doc=panelsOut.get('Deck')?.doc||document;
 if(v===0||v===1)deckFocus=v;
 doc.querySelector('#panels').dataset.side=v;
 $$('#switcher button').forEach(b=>{b.classList.toggle('active',+b.dataset.side===v);b.setAttribute('aria-pressed',+b.dataset.side===v)});
 for(const side of [0,1]){
   const well=$('#well'+side),selected=side===deckFocus;
   well.classList.toggle('keySide',selected);
   const play=$('.transport.play',well);
   if(play){if(selected)play.setAttribute('aria-keyshortcuts','Space');else play.removeAttribute('aria-keyshortcuts')}
 }
}
for(const side of [0,1]){
 const el=$('#well'+side);el.addEventListener('pointerdown',()=>{
   if(!learn&&!dialog.open&&el.ownerDocument===Windows.shell('Deck').ownerDocument)switchView(side)
 },true)
}
function deckTransportKey(e){
 const code=e.code||({Tab:'Tab',' ':'Space'}[e.key]);
 if((code!=='Tab'&&code!=='Space')||e.shiftKey||e.defaultPrevented||e.isComposing)return false;
 e.preventDefault();
 if(e.repeat)return true;
 if(code==='Tab'){
   switchView(1-deckFocus);
   const deck=decks[active[deckFocus]];
   deck.refs?.play.focus({preventScroll:true})
 }else{
   switchView(deckFocus);
   const deck=decks[active[deckFocus]];if(actionable(deck))command(deck,'play')
 }
 return true
}
$$('#switcher button').forEach(b=>b.onclick=()=>switchView(+b.dataset.side));
$('#help').onclick=()=>modal('빠른 시작',`
 <h3>프로젝트</h3><p>설정 → 프로젝트에서 작업 전체를 수동으로 저장하세요. 다른 기기로 이동할 때는 .djstudio 파일을 사용하세요. 새 프로젝트를 만들거나 불러오면 모든 화면이 함께 바뀌고 재생은 멈춘 상태로 열립니다.</p>
 <h3>루프 스테이션</h3><p>입력을 고르고 REC를 누르면 지정한 마디만큼 녹음한 뒤 반복합니다. DUB도 지정한 길이를 사용합니다. 짧은 원본은 반복하고 긴 원본은 지정한 구간만 남깁니다. 실행 취소로 이전 길이를 복원합니다. 첫 루프를 고르면 가장 먼저 완성한 루프 길이에 맞춥니다. 자유 길이는 REC를 다시 눌러 마칩니다. 1~8은 트랙 선택, R은 녹음, Space는 재생·정지, Z는 실행 취소, Shift+Z는 다시 실행, S는 루프 전체 정지입니다. 하단 루퍼에서 다른 화면과 함께 조작하세요.</p>
 <h3>마스터 정지와 재생</h3><p>상단 ■는 덱, 루프, 드럼, 패드, 멀티트랙, 피아노 롤을 함께 일시정지합니다. ▶를 누르면 방금 멈춘 소리만 이어집니다. 덱 하나만 재생하고 싶다면 그 덱의 재생 버튼을 누르세요. 전체가 멈춘 동안에는 녹음 시간도 진행되지 않습니다.</p>
 <h3>덱과 샘플러 패드</h3><p>덱 왼쪽 위의 작은 표지를 누르면 4×4 패드로 전환합니다. 다시 누르면 턴테이블로 돌아옵니다. 뱅크 A·B는 리믹스와 공유합니다. 편집을 켜고 패드를 눌러 소리를 바꾸세요. 반복 간격을 선택하고 패드를 누르고 있으면 덱 템포로 연타합니다. 왼쪽은 1~8과 Q·W·E·R·T·Y·U·I, 오른쪽은 같은 키에 Shift를 함께 누릅니다. MIDI Learn으로 각 버튼을 연결할 수 있습니다.</p>
 <h3>01　두 곡 연결하기</h3><p>A의 ▶를 누르고, 믹서 아래 크로스페이더를 왼쪽으로 옮깁니다. B의 SYNC를 누른 뒤 B를 재생하고 크로스페이더를 오른쪽으로 천천히 옮겨 보세요. A/C는 왼쪽, B/D는 오른쪽 출력에 연결됩니다.</p>
 <h3>02　곡과 박자</h3><p>곡 열기 또는 드래그로 음원을 불러옵니다. 위쪽 큰 파형을 좌우로 끌거나 작은 파형의 원하는 위치를 누르세요. BPM 숫자에서 박자를 보정하거나 수동 루프를 지정합니다. TEMPO를 올리면 빨라집니다. KEY LOCK을 켜면 음높이를 유지합니다. BPM을 눌러 반음도 조절하세요.</p>
 <h3>03　연주</h3><p>VINYL을 켜고 원판을 시계 방향으로 밀면 앞으로, 반대로 밀면 뒤로 소리가 납니다. 가장자리에 손을 대고 박자에 맞춰 문질러 보세요. VINYL을 끄면 일시적으로 속도를 보정합니다. SLIP은 손을 뗄 때 원래 박자로 돌아옵니다. REV는 역재생입니다. 노브는 위아래로 끌고 더블클릭하면 초기화됩니다.</p>
 <p>음악 보관함에서 Scratch Lab을 덱에 올리면 1초 지점에서 시작합니다. 원판의 12시 방향을 잡고 10시와 2시 사이를 오가세요. 설정에서 관성을 0초로 맞추면 손을 떼는 순간 복귀합니다.</p>
 <p>일시정지 중 CUE로 지점을 잡고 그 자리에서 누르고 있으면 잠깐 재생합니다. 재생 중 누르면 지점으로 돌아갑니다. 빈 핫큐를 누르면 저장, 색이 있는 패드는 이동입니다. LOOP의 숫자는 박 수입니다. ROLL은 누르는 동안만 반복합니다.</p>
 <h3>04　이펙터와 4채널 믹서</h3><p>곡 이름 옆 FX를 누르고 종류를 선택한 뒤 OFF를 눌러 켭니다. ＋ FX로 8개까지 추가하고 화살표로 두 개씩 확인합니다. 순서대로 연결되며 3번부터 ×로 삭제합니다. JOG로 돌아와도 효과는 유지됩니다. PAD FX는 누르는 동안에만 적용합니다. 4CH 믹서에서는 네 채널의 TRIM, EQ, 팬, 컴프레서를 조절합니다. KILL은 대역 차단, THRU는 크로스페이더 우회입니다. 각 슬라이더의 항목 이름을 누르면 기본값으로 돌아갑니다.</p>
 <h3>05　모니터와 녹음</h3><p>헤드폰 CUE를 쓰려면 설정에서 분리 출력을 먼저 지정하세요. 녹음을 다시 누르면 WAV 파일을 저장할 수 있습니다.</p>
 <h3>06　리믹스</h3><p>샘플러에서 할당 편집을 켜고 패드를 선택하세요. 오른쪽에서 음원, HOT CUE, ROLL, JUMP, PAD FX, 덱 제어를 지정합니다. 덱 A~D를 고정하거나 상단 덱을 따라가게 할 수 있습니다. 편집 완료 후 연주하세요. 빠른 배치로 두 덱을 한 뱅크에서 제어할 수 있습니다. 패드 확대는 16개 패드를 크게 보여 줍니다.</p><p>누르는 동안 ROLL 또는 PAD FX가 작동합니다. 덱 음향은 해당 덱의 채널에서 들립니다. 루프에 녹음할 때는 해당 덱 또는 MASTER를 입력으로 고르세요. 패드에서 음원을 다시 선택하면 원래 샘플과 편집 값이 돌아옵니다.</p><p>상단 리믹스를 열면 16개 패드와 2개 뱅크, 드럼 머신, AI 음원 분리를 사용할 수 있습니다. 상단의 덱 버튼으로 덱에 돌아가도 연주가 유지됩니다. 샘플러 화면에서 숫자 1~8은 패드 1~8, Shift와 함께 누르면 9~16입니다. 스페이스바는 드럼 재생과 정지입니다.</p>
 <p>음원 파일 한 개를 패드에 놓거나 오른쪽 편집기에 놓아 선택 패드에 넣으세요. 파일 버튼과 덱 루프도 쓸 수 있습니다. 패드를 누르면 흰색 재생선이 이동합니다. 파형을 눌러 그 지점부터 듣거나 IN·OUT 손잡이를 끌어 재생할 부분을 정하세요. 시작 지정과 끝 지정은 현재 재생선을 사용합니다. ‘누르는 동안 반복’은 손을 뗄 때까지 IN과 OUT 사이를 반복합니다. ‘반복’은 같은 패드를 다시 누르면 멈춥니다. 뱅크 저장으로 이 기기에 보관하세요.</p>
 <p>드럼 머신은 뱅크의 1~8번 패드를 사용합니다. 하단 림 음색에서 7번 패드에 쓸 림샷이나 사이드스틱을 선택하고 미리 들을 수 있습니다. 칸을 누르거나 가로로 그리세요. 패턴 변경은 다음 마디에 반영됩니다. 분리 믹스와 같은 덱을 동기화 대상으로 고르면 재생 전 드럼 교체를 선택할 수 있습니다.</p>
 <p>AI 음원 분리 화면에서 합성 보컬 데모의 현재 위치 4초를 분리하고 구간 재생을 누르세요. M은 음소거, S는 솔로입니다. 보컬만과 반주만을 비교해 보세요. 분석은 기기에서 진행되며 긴 곡은 시간과 메모리가 많이 필요합니다.</p>
 <h3>07　라이브 루프</h3><p>상단 라이브 루프에서 열 제목을 누르면 장면 전체가, 각 셀을 누르면 해당 트랙만 시작합니다. 연주 중인 셀을 다시 누르면 정지하고 예약 중인 셀을 다시 누르면 예약이 취소됩니다. 첫 연주는 바로 시작합니다. 이후 기본 전환은 다음 마디 첫 박입니다. 왼쪽 위 ▶는 맨 왼쪽의 비어 있지 않은 장면 전체를 시작하고 ■는 모든 루프를 정지합니다. 1~8은 장면 실행, 스페이스바는 ▶ / ■ 전환입니다.</p>
 <p>셀 편집을 켜고 칸을 눌러 파일, 덱 루프, 샘플, 분리 파트 등을 넣습니다. 세트 메뉴에서 현재 구성을 보관하세요. FX는 라이브 루프 출력에 적용됩니다. 상단 녹음은 덱과 드럼을 포함한 마스터를 WAV로 만듭니다.</p>
 <h3>08　멀티트랙</h3><p>제목 오른쪽 경계선을 끌어 너비를 조절합니다. 이름을 한 번 누르면 선택되고 다시 누르면 설정이 열립니다. 제목 왼쪽에 체크한 트랙은 선택 편집으로 함께 수정하거나 내보내기에서 한 번에 저장합니다.</p>
 <p>리전을 두 번 누르면 MIDI는 피아노 롤, 오디오는 파형 편집기가 열립니다. IN·OUT은 남길 구간입니다. 재생선을 놓고 ＋로 확대하거나 재생선에서 분할할 수 있습니다. 음높이와 음량은 리전 단위로 바뀝니다. 타이밍 마커를 추가하고 좌우로 끌어 박자를 맞추세요. 원음과 미리 듣기로 비교한 뒤 구간 적용을 누릅니다.</p>
 <p> 눈금자나 트랙의 빈 곳을 눌러 재생선을 놓고, 클립을 선택한 뒤 분할합니다. 클립을 끌어 옮기고 양끝을 끌어 길이를 바꿀 수 있습니다. 눈금자를 가로로 끌면 반복 구간이 생깁니다. 손 모양을 켜고 파형을 끌면 클립을 옮기지 않고 화면을 스크롤합니다.</p>
 <p>가져오기에서 음원, 패드, 덱 루프, 라이브 장면, AI 파트와 녹음을 추가합니다. 트랙 녹음은 마이크로 새 트랙을 만듭니다. 자동화를 켜고 트랙에 점을 찍거나 드래그해 볼륨을 조절하세요.</p>
 <p>MIDI Learn으로 재생, 정지, 처음으로, 구간 반복, 메트로놈, M·S와 트랙 볼륨을 연결할 수 있습니다. 프로젝트 이름을 눌러 저장합니다. 내보내기에서 선택 트랙 WAV·MIDI, 전체 믹스 WAV, 트랙별 ZIP을 만듭니다. 개별 WAV는 음소거와 솔로를 무시합니다. 상단 녹음은 모든 화면의 마스터를 녹음합니다. 멀티트랙에서는 Space로 재생·일시정지, S로 분할, Ctrl 또는 ⌘와 Z로 취소, D로 복제, C와 V로 복사·붙여넣기를 합니다.</p>
 <h3>09　고급 믹서</h3><p>설정에서 고급 믹서를 켜고 4CH 믹서를 여세요. 좌우 이동 버튼으로 10채널을 확인합니다. ECHO와 VERB는 리턴으로 보낼 양입니다. COLOR는 중앙에서 꺼집니다. 사이드체인에서 감지할 채널을 고르고 음량을 줄일 채널의 DUCK을 올리세요.</p>
 <p>마이크는 연결 직후 음소거됩니다. 헤드폰을 연결하고 송출 시작을 누르세요. 화면 아래 MIC 버튼으로 라이브 마이크를 끕니다. 모니터 탭에서는 헤드폰과 부스를 조절합니다. 장면 탭은 8개의 믹서 설정을 보관합니다.</p>
 <h3>10　추가 창</h3><p>아래의 추가 창을 눌러 필요한 화면을 분리합니다. 브라우저 팝업을 허용하고 기본 창은 열어 두세요. 창 합치기로 돌아올 수 있습니다.</p>
 <h3>11　피아노 롤</h3><p>멀티트랙에서 MIDI 리전을 누르고 MIDI 편집을 여세요. 오디오로 고정하면 음표 대신 파형을 편집합니다. 고정 해제로 음표를 복원할 수 있습니다. 오디오 리전을 선택한 상태에서 ＋ 피아노 롤을 누르면 새 MIDI 트랙을 만듭니다. 연필로 그린 음표를 끌어 옮기거나 오른쪽 가장자리로 길이를 바꿉니다. 연주 녹음은 ●, 세기는 아래 VEL을 씁니다. MIDI 파일 메뉴에서 .mid 입출력과 단선율·드럼 분석을 할 수 있습니다. 트랙에 적용한 뒤 프로젝트를 저장하면 음표도 보존됩니다.</p>
 <h3>12　악보 편집과 인식</h3><p>멀티트랙에서 악보를 누르거나 피아노 롤에서 악보 탭을 엽니다. 두 화면에서 같은 음표를 편집합니다. 악보 설정에서 음자리표, 박자, 조표와 표시 단위를 정하세요. 음표 선택 후 원하는 음가를 고르고 적용하거나, 입력을 켜고 오선에 음표를 놓습니다. 퀀타이즈(Q)는 실제 음표를 격자에 맞추고, 옆의 % 버튼은 강도와 적용 범위를 설정합니다. 악보 표시 단위는 소리를 바꾸지 않습니다.</p><p>악보 인식에서 인쇄된 악보 사진이나 PDF 한 쪽을 고릅니다. 오선과 음표를 검토한 다음 가져오세요. 내보내기에서는 MusicXML과 PDF를 만들 수 있습니다. 멀티트랙에 적용하고 프로젝트를 저장하면 악보 설정과 원본 음표도 보존됩니다.</p>
 <h3>키보드</h3><p>덱에서 <kbd>Tab</kbd>으로 왼쪽과 오른쪽을 전환하고 <kbd>Space</kbd>로 선택한 덱을 재생하거나 일시정지합니다. 템포는 하단 10%, 중앙 100%, 상단 400%입니다. 속도 숫자를 누르면 직접 입력하고 두 번 누르면 원속으로 돌아옵니다.</p><p><kbd>A</kbd> / <kbd>L</kbd> 재생　 <kbd>S</kbd> / <kbd>K</kbd> 큐　 <kbd>D</kbd> / <kbd>J</kbd> 동기화　 <kbd>F</kbd> / <kbd>H</kbd> 루프<br><kbd>1–8</kbd> 왼쪽 패드　 <kbd>Shift</kbd> + <kbd>1–8</kbd> 오른쪽 패드<br><kbd>←</kbd> <kbd>→</kbd> 크로스페이더　 <kbd>0</kbd> 중앙 복귀</p>`);
$('#expand').hidden=!document.documentElement.requestFullscreen;
if($('#expand').hidden)$('#expand').style.display='none';
$('#expand').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{toast('이 환경에서는 전체 화면을 사용할 수 없습니다.')}};
const shortcuts={KeyA:[0,'play'],KeyL:[1,'play'],KeyS:[0,'cue'],KeyK:[1,'cue'],KeyD:[0,'sync'],KeyJ:[1,'sync'],KeyF:[0,'loop'],KeyH:[1,'loop']};
function studioKeys(e,scope){
 if(e.code==='Escape'&&learn)endLearn();
 if(scope==='Deck'&&!learn&&!dialog.open&&!e.metaKey&&!e.ctrlKey&&!e.altKey&&
    !e.target.closest('input:not([type=range]),select,textarea,[contenteditable]')&&deckTransportKey(e))return;
 if(!learn&&!dialog.open&&scope==='Arrange'&&(Piano.open?Piano.keyboard(e):Arrange.keyboard(e)))return;
 if(learn||dialog.open||e.metaKey||e.ctrlKey||e.altKey||e.target.closest('input,select,textarea,[contenteditable]'))return;
 if(scope==='Station'){Station.keyboard(e);return}
 if((scope==='Live'&&Live.keyboard(e))||(scope==='Remix'&&Remix.keyboard(e)))return;
 if(scope==='Deck'&&PerformancePads.keyboard(e))return;
 const c=e.code;if(e.target.closest('[role=slider]')&&c.startsWith('Arrow'))return;
 if(['ArrowLeft','ArrowRight','Digit0'].includes(c)){e.preventDefault();setCross(c==='Digit0'?.5:clamp(mixVal+(c==='ArrowLeft'?-.04:.04),0,1));return}
 let pair=shortcuts[c];if(/^Digit[1-8]$/.test(c))pair=[e.shiftKey?1:0,'pad'+(Number(c.slice(5))-1)];
 if(pair&&!e.repeat){e.preventDefault();if(scope==='Deck')switchView(pair[0]);let d=decks[active[pair[0]]];if(actionable(d)){const up=command(d,pair[1]);if(up)heldKeys.set(c,up)}}
}
function keyUp(e){heldKeys.get(e.code)?.();heldKeys.delete(e.code);if(typeof Piano!=='undefined')Piano.keyUp(e)}
window.addEventListener('keydown',e=>studioKeys(e,view));
window.addEventListener('keyup',keyUp);
