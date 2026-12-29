'use strict';

// The audio clock drives the score. The shorter UI timer only paints the playhead.
function createPlayer(project, getMode, display, status, fail) {
  const translate=typeof tr==="function"?tr:s=>s;
  let run=null,version=0,position=0,paused=false;
  let loop=false,click=false;
  function cancel() {
    version++;
    if(run) {
      clearInterval(run.timer);
      cancelAnimationFrame(run.frame);
    }
    run=null;
    Sound.live?.stop();
    status(false,false);
  }
  function stop() {
    cancel();position=0;paused=false;
    display(0,null,false);
  }
  function locate(r) {return Math.max(0,(r.rig.ctx.currentTime-r.origin)/r.step)}
  function paint() {
    const r=run;
    if(!r?.ready) return;
    const time=locate(r),total=r.score.total;
    if(time>=total*r.endCycle && !loop) {
      stop();
      return;
    }
    const current=time%total;
    display(current,r.score,r.preview,Math.floor(time/total));
    r.frame=requestAnimationFrame(paint);
  }
  function schedule() {
    const r=run;
    if(!r?.ready)return;
    const ahead=locate(r)+.1/r.step,events=r.score.events,total=r.score.total;
    while(r.cycle*total<ahead) {
      const base=r.cycle*total;
      r.scheduledUntil=ahead-base;
      while(r.eventIndex<events.length && events[r.eventIndex].time+base<ahead) {
        const ev=events[r.eventIndex++];
        const at=r.origin+(ev.time+base)*r.step;
        if(at>=r.rig.ctx.currentTime-.035) r.rig.play(ev,at,r.step,r.guitar);
      }
      while(r.beat<total && r.beat+base<ahead) {
        const at=r.origin+(r.beat+base)*r.step;
        if(click && !r.preview && at>=r.rig.ctx.currentTime-.035)
          r.rig.play({stroke:'click',strong:r.beat%16===0},at,r.step,r.guitar);
        r.beat+=4;
      }
      if(base+total>=ahead || !loop)break;
      r.eventIndex=0;r.beat=0;r.cycle++;
    }
  }
  async function start(preview=false,at=0) {
    cancel();
    const p=project();
    const score=preview ? Music.score({...p,soloPart:null,chordParts:null,withBass:false,drums:null,sequence:preview},'chords') : Music.score(p,getMode());
    if(!score.total) return fail(p.guitar==='bass'?translate('Добавьте басовую фразу или ноту'):translate('Добавьте аккорд или ноту, чтобы начать'));
    if(at>=score.total) at=0;
    const token=version;
    try {
      const rig=Sound.unlock(p);
      const r=run={preview:!!preview,selection:preview,guitar:p.guitar,rig,score,step:15/p.bpm,cycle:0,endCycle:1,ready:false};
      status(true,r.preview);
      if(getMode()==='drums')await Sound.warmKit(p.drums.kit);
      await Sound.warm(r.guitar,score.events);
      if(token!==version) return;
      r.origin=rig.ctx.currentTime+.035-at*r.step;
      r.eventIndex=score.events.findIndex(e=>e.time>=at-.001);
      if(r.eventIndex<0) r.eventIndex=score.events.length;
      // Reconstruct held notes when resuming or seeking into a long chord.
      if(at>0) {
        const found=new Set();
        for(let i=r.eventIndex-1;i>=0;i--) {
          const ev=score.events[i];
          if(ev.track==='piano'){
            if(at<ev.time+ev.length)rig.play(ev,rig.ctx.currentTime+.035,r.step,r.guitar,(at-ev.time)*r.step);
            continue;
          }
          if(ev.track==='drums'||found.has(ev.track))continue;
          found.add(ev.track);
          if(at<ev.time+ev.length)
            rig.play(ev,rig.ctx.currentTime+.035,r.step,r.guitar,(at-ev.time)*r.step);

        }
      }
      r.beat=Math.ceil(at/4)*4;
      r.ready=true;
      schedule();r.timer=setInterval(schedule,22);
      paint();
    } catch(e) {
      console.error(e);stop();fail(translate('Не удалось запустить звук. Попробуйте открыть Riffroom в Edge или Chrome.'));
    }
  }
  async function audition(frets,chord=false,overlap=false,tuningHz=null) {
    if(run && !overlap) stop();
    if(!overlap) {version++;Sound.live?.stop()}
    const token=version;
    try {
      const p=project(),rig=Sound.unlock(tuningHz?{...p,tuningHz}:p);
      const ev={frets,track:overlap?'live':'preview',stroke:chord?'D':'N',length:14};
      await Sound.warm(p.guitar,[ev]);
      if(token!==version)return;
      rig.play(ev,rig.ctx.currentTime+.004,.16,p.guitar);
    } catch(e) {console.error(e);fail(translate('Не удалось проиграть звук'))}
  }
  function toggle() {
    if(run && !run.preview) {
      if(run.ready) position=locate(run)%run.score.total;
      paused=true;
      cancel();
      return;
    }
    start(false,paused?position:0);
  }
  function seek(t) {
    const playing=run && !run.preview;
    cancel();position=t;paused=true;
    display(t,Music.score(project(),getMode()),false);
    if(playing) start(false,t);
  }
  // Replace only future hits. Keep the audio clock running during live edits.
  function sync(){
    if(!run?.ready||run.preview)return;
    const score=Music.score(project(),getMode());
    if(score.total!==run.score.total)return refresh();
    const next=run.scheduledUntil??0;
    run.score=score;
    run.eventIndex=score.events.findIndex(ev=>ev.time>=next);
    if(run.eventIndex<0)run.eventIndex=score.events.length;
  }
  function refresh() {
    if(run) start(run.selection,run.ready?locate(run)%run.score.total:0);
  }
  return {
    stop,toggle,start,seek,refresh,sync,audition,
    setLoop(value) {
      loop=value;
      if(!value && run?.ready)run.endCycle=Math.floor(locate(run)/run.score.total)+1;
    },
    setClick:value=>click=value,
    get tick(){return run?.ready?locate(run)%run.score.total:0},
    get preview(){return run?.preview},get playing(){return !!run}
  };
}
