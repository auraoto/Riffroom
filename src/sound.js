'use strict';

const Sound=(() => {
  let context,live,decoder;
  const library=new Map(),available={};
  for(const name of ['acoustic','electric','bass','piano','pianoForte']) {
    available[name]=Object.keys(samples[name]).map(Number);
  }
  function nearest(name,n) {
    return available[name].reduce((a,b)=>Math.abs(n-b)<Math.abs(n-a)?b:a);
  }
  async function decode(name,pitch) {
    const key=name+pitch;
    if(!library.has(key)) {
      decoder??=new OfflineAudioContext(1,1,44100);
      const bytes=Uint8Array.from(atob(samples[name][pitch]), c=>c.charCodeAt(0));
      library.set(key,decoder.decodeAudioData(bytes.buffer).then(buffer=>{
        const a=buffer.getChannelData(0);
        // Keep the pick transient, but skip MP3 padding before it.
        let start=0;
        while(start<a.length-1 && Math.abs(a[start])<0.008) start++;
        const offset=Math.max(0,start/buffer.sampleRate-.003);
        let energy=0;
        const count=Math.min(a.length-start,Math.floor(buffer.sampleRate*.25));
        for(let i=start;i<start+count;i++) energy+=a[i]*a[i];
        const level=Math.min(1.7,.175/Math.sqrt(energy/count));
        return {buffer,offset,level};
      }));
    }
    return library.get(key);
  }
  const bank={};
  const kits=[];
  function warmKit(kit){
    decoder??=new OfflineAudioContext(1,1,44100);
    return kits[kit]??=Promise.all(drumSamples[kit].map(async (data,i)=>{
      const buffer=await decoder.decodeAudioData(Uint8Array.from(atob(data),c=>c.charCodeAt(0)).buffer);
      const a=buffer.getChannelData(0),len=Math.min(a.length,Math.floor(.12*buffer.sampleRate));
      let sum=0;
      for(let j=0;j<len;j++)sum+=a[j]*a[j];
      const target=[.29,.21,.067,.095,.21,.235,.09,.099,.29,.21,.067,.2][i];
      bank['kit'+kit+'-'+i]={buffer,level:Math.min(1.7,target/Math.sqrt(sum/len))};
    }));
  }
  const layer=v=>v>=94?'pianoForte':'piano';
  async function warm(name,events) {
    const drum=events.find(e=>e.track==='drums');
    if(drum)await warmKit(drum.kit);
    const pitches=new Map();
    for(const e of events)if(e.stroke==='P'){
      const voice=layer(e.velocity),root=nearest(voice,e.pitch);
      pitches.set(voice+root,[voice,root]);
    }
    for(const ev of events) ev.frets?.forEach((f,i)=>{
      if(f<0)return;
      const voice=ev.instrument||name,n=nearest(voice,Music.pitchAt(ev.frets,i));
      pitches.set(voice+n,[voice,n]);
    });
    await Promise.all([...pitches].map(async ([key,[voice,n]])=>{bank[key]=await decode(voice,n)}));
  }

  function gain(ctx,level) {
    const node=ctx.createGain(); node.gain.value=level; return node;
  }
  function filter(ctx,type,hz,q=.7) {
    const node=ctx.createBiquadFilter();
    node.type=type;
    node.frequency.value=hz;
    node.Q.value=q;
    return node;
  }
  function noise(ctx,seconds,decay) {
    const buf=ctx.createBuffer(1,Math.floor(ctx.sampleRate*seconds),ctx.sampleRate);
    const channel=buf.getChannelData(0);
    let seed=557;
    for(let i=0;i<channel.length;i++) {
      seed=seed*16807%2147483647;
      channel[i]=(seed/1073741824-1)*Math.pow(1-i/channel.length,decay);
    }
    return buf;
  }
  const curve=Float32Array.from({length:4097},(_,i)=>Math.tanh((i/2048-1)*3.2));
  // Keep the clean attack linear, rounding only the occasional high peak.
  const ceiling=Float32Array.from({length:4097},(_,i)=>{
    const x=(i/2048-1)*3,a=Math.abs(x);
    return a<=.78?x:Math.sign(x)*(.78+.18*Math.tanh((a-.78)/.18));
  });
  class Rig {
    constructor(ctx,p) {
      this.ctx=ctx;
      this.voices=new Map();
      this.output=gain(ctx,p.volume/100);
      this.output.connect(ctx.destination);
      this.input=filter(ctx,'highpass',62);
      this.clean=gain(ctx,1);
      this.boost=gain(ctx,1);
      this.dist=gain(ctx,0);
      const shape=ctx.createWaveShaper();
      shape.curve=curve;
      shape.oversample='2x';
      const cab=filter(ctx,'lowpass',4150);
      const mix=gain(ctx,1);
      this.band=mix;
      const comp=ctx.createDynamicsCompressor();
      comp.threshold.value=-14; comp.knee.value=10; comp.ratio.value=5;
      comp.attack.value=.003; comp.release.value=.15;
      this.input.connect(this.clean).connect(mix);
      this.input.connect(filter(ctx,'highpass',125)).connect(this.boost).connect(shape)
        .connect(cab).connect(filter(ctx,'lowpass',5900)).connect(this.dist).connect(mix);
      const air=ctx.createConvolver();
      air.buffer=noise(ctx,.76,3.8);
      mix.connect(air).connect(gain(ctx,.145)).connect(comp);
      const limiter=ctx.createWaveShaper();
      limiter.curve=ceiling;
      mix.connect(comp).connect(gain(ctx,1.26/3)).connect(limiter).connect(this.output);
      this.thud=noise(ctx,.105,3.8);
      this.update(p,true);
    }
    update(p,initial=false) {
      this.guitarRate=(p.tuningHz??440)/440;
      const d=p.guitar==='electric' ? p.drive/100 : 0;
      this.input.frequency.value=p.guitar==='bass'?22:62;
      const set=(node,x)=>{
        if(initial) node.gain.value=x;
        else node.gain.setTargetAtTime(x,this.ctx.currentTime,.012);
      };
      set(this.boost,.9+21*d*d);
      set(this.clean,1-Math.sqrt(d));
      set(this.dist,(.32-.16*d)*Math.sqrt(d));
      set(this.output,p.volume/100);
    }
    release(key,at) {
      const v=this.voices.get(key);
      if(!v) return;
      const fade=key.startsWith('hand')?.045:.006;
      v.cut.gain.setTargetAtTime(0,at,fade);
      v.source.stop(at+fade*6);
      this.voices.delete(key);
    }
    stop(at=this.ctx.currentTime) {
      for(const key of this.voices.keys()) this.release(key,at);
    }
    play(event,when,step,guitar,elapsed=0) {
      const {ctx}=this;
      const {stroke,track,frets,length}=event;
      guitar=event.instrument||guitar;
      if(stroke==='P'){
        const voice=layer(event.velocity),root=nearest(voice,event.pitch);
        const {buffer,offset,level}=bank[voice+root];
        const source=ctx.createBufferSource(),cut=gain(ctx,1);
        source.buffer=buffer;
        source.playbackRate.value=2**((event.pitch-root)/12);
        const start=offset+elapsed*source.playbackRate.value;
        if(start>=buffer.duration)return;
        const key=track+event.pitch;
        this.release(key,when);
        const amp=gain(ctx,level*.62*event.level/100*(event.velocity/96)**1.35);
        const end=when+length*step-elapsed;
        amp.gain.setTargetAtTime(0,end,.052);
        source.connect(amp).connect(cut).connect(this.band);
        source.start(when,start);
        source.stop(end+.32);
        this.voices.set(key,{source,cut});
        source.onended=()=>{if(this.voices.get(key)?.source===source)this.voices.delete(key)};
        return;
      }
      if(stroke==='kit'){
        const {buffer,level}=bank['kit'+event.kit+'-'+event.sample];
        const key=(event.live?'pad':'kit')+event.row,source=ctx.createBufferSource(),cut=gain(ctx,1);
        source.buffer=buffer;
        if(event.row===2)this.release((event.live?'pad':'kit')+3,when);
        this.release(key,when);
        source.connect(gain(ctx,level*event.velocity/100)).connect(cut).connect(this.band);
        source.start(when);
        this.voices.set(key,{source,cut});
        return;
      }
      const vol=track==='backing'?.48:track==='bassline'?.8:track==='lead'?.74:1;
      if(stroke==='click') {
        const osc=ctx.createOscillator(),amp=gain(ctx,.12);
        osc.frequency.value=event.strong?1420:960;
        amp.gain.setValueAtTime(.12,when);
        amp.gain.exponentialRampToValueAtTime(.0001,when+.056);
        osc.connect(amp).connect(this.output);
        osc.start(when); osc.stop(when+.06);
        return;
      }
      if(stroke==='X' || (stroke==='N' && track!=='live')) {
        for(let s=0;s<6;s++) this.release(track+s,when);
      }
      if(stroke==='X') {
        if(elapsed)return;
        const source=ctx.createBufferSource();
        source.buffer=this.thud;
        source.connect(filter(ctx,'bandpass',820,.5)).connect(gain(ctx,.47*vol)).connect(this.input);
        source.start(when);
        return;
      }
      const pick=stroke==='B' || '123'.includes(stroke);
      const {order,spacing}=Music.attack(event,step);
      order.forEach((s,j)=>{
        if(s===undefined) return;
        const pitch=Music.pitchAt(frets,s),key=track+s;
        const root=nearest(guitar,pitch);
        const {buffer,offset,level}=bank[guitar+root];
        const at=when+(elapsed?0:j*spacing);
        this.release(key,at);
        const source=ctx.createBufferSource();
        source.buffer=buffer;
        source.playbackRate.value=2**((pitch-root)/12)*(guitar==='bass'?1:this.guitarRate);
        const loud=stroke==='N' ? .84/Math.sqrt(order.length) : pick ? .64 : stroke==='U' ? .31 : .41;
        const velocity=vol*loud*level*(j===0?1.06:1)*(event.index===0?1.08:1);
        const amp=gain(ctx,velocity),cut=gain(ctx,1);
        const duration=(stroke==='N'?length*step:Math.min(4.5,length*step+.02))-elapsed;
        const start=offset+elapsed*source.playbackRate.value;
        if(duration<=0||start>=buffer.duration)return;
        if(elapsed) {
          amp.gain.setValueAtTime(0,at);
          amp.gain.linearRampToValueAtTime(velocity,at+.008);
        }
        amp.gain.setTargetAtTime(0,at+Math.max(.035,duration-.03),.033);
        source.connect(amp).connect(cut).connect(track==='bassline'?this.band:this.input);
        source.start(at,start);
        source.stop(at+duration+.19);
        this.voices.set(key,{source,cut});
      });
    }
  }

  function unlock(p) {
    context??=new AudioContext({latencyHint:'interactive'});
    if(context.state!=='running') context.resume();
    live??=new Rig(context,p);
    live.update(p);
    return live;
  }

  function wav(buffer) {
    const data=new ArrayBuffer(44+buffer.length*2);
    const view=new DataView(data);
    let pos=0;
    const str=x=>{for(const c of x) view.setUint8(pos++,c.charCodeAt(0))};
    const int=x=>{view.setUint32(pos,x,true);pos+=4};
    const short=x=>{view.setInt16(pos,x,true);pos+=2};
    str('RIFF'); int(data.byteLength-8); str('WAVEfmt '); int(16);
    short(1); short(1); int(buffer.sampleRate); int(buffer.sampleRate*2);
    short(2); short(16); str('data'); int(buffer.length*2);
    for(const x of buffer.getChannelData(0)) short(Math.round(Math.min(1,Math.max(-1,x))*32767));
    return new Blob([data],{type:'audio/wav'});
  }
  async function render(p,score) {
    const step=15/p.bpm,rate=44100;
    await warm(p.guitar,score.events);
    const ctx=new OfflineAudioContext(1,Math.ceil(rate*(score.total*step+.55)),rate);
    const rig=new Rig(ctx,p);
    for(const ev of score.events) rig.play(ev,ev.time*step,step,p.guitar);
    return wav(await ctx.startRendering());
  }
  async function pad(p,row,level){
    const rig=unlock(p),ev=Drums.hit(p.drums,row,level,0,false,true);
    await warmKit(ev.kit);
    if(ev.velocity)rig.play(ev,rig.ctx.currentTime+.002,0);
  }
  return {unlock,warm,warmKit,pad,render,get live(){return live}};
})();
