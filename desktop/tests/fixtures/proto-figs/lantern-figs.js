// A snapshot of the prototype's built-in figure family, copied verbatim (no edits) from app/lantern/lantern.html
// as it stood in the working tree on 2026-11-09 (sha256 of that file:
// 4ded7db81445c534358a772c492d824dfbadb12aa5d6efd053e73db0c6f5747b; its last commit, 3051fc1, did not yet have
// these versions of arrFig/memoFig/shiftEls). Lines L297-321 and L791-830 of that file.
// scripts/gen-fig-golden.mjs loads this file (not lantern.html) to make tests/fixtures/figs-golden.json, so the
// golden is reproducible from this commit alone. Only the shims at the end are new: the board the functions read.
// built-in figures the world can draw without asking anyone
function arrFig(v,o={}){const w=Math.min(32,Math.floor(214/Math.max(1,v.length))),h=26,pad=6,top=o.arc?40:6,els=[];
  v.forEach((x,i)=>{const X=pad+i*w,hl=o.hl&&o.hl.includes(i),k=hl?1.6:0;els.push({t:'rect',x:X+k,y:top+k,w:w-2*k,h:h-2*k,hl,red:o.red&&o.red.includes(i)});
    els.push({t:'text',x:X+w/2,y:top+h/2+4,s:x,anchor:'middle',mono:1});els.push({t:'text',x:X+w/2,y:top+h+12,s:i,anchor:'middle',dim:1})});
  let H=top+h+16,W=pad*2+v.length*w;
  if(o.arc&&o.hl){const[a,b]=o.hl,xa=pad+a*w+w/2,xb=pad+b*w+w/2;els.push({t:'path',d:'M'+xa+' '+(top-6)+' C'+xa+' '+(top-28)+' '+xb+' '+(top-28)+' '+xb+' '+(top-6)});
    els.push({t:'text',x:(xa+xb)/2,y:11,s:o.arc,anchor:'middle',italic:1})}
  if(o.ptr){o.ptr.forEach(([i,l])=>{const X=pad+i*w+w/2;els.push({t:'arrow',x1:X,y1:H+20,x2:X,y2:H+2});els.push({t:'text',x:X,y:H+33,s:l,anchor:'middle',italic:1})});H+=38}
  if(o.note){els.push({t:'text',x:pad,y:H+12,s:o.note,italic:1});H+=18;W=Math.max(W,pad+o.note.length*6.4)}
  return{w:W,h:H,els,caption:o.caption}}
function gridFig(n){const c=15,o=18,els=[];for(let i=0;i<n;i++)for(let j=0;j<n;j++){els.push({t:'rect',x:o+j*c,y:o+i*c,w:c,h:c,dim:j<=i});
    if(j>i)els.push({t:'line',x1:o+j*c+3,y1:o+i*c+c-3,x2:o+j*c+c-3,y2:o+i*c+3})}
  els.push({t:'text',x:o+n*c/2,y:11,s:'j',anchor:'middle',italic:1});els.push({t:'text',x:7,y:o+n*c/2+4,s:'i',anchor:'middle',italic:1});
  els.push({t:'text',x:o+n*c+12,y:o+n*c/2,s:n*(n-1)/2+' pairs',italic:1});els.push({t:'text',x:o+n*c+12,y:o+n*c/2+16,s:'with i < j',dim:1});
  return{w:o+n*c+90,h:o+n*c+6,els}}
function permFig(a,b){const w=30,h=24,pad=44,els=[],y1=6,y2=74;
  a.forEach((x,i)=>{els.push({t:'rect',x:pad+i*w,y:y1,w,h});els.push({t:'text',x:pad+i*w+w/2,y:y1+16,s:x,anchor:'middle',mono:1})});
  b.forEach((x,i)=>{els.push({t:'rect',x:pad+i*w,y:y2,w,h});els.push({t:'text',x:pad+i*w+w/2,y:y2+16,s:x,anchor:'middle',mono:1})});
  a.forEach((x,i)=>{const k=b.indexOf(x);els.push({t:'arrow',x1:pad+i*w+w/2,y1:y1+h+3,x2:pad+k*w+w/2,y2:y2-3,red:i!==k})});
  els.push({t:'text',x:0,y:y1+16,s:'before',dim:1});els.push({t:'text',x:0,y:y2+16,s:'sorted',dim:1});
  return{w:pad+a.length*w+8,h:y2+h+4,els}}
