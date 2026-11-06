// A recorded studio session: the person drives; he works his own side of the board the whole time.
window.STUDIO={id:'S0',title:'Two sixes in a row, painted',who:'the whole board, shared',steps:[
{type:'line',text:'Roll a fair die until you get two 6s in a row. How many rolls, on average?'},
{type:'coach',kind:'wrote',tier:'quick',block:'b1',note:'He starts on his own side at once, with the smallest piece of the problem. Your page stays yours.',acts:[
  {do:'pin',text:'average number of rolls until 6, 6'},
  {do:'scratch',about:'b1',text:'smallest piece first: one 6 alone takes 6 rolls on average.'},
  {do:'scratch',about:'b1',text:'one round, by hand:',chalk:'yellow',figure:{kind:'tree',alt:'A roll branches into 6 or not 6; after a 6, another 6 finishes, anything else starts over.',caption:'one round',root:{label:'roll',children:[{label:'6',edge:'1/6',children:[{label:'6 ✓',edge:'1/6'},{label:'↺',edge:'5/6'}]},{label:'↺',edge:'5/6'}]}}},
  {do:'bet',about:'b1',value:'40',p:0.4}]},
{type:'line',text:'Guess: 36. Two 6s in a row has probability 1/36, so about 36 tries.'},
{type:'coach',kind:'wrote',tier:'quick',block:'b2',note:'He circles their number and quietly tries their idea on a short run of rolls on his side.',acts:[
  {do:'mark',block:'b2',quote:'1/36',kind:'circle'},
  {do:'scratch',about:'b2',text:'6 · 6 = 36?'},
  {do:'scratch',about:'b2',text:'a run of rolls, every pair marked:',chalk:'pink',figure:{kind:'cells',alt:'Six rolls 2 6 6 1 6 6 with overlapping pairs marked.',caption:'pairs share rolls',items:['2','6','6','1','6','6'],spans:[{from:1,to:2,label:'pair'},{from:2,to:3},{from:4,to:5,label:'pair'}]}}]},
{type:'line',text:'But a try isn’t two fresh rolls. The pairs overlap, so I’m not sure 36 is right.'},
{type:'coach',kind:'wrote',tier:'quick',block:'b3',note:'They found the worry themselves. He links it to the number it threatens and crosses out his own naive line.',acts:[
  {do:'link',a:{block:'b2',quote:'1/36'},b:{block:'b3',quote:'The pairs overlap'},text:'same worry',chalk:'pink'},
  {do:'cross',match:'6 · 6 = 36?',text:'pairs aren’t fresh'}]},
{type:'quiet',secs:25},
{type:'margin',block:'b3',side:'left',text:'a 6, then a miss… back to square one?'},
{type:'coach',kind:'margin',tier:'quick',block:'b3',note:'They wrote their own thought in the margin. He answers it in chalk, not words: a picture of where you can be, with an arrow to their note.',acts:[
  {do:'scratch',about:'b3',text:'where can you be, between rolls?',chalk:'blue',figure:{kind:'states',alt:'Three states: no 6 yet, one 6, done. A 6 moves you forward; anything else sends you back to start.',caption:'three places to be',nodes:[{id:'s0',label:'start',start:true},{id:'s1',label:'one 6'},{id:'s2',label:'done',end:true}],edges:[{from:'s0',to:'s1',label:'6'},{from:'s1',to:'s2',label:'6'},{from:'s1',to:'s0',label:'not 6'},{from:'s0',to:'s0',label:'not 6'}]}},
  {do:'link',a:{note:'back to square one'},b:{note:'where can you be'},text:'yes, this arrow',chalk:'blue'}]},
{type:'line',text:'? can you draw what’s going on'},
{type:'coach',kind:'ask',tier:'quick',block:'b4',note:'Asked, he brings his sketch over to their page, drawn properly, and points from one to the other.',acts:[
  {do:'make',kind:'figure',wide:true,chalk:'blue',after:'b4',figure:{kind:'states',alt:'Start, one 6, done. From start a 6 moves to one 6; from one 6 a 6 finishes and anything else returns to start.',caption:'your rolls as places',nodes:[{id:'s0',label:'start',start:true},{id:'s1',label:'one 6'},{id:'s2',label:'done',end:true}],edges:[{from:'s0',to:'s1',label:'1/6'},{from:'s1',to:'s2',label:'1/6'},{from:'s1',to:'s0',label:'5/6'},{from:'s0',to:'s0',label:'5/6'}]}},
  {do:'link',a:{note:'where can you be'},b:{block:'b5'},text:'from my side',chalk:'blue'}]},
{type:'line',text:'Let E0 be the average from start, E1 from “one 6”. $E_0 = 1 + \\tfrac16 E_1 + \\tfrac56 E_0$ and $E_1 = 1 + \\tfrac56 E_0$'},
{type:'coach',kind:'wrote',tier:'quick',block:'b6',note:'He estimates on his side before they compute, so the computation can surprise both of them.',acts:[
  {do:'scratch',about:'b6',text:'before the algebra, where should it land?',chalk:'green',figure:{kind:'line',alt:'A number line from 30 to 50 with their guess 36 and his sealed 40 marked.',caption:'guesses so far',min:30,max:50,marks:[{at:36,label:'36 yours',kind:'guess'},{at:40,label:'40 mine',kind:'guess'}]}}]},
{type:'line',text:'So $E_0 = 6 + E_1$ and $E_1 = 1 + \\tfrac56 E_0$, which gives $E_0/6 = 7$, so $E_0 = 42$.'},
{type:'coach',kind:'wrote',tier:'default',block:'b7',note:'He opens his sealed guess, owns that it was low too, and rubs out his estimate: the ghost stays on the board.',acts:[
  {do:'reveal_bet'},
  {do:'erase',match:'before the algebra'},
  {do:'scratch',about:'b7',text:'my 40 was low as well. A miss after one 6 costs a whole restart.'}]},
{type:'code',text:'import random\ndef trial():\n    n, prev = 0, 0\n    while True:\n        n += 1\n        r = random.randint(1, 6)\n        if r == 6 and prev == 6:\n            return n\n        prev = r\nprint(sum(trial() for _ in range(20000)) / 20000)'},
{type:'run'},
{type:'coach',kind:'ran',tier:'default',block:'b8',note:'Their simulation agrees. He adds what they might enjoy: the shape behind the average, and the next door.',acts:[
  {do:'scratch',about:'b8',text:'the average hides a long tail:',chalk:'orange',figure:{kind:'bars',alt:'A histogram of rolls needed for two 6s in a row, skewed with a long right tail.',caption:'20,000 runs',sim:{trial:'(()=>{let n=0,p=0;for(;;){n++;const r=1+Math.floor(Math.random()*6);if(r===6&&p===6)return n;p=r;}})()'}}},
  {do:'scratch',about:'b8',text:'three 6s in a row: 6 + 36 + 216 = 258. The same chain, one more place to be.',chalk:'yellow'},
  {do:'link',a:{note:'three 6s'},b:{block:'b7',quote:'42'},text:'6 + 36',chalk:'yellow'}]},
{type:'line',text:'42. My 36 forgot that a miss after a 6 throws the progress away.'},
{type:'coach',kind:'wrote',tier:'quick',block:'b9',note:'He touches their moves in order and keeps the one they would want back.',acts:[
  {do:'look_back',blocks:['b3','b5','b7']},
  {do:'remember',kind:'move',text:'turned “the pairs overlap” into places to be, then one equation per place'}]}
]};
if(window.REPLAY)window.REPLAY.sessions.unshift(window.STUDIO);
// claude.ai doesn't pass the link's #watch to the page, so watch mode is started from a button on the page itself
(function(){let k=null;try{k=sessionStorage.getItem('flutterWatch');sessionStorage.removeItem('flutterWatch');}catch(_){}
  if(k&&!location.hash.includes('watch'))try{history.replaceState(null,'','#watch='+k);}catch(_){location.hash='watch='+k;}
  document.addEventListener('click',e=>{const a=e.target.closest&&e.target.closest('#watchcap a');if(a)try{sessionStorage.setItem('flutterWatch',a.getAttribute('href').split('=')[1]);}catch(_){}},true);
  addEventListener('DOMContentLoaded',()=>{});
  const go=()=>{const b=document.createElement('button');b.id='watchBtn';b.textContent='▶ watch him paint a session';
    b.onclick=()=>{M.replay=true;try{clearBoard();}catch(_){}hideChips&&hideChips(true);M.mem={moves:[],habits:[],held:[],history:[]};
      try{history.replaceState(null,'','#watch=S0');}catch(_){}b.remove();startReplay();};document.body.appendChild(b);};
  if(document.body)setTimeout(go,0);else addEventListener('DOMContentLoaded',go);})();
