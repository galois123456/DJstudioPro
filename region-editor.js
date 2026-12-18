'use strict';
// A draft is kept local until Apply. Preview and export both use the timeline sampler.
const RegionEditor=(()=>{
 let listener=null;
 const receive=s=>listener?.(s);
 function open({clip,media,track,volume,commit}){
   const T=SongTools,base=media.dry||media.pcm,sr=media.sr,n=base.length/2;
   const dur=n/sr/clip.rate,min=.01/dur;
   const orient=list=>clip.rev?[...list].reverse().map(([s,t])=>[1-s,1-t]):list;
   const start=clamp(clip.rev?1-(clip.off+clip.len*clip.rate)*sr/n:clip.off*sr/n,0,1);
   const firstAllowed=Math.max(0,start-clip.t/dur);
   const last=clamp(start+clip.len/dur,start,1);
   const empty={pitch:0,points:[]},initial=media.fx||empty;
   const seconds=x=>+(x*dur).toFixed(4);
   let a=start,b=last,head=a,points=orient(T.copy(initial.points)),pick=-1;
   let viewStart=0,span=1;
   const smallest=Math.min(1,.06/dur),rel=x=>(x-viewStart)/span;
   let pitch=initial.pitch,gain=clip.amp,fi=clip.fi,fo=clip.fo;
   let worker=null,workerURL='',busy=false,key=null,cache=null,closed=false;
   const effect=()=>({pitch,points:orient(points)});
   const num=(id,name,v,min,max,step,unit)=>`<label class="rParam"><span>${name}</span>
      <input aria-label="${name}" id="${id}" type="range" min="${min}" max="${max}" step="${step}" value="${v}">
      <input aria-label="${name} 입력" id="${id}Num" type="number" min="${min}" max="${max}" step="any" value="${v}"><small>${unit}</small></label>`;
   const timeField=(id,text)=>`<label>${text}<input type="number" aria-label="${text} 초" id="${id}" step="any" min="0" max="${dur}"><small>초</small></label>`;
   modal('오디오 리전 편집',`<section class="regionBox">
    <fieldset id="rFields">
     <div class="regionTop"><b>${sanitize(clip.name)}</b><span>${clip.rev?'역방향 · ':''}${clip.rate}× · ${sr/1000} kHz</span>
       <div class="rZoom"><button id="rLess" aria-label="파형 축소" title="파형 축소">−</button><button id="rWhole" title="전체 파형으로 복귀">전체</button><button id="rMore" aria-label="재생선 중심 확대" title="재생선 중심 확대">＋</button></div>
       <button id="rDry" title="변경 전 원본 구간 듣기">원음</button>
       <button id="rHear">${icon('play')} 미리 듣기</button><button id="rStop">${icon('stop')} 정지</button></div>
     <div class="rPan" hidden><span>표시 위치</span><input type="range" id="rWindow" aria-label="확대한 파형의 표시 위치" min="0" max="1" step="any"><output></output></div>
     <div class="rRuler">${Array.from({length:5},(_,j)=>`<span>${(j*dur/4).toFixed(2)}s</span>`).join('')}</div>
     <div class="regionPlot">
       <canvas width="1600" height="264" aria-label="소스 파형과 편집 구간"></canvas>
       <div class="regionScrub" role="slider" tabindex="0" aria-label="리전 재생선" aria-valuemin="0" aria-valuemax="${dur}"></div>
       <div class="warpPoints"></div>
       <i class="regionNeedle"></i>
       <b class="boundIn" tabindex="0" role="slider" aria-label="시작 손잡이" aria-valuemin="0" aria-valuemax="${dur}">IN</b>
       <b class="boundOut" tabindex="0" role="slider" aria-label="끝 손잡이" aria-valuemin="0" aria-valuemax="${dur}">OUT</b>
     </div>
     <div class="rTimes">${timeField('rIn','시작')+timeField('rPlayhead','재생선')+timeField('rOut','끝')}<output id="rLength"></output></div>
     <div class="rMarkers"><button id="rInsert">＋ 타이밍 마커</button><button id="rRemove">마커 삭제</button><button id="rFlat">마커 초기화</button><output id="rInfo"></output></div>
     <p class="rHint">파형을 눌러 재생선을 놓고 마커를 추가하세요. 주황색 마커를 끌면 양쪽 구간의 타이밍이 바뀝니다. IN·OUT은 남길 구간입니다.</p>
     <div class="rParams">
       ${num('rPitch','음높이',pitch,-12,12,.1,'반음')+num('rVolume','음량',Math.round(gain*10000)/100,0,200,1,'%')}
       ${num('rFadeIn','페이드 인',+fi.toFixed(4),0,clip.len,.001,'초')+num('rFadeOut','페이드 아웃',+fo.toFixed(4),0,clip.len,.001,'초')}
     </div>
     <div class="regionFoot"><button id="rUndo">열었을 때로</button><button id="rOriginal">음높이·타이밍 원복</button><i class="grow"></i><button id="rSplit">재생선에서 분할</button><button id="rSave" class="activate">구간 적용</button></div>
    </fieldset>
    <div id="rReport"><progress hidden max="100" value="0"></progress><output role="status"></output></div></section>`);
   dialog.classList.add('editingAudio');
   const box=$('.regionBox',content),q=sel=>$(sel,box),plot=q('.regionPlot'),ctx=q('canvas').getContext('2d');
   const note=text=>txt(q('#rReport output'),text);
   const hint=()=>note(media.frozenScore?'고정 해제 시 오디오의 음높이와 타이밍 편집은 제거되고 원본 MIDI가 복원됩니다.':'음높이와 타이밍은 전체 길이를 유지합니다. 양끝을 줄이면 타임라인의 해당 구간만 남습니다.');
   const keyOf=fx=>JSON.stringify(fx);
   const input=(id,v)=>{const el=q('#'+id);if(el.ownerDocument.activeElement!==el)el.value=v};
   function zoom(size,center=head){
      span=clamp(size,smallest,1);viewStart=clamp(center-span/2,0,1-span);paint()
   }
   function follow(){
     if(rel(head)<-1e-7||rel(head)>1.0000001){zoom(span);return true}
     return false
   }
   q('#rLess').onclick=()=>zoom(span*2);
   q('#rMore').onclick=()=>zoom(span/2);
   q('#rWhole').onclick=()=>zoom(1);
   q('#rWindow').oninput=e=>{viewStart=clamp(+e.target.value,0,1-span);paint()};
   function drawHead(){
      plot.style.setProperty('--at',(100*rel(head))+'%');
      q('.regionNeedle').hidden=rel(head)<-1e-7||rel(head)>1.0000001;
      q('.regionScrub').setAttribute('aria-valuenow',seconds(head));input('rPlayhead',seconds(head));
      q('#rSplit').disabled=head-a<min-1e-9||b-head<min-1e-9;
      q('#rInsert').disabled=head<=0||head>=1||points.length>=64||points.some(([,x])=>Math.abs(x-head)<.004/dur)
   }
   function stop(){
      if(key!==null)msg({kind:'audition'});key=null;
      marked(q('#rDry'),false);marked(q('#rHear'),false)
   }
   listener=s=>{
     if(!s||key===null||s.key!==key||closed)return;
     if(s.held){note('마스터 정지 · 편집 창을 닫으면 미리 듣기가 끝납니다.');return}
     head=clamp(a+s.t/dur,a,b);if(!follow())drawHead();
     if(!s.playing){stop();note('재생 완료')}
   };
   function updateMarks(){
     const nodes=$$('.rMark',plot);
     nodes.forEach((el,i)=>{
       el.style.left=rel(points[i][1])*100+'%';el.hidden=rel(points[i][1])<0||rel(points[i][1])>1;el.classList.toggle('chosen',i===pick);
       el.setAttribute('aria-valuenow',seconds(points[i][1]));
       el.title='원래 '+seconds(points[i][0])+'초 → '+seconds(points[i][1])+'초'
     });
     q('#rRemove').disabled=pick<0;q('#rFlat').disabled=!points.length;
     txt(q('#rInfo'),pick<0?points.length+' / 64':seconds(points[pick][0])+'s → '+seconds(points[pick][1])+'s')
   }
   // First reduce long sources to a peak envelope, then remap that envelope during drags.
   const count=Math.min(n,Math.max(16384,Math.ceil(dur*1500))),peaks=new Float32Array(count);
   for(let i=0;i<count;i++){
     const j=clip.rev?count-1-i:i,lo=Math.floor(n*j/count),hi=Math.floor(n*(j+1)/count);
     let val=0;
     for(let f=lo;f<hi;f++)val=Math.max(val,Math.abs(base[2*f]),Math.abs(base[2*f+1]));
     peaks[i]=Math.sqrt(val/32768)
   }
   function paint(){
     const map=RegionAudio.mapping(points),w=ctx.canvas.width,h=ctx.canvas.height;
     const windowCtl=q('#rWindow');
     windowCtl.max=1-span;windowCtl.value=viewStart;
     windowCtl.setAttribute('aria-valuetext',seconds(viewStart)+'초');
     q('.rPan').hidden=span>=1;
     txt(q('.rPan output'),(1/span).toFixed(1)+'×');
     q('#rLess').disabled=q('#rWhole').disabled=span>=1;
     q('#rMore').disabled=span<=smallest;
     $$('.rRuler span',box).forEach((el,i)=>txt(el,((viewStart+span*i/4)*dur).toFixed(dur*span<=2?3:2)+'s'));
     ctx.clearRect(0,0,w,h);
     ctx.fillStyle='#499b9c16';ctx.fillRect(rel(a)*w,0,(b-a)/span*w,h);
     const amp=x=>Math.min(1,fi?(x-a)*dur/fi:1,fo?(b-x)*dur/fo:1);
     for(let x=0;x<w;x++){
        const t=viewStart+span*x/w,on=t>=a&&t<=b,alpha=on?Math.max(0,amp(t))*gain:1;
        const lo=Math.min(count-1,Math.floor(count*map(t,true))),hi=Math.min(count,Math.ceil(count*map(viewStart+span*(x+1)/w,true)));
        let peak=peaks[lo];for(let j=lo+1;j<hi;j++)peak=Math.max(peak,peaks[j]);
        const r=Math.max(1,Math.min(h*.46,peak*Math.sqrt(alpha)*h*.44));
        ctx.fillStyle=!on?'#425061':peak*peak*alpha>1?'#ff8797':'#4adac9';
        ctx.fillRect(x,h/2-r,1,2*r)
     }
     if(fi||fo){
        ctx.beginPath();for(let i=0;i<=400;i++){const t=a+(b-a)*i/400;ctx.lineTo(rel(t)*w,h-6-(h-12)*amp(t))}
        ctx.strokeStyle='#fff0b6';ctx.lineWidth=3;ctx.stroke()
     }
     plot.style.setProperty('--left',rel(a)*100+'%');plot.style.setProperty('--right',rel(b)*100+'%');
     q('.boundIn').hidden=rel(a)<-1e-7||rel(a)>1.0000001;
     q('.boundOut').hidden=rel(b)<-1e-7||rel(b)>1.0000001;
     q('.boundIn').setAttribute('aria-valuenow',seconds(a));q('.boundOut').setAttribute('aria-valuenow',seconds(b));
     input('rIn',seconds(a));input('rOut',seconds(b));txt(q('#rLength'),'길이 '+((b-a)*dur).toFixed(3)+'s');
     for(const name of ['rFadeIn','rFadeOut'])for(const tail of ['','Num'])q('#'+name+tail).max=(b-a)*dur;
     for(const [id,v] of [['rPitch',pitch],['rVolume',+(gain*100).toFixed(3)],['rFadeIn',+fi.toFixed(4)],['rFadeOut',+fo.toFixed(4)]]){
        q('#'+id).value=v;input(id+'Num',v)
     }
     updateMarks();drawHead()
   }
   const fraction=e=>{const r=plot.getBoundingClientRect();return viewStart+span*clamp((e.clientX-r.left)/r.width,0,1)};
   function cursor(v){stop();head=clamp(v,a,b);if(!follow())drawHead()}
   function trim(which,v){
     stop();
     if(which==='in'){a=clamp(v,firstAllowed,b-min);head=a}
     else{b=clamp(v,a+min,1);head=b}
     fi=Math.min(fi,(b-a)*dur);fo=Math.min(fo,(b-a)*dur);
     if(!follow())paint()
   }
   function useKeys(el,read,move){
     el.onkeydown=e=>{
       if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.code)||busy)return;
       e.preventDefault();
       move(e.code==='Home'?0:e.code==='End'?1:read()+(e.code==='ArrowLeft'?-1:1)*(e.shiftKey?.001:.01)/dur)
     }
   }
   function place(i,where){
      stop();pick=i;
      const gap=Math.min(.002/dur,1e-4);
      const lo=(points[i-1]?.[1]||0)+gap,hi=(points[i+1]?.[1]||1)-gap;
      points[i][1]=clamp(where,lo,hi);head=clamp(points[i][1],a,b);paint()
   }
   function markers(){
     const wrap=q('.warpPoints');
     wrap.innerHTML=points.map((z,i)=>`<button class="rMark" role="slider" aria-label="타이밍 마커 ${i+1}" aria-valuemin="0" aria-valuemax="${dur}"><b>${i+1}</b></button>`).join('');
     $$('.rMark',wrap).forEach((el,i)=>{
        gesture(el,e=>{
          if(busy)return;
          const origin=points[i][1],startX=fraction(e);place(i,origin);
          return {move:v=>place(i,origin+fraction(v)-startX)}
        });
        el.onfocus=()=>{pick=i;updateMarks()};
        useKeys(el,()=>points[i][1],v=>{place(i,v);follow()})
     });
     paint()
   }
   gesture(q('.regionScrub'),e=>{
     if(busy)return;
     pick=-1;updateMarks();cursor(fraction(e));return {move:v=>cursor(fraction(v))}
   });
   useKeys(q('.regionScrub'),()=>head,cursor);
   for(const [bound,edge] of [['.boundIn','in'],['.boundOut','out']]){
      const el=q(bound),read=()=>edge==='in'?a:b;
      gesture(el,e=>{
        if(busy)return;
        const x=fraction(e),v=read();return {move:ev=>trim(edge,v+fraction(ev)-x)}
      });
      useKeys(el,read,v=>trim(edge,v))
   }
   for(const [id,action] of [['rIn',v=>trim('in',v)],['rOut',v=>trim('out',v)],['rPlayhead',cursor]]){
      q('#'+id).onchange=e=>{
        if(e.target.value!=='')action(+e.target.value/dur);
        e.target.value=seconds(id==='rIn'?a:id==='rOut'?b:head)
      }
   }
   q('#rInsert').onclick=()=>{
      if(q('#rInsert').disabled)return;
      stop();const origin=RegionAudio.mapping(points)(head,true);
      if(origin<=0||origin>=1)return;
      const pair=[origin,head];points.push(pair);points.sort((x,y)=>x[1]-y[1]);pick=points.indexOf(pair);markers()
   };
   q('#rRemove').onclick=()=>{if(pick>=0){stop();points.splice(pick,1);pick=-1;markers()}};
   q('#rFlat').onclick=()=>{stop();points=[];pick=-1;markers()};
   q('#rOriginal').onclick=()=>{stop();points=[];pitch=0;pick=-1;markers();hint()};
   q('#rUndo').onclick=()=>{stop();pitch=initial.pitch;gain=clip.amp;fi=clip.fi;fo=clip.fo;points=orient(T.copy(initial.points));pick=-1;a=start;b=last;head=a;viewStart=0;span=1;markers();hint()};
   for(const id of ['rPitch','rVolume','rFadeIn','rFadeOut']){
     const set=el=>{
        stop();let x=clamp(+el.value||0,+el.min,+el.max);
        if(id==='rPitch')pitch=Math.round(x*10)/10;
        if(id==='rVolume')gain=x/100;
        if(id==='rFadeIn')fi=x;if(id==='rFadeOut')fo=x;
        if(el.type==='number')el.value=id==='rPitch'?pitch:x;
        paint()
     };
     q('#'+id).oninput=e=>set(e.target);
     q('#'+id+'Num').onchange=e=>set(e.target)
   }
   function cleanup(){
     worker?.terminate();worker=null;if(workerURL)URL.revokeObjectURL(workerURL);workerURL='';
     busy=false;q('#rFields').disabled=false;q('progress').hidden=true
   }
   function process(action){
      if(busy||closed)return;
      stop();
      const fx=effect(),sig=keyOf(fx),dry=action==='dry';
      const after=pcm=>{
        cleanup();if(closed)return;
        const t=Math.max(0,clip.t+(a-start)*dur),len=(b-a)*dur;
        const temp={...clip,t,len,off:(clip.rev?1-b:a)*n/sr,amp:gain,fi,fo};
        try{
          if(action==='preview'||dry){
            const offset=(head>=b-1e-7?0:Math.max(0,(head-a)*dur));
            const audition={...temp,row:0,t:0,src:media.id};
            if(dry)Object.assign(audition,{amp:1,fi:0,fo:0});
            const project={volume,a:0,b:len,cycle:false,click:false,tracks:[{...track,auto:[],mute:false,solo:false}],clips:[audition]};
            key=T.uid();
            wake();msg({kind:'audition',media:{id:media.id,sr,pcm},project,offset,key});
            marked(q(dry?'#rDry':'#rHear'),true);
            note(dry?'원음 재생 중 · 리전 편집 효과 제외':'편집 구간 재생 중 · 트랙 자동화 제외');
          }else{
            let m=media;
            if(sig!==keyOf(initial)){
              m={...media,id:T.uid(),pcm};
              if(fx.pitch||fx.points.length){m.fx=fx;m.dry=base}
              else{delete m.fx;delete m.dry}
            }
            const split=action==='split'?t+(head-a)*dur:null;
            commit({...temp,src:m.id},m===media?null:m,split);
            dialog.close()
          }
        }catch(err){note(err.message||'구간을 확인하세요.')}
      };
      if(dry||RegionAudio.identity(fx))return after(base);
      if(sig===keyOf(initial))return after(media.pcm);
      if(cache?.sig===sig)return after(cache.pcm);
      try{
        busy=true;q('#rFields').disabled=true;q('progress').hidden=false;q('progress').value=0;
        note('음높이와 타이밍 처리 중…');cache=null;
        workerURL=blobURL(makeRegionAudio.toString()+'\n('+regionWorker.toString()+')()');
        worker=new Worker(workerURL);
        worker.onmessage=({data})=>{
           if(closed)return;
           if(data.error){cleanup();note(data.error);return}
           if(data.pct!=null){q('progress').value=data.pct;return}
           cache={sig,pcm:data.pcm};after(data.pcm)
        };
        worker.onerror=()=>{cleanup();note('음원을 처리하지 못했습니다. 메모리 여유를 확인하세요.')};
        worker.postMessage({pcm:base,sr,fx})
      }catch(err){cleanup();note(err.message)}
   }
   q('#rStop').onclick=()=>{stop();head=a;drawHead();hint()};
   for(const [id,action] of [['rDry','dry'],['rHear','preview'],['rSplit','split'],['rSave','apply']])q('#'+id).onclick=()=>process(action);
   dialog.addEventListener('close',()=>{
     closed=true;listener=null;stop();cleanup();cache=null;dialog.classList.remove('editingAudio');
     if(box.isConnected)box.remove()
   },{once:true});
   markers();hint()
 }
 return {open,receive}
})();
