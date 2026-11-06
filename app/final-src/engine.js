const $=id=>document.getElementById(id),NS='http://www.w3.org/2000/svg';
const K={chalk:'#ebe8e2',soft:'#aba79f',faint:'#7a776f',coach:'#b6c3ec',a:'#f2b84b',g:'#93d6d0',p:'#e47e5e',stroke:'#d9d5cc'}; // Lamplight palette
let speed=location.hash.includes('fast')?8:1;
window.paused=false;const sleep=async ms=>{await new Promise(r=>setTimeout(r,ms/speed));while(window.paused)await new Promise(r=>setTimeout(r,120));};
const board=$('board'),ov=$('ov'),nubY=$('nubYou'),nubC=$('nubCoach');

/* ---------- the slate: grain, old smudges, darker edges ---------- */
function surface(){const c=$('surface'),d=devicePixelRatio||1,w=innerWidth||1280,h=innerHeight||800;c.width=w*d;c.height=h*d;c.style.width=w+'px';c.style.height=h+'px';
  const x=c.getContext('2d');x.scale(d,d);x.fillStyle='#181817';x.fillRect(0,0,w,h);
  let s=11;const r=()=>{s=(s*16807)%2147483647;return s/2147483647;};
  x.filter='none';const img=x.getImageData(0,0,w*d,h*d),p=img.data;for(let i=0;i<p.length;i+=4){const n=(r()-.5)*9;p[i]+=n;p[i+1]+=n;p[i+2]+=n;}x.putImageData(img,0,0);
  const g=x.createRadialGradient(w/2,h*.45,Math.min(w,h)*.35,w/2,h/2,Math.max(w,h)*.8);g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(1,'rgba(0,0,0,.46)');x.fillStyle=g;x.fillRect(0,0,w,h);}
surface();let _sz=0;addEventListener('resize',()=>{clearTimeout(_sz);_sz=setTimeout(surface,200);});
(function grain(){const c=document.createElement('canvas');c.width=c.height=240;const x=c.getContext('2d'),im=x.createImageData(240,240);
  for(let i=0;i<im.data.length;i+=4){const v=Math.random();im.data[i]=im.data[i+1]=im.data[i+2]=255;im.data[i+3]=v<.025?120:v<.11?200:230+Math.random()*25;}
  x.putImageData(im,0,0);document.documentElement.style.setProperty('--grain',`url(${c.toDataURL()})`);})();

/* ---------- chalk strokes ---------- */
let seed=5;const R=()=>{seed=(seed*16807)%2147483647;return seed/2147483647-.5;},J=a=>R()*2*a;
const ln=(x1,y1,x2,y2,j=1)=>`M${x1+J(.5)} ${y1+J(.5)} Q${(x1+x2)/2+J(j)} ${(y1+y2)/2+J(j)} ${x2+J(.5)} ${y2+J(.5)}`;
const box=(x,y,w,h)=>[ln(x,y,x+w,y,.8),ln(x+w,y,x+w,y+h,.8),ln(x+w,y+h,x,y+h,.8),ln(x,y+h,x,y,.8)].join(' ');
const scrib=(x,y,w,h)=>{let d='';for(let k=0;k<2;k++)d+=[ln(x+J(4),y+J(4),x+w+J(5),y+J(5),4),ln(x+w+J(5),y+J(4),x+w+J(4),y+h+J(5),4),ln(x+w+J(4),y+h+J(4),x+J(5),y+h+J(4),4),ln(x+J(4),y+h+J(4),x+J(4),y+J(4),4)].join(' ')+' ';return d;};
function oval(cx,cy,rx,ry){let d='',a0=-2.2+J(.3);for(let i=0;i<=34;i++){const a=a0+i/34*(Math.PI*2+.45),k=1+J(.03)+(i/34)*.06;d+=(i?'L':'M')+(cx+Math.cos(a)*rx*k).toFixed(1)+' '+(cy+Math.sin(a)*ry*k).toFixed(1)+' ';}return d;}
const hd=(x1,y1,x2,y2,h=10)=>{const a=Math.atan2(y2-y1,x2-x1);return ` M${x2} ${y2} L${x2-h*Math.cos(a-.42)} ${y2-h*Math.sin(a-.42)} M${x2} ${y2} L${x2-h*Math.cos(a+.42)} ${y2-h*Math.sin(a+.42)}`;};
const arr=(x1,y1,x2,y2,j=.8)=>ln(x1,y1,x2,y2,j)+hd(x1,y1,x2,y2);
function G(parent,f){const g=document.createElementNS(NS,'g'),k=document.createElementNS(NS,'g');k.setAttribute('filter',`url(#${f})`);g.appendChild(k);parent.appendChild(g);g._k=k;return g;}
function P(g,d,c=K.chalk,w=2.4){const p=document.createElementNS(NS,'path');p.setAttribute('d',d);p.setAttribute('fill','none');p.setAttribute('stroke',c);p.setAttribute('stroke-width',w);p.setAttribute('stroke-linecap','round');p.setAttribute('stroke-linejoin','round');p.classList.add('dr');(g._k||g).appendChild(p);return p;}
function T(g,x,y,s,c=K.chalk,size=24,anchor='middle',font='Instrument Sans',it=false){const t=document.createElementNS(NS,'text');Object.entries({x,y,fill:c,'font-family':font,'font-size':size,'text-anchor':anchor}).forEach(([k,v])=>t.setAttribute(k,v));if(it)t.setAttribute('font-style','italic');t.textContent=s;t.classList.add('dr');t.style.opacity=0;t.style.transition='opacity .35s';g.appendChild(t);return t;}
async function drawIn(root){const todo=[...root.querySelectorAll('.dr')].filter(e=>!e.dataset.d);
  // hide every stroke first, so nothing shows whole before its turn to be drawn
  todo.forEach(e=>{if(e.tagName==='path'){const L=e.getTotalLength()||1;e.style.transition='none';e.style.strokeDasharray=L+' '+L;e.style.strokeDashoffset=L;}});
  for(const e of todo){if(e.dataset.d)continue;e.dataset.d=1;
  if(e.tagName==='path'){const L=e.getTotalLength()||1,dur=Math.max(140,Math.min(700,L*1.6))/speed;e.style.strokeDasharray=L+' '+L;e.style.strokeDashoffset=L;e.getBoundingClientRect();e.style.transition=`stroke-dashoffset ${dur}ms cubic-bezier(.4,.1,.3,1)`;e.style.strokeDashoffset=0;await sleep(dur*speed*.85);chalkDust(e);}
  else{e.style.opacity=e.dataset.op||1;await sleep(e.dataset.quick?40:110);}}}

// once a chalk line is down, a faint powdery halo settles around it, like chalk dust caught on the slate
function chalkDust(e){if(e.dataset.halo||!e.parentNode)return;e.dataset.halo=1;const h=e.cloneNode(false);h.removeAttribute('class');h.removeAttribute('style');
  if(e.getAttribute('stroke-dasharray'))h.setAttribute('stroke-dasharray',e.getAttribute('stroke-dasharray'));
  h.setAttribute('stroke-width',(parseFloat(e.getAttribute('stroke-width')||2)*2.8).toFixed(1));h.setAttribute('stroke-opacity','.07');h.style.opacity=0;h.style.transition='opacity .9s';
  e.parentNode.insertBefore(h,e);requestAnimationFrame(()=>h.style.opacity=1);setTimeout(()=>h.style.opacity=1,40);}
/* ---------- a nicer diagram kit: soft rounded shapes, faint fills, real dice, flowing connectors, math labels, glows ---------- */
function rr(x,y,w,h,r=10){const j=()=>J(.45);return `M${x+r+j()} ${y+j()} L${x+w-r+j()} ${y+j()} Q${x+w} ${y} ${x+w+j()} ${y+r+j()} L${x+w+j()} ${y+h-r+j()} Q${x+w} ${y+h} ${x+w-r+j()} ${y+h+j()} L${x+r+j()} ${y+h+j()} Q${x} ${y+h} ${x+j()} ${y+h-r+j()} L${x+j()} ${y+r+j()} Q${x} ${y} ${x+r+j()} ${y+j()}`;}
function el(g,tag,attrs,outer=false){const e=document.createElementNS(NS,tag);Object.entries(attrs).forEach(([k,v])=>e.setAttribute(k,v));(outer?g:(g._k||g)).appendChild(e);return e;}
function wash(g,x,y,w,h,c,op=.05,r=12){const e=el(g,'rect',{x,y,width:w,height:h,rx:r,fill:c},true);e.classList.add('dr');e.style.opacity=0;e.dataset.op=op;e.dataset.quick=1;e.style.transition='opacity .7s';g.insertBefore(e,g.firstChild);return e;}
const PIPS={1:[[.5,.5]],2:[[.28,.28],[.72,.72]],3:[[.27,.27],[.5,.5],[.73,.73]],4:[[.28,.28],[.72,.28],[.28,.72],[.72,.72]],5:[[.27,.27],[.73,.27],[.5,.5],[.27,.73],[.73,.73]],6:[[.28,.24],[.72,.24],[.28,.5],[.72,.5],[.28,.76],[.72,.76]]};
function die(g,x,y,s,face,c,op=1){const dg=document.createElementNS(NS,'g');(g._k||g).appendChild(dg);dg.style.opacity=op;
  const f=el(dg,'path',{d:rr(x,y,s,s,s*.22),fill:c,'fill-opacity':.06,stroke:'none'});f.classList.add('dr');f.style.opacity=0;f.dataset.quick=1;
  P(dg,rr(x,y,s,s,s*.22),c,2);PIPS[face].forEach(([u,v])=>{const p=el(dg,'circle',{cx:x+u*s,cy:y+v*s,r:s*.075,fill:c});p.classList.add('dr');p.style.opacity=0;p.dataset.quick=1;p.style.transition='opacity .25s';});return dg;}
function flow(g,x1,y1,x2,y2,c,{dash=false,w=2}={}){const dx=x2-x1,d=`M${x1} ${y1} C${x1+dx*.5} ${y1} ${x2-dx*.5} ${y2} ${x2} ${y2}`,p=P(g,d,c,w);if(dash)p.setAttribute('stroke-dasharray','4 8');
  const s=dx>=0?1:-1,h=9;const tip=el(g,'path',{d:`M${x2} ${y2} L${x2-s*h} ${y2-h*.45} L${x2-s*h*.7} ${y2} L${x2-s*h} ${y2+h*.45} Z`,fill:c});tip.classList.add('dr');tip.style.opacity=0;tip.dataset.quick=1;return p;}
function fo(g,x,y,tex,c,size=20,anchor='middle'){const w=520,h=64,f=el(g,'foreignObject',{x:anchor==='middle'?x-w/2:anchor==='end'?x-w:x,y:y-h/2,width:w,height:h},true);
  f.innerHTML=`<div xmlns="http://www.w3.org/1999/xhtml" style="width:${w}px;height:${h}px;display:flex;align-items:center;justify-content:${anchor==='middle'?'center':anchor==='end'?'flex-end':'flex-start'};color:${c};font-size:${size}px">${katex.renderToString(tex,{throwOnError:false})}</div>`;
  f.classList.add('dr');f.style.opacity=0;f.style.transition='opacity .45s';return f;}
