'use strict';
function createBassEditor({project,selection,select,change,render,player,toast,modal,actions,form,changeBass}) {
  const $=s=>document.querySelector(s);
  const bass=()=>project().bass;
  const group=()=>Math.floor(selection()/8);
  const root=g=>bass().roots[g]??28;
  const steps=g=>bass().melody.slice(g*8,g*8+8);
  const pitches=row=>row?.frets.flatMap((f,i)=>f<0?[]:[Music.pitchAt(row.frets,i)])||[];
  const levels=[[12,tr('Октава')],[7,tr('Квинта')],[0,tr('Тоника')]];
  const tone=$('#bassRoot'),preset=$('#bassPreset');
  const indices=Array.from({length:8},(_,i)=>i);
  const rest=()=>({frets:Music.silence(bass().strings),ticks:2});
  const pad=length=>{while(bass().melody.length<length)bass().melody.push(rest())};
  function grid(g=group()){
    const b=bass(),min=Music.tunings[b.strings][0],base=root(g),rows=steps(g);
    const notes=indices.map(i=>pitches(rows[i]));
    tone.innerHTML=Array.from({length:54-min},(_,i)=>'<option value="'+(min+i)+'">'+Music.note(min+i)+'</option>').join('');
    tone.value=base;
    const pattern=notes.map((ns,i)=>rows[i]?.ticks!==2||ns.length>1?'?':ns.length===0?'-':
      ({0:'0',7:'7',12:'8'})[ns[0]-base]??'?').join('');
    preset.innerHTML=`<option disabled value="">${tr('Свой ритм')}</option>`+Music.grooves.map(([name,seq])=>
      '<option value="'+seq+'">'+name+'</option>').join('');
    preset.value=Music.grooves.some(([,seq])=>seq===pattern)?pattern:'';
    const regular=rows.every(r=>r.ticks===2);
    const other=notes.map(ns=>ns.length>1 || ns.length===1 && !levels.some(([d])=>ns[0]===base+d));
    const headers=notes.map((ns,i)=>{
      const text=regular?['1',tr('и'),'2',tr('и'),'3',tr('и'),'4',tr('и')][i]:i+1;
      return `<span data-pulse="${i}" title="${ns.map(Music.note).join(' + ')||tr('Пауза')}">${text}</span>`;
    });
    const cells=levels.map(([delta,name])=>{
      const note=Music.note(base+delta);
      return `<div>${name}<small>${note}</small></div>`+notes.map((ns,i)=>{
        const on=!other[i] && ns.includes(base+delta);
        const title=tr('Шаг ')+(i+1)+' · '+name+' '+note+' · '+(on?tr('Пауза'):tr('Поставить ноту'));
        return `<button data-pulse="${i}" data-level="${delta}" aria-pressed="${on}" aria-label="${title}" title="${title}">${on?note:''}</button>`;
      }).join('');
    });
    if(other.some(Boolean)){
      cells.push(`<div>${tr('Другие')}</div>`+notes.map((ns,i)=>other[i]?
        `<button data-pulse="${i}" data-level="other" aria-pressed="true" title="${ns.map(Music.note).join(' + ')} ${tr('· нажмите для паузы')}">${Music.note(ns[0])}${ns.length>1?'+':''}</button>`:
        '<span></span>').join(''));
    }
    $('#palette').innerHTML=`<div class="bass-grid" data-group="${g}"><span>${tr('Шаг')}</span>${headers.join('')}${cells.join('')}</div>`;
  }
  function timeline(){
    const n=Math.ceil(bass().melody.length/8);
    $('.seq-head h2').textContent=tr('Басовая партия');
    $('#count').textContent=form(n,[tr('фраза'),tr('фразы'),tr('фраз')]);
    $('#timeline').innerHTML=Array.from({length:n},(_,g)=>{
      const rows=steps(g);
      const bars=indices.map(i=>{
        const ns=pitches(rows[i]);
        const height=ns.length?Math.max(5,Math.min(23,9+ns[0]-root(g))):2;
        return '<b style="height:'+height+'px"></b>';
      }).join('');
      return `<div class="slot ${g===group()?'active':''}" data-i="${g}">
        <button class="main" title="${tr('Редактировать фразу')} ${g+1}">${Music.note(root(g))}<span class="bass-bars">${bars}</span></button>
        <button class="delete icon" aria-label="${tr('Удалить фразу')} ${g+1}" title="${tr('Удалить фразу')}">${icon('x',18)}</button></div>`;
    }).join('')+`<button class="add" title="${n?tr('Скопировать выбранную фразу в конец'):tr('Добавить фразу')}">${icon('plus',18)}${tr('Фраза')}</button>`;
  }
  function editGrid(e){
    const btn=e.target.closest('[data-level]');
    if(!btn)return;
    const g=+$('.bass-grid').dataset.group,i=g*8+Number(btn.dataset.pulse);
    const frets=btn.getAttribute('aria-pressed')==='true'?rest().frets:Music.fretsFor(root(g)+Number(btn.dataset.level),bass().strings);
    change(()=>{
      pad((g+1)*8);bass().melody[i].frets=frets;select(i);
    });
    if(frets.some(f=>f>=0))player.audition(frets);
  }
  function editTimeline(e){
    const b=bass();
    if(e.target.closest('.add')){
      const end=Math.ceil(b.melody.length/8)*8;
      if(end>=1024)return toast(tr('Достигнут предел длины дорожки'));
      const copy=structuredClone(steps(group()));
      change(()=>{
        pad(end);
        b.roots[end/8]=root(group());
        b.melody.push(...(copy.length?copy:Music.phrase(28,Music.grooves[0][1],b.strings)));
        pad(end+8);select(end);
      });
      return;
    }
    const slot=e.target.closest('.slot');
    if(!slot)return;
    const g=+slot.dataset.i;
    if(e.target.closest('.delete'))change(()=>{
      b.melody.splice(g*8,8);b.roots.splice(g,1);
      const next=group()-(g<=group() && group()>0?1:0);
      select(next*8);
    });
    else {player.stop();select(g*8);render(true)}
  }
  preset.onchange=()=>{
    const g=+$('.bass-grid').dataset.group,seq=preset.value;
    change(()=>{
      bass().melody.splice(g*8,8,...Music.phrase(root(g),seq,bass().strings));
      select(g*8);
    });
  };
  tone.onchange=()=>{
    const g=+$('.bass-grid').dataset.group,value=+tone.value;
    const shift=value-root(g),tuning=Music.tunings[bass().strings];
    const rows=steps(g);
    for(const [index,row] of rows.entries()){
      const frets=rest().frets;
      for(const n of pitches(row).map(n=>n+shift).sort((a,b)=>b-a)){
        const s=tuning.findLastIndex((v,i)=>frets[i]<0 && n>=v && n<=v+22);
        if(s<0){tone.value=root(g);return toast(tr('Эта фраза выходит за диапазон баса. Выберите другую тонику.'))}
        frets[s]=n-tuning[s];
      }
      rows[index]={...row,frets};
    }
    change(()=>{
      bass().melody.splice(g*8,rows.length,...rows);
      if(!rows.length)pad(g*8+8);
      bass().roots[g]=value;select(g*8);
    });
    player.audition(Music.fretsFor(value,bass().strings));
  };
  for(const btn of document.querySelectorAll('[data-count]'))btn.onclick=()=>{
    const count=+btn.dataset.count,b=bass();
    if(b.strings===count)return;
    let converted;
    try{converted=Music.changeStrings(b,count)}catch(err){return toast(err.message)}
    const apply=()=>changeBass(converted);
    if(count===4 && (b.roots.some(n=>n<28)||b.melody.some(row=>pitches(row).some(n=>n<28)))){
      modal(tr('Перейти на четыре струны?'),`<p>${tr('Ноты ниже E1 и фразы с низкой тоникой поднимутся на октаву. Изменение можно отменить.')}</p>`+actions(tr('Перейти')));
      $('#confirm').onclick=()=>{$('#dialog').close();apply()};
    }else apply();
  };
  $('#bassGenerate').onclick=()=>{
    const p=project();
    if(!p.sequence.length)return toast(tr('Сначала выберите гитару и добавьте аккорды'));
    player.stop();
    modal(tr('Бас по аккордам'),
      '<p>'+Music.bars(p).map(bar=>bar.keys.join(' → ')).join(' · ')+`</p><p>${tr('Выберите ритм для всей партии. Новые фразы заменят текущую басовую линию и включат сопровождение гитары. Изменение можно отменить.')}</p>`+
      `<select id="generationRhythm" aria-label="${tr('Ритм для всей партии')}">`+
      Music.grooves.map(([name,seq])=>'<option value="'+seq+'">'+name+'</option>').join('')+
      '</select>'+actions(tr('Создать партию')));
    if(preset.value)$('#generationRhythm').value=preset.value;
    $('#confirm').onclick=()=>{
      const pattern=$('#generationRhythm').value;
      $('#dialog').close();
      let next;
      try{next=Music.bassFromChords(p,pattern)}catch(err){return toast(err.message)}
      change(()=>{p.bass=next;select(0)});
    };
  };
  $('#bassBacking').onchange=e=>{
    if(!project().sequence.length && e.target.checked){
      e.target.checked=false;return toast(tr('Сначала выберите гитару и добавьте аккорды'));
    }
    change(()=>{bass().backing=e.target.checked},false);
  };
  function pulse(i){
    const g=Math.floor(i/8);
    if(+$('.bass-grid').dataset.group!==g)grid(g);
    for(const cell of document.querySelectorAll('[data-pulse]'))cell.classList.toggle('playing',+cell.dataset.pulse===i%8);
  }
  return {grid,timeline,editGrid,editTimeline,pulse};
}
