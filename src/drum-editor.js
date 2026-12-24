'use strict';
function drumEditor({project,selection,select,player,remember,change,save,toast,fill,pressed,scrollToCell}){
  const $=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
  const d=()=>project().drums,kit=$('#drumEditor'),pads=$('#pads'),mix=$('#drumMix');
  const label=i=>local(...Drums.names[i]);
  const velocities=[local('Off','Выкл.'),local('Soft','Тихо'),local('Normal','Обычно'),local('Accent','Акцент')];
  const colors=['#fa7136','#e36a56','#d5a12b','#bf8d22','#22a78c','#238e91','#7486de','#a87acb'];
  const nums=Array.from({length:16},(_,i)=>i);
  const presetName=i=>local(...Drums.grooves[i].slice(0,2));
  const options=Drums.grooves.map((_,i)=>`<option value="${i}">${presetName(i)}</option>`).join('');
  let brush=2,current=-1,lastStep=-1,drag=null;
  const record=$('#recordDrums');
  record.title=local('Record pads to the nearest step. Enable Loop for multiple passes.','Записать нажатия на ближайший шаг. Включите повтор для нескольких проходов.');
  const recording=()=>record.getAttribute('aria-pressed')==='true';
  function arm(active){
    pressed(record,active);
    record.querySelector('span').textContent=active?local('End recording','Завершить запись'):local('Record pads','Запись с пэдов');
    record.setAttribute('aria-label',record.textContent);
  }
  arm(false);
  record.onclick=()=>{
    if(recording())return arm(false);
    if(!player.playing)player.start(false,selection()*16);
    arm(true);
  };
  const part=()=>current<0?selection():current;
  const bar=()=>d().bars[part()];
  const warn=()=>toast(local('Could not load drum sounds','Не удалось загрузить звуки ударных'));
  $('#drumMode span').textContent=local('Drums','Ударные');
  $('#drumToggle span').textContent=local('With drums','С ударными');
  mix.innerHTML=`<select id="kitChoice" aria-label="${local('Drum kit','Установка')}">
    <option value="0">${local('Acoustic kit','Акустические')}</option>
    <option value="1">${local('Electronic kit','Электронные')}</option></select>
    <div class="band">${[['chords',tr('Аккорды')],['bass',tr('Бас')],['melody',local('Melody','Мелодия')],['piano',local('Piano','Пианино')]].map(([key,title])=>
    `<button data-band="${key}">${title}</button>`).join('')}</div>`;
  const rim=Array.from({length:8},(_,i)=>`<i style="transform:rotate(${i*45}deg) translateY(-45%)"></i>`).join('');
  pads.innerHTML=Drums.names.map((_,r)=>`<button data-pad="${r}" style="--lane:${colors[r]}" class="pad ${[2,3,6,7].includes(r)?'brass':'skin'}">
    <kbd>${Drums.keys[r]}</kbd><span class="head">${rim}</span><strong>${label(r)}</strong></button>`).join('');
  kit.innerHTML=`<div class="drum-tools">
    <select id="drumPreset" aria-label="${local('Bar pattern','Ритм такта')}"><option disabled value="">${local('Custom','Свой ритм')}</option>${options}</select>
    <div id="velocities">${[1,2,3].map(v=>`<button data-strength="${v}"><i></i>${velocities[v]}</button>`).join('')}</div>
    <div class="spacer"></div>
    <label>${local('Swing','Свинг')}<input type="range" min="0" max="65" id="swing"><output></output></label>
    <label>${local('Drum level','Ударные')}<input type="range" min="0" max="100" id="kitLevel"><output></output></label>
    <button class="btn" id="clearBar" title="${local('Clear this bar','Очистить этот такт')}">${icon('trash',15)}${local('Clear bar','Очистить такт')}</button>
    </div>
    <div class="drum-scroll"><div class="drum-matrix">
    <div class="lane beats"><div class="channel">${local('Mixer','Микшер')}</div>
    ${nums.map(i=>`<span data-col="${i}">${i%4?['','e','+','a'][i%4]:i/4+1}</span>`).join('')}</div>
    ${Drums.names.map((_,r)=>`<div class="lane" data-lane="${r}" style="--lane:${colors[r]}">
      <div class="channel"><button class="voice" data-voice="${r}">${label(r)}</button>
        <input type="range" min="0" max="100" data-fader="${r}" aria-label="${label(r)} · ${tr('Громкость')}">
        <button data-mute="${r}" title="${tr('Выключить звук')} · ${label(r)}">M</button>
        <button data-solo="${r}" title="${local('Solo','Соло')} · ${label(r)}">S</button>
      </div>
      ${nums.map(i=>`<button data-row="${r}" data-col="${i}" class="hit-step"></button>`).join('')}</div>`).join('')}
    </div></div>`;
  const lanes=all('[data-lane]'),cols=nums.map(i=>all('[data-col="'+i+'"]'));
  const triggers=all('[data-pad]'),cells=lanes.map(l=>[...l.querySelectorAll('.hit-step')]);
  const control=$('#drumPreset');
  function flash(r){
    const btn=triggers[r];
    btn.classList.add('strike');
    clearTimeout(btn.timer);
    btn.timer=setTimeout(()=>btn.classList.remove('strike'),115);
  }
  function strike(r,v=brush){
    flash(r);Sound.pad(project(),r,v).catch(warn);
    if(!recording()||!player.playing)return;
    const step=Drums.nearest(d(),player.tick),i=Math.floor(step/16),s=step%16;
    const grid=d().bars[i];
    if(grid[r][s]===v)return;
    remember();grid[r][s]=v;
    if(r===2||r===3)grid[5-r][s]=0;
    if(i===part())draw();
    commit();
  }
  function drawCell(r,s){
    const cell=cells[r][s],v=bar()[r][s];
    cell.dataset.v=v;
    pressed(cell,v>0);
    cell.title=label(r)+' · '+tr('Шаг')+' '+(s+1)+' · '+velocities[v];
    cell.setAttribute('aria-label',cell.title);
  }
  const presets=Drums.grooves.map((_,i)=>JSON.stringify(Drums.preset(i)));
  function match(){
    const idx=presets.indexOf(JSON.stringify(bar()));
    control.value=idx<0?'':idx;
  }
  function draw(){
    for(let r=0;r<8;r++)for(let s=0;s<16;s++)drawCell(r,s);
    match();
  }
  function updateMix(){
    const kit=d();
    lanes.forEach((lane,r)=>{
      const muted=kit.muted[r],isolated=kit.solo===r;
      lane.classList.toggle('quiet',muted||kit.solo>=0&&!isolated);
      pressed(lane.querySelector('[data-mute]'),muted);
      pressed(lane.querySelector('[data-solo]'),isolated);
      const f=lane.querySelector('input');fill(f,kit.levels[r]);f.title=kit.levels[r]+'%';
    });
    for(const [el,key] of [[$('#swing'),'swing'],[$('#kitLevel'),'volume']]){
      fill(el,kit[key]);el.nextElementSibling.textContent=kit[key]+'%';
    }
    for(const btn of all('[data-strength]'))pressed(btn,+btn.dataset.strength===brush);
  }
  function commit(){
    save();player.sync();
  }
  function paint(cell){
    const r=+cell.dataset.row,s=+cell.dataset.col,grid=bar(),v=drag.velocity;
    if(grid[r][s]===v)return;
    grid[r][s]=v;
    if(v && (r===2||r===3)){grid[5-r][s]=0;drawCell(5-r,s)}
    drawCell(r,s);commit();match();
    if(v&&!player.playing)strike(r,v);
  }
  function begin(cell,v){
    remember();
    drag={velocity:+cell.dataset.v===v?0:v};
    paint(cell);
  }
  const matrix=$('.drum-matrix');
  matrix.oncontextmenu=e=>{if(e.target.closest('.hit-step'))e.preventDefault()};
  matrix.onpointerdown=e=>{
    const cell=e.target.closest('.hit-step');
    if(!cell)return;
    e.preventDefault();matrix.setPointerCapture(e.pointerId);
    begin(cell,e.button===2||e.shiftKey?3:brush);
  };
  matrix.onpointermove=e=>{
    if(!drag||!matrix.hasPointerCapture(e.pointerId))return;
    const cell=document.elementFromPoint(e.clientX,e.clientY)?.closest('.hit-step');
    if(cell)paint(cell);
  };
  matrix.onlostpointercapture=()=>{drag=null};
  matrix.onclick=e=>{
    if(e.detail===0 && e.target.matches('.hit-step')){begin(e.target,brush);drag=null}
  };
  function range(input,set){
    let editing=false;
    input.oninput=()=>{
      if(!editing){remember();editing=true}
      set(+input.value);updateMix();commit();
    };
    input.onchange=()=>{editing=false};
  }
  range($('#swing'),v=>d().swing=v);
  range($('#kitLevel'),v=>d().volume=v);
  lanes.forEach((lane,r)=>{
    for(const name of ['mute','solo'])lane.querySelector('[data-'+name+']').onclick=()=>{
      remember();
      if(name==='mute')d().muted[r]=!d().muted[r];
      else {d().solo=d().solo===r?-1:r;if(d().solo===r)d().muted[r]=false}
      updateMix();commit();
    };
    range(lane.querySelector('input'),v=>d().levels[r]=v);
    lane.querySelector('.voice').onclick=()=>strike(r);
    const pad=triggers[r];
    pad.onpointerdown=e=>{if(e.button===0)strike(r,e.shiftKey?3:brush)};
    pad.onclick=e=>{if(!e.detail)strike(r)};
  });
  for(const btn of all('[data-strength]'))btn.onclick=()=>{brush=+btn.dataset.strength;updateMix()};
  function changeMix(fn){
    const playing=player.playing,at=player.tick,armed=recording();
    change(fn,false);
    if(playing){player.start(false,at);arm(armed)}
  }
  for(const btn of all('[data-band]'))btn.onclick=()=>{
    const k=btn.dataset.band;
    changeMix(()=>{d()[k]=!d()[k]});
  };
  $('#kitChoice').onchange=e=>{e.target.blur();changeMix(()=>{d().kit=+e.target.value})};
  function replace(grid){
    remember();d().bars[part()]=grid;draw();commit();
  }
  control.onchange=()=>{control.blur();replace(Drums.preset(+control.value))};
  $('#clearBar').onclick=()=>replace(Drums.empty());
  function timeline(){
    $('#timeline').className='drum-bars';
    $('.seq-head h2').textContent=local('Drum sequence','Партия ударных');
    $('#count').textContent=d().bars.length+' / 128';
    $('#timeline').innerHTML=d().bars.map((_,i)=>`<div class="slot ${i===part()?'active':''}" data-i="${i}" draggable="true">
      <button class="main" title="${local('Select bar or drag to move','Выберите такт или перетащите его')}">${icon('grip',15)}${i+1}</button>
      <button class="delete icon" aria-label="${tr('Удалить')} ${i+1}">${icon('x',15)}</button></div>`).join('')+
      `<button class="add" data-clone>${icon('copy',16)}${local('Duplicate','Дублировать')}</button>
      <button class="add" data-empty>${icon('plus',18)}${local('Bar','Такт')}</button>`;
  }
  function click(e){
    const bars=d().bars;
    if(e.target.closest('.add')){
      if(bars.length>=128)return toast(local('128 bars maximum','Не более 128 тактов'));
      const copy=e.target.closest('[data-clone]')?structuredClone(bar()):Drums.empty();
      change(()=>{bars.push(copy);select(bars.length-1)});
      return;
    }
    const slot=e.target.closest('.slot');
    if(!slot)return;
    const i=+slot.dataset.i;
    if(e.target.closest('.delete')){
      change(()=>{
        if(bars.length===1)bars[0]=Drums.empty();else bars.splice(i,1);
        select(Math.max(0,selection()-(i<=selection()?1:0)));
      });
    }else{
      select(i);
      if(player.playing)player.seek(i*16);
      else {player.stop();draw();timeline();scrollToCell()}
    }
  }
  function display(t,score){
    const old=current;
    if(!score){
      if(lastStep>=0)cols[lastStep].forEach(el=>el.classList.remove('now'));
      lastStep=current=-1;
      if(old>=0){draw();timeline()}
      return;
    }
    current=Math.floor(t/16)%d().bars.length;
    const within=t%16;
    let s=Math.floor(within);
    if(Drums.position(d(),s)>within)s--;
    if(old!==current){
      drag=null;draw();timeline();scrollToCell();
    }
    if(s!==lastStep||old!==current){
      if(lastStep>=0)cols[lastStep].forEach(el=>el.classList.remove('now'));
      cols[s].forEach(el=>el.classList.add('now'));
      lanes.forEach((lane,r)=>{if(!lane.classList.contains('quiet')&&bar()[r][s])flash(r)});
      lastStep=s;
    }
    $('#timeline .active')?.style.setProperty('--played',(within/16*100)+'%');
  }
  function render(){
    const projectData=project();
    for(const btn of all('[data-band]')){
      const k=btn.dataset.band;
      btn.disabled=!(k==='piano'?projectData.piano?.bars.some(b=>b.length):k==='chords'?projectData.sequence.length:k==='bass'?projectData.bass?.melody.length:projectData.melody.length);
      pressed(btn,!btn.disabled && d()[k]);
      btn.title=btn.disabled?local('Create this part first','Сначала создайте эту партию'):local('Play along','Играть вместе');
    }
    $('#kitChoice').value=d().kit;
    Sound.warmKit(d().kit).catch(warn);
    draw();timeline();updateMix();
  }
  return {render,click,display,strike,arm};
}