const glowOn=(e,c)=>{e.style.transition='filter .45s';e.style.filter=`drop-shadow(0 0 8px ${c}) drop-shadow(0 0 2px ${c})`;},glowOff=e=>{e.style.filter='';};
async function moveTok(tok,d,ms,host){const p=el(host,'path',{d,fill:'none',stroke:'none'},true),L=p.getTotalLength(),t0=performance.now(),dur=ms/speed;
  for(;;){const k=Math.min(1,(performance.now()-t0)/dur),q=p.getPointAtLength(L*ease(k));tok.setAttribute('cx',q.x);tok.setAttribute('cy',q.y);if(k>=1)break;await new Promise(r=>setTimeout(r,16));}p.remove();}

/* ---------- board geometry + marks that stay put ---------- */
const rel=el=>{const r=el.getBoundingClientRect(),b=board.getBoundingClientRect();return{x:r.left-b.left,y:r.top-b.top,w:r.width,h:r.height,r:r.right-b.left,b:r.bottom-b.top};};
const marks=[];
function sizeOv(){const H=board.scrollHeight,W=board.clientWidth;$('night').style.height=$('lamp').style.height=H+'px';ov.setAttribute('viewBox',`0 0 ${W} ${H}`);ov.style.height=H+'px';const f=document.querySelector('#chalkO');f.setAttribute('width',W);f.setAttribute('height',H);}
async function mark(builder,instant=false){sizeOv();const g=G(ov,'chalkO');try{builder(g);}catch(_){g.remove();return null;}const m={builder,g};marks.push(m);if(instant)g.querySelectorAll('.dr').forEach(e=>{e.dataset.d=1;e.style.opacity=e.dataset.op||1;});else await drawIn(g);return m;}
function unmark(m){const i=marks.indexOf(m);if(i>=0)marks.splice(i,1);m.g.style.transition='opacity .8s';m.g.style.opacity=0;setTimeout(()=>m.g.remove(),900);}
function relayout(){sizeOv();marks.forEach(m=>{const old=m.g;const g=G(ov,'chalkO');try{m.builder(g);}catch(_){g.innerHTML='';}g.querySelectorAll('.dr').forEach(e=>{e.dataset.d=1;e.style.opacity=e.dataset.op||1;});if(old.style.opacity)g.style.opacity=old.style.opacity;old.remove();m.g=g;});}
addEventListener('resize',()=>requestAnimationFrame(relayout));

const underline=(id,c=K.coach)=>mark(g=>{const b=board.getBoundingClientRect();[...$(id).getClientRects()].forEach(q=>{const x=q.left-b.left,y=q.bottom-b.top-1,w=q.width;P(g,`M${x-2} ${y} Q${x+w*.3} ${y+4} ${x+w*.6} ${y+1} T${x+w+4} ${y}`,c,2.4);});});
const circle=(id,c=K.coach,px=12,py=8)=>mark(g=>{const r=rel($(id));P(g,oval(r.x+r.w/2,r.y+r.h/2,r.w/2+px,r.h/2+py),c,2.2);});
// ticks and crosses go in a lane just past the right edge of the block, level with the word, never on top of the next word
const lane=el=>{const blk=el.closest('.you,.code')||el,rg=document.createRange();rg.selectNodeContents(blk);const bl=board.getBoundingClientRect().left;return Math.max(...[...rg.getClientRects()].map(q=>q.right))-bl;};
const tick=(id,c=K.g,dx=22)=>mark(g=>{const e=$(id),r=rel(e),x=(e.closest('.disp')?r.r+8:lane(e))+dx,y=r.y+r.h/2;P(g,`M${x} ${y} L${x+7} ${y+9} L${x+22} ${y-12}`,c,2.8);});
const cross=(id,dx=22)=>mark(g=>{const e=$(id),r=rel(e),x=lane(e)+dx,y=r.y+r.h/2;P(g,ln(x,y-9,x+17,y+9,.4)+' '+ln(x+17,y-9,x,y+9,.4),K.p,2.8);});
// an arrow from a coach note to the thing it is about
// lands just above the word it points at, so it never crosses your writing
const colR=e=>rel(e.closest('.row').children[1]).r;
async function pointAt(id){const e=$(id),r=rel(e);await flyC(colR(e)+9,r.y+r.h/2);
  const q=rel(e);setTimeout(()=>e.classList.add('glint'),500/speed);await beam(q.r+3,q.y+q.h/2,2600);e.classList.remove('glint');}
// --- the coach's gestures (from his own wish list) ---
let coachAway=false;window.embers={};
// uncertainty: he points at two candidates at once, the less likely one dimmer, with his odds
// labels get a dark outline so they read cleanly over chalk lines
const halo=t=>{t.setAttribute('stroke','#1a1a19');t.setAttribute('stroke-width','5');t.setAttribute('stroke-linejoin','round');t.setAttribute('paint-order','stroke');};
// uncertainty: each suspect gets a soft glow and, just past the end of its line, its odds in plain words; the likelier one is brighter
function suspectMark(g,q,lineRight,pr,name){const bb=board.getBoundingClientRect?0:0;
  const glow=el(g,'rect',{x:q.x-4,y:q.y-1,width:q.w+8,height:q.h+2,rx:5,fill:`rgba(169,196,242,${(.06+.2*pr).toFixed(2)})`},true);glow.style.filter='blur(3px)';
  const t=T(g,lineRight+26,q.y+q.h/2+5,`${Math.round(pr*100)}% · ${name}`,K.coach,14,'start','Instrument Sans');halo(t);t.dataset.op=(.45+.55*pr).toFixed(2);}
async function weigh(idA,idB,pA,names=['','']){const a=$(idA),ra=rel(a),rb=rel($(idB));await flyC(colR(a)+9,(ra.y+ra.h/2+rb.y+rb.h/2)/2);
  nubC.classList.add('think');await sleep(700);nubC.classList.remove('think');
  const m=await mark(g=>{[[idA,pA,names[0]],[idB,1-pA,names[1]]].forEach(([id,pr,nm])=>{const e=$(id);suspectMark(g,rel(e),lane(e),pr,nm);});});
  await sleep(3200);unmark(m);}
// holding an idea: an ember left on your word while you go off and try something else
async function hold(id){const e=$(id),r=rel(e);await flyC(colR(e)+9,r.y+r.h/2);await beam(r.x+r.w,r.y+r.h/2,900);e.classList.add('held');embers[id]=e;await sleep(400);}
async function lift(id){const em=embers[id],e=$(id);camTo(docY(e));await sleep(700);
  const r=rel(e);await flyC(colR(e)+9,r.y+r.h/2);if(em){await beam(r.x+r.w,r.y+r.h/2,700);e.classList.remove('held');delete embers[id];}
  e.classList.add('glint');await sleep(1100);e.classList.remove('glint');}
// looking back: he flies back up your column and touches each place you made a move
async function lookBack(ids){for(const id of ids){const e=$(id);if(!e)continue;camTo(docY(e));await sleep(650);
    const r=rel(e),fig=e.classList.contains('fig');await flyC(colR(e)+9,r.y+Math.min(r.h,60)/2);e.classList.add(fig?'glintfig':'glint');await sleep(1100);e.classList.remove(fig?'glintfig':'glint');}}
// "I was wrong": he goes back to his own words and draws one line through them
async function retract(p){const r=rel(p),left=!!p.closest('.side-l');await flyC(left?r.r+10:r.x-48,r.y+r.h/2);await sleep(350);
  await mark(g=>{const b=board.getBoundingClientRect(),rg=document.createRange();rg.selectNodeContents(p);const lines={};
    [...rg.getClientRects()].filter(q=>q.width>1).forEach(q=>{const k=Math.round(q.top/4);const L=lines[k]||(lines[k]={l:q.left,r:q.right,t:q.top,h:q.height});L.l=Math.min(L.l,q.left);L.r=Math.max(L.r,q.right);});
    Object.values(lines).forEach(L=>{const y=L.t-b.top+L.h*.56;P(g,`M${L.l-b.left-3} ${y} L${L.r-b.left+3} ${y+J(.8)}`,K.coach,1.5);});});
  p.style.transition='opacity .9s';p.style.opacity=.45;}
// you are in charge of him: flick him away and he waits in the margin; double-click anywhere to call him
(function handling(){let d=null;
  nubC.addEventListener('pointerdown',ev=>{d={x:ev.clientX,y:ev.clientY,t:performance.now()};ev.preventDefault();});
  addEventListener('pointerup',ev=>{if(!d)return;const dx=ev.clientX-d.x,dy=ev.clientY-d.y,dt=performance.now()-d.t;d=null;
    if(Math.hypot(dx,dy)>40&&dt<600){coachAway=true;nubC.classList.add('away');flyC(dx<0?24:board.clientWidth-62,visTop()+innerHeight*.18);}});
  board.addEventListener('dblclick',ev=>{if(ev.target.closest&&ev.target.closest('.ub,.coach,.reply-in,.code,.fig,.you'))return;coachAway=false;nubC.classList.remove('away');const b=board.getBoundingClientRect();flyC(ev.clientX-b.left+22,ev.clientY-b.top-12);});})();
const point=(fromEl,toId,c=K.coach)=>mark(g=>{const a=rel(fromEl),t=rel($(toId)),left=a.r<t.x,x1=left?a.r+16:a.x-16,y1=a.y+a.h*.3,x2=left?t.x+t.w*.25:t.x+t.w*.75,y2=t.y-14,cx=x2+(x1-x2)*.45,cy=Math.min(y1,y2)-46;
  P(g,`M${x1} ${y1} Q${cx} ${cy} ${x2} ${y2}`+hd(cx,cy,x2,y2),c,2);});

/* ---------- chalk writing ---------- */
function addChars(par,src){const re=/\[\[(.+?)\|(\w+)\]\]|\$\$(.+?)\$\$|\$([^$]+)\$/gs;let i=0,m;
  const plain=(p,s)=>{for(const ch of s){const sp=document.createElement('span');sp.className='c';sp.textContent=ch;p.appendChild(sp);}};
  const math=(p,tex,disp)=>{const k=document.createElement(disp?'div':'span');k.className='c m'+(disp?' disp':'');k.innerHTML=katex.renderToString(tex,{throwOnError:false,displayMode:disp,trust:true,strict:false});p.appendChild(k);};
  while((m=re.exec(src))){plain(par,src.slice(i,m.index));
    if(m[1]!==undefined){const w=document.createElement('span');w.id=m[2];addChars(w,m[1]);par.appendChild(w);}
    else if(m[3]!==undefined)math(par,m[3],true);else math(par,m[4],false);
    i=re.lastIndex;}
  plain(par,src.slice(i));}
