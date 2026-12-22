'use strict';

const Neck=(()=>{
  let wrap,surface,board,overlay,play;
  let w,h,scale,electric=false,labels=false,shape={},over=null;
  let first=0,count=15,nut=70,ends=[],step=0;
  let sparks=[],animating=false;
  const surfaces=new Map();
  const center=f=>(ends[f-first]+ends[f-first-1])/2;
  let strings=6;
  const y=s=>h/2+((strings-1)/2-s)*step;

  function rng() {
    let seed=3819;
    return ()=>{seed=seed*16807%2147483647;return seed/2147483647};
  }
  function noiseField(random) {
    const grid=Float32Array.from({length:65536},()=>random()-.5);
    const get=(x,y)=>grid[(x&255)+256*(y&255)];
    return (x,y)=>{
      const i=Math.floor(x),j=Math.floor(y);
      let u=x-i,v=y-j;
      u=u*u*(3-2*u);v=v*v*(3-2*v);
      return (get(i,j)*(1-u)+get(i+1,j)*u)*(1-v)+(get(i,j+1)*(1-u)+get(i+1,j+1)*u)*v;
    };
  }
  function rectGradient(c,x,y,width,height,vertical,stops) {
    const g=c.createLinearGradient(x,y,x+(vertical?0:width),y+(vertical?height:0));
    stops.forEach(([p,color])=>g.addColorStop(p,color));
    c.fillStyle=g;
    c.fillRect(x,y,width,height);
  }
  function timber(c) {
    const random=rng(),n=noiseField(random);
    const W=c.canvas.width,H=c.canvas.height;
    let pixels=surfaces.get(strings<6?'bass':electric);
    if(!pixels || pixels.width!==W || pixels.height!==H) {
      pixels=texture(c,n,random,W,H);
      surfaces.set(strings<6?'bass':electric,pixels);
    }
    c.putImageData(pixels,0,0);
    finish(c,rng());
  }
  function texture(c,n,random,W,H) {
    const pixels=c.createImageData(W,H);
    const base=strings<6?[44,32,28]:electric?[30,29,30]:[59,34,23];
    for(let j=0;j<H;j++) {
      const t=j/H,light=Math.sin(Math.PI*t)*9+Math.exp(-((t-.18)**2)*100)*6;
      for(let i=0;i<W;i++) {
        const x=i/scale,b=j/scale;
        const a=b+10*n(x/420,b/100)+3*n(x/150,b/37)+.35*n(x/33,b/7);
        const fine=n(x/32,a*1.35);
        const grain=19*n(x/135,a/9)+13*n(x/80,a/2)+17*fine+17*n(x/9,a*2)+
          10*n(x/2,a*3.1)+12*(random()-.5)+10*n(x/290,b/51);
        const pores=fine<-.19 && n(x/6,a*2)<0 ? 13:0;
        const v=grain+light-pores,k=(j*W+i)*4;
        pixels.data[k]=base[0]+v;
        pixels.data[k+1]=base[1]+.83*v;
        pixels.data[k+2]=base[2]+.68*v;
        pixels.data[k+3]=255;
      }
    }
    return pixels;
  }
  function finish(c,random) {
    for(let i=0;i<2200;i++) {
      c.fillStyle=random()>.48?'#120b0880':'#f1bc8138';
      c.fillRect(random()*w,random()*h,random()**3*40+.7,random()*.55+.18);
    }
    rectGradient(c,0,0,w,h,true,[[0,'#0009'],[.022,'#0002'],[.24,'#0000'],[.8,'#0000'],[.99,'#0004'],[1,'#0009']]);
    // Pearl position markers at the centre of a fret, below the strings.
    for(const f of [3,5,7,9,12,15,17,19,21]) {
      if(f<=first||f>first+count)continue;
      for(const mid of f===12?[y(strings-1)+step*.5,y(0)-step*.5]:[h/2+(strings===5?.5*step:0)]) {
        const cx=center(f),r=Math.max(5,Math.min(8.3,step*.235));
        c.save();c.beginPath();
        if(electric)c.roundRect(cx-r*1.6,mid-r*.78,r*3.2,r*1.56,2);
        else c.arc(cx,mid,r,0,2*Math.PI);
        c.strokeStyle='#1f110b88'; c.lineWidth=2; c.stroke();
        c.clip();
        rectGradient(c,cx-2*r,mid-r,r*4,r*2,true,[[0,'#faf0d9'],[.62,'#dcd3bd'],[1,'#b7b3ab']]);
        for(let i=0;i<120;i++) {
          c.fillStyle=random()<.5?'#91907c3b':'#ffffff55';
          c.fillRect(cx+(random()-.5)*r*3,mid+(random()-.5)*r*2,random()*3,random()*2);
        }
        c.restore();
      }
    }
  }
  function paint() {
    const c=board;
    timber(c);
    // Rounded chrome crowns with contact shadows and a broken reflection.
    for(const x of ends.slice(1)) {
      const r=w<710?1.8:2.55;
      rectGradient(c,x-r-3,0,2*r+9,h,false,[[0,'#0000'],[.33,'#000b'],[.56,'#000c'],[1,'#0000']]);
      rectGradient(c,x-r,0,r*2,h,false,[[0,'#625850'],[.19,'#dad6c9'],[.38,'#fffaef'],[.56,'#ada79c'],[.8,'#80786e'],[1,'#4e433a']]);
      rectGradient(c,x-r,0,r*2,h,true,[[0,'#25222188'],[.1,'#fff6'],[.4,'#291c1233'],[.85,'#fff3'],[1,'#171514aa']]);
    }
    c.fillStyle='#170f0bd9';c.fillRect(0,0,nut,h);
    rectGradient(c,0,0,nut,h,false,[[0,'#16141392'],[.8,'#211d19bf'],[1,'#000a']]);
    rectGradient(c,nut-4,0,14,h,false,[[0,'#000b'],[.45,'#000a'],[1,'#0000']]);
    if(!first){
      rectGradient(c,nut-4,0,10,h,false,[[0,'#9b896e'],[.25,'#fef5d9'],[.58,'#fff8df'],[.84,'#e1d5bb'],[1,'#8e775d']]);
    } else c.fillRect(nut-1,0,3,h);
    const random=rng();
    for(let s=strings-1;s>=0;s--) {
      const mid=y(s),d=strings<6?[3.5,4.6,5.7,6.8,7.8][strings-1-s]:[4.5,3.8,3.1,2.2,1.65,1.35][s]*(electric?.84:1);
      const gold=!electric && s<=2;
      const x=nut-4;
      rectGradient(c,x,mid, w-x,d+5,true,[[0,'#050301a0'],[.48,'#08040099'],[1,'#0000']]);
      rectGradient(c,x,mid-d/2,w-x,d,true,gold?
        [[0,'#644221'],[.22,'#ecc181'],[.42,'#fff0c1'],[.62,'#dcac72'],[1,'#60391b']]:
        [[0,'#827c71'],[.3,'#f8f6ea'],[.57,'#ede7d6'],[1,'#686358']]);
      if(s<=2 || strings<6) {
        c.lineWidth=.55;c.beginPath();
        for(let i=x;i<w;i+=1.15+.23*random()) {
          c.moveTo(i,mid-d*.48);c.lineTo(i-.8,mid+d*.48);
        }
        c.strokeStyle='#1c110b9e';c.stroke();
      }
      rectGradient(c,x,mid-d/2,w-x,d,false,[[0,'#14080166'],[.19,'#ffedcd11'],[.42,'#10050031'],[.66,'#fff3'],[1,'#0002']]);
      c.font='700 14px Manrope, sans-serif';c.fillStyle='#f9f5ef';
      c.textAlign='center';c.textBaseline='middle';
      c.fillText(strings===6?['E','A','D','G','B','e'][s]:Music.names[Music.tunings[strings][s]%12],nut*.31,mid);
    }
    rectGradient(c,0,0,w,3,true,[[0,'#0005'],[.5,'#fff2'],[1,'#0000']]);
    rectGradient(c,0,h-4,w,4,true,[[0,'#0000'],[1,'#0009']]);
  }

  function dot(c,x,mid,r,label,kind) {
    c.save();c.beginPath();c.arc(x,mid,r,0,Math.PI*2);
    c.fillStyle=kind==='finger'?'#f56828':kind==='label'?'#231912e0':'#fff9ed';
    c.shadowColor='#080401aa';c.shadowOffsetY=2;c.shadowBlur=5;
    c.fill();c.shadowColor='transparent';
    if(kind==='finger') {c.lineWidth=1.6;c.strokeStyle='#fff4e8';c.stroke()}
    c.fillStyle=kind==='hover'?'#30251e':'white';
    c.font='800 '+(kind==='finger'?14:11)+'px Manrope, sans-serif';
    c.textAlign='center';c.textBaseline='middle';
    c.fillText(label,x,mid);
    c.restore();
  }
  function draw() {
    const c=overlay;
    c.clearRect(0,0,w,h);
    const now=performance.now(),r=Math.min(14,step*.41);
    sparks=sparks.filter(item=>item.end>now);
    for(const item of sparks) {
      const t=1-(item.end-now)/485;
      c.save();c.globalAlpha=(1-t)*.83;c.strokeStyle='#ffae55';c.lineWidth=2;
      c.shadowColor='#ff6822';c.shadowBlur=6;
      c.beginPath();c.moveTo(nut,y(item.s));c.quadraticCurveTo(w*.55,y(item.s)+Math.sin(t*60)*9*(1-t),w,y(item.s));c.stroke();
      c.restore();
    }
    for(let s=0;s<strings;s++) {
      const f=shape.frets?.[s],mid=y(s),x=nut*.71;
      const hover=over?.s===s?over.f:-1;
      if(f===0 || f===-1 && shape.digits || hover===0) {
        c.beginPath();c.strokeStyle=hover===0?'#ff8b4d':'#fff8eed9';c.lineWidth=1.65;
        if(f===-1 && hover!==0) {
          c.moveTo(x-3.6,mid-3.6);c.lineTo(x+3.6,mid+3.6);
          c.moveTo(x-3.6,mid+3.6);c.lineTo(x+3.6,mid-3.6);
        } else c.arc(x,mid,5,0,2*Math.PI);
        c.stroke();
      }
      for(let i=first+1;i<=first+count;i++) {
        const label=Music.names[(Music.tunings[strings][s]+i)%12];
        if(f===i) dot(c,center(i),mid,r,labels?label:(shape.digits?.[s]||label),'finger');
        else if(i===hover||labels) dot(c,center(i),mid,Math.min(12,r),label,i===hover?'hover':'label');
      }
    }
    if(!animating && sparks.length){
      animating=true;
      requestAnimationFrame(()=>{animating=false;draw()});
    }
  }
  function layout() {
    if(!surface.clientWidth)return;
    w=surface.clientWidth;h=surface.clientHeight;
    scale=Math.min(2.5,Math.max(1.75,window.devicePixelRatio));
    step=(h-46)/(strings-1);
    count=Math.min(15,Math.max(5,Math.floor((w-43)/52)));
    first=Math.min(first,22-count);
    nut=w<620?54:69;
    const q=.958,den=1-q**count;
    ends=Array.from({length:count+1},(_,i)=>nut+(w-nut-2)*(1-q**i)/den);
    for(const c of [board,overlay]){
      c.canvas.width=Math.round(w*scale);c.canvas.height=Math.round(h*scale);
      c.scale(scale,scale);
    }
    wrap.querySelector('.numbers').innerHTML=ends.slice(1).map((_,i)=>
      '<span style="left:'+center(first+i+1)+'px">'+(first+i+1)+'</span>').join('');
    for(const dir of [-1,1]) {
      const btn=wrap.querySelector(dir===-1?'.left':'.right');
      btn.disabled=dir===-1?!first:first+count===22;
    }
    paint();draw();
  }
  function locate(e) {
    const box=surface.getBoundingClientRect(),x=e.clientX-box.left;
    const s=Math.max(0,Math.min(strings-1,Math.round((y(0)-e.clientY+box.top)/step)));
    const n=ends.findIndex(a=>a>=x);
    const f=n===0?0:first+(n===-1?count:n);
    return {f,s};
  }
  function init(el,onPlay) {
    wrap=el;surface=wrap.querySelector('.wood');
    board=surface.firstElementChild.getContext('2d',{alpha:false});
    overlay=surface.lastElementChild.getContext('2d');
    play=onPlay;
    const pluck=e=>{
      over=locate(e);flash([over.s]);play(over.s,over.f);
    };
    surface.onpointerdown=e=>{
      if(e.button!==0)return;
      surface.setPointerCapture(e.pointerId);
      pluck(e);
    };
    surface.onpointermove=e=>{
      const p=locate(e);
      if(over?.f===p.f && over?.s===p.s) return;
      if(surface.hasPointerCapture(e.pointerId)) pluck(e);
      else {over=p;draw()}
    };
    surface.onpointerleave=()=>{over=null;draw()};
    wrap.querySelector('.left').onclick=()=>{first=Math.max(0,first-count);layout()};
    wrap.querySelector('.right').onclick=()=>{first=Math.min(22-count,first+count);layout()};
    new ResizeObserver(layout).observe(surface);
    document.fonts.ready.then(()=>{if(surface.clientWidth)paint()});
    layout();
  }
  function set(fingering,showLabels,isElectric,reveal=true,countStrings=6) {
    shape=fingering||{};
    labels=showLabels;
    const last=Math.max(0,...(shape.frets||[]));
    const low=Math.min(...(shape.frets||[]).filter(n=>n>0));
    const was=first;
    if(reveal && last && (last>first+count || low<=first)) first=Math.max(0,last-count);
    if(was!==first || electric!==isElectric || countStrings!==strings) {
      if(strings!==countStrings){sparks=[];over=null}
      strings=countStrings;electric=isElectric;layout();
    } else draw();
  }
  function flash(strings) {
    sparks.push(...strings.map(s=>({s,end:performance.now()+485})));
    draw();
  }
  return {init,set,flash};
})();
