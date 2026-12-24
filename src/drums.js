'use strict';
const Drums=(()=>{
  // Each bar is eight lanes of sixteen velocity steps. 0 is silence.
  const notes=[36,38,42,46,48,41,51,49];
  const keys='ASDFGHJK';
  const names=[['Kick','Бочка'],['Snare','Малый'],['Closed hat','Закр. хэт'],['Open hat','Откр. хэт'],
    ['High tom','Выс. том'],['Floor tom','Нап. том'],['Ride','Райд'],['Crash','Крэш']];
  const empty=()=>notes.map(()=>Array(16).fill(0));
  const grooves=[
    ['Rock','Рок','3-------2-2-----','----3-------3---','3-2-2-2-3-2-2-2-'],
    ['Pop','Поп','3-----2-2-------','----3-------3---','3-1-2-1-3-1-2---','--------------2-'],
    ['Funk','Фанк','3--2--2---2--2--','----3--1-1--3--1','31213121312131--','--------------2-'],
    ['Disco','Диско','3---2---3---2---','----3-------3---','2---2---2---2---','--2---2---2---2-'],
    ['Half-time','Халфтайм','3----2----2--2--','--------3------1','3-212-213-212-21'],
    ['Punk','Панк','3-2---2-3-2-----','----3-------3---','2-2-2-2-2-2-2-2-',null,null,null,null,'3---------------'],
    ['Shuffle','Шаффл','3-----2-3------2','----3-------3---',null,null,null,null,'3-1-2-123-1-2-12'],
    ['Bossa nova','Босанова','2-----1-2-----1-','2--2--2---2--2--','2-1-2-1-2-1-2-1-'],
    ['Tom fill','Сбивка на томах','3-------2-------','----3-12------23','3-2-2-----------',null,'--------32-1----','----------2-32--',null,'3---------------'],
    ['Snare roll','Дробь','3---2---3-------','----3---11221233','3-2-2-2---------',null,null,null,null,'3---------------'],
    ['Empty','Пустой такт']
  ];
  function preset(index){
    return empty().map((row,r)=>row.map((_,s)=>Number(grooves[index][r+2]?.[s])||0));
  }
  function create(){
    return {kit:0,bars:[preset(0)],swing:0,volume:80,levels:notes.map(()=>85),
      muted:notes.map(()=>false),solo:-1,piano:false,chords:false,bass:false,melody:false,enabled:false};
  }
  function parse(d){
    const range=(x,max,min=0)=>Number.isInteger(x)&&x>=min&&x<=max;
    const lanes=a=>Array.isArray(a)&&a.length===8;
    if(!range(d?.kit,1)||!range(d.swing,65)||!range(d.volume,100)||!range(d.solo,7,-1)||
       !['enabled','chords','bass','melody'].every(k=>typeof d[k]==='boolean')||
       !lanes(d.levels)||!d.levels.every(v=>range(v,100))||!lanes(d.muted)||!d.muted.every(v=>typeof v==='boolean')||
       !Array.isArray(d.bars)||!range(d.bars.length,128,1)||!d.bars.every(bar=>lanes(bar)&&
        bar.every(row=>Array.isArray(row)&&row.length===16&&row.every(v=>range(v,3)))&&
        bar[2].every((v,s)=>!v||!bar[3][s])))throw Error('Invalid drum track');
    return Object.fromEntries(Object.keys(create()).map(key=>[key,key==="piano"?d.piano===true:d[key]]));
  }
  function hit(d,row,level,time=0,alt=false,live=false){
    const velocity=Math.round([0,47,94,124][level]*d.levels[row]/85*d.volume/85);
    const variation=row===1&&level===1?11:row<3 && (level===1||level===2&&alt)?8+row:row;
    return {track:'drums',stroke:'kit',kit:d.kit,row,sample:variation,note:notes[row],time,
      velocity:Math.min(127,velocity),live};
  }
  const position=(d,t)=>t+(t%2?d.swing/200:0);
  function nearest(d,t){
    const step=Math.floor(t);
    const mid=(position(d,step)+position(d,step+1))/2;
    return (t<mid?step:step+1)%(16*d.bars.length);
  }
  function append(d,total,events){
    for(let i=0;i<total;i++){
      const s=i%16,bar=d.bars[Math.floor(i/16)%d.bars.length],time=position(d,i);
      if(time>=total)continue;
      for(let r=0;r<8;r++){
        const level=bar[r][s];
        if(!level||d.muted[r]||d.solo>=0&&d.solo!==r)continue;
        const ev=hit(d,r,level,time,!!((i^(i>>1))&1));
        if(ev.velocity)events.push(ev);
      }
    }
  }
  return {create,parse,preset,empty,hit,append,position,nearest,notes,keys,names,grooves};
})();