function nubTo(n,el,end=true){const r=rel(el);let x=end?r.r+6:r.x,y=r.y+r.h*.55;
  if(n===nubC){if(coachAway)return;const bx=el.closest('.coach')||el.querySelector?.('.coach')||el,br=rel(bx);x=bx.closest('.side-l')?br.r+10:br.x-48;
    if(n._tx!=null&&Math.abs(n._tx-x)<4&&Math.abs(n._ty-y)<8)return;return flyC(x,y);}
  n.style.left=x+'px';n.style.top=y+'px';}
// the coach's body: one loop drives its flight, wings (in perspective, fore and hind out of phase), body flex, glow, trail and beam
let flyTok=0,bank=0;
const visTop=()=>-board.getBoundingClientRect().top; // the board y that is at the top of the window right now
const ease=t=>-(Math.cos(Math.PI*t)-1)/2;
const BF=(()=>{
  const n=nubC,bob=n.querySelector('.bob'),tilt=n.querySelector('.tilt');
  const spd=()=>typeof speed==='number'&&speed>0?speed:1,R=Math.random,TAU=Math.PI*2,D2R=Math.PI/180;
  const clamp=(v,a,b)=>v<a?a:v>b?b:v,lerp=(a,b,k)=>a+(b-a)*k;
  // wing outlines (right side, x>0); the hinge is the body axis x=0
  const SH={fw:[1,-1,5,-14,18,-16,17,-5,16,1,8,2,1,1],hw:[1,1,9,3,14,8,10,13,6,16,2,9,1,3],fv:[1,-.6,6,-7,11,-11,15.5,-10.5],hv:[1.5,2,6,5,9,8,9.5,11.5]};
  const sides=[...n.querySelectorAll('.w')].map(g=>({s:+(g.dataset.side||1),fw:g.querySelector('.fw'),hw:g.querySelector('.hw'),fv:g.querySelector('.fv'),hv:g.querySelector('.hv')}));
  const abd=n.querySelector('.abd'),ant=n.querySelector('.ant'),clubs=[...n.querySelectorAll('.club')];
  // moods: wingbeat period (s), wing angle range (deg, 0 = flat open, 90 = closed upright), wing-coupled bob (px), hover drift
  const M={still:{per:5.5,lo:4,hi:26,bob:.06,drift:.18},rest:{per:2.1,lo:0,hi:66,bob:.35,drift:1},write:{per:.5,lo:4,hi:74,bob:.9,drift:.5},think:{per:.15,lo:16,hi:52,bob:.45,drift:.35},
           hop:{per:.34,lo:-6,hi:80,bob:1.3,drift:.25},fly:{per:.3,lo:-12,hi:82,bob:1.9,drift:0}};
  const S={x:0,y:0,vx:0,vy:0,wl:null,wt:null,t:performance.now(),plan:null,done:null,
    ph:0,rate:TAU/2.1,bf:1,af:1,hold:0,beat:0,p:{...M.rest},gl:0,fa:0,G:1,rot:0,rotV:0,ox:0,oy:0,vxs:0,vys:0,
    land:-1e9,exc:null,lastCmd:performance.now(),idleNext:6000+R()*5000,cls:'',aim:null,aimK:0,beam:null,trail:[],tr:0,sparkT:0,filt:''};
  // light trail: a pooled set of fading segments behind the body
  const trail=document.createElementNS(NS,'svg');trail.setAttribute('aria-hidden','true');
  trail.setAttribute('style','position:absolute;left:0;top:0;width:1px;height:1px;overflow:visible;pointer-events:none;z-index:2;filter:drop-shadow(0 0 3px rgba(255,255,255,.75))');
  n.parentNode.insertBefore(trail,n);
  const segs=[...Array(44)].map(()=>{const l=document.createElementNS(NS,'line');l.setAttribute('stroke','#fff');l.setAttribute('stroke-linecap','round');l.setAttribute('opacity',0);trail.appendChild(l);return l;});
  // keep our own copy of the position; if other code moves the element by hand, adopt that
  function sync(){const L=parseFloat(n.style.left)||0,T=parseFloat(n.style.top)||0;
    if(S.wl===null||Math.abs(L-S.wl)>.05||Math.abs(T-S.wt)>.05){S.x=L;S.y=T;S.vx=S.vy=0;if(S.plan){S.plan=null;S.done&&S.done();}S.wl=L;S.wt=T;}}
  function put(){const l=S.x.toFixed(2),t=S.y.toFixed(2);n.style.left=l+'px';n.style.top=t+'px';S.wl=+l;S.wt=+t;}
  // timing along the path: cubic Hermite from the current speed (m0) down to rest
  const herm=(u,m)=>(u*u*u-2*u*u+u)*m+(-2*u*u*u+3*u*u),hermD=(u,m)=>(3*u*u-4*u+1)*m+(-6*u*u+6*u);
  const bz=(s,a,b,c,d)=>{const v=1-s;return v*v*v*a+3*v*v*s*b+3*v*s*s*c+s*s*s*d;},bzD=(s,a,b,c,d)=>{const v=1-s;return 3*(v*v*(b-a)+2*v*s*(c-b)+s*s*(d-c));};
  function plan(x,y){sync();const px=S.x,py=S.y,dx=x-px,dy=y-py,d=Math.hypot(dx,dy),v0=Math.hypot(S.vx,S.vy);
    if(S.done){const f=S.done;S.done=null;f();}
    if(d<1.5&&v0<30){S.plan=null;n.classList.remove('fly','glide');return Promise.resolve();}
    const back=v0>25&&d?Math.max(0,-(S.vx*dx+S.vy*dy)/(v0*d)):0,hop=d<60,T=((hop?420+d*4:Math.min(1900,700+d*.95))+back*v0*.5)/spd(),Ts=T/1000;
    let nx=d?-dy/d:0,ny=d?dx/d:-1;if(ny>0){nx=-nx;ny=-ny;}              // bend the path upward: butterflies lift, then drop in
    const lift=hop?d*.18:Math.min(90,30+d*.16),side=(R()-.5)*d*.08;
    const W=board.clientWidth,top=Math.min(py,y,visTop()+28),cx=v=>clamp(v,12,W-50),cy=v=>Math.max(v,top);
    let c1,m0=0;
    if(v0>25){const dot=d?(S.vx*dx+S.vy*dy)/(v0*d):1;let a=Math.max(d*.3,18,v0*.11*(1.4-dot)); /* a target behind it: wider, rounder turn */m0=v0*Ts/(3*a);if(m0>2.6){m0=2.6;a=v0*Ts/(3*m0);}c1=[px+S.vx/v0*a,py+S.vy/v0*a];} // leave along the current velocity: no kink
    else c1=[cx(px+dx*.28+nx*lift+side),cy(py+dy*.28+ny*lift)];
    const c2=[cx(px+dx*.72+nx*lift*.55-side),cy(py+dy*.72+ny*lift*.55)];
    const gw=[];if(!hop&&d>220){const c=.4+R()*.18,h=.06+R()*.05;gw.push([c-h,c+h]);if(d>650&&R()<.6)gw.push([.7,.76+R()*.04]);}
    S.plan={p0:[px,py],c1,c2,p3:[x,y],t0:S.t,T,m0,hop,gw}; // clock starts at the last drawn frame, where (x,y,v) were measured: no lost frame on retarget
    n.classList.toggle('fly',!hop);if(hop)n.classList.remove('glide');
    S.lastCmd=performance.now();               // an idle flutter in progress is left to ease out on its own
    return new Promise(r=>S.done=r);}
  function tick(){const now=performance.now(),dt=clamp((now-S.t)/1000,0,.25),ts=now/1000;S.t=now;sync();
    const c=n.classList,K=k=>1-Math.exp(-dt*k);
    // 1. the path
    const P=S.plan;
    if(P){const u=Math.min(1,(now-P.t0)/P.T),s=herm(u,P.m0),ds=hermD(u,P.m0)/(P.T/1000);
      S.x=bz(s,P.p0[0],P.c1[0],P.c2[0],P.p3[0]);S.y=bz(s,P.p0[1],P.c1[1],P.c2[1],P.p3[1]);
      S.vx=bzD(s,P.p0[0],P.c1[0],P.c2[0],P.p3[0])*ds;S.vy=bzD(s,P.p0[1],P.c1[1],P.c2[1],P.p3[1])*ds;
      if(!P.hop)c.toggle('glide',P.gw.some(g=>u>g[0]&&u<g[1]));
      if(u>=1){S.plan=null;S.vx=S.vy=0;c.remove('fly','glide');if(!P.hop)S.land=now;const f=S.done;S.done=null;f&&f();}
      put();}
    // 2. mood → wing parameters (all eased, so nothing ever snaps)
    if(c.value!==S.cls){S.cls=c.value;S.lastCmd=now;}
    const flying=!!S.plan&&!S.plan.hop||c.contains('fly'),glide=c.contains('glide'),think=c.contains('think'),writing=c.contains('writing');
    const still=c.contains('still')&&!flying;const m=flying||glide?M.fly:(S.plan||S.exc)?M.hop:think?M.think:writing?M.write:still?M.still:M.rest,restMood=m===M.rest;
    for(const k of['lo','hi','bob','drift'])S.p[k]+=(m[k]-S.p[k])*K(7);
    S.gl+=((glide?1:0)-S.gl)*K(glide?9:6);S.fa+=((flying?1:0)-S.fa)*K(4);
    if(now>S.hold&&restMood===false)S.hold=0;
    const rt=S.hold>now?.05:TAU/m.per*S.bf;S.rate+=(rt-S.rate)*K(restMood?3:9);
    S.ph+=S.rate*dt*spd();
    const beat=Math.floor(S.ph/TAU);if(beat!==S.beat){S.beat=beat;S.bf=.86+R()*.3;S.af=.84+R()*.16;  // irregular beats
      if(restMood&&!S.exc&&R()<.38)S.hold=now+1100+R()*2200;}                                    // basking: wings stay open a while
    // 3. wings, in perspective: each wing rotates up about the body axis; the near edge grows as it rises toward you
    const span=(S.p.hi-S.p.lo)*S.af,shut=ph=>.5-.5*Math.cos(ph),g=S.gl,hover=14+1.6*Math.sin(ts*37);
    const thF=lerp(S.p.lo+span*shut(S.ph),hover,g)*D2R,thH=lerp((S.p.lo+span*shut(S.ph-.45))*.93,hover-2,g)*D2R; // hindwing trails the forewing
    const sw=(-4+6*Math.sin(S.ph))*(1-g)*D2R;
    const pj=(pts,th,al,sd,cmd)=>{const cs=Math.cos(th),sn=Math.sin(th),ca=Math.cos(al),sa=Math.sin(al),o=[];
      for(let i=0;i<pts.length;i+=2){const x=pts[i],y=pts[i+1],xr=x*ca-y*sa,yr=x*sa+y*ca,k=90/(90-xr*sn);o.push((sd*xr*cs*k).toFixed(2)+' '+(yr*k).toFixed(2));}
      return cmd(o);};
    const closed=o=>`M${o[0]} C${o[1]} ${o[2]} ${o[3]} C${o[4]} ${o[5]} ${o[6]} Z`,open=o=>`M${o[0]} C${o[1]} ${o[2]} ${o[3]}`;
    // the wing membrane bends: the outer part of each wing lags the stroke a little, so the tips curl and whip through
    const fx=.13*Math.sin(S.ph-1.15)*(1-g),hx=.1*Math.sin(S.ph-1.6)*(1-g);
    const flex=(pts,k)=>pts.map((v,i)=>{if(i%2===0){const t=Math.max(0,(v-5)/13);return v-k*5*t*t;}const t=Math.max(0,(pts[i-1]-5)/13);return v*(1+k*1.4*t*t);});
    const F={fw:flex(SH.fw,fx),fv:flex(SH.fv,fx),hw:flex(SH.hw,hx),hv:flex(SH.hv,hx)};
    for(const w of sides){w.fw.setAttribute('d',pj(F.fw,thF,sw*w.s,w.s,closed));w.fv.setAttribute('d',pj(F.fv,thF,sw*w.s,w.s,open));
      w.hw.setAttribute('d',pj(F.hw,thH,-sw*.5*w.s,w.s,closed));w.hv.setAttribute('d',pj(F.hv,thH,-sw*.5*w.s,w.s,open));}
    // 4. the body's small motions, kept apart from the path (style.left/top stay the path)
    let ox=0,oy=0;const D=S.p.drift;
    ox+=(2.4*Math.sin(ts*.83)+1.2*Math.sin(ts*1.91+1))*D;oy+=(3*Math.sin(ts*1.07+2)+1.3*Math.sin(ts*2.3))*D; // hover drift
    oy+=-S.p.bob*(1-g)*Math.sin(S.ph);                                                                         // each downstroke lifts it
    ox+=S.fa*(3*Math.sin(ts*2.9)+1.6*Math.sin(ts*5.3+1));oy+=S.fa*2.2*Math.sin(ts*3.7+.5);                    // the wobble of real flight
    const lt=(now-S.land)/1000;if(lt<2.5)oy+=1.6*(1-Math.cos(lt*6))*Math.exp(-lt*2.4);                         // soft landing: sink, settle
    if(!S.plan&&!S.exc&&restMood&&now-S.lastCmd>S.idleNext){const sd=R()<.5?-1:1;S.exc={t0:now,T:1500+R()*700,dx:sd*(8+R()*9),dy:-(5+R()*9)};S.idleNext=7000+R()*8000;}
    if(S.exc){const q=(now-S.exc.t0)/S.exc.T;if(q>=1){S.exc=null;S.lastCmd=now;}else{const e=Math.sin(Math.PI*q)**2;ox+=e*(S.exc.dx+3*Math.sin(TAU*q));oy+=e*S.exc.dy;}} // idle: flutter off, come back
    const vox=(ox-S.ox)/(dt||.016),voy=(oy-S.oy)/(dt||.016);S.ox=ox;S.oy=oy;
    S.vxs+=(S.vx+vox-S.vxs)*K(6);S.vys+=(S.vy+voy-S.vys)*K(6);
    bob.style.transform=`translate(${ox.toFixed(2)}px,${oy.toFixed(2)}px)`;
    // 5. heading and bank: lean into the direction of travel; turn to face what it points at
    const cxB=S.x+19+ox,cyB=S.y+oy;
    S.aimK+=((S.aim?1:0)-S.aimK)*K(5);
    let rt2=34*Math.tanh(S.vxs/380)+S.fa*4*Math.sin(ts*2.3)+1.8*Math.sin(ts*.6)*D;
    if(S.aim||S.aimK>.01){const a=S.aim||S.lastAim;if(a){S.lastAim=a;rt2=lerp(rt2,clamp(Math.atan2(a.x-cxB,cyB-a.y)/D2R,-80,80),S.aimK);}}
    const r0=S.rot;S.rot+=(rt2-S.rot)*K(5);S.rotV+=((S.rot-r0)/(dt||.016)-S.rotV)*K(8);bank=S.rot;
    tilt.style.transform=`rotate(${S.rot.toFixed(2)}deg)`;
    // 6. body flex: the abdomen trails turns and pumps with the beat; the antennae lag behind motion
    const bx=clamp(-S.rotV*.025,-2.2,2.2)+.25*Math.sin(S.ph)*S.p.bob,len=9.4+.45*Math.cos(S.ph)*Math.min(1,S.p.bob);
    abd.setAttribute('d',`M-1.15 .4 Q${(bx*.4-1.3).toFixed(2)} ${(len*.5).toFixed(2)} ${bx.toFixed(2)} ${len.toFixed(2)} Q${(bx*.4+1.3).toFixed(2)} ${(len*.5).toFixed(2)} 1.15 .4 Z`);
    const tdx=clamp(-S.vxs*.0035,-1.4,1.4),tdy=clamp(S.vys*.003,-1,1.4)+.35*Math.sin(ts*1.3),aL=[-5.6+tdx,-13.2+tdy],aR=[5.6+tdx,-13.2+tdy*.9];
    ant.setAttribute('d',`M-.4 -6.4 C-2 -10.5 ${(-3.8+tdx*.5).toFixed(2)} ${(-12.4+tdy*.5).toFixed(2)} ${aL[0].toFixed(2)} ${aL[1].toFixed(2)} M.4 -6.4 C2 -10.5 ${(3.8+tdx*.5).toFixed(2)} ${(-12.4+tdy*.5).toFixed(2)} ${aR[0].toFixed(2)} ${aR[1].toFixed(2)}`);
    clubs[0].setAttribute('cx',aL[0].toFixed(2));clubs[0].setAttribute('cy',aL[1].toFixed(2));clubs[1].setAttribute('cx',aR[0].toFixed(2));clubs[1].setAttribute('cy',aR[1].toFixed(2));
    // 7. glow that breathes; brighter and quicker while it thinks
    S.G+=((still?.38:1+(think?.55:0)+(writing?.12:0)+(flying?.15:0))-S.G)*K(3);
    const gg=S.G*(1+(think?.16*Math.sin(ts*TAU/1.4):.09*Math.sin(ts*TAU/4.6))),f=`drop-shadow(0 0 ${(3.6*gg).toFixed(1)}px rgba(255,255,255,${Math.min(1,.82*gg).toFixed(2)})) drop-shadow(0 0 ${(13*gg).toFixed(1)}px rgba(255,255,255,${(.3*gg).toFixed(2)}))`;
    if(f!==S.filt){n.style.filter=f;S.filt=f;}
    // 8. a faint light trail, strong only at speed
    const sp=Math.hypot(S.vxs,S.vys);S.tr+=((still?0:clamp((sp-40)/420,0,1))-S.tr)*K(5);
    const L=S.trail,last=L[L.length-1];
    if(!last||Math.hypot(cxB-last.x,cyB+2-last.y)>.8)L.push({x:cxB,y:cyB+2,t:now,a:S.tr});
    while(L.length&&(now-L[0].t>650||L.length>segs.length+1))L.shift();
    for(let i=0;i<segs.length;i++){const l=segs[i],a=L[i],b=L[i+1];
      if(!a||!b){l.setAttribute('opacity',0);continue;}
      const age=1-(now-a.t)/650,o=age*age*.42*Math.min(a.a,b.a);
      l.setAttribute('x1',a.x.toFixed(1));l.setAttribute('y1',a.y.toFixed(1));l.setAttribute('x2',b.x.toFixed(1));l.setAttribute('y2',b.y.toFixed(1));
      l.setAttribute('stroke-width',(.5+1.4*age).toFixed(2));l.setAttribute('opacity',o.toFixed(3));}
    if(false&&flying&&now-S.sparkT>150){S.sparkT=now;if(R()<.45){ /* sparks removed: they got in the way */const a=S.rot*D2R;spark(cxB-Math.sin(a)*8,cyB+Math.cos(a)*8);}}
    // 9. the beam, if pointing
    if(S.beam)drawBeam(now,cxB,cyB);}
  // beam: turn toward (x,y), then a thin ray of light grows from the head to it, holds, and slides off
  function beam(x,y,ms=2400){if(S.beam)S.beam.end();S.aim={x,y};S.lastCmd=performance.now();
    const g=document.createElementNS(NS,'g'),id='bmG'+(++flyTok),grad=document.createElementNS(NS,'linearGradient'),ln=document.createElementNS(NS,'line'),dot=document.createElementNS(NS,'circle');
    grad.id=id;grad.setAttribute('gradientUnits','userSpaceOnUse');grad.innerHTML='<stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset="1" stop-color="#fff" stop-opacity=".3"/>';
    ln.setAttribute('stroke',`url(#${id})`);ln.setAttribute('stroke-width','1.3');ln.setAttribute('stroke-linecap','round');
    dot.setAttribute('r','2.6');dot.setAttribute('fill','#fff');dot.setAttribute('opacity',0);
    g.append(grad,ln,dot);trail.appendChild(g);
    return new Promise(res=>{const b=S.beam={x,y,t0:performance.now()+380/spd(),ms:ms/spd(),g,grad,ln,dot,end(){g.remove();if(S.beam===b){S.beam=null;S.aim=null;}res();}};});}
  function drawBeam(now,cx,cy){const b=S.beam,a=S.rot*D2R,hx=cx+Math.sin(a)*6.6,hy=cy-Math.cos(a)*6.6,e=t=>t<0?0:t>1?1:1-Math.pow(1-t,3);
    const t=now-b.t0,grow=e(t/380),tail=e((t-(b.ms-420))/420),A=[lerp(hx,b.x,tail),lerp(hy,b.y,tail)],B=[lerp(hx,b.x,grow),lerp(hy,b.y,grow)];
    for(const[k,v]of[['x1',A[0]],['y1',A[1]],['x2',B[0]],['y2',B[1]]]){b.ln.setAttribute(k,v.toFixed(1));b.grad.setAttribute(k,v.toFixed(1));}
    b.ln.setAttribute('opacity',t<0?0:(1-tail*.6).toFixed(2));
    b.dot.setAttribute('cx',b.x);b.dot.setAttribute('cy',b.y);b.dot.setAttribute('opacity',(grow>.98?(1-tail)*.8:0).toFixed(2));
    if(t>b.ms)b.end();}
  (function loop(){try{tick();}catch(e){console.error(e);}setTimeout(loop,16);})();
  return{plan,beam,S};
})();
// the butterfly's flight: a curved path that leaves along its current heading, lifts, glides a little, and settles. Safe to call every frame.
function flyC(x,y){const n=nubC;n._tx=x;n._ty=y;++flyTok;camTo(board.getBoundingClientRect().top+scrollY+y);
  if(window.calm){ // calm motion: no flight, a short crossfade to the new place
    if(window.ariaSay)ariaSay('coach moves');
    return new Promise(res=>{n.style.transition='opacity .2s';n.style.opacity=0;setTimeout(()=>{n.style.left=x+'px';n.style.top=y+'px';n.style.opacity='';setTimeout(()=>{n.style.transition='';res();},220);},200);});}
  return BF.plan(x,y);}
