// Trial 8 layout check: apply a recorded session's ops synchronously (no beats), solving the layout after each op
// the way frame() does, then report positions, overlaps and split-side errors. Paste into a page running lantern.html.
window.layoutCheck=async function(url){
  const S=await (await fetch(url)).json();
  $('#bNew').click();replaying=true;
  const step1=()=>{for(const n of nodes)measure(n);const sg=sigOf();if(sg!==layoutSig){layoutSig=sg;solve()}for(const n of nodes){n.rx=n.x;n.ry=n.y;n.anim=null}};
  const bad=[];let moves=0,moved=0,maxMove=0;
  for(const o of S.ops){let n;
    switch(o.op){
      case'problem':problem(o.text);select('P');break;
      case'question':question(o.id,o.parent,o.text);select(o.id);break;
      case'idea':idea(o.id,o.on,o.kind,o.text,{fig:o.fig||undefined});break;
      case'rel':rel(o.a,o.b,o.t2);break;case'from':n=byId(o.q);if(n)growFrom(n,o.from);break;case'strike':strike(o.id);break;
      case'close':closeQ(o.id,o.claim);break;
      case'text':n=byId(o.id);if(n)setText(n,o.text);break;
      case'move':n=byId(o.id);if(n)moveTo(n,o.to);break;
      case'kind':n=byId(o.id);if(n&&n.type==='i'){n.el.classList.replace(n.kind,o.kind);n.kind=o.kind;measure(n)}break;
      case'shape':n=byId(o.q);if(n){n.shape=o.shape;n.order=o.order&&o.order.length?o.order:null;n.against=o.against&&o.against.length?new Set(o.against):null;n.by='flutter'}break;
      default:continue}
    const pre=new Map(nodes.filter(x=>x.vis).map(x=>[x,[x.x,x.y]]));step1();
    for(const [x,[px,py]] of pre){const d=Math.hypot(x.x-px,x.y-py);if(d>6){moved++;moves+=d;maxMove=Math.max(maxMove,d)}}
    // after every op: split sides and hung-question placement
    for(const q of nodes.filter(x=>x.vis&&x.type!=='i'&&x.shape==='split'&&x.divide)){const d=q.divide,vx=-(d.y2-d.y1),vy=d.x2-d.x1;
      for(const k of ideasOf(q.id)){const isA=q.against?q.against.has(k.id):against(k),s=(k.x-d.x1)*vx+(k.y-d.y1)*vy;const want=isA?1:-1;
        if(Math.sign(s)&&Math.sign(s)!==Math.sign((k.slot.x-d.x1)*vx+(k.slot.y-d.y1)*vy))bad.push('after '+o.op+' '+(o.id||o.q||o.a||'')+': '+k.id+' on the wrong side of '+q.id)}}
    for(const q of nodes.filter(x=>x.vis&&x.type==="q"&&x.from&&byId(x.from)?.vis)){const f=byId(q.from),P=byId(f.parent);
      // the question and the card it grew from must be on the same side of that card's question
      const s1=(f.x-P.x)*(q.x-P.x)+(f.y-P.y)*(q.y-P.y);if(s1<0)bad.push('after '+o.op+' '+(o.id||o.q||o.a||'')+': '+q.id+' hangs from '+f.id+' but sits across '+P.id)}
  }
  const vis=nodes.filter(n=>n.vis);let ov=0;const pairs=[];
  for(let i=0;i<vis.length;i++)for(let j=i+1;j<vis.length;j++){const a=vis[i],b=vis[j];if(Math.abs(a.x-b.x)<(a.w+b.w)/2-2&&Math.abs(a.y-b.y)<(a.h+b.h)/2-2){ov++;pairs.push(a.id+'/'+b.id)}}
  const P=byId('P');const above=vis.filter(n=>n.parent==='P'&&n.type==='i'&&n.y<P.y-P.h/2).map(n=>n.id);
  replaying=false;
  return{glides:moved,glidePx:Math.round(moves),maxGlide:Math.round(maxMove),cards:vis.length,overlaps:ov,pairs,maxCoord:Math.round(Math.max(...vis.map(n=>Math.max(Math.abs(n.x),Math.abs(n.y))))),problemIdeasAboveProblem:above,
    errors:[...new Set(bad)].slice(0,12),nErrors:bad.length,pos:vis.map(n=>n.id+' '+Math.round(n.x)+','+Math.round(n.y))}};
