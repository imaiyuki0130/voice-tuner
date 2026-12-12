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
    dlg.dataset.dock=pages[at].dataset.page==='4'?'top':'';   // ボタンの効果が見えるよう、4ページ目は画面の上に寄せる
    pull();
  };
  // settings-linked inputs
  const proxies=[...dlg.querySelectorAll('[data-proxy]')];
  const pull0=()=>{for(const p of proxies){const o=$(p.dataset.proxy);if(!o){p.closest('label')?.setAttribute('hidden','');continue;}
    if(p.type==='checkbox')p.checked=o.checked;
    else{if(p.options.length!==o.options.length||p.dataset.n!==String(o.options.length)){p.replaceChildren(...[...o.options].map(x=>new Option(x.textContent,x.value)));p.dataset.n=String(o.options.length);}p.value=o.value;}}};
  const pull=()=>{pull0();mirror();};
  for(const p of proxies){p.addEventListener('change',()=>{const o=$(p.dataset.proxy);if(!o)return;
    if(p.type==='checkbox')o.checked=p.checked;else o.value=p.value;
    o.dispatchEvent(new Event('change',{bubbles:true}));});}
  // buttons that press the real control on the main screen, and text that mirrors its state
  const clicks=[...dlg.querySelectorAll('[data-click]')],texts=[...dlg.querySelectorAll('[data-text]')];
  const mirror=()=>{for(const b of clicks){const o=$(b.dataset.click);if(!o)continue;if('mirror' in b.dataset){b.textContent=o.textContent.trim();if(o.hasAttribute('aria-pressed'))b.setAttribute('aria-pressed',o.getAttribute('aria-pressed'));b.disabled=o.disabled;}}
    for(const t of texts){const o=$(t.dataset.text);t.textContent=o?o.textContent.trim():'';}};
  let droneByGuide=false;
  for(const b of clicks)b.addEventListener('click',()=>{const o=$(b.dataset.click);if(!o)return;
    if(b.dataset.click==='#drone-toggle')droneByGuide=o.getAttribute('aria-pressed')!=='true'?true:droneByGuide;
    o.click();for(const t of [150,600,1500])setTimeout(mirror,t);});
  let timer=0;
  const open=(page=0)=>{pull();show(page);if(!dlg.open)dlg.showModal();clearInterval(timer);timer=setInterval(mirror,800);};
  const close=()=>{if(dlg.open)dlg.close();};
  dlg.addEventListener('close',()=>{put(SEEN,'1');clearInterval(timer);
    const d=$('#drone-toggle');if(droneByGuide&&d&&d.getAttribute('aria-pressed')==='true')d.click();droneByGuide=false;});
  $('#guide-close').onclick=close;
  $('#guide-prev').onclick=()=>show(at-1);
  $('#guide-next').onclick=()=>{if(at>=pages.length-1)close();else show(at+1);};
  $('#guide-more').onclick=()=>{close();openSettings();};
  btn.onclick=()=>open(0);
  // Japanese only: hide the button (and never auto-open) in other languages
  const sync=()=>{btn.hidden=getLanguage()!=='ja';};
  sync();document.addEventListener('vtm-language-change',sync);
  // first launch: open once, a moment after the app is up
  const first=()=>{if(getLanguage()==='ja'&&get(SEEN)!=='1'&&!dlg.open&&!document.body.classList.contains('mic-gated')&&!document.querySelector('#app-settings').open)open(0);};
  if(getLanguage()==='ja'&&get(SEEN)!=='1')setTimeout(first,900);
  document.addEventListener('vtm-mic-gate-closed',()=>setTimeout(first,500));   // マイク許可の案内が終わったあとに、初回ガイドを出す
  return {open};
}