const beam=(x,y,ms)=>BF.beam(x,y,ms);
function spark(x,y){const sp=document.createElement('div');sp.className='spark';sp.style.left=x+(Math.random()-.5)*8+'px';sp.style.top=y+(Math.random()-.5)*8+'px';board.appendChild(sp);
  setTimeout(()=>{sp.style.transform=`translate(${(Math.random()-.5)*12}px,${12+Math.random()*14}px)`;sp.style.opacity=0;},30);setTimeout(()=>sp.remove(),1600);}
/* the camera: one gentle scroll that eases toward whatever matters now (the butterfly's destination, the line being written).
   It moves only when its target is about to leave the comfortable middle of the screen, never jumps, and backs off if you scroll yourself. */
const cam={y:null,t:0,user:0};
['wheel','touchmove'].forEach(ev=>addEventListener(ev,()=>{cam.user=performance.now();},{passive:true}));
addEventListener('keydown',e=>{if(/^(PageUp|PageDown|Home|End)$/.test(e.key))cam.user=performance.now();});
function camTo(docY){cam.y=docY;if(!cam.t)camStep();}
function camStep(){cam.t=0;if(cam.y==null)return;if(performance.now()-cam.user<4000){cam.y=null;return;}
  const vh=innerHeight,cur=scrollY,lo=cur+vh*.2,hi=cur+vh*.72;let goal=cur;
  if(cam.y>hi)goal=cam.y-vh*.55;else if(cam.y<lo)goal=cam.y-vh*.3;
  goal=Math.max(0,Math.min(goal,document.documentElement.scrollHeight-vh));const d=goal-cur;
  if(Math.abs(d)<.6){cam.y=null;return;}
  scrollTo(0,cur+Math.sign(d)*Math.min(Math.abs(d)*.075+.4,22));cam.t=setTimeout(camStep,16);}
