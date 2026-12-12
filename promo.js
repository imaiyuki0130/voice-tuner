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

const get=k=>{try{return appStorage.getItem(k);}catch{return null;}},put=(k,v)=>{try{appStorage.setItem(k,v);}catch{}};
export const amazonActive=()=>!!AMAZON_TAG;
const pool=()=>PROMOS.filter(p=>p.type==='own'||amazonActive());
// weighted random, never the one that is showing / was shown last
function pick(avoid){const all=pool(),list=all.length>1?all.filter(p=>p.id!==avoid):all,total=list.reduce((a,p)=>a+p.weight,0);let r=Math.random()*total;for(const p of list){r-=p.weight;if(r<0)return p;}return list[0];}

const ROTATE_MS=10*60*1000;
// Always shown: a different one at every launch, and changing every 10 minutes while the app stays open.
export function setupPromo({root,onChange,rotateMs=ROTATE_MS}){
  let current=null,changedAt=0;
  function show(p){
    root.replaceChildren();
    const a=document.createElement('a');a.className='promo-body';a.href=p.url();a.target='_blank';a.rel='noopener sponsored';a.dataset.promo=p.id;
    const tag=document.createElement('span');tag.className='promo-tag';tag.textContent=p.label;
    const text=document.createElement('span');text.className='promo-text';
    const t=document.createElement('strong');t.textContent=`${p.title} ›`;const s=document.createElement('span');s.textContent=p.text;text.append(t,s);
    a.append(tag,text);root.append(a);root.dataset.kind=p.type;root.hidden=false;
    current=p.id;changedAt=Date.now();put('vtm-promo-last',p.id);onChange?.();
  }
  const next=()=>{if(getLanguage()!=='ja'){root.hidden=true;onChange?.();return;}show(pick(current||get('vtm-promo-last')));};
  next();
  const check=()=>{if(!document.hidden&&Date.now()-changedAt>=rotateMs)next();};
  setInterval(check,30000);document.addEventListener('visibilitychange',check);
  return {next};
}
