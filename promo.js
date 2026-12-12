// "おすすめ" card: a small, rare, clearly-labelled promotion shown after the user stops the microphone.
// Edit PROMOS to change the copy. Amazon cards switch on automatically once AMAZON_TAG is filled in.
import {appStorage} from './user-storage.js';
import {getLanguage} from './i18n.js';

export const AMAZON_TAG='';          // ← Amazonアソシエイトのトラッキングid（例 'yourid-22'）を入れると、Amazonのおすすめが出ます
const NOW='https://www.nowmusic.jp/';
const own=(c)=>`${NOW}?utm_source=voicetuner&utm_medium=app&utm_campaign=promo&utm_content=${c}`;
const amazon=(q)=>`https://www.amazon.co.jp/s?k=${encodeURIComponent(q)}&tag=${AMAZON_TAG}`;

export const PROMOS=[
  {id:'now-a',type:'own',weight:1,label:'運営者より',title:'歌ってみたの仕上げ、プロに任せませんか？',text:'ピッチ補正＋ミックス 10,000円〜｜無料相談',cta:'詳しく見る',url:()=>own('now-a')},
  {id:'now-b',type:'own',weight:1,label:'運営者より',title:'歌いたい曲の伴奏音源、作ります。',text:'ピアノ打ち込みなど 15,000円〜｜見積もり無料',cta:'詳しく見る',url:()=>own('now-b')},
  {id:'amz-tuner',type:'amazon',weight:2,label:'PR',title:'クリップ式チューナー',text:'楽器に挟むだけ。持ち歩きに便利です。',cta:'Amazonで見る',url:()=>amazon('クリップ チューナー')},
  {id:'amz-metro',type:'amazon',weight:2,label:'PR',title:'メトロノーム',text:'練習のテンポ管理に。',cta:'Amazonで見る',url:()=>amazon('メトロノーム')},
  {id:'amz-mic',type:'amazon',weight:2,label:'PR',title:'録音用マイク',text:'自分の声を録って聴き返す練習に。',cta:'Amazonで見る',url:()=>amazon('USB マイク ボーカル 録音')},
  {id:'amz-hp',type:'amazon',weight:2,label:'PR',title:'モニターヘッドホン',text:'伴奏と声のバランスを確かめやすくなります。',cta:'Amazonで見る',url:()=>amazon('モニターヘッドホン')},
];

const DAY=24*3600*1000;
const get=k=>{try{return appStorage.getItem(k);}catch{return null;}},put=(k,v)=>{try{appStorage.setItem(k,v);}catch{}};
const today=()=>{const d=new Date();return `${d.getFullYear()}-${d.getMonth()+1}-${d.getDate()}`;};
export const amazonActive=()=>!!AMAZON_TAG;
const pool=()=>PROMOS.filter(p=>p.type==='own'||amazonActive());
function pick(){const list=pool(),total=list.reduce((a,p)=>a+p.weight,0);let r=Math.random()*total;for(const p of list){r-=p.weight;if(r<0)return p;}return list[0];}

export function setupPromo({root,onChange,delayMs=0}){
  const enabled=()=>get('vtm-promo')!=='false';
  function hide(){root.hidden=true;root.replaceChildren();onChange?.();}
  function show(p){
    root.replaceChildren();
    const a=document.createElement('a');a.className='promo-body';a.href=p.url();a.target='_blank';a.rel='noopener sponsored';a.dataset.promo=p.id;
    const tag=document.createElement('span');tag.className='promo-tag';tag.textContent=p.label;
    const text=document.createElement('span');text.className='promo-text';
    const t=document.createElement('strong');t.textContent=`${p.title} ›`;const s=document.createElement('span');s.textContent=p.text;text.append(t,s);
    a.append(tag,text);
    const x=document.createElement('button');x.type='button';x.className='promo-x';x.setAttribute('aria-label','閉じる');x.textContent='×';
    x.onclick=()=>{put('vtm-promo-off-until',String(Date.now()+7*DAY));hide();};
    root.append(a,x);root.dataset.kind=p.type;root.hidden=false;onChange?.();
  }
  // at most once a day, never within a week of the user closing it; stays until closed or the app is left
  function maybeShow(){
    if(!root.hidden||!enabled()||getLanguage()!=='ja')return;
    if(Date.now()<Number(get('vtm-promo-off-until')||0))return;
    if(get('vtm-promo-day')===today())return;
    put('vtm-promo-day',today());show(pick());
  }
  // shown right at launch: the bottom strip does not get in the way, and many people never stop the microphone before leaving
  let timer=setTimeout(function wait(){if(document.hidden){timer=setTimeout(wait,5000);return;}maybeShow();},delayMs);
  return {
    onMicStopped:maybeShow,
    hide,
    isEnabled:enabled,
    setEnabled(v){put('vtm-promo',String(!!v));if(!v)hide();}
  };
}