const docY=el=>{const r=el.getBoundingClientRect();return r.top+scrollY+r.height/2;};
function follow(el){const r=el.getBoundingClientRect();camTo(r.bottom+scrollY);}
let stillT=0;
async function write(el,ms=34,who=nubY){const cs=[...el.querySelectorAll('.c:not(.on)')];if(who===nubY){nubY.style.opacity=.9;clearTimeout(stillT);nubC.classList.add('still');}else{nubC.classList.remove('still');who.classList.add('writing');}let k=0;
  for(const c of cs){c.classList.add('on');if(++k%3===0)nubTo(who,c);if(k%40===0)follow(c);const ch=c.textContent;await sleep(c.classList.contains('m')?(c.classList.contains('disp')?900:420):ch===' '?ms*.7:/[.,:?]/.test(ch)?ms*4:ms*(.6+Math.random()*.8));}
  if(cs.length){nubTo(who,cs[cs.length-1]);follow(cs[cs.length-1]);}if(who===nubY){setTimeout(()=>nubY.style.opacity=.0,900);stillT=setTimeout(()=>nubC.classList.remove('still'),1800/speed);}else who.classList.remove('writing');}
function row(){const r=document.createElement('div');r.className='row';board.appendChild(r);r.Lt=document.createElement('div');r.Lt.className='side-l';r.M=document.createElement('div');r.Rt=document.createElement('div');r.Rt.className='side-r';r.append(r.Lt,r.M,r.Rt);return r;}
function you(parent,src,cls=''){const d=document.createElement('div');d.className='you chalk '+cls;addChars(d,src);parent.appendChild(d);return d;}
async function think(ms){nubC.classList.add('think');await sleep(ms);nubC.classList.remove('think');}
async function coach(parent,src,{aside,ponder=0}={}){const box_=parent.querySelector(':scope > .coach')||(()=>{const d=document.createElement('div');d.className='coach chalk';parent.appendChild(d);return d;})();
  nubTo(nubC,box_.lastElementChild||box_,!!box_.lastElementChild);if(ponder)await think(ponder);else await sleep(260); // no shiver for show: he only thinks visibly when he is actually weighing something
  if(aside){const a=document.createElement('div');a.className='aside';addChars(a,aside);box_.appendChild(a);await write(a,10,nubC);}
  const p=document.createElement('p');addChars(p,src);box_.appendChild(p);await write(p,22,nubC);rest(box_);return p;}
// once it has said its piece, it drifts off its words and settles just outside the note
// after speaking he settles just under his own note, in the margin, never against your text
function rest(el){if(coachAway)return;const r=rel(el),leftSide=!!el.closest('.side-l');setTimeout(()=>coachAway||flyC(leftSide?Math.max(r.x,r.r-48):r.x+4,r.y+r.h+20),500/speed);}
// a resting place in the right margin, well clear of the centre column
function perchX(){const m=document.querySelector('.row');const W=board.clientWidth;if(!m)return W*.5+340+(W*.5-340)*.4;const c=rel(m.children[1]);return c.r+Math.max(40,(W-c.r)*.58);}
function perch(y){if(coachAway)return;const cur=parseFloat(nubC.style.top)||0;return flyC(perchX(),y==null?cur:y);}
// after a gesture (pointing, holding, looking back) he drifts back out to the margin
['lookBack','hold','lift','weigh','pointAt'].forEach(n=>{const f=window[n];window[n]=async(...a)=>{const r=await f(...a);setTimeout(()=>perch(),700/speed);return r;};});
async function answer(parent,src){const box_=parent.querySelector(':scope > .coach');const d=document.createElement('div');d.className='reply';addChars(d,src);box_.appendChild(d);await write(d,30);return d;}
async function erase(el){const r=rel(el),s=document.createElement('div');s.className='smear';Object.assign(s.style,{left:r.x-10+'px',top:r.y-6+'px',width:r.w+20+'px',height:r.h+12+'px'});board.appendChild(s);
  nubY.style.opacity=.9;nubY.style.left=r.x+'px';nubY.style.top=r.y+r.h/2+'px';await sleep(80);requestAnimationFrame(()=>{s.classList.add('go');nubY.style.left=r.r+'px';});
  el.classList.add('erased');await sleep(800);nubY.style.opacity=0;return s;}
function dust(x,y,n=12){for(let i=0;i<n;i++){const d=document.createElement('div');d.className='dust';d.style.left=x+(Math.random()-.5)*20+'px';d.style.top=y+'px';board.appendChild(d);
  requestAnimationFrame(()=>{d.style.transform=`translate(${(Math.random()-.5)*26}px,${18+Math.random()*26}px)`;d.style.opacity=0;});setTimeout(()=>d.remove(),1200/speed+200);}}

/* ---------- figures the coach draws ---------- */
function frames(svg){svg.setAttribute('viewBox','0 0 940 150');const g=G(svg,'chalkF');
  const fr=[['put a',['a']],['put b',['b','a']],['get a',['a','b'],'a'],['put c',['c','a'],null,'b']],fw=235;
  fr.forEach(([l,ks,hl,ev],i)=>{const x0=i*fw+20;T(g,x0+60,26,l,K.soft,22,'middle','Newsreader',true);
    ks.forEach((k,j)=>{const on=k===hl;P(g,box(x0+j*66,48,56,52),on?K.g:K.chalk,2.4);T(g,x0+j*66+28,83,k,on?K.g:K.chalk,26);});
    if(ev){const ex=x0+140;T(g,ex+16,83,ev,K.p,26);P(g,ln(ex,58,ex+32,96,.4),K.p,2.6);T(g,ex+16,128,'evicted',K.p,18,'middle','Newsreader',true);}
    if(i<3)P(g,arr(x0+ks.length*66+(ev?0:10),74,x0+fw-30,74),K.faint,2);});}
function lru(svg){svg.setAttribute('viewBox','0 0 930 262');const g=G(svg,'chalkF');const sx=[300,520];
  P(g,box(40,140,150,64),K.soft,2.2);T(g,115,182,'head',K.soft,24);P(g,box(740,140,150,64),K.soft,2.2);T(g,815,182,'tail',K.soft,24);
  [[190,300],[410,520],[630,740]].forEach(([a,b])=>{P(g,arr(a+6,158,b-6,158),K.faint,2);P(g,arr(b-6,186,a+6,186),K.faint,2);});
  P(g,box(390,22,150,52),K.coach,2.4);T(g,465,57,'map',K.coach,24);
  const nodes={};[['b',0],['a',1]].forEach(([k,i])=>{const ng=document.createElementNS(NS,'g');ng.style.transition='transform .8s cubic-bezier(.5,0,.2,1)';g._k.appendChild(ng);
    P(ng,box(sx[0],140,110,64),K.chalk,2.6);T(ng,sx[0]+55,182,k,K.chalk,28);ng.style.transform=`translate(${sx[i]-sx[0]}px,0)`;nodes[k]=ng;});
  P(g,arr(440,80,370,134),K.coach,2);P(g,arr(490,80,570,134),K.coach,2);
  const lab=T(g,465,250,'',K.g,21,'middle','Newsreader',true);
  return{async getA(){const b=board.getBoundingClientRect(),s=svg.getBoundingClientRect(),k=s.width/930,at=(X,Y)=>flyC(s.left-b.left+X*k,s.top-b.top+Y*k);
    at(575,112);await sleep(900);
    lab.style.opacity=1;lab.textContent='get(a): unlink a';nodes.a.style.transform=`translate(${sx[1]-sx[0]}px,-70px)`;at(575,44);await sleep(1000);
    nodes.a.style.transform='translate(0px,-70px)';nodes.b.style.transform=`translate(${sx[1]-sx[0]}px,0)`;at(355,44);lab.textContent='…slide b back';await sleep(1000);
    nodes.a.style.transform='translate(0,0)';at(355,112);await sleep(650);dust(s.left-b.left+(sx[0]+55)*k,s.top-b.top+204*k,14);lab.textContent='a is most recent';await sleep(900);}};}

