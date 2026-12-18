'use strict';
// Move the original controls into same-origin secondary windows. The primary page is the
// only AudioContext/MIDI owner. No network, polling of control values or duplicate audio.
const Windows=(()=>{
 const titles={Station:'루프 스테이션',Deck:'덱',Live:'라이브 루프',Arrange:'멀티트랙 · 피아노 롤 · 악보',Remix:'리믹스',Mixer:'믹서'};
 const ids={Station:['#station'],Deck:['.scope','#switcher','#well0','#mixer','#well1'],Live:['#live'],Arrange:['#arrange'],Remix:['#remix'],Mixer:['#proMixer','#controlRoom']};
 const classes={Station:'stationView',Deck:'',Live:'loopView',Arrange:'arranging',Remix:'remixing',Mixer:'wide'};
 let selected=document,dying=false;
 const shell=k=>panelsOut.get(k)?.main||document.querySelector('#console');
 function mark(){
   document.querySelector('#console').classList.toggle('noDeck',panelsOut.has('Deck'));
   for(const k of studioTabs){
     const item=$('#show'+k),away=panelsOut.has(k);
     marked(item,view===k);item.classList.toggle('away',away);
     item.title=titles[k]+(away?' · 추가 창으로 이동':'')
   }
 }
 function focus(k){const o=panelsOut.get(k);if(o?.win.closed)restore(k);else o?.win.focus()}
 function activate(k){
    if(k==='Station')Station.enter();
    if(k==='Mixer'&&!fullMixer)toggleMixer();
    if(k==='Live'&&!Live.open)Live.enter();
    if(k==='Remix'&&!Remix.open)Remix.enter();
    if(k==='Arrange'&&!Arrange.open)Arrange.enter()
 }
 function deactivate(k){
    if(panelsOut.has(k))return;
    if(k==='Station')Station.close();
    if(k==='Mixer'&&fullMixer)toggleMixer();
    if(k==='Live'&&Live.open)Live.close();
    if(k==='Remix'&&Remix.open)Remix.close();
    if(k==='Arrange'&&Arrange.open)Arrange.close()
 }
 function placeDialog(){
    if(!selected.defaultView||selected.defaultView.closed)selected=document;
    if(dialog.ownerDocument!==selected&&!dialog.open)selected.body.append(dialog)
 }
 function interaction(doc){
   doc.addEventListener('pointerdown',()=>{selected=doc;wake()},true);
   doc.addEventListener('keydown',()=>{selected=doc},true);
 }
 function restore(k,show=false){
    const item=panelsOut.get(k);if(!item||dying)return;
    const {doc,win,moves}=item;
    cancelPointers();
    if(selected===doc)selected=document;
    if(doc.querySelector('#learnBar')){endLearn();document.body.append(doc.querySelector('#learnBar'))}
    if(dialog.ownerDocument===doc){if(dialog.open)dialog.close();document.body.append(dialog)}
    if(k==='Deck')document.querySelector('#panels').dataset.side=doc.querySelector('#panels').dataset.side;
    for(const {node,slot} of moves)slot.replaceWith(node);
    panelsOut.delete(k);
    if(show){
       deactivate(view);view=k;
       const parent=document.querySelector('#console');
       if(classes[k])parent.classList.add(classes[k]);
       if(k==='Mixer')parent.classList.toggle('expert',Desk.expert);
       if(k==='Arrange'){Arrange.fit();Piano.resize()}
    }else deactivate(k);
    if(!win.closed)try{win.close()}catch{}
    mark();
    if(dialog.open&&$('#winList'))drawMenu();
    if(show)window.focus();
 }
 function detach(k){
    if(panelsOut.has(k)){focus(k);return}
    if(panelsOut.size>=studioTabs.length-1){toast('한 화면은 기본 창에 남겨 주세요.');return}
    const win=window.open('','_blank','popup=yes,resizable=yes,scrollbars=yes,width=1240,height=820');
    if(!win||win.closed){const m=$('#winFail');if(m)txt(m,'추가 창을 열 수 없습니다. 이 사이트의 팝업을 허용하세요.');return}
    if(dialog.open)dialog.close();cancelPointers();
    const doc=win.document;doc.documentElement.lang='ko';doc.title=titles[k]+' · DJ Studio Pro v1.21';
    for(const l of document.querySelectorAll('link[rel="stylesheet"]')){
       const c=doc.createElement('link');c.rel='stylesheet';c.href=l.href;doc.head.append(c)
    }
    const meta=doc.createElement('meta');meta.name='viewport';meta.content='width=device-width,initial-scale=1,viewport-fit=cover';doc.head.append(meta);
    doc.body.innerHTML=`<main id="console" class="detached ${classes[k]}">
      <header class="winTop"><b>${icon(k==='Mixer'?'mix':'windows')} ${titles[k]}</b><div class="right">
        <button data-win="prefs">설정</button><button data-win="library">보관함</button><button data-win="back">${icon('windows')} 창 합치기</button>
      </div></header>
      ${['Deck','Mixer','Remix'].includes(k)?'<div id="panels" data-side="0"></div>':''}
      <footer class="winFoot"><i>DJ STUDIO PRO</i><span class="notice">기본 창과 오디오 공유 중</span><button class="micStop" hidden></button><button data-win="midi">MIDI</button></footer></main>`;
    const main=doc.querySelector('#console'),foot=doc.querySelector('footer'),panels=doc.querySelector('#panels'),moves=[];
    const current=view===k;
    if(k==='Deck')panels.dataset.side=document.querySelector('#panels').dataset.side;
    for(const sel of ids[k]){
       const node=document.querySelector(sel),slot=document.createComment('DJ Studio '+k);
       node.before(slot);moves.push({node,slot});
       if(sel==='.scope'||sel==='#switcher')panels.before(node);else if(panels)panels.append(node);else foot.before(node);
    }
    panelsOut.set(k,{doc,win,main,moves});
    if(current){
       const parent=document.querySelector('#console');
       if(classes[k])parent.classList.remove(classes[k]);
       if(k==='Mixer'){parent.classList.remove('expert');main.classList.toggle('expert',Desk.expert)}
       view=studioTabs.find(id=>!panelsOut.has(id));activate(view)
    }else activate(k);
    mark();interaction(doc);learnClicks(doc);Desk.micBadge();
    doc.addEventListener('dragover',e=>e.preventDefault());doc.addEventListener('drop',e=>e.preventDefault());
    win.addEventListener('blur',()=>{cancelPointers();if(k==='Arrange')Piano.releaseKeys()});
    win.addEventListener('keydown',e=>studioKeys(e,k));win.addEventListener('keyup',keyUp);
    win.addEventListener('pagehide',()=>restore(k),{once:true});
    doc.querySelector('[data-win=back]').onclick=()=>restore(k,true);
    doc.querySelector('[data-win=prefs]').onclick=openPrefs;
    doc.querySelector('[data-win=midi]').onclick=openMidi;
    doc.querySelector('[data-win=library]').onclick=openLibrary;
    // Keep meters moving when a visible secondary display is driving the session.
    function refresh(){
      if(!panelsOut.has(k)||win.closed)return;
      if(document.hidden)drawStudio(performance.now());
      win.requestAnimationFrame(refresh)
    }
    win.requestAnimationFrame(()=>{if(k==='Arrange'){Arrange.fit();Piano.resize()}refresh()});
    win.focus()
 }
 function drawMenu(){
   const list=$('#winList');if(!list)return;
   list.innerHTML=studioTabs.map(k=>`<div class="winEntry"><b>${titles[k]}</b>${panelsOut.has(k)?
    `<button class="winButton on" data-focus="${k}">창으로</button><button class="winButton" data-back="${k}">합치기</button>`:
    `<button class="winButton" data-open="${k}" ${panelsOut.size===studioTabs.length-1?'disabled':''}>${icon('windows')} 추가 창 열기</button>`}</div>`).join('');
   for(const b of $$('button',list)){
      const d=b.dataset;
      b.onclick=()=>{if(d.open)detach(d.open);else{dialog.close();if(d.focus)focus(d.focus);else restore(d.back,true)}}
   }
 }
 function menu(){
   modal('추가 창 관리','<p>원하는 화면을 새 창에 분리한 뒤 다른 모니터로 옮기세요. 모든 창이 하나의 오디오 엔진을 사용합니다. 기본 창은 열어 두세요.</p><div id="winList"></div><p id="winFail" class="warn"></p><p>브라우저에 따라 별도 탭으로 열릴 수 있습니다. 추가 창을 닫으면 해당 메뉴가 기본 창으로 돌아옵니다.</p>');drawMenu()
 }
 interaction(document);$('#windows').onclick=menu;
 setInterval(()=>{for(const [k,o] of panelsOut)if(o.win.closed)restore(k)},800);
 window.addEventListener('pagehide',e=>{if(e.persisted)return;dying=true;Desk.disconnect();for(const p of panelsOut.values())p.win.close()});
 return {shell,activate,deactivate,mark,focus,menu,placeDialog}
})();
setupScope();setupMixer();switchView(0);choose(0);choose(1);
txt($('#count'),library.length);requestAnimationFrame(frame);
Desk.init();Station.init();Windows.mark();
