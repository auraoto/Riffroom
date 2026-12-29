'use strict';

// String order runs from the lowest open pitch to the highest.
const Music = (() => {
  const translate=typeof tr==="function"?tr:s=>s;
  const tuning = [40,45,50,55,59,64];
  const names = 'C C# D D# E F F# G G# A A# B'.split(' ');
  const russian = translate('До До♯ Ре Ре♯ Ми Фа Фа♯ Соль Соль♯ Ля Ля♯ Си').split(' ');
  const note = n => names[n%12] + (Math.floor(n/12)-1);
  const tunings={4:[28,33,38,43],5:[23,28,33,38,43],6:tuning};
  const pitchAt=(frets,i)=>tunings[frets.length][i]+frets[i];
  const silence = (count=6) => Array(count).fill(-1);
  const fretsFor = (n,count=6) => {
    const row = silence(count), open=tunings[count];
    for(let i=count-1; i>=0; i--) {
      if(n >= open[i] && n <= open[i]+22) {
        row[i]=n-open[i];
        return row;
      }
    }
    throw new RangeError(translate('Вне диапазона гитары'));
  };
  const common = ['Am','C','D','Dm','E','Em','F','G','A','Bm'];
  const shapes = {
    C:'x32010', C7:'x32310', Cmaj7:'x32000', Csus2:'x30013', Csus4:'x33011',
    D:'xx0232', Dm:'xx0231', D7:'xx0212', Dm7:'xx0211', Dmaj7:'xx0222', Dsus2:'xx0230', Dsus4:'xx0233', D5:'xx023x',
    E:'022100', Em:'022000', E7:'020100', Em7:'020000', Emaj7:'021100', Esus4:'022200', E5:'022xxx',
    F:'133211', Fmaj7:'xx3210',
    G:'320003', G7:'320001', Gmaj7:'320002', Gsus4:'330013', Gsus2:'300033',
    A:'x02220', Am:'x02210', A7:'x02020', Am7:'x02010', Amaj7:'x02120', Asus2:'x02200', Asus4:'x02230', A5:'x022xx',
    B7:'x21202'
  };
  const fingers = {
    C:'032010', D:'000132', Dm:'000231', E:'023100', Em:'023000', F:'134211',
    G:'320004', A:'001230', Am:'002310', Bm:'013421', D7:'000213', A7:'002030',
    E7:'020100', B7:'021304', Am7:'002010', C7:'032410', Cmaj7:'032000',
    Csus2:'030014',Csus4:'034011',Dm7:'000211',Dmaj7:'000111',Dsus2:'000130',
    Dsus4:'000134',D5:'000130',Em7:'023000',Emaj7:'032100',Esus4:'012300',
    E5:'012000',G7:'320001',Gmaj7:'320001',Gsus4:'340012',Gsus2:'200034',
    Amaj7:'002130',Asus2:'001200',Asus4:'001230',A5:'001200'
  };
  // Movable E and A shapes. The lower position is used for each root.
  const movable = {
    '':['022100','x02220'], m:['022000','x02210'], '7':['020100','x02020'],
    m7:['020000','x02010'], maj7:['021100','x02120'], '5':['022xxx','x022xx'],
    sus2:['0244xx','x02200'], sus4:['022200','x02230']
  };
  const types = ['','m','7','m7','maj7','5','sus2','sus4'];
  const chords = {};
  for(const [pitch,root] of names.entries()) {
    for(const suffix of types) {
      const key=root+suffix;
      const offsetE=(pitch+8)%12, offsetA=(pitch+3)%12;
      const useA=offsetA<offsetE || (suffix==='sus2' && offsetE>0);
      const offset=shapes[key] ? 0 : useA?offsetA:offsetE;
      const shape=shapes[key] || movable[suffix][Number(useA)];
      const frets=Array.from(shape, f => f==='x' ? -1 : Number(f)+offset);
      const unique=[...new Set(frets.filter(f=>f>0))].sort((a,b)=>a-b);
      let digits=frets.map(f=>unique.indexOf(f)+1);
      if(fingers[key]) digits=Array.from(fingers[key],Number);
      else if(offset) {
        const fixed={
          '':['134211','013331'],m:['134111','013421'],'5':['134000','013400'],
          '7':['131211','013141'],m7:['131111','013121'],sus4:['123411','012341'],
          sus2:['013400','013411'],maj7:['142311','013241']
        };
        digits=Array.from(fixed[suffix][Number(useA)], Number);
      }
      chords[key]={frets,digits,base:Math.max(...frets)>4 ? unique[0] : 1};
    }
  }

  // Time is measured in sixteenth notes.
  const sixStrokes='D-DU-UDU'; // ↓ ↓ ↑ ↑ ↓ ↑, with two skipped eighths
  const patterns = {
    six:   {name:translate('Шестёрка'), seq:sixStrokes},
    splitSix: {name:translate('Делённая шестёрка'),seq:sixStrokes,split:6},
    eight: {name:translate('Восьмёрка'), seq:'D---D--U-U-UD-DU'},
    split: {name:translate('Делённая восьмёрка'),seq:'D---D--U-U-UD-DU',split:7},
    four:  {name:translate('Четвёрка'),seq:'D-DU--U-'},
    muted: {name:translate('Шестёрка с глушением'),seq:'D-XU-UXU'},
    even:  {name:translate('Ровный бой'),seq:'DUDUDUDU'},
    bass:  {name:translate('Бас и аккорд'),seq:'B-D-B-D-'},
    pick:  {name:translate('Перебор'),seq:'B3231323'},
    once:  {name:translate('Один удар'),seq:'D-------'}
  };
  // A phrase is eight editable events shared with the note and tab editors.
  const grooves=[
    [translate('Рок'),'00-07-07'],[translate('Диско'),'08080808'],[translate('Фанк'),'0-780-7-'],
    [translate('Регги'),'--0--70-'],[translate('Пульс'),'0-0-0-0-'],[translate('Восьмые'),'00000000']
  ];
  const intervals={'0':0,'7':7,'8':12};
  function phrase(root,pattern,count) {
    return [...pattern].map(v=>({frets:v==='-'?silence(count):fretsFor(root+intervals[v],count),ticks:2}));
  }
  function bassFromChords(p,pattern) {
    const {strings}=p.bass,low=tunings[strings][0],melody=[],roots=[];
    const rootOf=key=>low+(names.indexOf(key.slice(0,key[1]==='#'?2:1))-low%12+12)%12;
    const items=strum(p);
    for(let i=0;i<items.length;i++){
      const {key,ticks}=items[i],base=rootOf(key);
      const rows=phrase(base,pattern,strings);
      if(ticks<16){
        const second=rootOf(items[++i].key);
        const cut=ticks>=13?Math.floor(ticks/2):Math.ceil(ticks/2);
        const other=phrase(second,pattern,strings);
        rows.splice(cut,8-cut,...other.slice(cut));
        // Land on the new root even if the preset would have a rest here.
        rows[cut].frets=fretsFor(second,strings);
        if(ticks%2){
          // Fit an odd sixteenth boundary into eight editable steps.
          const left=ticks>=13;
          rows[left?cut:cut-1].ticks=1;
          rows[left?cut-1:cut].ticks=1;
          rows[left?cut-2:cut+1].ticks=4;
        }
      }
      roots.push(base);melody.push(...rows);
    }
    if(melody.length>1024)throw Error(translate('Для басовой партии доступно до 128 тактов'));
    return {...p.bass,melody,roots,backing:true};
  }
  function newBass(){
    return {strings:4,melody:phrase(28,grooves[0][1],4),roots:[28],backing:false,guitar:'acoustic'};
  }
  function changeStrings(bass,count){
    if(count===bass.strings)return bass;
    const roots=bass.roots.map(n=>count===4 && n<28?n+12:n);
    const melody=bass.melody.map(({frets,ticks},index)=>{
      if(count===5)return {frets:[-1,...frets],ticks};
      const phraseIndex=Math.floor(index/8);
      const shift=roots[phraseIndex]!==bass.roots[phraseIndex];
      if(!shift && frets[0]<0)return {frets:frets.slice(1),ticks};
      const pitches=frets.flatMap((f,i)=>{
        if(f===-1)return [];
        const n=pitchAt(frets,i);
        return [(n<28 || (shift && n<=53))?n+12:n];
      }).sort((a,b)=>b-a);
      const mapped=silence(4);
      for(const n of pitches){
        const s=tunings[4].findLastIndex((v,i)=>mapped[i]<0 && n>=v && n<=v+22);
        if(s<0)throw Error(translate('Эти ноты нельзя одновременно сыграть на четырёх струнах'));
        mapped[s]=n-tunings[4][s];
      }
      return {frets:mapped,ticks};
    });
    return {...bass,strings:count,roots,melody};
  }
  const defaultProject = () => ({
    version:1,title:translate('Мой трек'),untitled:true,guitar:'acoustic',drive:0,volume:75,bpm:96,
    chordParts:null,noteParts:null,tuningHz:440,withBass:false,piano:null,drums:null,bass:null,pattern:'six',customPatterns:{},sequence:['Am','F','C','G'],melody:[],backing:false
  });
  function getPattern(p) {
    return patterns[p.pattern] || p.customPatterns[p.pattern];
  }
  function patternError({seq,split=0}) {
    if(typeof seq!=='string' || ![8,16].includes(seq.length) || /[^DUXB123-]/.test(seq))
      return translate('Проверьте шаги боя');
    if(!/[^-]/.test(seq))return translate('Добавьте хотя бы один удар');
    if(!Number.isInteger(split) || split<0 || split>=16 || (split*seq.length)%16)
      return translate('Проверьте место смены аккорда');
    const cut=split*seq.length/16;
    if(split && (!/[^-]/.test(seq.slice(0,cut)) || !/[^-]/.test(seq.slice(cut))))
      return translate('Добавьте удары до и после смены аккорда');
    return '';
  }
  function nextId(library) {
    let n=1;
    while(Object.hasOwn(library,'user'+n))n++;
    return 'user'+n;
  }
  function uniqueName(base,library) {
    const used=new Set([...Object.values(patterns),...Object.values(library)].map(x=>x.name.toLowerCase()));
    let name=base;
    for(let n=2;used.has(name.toLowerCase());n++) {
      const suffix=' ('+n+')';
      name=base.slice(0,32-suffix.length)+suffix;
    }
    return name;
  }
  // Flat arrays keep legacy files and MIDI positions stable. Section boundaries
  // are counts of chord cards or note/tab columns, including empty drafts.
  function parts(p,chord){
    return (chord?p.chordParts:p.noteParts)??[chord?{size:p.sequence.length,pattern:p.pattern}:{size:p.melody.length}];
  }
  function groups(p,chord){
    let start=0;
    const items=chord?p.sequence:p.melody;
    return parts(p,chord).map(part=>{
      const from=start;
      start+=part.size;
      return {...part,items:items.slice(from,start)};
    });
  }
  function setGroups(p,chord,rows){
    p[chord?'sequence':'melody']=rows.flatMap(row=>row.items);
    p[chord?'chordParts':'noteParts']=rows.map(({items,name,pattern})=>({
      size:items.length,...(name?{name}:{}),...(chord?{pattern}:{})
    }));
    if(chord)p.pattern=rows[0].pattern;
  }
  function parseParts(p,rows,chord){
    if(rows==null)return null;
    const bad=()=>{throw Error('Invalid guitar parts')};
    if(!Array.isArray(rows)||!rows.length||rows.length>128)bad();
    let size=0;
    const result=rows.map(row=>{
      if(!Number.isInteger(row?.size)||row.size<0)bad();
      if(row.name!==undefined&&(typeof row.name!=='string'||row.name.length>32))bad();
      const pattern=row.pattern??p.pattern;
      if(chord&&(typeof pattern!=='string'||!(Object.hasOwn(patterns,pattern)||Object.hasOwn(p.customPatterns,pattern))))bad();
      size+=row.size;
      return {size:row.size,...(row.name?{name:row.name}:{}),...(chord?{pattern}:{})};
    });
    if(size!==(chord?p.sequence:p.melody).length)bad();
    return result;
  }
  function portable(p) {
    const ids=new Set([p.pattern,...parts(p,true).map(row=>row.pattern)]);
    const customPatterns=Object.fromEntries([...ids].filter(k=>p.customPatterns[k]).map(k=>[k,p.customPatterns[k]]));
    return {...p,customPatterns};
  }
  function mergeLibrary(project,library) {
    const merged={...library},ids=new Map();
    function mapId(id){
      if(ids.has(id))return ids.get(id);
      const used=project.customPatterns[id];
      if(!used)return id;
      const match=Object.entries(merged).find(([,item])=>{
        const suffix=item.name.match(/ \(\d+\)$/)?.[0];
        return (item.name===used.name||suffix&&item.name===used.name.slice(0,32-suffix.length)+suffix)&&
          item.seq===used.seq&&(item.split||0)===(used.split||0);
      });
      const next=match?.[0]||nextId(merged);
      if(!merged[next])merged[next]={...used,name:uniqueName(used.name,merged)};
      ids.set(id,next);
      return next;
    }
    const pattern=mapId(project.pattern);
    const chordParts=project.chordParts?.map(row=>({...row,pattern:mapId(row.pattern)}))??null;
    return {...project,pattern,chordParts,customPatterns:merged};
  }
  function bars(p,override){
    const result=[];
    let slot=0;
    const rows=override?[{size:p.sequence.length}]:parts(p,true);
    for(const row of rows){
      const pattern=override||patterns[row.pattern]||p.customPatterns[row.pattern];
      const end=slot+row.size;
      while(slot<end){
        const entry=p.sequence[slot];
        if(typeof entry!=='string'){
          result.push({slot,keys:[entry.first,entry.second],pattern:entry.beat,local:true});
          slot++;
        }else{
          const bar={slot,keys:[entry],pattern,local:false};
          slot++;
          if(pattern.split&&slot<end&&typeof p.sequence[slot]==='string')bar.keys.push(p.sequence[slot++]);
          result.push(bar);
        }
      }
    }
    return result;
  }
  function strum(p) {
    const items=[];
    for(const {slot,keys,pattern,local} of bars(p)){
      const length=16/pattern.seq.length;
      const cut=keys.length===2?pattern.split:16;
      for(const [j,key] of keys.entries()){
        const from=j ? cut : 0, to=j ? 16 : cut;
        const hits=[];
        for(let i=0;i<pattern.seq.length;i++){
          const t=i*length, stroke=pattern.seq[i];
          if(t>=from && t<to && stroke!=='-') hits.push({t:t-from,stroke,index:i});
        }
        items.push({key,frets:chords[key].frets,hits,ticks:to-from,pattern,
          slot:local?slot:slot+j,part:local&&keys.length===2?j:null,barOffset:local?from:0});
      }
    }
    return items;
  }
  const size=items=>items.reduce((sum,x)=>sum+x.ticks,0);
  function newPiano(){
    return {bars:[[]],volume:80,sustain:false,chords:false,bass:false,melody:false};
  }
  function parsePiano(data){
    if(!data||typeof data!=='object'||Array.isArray(data))throw Error('Invalid piano track');
    const piano={...newPiano(),...data};
    const valid=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;
    const invalid=()=>{throw Error('Invalid piano track')};
    if(!Array.isArray(piano.bars)||!valid(piano.bars.length,1,128)||!valid(piano.volume,0,100)||
       !['sustain','chords','bass','melody'].every(k=>typeof piano[k]==='boolean'))invalid();
    let count=0;
    const bars=piano.bars.map(bar=>{
      if(!Array.isArray(bar)||bar.length>128||(count+=bar.length)>4096)invalid();
      const last=new Map();
      return bar.map(n=>{
        if(!n||!valid(n.pitch,21,108)||!valid(n.start,0,15)||!valid(n.ticks,1,16-n.start)||
           !valid(n.velocity??90,1,127))invalid();
        return {pitch:n.pitch,start:n.start,ticks:n.ticks,velocity:n.velocity??90};
      }).sort((a,b)=>a.start-b.start).map(n=>{
        if(last.get(n.pitch)>n.start)invalid();
        last.set(n.pitch,n.start+n.ticks);
        return n;
      });
    });
    const {volume,sustain,chords,bass,melody}=piano;
    return {bars,volume,sustain,chords,bass,melody};
  }
  function pianoFromChords(p){
    return bars(p).map(({keys,pattern})=>keys.flatMap((key,i)=>{
      const frets=chords[key].frets;
      const pitches=new Set(frets.flatMap((f,s)=>f<0?[]:[60+pitchAt(frets,s)%12]));
      const start=i?pattern.split:0,end=i||keys.length===1?16:pattern.split;
      return [...pitches].map(pitch=>({pitch,start,ticks:end-start,velocity:90}));
    }));
  }
  function score(p,mode) {
    const bass=p.guitar==='bass';
    const isChords=!bass && mode==='chords';
    const rhythm=strum(p);
    const keys=mode==='piano',kit=mode==='drums'||keys,d=keys?p.piano:p.drums;
    const pianoLength=(keys||d?.piano&&kit)&&p.piano?.bars.some(b=>b.length)?p.piano.bars.length*16:0;
    const main=kit?[]:bass?p.bass.melody:isChords?rhythm:p.melody;
    const total=kit?Math.ceil(Math.max(pianoLength,keys&&p.drums?.enabled?p.drums.bars.length*16:0,d.bars.length*16,d.chords?size(rhythm):0,
      d.bass&&p.bass?size(p.bass.melody):0,d.melody?size(p.melody):0)/16)*16:size(main);
    const events=[],offsets=[];
    function append(items,track,repeat=false,instrument=p.guitar) {
      if(!items.length) return;
      let start=0;
      do {
        for(const [i,item] of items.entries()) {
          if(start>=total) break;
          if(track==='main') offsets.push(start);
          const hits=item.hits || [{t:0,stroke:'N'}];
          for(const {t,stroke,index} of hits) {
            if(start+t>=total) break;
            events.push({time:start+t,track,i,stroke,index,frets:item.frets,
              instrument,
              length:Math.min(item.ticks-t,total-start-t)});
          }
          start+=item.ticks;
        }
      } while(repeat && start<total);
    }
    const guitar=bass?p.bass.guitar:p.guitar;
    if(kit){
      for(let t=0;t<total;t+=16){offsets.push(t);main.push({ticks:16})}
      if(pianoLength && p.piano.volume){
        for(let base=0;base<total;base+=16){
          const bar=p.piano.bars[(base/16)%p.piano.bars.length];
          const next=new Map();
          for(const n of [...bar].sort((a,b)=>b.start-a.start)){
            const end=p.piano.sustain?(next.get(n.pitch)??16):n.start+n.ticks;
            events.push({time:base+n.start,track:'piano',stroke:'P',pitch:n.pitch,
              velocity:n.velocity,level:p.piano.volume,length:end-n.start});
            next.set(n.pitch,n.start);
          }
        }
      }
      if(d.chords)append(rhythm,'backing',true,guitar);
      if(d.bass&&p.bass)append(p.bass.melody,'bassline',true,'bass');
      if(d.melody)append(p.melody,'lead',true,guitar);
    }else{
      append(main,'main');
      if(!bass && p.withBass && p.bass)append(p.bass.melody,'bassline',true,'bass');
      if(!isChords && (bass?p.bass.backing:p.backing))append(rhythm,'backing',true,guitar);
    }
    if(p.drums&&((kit&&!keys)||p.drums.enabled))Drums.append(p.drums,total,events);
    events.sort((a,b)=>a.time-b.time);
    if(!kit&&!bass&&Number.isInteger(p.soloPart)){
      const rows=parts(p,isChords),row=rows[p.soloPart];
      if(!row||!row.size)return {events:[],offsets:[],total:0,main:[]};
      const index=rows.slice(0,p.soloPart).reduce((sum,r)=>sum+r.size,0);
      const first=isChords?main.findIndex(item=>item.slot===index):index;
      const after=isChords?main.findIndex(item=>item.slot>=index+row.size):index+row.size;
      const end=after<0?main.length:after;
      const from=offsets[first],to=offsets[end]??total;
      const clip=events.filter(e=>e.time>=from&&e.time<to).map(e=>({...e,time:e.time-from,
        ...(e.length?{length:Math.min(e.length,to-e.time)}:{})}));
      return {events:clip,offsets:offsets.slice(first,end).map(t=>t-from),total:to-from,
        firstIndex:first,main:main.slice(first,end)};
    }
    return {events,offsets,total,main};
  }
  // Web Audio and MIDI share the same picking order and delays in seconds.
  function attack({frets,stroke},step) {
    const strings=frets.flatMap((f,i)=>f>=0?[i]:[]);
    if(stroke==='U')return {order:strings.slice(-4).reverse(),spacing:Math.min(step*.12,.008)};
    if(stroke==='D')return {order:strings,spacing:Math.min(step*.12,.012)};
    if(stroke==='B')return {order:strings.slice(0,1),spacing:0};
    if('123'.includes(stroke))return {order:strings.slice(-Number(stroke)).slice(0,1),spacing:0};
    return {order:stroke==='X'?[]:strings,spacing:0};
  }
  function parseCard(card){
    const valid=key=>typeof key==='string' && Object.hasOwn(chords,key);
    if(valid(card))return card;
    const beat=card?.beat;
    if(!valid(card?.first)||!valid(card?.second)||!beat?.split||patternError(beat)||
       typeof beat.name!=='string'||!beat.name.trim()||beat.name.length>32)
      throw Error(translate('Некорректный аккорд или бой'));
    return {first:card.first,second:card.second,beat:{name:beat.name.trim(),seq:beat.seq,split:beat.split}};
  }
  function parse(data) {
    const p=defaultProject();
    const inRange=(n,lo,hi)=>Number.isInteger(n) && n>=lo && n<=hi;
    const custom=data?.customPatterns===undefined?{}:data.customPatterns;
    if(!custom || typeof custom!=='object' || Array.isArray(custom))throw Error(translate('Некорректная библиотека'));
    const library={};
    for(const [id,item] of Object.entries(custom)) {
      if(!/^user[1-9][0-9]*$/.test(id) || typeof item?.name!=='string' || !item.name.trim() ||
        item.name.length>32 || patternError(item))throw Error(translate('Некорректный бой'));
      library[id]={name:item.name.trim(),seq:item.seq,split:item.split||0};
    }
    if(data?.version!==1 || typeof data.title!=='string' || !data.title.trim() ||
      !['acoustic','electric','bass'].includes(data.guitar) || !inRange(data.drive,0,100) ||
      (data.tuningHz!==undefined&&!inRange(data.tuningHz,392,493))||
      (data.withBass!==undefined&&typeof data.withBass!=='boolean')||
      !inRange(data.volume,0,100) || !inRange(data.bpm,40,240) ||
      typeof data.pattern!=='string' || !(Object.hasOwn(patterns,data.pattern)||Object.hasOwn(library,data.pattern)) ||
      typeof data.backing!=='boolean' ||
      !Array.isArray(data.sequence) || data.sequence.length>256 ||
      !Array.isArray(data.melody) || data.melody.length>1024 ||
      !data.melody.every(m=>[1,2,4,8,16].includes(m?.ticks) && Array.isArray(m.frets) &&
        m.frets.length===6 && m.frets.every(f=>inRange(f,-1,22)))) throw Error(translate('Некорректный файл проекта'));
    for(const k in p)if(data[k]!==undefined)p[k]=data[k];
    p.sequence=data.sequence.map(parseCard);
    p.piano=data.piano==null?null:parsePiano(data.piano);
    p.drums=data.drums==null?null:Drums.parse(data.drums);
    p.bass=null;
    if(data.bass!=null || data.guitar==='bass'){
      const b=data.bass;
      if(![4,5].includes(b?.strings) || !['acoustic','electric'].includes(b.guitar) ||
        typeof b.backing!=='boolean'|| !Array.isArray(b.melody)||b.melody.length>1024 ||
        !b.melody.every(m=>[1,2,4,8,16].includes(m?.ticks)&&Array.isArray(m.frets)&&
          m.frets.length===b.strings && m.frets.every(f=>inRange(f,-1,22))) ||
        !Array.isArray(b.roots)||b.roots.length>128||!b.roots.every(n=>inRange(n,tunings[b.strings][0],53)))
        throw Error(translate('Некорректная басовая партия'));
      p.bass={strings:b.strings,melody:b.melody.map(({frets,ticks})=>({frets,ticks})),
        roots:b.roots,backing:b.backing,guitar:b.guitar};
    }
    p.customPatterns=library;
    p.chordParts=parseParts(p,data.chordParts,true);
    p.noteParts=parseParts(p,data.noteParts,false);
    if(p.chordParts)p.pattern=p.chordParts[0].pattern;
    p.title=p.title.trim().slice(0,60);
    p.untitled=data.untitled!==false&&['Мой трек','My track'].includes(p.title);
    if(p.untitled)p.title=translate('Мой трек');
    p.melody=p.melody.map(({ticks,frets})=>({ticks,frets}));
    return p;
  }
  // A single part can be reopened as a normal project. Other parts cannot
  // leak into playback through a remembered backing or mixer switch.
  function tracks(p){
    const available={chords:p.sequence.length,melody:p.melody.length,bass:p.bass?.melody.length,
      piano:p.piano?.bars.some(bar=>bar.length),drums:p.drums};
    return Object.keys(available).filter(part=>available[part]);
  }
  function isolate(p,part,label=part){
    if(!tracks(p).includes(part))throw Error('Missing track');
    const guitar=p.guitar==='bass'?p.bass.guitar:p.guitar;
    const project={...defaultProject(),title:p.title.slice(0,57-label.length)+' — '+label,
      untitled:false,bpm:p.bpm,volume:p.volume,sequence:[],guitar};
    if(part==='chords'||part==='melody'){
      project.drive=p.drive;project.tuningHz=p.tuningHz;
      if(part==='chords'){
        project.chordParts=p.chordParts;project.pattern=p.pattern;project.sequence=p.sequence;project.customPatterns=portable(p).customPatterns;
      }else {project.melody=p.melody;project.noteParts=p.noteParts;}
    }else if(part==='bass'){
      project.guitar='bass';project.bass={...p.bass,backing:false};
    }else{
      project[part]={...p[part],chords:false,bass:false,melody:false};
      if(part==='drums')Object.assign(project.drums,{enabled:false,piano:false});
    }
    const mode=part==='melody'?'tabs':part==='bass'?'groove':part;
    return {project:parse(project),mode,loopEnabled:false};
  }
  return {parts,groups,setGroups,tracks,isolate,newPiano,parsePiano,pianoFromChords,tuning,tunings,pitchAt,grooves,phrase,newBass,bassFromChords,changeStrings,names,russian,note,silence,fretsFor,common,types,chords,patterns,getPattern,patternError,nextId,uniqueName,portable,mergeLibrary,defaultProject,bars,strum,size,score,attack,parse};
})();