/* ---------- the session ---------- */
async function session(){
  await sleep(1400);$('hint').style.opacity=0;await sleep(600);setTimeout(()=>$('hint').remove(),1400);
  // zen: your work stays in the middle. The coach uses the sides:
  //   right = questions about the problem itself; left = notes on how you are working (moves, heuristics, what it noticed)
  let r=row();const t=you(r.M,'LRU cache','title');await write(t,70);
  const p1=you(r.M,'get(key), put(key, value). Fixed capacity: when it’s full, evict the [[least recently used|lru]] key. Both O(1).');await write(p1);
  await coach(r.Rt,'What’s this for: an interview, or to really understand it?');
  await sleep(500);await answer(r.Rt,'Interview in 3 weeks. I can’t explain why it works.');
  await coach(r.Rt,'Then we’ll make it yours. What does “least recently used” mean, exactly?');await underline('lru');

  r=row();const p2=you(r.M,'A key is [[used|used]] when get or put touches it. Evict the one whose last use is oldest.');await write(p2);
  await underline('used',K.g);await tick('used',K.g,14);
  await coach(r.Lt,'Good: you pinned down the words before the solution.',{aside:'understanding the problem'});

  r=row();const p3=you(r.M,'Capacity 2: put a, put b, get a, put c → [[b is evicted.|bev]]');await write(p3);
  await coach(r.Lt,'Make it small and play it out. Let me draw what you said.');
  const f=row();f.M.innerHTML='<div class="fig"><svg></svg></div>';frames(f.M.querySelector('svg'));relayout();follow(f);await drawIn(f.M.querySelector('svg'));
  await tick('bev');

  r=row();const p4=you(r.M,'Plan: a hashmap + a [[doubly|dll]] linked list.');await write(p4);await sleep(400);
  await circle('dll');const c4=await coach(r.Rt,'Where did “doubly” come from? Could you get there without remembering it?');await point(c4,'dll');
  await sleep(500);await answer(r.Rt,'Honestly, I just remember it.');
  await coach(r.Lt,'Then solve a simpler problem first. Forget O(1). What’s the plainest thing that works?',{aside:'a heuristic, since you’re stuck'});

  r=row();const p5=you(r.M,'Plainest: ');await write(p5);const seg=document.createElement('span');addChars(seg,'keep a timestamp on every key');p5.appendChild(seg);await write(seg,38);
  await sleep(1300);await erase(seg);await sleep(200);
  addChars(p5,' a list, most recent first. get must [[scan|scan]] it, so O(n).');await write(p5);
  await coach(r.Lt,'Timestamps still need a scan to find the oldest. Good that you caught it.',{aside:'you erased an idea'});
  await underline('scan',K.g);await coach(r.Rt,'Now work backwards. What must finding, and moving to the front, each cost?');

  r=row();const p6=you(r.M,'find in O(1) → a map\nmove to front in O(1) → [[unlink it from the middle|unl]] → I need its prev → doubly.');await write(p6);
  await underline('unl',K.g);await tick('unl');

  // you scribble the structure; the coach erases it and redraws it cleanly, then makes it move
  const f2=row();f2.M.innerHTML='<div class="fig"><svg></svg></div>';const svg=f2.M.querySelector('svg');svg.setAttribute('viewBox','0 0 930 260');relayout();follow(f2);
  const sg=G(svg,'chalkF');[[60,150],[300,150],[520,150],[760,150]].forEach(([x,y])=>P(sg,scrib(x,y,110,50),K.chalk,2));
  P(sg,ln(175,175,295,170,6)+' '+ln(415,172,515,178,6)+' '+ln(635,176,755,170,6),K.chalk,2);
  T(sg,115,182,'h',K.chalk,26);T(sg,355,182,'b',K.chalk,26);T(sg,575,182,'a',K.chalk,26);T(sg,815,182,'t',K.chalk,26);
  await drawIn(svg);await sleep(700);
  await coach(f2.Lt,'Let me tidy that. Same boxes, same arrows: only neater.');
  await erase(svg);await sleep(300);sg.remove();svg.classList.remove('erased');
  const api=lru(svg);await drawIn(svg);await sleep(400);await api.getA();
  await coach(f2.Rt,'There’s your “doubly”: prev lets you unlink without walking the list. You derived it.');

  // code, in the middle; the coach's own test on the right
  r=row();const code=document.createElement('div');code.className='code chalk';r.M.appendChild(code);
  const lines=[['','def put(self, k, v):'],['k1','    if [[len(self.map) == self.cap|tFull]]:'],['k2','        self._evict_tail()'],['k3','    if [[k in self.map|tHas]]:'],['k4','        self._unlink(self.map[k])'],['','    self._push_front(Node(k, v))']];
  lines.forEach(([id,s])=>{const l=document.createElement('div');l.className='l';if(id)l.id=id;addChars(l,s);code.appendChild(l);});await write(code,16);
  const ct=document.createElement('div');ct.className='coach code chalk';r.Rt.appendChild(ct);
  [['','# my test'],['','c = LRUCache(2)'],['','c.put(a, 1); c.put(b, 2)'],['','c.put(b, 20)'],['hA','assert c.get(a) == 1']].forEach(([id,s])=>{const l=document.createElement('div');l.className='l';if(id)l.id=id;addChars(l,s);ct.appendChild(l);});
  nubTo(nubC,ct,false);await think(900);await write(ct,18,nubC);rest(ct);await sleep(300);const x1=await cross('hA',12);
  await coach(r.Rt,'Yours pass. Mine doesn’t.');
  await coach(r.Lt,'Take the smallest failing case and trace it by hand.',{aside:'a heuristic'});
  r=row();const p8=you(r.M,'put(b) when full: it evicts a first, and only then sees b was already there. [[Wrong order.|ord]]');await write(p8);
  await pointAt('tFull');await circle('tFull',K.p,8,4);await pointAt('tHas');await circle('tHas',K.g,8,4);
  await coach(r.Rt,'Yes. Those two checks. Swap them.');

  for(const id of ['k1','k2','k3','k4'])$(id).classList.add('erased');await erase(code.children[1]);await erase(code.children[3]);
  marks.splice(-2).forEach(m=>{m.g.style.transition='opacity .8s';m.g.style.opacity=0;});
  const fixed=['    if k in self.map:','        self._unlink(self.map.pop(k))','    elif len(self.map) == self.cap:','        self._evict_tail()'];
  const anchor=code.children[5];const fresh=fixed.map(s=>{const l=document.createElement('div');l.className='l';addChars(l,s);anchor.before(l);return l;});
  relayout();
  for(const l of fresh)await write(l,20);
  unmark(x1);await sleep(300);await tick('hA',K.g,12);
  await coach(r.Rt,'Passes. You found it yourself.');
  const ag=document.createElement('div');ag.className='again chalk';ag.textContent='↻ again';ag.style.top=(board.scrollHeight-board.offsetHeight*0+0)+'px';board.appendChild(ag);ag.style.position='relative';ag.style.marginTop='4vh';
  requestAnimationFrame(()=>ag.style.opacity=1);ag.onclick=()=>location.reload();
}
function againBtn(){const ag=document.createElement('div');ag.className='again chalk';ag.textContent='↻ again';board.appendChild(ag);ag.style.position='relative';ag.style.marginTop='4vh';requestAnimationFrame(()=>ag.style.opacity=1);ag.onclick=()=>location.reload();}

/* ================= a dice puzzle ================= */
const STAR='#f4e2ae',MIST='#a9a4bd';
function diceTree(svg){svg.setAttribute('viewBox','0 0 900 450');const g=G(svg,'chalkF'),X=[30,330,630],D=[];
  const C2={2:[47,85],4:[109,85],6:[47,193],1:[40,292],3:[86,292],5:[132,292]};
  X.forEach((x0,i)=>{T(g,x0+120,24,`roll ${i+1}`,K.soft,21,'middle','Newsreader',true);
    wash(g,x0,38,240,362,'#ffffff',.035,16);P(g,rr(x0,38,240,362,16),K.faint,1.3);
    const d={};d[2]=die(g,x0+22,60,50,2,K.chalk);d[4]=die(g,x0+84,60,50,4,K.chalk);
    T(g,x0+146,80,'keep',K.soft,18,'start','Newsreader',true);T(g,x0+146,101,'rolling',K.soft,18,'start','Newsreader',true);fo(g,x0+212,89,'\\dfrac13',K.soft,21);
    d[6]=die(g,x0+22,168,50,6,STAR);T(g,x0+146,199,'stop',STAR,18,'start','Newsreader',true);fo(g,x0+212,193,'\\dfrac16',STAR,21);
    d[1]=die(g,x0+20,272,40,1,MIST,.55);d[3]=die(g,x0+66,272,40,3,MIST,.55);d[5]=die(g,x0+112,272,40,5,MIST,.55);
    T(g,x0+20,348,'the run fades away',MIST,17,'start','Newsreader',true);fo(g,x0+212,292,'\\dfrac12',MIST,21);
    if(i<2)flow(g,x0+240,85,x0+300,85,K.soft);D.push(d);});
  const tg=document.createElementNS(NS,'g');svg.appendChild(tg);
  const cen=(i,f)=>[X[i]+C2[f][0],C2[f][1]];
  const toB=(x,y)=>{const b=board.getBoundingClientRect(),s=svg.getBoundingClientRect(),k=s.width/900;return[s.left-b.left+x*k,s.top-b.top+y*k];};
  const ride=(x,y)=>{const[bx,by]=toB(x,y);flyC(bx-19,by-50);};
  const tone=f=>f===6?STAR:f%2?MIST:'#ffffff';
  // kept: the light blooms into a small burst of stars. Lost: it comes apart into dust that drifts up and away
  async function burst(x,y,kept){const n=kept?14:18,ps=[];for(let i=0;i<n;i++){const a=kept?i/n*6.283+Math.random()*.3:Math.random()*6.283,sp=kept?28+Math.random()*26:8+Math.random()*16,
      c=el(tg,'circle',{cx:x,cy:y,r:kept?1.6+Math.random()*1.4:1+Math.random()*1.2,fill:kept?STAR:'#d9d5e6'},true);c.style.filter=`drop-shadow(0 0 4px ${kept?STAR:'#ffffff'})`;ps.push({c,a,sp,up:kept?0:22+Math.random()*30});}
    const t0=performance.now(),T=(kept?1100:1700)/speed;for(;;){const k=Math.min(1,(performance.now()-t0)/T),e=1-Math.pow(1-k,3);
      ps.forEach(p=>{p.c.setAttribute('cx',(x+Math.cos(p.a)*p.sp*e).toFixed(1));p.c.setAttribute('cy',(y+Math.sin(p.a)*p.sp*e*(kept?1:.4)-p.up*e).toFixed(1));p.c.setAttribute('opacity',(1-k).toFixed(2));});
      if(k>=1)break;await new Promise(r=>setTimeout(r,16));}ps.forEach(p=>p.c.remove());}
  async function run(faces,kept){const pts=faces.map((f,i)=>cen(i,f)),lit=[],trails=[];
    ride(...pts[0]);await sleep(700);
    const tok=el(tg,'circle',{cx:pts[0][0],cy:pts[0][1],r:7,fill:'#fff'},true);glowOn(tok,'#fff');
    glowOn(D[0][faces[0]],tone(faces[0]));lit.push(D[0][faces[0]]);await sleep(500);
    for(let i=1;i<pts.length;i++){const a=pts[i-1],b=pts[i],mx=(a[0]+b[0])/2,d=`M${a[0]} ${a[1]} C${mx} ${a[1]} ${mx} ${b[1]} ${b[0]} ${b[1]}`;
      const tr=G(svg,'chalkF');svg.insertBefore(tr,tg);P(tr,d,'#ffffff',1.6).setAttribute('opacity',.7);trails.push(tr);
      ride(...b);await Promise.all([moveTok(tok,d,1000,tg),drawIn(tr)]);glowOn(D[i][faces[i]],tone(faces[i]));lit.push(D[i][faces[i]]);await sleep(450);}
    const end=pts[pts.length-1];tok.style.transition='opacity .5s, filter .5s';
    if(kept){tok.setAttribute('fill',STAR);glowOn(tok,STAR);await sleep(350);burst(end[0],end[1],true);await sleep(500);tok.style.opacity=.55;}
    else{tok.style.opacity=0;burst(end[0],end[1],false);await sleep(700);}
    await sleep(500);trails.forEach(t=>{t.style.transition='opacity 1.2s';t.style.opacity=kept?.38:.06;});lit.forEach(glowOff);}
  return{run,async bracket(){X.forEach(x0=>{const p=P(g,rr(x0+10,156,220,234,12),K.coach,1.8);p.setAttribute('stroke-dasharray','6 7');});
      fo(g,450,428,'\\text{every roll ends the run with probability }\\tfrac23',K.coach,22);await drawIn(svg);}};}
