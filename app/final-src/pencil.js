/* =====================================================================================
   Flutter: his pencil. The persona says he "thinks aloud sometimes, briefly, in pencil,
   so they can see how you'd approach it. Then you hand the pencil back." The board has never
   let him. This scene does: his own scratch thinking, in his own margin, stopped short of the
   answer, rubbed out, and the pencil handed back.
   ===================================================================================== */
$('again2').onclick=()=>location.reload();
function pbox(parent){const d=document.createElement('div');d.className='coach pencil chalk';parent.appendChild(d);return d;}
async function pencil(box,src){const p=document.createElement('p');addChars(p,src);box.appendChild(p);relayout();nubTo(nubC,p,false);await write(p,46,nubC);return p;}
async function session(){
  await sleep(900);const h=$('hint');if(h){h.style.opacity=0;setTimeout(()=>h.remove(),1200);}await sleep(500);
  let r=row();const t=you(r.M,'Two sixes in a row','title');await write(t,50);
  const p=you(r.M,'Roll a fair die until you get two 6s in a row. How many rolls, on average?');await write(p);
  await sleep(700);const g=you(r.M,'Guess: 36? Two sixes is $\\tfrac{1}{36}$, so maybe 36 tries.');await write(g);
  await sleep(1600);
  const w1=you(r.M,'Hmm. But a try isn’t two rolls, they overlap. I don’t know how to');await write(w1);
  await sleep(2600);
  // he asks first, the way he always does
  await coach(r.Rt,'Mind if I think out loud for a moment? In pencil.');
  await sleep(500);await answer(r.Rt,'Go ahead.');await sleep(700);
  // his own scratch work, in his margin: lighter, slower, unfinished on purpose
  r=row();const box=pbox(r.Rt);
  await pencil(box,'Where can I be? Nothing yet. One 6 so far. Done.');
  const fig=document.createElement('div');fig.className='fig pfig';fig.innerHTML='<svg></svg>';box.appendChild(fig);relayout();
  const sv=fig.querySelector('svg');sv.setAttribute('viewBox','0 0 300 128');const gg=G(sv,'chalkF'),c=K.coach;
  const node=(x,lab)=>{P(gg,oval(x,58,24,24),c,1.6);T(gg,x,65,lab,c,17,'middle','Newsreader',true);};
  node(40,'0');node(150,'1');node(260,'2');
  P(gg,arr(66,52,124,52),c,1.4);T(gg,95,40,'6',c,13,'middle','Newsreader',true);
  P(gg,arr(176,52,234,52),c,1.4);T(gg,205,40,'6',c,13,'middle','Newsreader',true);
  P(gg,'M140 82 C120 118 64 118 46 84'+hd(60,108,46,84),c,1.3);T(gg,95,124,'not 6',c,12,'middle','Newsreader',true);
  P(gg,'M22 40 C2 10 52 6 46 34'+hd(48,20,46,34),c,1.2);T(gg,10,16,'not 6',c,12,'middle','Newsreader',true);
  await drawIn(sv);
  await pencil(box,'From 1, a miss doesn’t cost one roll. It sends me all the way back to 0. So 36 is too small, but by how much…');
  await sleep(2200);
  // he stops short of the answer, rubs it out, and hands the pencil back
  const sm=await erase(box);await sleep(500);
  const back=await coach(r.Rt,'That’s as far as I’ll go. Your pencil.');
  await sleep(1400);
  const y1=you(r.M,'Three states: 0, 1, done. A miss from 1 sends me back to 0, so it isn’t 36. Let $E_0$ and $E_1$ be the rolls still to go.');await write(y1);
  const y2=you(r.M,'$E_0 = 1 + \\tfrac16 E_1 + \\tfrac56 E_0$, and $E_1 = 1 + \\tfrac16 \\cdot 0 + \\tfrac56 E_0$');await write(y2,32);
  const y3=you(r.M,'So $E_0 = $[[$42$|ans]].');await write(y3,32);await tick('ans',K.g);
  await sleep(800);r=row();await coach(r.Lt,'Same move as mine, your arithmetic. Guess was 36, answer 42. What did the guess miss?',{aside:'looking back'});
}
document.fonts.ready.then(()=>{sizeOv();nubC.style.left=perchX()+'px';nubC.style.top=(innerHeight*.3)+'px';session().catch(e=>console.error(e));});
