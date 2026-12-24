'use strict';
function pianoEditor({project,selection,select,player,remember,change,save,toast,pressed,scrollToCell}){
  const $=s=>document.querySelector(s),t=local,p=()=>project().piano;
  const keys=$('#pianoKeys'),roll=$('#roll'),timeline=$('#timeline'),mix=$('#pianoMix');
  const label=t('Piano','Пианино'),letters='AWSEDFTGYHUJK';
  let rows=25,low=48,shown=-1,armed=false,lastStep=-1,drag=null;
  const held=new Map(),latched=new Set();
  const bar=()=>p().bars[shown],count=()=>p().bars.reduce((sum,b)=>sum+b.length,0);
  const limit=()=>toast(t('Limit: 128 bars, 128 notes per bar, 4096 notes total','Лимит: 128 тактов, 128 нот на такт, 4096 нот всего'));
  $('#pianoMode span').textContent=label;
  for(const node of [$('.guitars'),$('.controls').parentElement])node.setAttribute('aria-label',t('Instruments','Инструменты'));
  mix.innerHTML=`<div class="band">${[['chords',tr('Аккорды')],['bass',tr('Бас')],['melody',t('Melody','Мелодия')]].map(([k,v])=>`<button data-part="${k}">${v}</button>`).join('')}</div>
    <label class="switch"><input type="checkbox" id="sustain"><i></i>${t('Sustain','Сустейн')}</label>`;
  keys.innerHTML=`<div class="ivories"></div>`;
  roll.innerHTML=`<div class="p-tools">
    <div class="stepper"><button class="icon" id="pDown" title="${t('Octave down','Октава вниз')} (Z)">${icon('minus',16)}</button><strong></strong><button class="icon" id="pUp" title="${t('Octave up','Октава вверх')} (X)">${icon('plus',16)}</button></div>
    <label>${t('Length','Длина')}<select id="pLen">${[1,2,4,8,16].map(n=>`<option value="${n}" ${n===4?'selected':''}>${n===16?'1':'1/'+16/n}</option>`).join('')}</select></label>
    <label>${t('Velocity','Сила')}<input id="pVel" type="range" min="1" max="127" value="86"><output></output></label>
    <label>${t('Piano level','Громкость пианино')}<input type="range" id="pLevel" min="0" max="100"></label>
    <div class="spacer"></div>
    <button class="btn" id="pImport">${icon('chords',17)}${t('From chords','По аккордам')}</button>
    <button class="btn" id="pRec"><i></i>${t('Record','Запись')}</button>
    </div><div class="p-scroll"><div class="p-grid"><div class="ruler"></div><div class="p-rows"></div><div class="p-notes"></div><div id="pHead" hidden></div></div></div>
    <div class="p-foot"><span>${t('Click to add or remove • Drag for length • Alt + drag to move • Shift + click for velocity','Клик — добавить или убрать • Протяжка — длина • Alt + протяжка — перенос • Shift + клик — сила')}</span><div class="spacer"></div><button id="pFocus"></button><button id="pClear">${t('Clear bar','Очистить такт')}</button></div>`;
  for(const [id,symbol] of [['pLevel','volume'],['pVel','wave']]){
    const label=$('#'+id).parentElement;
    label.title=label.textContent.trim();
    label.insertAdjacentHTML('afterbegin',icon(symbol,15));
  }
  for(const id of ['pImport','pRec'])$('#'+id).title=$('#'+id).textContent.trim();
  const notes=$('.p-notes'),bed=$('.ivories');
  $('.ruler').innerHTML=Array.from({length:16},(_,i)=>`<span>${i%4?'·':1+i/4}</span>`).join('');
  const velocity=()=>+$('#pVel').value,length=()=>+$('#pLen').value;
  function slider(el){el.style.setProperty('--fill',el.value*100/el.max+'%')}
  $('#pVel').oninput=()=>{slider($('#pVel'));$('.p-tools output').textContent=velocity()};
  $('#pVel').oninput();
  $('#pLen').onchange=e=>e.target.blur();
  $('#pLevel').oninput=e=>{p().volume=+e.target.value;slider(e.target);save();player.sync()};
  function arm(value){armed=value;pressed($('#pRec'),value)}
  arm(false);
  $('#pRec').onclick=()=>{
    if(armed)return arm(false);
    if(!player.playing)player.start(false,selection()*16);
    arm(true);
  };
  $('#sustain').onchange=e=>{
    p().sustain=e.target.checked;e.target.blur();save();player.sync();releasePedal();
  };
  for(const b of mix.querySelectorAll('[data-part]'))b.onclick=()=>change(()=>p()[b.dataset.part]=!p()[b.dataset.part]);
  $('#pClear').onclick=()=>{const i=shown;change(()=>{select(i);p().bars[i]=[]})};
  $('#pImport').onclick=()=>{
    const bars=Music.pianoFromChords(project());
    if(!bars.length||bars.length>128)return limit();
    if(count()&&!confirm(t('Replace the piano part with the current guitar chords?','Заменить партию пианино текущими аккордами гитары?')))return;
    change(()=>{p().bars=bars;select(0);low=rows===13?60:48});
  };
  function setRange(n){
    reset();low=Math.max(21,Math.min(109-rows,n));drawKeys();drawNotes();warmKeys();
  }
  $('#pDown').onclick=()=>setRange(low===24?21:low-12);
  $('#pUp').onclick=()=>setRange(low===21?24:low+12);
  $('#pFocus').onclick=()=>{
    const n=bar().find(n=>n.pitch<low||n.pitch>low+rows-1);
    if(n)setRange(Math.floor(n.pitch/12)*12);
  };
  function warmKeys(){
    const probes=Array.from({length:rows},(_,i)=>[60,120].map(velocity=>({stroke:'P',pitch:low+i,velocity})));
    Sound.warm('piano',probes.flat()).catch(()=>{});
  }
  // Fit one full playable octave when two would make individual rows too small.
  new ResizeObserver(([entry])=>{
    const h=entry.contentRect.height;
    if(!h||roll.hidden)return;
    const next=h<215?13:25;
    if(rows===next)return;
    rows=next;
    gridSize();
    const first=bar()?.[0]?.pitch;
    const origin=first!=null&&(first<low||first>=low+rows)?12*Math.floor(first/12):low;
    setRange(origin);
    lastStep=-1;
  }).observe(notes);
  function gridSize(){
    roll.style.setProperty('--rows',rows);
    roll.classList.toggle('one-octave',rows===13);
  }
  function drawKeys(){
    const pitches=Array.from({length:rows},(_,i)=>low+i),black=n=>Music.names[n%12].includes('#');
    const whites=pitches.filter(n=>!black(n)).length;
    let pos=0;
    bed.innerHTML=pitches.map((n,i)=>{
      const dark=black(n),x=pos-(dark?.315:0),w=dark?.63:1;
      if(!dark)pos++;
      return `<button data-pk="${n}" aria-label="${Music.note(n)}" class="${dark?'ebony':'ivory'}" style="left:${100*x/whites}%;width:${100*w/whites}%">
        ${letters[i]?`<kbd>${letters[i]}</kbd>`:''}<span>${Music.note(n)}</span></button>`;
    }).join('');
    $('.p-tools strong').textContent=Music.note(low)+' – '+Music.note(low+rows-1);
    $('#pDown').disabled=low===21;$('#pUp').disabled=low===109-rows;
    $('.p-rows').innerHTML=pitches.reverse().map(n=>`<div class="p-row ${black(n)?'shade':''} ${n%12?'':'root'}"><button data-pk="${n}">${Music.note(n)}</button></div>`).join('');
  }
  function drawNotes(){
    let outside=0;
    notes.innerHTML=bar().map(({pitch,start,ticks,velocity},i)=>{
      if(pitch<low||pitch>low+rows-1){outside++;return ''}
      return `<b data-n="${i}" title="${Music.note(pitch)} · ${velocity}" style="top:${(low+rows-1-pitch)*100/rows}%;left:${start*6.25}%;width:${ticks*6.25}%;--v:${.45+velocity/230}">${Music.note(pitch)}</b>`;
    }).join('');
    $('#pFocus').hidden=!outside;
    $('#pFocus').textContent=outside+' '+t('outside range ↗','вне диапазона ↗');
    $('#pClear').disabled=!bar().length;
    $('#count').textContent=(shown+1)+' / '+p().bars.length+'  ·  '+bar().length+' ♩';
  }
  function bars(){
    timeline.className='drum-bars piano-bars';
    $('.seq-head h2').textContent=t('Piano sequence','Партия пианино');
    timeline.innerHTML=p().bars.map((b,i)=>`<div class="slot ${i===shown?'active':''}" data-i="${i}" draggable="true">
      <button class="main">${icon('grip',15)}${i+1}<svg width="48" height="22" viewBox="0 0 64 24">${b.map(n=>`<rect x="${4*n.start}" y="${21-(n.pitch%24)*.88}" width="${4*n.ticks-.5}" height="2" rx="1" fill="currentColor"/>`).join('')}</svg></button>
      <button class="delete icon" aria-label="${tr('Удалить')} ${i+1}">${icon('x',15)}</button></div>`).join('')+
      `<button class="add" data-clone>${icon('copy',16)}${t('Duplicate','Дублировать')}</button><button class="add">${icon('plus',16)}${t('Bar','Такт')}</button>`;
  }
  function click(e){
    const a=e.target.closest('.add'),slot=e.target.closest('.slot'),list=p().bars;
    if(a){
      const b=a.hasAttribute('data-clone')?structuredClone(bar()):[];
      if(list.length>=128||count()+b.length>4096)return limit();
      const i=shown+1;
      return change(()=>{list.splice(i,0,b);select(i)});
    }
    if(!slot)return;
    const i=+slot.dataset.i;
    if(e.target.closest('.delete'))return change(()=>{list.splice(i,1);if(!list.length)list.push([]);select(i)});
    select(i);player.seek(i*16);
  }
  function put(i,n){
    const b=p().bars[i];
    const hit=b.findIndex(m=>m.pitch===n.pitch&&m.start<=n.start&&m.start+m.ticks>n.start);
    if(hit<0&&(b.length>=128||count()>=4096))return limit();
    for(const m of b)if(m.pitch===n.pitch&&m.start>n.start)n.ticks=Math.min(n.ticks,m.start-n.start);
    remember();
    if(hit>=0)b.splice(hit,1);
    b.push(n);save();player.sync();drawNotes();bars();
  }
  function releasePedal(){
    for(const pitch of latched)Sound.live?.release('hand'+pitch,Sound.live.ctx.currentTime);
    latched.clear();
  }
  function up(id,force=false){
    const entry=held.get(id);if(!entry)return;
    const {pitch}=entry;held.delete(id);
    if([...held.values()].some(e=>e.pitch===pitch))return;
    bed.querySelector('[data-pk="'+pitch+'"]')?.classList.remove('held');
    if(!force&&p()?.sustain)latched.add(pitch);
    else Sound.live?.release('hand'+pitch,Sound.live.ctx.currentTime);
  }
  function reset(){
    for(const id of held.keys())up(id,true);
    releasePedal();drag=null;$('#pDraft')?.remove();
  }
  async function down(id,pitch,v,record=true){
    if(held.has(id))return;
    const entry={pitch};held.set(id,entry);latched.delete(pitch);
    bed.querySelector('[data-pk="'+pitch+'"]')?.classList.add('held');
    if(record&&armed&&player.playing){
      const tick=Math.round(player.tick),start=tick%16;
      put(Math.floor(tick/16)%p().bars.length,{pitch,start,ticks:Math.min(length(),16-start),velocity:v});
    }
    const event={pitch,velocity:v,level:p().volume,length:6,track:'hand',stroke:'P'};
    try{
      const rig=Sound.unlock(project());
      await Sound.warm('piano',[event]);
      if(held.get(id)===entry||latched.has(pitch))rig.play(event,rig.ctx.currentTime+.002,1);
    }catch(err){console.error(err);toast(t('Piano unavailable','Пианино недоступно'))}
  }
  function key(e){
    const c=e.code.slice(3),i=letters.indexOf(c);
    if(!e.code.startsWith('Key')||(i<0&&c!=='Z'&&c!=='X'))return false;
    e.preventDefault();
    if(!e.repeat){
      if(i>=0)down(c,low+i,e.shiftKey?122:velocity());
      else $(c==='Z'?'#pDown':'#pUp').click();
    }
    return true;
  }
  window.addEventListener('keyup',e=>{if(e.code.startsWith('Key'))up(e.code.slice(3))});
  window.addEventListener('blur',reset);
  for(const el of [bed,$('.p-rows')])el.onpointerdown=e=>{
    const button=e.target.closest('[data-pk]');if(!button||e.button!==0)return;
    e.preventDefault();down(e.pointerId,+button.dataset.pk,e.shiftKey?122:velocity());
  };
  const cell=x=>Math.max(0,Math.min(15,Math.floor((x-notes.getBoundingClientRect().left)*16/notes.clientWidth)));
  notes.oncontextmenu=e=>e.preventDefault();
  notes.onpointerdown=e=>{
    if(drag||e.button===1)return;
    e.preventDefault();
    const i=shown,index=e.target.dataset.n,n=bar()[index],start=cell(e.clientX);
    if(e.button===2||e.shiftKey&&n){
      if(n)change(()=>{select(i);if(e.button===2)p().bars[i].splice(index,1);else n.velocity=velocity()});
      return;
    }
    const pitch=n?.pitch??low+rows-1-Math.floor((e.clientY-notes.getBoundingClientRect().top)*rows/notes.clientHeight);
    if(pitch<low||pitch>low+rows-1)return;
    drag={i,pitch,index,start:n?.start??start,origin:start,id:e.pointerId,move:!!n&&e.altKey};
    notes.setPointerCapture(e.pointerId);
    down(e.pointerId,pitch,n?.velocity??velocity(),false);
  };
  notes.onpointermove=e=>{
    if(drag?.id!==e.pointerId)return;
    const {pitch,start}=drag;
    const end=cell(e.clientX);
    if(end===drag.origin&&!drag.moved&&!drag.move)return;
    drag.moved=true;
    const box=$('#pDraft')||notes.appendChild(document.createElement('b'));box.id='pDraft';
    if(drag.move){
      const ticks=p().bars[drag.i][drag.index]?.ticks||1;
      const row=Math.min(rows-1,Math.max(0,Math.floor((e.clientY-notes.getBoundingClientRect().top)*rows/notes.clientHeight)));
      drag.target={pitch:low+rows-1-row,start:Math.min(16-ticks,Math.max(0,end+start-drag.origin))};
      box.style.cssText=`top:${row*100/rows}%;left:${drag.target.start*6.25}%;width:${ticks*6.25}%`;
      return;
    }
    box.style.cssText=`top:${(low+rows-1-pitch)*100/rows}%;left:${start*6.25}%;width:${Math.max(1,end-start+1)*6.25}%`;
  };
  window.addEventListener('pointerup',e=>{
    up(e.pointerId);
    if(drag?.id!==e.pointerId)return;
    const {i,pitch,index,start,moved,move,target}=drag;drag=null;$('#pDraft')?.remove();
    const b=p().bars[i];
    if(!b)return;
    if(move){
      const n=b[index];
      if(!n||!target)return;
      if(b.some(m=>m!==n&&m.pitch===target.pitch&&m.start<target.start+n.ticks&&m.start+m.ticks>target.start))
        return toast(t('Notes on one key cannot overlap','Ноты одной клавиши не могут пересекаться'));
      remember();Object.assign(n,target);save();player.sync();drawNotes();bars();return;
    }
    if(!moved&&index!==undefined){
      remember();b.splice(index,1);save();player.sync();drawNotes();bars();return;
    }
    const ticks=moved?Math.max(1,cell(e.clientX)-start+1):Math.min(length(),16-start);
    put(i,{pitch,start,ticks,velocity:b[index]?.velocity??velocity()});
  });
  window.addEventListener('pointercancel',e=>{up(e.pointerId,true);if(drag?.id===e.pointerId){drag=null;$('#pDraft')?.remove()}});
  function display(t,score){
    const head=$('#pHead');head.hidden=!score;
    const i=score?Math.floor(t/16)%p().bars.length:selection();
    if(i!==shown){
      shown=i;drawNotes();bars();scrollToCell();lastStep=-1;
    }
    if(score)head.style.left=(t%16*6.25)+'%';
    const step=score?Math.floor(t%16):-1;
    if(step!==lastStep){
      lastStep=step;
      const pitches=bar().filter(n=>n.start<=step&&(p().sustain||n.start+n.ticks>step)).map(n=>n.pitch);
      for(const b of bed.children)b.classList.toggle('sounding',pitches.includes(+b.dataset.pk));
    }
  }
  function render(){
    shown=selection();lastStep=-1;
    $('#sustain').checked=p().sustain;
    $('#pLevel').value=p().volume;slider($('#pLevel'));
    $('#pImport').disabled=!project().sequence.length;
    for(const b of mix.querySelectorAll('[data-part]')){
      const k=b.dataset.part;
      b.disabled=!(k==='chords'?project().sequence.length:k==='bass'?project().bass?.melody.length:project().melody.length);
      pressed(b,!b.disabled&&p()[k]);
    }
    drawKeys();drawNotes();bars();
    warmKeys();
  }
  return {render,click,display,arm,key,reset};
}

