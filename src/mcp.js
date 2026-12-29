'use strict';
// Build and validate the entire edit before committing it to the UI.
const StudioEdit=(()=>{
  const drumNames=['rock','pop','funk','disco','half-time','punk','shuffle','bossa','fill','roll','empty'];
  const lanes=['kick','snare','closedHat','openHat','highTom','floorTom','ride','crash'];
  const grooves=['rock','disco','funk','reggae','pulse','eighths'];
  function steps(items,count){
    return items.map(({pitch,frets,ticks=2})=>{
      if(frets&&frets.length!==count)throw Error('Expected '+count+' frets per step');
      return {ticks,frets:frets??(pitch?Music.fretsFor(pitch,count):Music.silence(count))};
    });
  }
  function drums(old,options){
    const d=old??Drums.create();
    for(const key of ['volume','swing','enabled','chords','bass','melody','piano'])
      if(options[key]!==undefined)d[key]=options[key];
    if(options.kit)d.kit=options.kit==='electronic'?1:0;
    if(options.bars)d.bars=options.bars.map(spec=>{
      const bar=spec.preset?Drums.preset(drumNames.indexOf(spec.preset)):Drums.empty();
      lanes.forEach((lane,i)=>{
        if(!spec[lane])return;
        if(!/^[0123]{16}$/.test(spec[lane]))throw Error(lane+' requires 16 digits (0 to 3)');
        bar[i]=Array.from(spec[lane],Number);
      });
      for(let i=0;i<16;i++){
        if(!bar[2][i]||!bar[3][i])continue;
        if(spec.closedHat&&spec.openHat)throw Error('Open and closed hats conflict on step '+(i+1));
        bar[spec.openHat?2:3][i]=0;
      }
      return bar;
    });
    return d;
  }
  function apply(original,mode,tool,args){
    if(!Object.keys(args).length)throw Error('Provide at least one edit');
    let a=args;
    switch(tool){
      case 'set_chords':a={...args,view:'chords'};break;
      case 'create_strum':a={strum:args,view:'chords'};break;
      case 'set_melody':a={...args,view:'notes'};break;
      case 'set_tabs':a=args.target==='bass'?{bass:{tabs:args.tabs},view:'bass'}:{tabs:args.tabs,view:'tabs'};break;
      case 'set_bassline':a={bass:args,view:'bass'};break;
      case 'set_drums':a={drums:args,view:'drums'};break;
      case 'set_instrument':case 'set_tempo':case 'arrange':break;
      default:throw Error('Unknown command');
    }
    const p=structuredClone(original);
    for(const key of ['bpm','drive','volume','backing','tuningHz','withBass'])if(a[key]!==undefined)p[key]=a[key];
    if(a.title){p.title=a.title;p.untitled=false}
    const guitar=p.guitar==='bass'?p.bass.guitar:p.guitar;
    const voice=a.guitar&&a.guitar!=='bass'?a.guitar:guitar;
    if(a.pattern&&a.strum)throw Error('Choose a pattern or create a strum, not both');
    if(a.pattern){
      if(a.pattern!==p.pattern&&!Object.hasOwn(Music.patterns,a.pattern))throw Error('Choose a preset or the active pattern');
      p.pattern=a.pattern;
    }
    if(a.strum){
      const reason=Music.patternError(a.strum);
      if(reason)throw Error(reason);
      p.pattern=Music.nextId(p.customPatterns);
      p.customPatterns[p.pattern]={...a.strum,name:Music.uniqueName(a.strum.name,p.customPatterns)};
    }
    if(!Object.hasOwn(Music.patterns,p.pattern)&&!Object.hasOwn(p.customPatterns,p.pattern))throw Error('Unknown pattern ID');
    if(a.chords)p.sequence=a.chords.map(entry=>{
      const keys=entry.split('|').map(k=>k.trim());
      if(keys.length>2||keys.some(k=>!Object.hasOwn(Music.chords,k)))throw Error('Invalid chord: '+entry);
      if(keys.length===1)return keys[0];
      const beat=Music.getPattern(p);
      return {first:keys[0],second:keys[1],beat:beat.split?beat:p.pattern==='eight'?Music.patterns.split:Music.patterns.splitSix};
    });
    if(a.chords)p.chordParts=null;
    if(a.notes||a.tabs)p.noteParts=null;
    if(a.strum||a.pattern)for(const row of p.chordParts||[])row.pattern=p.pattern;
    if(a.chordParts)p.chordParts=a.chordParts.map(row=>({...row,pattern:row.pattern??p.pattern}));
    if(a.noteParts)p.noteParts=a.noteParts;
    if(a.notes&&a.tabs)throw Error('Notes and tabs share a track');
    if(a.notes||a.tabs)p.melody=steps(a.notes??a.tabs,6);
    let view=a.view??(a.drums?'drums':a.piano?'piano':a.guitar==='bass'?'bass':a.guitar?'chords':a.bass?'bass':
      a.notes?'notes':a.tabs?'tabs':a.chords||a.strum||a.pattern?'chords':mode);
    const bassView=view==='bass'||view==='groove'||(original.guitar==='bass'&&!a.view&&!a.guitar&&!a.notes&&!a.tabs&&['tabs','notes','drums'].includes(view));
    if(a.bass||bassView){
      const b=a.bass??{};
      if(b.groove&&b.notes)throw Error('Choose bass notes or a groove');
      p.bass??=Music.newBass();
      if(b.strings && (b.notes||b.groove))p.bass.strings=b.strings;
      else if(b.strings)p.bass=Music.changeStrings(p.bass,b.strings);
      if(b.groove){
        if(!p.sequence.length)throw Error('Add chords first');
        p.bass=Music.bassFromChords(p,Music.grooves[grooves.indexOf(b.groove)][1]);
      }
      if(b.notes||b.tabs){
        p.bass.melody=steps(b.notes??b.tabs,p.bass.strings);
        p.bass.roots=Array.from({length:Math.ceil(p.bass.melody.length/8)},(_,i)=>{
          const f=p.bass.melody[i*8].frets,s=f.findIndex(n=>n>=0);
          return s<0?28:Math.min(53,Music.pitchAt(f,s));
        });
      }
      if(b.backing!==undefined)p.bass.backing=b.backing;
    }
    if(p.bass)p.bass.guitar=voice;
    p.guitar=bassView?'bass':voice;
    if(view==='bass')view=tool==='set_tabs'?'tabs':'groove';
    if(a.piano||view==='piano'){
      const opts={...a.piano};
      if(opts.fromChords){
        if(opts.bars||!p.sequence.length)throw Error('Provide chords without piano bars');
        opts.bars=Music.pianoFromChords(p);
      }
      p.piano=Music.parsePiano({...p.piano,...opts});
    }
    if(a.drums?.piano&&!p.piano?.bars.some(b=>b.length))throw Error('Create piano notes first');
    if(a.drums||view==='drums')p.drums=drums(p.drums,a.drums??{});
    if(a.withBass&&!p.bass?.melody.length)throw Error('Create a bassline first');
    if(a.drums?.bass&&!p.bass?.melody.length)throw Error('Create a bassline first');
    if(a.drums?.melody&&!p.melody.length)throw Error('Create a melody first');
    if(a.drums?.chords&&!p.sequence.length)throw Error('Create chords first');
    if(!p.sequence.length){p.backing=false;if(p.bass)p.bass.backing=false}
    return {project:Music.parse(p),view};
  }
  return {apply};
})();
