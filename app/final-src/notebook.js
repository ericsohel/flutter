// The notebook: parchment, iron-gall ink for the person, red chalk (sanguine) for him. Optional; the chalkboard is the default.
(function(){let theme='chalkboard';try{theme=localStorage.getItem('flutterTheme')||'chalkboard';}catch(_){}
  window.NOTEBOOK=theme==='notebook';if(!window.NOTEBOOK)return;
  document.documentElement.classList.add('nb');
  // ink colours for everything drawn in SVG (figures, marks, arrows)
  Object.assign(K,{chalk:'#2e2014',soft:'#5b4632',faint:'#8a7559',coach:'#9b3d24',a:'#b07419',g:'#4f6b3a',p:'#9b2f1f',stroke:'#3a2a1a'});
  // ink, not chalk: keep the hand-drawn wobble, lose most of the speckle
  document.querySelectorAll('#chalkF feColorMatrix, #chalkO feColorMatrix').forEach(m=>m.setAttribute('values','0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 -.45 1.35'));
  document.querySelectorAll('#chalkF feDisplacementMap, #chalkO feDisplacementMap').forEach(m=>m.setAttribute('scale','1.9'));
})();
function setTheme(t){try{localStorage.setItem('flutterTheme',t);}catch(_){}location.reload();}
