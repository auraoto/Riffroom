'use strict';
(async()=>{
  const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
  for(const node of $$('[data-icon]')) node.innerHTML=icon(node.dataset.icon,node.dataset.size||20);
  const {chords,names}=Music;
  const dialog=$('#dialog'),timeline=$('#timeline'),palette=$('#palette');
  const storage='riffroom.studio.1';
  function theme(dark) {
    document.documentElement.dataset.theme=dark?'dark':'light';
    document.querySelector('meta[name="theme-color"]').content=dark?'#151618':'#f6f6f3';
    const button=$('#theme');
    button.innerHTML=icon(dark?'sun':'moon',20);
    button.title=dark?tr('Включить светлую тему'):tr('Включить тёмную тему');
    pressed(button,dark);
    window.chrome?.webview?.postMessage(dark?'theme:dark':'theme:light');
  }
  theme(document.documentElement.dataset.theme==='dark');
  $('#theme').onclick=()=>{
    theme(document.documentElement.dataset.theme!=='dark');
    try{localStorage.setItem('riffroom.theme',document.documentElement.dataset.theme)}catch{}
  };
  let p=Music.defaultProject(),mode='chords',selected=0,octave=4,lastVolume=75;
  let tabString=5,tabIndex=0,shown={},toastTimer,drag=-1;
  let playIndex=-1,hitIndex=-1,wasPreview=false,cycleIndex=0;
  let loopEnabled=false;
  const history=[],future=[];
  $('#language').value=lang;
  $('#language').onchange=async e=>{
    try {
      await pending;
      if(saveFailed)throw Error();
      localStorage.setItem('riffroom.language',e.target.value);
      location.reload();
    }catch{e.target.value=lang;toast(local('Enable local storage to switch languages.','Разрешите локальное сохранение для смены языка.'))}
  };
  const isBass=()=>p.guitar==='bass', strings=()=>isBass()?p.bass.strings:6;
  const tuning=()=>Music.tunings[strings()],line=()=>isBass()?p.bass.melody:p.melody;
  const low=()=>tuning()[0],high=()=>tuning().at(-1)+22;
  const minOct=()=>Math.floor(low()/12)-1,maxOct=()=>Math.floor(high()/12)-1;
  function openMode(value){
    mode=value==='piano'&&p.piano?'piano':value==='drums'&&p.drums?'drums':['tabs','notes'].includes(value)?value:isBass()?'groove':value==='chords'||p.sequence.length?'chords':'notes';
    octave=isBass()?1:4;tabString=strings()-1;
  }
  const player=createPlayer(()=>p,()=>mode,display,status,toast);
  let library=null,pending=Promise.resolve(),saveFailed=false;
  const state=()=>({project:p,mode,loopEnabled});
  let legacy=null;
  try{
    legacy=JSON.parse(localStorage.getItem(storage));
    if(legacy){
      p=Music.parse(legacy.project);
      loopEnabled=legacy.loopEnabled===true;
      openMode(legacy.mode);
    }
  }catch{legacy=null}
  try{
    library=await openProjects(state(),window.riffroomExamples);
    p=library.start.project;loopEnabled=library.start.loopEnabled;
    openMode(library.start.mode);
    if(legacy)try{localStorage.removeItem(storage)}catch{}
  }catch(err){
    console.error(err);
    saveFailed=true;
    toast(local('Project library unavailable. Export your work as JSON.','Библиотека недоступна. Экспортируйте проект в JSON.'));
  }
  const list=()=>mode==='piano'?p.piano.bars:mode==='drums'?p.drums.bars:mode==='chords'?p.sequence:line();
  const ticks=()=>Number($('#duration').value);
  const maxItems=()=>mode==='chords'?256:1024;
  const span=s=>s.map((v,i)=>v>=0?i:-1).filter(v=>v>=0);
  const noteText=row=>span(row.frets).map(i=>Music.note(row.frets[i]+tuning()[i])).join(' + ')||tr('Пауза');
  const unit=t=>t===16?'1':'1/'+16/t;
  const timeStr=t=>[Math.floor(t/60),Math.floor(t%60)].map(n=>String(n).padStart(2,'0')).join(':');
  function totalTime() {
    const seconds=Music.score(p,mode).total*15/p.bpm;
    $('#total').textContent=timeStr(seconds?Math.max(1,Math.round(seconds)):0);
  }
  function form(n,words){
    if(lang==='en')return n+' '+words[n===1?0:1];
    return n+' '+words[n%100>10 && n%100<15?2:n%10===1?0:n%10>1&&n%10<5?1:2];
  }
  function toast(msg) {
    clearTimeout(toastTimer);
    const el=$('#toast');el.textContent=msg;el.hidden=false;
    toastTimer=setTimeout(()=>el.hidden=true,3200);
  }
  function save(){
    if(!library)return;
    const data=structuredClone(state());
    pending=pending.then(()=>library.save(data)).then(()=>{
      saveFailed=false;updateSaved();
    }).catch(err=>{
      console.error(err);
      if(!saveFailed)toast(local('Could not save. Export your project as JSON.','Не удалось сохранить. Экспортируйте проект в JSON.'));
      saveFailed=true;updateSaved();
    });
  }
  function snapshot() {return {project:structuredClone(p),mode,selected,tabString,tabIndex,octave}}
  function remember(){
    history.push(snapshot());if(history.length>80)history.shift();
    future.length=0;
    $('#undo').disabled=false;$('#redo').disabled=true;
  }
  function change(fn,scroll=true) {
    player.stop();remember();
    fn();
    if(isBass()&&mode!=='drums'&&mode!=='piano'){
      const n=Math.ceil(line().length/8);
      p.bass.roots=Array.from({length:n},(_,i)=>p.bass.roots[i]??28);
    }
    if(!p.sequence.length && p.bass)p.bass.backing=false;
    save();render(scroll);
  }
  function restore(from,to) {
    if(!from.length)return;
    player.stop();to.push(snapshot());
    ({project:p,mode,selected,tabString,tabIndex,octave}=from.pop());
    save();render(true);
  }
  function pressed(btn,state){btn.setAttribute('aria-pressed',String(state))}
  function toggle(btn) {
    const v=btn.getAttribute('aria-pressed')!=='true';
    pressed(btn,v);return v;
  }
  function fill(input,value) {
    input.value=value;
    input.style.setProperty('--fill',100*value/Number(input.max)+'%');
  }
  function neck(shape,reveal=true) {
    shown=shape||{};
    Neck.set(shown,$('#names').checked,p.guitar!=='acoustic',reveal,strings());
  }
  const firstKey=card=>card?.first??card;
  function currentShape() {
    return mode==='chords'?chords[firstKey(p.sequence[selected])]:line()[mode==='tabs'?tabIndex:selected];
  }
  function strokeLine(pattern){
    const splitAt=pattern.split && [...pattern.seq].findIndex((s,i)=>s!=='-' && i*16/pattern.seq.length>=pattern.split);
    return [...pattern.seq].map((s,i)=>{
      if(s==='-')return '';
      const image=s==='U'||s==='D'?icon('arrow'+s,20):s==='X'?'×':s==='B'?tr('Б'):s;
      return `<i class="stroke ${splitAt===i?'split':''}" data-hit="${i}">${image}</i>`;
    }).join('');
  }
  function diagram(key) {
    const {frets,base}=chords[key];
    let grid='',marks='';
    for(let i=0;i<6;i++) {
      const x=9+i*10,f=frets[i];
      grid+='M'+x+' 14v44';
      if(f>0) marks+=`<circle cx="${x}" cy="${19.5+(f-base)*11}" r="4.25" fill="currentColor"/>`;
      if(f===0) marks+=`<circle cx="${x}" cy="6" r="2.65" stroke="#82837e" stroke-width="1.25" fill="none"/>`;
      if(f<0) marks+=`<path d="M${x-2.5} 3.5l5 5m0-5-5 5" stroke="#82837e" stroke-width="1.25"/>`;
    }
    for(let i=0;i<=4;i++)grid+='M9 '+(14+i*11)+'h50';
    let top=base===1?'<path d="M8.5 14h51" stroke="#555751" stroke-width="2.3"/>':
      `<text x="0" y="23" fill="currentColor" font-size="9">${base}</text>`;
    return `<svg class="diagram" viewBox="0 0 68 62" aria-hidden="true"><path class="grid" stroke-width="1" d="${grid}"/>${top+marks}</svg>`;
  }

  function renderPalette() {
    if(mode==='groove')return bassUI.grid();
    if(mode==='chords') {
      palette.innerHTML=Music.common.map(key=>`<button data-chord="${key}" aria-label="${tr('Добавить')} ${key}" title="${tr('Добавить')} ${key}" class="chord ${key===firstKey(p.sequence[selected])?'active':''}">${key}${diagram(key)}</button>`).join('')+
        `<button class="chord more" id="more" title="${tr('Все аккорды')}">${icon('grid',22)}${tr('Ещё')}</button>`;
      return;
    }
    if(mode==='notes'){
      const keys=names.map((name,i)=>{
        const pitch=(octave+1)*12+i;
        const disabled=pitch<low()||pitch>high();
        return `<button class="key ${name.length===2?'sharp':''}" data-pitch="${pitch}" ${disabled?'disabled':''} title="${name+octave}">${Music.russian[i]}<small>${name+octave}</small></button>`;
      }).join('');
      palette.innerHTML=`<div class="octaves">${tr('Октава')}<div class="stepper">
        <button class="icon" data-oct="-1" aria-label="${tr('На октаву ниже')}" ${octave===minOct()?'disabled':''}>${icon('minus',16)}</button>${octave}
        <button class="icon" data-oct="1" aria-label="${tr('На октаву выше')}" ${octave===maxOct()?'disabled':''}>${icon('plus',16)}</button>
        </div></div><div class="note-keys">${keys}<button class="key rest" data-rest>${icon('pause',18)}${tr('Пауза')}</button></div>`;
      return;
    }
    palette.innerHTML=`<div class="tab-tools">
      <button class="btn" data-fret>${icon('pen',16)}${tr('Ввести лад')}</button>
      <button class="btn" data-rest>${icon('plus',16)}${tr('Пауза')}</button>
      <button class="btn" data-drop ${tabIndex>=line().length?'disabled':''}>${icon('x',16)}${tr('Удалить шаг')}</button>
      <span class="hint">${tr('Выберите ячейку и нажмите на гриф или введите лад от 0 до 22')}</span></div>`;
  }
  function renderTimeline() {
    const total=list().length;
    $('.seq-head h2').textContent=mode==='tabs'?tr('Табулатура'):tr('Последовательность');
    $('#count').textContent=mode==='chords'?form(Music.bars(p).length,[tr('такт'),tr('такта'),tr('тактов')]):form(total,[tr('шаг'),tr('шага'),tr('шагов')]);
    $('#clear').disabled=!total;
    $('#undo').disabled=!history.length;
    $('#redo').disabled=!future.length;
    timeline.className=mode;
    if(mode==='groove')return bassUI.timeline();
    if(mode==='tabs') {
      const count=Math.max(16,tabIndex+1,total+1);
      const row=(s,label)=>`<div class="tab-row ${s===6?'top':''}"><div class="tab-tag">${label}</div>`+
        Array.from({length:count},(_,i)=>{
          const item=line()[i],value=item?.frets[s]??-1,header=s===6;
          const text=header?(item?unit(item.ticks):i+1):value>=0?value:'';
          const title=header?tr('Длительность шага ')+(i+1):tr('Струна ')+(strings()-s)+tr(', шаг ')+(i+1)+(value>=0?tr(', лад ')+value:'');
          return `<button data-step="${i}" data-string="${s}" class="cell ${header?'label':''} ${i%4?'':'beat'} ${i===tabIndex?'column':''} ${s===tabString&&i===tabIndex?'selected':''} ${value>=0?'filled':''}" title="${title}" aria-label="${title}"><span>${text}</span></button>`;
        }).join('')+'</div>';
      timeline.innerHTML=row(6,tr('Длит.'))+[...tuning()].reverse().map((n,i)=>row(strings()-1-i,!isBass()&&!i?'e':names[n%12])).join('');
      return;
    }
    const addLabel=mode==='chords'?tr('Добавить аккорд'):tr('Добавить ноту');
    timeline.innerHTML=list().map((item,i)=>{
      const divided=mode==='chords'&&item.beat;
      const name=divided?item.first+' → '+item.second:mode==='chords'?item:noteText(item);
      const value=divided?`<span class="pair"><span>${item.first}</span><span>${item.second}</span></span>`:name;
      const detail=mode==='chords'?'':'<small>'+unit(item.ticks)+'</small>';
      const label=mode==='chords'?tr('Изменить аккорд'):tr('Изменить шаг');
      const hint=divided?tr('Изменить разделённый такт'):mode==='chords'?tr('Изменить или разделить аккорд'):label;
      return `<div class="slot ${i===selected?'active':''} ${divided?'divided':''}" draggable="true" data-i="${i}">
        <button class="main" title="${hint} ${tr('· перетащите для перемещения')}" aria-label="${label} ${i+1}, ${name}"><i>${icon('grip',21)}</i>${value}${detail}</button>
        <button class="delete icon" aria-label="${tr('Удалить')} ${name}" title="${tr('Удалить')}">${icon('x',18)}</button></div>`;
    }).join('')+`<button class="add" title="${addLabel}" aria-label="${addLabel}">${icon('plus',23)}${total?'':addLabel}</button>`;
  }
  function scrollToCell() {
    const el=timeline.querySelector(mode==='tabs'?'.column':'.slot.active');
    if(!el)return;
    const a=el.getBoundingClientRect(),b=timeline.getBoundingClientRect();
    if(a.right>b.right-2)timeline.scrollLeft+=a.right-b.right+36;
    else if(a.left<b.left+34)timeline.scrollLeft-=b.left-a.left+42;
  }
  function levels() {
    fill($('#drive'),p.drive);fill($('#volume'),p.volume);
    $('#percent').textContent=p.drive+'%';
    $('#volume').title=p.volume+'%';
    $('#mute').innerHTML=icon(p.volume?'volume':'mute',21);
    $('#mute').title=p.volume?tr('Выключить звук'):tr('Включить звук');
    $('#mute').setAttribute('aria-label',$('#mute').title);
    Sound.live?.update(p);
  }
  function render(scroll=false) {
    selected=Math.max(0,Math.min(selected,list().length-1));
    tabIndex=Math.min(tabIndex,1023);
    tabString=Math.min(tabString,strings()-1);
    octave=Math.min(maxOct(),Math.max(minOct(),octave));
    const drums=mode==='drums',keys=mode==='piano';
    document.body.classList.toggle('pianist',keys);
    for(const node of [$('#pianoKeys'),$('#pianoMix'),$('#roll')])node.hidden=!keys;
    pressed($('#pianoMode'),keys);
    pianoUI.reset();
    document.body.classList.toggle('drumming',drums);
    for(const node of [$('#pads'),$('#drumMix'),$('#drumEditor')])node.hidden=!drums;
    for(const node of [$('#neck'),$('.topline'),palette,$('#names').parentElement])node.hidden=drums||keys;
    $('#recordDrums').hidden=!drums;
    $('#drumToggle').hidden=drums||!p.drums;
    $('#withDrums').checked=!!p.drums?.enabled;
    pressed($('#drumMode'),drums);
    $('#bassSettings').hidden=drums||keys||!isBass();
    for(const btn of $$('[data-count]'))pressed(btn,+btn.dataset.count===strings());
    $('#bassBacking').checked=!!p.bass?.backing;
    $('[data-mode=groove]').hidden=!isBass();
    $('[data-mode=chords]').hidden=isBass();
    $('.bass-tools').hidden=mode!=='groove';
    $('#bassGenerate').hidden=mode!=='groove';
    $('.melody-tools .switch').hidden=isBass();
    $('#title span').textContent=p.title;
    document.title=p.title+' — Riffroom 1.2';
    for(const btn of $$('[data-guitar]')) pressed(btn,!drums&&!keys&&btn.dataset.guitar===p.guitar);
    $('.drive').hidden=drums||keys||p.guitar!=='electric';
    levels();
    for(const btn of $$('[data-mode]')) pressed(btn,btn.dataset.mode===mode);
    $('.rhythm').hidden=mode!=='chords';
    $('.melody-tools').hidden=mode==='chords'||mode==='groove';
    $('#backing').checked=p.backing;
    const pattern=Music.getPattern(p);
    $('#pattern span').textContent=pattern.name;
    $('#pattern').title=pattern.name;
    renderStrokes(pattern);
    $('#bpm').value=p.bpm;
    if(mode==='tabs' && line()[tabIndex])$('#duration').value=line()[tabIndex].ticks;
    totalTime();
    if(drums||keys){
      $('#undo').disabled=!history.length;$('#redo').disabled=!future.length;
      $('#clear').disabled=false;
      if(keys)pianoUI.render();else drumUI.render();if(scroll)scrollToCell();return;
    }
    renderPalette();
    renderTimeline();
    neck(currentShape());
    if(scroll) scrollToCell();
  }
  function renderStrokes(pattern) {
    $('#strokes').classList.toggle('long',pattern.seq.replaceAll('-','').length>8);
    $('#strokes').innerHTML=strokeLine(pattern);
    const directions=$$('#strokes .stroke').map(el=>{
      const s=pattern.seq[el.dataset.hit];
      const symbol=({D:'↓',U:'↑',X:'×',B:tr('Б')})[s]||s;
      return el.classList.contains('split')?'| '+symbol:symbol;
    }).join(' ');
    $('#strokes').setAttribute('role','img');
    $('#strokes').setAttribute('aria-label',directions);
    $('#strokes').title=directions+(pattern.split?tr(' · | — смена аккорда'):'');
  }
  function status(playing,preview) {
    if(!playing&&mode==='piano')pianoUI.arm(false);
    if(!playing&&mode==='drums')drumUI.arm(false);
    const pause=playing&&!preview;
    if(dialog.open && $('#divideChord')?.checked)$('#listen').innerHTML=icon(preview?'stop':'volume');
    $('#play').innerHTML=icon(pause?'pause':'play',24);
    $('#play').setAttribute('aria-label',pause?local('Pause','Пауза'):tr('Играть'));
    $('#play').title=(pause?local('Pause','Пауза'):tr('Играть'))+tr(' (пробел)');
    $('#preview').innerHTML=icon(preview?'stop':'play',14);
    $('#preview').title=preview?tr('Остановить бой'):tr('Прослушать выбранный такт');
  }
  function display(t,score,preview,cycle=0) {
    if(cycle!==cycleIndex) {hitIndex=-1;cycleIndex=cycle}
    if(!preview) {
      $('#time').textContent=timeStr(t*15/p.bpm);
      fill($('#seek'),score?.total?t*1000/score.total:0);
    }
    if(mode==='piano')return pianoUI.display(t,score);
    if(mode==='drums')return drumUI.display(t,score);
    if(!score){
      if(playIndex!==-1) {
        const last=timeline.querySelector('.slot.active');
        last?.style.removeProperty('--played');
        if(!wasPreview) renderTimeline();
        if(mode==='chords')renderStrokes(Music.getPattern(p));
        renderPalette();neck(currentShape());
      }
      $('#strokes .hit')?.classList.remove('hit');
      playIndex=hitIndex=-1;wasPreview=false;
      return;
    }
    const i=Math.max(0,score.offsets.findLastIndex(offset=>offset<=t));
    const item=score.main[i],relative=t-score.offsets[i];
    if(i!==playIndex || wasPreview!==preview) {
      playIndex=i;wasPreview=preview;hitIndex=-1;
      neck(item.key?chords[item.key]:item);
      if(item.pattern)renderStrokes(item.pattern);
      if(!preview) {
        if(mode==='tabs') {
          $$('.cell.column').forEach(el=>el.classList.remove('column'));
          $$('.cell[data-step="'+i+'"]').forEach(el=>el.classList.add('column'));
        } else {
          const prev=timeline.querySelector('.slot.active');
          prev?.classList.remove('active');prev?.style.removeProperty('--played');
          const index=mode==='groove'?Math.floor(i/8):item.slot??i;
          const slot=timeline.querySelector('[data-i="'+index+'"]');
          slot?.classList.add('active');
          if(item.part!=null)slot.dataset.part=item.part;
          if(mode==='groove')bassUI.pulse(i);
          if(item.key) $$('[data-chord]').forEach(el=>el.classList.toggle('active',el.dataset.chord===item.key));
        }
        scrollToCell();
      }
    }
    if(!preview&&mode!=='tabs'){
      const first=mode==='groove'?i-i%8:i;
      const start=score.offsets[first],end=mode==='groove'?score.offsets[first+8]??score.total:start+item.ticks;
      const progress=item.part!=null?(item.barOffset+relative)/16:(t-start)/(end-start);
      timeline.querySelector('.slot.active')?.style.setProperty('--played',100*progress+'%');
    }
    const hit=item.hits?.findLast(h=>h.t<=relative);
    const idx=hit?.index??(item.hits?-1:0);
    if(idx===-1) $('#strokes .hit')?.classList.remove('hit');
    if(hitIndex!==idx){
      hitIndex=idx;
      $('#strokes .hit')?.classList.remove('hit');
      if(hit) $('#strokes [data-hit="'+idx+'"]')?.classList.add('hit');
      const s=span(item.frets),stroke=hit?.stroke;
      if(stroke==='B')Neck.flash(s.slice(0,1));
      else if(Number(stroke))Neck.flash([s.at(-Number(stroke))]);
      else Neck.flash(stroke==='U'?s.slice(-4):s);
    }
  }

  function modal(title,content) {
    dialog.innerHTML=`<div class="dialog-title"><h2>${title}</h2><button class="icon close" aria-label="${tr('Закрыть')}">${icon('x')}</button></div>`+content;
    dialog.querySelector('.close').onclick=()=>dialog.close();
    if(!dialog.open)dialog.showModal();
  }
  dialog.addEventListener('click',e=>{
    if(e.target!==dialog)return;
    const rect=dialog.getBoundingClientRect();
    if(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom)dialog.close();
  });
  const actions=(primary,extra='')=>`<div class="dialog-actions">${extra}<button class="btn dark" id="confirm">${primary}</button></div>`;
  function moveActions(i) {
    if(i===null)return '';
    return `<button data-shift="-1" class="btn" aria-label="${tr('Переместить влево')}" ${i?'':'disabled'}>${icon('left',16)}</button><button data-shift="1" class="btn" aria-label="${tr('Переместить вправо')}" ${i===list().length-1?'disabled':''}>${icon('right',16)}</button>`;
  }
  function bindMove(i) {
    for(const btn of $$('[data-shift]'))btn.onclick=()=>{dialog.close();move(i,i+Number(btn.dataset.shift))};
  }
  function pickChord(i=null) {
    player.stop();
    const card=p.sequence[i],first=firstKey(card)||'Am';
    const keys=[first,card?.second||firstKey(p.sequence[i===null?0:i+1])||(first==='Am'?'F':'Am')];
    let part=card?.beat?1:0;
    const available=[...Object.values(Music.patterns),...Object.values(p.customPatterns)].filter(b=>b.split);
    const initial=card?.beat||(Music.getPattern(p).split?Music.getPattern(p):
      p.pattern==='eight'?Music.patterns.split:Music.patterns.splitSix);
    let beatIndex=available.findIndex(b=>b.name===initial.name && b.seq===initial.seq && b.split===initial.split);
    if(beatIndex<0){
      const builtIn=available.findIndex(b=>b.seq===initial.seq && b.split===initial.split &&
        ['Делённая шестёрка','Делённая восьмёрка','Split six-stroke','Split eight-stroke'].includes(initial.name));
      beatIndex=builtIn<0?available.push(initial)-1:builtIn;
    }
    modal(i===null?tr('Добавить аккорд'):tr('Изменить аккорд'),
      `<section class="card-editor">
        <label class="switch split-option"><input id="divideChord" type="checkbox"><i></i>${tr('Разделить аккорд')}<small>${tr('Только этот такт')}</small></label>
        <div class="card-beat" hidden>
          <select id="cardPattern" aria-label="${tr('Бой для этого такта')}"></select><span class="arrows"></span>
        </div>
        <div class="choice-diagram"></div>
        <div class="choices roots"></div><div class="choices types"></div>
      </section>`+
      actions(i===null?tr('Добавить'):tr('Сохранить'),moveActions(i)+'<button class="btn" id="listen">'+icon('volume')+'</button>'));
    const split=$('#divideChord'),choice=$('#cardPattern'),hear=$('#listen');
    split.checked=!!card?.beat;
    available.forEach((b,j)=>choice.add(new Option(b.name,j)));
    choice.value=beatIndex;
    const draft=()=>split.checked?{first:keys[0],second:keys[1],beat:{...available[+choice.value]}}:keys[0];
    const listen=()=>player.audition(chords[keys[part]].frets,true);
    function options() {
      const current=keys[part],root=current.slice(0,current[1]==='#'?2:1),suffix=current.slice(root.length);
      $('.card-beat').hidden=!split.checked;
      $('.card-beat .arrows').innerHTML=strokeLine(available[+choice.value]);
      hear.title=split.checked?tr('Прослушать этот такт'):tr('Сыграть аккорд');
      hear.setAttribute('aria-label',hear.title);
      const diagrams=$('.choice-diagram');
      diagrams.innerHTML=split.checked?keys.map((key,j)=>
        `<button data-part="${j}" aria-pressed="${j===part}">${diagram(key)}<span><small>${j?tr('Второй'):tr('Первый')}</small>${key}</span></button>`).join(''):
        diagram(current)+current;
      for(const btn of $$('.choice-diagram button'))btn.onclick=()=>{
        part=+btn.dataset.part;options();listen();
      };
      $('.roots').innerHTML=names.map(n=>`<button class="${n===root?'chosen':''}">${n}</button>`).join('');
      $('.types').innerHTML=Music.types.map(n=>`<button data-suffix="${n}" class="${n===suffix?'chosen':''}">${n||tr('Мажор')}</button>`).join('');
      for(const btn of $$('.choices button')) btn.onclick=()=>{
        keys[part]=btn.dataset.suffix===undefined?btn.textContent+suffix:root+btn.dataset.suffix;
        options();listen();
      };
    }
    split.onchange=()=>{player.stop();part=split.checked?1:0;options()};
    choice.onchange=()=>{player.stop();options()};
    options();bindMove(i);
    hear.onclick=()=>{
      if(!split.checked)return listen();
      if(player.preview)player.stop();else player.start([draft()]);
    };
    dialog.addEventListener('close',()=>{if(player.preview)player.stop()},{once:true});
    if(i!==null)listen();
    $('#confirm').onclick=()=>{dialog.close();insert(draft(),i)};
  }
  function pickNote(i=null) {
    player.stop();
    let item=line()[i]||{ticks:ticks(),frets:Music.fretsFor(isBass()?28:60,strings())};
    const pitches=span(item.frets).map(s=>item.frets[s]+tuning()[s]);
    modal(i===null?tr('Добавить ноту'):tr('Изменить шаг'),
      `<p>${tr('Нота и октава')}</p><select id="noteChoice" aria-label="${tr('Нота')}">
      ${pitches.length>1?'<option value="same">'+noteText(item)+'</option>':''}
      <option value="rest">${tr('Пауза')}</option>${Array.from({length:high()-low()+1},(_,j)=>j+low()).map(n=>`<option value="${n}" ${pitches.length===1&&pitches[0]===n?'selected':''}>${Music.russian[n%12]} · ${Music.note(n)}</option>`).join('')}</select>
      <p>${tr('Длительность')}</p><select id="noteLen" aria-label="${tr('Новая длительность')}">${$('#duration').innerHTML}</select>
      ${pitches.length>1?`<p>${tr('Отдельные струны можно изменить во вкладке «Табы».')}</p>`:''}`+actions(i===null?tr('Добавить'):tr('Применить'),moveActions(i)));
    bindMove(i);
    $('#noteLen').value=item.ticks;
    const choice=()=>{
      const v=$('#noteChoice').value;
      if(v==='same'||pitches.length===1&&Number(v)===pitches[0])return item.frets;
      return v==='rest'?Music.silence(strings()):Music.fretsFor(+v,strings());
    };
    $('#noteChoice').onchange=()=>player.audition(choice());
    $('#confirm').onclick=()=>{
      const data={frets:choice(),ticks:+$('#noteLen').value};
      dialog.close();insert(data,i);
    };
  }
  function insert(value,i=null) {
    if(i===null && list().length>=maxItems())return toast(tr('Достигнут предел длины дорожки'));
    change(()=>{
      if(i===null){list().push(value);selected=list().length-1}
      else {list()[i]=value;selected=i}
      if(mode!=='chords')tabIndex=selected;
    });
    const frets=mode==='chords'?chords[firstKey(value)].frets:value.frets;
    Neck.flash(span(frets));player.audition(frets,mode==='chords');
  }
  function remove(i) {
    if(i<0||i>=list().length)return;
    change(()=>{
      list().splice(i,1);
      selected=Math.max(0,Math.min(list().length-1,i));
      if(mode!=='chords')tabIndex=Math.max(0,Math.min(i,line().length));
    });
  }
  function move(from,to) {
    if(from<0||from>=list().length||from===to||to<0||to>=list().length)return;
    change(()=>{list().splice(to,0,list().splice(from,1)[0]);selected=to});
  }

  function setTab(s,f,advance=false) {
    if(tabIndex>=1024)return toast(tr('Достигнут предел длины дорожки'));
    const before=tabIndex;
    change(()=>{
      while(line().length<=before)line().push({frets:Music.silence(strings()),ticks:ticks()});
      line()[before].frets[s]=f;
      selected=before;tabString=s;
      if(advance && tabIndex<1023)tabIndex++;
    });
    if(f>=0) {
      const row=Music.silence(strings());row[s]=f;
      neck(line()[before]);
      Neck.flash([s]);player.audition(row);
    }
  }
  function fretDialog() {
    numberEntry=null;
    const f=line()[tabIndex]?.frets[tabString]??-1;
    modal(tr('Струна ')+(strings()-tabString)+tr(' · шаг ')+(tabIndex+1),
      `<p>${tr('Выберите лад или введите его с клавиатуры. Ноль означает открытую струну.')}</p><div class="choices frets">`+
      Array.from({length:23},(_,i)=>`<button data-num="${i}" class="${i===f?'chosen':''}">${i}</button>`).join('')+
      `<button data-num="-1">${tr('Стереть')}</button></div>`);
    for(const btn of $$('[data-num]'))btn.onclick=()=>{dialog.close();setTab(tabString,+btn.dataset.num)};
  }
  function focusTab(i,s) {
    numberEntry=null;
    player.stop();
    tabIndex=Math.max(0,Math.min(1023,i));
    tabString=Math.max(0,Math.min(strings()-1,s));
    selected=tabIndex;
    const row=line()[tabIndex];
    if(row)$('#duration').value=row.ticks;
    render(true);
  }
  function handleNeck(s,f) {
    const row=Music.silence(strings());row[s]=f;
    if(mode==='notes')insert({frets:row,ticks:ticks()});
    else if(mode==='tabs')setTab(s,f,true);
    else player.audition(row,false,true);
  }
  const bassUI=createBassEditor({project:()=>p,selection:()=>selected,select:i=>{selected=tabIndex=i},
    change,render,player,toast,modal,actions,form,changeBass:converted=>change(()=>{
      tabString=Math.max(0,tabString+converted.strings-strings());
      p.bass=converted;
    })});
  palette.onclick=e=>{
    if(mode==='groove')return bassUI.editGrid(e);
    const btn=e.target.closest('button');
    if(!btn)return;
    const d=btn.dataset;
    if(d.chord)insert(d.chord);
    if(btn.id==='more')pickChord();
    if(d.oct){octave+=Number(d.oct);renderPalette()}
    if(d.pitch)insert({frets:Music.fretsFor(+d.pitch,strings()),ticks:ticks()});
    if(d.rest!==undefined)insert({frets:Music.silence(strings()),ticks:ticks()});
    if(d.fret!==undefined)fretDialog();
    if(d.drop!==undefined)remove(tabIndex);
  };
  timeline.onclick=e=>{
    if(mode==='piano')return pianoUI.click(e);
    if(mode==='drums')return drumUI.click(e);
    if(mode==='groove')return bassUI.editTimeline(e);
    if(e.target.closest('.add'))return mode==='chords'?pickChord():pickNote();
    const slot=e.target.closest('.slot');
    if(slot) {
      const i=+slot.dataset.i;
      if(e.target.closest('.delete'))remove(i);
      else if(mode==='chords')pickChord(i);
      else pickNote(i);
    }
    const cell=e.target.closest('.cell');
    if(cell) {
      const i=+cell.dataset.step,s=+cell.dataset.string;
      if(s===6 && line()[i])return pickNote(i);
      if(s===tabString && i===tabIndex)return fretDialog();
      focusTab(i,s===6?tabString:s);
      if(line()[i]?.frets[s]>=0)player.audition(line()[i].frets);
    }
  };
  timeline.ondragstart=e=>{
    const slot=e.target.closest('.slot');if(!slot)return;
    drag=+slot.dataset.i;e.dataTransfer.setData('text/plain',String(drag));
    e.dataTransfer.effectAllowed='move';
  };
  timeline.ondragover=e=>{
    const slot=e.target.closest('.slot');if(!slot||drag<0)return;
    e.preventDefault();slot.classList.add('over');
  };
  timeline.ondragleave=e=>e.target.closest('.slot')?.classList.remove('over');
  timeline.ondrop=e=>{
    e.preventDefault();
    const slot=e.target.closest('.slot');
    if(slot && drag>=0)move(drag,+slot.dataset.i);
    drag=-1;
  };
  timeline.ondragend=()=>{drag=-1;$$('.over').forEach(el=>el.classList.remove('over'))};

  function previewChords(split) {
    if(!p.sequence.length)return split?['Am','F']:['Am'];
    const bar=Music.bars(p,{split}).findLast(b=>b.slot<=selected);
    return bar.keys.slice(0,split?2:1);
  }
  const beatUI=createPatternUI({project:()=>p,modal,commit:change,stop:player.stop,previewChords,strokeLine});
  $('#pattern').onclick=beatUI.showLibrary;
  $('#newBeat').onclick=()=>beatUI.edit();
  $('#preview').onclick=()=>{
    if(player.preview)return player.stop();
    const card=p.sequence[selected];
    player.start(card?.beat?[card]:previewChords(Music.getPattern(p).split));
  };
  for(const btn of $$('[data-mode]'))btn.onclick=()=>{
    const next=btn.dataset.mode;
    if(mode===next)return;
    player.stop();
    if(mode==='chords'||next==='chords') {selected=0;tabIndex=0}
    else if(next==='tabs') tabIndex=selected;
    else selected=Math.max(0,Math.min(line().length-1,tabIndex));
    mode=next;
    palette.scrollLeft=0;timeline.scrollLeft=0;
    save();render(true);
  };
  const pianoUI=pianoEditor({project:()=>p,selection:()=>selected,select:i=>selected=i,
    player,remember,change,save,toast,pressed,scrollToCell});
  $('#pianoMode').onclick=()=>{
    if(mode==='piano')return;
    player.stop();p.piano??=Music.newPiano();
    mode='piano';selected=0;timeline.scrollLeft=0;
    save();render();
  };
  const drumUI=drumEditor({project:()=>p,selection:()=>selected,select:i=>selected=i,
    player,remember,change,save,toast,fill,pressed,scrollToCell});
  $('#drumMode').onclick=()=>{
    if(mode==='drums')return;
    player.stop();
    p.drums??=Drums.create();
    mode='drums';selected=0;timeline.scrollLeft=0;
    save();render();
  };
  $('#withDrums').onchange=e=>change(()=>p.drums.enabled=e.target.checked,false);
  for(const btn of $$('[data-guitar]'))btn.onclick=()=>{
    if(mode==='drums'||mode==='piano'){
      player.stop();selected=tabIndex=0;
      openMode(isBass()?'groove':'chords');
      if(p.guitar===btn.dataset.guitar){save();render(true);return}
    }
    if(p.guitar===btn.dataset.guitar)return;
    const next=btn.dataset.guitar;
    if(isBass()||next==='bass'){
      player.stop();
      if(next==='bass'){
        p.bass??=Music.newBass();
        p.bass.guitar=p.guitar;
      }
      p.guitar=next;selected=tabIndex=0;
      openMode(isBass()?'groove':'chords');
      palette.scrollLeft=timeline.scrollLeft=0;
    }else p.guitar=next;
    Sound.live?.stop();
    player.refresh();
    save();render();
    Sound.warm(p.guitar,isBass()?line().slice(0,8):[chords.Am]).catch(()=>{});
  };
  $('#backing').onchange=e=>{
    if(!p.sequence.length&&e.target.checked) {
      e.target.checked=false;return toast(tr('Сначала добавьте аккорды во вкладке «Аккорды»'));
    }
    p.backing=e.target.checked;save();player.refresh();
  };
  $('#duration').onchange=()=>{
    if(mode==='tabs' && line()[tabIndex])change(()=>line()[tabIndex].ticks=ticks());
  };
  $('#undo').onclick=()=>restore(history,future);
  $('#redo').onclick=()=>restore(future,history);
  $('#clear').onclick=()=>change(()=>{
    if(mode==='piano')p.piano.bars=[[]];else if(mode==='drums')p.drums.bars=[Drums.empty()];else list().length=0;
    tabIndex=selected=0;if(mode==='chords')p.backing=false;
  });
  $('#names').onchange=()=>neck(shown,false);
  for(const id of ['drive','volume'])$('#'+id).oninput=e=>{p[id]=+e.target.value;levels();save()};
  $('#mute').onclick=()=>{
    if(p.volume){lastVolume=p.volume;p.volume=0}else p.volume=lastVolume;
    levels();save();
  };
  $('#play').onclick=player.toggle;
  $('#stop').onclick=player.stop;
  $('#prev').onclick=()=>player.playing&&!player.preview?player.seek(0):player.stop();
  function setRepeat(value) {
    loopEnabled=value;
    player.setLoop(value);
    pressed($('#loop'),value);
    $('#loop').title=value?tr('Отключить повтор (L)'):tr('Повторять по кругу (L)');
  }
  setRepeat(loopEnabled);
  $('#loop').onclick=()=>{setRepeat(!loopEnabled);save()};
  $('#metro').onclick=e=>player.setClick(toggle(e.currentTarget));
  $('#seek').oninput=e=>{
    const score=Music.score(p,mode);
    if(score.total)player.seek(Math.min(score.total-.01,score.total*(+e.target.value)/1000));
    else fill(e.target,0);
  };
  function tempo(n){
    p.bpm=Math.max(40,Math.min(240,Math.round(n)||96));
    $('#bpm').value=p.bpm;
    totalTime();
    save();player.refresh();
  }
  $('#slower').onclick=()=>tempo(p.bpm-1);
  $('#faster').onclick=()=>tempo(p.bpm+1);
  $('#bpm').onchange=e=>tempo(+e.target.value);
  $('#bpm').onkeydown=e=>{if(e.key==='Enter')e.target.blur()};

  $('#title').onclick=()=>{
    modal(tr('Название трека'),`<form><input type="text" maxlength="60" required aria-label="${tr('Название трека')}">`+actions(tr('Сохранить'))+'</form>');
    const input=dialog.querySelector('input');
    input.value=p.title;input.select();
    dialog.querySelector('form').onsubmit=e=>{
      e.preventDefault();
      if(!input.value.trim())return;
      dialog.close();change(()=>{p.title=input.value.trim();p.untitled=false},false);
    };
  };
  const projectLabel=local('Projects','Проекты'),deleteLabel=local('Delete current project','Удалить текущий проект');
  $('#open span').textContent=projectLabel;
  for(const [id,title] of [['open',projectLabel],['deleteProject',deleteLabel]]){
    const button=$('#'+id);button.title=title;button.setAttribute('aria-label',title);
  }
  function updateSaved(){
    $('#saved').hidden=saveFailed||!library?.current;
    $('#deleteProject').disabled=!library?.current;
  }
  updateSaved();
  const projectName=item=>item.untitled?tr('Мой трек'):item.title;
  const blank=()=>({...Music.defaultProject(),sequence:[],customPatterns:p.customPatterns});
  function activate(data){
    player.stop();
    p=data.project;selected=tabIndex=0;
    openMode(data.mode);
    setRepeat(data.loopEnabled===true);
    history.length=future.length=0;
    timeline.scrollLeft=palette.scrollLeft=0;
    saveFailed=false;updateSaved();render(true);
  }
  function projectError(text){
    modal(local('Project library','Библиотека проектов'),'<p role="alert"></p>');
    dialog.querySelector('p').textContent=text;
  }
  let changingProject=false;
  async function manage(fn){
    if(changingProject)return;
    changingProject=true;
    player.stop();
    document.querySelector('main').inert=document.querySelector('header').inert=true;
    try{
      await pending;
      if(!library||saveFailed){
        projectError(local('Saving is unavailable. Export the current project as JSON before reloading.','Сохранение недоступно. Перед перезагрузкой экспортируйте текущий проект в JSON.'));
        return;
      }
      await fn();
    }catch(err){
      console.error(err);
      projectError(local('Could not update the library. Check free space and whether the project is open in another window.','Не удалось обновить библиотеку. Проверьте свободное место и не открыт ли проект в другом окне.'));
    }finally{
      changingProject=false;
      document.querySelector('main').inert=document.querySelector('header').inert=false;
    }
  }
  function nameProject(copy=false){
    modal(copy?local('Duplicate project','Копия проекта'):local('New project','Новый проект'),
      '<form><input type="text" maxlength="60" required>'+actions(copy?local('Save copy','Сохранить копию'):local('Create','Создать'),
        '<button type="button" class="btn back">'+local('Cancel','Отмена')+'</button>')+'</form>');
    const input=dialog.querySelector('input');
    input.setAttribute('aria-label',tr('Название трека'));
    input.value=copy?p.title.slice(0,51)+local(' — copy',' — копия'):tr('Мой трек');
    input.select();
    dialog.querySelector('.back').onclick=showProjects;
    dialog.querySelector('form').onsubmit=e=>{
      e.preventDefault();
      const title=input.value.trim();
      if(!title)return input.focus();
      manage(async()=>{
        const project=copy?structuredClone(p):blank();
        project.title=title;project.untitled=false;
        const data={project,mode:copy?mode:'chords',loopEnabled:copy&&loopEnabled};
        await library.create(data);activate(data);dialog.close();
      });
    };
  }
  function confirmDelete(item,fromList){
    modal(local('Delete project?','Удалить проект?'),
      '<p class="delete-warning"><b></b> '+local('will be deleted from this device. This cannot be undone. Exported files will stay intact.','будет удалён из библиотеки на этом устройстве. Отменить удаление нельзя. Экспортированные файлы сохранятся.')+'</p>'+
      actions(tr('Удалить'),'<button id="cancelDelete" class="btn">'+local('Cancel','Отмена')+'</button>'));
    dialog.querySelector('b').textContent='«'+projectName(item)+'»';
    $('#cancelDelete').onclick=()=>fromList?showProjects():dialog.close();
    $('#confirm').onclick=()=>manage(async()=>{
      const active=library.current?.id===item.id;
      await library.remove(item);
      if(active)activate({project:blank(),mode:'chords'});
      await drawProjects();
    });
  }
  async function drawProjects(){
    const items=await library.list();
    const current=library.current?.id;
    items.sort((a,b)=>Number(b.id===current)-Number(a.id===current));
    const date=new Intl.DateTimeFormat(lang==='ru'?'ru-RU':'en-GB',{dateStyle:'medium',timeStyle:'short'});
    modal(projectLabel,`<div id="projectLibrary">
      <div class="project-actions">
        <button class="btn dark" id="newProject">${icon('plus',17)}${local('New project','Новый проект')}</button>
        <button class="btn" id="copyProject" ${current?'':'disabled'}>${icon('copy',16)}${local('Duplicate','Создать копию')}</button>
        <button class="btn" id="importProject">${icon('file',16)}${local('Import JSON','Импорт JSON')}</button>
      </div>
      <input type="text" id="projectSearch" placeholder="${local('Search by name','Поиск по названию')}" aria-label="${local('Search projects','Поиск проектов')}">
      <div id="projectRows"></div><p id="noProjects" hidden></p>
      <small>${local('On this device','На этом устройстве')} · ${items.length}</small></div>`);
    $('#newProject').onclick=()=>nameProject();
    $('#copyProject').onclick=()=>nameProject(true);
    $('#importProject').onclick=()=>$('#file').click();
    const list=$('#projectRows');
    for(const item of items){
      const active=current===item.id;
      const row=document.createElement('div');
      row.className='project-row';
      const instrument=['drums','piano'].includes(item.mode)?item.mode:item.guitar;
      row.innerHTML=`<button class="project-entry" aria-current="${active}">
        <i>${icon(instrument,22)}</i><span><b></b><small></small></span>
        ${active?`<em>${local('Current','Текущий')}</em>`:icon('right',16)}</button>
        <button class="icon delete-entry">${icon('trash',17)}</button>`;
      row.querySelector('b').textContent=projectName(item);
      row.querySelector('small').textContent=item.bpm+' BPM · '+date.format(item.modified);
      row.querySelector('.project-entry').onclick=()=>manage(async()=>{
        if(!active)activate(await library.load(item.id));
        dialog.close();
      });
      const remove=row.querySelector('.delete-entry');
      remove.title=tr('Удалить')+' · '+projectName(item);
      remove.setAttribute('aria-label',remove.title);
      remove.onclick=()=>confirmDelete(item,true);
      list.append(row);
    }
    const search=$('#projectSearch');
    search.hidden=!items.length;
    search.oninput=()=>{
      const q=search.value.trim().toLowerCase();
      for(const row of list.children)row.hidden=!row.querySelector('b').textContent.toLowerCase().includes(q);
      $('#noProjects').hidden=!!list.querySelector('.project-row:not([hidden])');
      $('#noProjects').textContent=items.length?local('No matches','Ничего не найдено'):local('No projects yet. Create one or import JSON.','Пока нет проектов. Создайте новый или импортируйте JSON.');
    };
    search.oninput();
  }
  function showProjects(){return manage(drawProjects)}
  $('#open').onclick=showProjects;
  $('#deleteProject').onclick=()=>manage(()=>confirmDelete(library.current,false));
  $('#file').onchange=e=>{
    const files=[...e.target.files];e.target.value='';
    if(!files.length)return;
    manage(async()=>{
      const batch=[];
      let patterns=p.customPatterns;
      for(const f of files){
        try{
          if(f.size>3000000)throw Error();
          const raw=JSON.parse(await f.text());
          const project=Music.mergeLibrary(Music.parse(raw),patterns);
          patterns=project.customPatterns;
          batch.push({project,mode:raw.mode,loopEnabled:raw.loopEnabled===true});
        }catch{return projectError(f.name+' — '+tr('Не удалось открыть файл. Выберите проект Riffroom в формате JSON.'))}
      }
      await library.create(...batch);
      activate(batch.at(-1));
      if(batch.length>1)await drawProjects();
      else {dialog.close();toast(tr('Проект открыт'))}
    });
  };
  function download(blob,name,ext){
    const link=document.createElement('a');
    link.download=name.replace(/[\\/:*?"<>|]/g,'_')+'.'+ext;
    link.href=URL.createObjectURL(blob);
    document.body.append(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(link.href),30000);
  }
  $('#export').onclick=()=>{
    const score=Music.score(p,mode);
    const mix=mode==='piano'?p.piano:p.drums;
    const parts=['drums','piano'].includes(mode)?[(mode==='drums'||p.drums?.enabled)&&local('drums','ударные'),
      (mode==='piano'||mix.piano&&p.piano?.bars.some(b=>b.length))&&local('piano','пианино'),
      mix.chords&&p.sequence.length&&tr('Аккорды'),mix.bass&&p.bass?.melody.length&&tr('Бас'),mix.melody&&p.melody.length&&tr('мелодия')].filter(Boolean).join(' + '):null;
    modal(tr('Экспорт'),'<div class="menu"><button id="json">'+icon('file')+`${tr('Проект Riffroom (.json)')}</button><button id="wav" `+(!score.total?'disabled':'')+'>'+icon('wave')+`${tr('Запись трека (.wav)')}</button><button id="midi" `+(!score.total?'disabled':'')+'>'+icon('note')+`${tr('MIDI-файл (.mid)')}</button></div>`+
      `<p>${tr('Проект содержит все дорожки и настройки. В WAV и MIDI попадёт')} `+(parts||(isBass()?(p.bass.backing&&p.sequence.length?tr('басовая партия с гитарой'):tr('басовая партия')):mode==='chords'?tr('последовательность аккордов'):p.backing&&p.sequence.length?tr('мелодия с аккордами'):tr('мелодия'))+(p.drums?.enabled?local(' + drums',' + ударные'):''))+` ${tr('без метронома и повтора.')}</p><p>${tr('MIDI сохраняет ноты и темп. Сопровождение записывается на отдельную дорожку. Тембр зависит от MIDI-плеера.')}</p>`);
    $('#json').onclick=()=>{
      download(new Blob([JSON.stringify({...Music.portable(p),mode,loopEnabled},null,2)],{type:'application/json'}),p.title,'json');
      dialog.close();
    };
    $('#midi').onclick=()=>{
      dialog.close();
      try{
        const data=Midi.encode(p,score);
        download(new Blob([data],{type:'audio/midi'}),p.title,'mid');
        toast(tr('MIDI-файл готов'));
      }catch(e){console.error(e);toast(tr('Не удалось создать MIDI-файл'))}
    };
    $('#wav').onclick=async()=>{
      dialog.close();
      if(!p.volume)return toast(tr('Перед записью включите звук'));
      const data=structuredClone(p);
      const btn=$('#export');btn.disabled=true;btn.querySelector('span').textContent=tr('Запись…');
      try{
        const blob=await Sound.render(data,score);
        download(blob,data.title,'wav');toast(tr('Запись WAV готова'));
      }catch(e){console.error(e);toast(tr('Не удалось записать WAV. Попробуйте сократить трек.'))}
      finally{btn.disabled=false;btn.querySelector('span').textContent=tr('Экспорт')}
    };
  };
  $('#help').onclick=()=>modal(tr('Как играть'),`
    <p><b>${local('Piano.','Пианино.')}</b> ${local('Play with the mouse or A W S E D F T G Y H U J K. Z and X shift octaves. Click the grid to add or remove a note, drag right to set length. Record snaps live playing to sixteenths. Sustain holds notes to the bar line.','Играйте мышью или клавишами A W S E D F T G Y H U J K. Z и X меняют октаву. Клик по сетке добавляет или удаляет ноту, протяжка вправо задаёт длину. Запись округляет нажатия до шестнадцатых. Сустейн держит ноты до конца такта.')}</p>
    <p><b>${local('Drums.','Ударные.')}</b> ${local('Play the pads with A S D F G H J K. Pick a strength and click or drag across steps. Click again to erase. Right-click or Shift-click for an accent. M mutes a lane, S isolates it. A closed hi-hat cuts off an open one. Swing delays every second sixteenth note.','Играйте клавишами A S D F G H J K. Выберите силу удара и нажимайте или ведите по ячейкам. Повторный клик стирает удар, правая кнопка или Shift ставит акцент. M выключает дорожку, S оставляет её соло. Закрытый хэт глушит открытый. Свинг задерживает каждую вторую шестнадцатую.')}</p>
    <p><b>${local('Record pads.','Запись с пэдов.')}</b> ${local('Enable Loop, then select Record pads and play along. Hits snap to the nearest grid step. Stop recording to continue listening, or press Stop to finish.','Включите повтор, нажмите «Запись с пэдов» и сыграйте ритм. Удары попадают на ближайший шаг сетки. Завершите запись, чтобы продолжить слушать, или нажмите «Стоп».')}</p>
    <p><b>${local('Arrangement.','Партия.')}</b> ${local('Choose a groove for the current bar. Duplicate a bar, add a blank one or drag bars to reorder them. Enable Chords, Bass, Piano or Melody to build a mix. The longest part sets the length and shorter parts repeat. In guitar or bass mode select With drums to add the drum sequence.','Выберите ритм для такта. Копируйте такты, добавляйте пустые и перетаскивайте их. Подключайте аккорды, бас, пианино и мелодию. Длина определяется самой длинной партией, короткие повторяются. Для игры с ударными на гитаре или басу включите «С ударными».')}</p>
    <p><b>${tr('Гриф.')}</b> ${tr('Нажмите на струну или проведите по струнам. Слева от порожка звучат открытые струны. Стрелки под грифом переключают лады до 22-го. Строй гитары от толстой струны к тонкой — E A D G B E, баса — E A D G или B E A D G.')}</p>
    <p><b>${tr('Бас-линия.')}</b> ${tr('Выберите тонику и ритм. Нажмите на ячейку, чтобы поставить ноту, или повторно для паузы. «+ Фраза» копирует восемь шагов в конец партии. Выберите другую тонику для копии, чтобы перенести всю фразу. В «Нотах» и «Табах» можно уточнить высоту и длительность каждого шага. Смена ритма заменяет восемь шагов.')}</p>
    <p><b>${tr('С гитарой.')}</b> ${tr('«По аккордам» создаёт бас по текущей последовательности гитары. Для каждой смены аккорда берётся его основная нота. Переключатель «С гитарой» добавляет сопровождение последней выбранной гитары. Длина трека в этом режиме задаётся басовой партией.')}</p>
    <p><b>${tr('Аккорды.')}</b> ${tr('Нажмите на карточку, чтобы добавить такт. Перетащите блок или нажмите на него для замены. Кнопка «Ещё» открывает все аккорды. Кружок означает открытую струну, крестик — заглушённую. Цифры на грифе обозначают пальцы.')}</p>
    <p><b>${tr('Разделить аккорд.')}</b> ${tr('Выберите обычный бой для ряда. Нажмите на карточку, включите «Разделить аккорд» и выберите бой для этого такта. Нажимайте на первую или вторую схему, чтобы менять аккорды. Кнопка динамика проиграет весь такт. Чтобы вернуть один аккорд, отключите разделение и сохраните.')}</p>
    <p><b>${tr('Свой бой.')}</b> ${tr('Нажмите «+» у названия боя. Выберите действие и расставьте удары на 8 или 16 шагах такта. В списке боёв можно создать копию любого рисунка и изменить собственные бои. Выбранный бой попадёт в файл проекта.')}</p>
    <p><b>${tr('Ноты.')}</b> ${tr('Выберите длительность и октаву, затем нажимайте клавиши или гриф. Для изменения шага нажмите на него внизу.')}</p>
    <p><b>${tr('Табы.')}</b> ${tr('Это та же мелодия. Выберите ячейку и введите номер лада с клавиатуры или повторным нажатием. В одном столбце могут звучать несколько струн. Нажатие на гриф записывает ноту и переводит курсор на следующий шаг.')}</p>
    <p><b>${tr('По кругу (L).')}</b> ${tr('Включите повтор и нажмите большую кнопку воспроизведения для всей последовательности. Кнопка у стрелок боя повторяет один такт. Повтор можно переключать прямо во время игры.')}</p>
    <p><b>${tr('С аккордами.')}</b> ${tr('Мелодия звучит вместе с выбранным боем. Если аккорды закончатся раньше мелодии, они повторятся.')}</p>
    <p><b>${tr('Пробел')}</b> ${tr('— играть или приостановить.')} <b>Esc</b> ${tr('— остановить.')} <b>Ctrl + Z</b> ${tr('— отменить изменение. Проект сохраняется на этом устройстве автоматически. Через «Экспорт» можно скачать проект или звук.')}</p>
    <p>${local('Drum samples','Ударные')} · Virtuosity Drums (Versilian Studios & Karoryfer Samples, CC0) · LM-2 (Oramics/Sampled, public domain).</p>
    <p>${tr('Гитарные записи из коллекции')} <a href="https://github.com/nbrosowsky/tonejs-instruments" target="_blank" rel="noopener">tonejs-instruments</a> ${tr('Н. Бросовски, Iowa и Karoryfer ·')} <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noopener">CC BY 3.0</a>.</p>`);

  let numberEntry=null;
  document.addEventListener('keydown',e=>{
    if(changingProject)return;
    if(dialog.open && dialog.querySelector('.frets') && (/^\d$/.test(e.key)||e.key==='Backspace'||e.key==='Delete'))dialog.close();
    if(dialog.open || e.target.matches('input:not([type=range]),select,textarea'))return;
    if(e.ctrlKey||e.metaKey) {
      if(['KeyZ','KeyY'].includes(e.code)) {
        e.preventDefault();
        if(e.shiftKey||e.code==='KeyY')restore(future,history);else restore(history,future);
      }
      return;
    }
    if(mode==='piano'&&!e.altKey&&pianoUI.key(e))return;
    if(mode==='drums' && !e.altKey && e.code.startsWith('Key')){
      const row=Drums.keys.indexOf(e.code.slice(3));
      if(row>=0){e.preventDefault();if(!e.repeat)drumUI.strike(row,e.shiftKey?3:undefined);return}
    }
    if(e.code==='KeyL' && !e.altKey){if(!e.repeat)$('#loop').click();return}
    if(e.code==='Space'){e.preventDefault();if(!e.repeat)player.toggle();return}
    if(e.key==='Escape'){player.stop();return}
    if(e.target.matches('input[type=range]') && e.key.startsWith('Arrow'))return;
    if(mode!=='tabs')return;
    if(/^\d$/.test(e.key)){
      e.preventDefault();
      let f=Number(e.key);
      const prev=numberEntry;
      if(prev && performance.now()-prev.time<850 && prev.s===tabString && prev.i===tabIndex && prev.n*10+f<=22) {
        f=prev.n*10+f;numberEntry=null;
      }else numberEntry=f===1||f===2?{s:tabString,i:tabIndex,n:f,time:performance.now()}:null;
      setTab(tabString,f);
      return;
    }
    numberEntry=null;
    const moves={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,1],ArrowDown:[0,-1]};
    if(moves[e.key]) {
      e.preventDefault();const [x,y]=moves[e.key];focusTab(tabIndex+x,tabString+y);
    }else if(e.key==='Delete'||e.key==='Backspace') {
      e.preventDefault();if(line()[tabIndex])setTab(tabString,-1);
    }
  });
  function setupMcp(host){
    const button=$('#mcp');
    let active=false,exe='Riffroom.exe';
    button.hidden=false;
    button.title=local('Connect an external AI assistant','Подключить внешнего ИИ-ассистента');
    function update(){
      pressed(button,active);
      if(!$('#allowMcp'))return;
      $('#allowMcp').checked=active;
      $('#allowMcp').disabled=false;
      $('#mcpCommand').value=JSON.stringify({mcpServers:{riffroom:{command:exe,args:['--mcp']}}},null,2);
    }
    button.onclick=()=>{
      modal(local('MCP connection','Подключение MCP'),`
        <label class="switch"><input id="allowMcp" type="checkbox"><i></i>${local('Allow control for this session','Разрешить управление на этот сеанс')}</label>
        <p>${local('Local clients using this EXE can read and edit the open project, play music and request MIDI downloads. Enable only for trusted clients. Reloading the window turns access off.','Локальные клиенты через этот EXE смогут читать и менять открытый проект, управлять воспроизведением и запускать экспорт MIDI. Включайте только для доверенных клиентов. При перезагрузке окна доступ отключается.')}</p>
        <p>${local('Use this configuration in a client that supports local stdio servers. Keep Riffroom open.','Оставьте Riffroom открытым. Настройки для клиентов с поддержкой локальных серверов stdio')}</p>
        <textarea id="mcpCommand" aria-label="MCP JSON" readonly rows="9" spellcheck="false"></textarea>
        <div class="dialog-actions"><button class="btn" id="copyMcp">${icon('copy',16)}${local('Copy JSON','Копировать JSON')}</button>
        <button class="btn dark" id="doneMcp">${local('Done','Готово')}</button></div>`);
      update();
      $('#allowMcp').onchange=e=>{
        e.target.disabled=true;
        if(!e.target.checked){active=false;update()}
        host.postMessage(e.target.checked?'mcp:on':'mcp:off');
      };
      $('#doneMcp').onclick=()=>dialog.close();
      $('#copyMcp').onclick=async e=>{
        const area=$('#mcpCommand'),btn=e.currentTarget;
        area.select();
        try{await navigator.clipboard.writeText(area.value);btn.textContent=local('Copied','Скопировано')}
        catch{btn.textContent='Ctrl + C'}
      };
    };
    function summary(){
      return {title:p.title,view:mode,guitar:p.guitar,drive:p.drive,bpm:p.bpm,volume:p.volume,pattern:p.pattern,
        chords:p.sequence.map(c=>typeof c==='string'?c:c.first+'|'+c.second),melodySteps:p.melody.length,
        pianoBars:p.piano?.bars.length??0,bassSteps:p.bass?.melody.length??0,drumBars:p.drums?.bars.length??0,
        durationTicks:Music.score(p,mode).total,playing:player.playing,loop:loopEnabled};
    }
    async function run(name,args){
      if(name==='stop'){player.stop();return {playing:false}}
      if(name==='get_project'){
        const s=args.section;
        if(s==='all')return {...summary(),project:Music.portable(p)};
        if(s==='chords')return {sequence:p.sequence,pattern:p.pattern,patterns:Music.patterns,customPatterns:Music.portable(p).customPatterns};
        if(['bass','drums','melody','piano'].includes(s))return {[s]:p[s]};
        return {...summary(),patterns:Object.keys(Music.patterns),customPatterns:Object.keys(Music.portable(p).customPatterns)};
      }
      if(changingProject||dialog.open && !$('#allowMcp'))throw Error('Close the editor dialog first');
      if(name==='play'){
        if(!Music.score(p,mode).total)throw Error('Current view is empty');
        if(args.loop!==undefined){setRepeat(args.loop);save()}
        await player.start();
        if(!player.playing)throw Error('Playback did not start');
      }else if(name==='undo'){
        if(!history.length)throw Error('No edit to undo');
        restore(history,future);
      }else if(name==='export_midi'){
        const score=Music.score(p,mode);
        if(!score.total)throw Error('Nothing to export');
        download(new Blob([Midi.encode(p,score)],{type:'audio/midi'}),p.title,'mid');
        return {downloadRequested:true};
      }else{
        const edit=StudioEdit.apply(p,mode,name,args);
        change(()=>{
          p=edit.project;selected=tabIndex=0;
          openMode(edit.view);
          timeline.scrollLeft=palette.scrollLeft=0;
        });
        toast(local('MCP · Project updated. Undo with Ctrl + Z','MCP · Проект обновлён. Отмена — Ctrl + Z'));
      }
      return summary();
    }
    host.addEventListener('message',async event=>{
      const msg=event.data;
      if(typeof msg!=='string')return;
      if(msg.startsWith('mcp:path:')){exe=msg.slice(9);update();return}
      if(msg==='mcp:ready'||msg==='mcp:error'){
        active=msg==='mcp:ready';update();
        if(!active)toast(local('MCP unavailable. Check other Riffroom windows.','MCP недоступен. Проверьте другие окна Riffroom.'));
        return;
      }
      const prefix=msg.match(/^mcp:\d+:/)?.[0];
      if(!prefix||!active)return;
      try{
        const request=JSON.parse(msg.slice(prefix.length));
        const result=await run(request.name,request.arguments);
        host.postMessage(prefix+JSON.stringify(result));
      }catch(err){host.postMessage(prefix+JSON.stringify({error:String(err.message)}))}
    });
    update();host.postMessage('mcp:info');
  }
  if(window.chrome?.webview)setupMcp(window.chrome.webview);
  Neck.init($('#neck'),handleNeck);
  status(false,false);render();
  Sound.warm(p.guitar,isBass()?line().slice(0,8):[chords.Am]).catch(()=>{});
})();