function dictFig(){return{...memoFig({nums:[2,7,11,15],t:9}),caption:'Each step asks the table, then writes itself in.'}}
function autoFig(text){const m=String(text).match(/\[([-\d\s,]+)\]/);if(!m)return null;const v=m[1].split(',').map(s=>s.trim()).filter(Boolean);
  if(v.length<2||v.length>10)return null;const ans=String(text).match(/→\s*\[(\d+)\s*,\s*(\d+)\]/);const t=String(text).match(/target\s*=?\s*(-?\d+)/);
  return arrFig(v,ans?{hl:[+ans[1],+ans[2]],arc:t?v[+ans[1]]+' + '+v[+ans[2]]+' = '+t[1]:''}:{})}
const plain=t=>String(t).replace(/\\[lc]?dots/g,'…').replace(/\\frac\{([^{}]*)\}\{([^{}]*)\}/g,'($1)/($2)').replace(/\\ne(q)?\b/g,'≠').replace(/\\le(q)?\b/g,'≤').replace(/\\ge(q)?\b/g,'≥').replace(/\\cdot\b/g,'·').replace(/\\(log|binom|frac)\b/g,'$1').replace(/\\[a-zA-Z]+/g,'').replace(/[${}\\]/g,'').replace(/\s+/g,' ').trim();
// the learner's own example: the numbers every picture is drawn on
function exampleData(){const src=[...nodes].reverse().filter(n=>n.type==='i'&&n.kind==='example'&&!n.struck).map(n=>n.text).concat([problemText()]);
  for(const t of src){const m=String(t).match(/\[([-\d\s,]+)\]/),g=String(t).match(/target\s*=\s*(-?\d+)/);
    if(m&&g){const nums=m[1].split(',').map(x=>+x.trim()).filter(x=>!isNaN(x));if(nums.length>=2)return{nums:nums.slice(0,7),t:+g[1]}}}
  return null}
function mirrorFig(d){const{nums,t}=d,parts=nums.map(x=>t-x),all=nums.concat(parts),lo=Math.min(...all)-1,hi=Math.max(...all)+1,X=v=>12+(v-lo)/(hi-lo)*206,Y=46,els=[];
  els.push({t:'line',x1:6,y1:Y,x2:224,y2:Y});const c=X(t/2);els.push({t:'line',x1:c,y1:Y-34,x2:c,y2:Y+52,dash:1,dim:1});els.push({t:'text',x:c,y:Y+66,s:'target / 2',anchor:'middle',dim:1});
  const has=new Set(nums),drawn=new Set();let lastX=-99,lift=0;
  nums.slice().sort((a,b)=>a-b).forEach(x=>{const px=X(x);lift=px-lastX<20?(lift?0:12):0;lastX=px;els.push({t:'dot',cx:px,cy:Y});els.push({t:'text',x:px,y:Y+16+lift,s:x,anchor:'middle',mono:1})});
  nums.forEach(x=>{const p=t-x,k=Math.min(x,p)+'|'+Math.max(x,p);if(drawn.has(k))return;drawn.add(k);const a=X(x),b=X(p),m=(a+b)/2;
    if(has.has(p)&&p!==x)els.push({t:'path',d:'M'+a+' '+(Y-5)+' Q'+m+' '+Math.max(4,Y-5-Math.abs(a-b)*.5)+' '+b+' '+(Y-5),hl:1});
    else if(p!==x)els.push({t:'circle',cx:b,cy:Y,r:3.5,dash:1,dim:1})});
  const pair=nums.find(x=>has.has(t-x)&&t-x!==x);
  return{kind:'mirror',w:230,h:Y+72,els,caption:'Every $x$ has one partner, $target - x$, mirrored around '+t+'/2.'+(pair!=null?' Here '+pair+' and '+(t-pair)+' meet.':'')+(nums.some(x=>!has.has(t-x))?' Dashed rings are partners that aren’t there.':'')}}
