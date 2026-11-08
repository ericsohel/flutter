/* =====================================================================================
   Chalk: the Gallery colours on the live board, chalk dust as anyone writes, and the sound of chalk.
   Loaded last. Sound is made in the browser (WebAudio noise, shaped like chalk on slate): no audio files.
   ===================================================================================== */
(function(){
const GALLERY=!window.NOTEBOOK&&document.documentElement.dataset.style==='gallery';
const calm=matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- the Gallery wall: flat near-black with the faintest grain ---------- */
if(GALLERY){surface=function(){const c=$('surface'),d=devicePixelRatio||1,w=innerWidth||1280,h=innerHeight||800;c.width=w*d;c.height=h*d;c.style.width=w+'px';c.style.height=h+'px';
    const x=c.getContext('2d');x.scale(d,d);x.fillStyle='#0e0e0d';x.fillRect(0,0,w,h);
    let s=5;const r=()=>{s=(s*16807)%2147483647;return s/2147483647;};const img=x.getImageData(0,0,w*d,h*d),p=img.data;for(let i=0;i<p.length;i+=4){const n=(r()-.5)*5;p[i]+=n;p[i+1]+=n;p[i+2]+=n;}x.putImageData(img,0,0);
    const g=x.createRadialGradient(w/2,h*.45,Math.min(w,h)*.4,w/2,h/2,Math.max(w,h)*.85);g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(1,'rgba(0,0,0,.35)');x.fillStyle=g;x.fillRect(0,0,w,h);};
  surface();Object.assign(K,{chalk:'#efece6',soft:'#8f8b83',faint:'#5d5a54',a:'#e9c37a',stroke:'#efece6'});}

/* ---------- sound: chalk on slate ---------- */
let ac=null,noise=null,on=true;try{on=localStorage.getItem('flutterSound')!=='off';}catch(_){}
function ctx(){if(ac)return ac;try{ac=new (window.AudioContext||window.webkitAudioContext)();}catch(_){return null;}
  const n=ac.sampleRate*2;noise=ac.createBuffer(1,n,ac.sampleRate);const d=noise.getChannelData(0);let b=0;for(let i=0;i<n;i++){const w=Math.random()*2-1;b=.97*b+.03*w;d[i]=w*.75+b*1.6;}return ac;}
['pointerdown','keydown'].forEach(ev=>addEventListener(ev,()=>{const a=ctx();if(a&&a.state==='suspended')a.resume();},{capture:true,passive:true}));
function burst(dur,vol,freq,q,{attack=.002,grain=0,t0=0}={}){if(!on)return;const a=ctx();if(!a||a.state!=='running')return;const t=a.currentTime+t0;
  const src=a.createBufferSource();src.buffer=noise;src.playbackRate.value=.85+Math.random()*.3;
  const bp=a.createBiquadFilter();bp.type='bandpass';bp.frequency.value=freq;bp.Q.value=q;const hp=a.createBiquadFilter();hp.type='highpass';hp.frequency.value=900;
  const g=a.createGain();g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(vol,t+attack);
  if(grain){let k=t+attack;while(k<t+dur){g.gain.linearRampToValueAtTime(vol*(.35+Math.random()*.65),k);k+=1/(grain*(.7+Math.random()*.6));}}
  g.gain.exponentialRampToValueAtTime(.0008,t+dur);src.connect(bp).connect(hp).connect(g).connect(a.destination);src.start(t,Math.random()*1.5,dur+.05);}
const SND={
  tap(v=1){burst(.028+Math.random()*.03,.11*v,2600+Math.random()*1800,.9+Math.random()*.8);burst(.012,.05*v,700,1.4,{t0:.002});}, // the chalk touching down
  key(v=1){burst(.035+Math.random()*.045,.085*v,2400+Math.random()*2400,.8+Math.random(),{grain:55});},   // a short stroke per letter
  stroke(ms,v=1){burst(Math.min(1.2,Math.max(.12,ms/1000)),.07*v,2200+Math.random()*1500,.7,{attack:.015,grain:38});}, // a drawn line
  wipe(){burst(.55,.05,900,.5,{attack:.08,grain:12});}};
window.CHALK=SND;

/* ---------- dust: a pinch of chalk falls where the writing is ---------- */
const bR=()=>board.getBoundingClientRect();
function puff(x,y,n){if(calm)return;dust(x,y,n);}
const mctx=document.createElement('canvas').getContext('2d');
function caret(t){const r=t.getBoundingClientRect(),cs=getComputedStyle(t),lh=parseFloat(cs.lineHeight)||24;mctx.font=`${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
  const before=t.value.slice(0,t.selectionStart??t.value.length),lines=before.split('\n'),last=lines[lines.length-1];
  const x=Math.min(r.left+mctx.measureText(last).width,r.right),y=r.top+Math.min(lines.length,Math.max(1,Math.round(r.height/lh)))*lh-lh*.25,b=bR();return[x-b.left,y-b.top];}
// typing, his handwriting, clicks and erasing stay silent and clean: chalk sound and dust belong to his drawings only
// drawing: each stroke scratches for as long as it takes to draw, and leaves a little dust at its end
drawIn=async function(root){const todo=[...root.querySelectorAll('.dr')].filter(e=>!e.dataset.d);
  todo.forEach(e=>{if(e.tagName==='path'){const L=e.getTotalLength()||1;e.style.transition='none';e.style.strokeDasharray=L+' '+L;e.style.strokeDashoffset=L;}});
  for(const e of todo){if(e.dataset.d)continue;e.dataset.d=1;
    if(e.tagName==='path'){const L=e.getTotalLength()||1,dur=Math.max(140,Math.min(700,L*1.6))/speed;e.style.strokeDasharray=L+' '+L;e.style.strokeDashoffset=L;e.getBoundingClientRect();
      e.style.transition=`stroke-dashoffset ${dur}ms cubic-bezier(.4,.1,.3,1)`;e.style.strokeDashoffset=0;SND.stroke(dur*speed,.9);await sleep(dur*speed*.85);chalkDust(e);
      try{const p=e.getPointAtLength(L),m=e.getScreenCTM();if(m){const b=bR();puff(p.x*m.a+m.e-b.left,p.y*m.d+m.f-b.top,3);}}catch(_){}}
    else{e.style.opacity=e.dataset.op||1;await sleep(e.dataset.quick?40:110);}}};

/* ---------- a sound switch on the bottom edge ---------- */
const eb=document.getElementById('edge');if(eb){const s=document.createElement('button');s.id='bSound';const lab=()=>s.textContent=on?'sound on':'sound off';lab();
  s.onclick=()=>{on=!on;try{localStorage.setItem('flutterSound',on?'on':'off');}catch(_){}lab();if(on)SND.stroke(220,.8);};eb.appendChild(s);}
})();
