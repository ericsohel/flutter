import {open} from './cdp.mjs';const P=await open('chrome://gpu');await new Promise(r=>setTimeout(r,1500));
console.log((await P.ev(`document.body.innerText`)||'').slice(0,100));
const t=await P.ev(`(()=>{const a=document.querySelector('info-view');const s=a&&a.shadowRoot;return s?s.textContent.replace(/\\s+/g,' ').slice(0,900):'none'})()`);console.log(t);P.close();
