'use strict';

// Standard MIDI File type 1. The first track carries tempo and metre.
const Midi=(()=>{
  const ppq=480, unit=ppq/4;
  const text=s=>new TextEncoder().encode(s);
  function variable(n) {
    const out=[n&127];
    while((n>>>=7)>0)out.unshift(128|(n&127));
    return out;
  }
  function chunk(name,data) {
    const n=data.length;
    return Uint8Array.from([...text(name),n>>>24,n>>>16,n>>>8,n,...data]);
  }
  function track(name,events,end) {
    const title=text(name);
    const bytes=[0,255,3,...variable(title.length),...title];
    let last=0;
    for(const [at,...data] of events.sort((a,b)=>a[0]-b[0])){
      bytes.push(...variable(at-last),...data);
      last=at;
    }
    bytes.push(...variable(end-last),255,47,0);
    return chunk('MTrk',bytes);
  }
  function encode(project,score) {
    const end=score.total*unit,step=15/project.bpm;
    const tempo=Math.round(60000000/project.bpm);
    const tracks=[track(project.title,[
      [0,255,81,3,tempo>>>16,tempo>>>8,tempo],
      [0,255,88,4,4,2,24,8]
    ],end)];
    // General MIDI program numbers are zero-based in the file.

    const percussion=[];
    for(const role of ['main','backing','bassline','lead']) {
      const events=score.events.filter(e=>e.track===role);
      if(!events.length)continue;
      const instrument=events[0].instrument||project.guitar;
      const bass=instrument==='bass';
      const program=bass?33:instrument==='acoustic'?25:project.guitar==='bass'||project.drive===0?27:project.drive<50?29:30;
      const backing=role==='backing';
      const melody=events[0].stroke==='N';
      const channel={main:0,backing:1,bassline:2,lead:3}[role];
      const notes=[],ringing=new Map();
      for(const event of events) {
        const {stroke,time,length,frets}=event;
        const start=time*unit;
        if(stroke==='X') {
          for(const n of ringing.values())n.off=Math.min(n.off,start);
          ringing.clear();
          // A short side stick on the General MIDI percussion channel.
          percussion.push([start,0x99,37,backing?48:78],[start+48,0x89,37,0]);
          continue;
        }
        const {order,spacing}=Music.attack(event,step);
        const base=stroke==='U'?70:stroke==='D'?88:96;
        order.forEach((s,j)=>{
          const on=start+Math.round(j*spacing*unit/step);
          const prev=ringing.get(s);
          if(prev)prev.off=Math.min(prev.off,on);
          const velocity=Math.round((base+(j===0?5:0)+(event.index===0?6:0))*(backing ? .68 : 1));
          const n={on,off:start+length*unit,pitch:Music.pitchAt(frets,s),velocity};
          notes.push(n);
          ringing.set(s,n);
        });
      }
      const messages=[[0,0xc0|channel,program]];
      if(!bass && project.tuningHz && project.tuningHz!==440){
        // Set the bend range explicitly to two semitones on guitar channels only.
        const bend=Math.max(0,Math.min(16383,Math.round(8192+4096*12*Math.log2(project.tuningHz/440))));
        for(const [cc,v] of [[101,0],[100,0],[6,2],[38,0],[101,127],[100,127]])
          messages.push([0,0xb0|channel,cc,v]);
        messages.push([0,0xe0|channel,bend&127,bend>>7],[end,0xe0|channel,0,64]);
      }
      // A unison on two tab strings has one MIDI pitch on this channel.
      const lastAt=new Map();
      for(const n of notes) {
        if(lastAt.get(n.pitch)===n.on)continue;
        lastAt.set(n.pitch,n.on);
        messages.push([n.on,0x90|channel,n.pitch,n.velocity],[n.off,0x80|channel,n.pitch,0]);
      }
      tracks.push(track(bass?'Bass':melody?'Melody':'Chords',messages,end));
    }
    const keys=[];
    for(const e of score.events)if(e.track==='piano'){
      keys.push([e.time*unit,0x94,e.pitch,e.velocity],[(e.time+e.length)*unit,0x84,e.pitch,0]);
    }
    if(keys.length)tracks.push(track('Piano',[[0,0xc4,0],[0,0xb4,7,Math.round(project.piano.volume*1.27)],...keys],end));
    const kit=[];
    let openHat;
    for(const ev of score.events){
      if(ev.track!=='drums')continue;
      const start=Math.round(ev.time*unit);
      if((ev.row===2||ev.row===3)&&openHat)openHat[0]=Math.min(openHat[0],start);
      const off=[Math.min(end,start+(ev.row===3?480:60)),0x89,ev.note,0];
      if(ev.row===3)openHat=off;
      kit.push([start,0x99,ev.note,ev.velocity],off);
    }
    if(kit.length)tracks.push(track('Drums',kit,end));
    if(percussion.length) tracks.push(track('Mutes',percussion,end));
    const header=chunk('MThd',[0,1,0,tracks.length,ppq>>>8,ppq]);
    const file=new Uint8Array(header.length+tracks.reduce((sum,t)=>sum+t.length,0));
    let offset=0;
    for(const part of [header,...tracks]){file.set(part,offset);offset+=part.length}
    return file;
  }
  return {encode};
})();
