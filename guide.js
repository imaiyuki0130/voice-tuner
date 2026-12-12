// 使い方ガイド（日本語のみ）。初回に自動で開き、右上の「？」からいつでも開けます。
// ページ3の入力欄は、設定画面の同じ項目とつながっていて、変えるとそのまま保存されます。
import {appStorage} from './user-storage.js';
import {getLanguage} from './i18n.js';

const $=s=>document.querySelector(s);
const get=k=>{try{return appStorage.getItem(k);}catch{return null;}},put=(k,v)=>{try{appStorage.setItem(k,v);}catch{}};
const SEEN='vtm-guide-seen';

export function setupGuide({openSettings}){
  const dlg=$('#guide'),btn=$('#open-guide');
  const pages=[...dlg.querySelectorAll('.guide-page')],dots=dlg.querySelector('.guide-dots');
  let at=0;
  dots.replaceChildren(...pages.map(()=>{const d=document.createElement('i');return d;}));
  const show=n=>{
    at=Math.max(0,Math.min(pages.length-1,n));
    pages.forEach((p,i)=>{p.hidden=i!==at;});
    [...dots.children].forEach((d,i)=>d.classList.toggle('on',i===at));
    $('#guide-prev').hidden=at===0;
    $('#guide-next').textContent=at===pages.length-1?'はじめる':'次へ';
    dlg.querySelector('.guide-body').scrollTop=0;
  };
  // settings-linked inputs
  const proxies=[...dlg.querySelectorAll('[data-proxy]')];
  const pull=()=>{for(const p of proxies){const o=$(p.dataset.proxy);if(!o){p.closest('label')?.setAttribute('hidden','');continue;}
    if(p.type==='checkbox')p.checked=o.checked;
    else{if(p.options.length!==o.options.length||p.dataset.n!==String(o.options.length)){p.replaceChildren(...[...o.options].map(x=>new Option(x.textContent,x.value)));p.dataset.n=String(o.options.length);}p.value=o.value;}}};
  for(const p of proxies){p.addEventListener('change',()=>{const o=$(p.dataset.proxy);if(!o)return;
    if(p.type==='checkbox')o.checked=p.checked;else o.value=p.value;
    o.dispatchEvent(new Event('change',{bubbles:true}));});}
  const open=(page=0)=>{pull();show(page);if(!dlg.open)dlg.showModal();};
  const close=()=>{if(dlg.open)dlg.close();};
  dlg.addEventListener('close',()=>put(SEEN,'1'));
  $('#guide-close').onclick=close;
  $('#guide-prev').onclick=()=>show(at-1);
  $('#guide-next').onclick=()=>{if(at>=pages.length-1)close();else show(at+1);};
  $('#guide-more').onclick=()=>{close();openSettings();};
  btn.onclick=()=>open(0);
  // Japanese only: hide the button (and never auto-open) in other languages
  const sync=()=>{btn.hidden=getLanguage()!=='ja';};
  sync();document.addEventListener('vtm-language-change',sync);
  // first launch: open once, a moment after the app is up
  if(getLanguage()==='ja'&&get(SEEN)!=='1')setTimeout(()=>{if(!document.querySelector('#app-settings').open)open(0);},900);
  return {open};
}