function simChart(svg){svg.setAttribute('viewBox','0 0 900 320');const g=G(svg,'chalkF'),X0=80,X1=850,Y0=270,ym=v=>Y0-(v-1)*(210/2.4);
  P(g,ln(X0,40,X0,Y0,.4),K.faint,1.6);P(g,ln(X0,Y0,X1,Y0,.4),K.faint,1.6);
  [[1,'1'],[1.5,'\\tfrac32'],[2,'2'],[3,'3']].forEach(([v,t])=>fo(g,X0-14,ym(v),t,K.soft,16,'end'));
  const a=P(g,`M${X0} ${ym(1.5)} L${X1} ${ym(1.5)}`,STAR,1.5);a.setAttribute('stroke-dasharray','5 8');
  const b=P(g,`M${X0} ${ym(3)} L${X1} ${ym(3)}`,MIST,1.5);b.setAttribute('stroke-dasharray','2 8');
  T(g,X1,ym(3)-12,'your guess',MIST,15,'end','Newsreader',true);T(g,(X0+X1)/2,306,'runs where every roll was even',K.soft,15,'middle','Newsreader',true);
  let s=9;const rnd=()=>{s=(s*16807)%2147483647;return s/2147483647;},avg=[];let tot=0,kept=0;
  while(kept<4000){let n=0,ok=true;for(;;){n++;const r=1+Math.floor(rnd()*6);if(r===6)break;if(r%2){ok=false;break;}}if(ok){kept++;tot+=n;avg.push(tot/kept);}}
  const line=el(g,'polyline',{fill:'none',stroke:'#ffffff','stroke-width':2.2,'stroke-linejoin':'round','stroke-linecap':'round'},true);line.style.filter='drop-shadow(0 0 4px rgba(255,255,255,.55))';
  const lab=T(g,X1,30,'',K.chalk,17,'end');lab.dataset.d=1;lab.style.opacity=1;
  return{async play(){const pts=[];for(let i=0;i<avg.length;i+=20){pts.push(`${(X0+(i/avg.length)*(X1-X0)).toFixed(1)},${ym(Math.min(3.3,avg[i])).toFixed(1)}`);line.setAttribute('points',pts.join(' '));lab.textContent=`${i+1} runs · mean ${avg[i].toFixed(2)}`;await sleep(18);}
    lab.textContent=`${avg.length.toLocaleString()} runs · mean ${avg[avg.length-1].toFixed(2)}`;}};}
async function dice(){
  await sleep(1400);$('hint').style.opacity=0;await sleep(600);setTimeout(()=>$('hint').remove(),1400);
  let r=row();const t=you(r.M,'Dice, conditioned','title');await write(t,70);
  const p1=you(r.M,'Roll a fair die until the first 6. Given that every roll was even, what is the expected number of rolls?');await write(p1);
  await coach(r.Rt,'Before any math: guess. A number, and how sure you are.');
  await sleep(400);await answer(r.Rt,'3. Only 2, 4 and 6 can show up, so it’s like a 3-sided die. 80% sure.');
  const g1=you(r.M,String.raw`Guess: $E[N] = $[[$3$|guess]], 80% sure.`);await write(g1);
  await coach(r.Lt,'Good. A guess on the board is something we can test. I’ll keep it lit while we work.',{aside:'guess first, then check'});await hold('guess');

  r=row();await coach(r.Rt,String.raw`Test it on the smallest case. What is $P(N=1 \mid \text{all even})$?`);
  const p2=you(r.M,String.raw`$P(N=1,\ \text{all even}) = \tfrac16$
$P(\text{all even}) = \sum_{n\ge1}\left(\tfrac13\right)^{n-1}\tfrac16 = \tfrac14$
so $P(N=1 \mid \text{all even}) = \dfrac{1/6}{1/4} = $[[$\tfrac23$|p1]]`);await write(p2,30);
  await circle('p1',K.coach,10,6);
  await coach(r.Rt,String.raw`A 3-sided die would give $\tfrac13$ here, so something’s off. Either the 3-sided-die idea is wrong, or there’s an arithmetic slip. My bet:`);await weigh('guess','p1',.7,['the 3-sided-die idea is wrong','an arithmetic slip']);
  await coach(r.Rt,'Your arithmetic checks out. So the 3-sided-die idea is what’s wrong.');
  await coach(r.Lt,'When a model fails on a tiny case, draw what the condition throws away.',{aside:'a heuristic'});

  const f=row();f.M.innerHTML='<div class="fig" id="treeFig"><svg></svg></div>';const svg=f.M.querySelector('svg'),tree=diceTree(svg);relayout();follow(f);await drawIn(svg);
  await coach(f.Lt,'Three runs. Watch which ones survive.');
  await tree.run([4,2,6],true);await coach(f.Lt,'4, 2, 6: kept, $N=3$.');
  await tree.run([2,3],false);await coach(f.Lt,'2, 3: thrown away.');
  await tree.run([6],true);await coach(f.Lt,'6: kept, $N=1$.');
  await tree.bracket();
  await coach(f.Rt,'The odd rolls don’t disappear. They end the run, and then the run is thrown away. Long runs get thrown away more often.');

  r=row();const p4=you(r.M,String.raw`So a run stops at the first roll in $\{1,3,5,6\}$: geometric, with $p = \tfrac23$.
Which of the four it stops on doesn't depend on when it stops. So
$$E[N \mid \text{all even}] \;=\; E[N] \;=\; \frac{1}{2/3} \;=\; \htmlId{ans}{\tfrac32}$$`);await write(p4,30);
  await tick('ans');
  await coach(r.Rt,'You guessed 3 at 80%. Where did the intuition go wrong?');await lift('guess');follow(p4);await sleep(500);
  await sleep(400);await answer(r.Rt,'“All even” doesn’t just remove the odd faces. It removes long runs, since a long run is more likely to hit an odd number.');
  await coach(r.Lt,'That’s the lesson worth keeping: a condition changes which runs you average over.',{aside:'looking back'});

  r=row();await coach(r.Rt,'Can you check it another way?');await sleep(300);await answer(r.Rt,'Simulate it.');const myBet=await coach(r.Lt,'My bet before we run it: the average lands near 1.4.');
  const f2=row();f2.M.innerHTML='<div class="fig"><svg></svg></div>';const s2=f2.M.querySelector('svg'),sim=simChart(s2);relayout();follow(f2);await drawIn(s2);await sim.play();
  await retract(myBet);await coach(r.Lt,'I was wrong. It’s 1.5.');
  await coach(f2.Rt,String.raw`It settles at $1.5$. Your $3$ was twice too high.`);

  r=row();await coach(r.Rt,String.raw`A variation: given that no 5 shows up before the first 6, what is $E[N]$? Guess, then use the same move.`);
  const p6=you(r.M,String.raw`Same move: the run stops at the first roll in $\{5,6\}$, so $p=\tfrac13$, and [[$E[N \mid \text{no } 5] = 3$|v]].`);await write(p6,30);
  await tick('v');
  await coach(r.Lt,'Same move, different stopping set. That one is worth saving.',{aside:'a move you can reuse'});
  const lb=await coach(r.Lt,'Before we stop: look at the path you took.',{aside:'looking back'});await lookBack(['guess','p1','ans','v']);follow(lb);
  againBtn();}
(function nightLight(){const night=$('night'),lamp=$('lamp');let was=null; // the board is evenly lit; a spotlight blooms only while he points
  setInterval(()=>{const bm=BF.S.beam;if(!!bm===was&&!bm)return;was=!!bm;night.style.opacity=lamp.style.opacity=bm?'1':'0';
    if(bm)[night,lamp].forEach(e=>{e.style.setProperty('--bx',bm.x.toFixed(1)+'px');e.style.setProperty('--by',bm.y.toFixed(1)+'px');e.style.setProperty('--br','300px');});
    lamp.style.setProperty('--bi','.07');night.style.setProperty('--yy','-9999px');},60);})();
/* ================= the live board: you write; the coach watches and reacts ================= */
/* ---- helpers kept from the live board ---- */
const esc=s=>s.replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const BB=()=>board.getBoundingClientRect();
function rowAfter(after){const r=row();if(after){let a=after.closest('.row');while(a.nextElementSibling&&a.nextElementSibling.classList.contains('row')&&!a.nextElementSibling.classList.contains('u'))a=a.nextElementSibling;a.after(r);}return r;}
function textNodes(el){const w=document.createTreeWalker(el,NodeFilter.SHOW_TEXT,{acceptNode:n=>n.parentElement&&n.parentElement.closest('.katex-mathml')?NodeFilter.FILTER_REJECT:NodeFilter.FILTER_ACCEPT});const a=[];let n;while((n=w.nextNode()))a.push(n);return a;}
function findRange(el,pat){const ns=textNodes(el);if(!ns.length)return null;let s='';const st=[];ns.forEach(n=>{st.push(s.length);s+=n.data;});
  let i,len;if(pat instanceof RegExp){const m=new RegExp(pat.source,pat.flags.replace('g','')).exec(s);if(!m)return null;i=m.index;len=m[0].length;}
  else{i=s.toLowerCase().indexOf(pat.toLowerCase());if(i<0)return null;len=pat.length;}
  const at=(off,end)=>{for(let k=0;k<ns.length;k++){const L=ns[k].data.length;if(end?off<=st[k]+L:off<st[k]+L)return[ns[k],off-st[k]];}const k=ns.length-1;return[ns[k],ns[k].data.length];};
  const r=document.createRange();const[a,ao]=at(i,false),[b,bo]=at(i+len,true);r.setStart(a,ao);r.setEnd(b,bo);return r;}