function shiftEls(els,dx){return els.map(e=>{const o={...e};for(const k of ['x','x1','x2','cx'])if(o[k]!=null)o[k]=+o[k]+dx;
  if(o.t==='path'&&o.d)o.d=String(o.d).replace(/(-?[\d.]+)[ ,]+(-?[\d.]+)/g,(m,x,y)=>(+x+dx)+' '+y);return o})}
// the array, its pointer and the seen table share one centre line
function memoFig(d){const{nums,t}=d,seen=[];let hit=null;for(let i=0;i<nums.length;i++){const x=nums[i],j=seen.findIndex(e=>e[0]===t-x);if(j>=0){hit=[seen[j][1],i];break}seen.push([x,i])}
  const i=hit?hit[1]:nums.length-1,f=arrFig(nums,{hl:hit||[],ptr:[[i,'x = '+nums[i]]]}),H=f.h+10,rows=seen.slice(-3);
  // the array's cells and the table box share one centre; the 'seen' label hangs to the left of the box
  const boxW=Math.max(60,rows.length*58+8),cells=nums.length*Math.min(32,Math.floor(214/Math.max(1,nums.length))),W=Math.max(cells+12,boxW+2*44),C=W/2;
  const els=shiftEls(f.els,C-(6+cells/2)),bx=C-boxW/2;
  els.push({t:'text',x:bx-8,y:H+16,s:'seen',italic:1,anchor:'end'});els.push({t:'rect',x:bx,y:H+1,w:boxW,h:22});
  rows.forEach((e,k)=>els.push({t:'text',x:bx+4+k*58+29,y:H+16,s:e[0]+' → '+e[1],anchor:'middle',mono:1}));
  return{kind:'memo',w:W,h:H+28,els,caption:'One walk, remembering where each value was. At $x$ = '+nums[i]+' it asks the table for '+(t-nums[i])+(hit?', and finds it.':'.')}}
function sortedFig(d){const s=d.nums.slice().sort((a,b)=>a-b),L=s[0],R=s[s.length-1],sum=L+R;
  return{kind:'sorted',...arrFig(s,{ptr:[[0,'L'],[s.length-1,'R']],note:L+' + '+R+(sum>d.t?' > ':sum<d.t?' < ':' = ')+d.t}),caption:'Sorted, two pointers squeeze in from both ends. (The positions move, though.)'}}
function pairsFig(d){const n=Math.min(5,d?d.nums.length:4);return{kind:'pairs',...gridFig(n),caption:'Every pair $i < j$ once: '+n*(n-1)/2+' checks here, about $n^2/2$ in general.'}}
function ideaFig(n){if(!n)return null;const d=exampleData(),txt=String(n.type==='q'?(n.claim||n.text):(n.src||n.text)),low=plain(txt).toLowerCase();
  if(n.type==='i'&&n.kind==='example'){const f=autoFig(n.text);if(f)return{kind:'example',...f,caption:'Your example, drawn.'}}
  if(n.type==='i'&&n.kind==='diagram'){const g=n.el.querySelector('.dg svg');if(g)return null}
  if(!d)return null;
  const code=n.type==='i'&&n.src,nested=code&&/for[^\n]*\n(\s+)[^\n]*\n?[\s\S]*?\n\1\s+for\b|for[^\n]*:\s*\n\s+for\b/.test(n.src);
  if(code&&/\{\}|dict\(|set\(|seen|\bin\s+\w+\s*:/.test(n.src)&&!nested)return memoFig(d);
  if(nested||/every pair|all pairs|\bbinom\b|n\(n\s*-\s*1\)/.test(low))return pairsFig(d);
  if(/\b(dict|hash|set|table|map)\b/.test(low))return memoFig(d);
  if(/target\s*[-−]\s*x|complement|partner/.test(low))return mirrorFig(d);
  if(/\bsort/.test(low))return sortedFig(d);
  return null}

// ---------- shims (not from lantern.html): the board the functions above read ----------
let nodes = []
let __problem = ''
function problemText() { return __problem }
window.PROTO_FIGS = {
  setBoard(cards, problem) { nodes = cards.map((c) => ({ ...c, el: { querySelector: () => (c.svg ? {} : null) } })); __problem = problem },
  exampleData, ideaFig, arrFig, gridFig, permFig, dictFig, autoFig, mirrorFig, memoFig, sortedFig, pairsFig, shiftEls
}
