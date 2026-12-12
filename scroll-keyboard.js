import {concertMidi} from './instrument-display.js';
import {appStorage} from './user-storage.js';
import {getLanguage,translate} from './i18n.js';
import {instruments} from './keyboard-audio.js';
export function setupScrollKeyboard({held,styleKey,noteName}){
 const host=document.querySelector('#keyboard'),original=document.querySelector('#keyboard-instrument'),octave=document.querySelector('#octave');
 const controls=document.createElement('div');controls.className='keyboard-local-controls';controls.dataset.i18nSkip='';
 const toneLabel=document.createElement('label'),toneText=document.createElement('span'),tone=document.createElement('select');tone.id='keyboard-local-tone';toneLabel.append(toneText,tone);
 const layoutLabel=document.createElement('label'),layoutText=document.createElement('span'),layout=document.createElement('select');layout.id='keyboard-layout';layoutLabel.append(layoutText,layout);
 const holdBtn=document.createElement('button');holdBtn.type='button';holdBtn.id='kb-hold';holdBtn.className='kb-hold';holdBtn.setAttribute('aria-pressed','false');
 const muteBtn=document.createElement('button');muteBtn.type='button';muteBtn.id='kb-mute';muteBtn.className='kb-hold';
 holdBtn.onclick=()=>document.querySelector('#pitch-hold')?.click();muteBtn.onclick=()=>held.stopAll();
 controls.append(toneLabel,octave.closest('label'),layoutLabel,holdBtn,muteBtn);host.before(controls);document.querySelector('.keyboard-panel .panel-heading').remove();
 const hint=document.createElement('p');hint.className='keyboard-scroll-hint';hint.dataset.i18nSkip='';host.before(hint);
 let rows='1';try{if(appStorage.getItem('vtm-keyboard-rows')==='2')rows='2';}catch{}
 host.classList.add('scroll-keyboard');
 const syncTone=()=>{tone.value=original.value;};original.addEventListener('change',syncTone);
 tone.onchange=()=>{original.value=tone.value;original.dispatchEvent(new Event('change',{bubbles:true}));};
 layout.onchange=()=>{rows=layout.value;try{appStorage.setItem('vtm-keyboard-rows',rows);}catch{}render();};
 function jump(){const midi=Number(octave.value);for(const row of host.children){const key=row.querySelector(`[data-midi="${midi}"]`);if(key)row.scrollLeft=Math.max(0,key.offsetLeft-54);}}
 octave.addEventListener('change',()=>requestAnimationFrame(jump));
 function render(){
  held.stopAll();const positions=[...host.children].map(r=>r.scrollLeft);host.replaceChildren();
  for(const [low,high] of rows==='2'?[[36,59],[60,84]]:[[36,84]]){
   const viewport=document.createElement('div');viewport.className='keyboard-scroll';viewport.tabIndex=0;viewport.setAttribute('role','group');viewport.setAttribute('aria-label',`${noteName(concertMidi(low))}–${noteName(concertMidi(high))}`);
   const board=document.createElement('div');board.className='keyboard-track';viewport.append(board);host.append(viewport);
   let whites=0;
   for(let midi=low;midi<=high;midi++){
    const black=[1,3,6,8,10].includes(midi%12),key=document.createElement('button');key.type='button';key.className=`key ${black?'black':'white'}`;key.dataset.midi=midi;key.textContent=noteName(concertMidi(midi));key.setAttribute('aria-label',noteName(concertMidi(midi)));
    key.style.left=(black?whites*54-17:whites++*54)+'px';held.bind(key,concertMidi(midi),{scrollable:true,latch:true});styleKey(key,concertMidi(midi));board.append(key);
   }
   board.style.width=whites*54+'px';viewport.addEventListener('scroll',()=>{for(const key of board.children)held.releaseButton(key);},{passive:true});
  }
  for(let i=0;i<host.children.length;i++)host.children[i].scrollLeft=positions[i]||0;
  localize();document.dispatchEvent(new Event('vtm-keyboard-rendered'));
 }
 function localize(){const en=getLanguage()==='en';toneText.textContent=en?'Sound':'音色';layoutText.textContent=en?'Keyboard layout':'鍵盤の表示';tone.replaceChildren(...Object.entries(instruments).map(([id,v])=>new Option(translate(v.label),id)));syncTone();layout.replaceChildren(new Option(en?'One row':'1段','1'),new Option(en?'Two rows':'2段','2'));layout.value=rows;hint.textContent=en?'Hold to play · Swipe to move':'長押しで鳴らす · 左右にスワイプ';}
 document.querySelector('.keyboard-drawer')?.addEventListener('toggle',()=>{held.stopAll();if(document.querySelector('.keyboard-drawer').open)requestAnimationFrame(jump);});
 document.addEventListener('vtm-language-change',localize);render();requestAnimationFrame(jump);
 return {render};
}