/* ================= the vision demo: things you (or the coach) ask the board to do ================= */
// a request is written like any other line, with a quiet arrow; the coach's hands (the butterfly) carry it out
function request(parent,src){return you(parent,'→ '+src,'req');}
// a spawned card: its chalk outline draws itself around the content, and stays pinned to it
async function outline(el,c=K.soft){return mark(g=>{const r=rel(el);P(g,rr(r.x-14,r.y-12,r.w+28,r.h+24,12),c,1.3);});}
function card(parent,cls=''){const d=document.createElement('div');d.className='vcard '+cls;parent.appendChild(d);return d;}
function line(parent,src,cls=''){const d=document.createElement('div');d.className=cls;addChars(d,src);parent.appendChild(d);return d;}
async function hands(el){const r=rel(el);await flyC(Math.min(r.r+18,colR(el)+9),r.y+10);}
function codeBox(parent,cap,src,{dots=0}={}){const b=document.createElement('div');b.className='code chalk vcode';
  b.innerHTML=`<div class="cap"><span>${cap}</span><span class="dots">${'<i></i>'.repeat(dots)}</span></div><div class="src"></div><div class="res"></div>`;
  addChars(b.querySelector('.src'),src);parent.appendChild(b);return b;}
const rng=(seed=11)=>()=>{seed=(seed*16807)%2147483647;return seed/2147483647;};

/* scene 2: a hundred dice, the 5s lit, a counter */
function diceGrid(svg,rolls){svg.setAttribute('viewBox','0 0 940 300');const g=G(svg,'chalkF'),s=34,gap=12,dice=[];
  rolls.forEach((f,i)=>{const x=10+(i%20)*(s+gap),y=40+Math.floor(i/20)*(s+gap);const dg=die(g,x,y,s,f,f===5?'#f4e2ae':K.chalk,1);
    dg.querySelectorAll('.dr').forEach(e=>{e.dataset.d=1;e.style.opacity=1;});dg.style.opacity=0;dg.style.transition='opacity .25s';dice.push({dg,f});});
  const cnt=T(g,930,24,'',K.chalk,20,'end');cnt.dataset.d=1;cnt.style.opacity=1;
  return{async roll(){let n=0;for(const d of dice){d.dg.style.opacity=d.f===5?1:.55;if(d.f===5){n++;cnt.textContent=`5s so far: ${n}`;glowOn(d.dg,'#f4e2ae');}await sleep(28);}
      cnt.textContent=`${n} fives in 100 rolls`;return n;}};}
/* bars for each face, with the expected count */
function faceBars(svg,rolls){svg.setAttribute('viewBox','0 0 940 300');const g=G(svg,'chalkF'),X0=90,W=120,Y0=250,H=180,max=30,cnt=[1,2,3,4,5,6].map(f=>rolls.filter(r=>r===f).length);
  P(g,ln(X0-20,Y0,X0+6*W,Y0,.4),K.faint,1.5);
  const ey=Y0-(100/6)/max*H,ex=P(g,`M${X0-20} ${ey} L${X0+6*W} ${ey}`,K.coach,1.4);ex.setAttribute('stroke-dasharray','5 8');fo(g,X0+6*W+6,ey,'\\tfrac{100}{6}\\approx 16.7',K.coach,17,'start');
  const bars=cnt.map((c,i)=>{const x=X0+i*W+24,b=el(g,'rect',{x,y:Y0,width:W-48,height:0,rx:6,fill:i===4?'rgba(244,226,174,.22)':'rgba(236,233,226,.1)',stroke:i===4?'#f4e2ae':K.chalk,'stroke-width':1.6},true);
    T(g,x+(W-48)/2,Y0+28,String(i+1),K.soft,18);const v=T(g,x+(W-48)/2,Y0-8,'',i===4?'#f4e2ae':K.chalk,17);v.dataset.d=1;v.style.opacity=1;return{b,v,c};});
  return{async grow(){for(let k=1;k<=30;k++){bars.forEach(o=>{const h=o.c/max*H*k/30;o.b.setAttribute('y',Y0-h);o.b.setAttribute('height',h);o.v.setAttribute('y',Y0-h-8);o.v.textContent=Math.round(o.c*k/30);});await sleep(26);}}};}
/* scene 3: 10,000 runs of 100 rolls: the count of 5s, as a histogram that fills in, with the binomial curve */
function countHist(svg){svg.setAttribute('viewBox','0 0 940 320');const g=G(svg,'chalkF'),X0=60,X1=900,Y0=270,lo=4,hi=32,bw=(X1-X0)/(hi-lo+1),r=rng(5),bins=new Array(hi-lo+1).fill(0);
  const runs=[];for(let k=0;k<10000;k++){let n=0;for(let i=0;i<100;i++)if(r()<1/6)n++;runs.push(n);}
  P(g,ln(X0,Y0,X1,Y0,.4),K.faint,1.5);[5,10,15,20,25,30].forEach(v=>T(g,X0+(v-lo+.5)*bw,Y0+26,String(v),K.soft,15));
  T(g,(X0+X1)/2,Y0+48,'number of 5s in 100 rolls',K.soft,16,'middle','Newsreader',true);
  const rects=bins.map((_,i)=>el(g,'rect',{x:X0+i*bw+2,y:Y0,width:bw-4,height:0,rx:3,fill:'rgba(236,233,226,.16)',stroke:'rgba(236,233,226,.6)','stroke-width':1},true));
  const lab=T(g,X1,28,'',K.chalk,18,'end');lab.dataset.d=1;lab.style.opacity=1;
  const peak=10000*0.107,sc=200/peak; // the tallest bin is about 10.7% of runs
  return{async fill(){for(let k=0;k<runs.length;k+=250){for(let j=k;j<k+250;j++){const v=runs[j];if(v>=lo&&v<=hi)bins[v-lo]++;}
        bins.forEach((c,i)=>{const h=c*sc;rects[i].setAttribute('y',Y0-h);rects[i].setAttribute('height',h);});lab.textContent=`${(k+250).toLocaleString()} runs`;await sleep(40);}
      const mean=runs.reduce((a,b)=>a+b,0)/runs.length,sd=Math.sqrt(runs.reduce((a,b)=>a+(b-mean)**2,0)/runs.length);
      // the binomial curve, drawn over the bars
      let d='';for(let v=lo;v<=hi;v+=.25){const z=(v-100/6)/Math.sqrt(100*(1/6)*(5/6)),y=10000*Math.exp(-z*z/2)/(Math.sqrt(2*Math.PI)*Math.sqrt(100*(1/6)*(5/6)));d+=(d?'L':'M')+(X0+(v-lo+.5)*bw).toFixed(1)+' '+(Y0-y*sc).toFixed(1)+' ';}
      P(g,d,K.coach,2);fo(g,X0+(26-lo)*bw,90,`\\mu = ${mean.toFixed(2)},\\ \\sigma = ${sd.toFixed(2)}`,K.coach,19,'start');await drawIn(svg);return{mean,sd};}};}
/* scene 4: a flow that moves: get(key) through an LRU cache */
function flowFig(svg){svg.setAttribute('viewBox','0 0 940 330');const g=G(svg,'chalkF');
  const N={get:[60,40,170,54,'get(key)'],q:[330,30,200,74,'key in map?'],mv:[640,40,240,54,'move node to front'],ret:[640,200,240,54,'return its value'],miss:[330,200,200,54,'return −1']};
  Object.entries(N).forEach(([k,[x,y,w,h,t]])=>{if(k==='q'){P(g,`M${x+w/2} ${y} L${x+w} ${y+h/2} L${x+w/2} ${y+h} L${x} ${y+h/2} Z`,K.coach,2);}else P(g,rr(x,y,w,h,12),K.chalk,2);T(g,x+w/2,y+h/2+6,t,k==='q'?K.coach:K.chalk,19);});
  flow(g,230,67,330,67,K.soft);flow(g,530,67,640,67,K.soft);T(g,585,56,'yes',K.g,15,'middle','Newsreader',true);
  const dn=P(g,'M430 104 L430 196',K.soft,2);P(g,hd(430,150,430,196),K.soft,2);T(g,446,158,'no',K.p,15,'start','Newsreader',true);P(g,'M760 94 L760 196'+hd(760,150,760,196),K.soft,2);
  const tg=document.createElementNS(NS,'g');svg.appendChild(tg);
  return{async trace(hit){const tok=el(tg,'circle',{cx:145,cy:67,r:8,fill:'#fff'},true);glowOn(tok,'#fff');
      await moveTok(tok,'M145 67 L330 67 L430 67',900,tg);await sleep(300);
      if(hit){await moveTok(tok,'M430 67 L640 67 L760 67',900,tg);await moveTok(tok,'M760 67 L760 227',700,tg);tok.setAttribute('fill',K.g);glowOn(tok,K.g);}
      else{await moveTok(tok,'M430 67 L430 227',800,tg);tok.setAttribute('fill',K.p);glowOn(tok,K.p);}
      await sleep(700);tok.style.transition='opacity .6s';tok.style.opacity=0;await sleep(600);tok.remove();}};}
/* scene 5: tidy: two figures glide into one row (they move, they don't jump) */
async function glideTogether(rowA,rowB,label){const a=rowA.M.firstElementChild,b=rowB.M.firstElementChild,ra=a.getBoundingClientRect(),rb=b.getBoundingClientRect();
  const r=rowAfter(rowA.querySelector('.fig')||rowA.M);r.classList.add('pair');rowA.before(r);const grid=document.createElement('div');grid.className='pairgrid';r.M.appendChild(grid);
  grid.append(a,b);rowA.remove();rowB.remove();relayout();
  [[a,ra],[b,rb]].forEach(([e,o])=>{const n=e.getBoundingClientRect(),sx=o.width/n.width;e.style.transformOrigin='0 0';e.style.transition='none';e.style.transform=`translate(${o.left-n.left}px,${o.top-n.top}px) scale(${sx})`;});
  await new Promise(res=>setTimeout(res,30));[a,b].forEach(e=>{e.style.transition='transform 1.1s cubic-bezier(.5,0,.2,1)';e.style.transform='none';});await sleep(1300);
  const cap=document.createElement('div');cap.className='pairlabel';addChars(cap,label);r.M.prepend(cap);relayout();await write(cap,30,nubC);await outline(r.M,K.coach);return r;}
/* scene 6: zoom out to see the whole board, then back */
async function zoomOut(){const cap=document.createElement('div');cap.className='zoomcap';cap.textContent='the whole session, at a glance';document.body.appendChild(cap);
  const keep=scrollY;scrollTo(0,0);board.style.transition='transform 1.4s cubic-bezier(.5,0,.2,1)';board.style.transformOrigin='50% 0';
  const k=Math.min(.42,innerHeight/board.scrollHeight*1.05);board.style.transform=`scale(${k.toFixed(3)})`;await sleep(900);cap.classList.add('on');await sleep(3800);
  cap.classList.remove('on');board.style.transform='none';await sleep(1500);board.style.transition='';cap.remove();scrollTo(0,keep);relayout();}
