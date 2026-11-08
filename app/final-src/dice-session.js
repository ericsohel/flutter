// A recorded live session on the Jane Street mock-interview dice game. You drive; he works beside you.
// Every number here is exact (dynamic programming over all 100 turns): 18 → $1,773 · 6 → $555 · casino 9 → $864.
window.STUDIO_DICE={id:'S0',title:'Roll or take (Jane Street)',who:'you and Flutter, live',steps:[
{type:'line',text:'Roll a d20 that starts on 1. 100 turns: each turn roll, or take the face in dollars. How do I play?'},
{type:'coach',kind:'wrote',tier:'quick',block:'b1',note:'He pins the unknown, seals a guess of his own, and asks for the smallest case on his side of the board.',acts:[
  {do:'pin',text:'the best way to spend 100 turns'},
  {do:'bet',about:'b1',value:'15',p:0.6},
  {do:'scratch',about:'b1',chalk:'yellow',text:'smallest case first: with one turn left, what do you do?'}]},
{type:'line',text:'Guess: roll until about 15, then take every turn.'},
{type:'coach',kind:'wrote',tier:'quick',block:'b2',note:'A guess with a number. He circles it and says nothing.',acts:[{do:'mark',block:'b2',quote:'15',kind:'circle'}]},
{type:'board',note:'A guess with a number: the board gives it the weight of a guess.',ops:[{do:'role',block:'b2',role:'scratch'}]},
{type:'line',text:'One turn left: take anything. So the threshold must depend on time.'},
{type:'coach',kind:'wrote',tier:'quick',block:'b3',note:'His question just unlocked this line. He draws the thread.',acts:[{do:'link',a:{note:'smallest case first'},b:{block:'b3'},text:'yes',chalk:'yellow'}]},
{type:'line',text:'? how long does waiting for 18 or more take'},
{type:'board',note:'A question for the coach, set quietly.',ops:[{do:'role',block:'b4',role:'question'}]},
{type:'coach',kind:'ask',tier:'quick',block:'b4',note:'Asked, he answers at once, with a picture.',acts:[
  {do:'scratch',about:'b4',chalk:'yellow',text:'geometric: 20/(21−k) rolls. For 18, about 6.7.',figure:{kind:'tree',alt:'One roll: 18 or more with chance 3/20 and you take it; otherwise roll again.',caption:'one roll',root:{label:'roll',children:[{label:'18+ take',edge:'3/20'},{label:'roll again',edge:'17/20'}]}}}]},
{type:'line',text:'EV(k) ≈ (100 − 20/(21−k)) · (k+20)/2'},
{type:'line',text:'k = 18 → about $1,773. Roll to 18, then take forever.'},
{type:'board',note:'An answer lands. The board gives it weight, and lets the old guess step back into haze.',ops:[{do:'role',block:'b6',role:'result'},{do:'fade',block:'b2',why:'superseded by b6'}]},
{type:'coach',kind:'wrote',tier:'default',block:'b6',note:'An answer line goes to his deeper mind. He opens his sealed guess and owns that it was low.',acts:[
  {do:'reveal_bet'},
  {do:'scratch',about:'b6',chalk:'yellow',text:'your EV(k), by threshold (dollars above 1,550):',figure:{kind:'bars',alt:'Expected winnings by threshold k from 14 to 20, measured above 1,550 dollars: 101, 142, 178, 208, 223, 205, 52. It peaks at 18.',caption:'peaks at 18',bins:[{label:'14',value:101},{label:'15',value:142},{label:'16',value:178},{label:'17',value:208},{label:'18',value:223},{label:'19',value:205},{label:'20',value:52}]}},
  {do:'scratch',about:'b6',text:'my sealed 15 was low too.'}]},
{type:'code',text:'faces = range(1, 21)\nV = {f: 0.0 for f in faces}          # 0 turns left\nfor turn in range(100):\n    roll = sum(V.values()) / 20\n    V = {f: max(f + V[f], roll) for f in faces}\nprint(round(V[1], 1))\nassert round(V[1]) == 1773'},
{type:'run'},
{type:'coach',kind:'ran',tier:'default',block:'b7',note:'Their check passes; the dot is already green. He adds the thing they might not know.',acts:[
  {do:'scratch',about:'b7',chalk:'yellow',text:'the threshold melts as the turns run out:',figure:{kind:'bars',alt:'Best threshold with 1 to 8 turns left: 1, 6, 8, 9, 10, 11, 12, 12.',caption:'turns left 1–8',bins:[{label:'1',value:1},{label:'2',value:6},{label:'3',value:8},{label:'4',value:9},{label:'5',value:10},{label:'6',value:11},{label:'7',value:12},{label:'8',value:12}]}}]},
{type:'line',text:'Part II: taking removes the die, so it has to be rolled again. Take the biggest face I can get?'},
{type:'board',note:'They moved on, so Part I is finished. Its working folds away and the part is hung as a plate.',ops:[{do:'plate',part:'I',title:'roll or take',blocks:['b1','b2','b3','b4','b5','b6','b7'],numeral:'18',answer:'$1,773',line:'b6',quote:'n1',figure:'n3'},{do:'role',block:'b8',role:'scratch'}]},
{type:'coach',kind:'wrote',tier:'quick',block:'b8',note:'A wrong turn. He doesn’t correct it; he asks one question and draws the loop.',acts:[
  {do:'scratch',about:'b8',chalk:'pink',text:'the die leaves when you take. What does taking cost you now?',figure:{kind:'states',alt:'Roll and take: from roll you may take on a good face; taking sends the die away so you must roll again.',caption:'roll, take, roll',nodes:[{id:'r',label:'roll',start:true},{id:'t',label:'take'}],edges:[{from:'r',to:'t',label:'6+'},{from:'t',to:'r',label:'die leaves'},{from:'r',to:'r',label:'1–5'}]}}]},
{type:'line',text:'It costs me this turn. Take only if f beats what a turn is worth.'},
{type:'coach',kind:'wrote',tier:'quick',block:'b9',note:'His question led straight to this. A thread, nothing more.',acts:[{do:'link',a:{note:'What does taking cost'},b:{block:'b9',quote:'It costs me this turn'},text:'this',chalk:'pink'}]},
{type:'line',text:'A turn is worth about $5.6. So take 6 or more, about 555 dollars in all.'},
{type:'board',ops:[{do:'role',block:'b10',role:'result'}]},
{type:'coach',kind:'wrote',tier:'default',block:'b10',note:'He checks their number a second way.',acts:[{do:'scratch',about:'b10',chalk:'pink',text:'checked: 6+ comes ¾ of the time, averages 13, one payout every 2⅓ turns → $5.57 a turn ✓'}]},
{type:'line',text:'Part III: after I take, the casino can reroll for free. It will kill my good faces… I’m stuck.'},
{type:'board',note:'Part II is finished. Folded, and hung.',ops:[{do:'plate',part:'II',title:'the die leaves',blocks:['b8','b9','b10'],numeral:'6',answer:'$555',line:'b10',quote:'n6',figure:'n6'}]},
{type:'quiet',secs:30},
{type:'coach',kind:'quiet',tier:'quick',block:'b11',note:'Stuck for half a minute. One question, the smallest that could move them.',acts:[{do:'scratch',about:'b11',chalk:'blue',text:'what does its reroll cost you?'}]},
{type:'line',text:'Nothing. It’s a free roll for me!'},
{type:'board',ops:[{do:'role',block:'b12',role:'result'}]},
{type:'coach',kind:'wrote',tier:'quick',block:'b12',note:'Their discovery. He circles it and threads it to his question, and says nothing more.',acts:[
  {do:'mark',block:'b12',quote:'free roll',kind:'circle'},
  {do:'link',a:{note:'what does its reroll cost'},b:{block:'b12',quote:'free roll'},text:'yours',chalk:'blue'}]},
{type:'line',text:'So the casino rerolls 9+ and I take 9+: 0.6 × 14.5 ≈ 8.7 a turn, about $864 in all.'},
{type:'coach',kind:'wrote',tier:'default',block:'b13',note:'He confirms by brute force, across the board, and opens the door they might enjoy.',acts:[
  {do:'make',kind:'figure',wide:true,chalk:'blue',after:'b13',figure:{kind:'bars',alt:'Your expected winnings for each casino reroll threshold k, measured above 800 dollars: 190, 137, 64, 155, 301, 468 (that is 990, 937, 864, 955, 1101, 1268). The casino does best at 9.',caption:'your $ above 800, by casino k',bins:[{label:'5',value:190},{label:'7',value:137},{label:'9',value:64},{label:'11',value:155},{label:'13',value:301},{label:'15',value:468}]}},
  {do:'scratch',about:'b13',chalk:'blue',text:'its best threshold is 9. Never rerolling would hand you $1,773.'}]},
{type:'line',text:'Every part: price a turn, then compare the face to it.'},
{type:'board',note:'The last line says what the session was about. Then Part III is hung, and the three plates go up on the wall.',ops:[{do:'role',block:'b15',role:'motto'},{do:'plate',part:'III',title:'the casino plays',blocks:['b11','b12','b13','b14'],numeral:'9',answer:'$864',line:'b12',quote:'n8',figure:'b14'},{do:'gallery'}]},
{type:'coach',kind:'wrote',tier:'quick',block:'b15',note:'He touches their three moves in order and keeps the one they’d want back.',acts:[
  {do:'look_back',blocks:['b6','b10','b12']},
  {do:'remember',kind:'move',text:'price a turn, then compare the face to it'}]}
]};
if(window.REPLAY){const old=window.REPLAY.sessions.find(s=>s.id==='S0');if(old)old.id='S4';window.REPLAY.sessions.unshift(window.STUDIO_DICE);}
