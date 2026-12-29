'use strict';

// The editor owns an isolated draft. Auditioning never changes the project.
function createPatternUI({project,modal,commit,stop,previewChords,strokeLine,currentId,chooseId}) {
  const dialog=document.querySelector('#dialog');
  const find=selector=>dialog.querySelector(selector);
  const symbols={D:tr('Вниз'),U:tr('Вверх'),X:tr('Глушение'),B:tr('Бас'),'-':tr('Пропуск'),1:tr('1-я струна'),2:tr('2-я струна'),3:tr('3-я струна')};
  const glyph=s=>s==='D'||s==='U'?icon('arrow'+s,21):s==='X'?'×':s==='B'?tr('Б'):s==='-'?'–':s;
  function showLibrary() {
    stop();
    const p=project();
    modal(tr('Рисунок боя'),`<section class="library">
      <button id="createBeat" class="btn">${icon('plus',18)}${tr('Создать свой бой')}</button>
      <div id="mine"></div><div id="presets"></div>
      <p>${tr('↓ вниз, ↑ вверх, × глушение, Б бас. Цифры указывают струны перебора. Вертикальная черта отмечает смену аккорда.')}</p>
      </section>`);
    dialog.scrollTop=0;
    function populate(container,items,own) {
      if(!Object.keys(items).length)return;
      container.innerHTML='<h3>'+(own?tr('Мои бои'):tr('Готовые бои'))+'</h3>';
      for(const [id,item] of Object.entries(items)) {
        const row=document.createElement('div');
        row.className='pattern-row';
        const chosen=id===currentId();
        row.innerHTML=`<button class="choose-beat ${chosen?'chosen':''}" data-pattern="${id}">
          <span class="beat-name"></span><span class="arrows">${strokeLine(item)}</span></button>
          ${own?`<button class="icon edit-beat" title="${tr('Изменить бой')}" aria-label="${tr('Изменить бой')}">`+icon('pen',16)+'</button>':''}
          <button class="icon copy-beat" title="${tr('Создать копию')}" aria-label="${tr('Создать копию')}">${icon('copy',17)}</button>`;
        row.querySelector('.beat-name').textContent=item.name;
        const choose=row.querySelector('.choose-beat');
        choose.title=item.name;
        choose.setAttribute('aria-pressed',chosen);
        choose.onclick=()=>{
          dialog.close();
          if(!chosen)commit(()=>chooseId(id));
        };
        if(own){
          row.querySelector('.edit-beat').onclick=()=>edit(id);
          const remove=document.createElement('button');
          remove.className='icon remove-beat';
          remove.title=tr('Удалить бой');
          remove.setAttribute('aria-label',remove.title+' · '+item.name);
          remove.innerHTML=icon('trash',17);
          remove.onclick=()=>confirmDelete(id,showLibrary);
          row.append(remove);
        }
        row.querySelector('.copy-beat').onclick=()=>edit(null,item);
        container.append(row);
      }
    }
    populate(find('#mine'),p.customPatterns,true);
    populate(find('#presets'),Music.patterns,false);
    find('#createBeat').onclick=()=>edit();
  }

  function confirmDelete(id,back){
    const p=project(),item=p.customPatterns[id];
    modal(tr('Удалить бой?'),`<p id="deleteText"></p><div class="dialog-actions">
      <button class="btn" id="cancelDelete">${tr('Отмена')}</button>
      <button class="btn dark" id="confirmDelete">${tr('Удалить')}</button></div>`);
    find('#deleteText').textContent=tr('Бой «')+item.name+tr('» исчезнет из библиотеки.')+
      (Music.parts(p,true).some(row=>row.pattern===id)?local(' Parts using it will switch to Six-stroke.',' В частях с этим боем включится «Шестёрка».'):'')+
      local(' Bar overrides keep their copies.',' В отдельных тактах останутся сохранённые копии.');
    find('#cancelDelete').onclick=back;
    find('#confirmDelete').onclick=()=>{
      commit(()=>{
        delete p.customPatterns[id];
        if(p.pattern===id)p.pattern='six';
        for(const row of p.chordParts||[])if(row.pattern===id)row.pattern='six';
      });
      showLibrary();
    };
  }
  function edit(id=null,copy=null) {
    stop();
    const p=project();
    const original=p.customPatterns[id]||copy;
    const library={...p.customPatterns};
    if(id)delete library[id];
    let length=original?.seq.length||8, brush='D', split=original?.split||0;
    const steps=Array(16).fill('-');
    if(original) [...original.seq].forEach((value,i)=>steps[i*16/length]=value);
    const draft=()=>({
      name:find('#beatName').value.trim(),split,
      seq:steps.filter((_,i)=>i%(16/length)===0).join('')
    });
    modal(id?tr('Изменить бой'):tr('Свой бой'),`<section class="beat-editor">
      <div class="beat-line">
        <label class="beat-title">${tr('Название')}<input id="beatName" type="text" maxlength="32" autocomplete="off"></label>
        <label>${tr('Шагов в такте')}<select id="resolution"><option>8</option><option>16</option></select></label>
      </div>
      <div class="beat-tools" role="group" aria-label="${tr('Действие на шаге')}">
        ${['D','U','X','B','-','1','2','3'].map(s=>`<button data-brush="${s}" type="button" title="${symbols[s]}" aria-label="${symbols[s]}">${glyph(s)}<span>${s>0?tr('Струна'):symbols[s]}</span></button>`).join('')}
      </div>
      <div class="beat-line instruction"><span>${tr('Выберите действие и нажмите на шаг. Повторный клик стирает удар.')}</span>
        <button id="clearBeat">${icon('trash',15)}${tr('Очистить')}</button></div>
      <div class="beat-grid"></div>
      <div class="beat-line beat-options">
        <label>${tr('Смена аккорда')}<select id="beatSplit"></select></label>
        <div class="audition">
          <button class="btn" id="hearBeat"></button>
          <button class="icon toggle" id="beatLoop" aria-label="${tr('По кругу')}" title="${tr('По кругу')}" aria-pressed="false">${icon('loop',18)}</button>
        </div>
      </div>
      <div id="beatMessage" role="status"></div>
      <div class="dialog-actions">
        <button id="backBeats" class="btn">${icon('left',16)}${tr('К списку')}</button>
        ${id?`<button class="btn" id="deleteBeat" title="${tr('Удалить бой')}" aria-label="${tr('Удалить бой')}">`+icon('trash',17)+'</button>':''}
        <div class="spacer"></div><button id="saveBeat" class="btn dark">${tr('Сохранить')}</button>
      </div>
    </section>`);
    dialog.scrollTop=0;
    const name=find('#beatName'),grid=find('.beat-grid'),message=find('#beatMessage');
    const resolution=find('#resolution'),splitSelect=find('#beatSplit'),hear=find('#hearBeat');
    name.value=id?original.name:Music.uniqueName(copy?copy.name:tr('Мой бой'),library);
    resolution.value=length;
    const showError=text=>{message.textContent=text;message.classList.add('invalid')};
    let pointer=-1;
    function mark(i) {
      if(i===pointer)return;
      grid.children[pointer]?.classList.remove('playing');
      pointer=i;
      grid.children[i]?.classList.add('playing');
    }
    function status(playing) {
      hear.innerHTML=icon(playing?'stop':'play',16)+(playing?tr('Остановить'):tr('Послушать'));
      if(!playing)mark(-1);
    }
    const audition=createPlayer(
      ()=>({...p,pattern:'draft',customPatterns:{draft:draft()}}),
      ()=>'chords',(t,score)=>mark(score?Math.floor(t*length/16):-1),status,showError);
    const cleanup=()=>audition.stop();
    dialog.addEventListener('close',cleanup,{once:true});
    function leave() {
      cleanup();
      dialog.removeEventListener('close',cleanup);
    }
    function updateMessage() {
      const current=draft(),reason=Music.patternError(current);
      const chords=previewChords(split);
      const hidden=length===8 && steps.some((s,i)=>i%2 && s!=='-');
      message.classList.remove('invalid');
      message.textContent=reason || (hidden?tr('При сохранении на 8 шагов промежуточные удары исчезнут.'):
        tr('Прослушивание · ')+chords.join(' → ')+' · '+p.bpm+' BPM');
      hear.disabled=!!reason;
      find('#saveBeat').disabled=!!reason;
    }
    function choose(action) {
      brush=action;
      for(const b of dialog.querySelectorAll('[data-brush]'))b.setAttribute('aria-pressed',b.dataset.brush===brush);
    }
    for(const b of dialog.querySelectorAll('[data-brush]'))b.onclick=()=>choose(b.dataset.brush);
    choose('D');
    function updateStep(btn,i) {
      const tick=i*16/length,s=steps[tick];
      const count=tick%4===0?1+tick/4:tick%4===2?tr('и'):'·';
      btn.className='beat-step'+(tick%4===0?' strong':'')+(split && tick===split?' boundary':'');
      btn.dataset.step=i+1;
      btn.dataset.value=s;
      btn.title=tr('Шаг ')+(i+1)+' · '+symbols[s];
      btn.setAttribute('aria-label',btn.title);
      btn.innerHTML=`<small>${count}</small><span>${glyph(s)}</span>`;
    }
    function drawGrid() {
      grid.replaceChildren();
      for(let i=0;i<length;i++){
        const btn=document.createElement('button');
        updateStep(btn,i);
        btn.onclick=()=>{
          cleanup();
          const tick=i*16/length;
          steps[tick]=steps[tick]===brush?'-':brush;
          updateStep(btn,i);
          updateMessage();
        };
        grid.append(btn);
      }
      splitSelect.innerHTML=`<option value="0">${tr('Один аккорд')}</option>`+
        Array.from({length:length-1},(_,i)=>`<option value="${(i+1)*16/length}">${tr('Перед шагом')} ${i+2}</option>`).join('');
      splitSelect.value=split;
      updateMessage();
    }
    resolution.onchange=()=>{
      cleanup();
      length=Number(resolution.value);
      if(length===8 && split%2)split=Math.min(14,split+1);
      drawGrid();
    };
    splitSelect.onchange=()=>{cleanup();split=Number(splitSelect.value);drawGrid()};
    find('#clearBeat').onclick=()=>{cleanup();steps.fill('-');split=0;drawGrid()};
    find('#beatLoop').onclick=e=>{
      const btn=e.currentTarget,on=btn.getAttribute('aria-pressed')!=='true';
      btn.setAttribute('aria-pressed',on);audition.setLoop(on);
    };
    hear.onclick=()=>audition.playing?cleanup():audition.start(previewChords(split));
    find('#backBeats').onclick=()=>{leave();showLibrary()};
    name.oninput=updateMessage;
    find('#saveBeat').onclick=()=>{
      const item=draft();
      if(!item.name||Music.uniqueName(item.name,library)!==item.name) {
        showError(item.name?tr('Такое название уже есть. Выберите другое.'):tr('Введите название боя.'));
        name.focus();return;
      }
      const key=id||Music.nextId(library);
      leave();dialog.close();
      commit(()=>{p.customPatterns[key]=item;chooseId(key)});
    };
    if(id)find('#deleteBeat').onclick=()=>{
      leave();confirmDelete(id,()=>edit(id));
    };
    status(false);drawGrid();
  }
  return {showLibrary,edit};
}
