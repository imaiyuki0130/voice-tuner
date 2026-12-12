// "おすすめ" card: a small, rare, clearly-labelled promotion shown after the user stops the microphone.
// Edit PROMOS to change the copy. Amazon cards switch on automatically once AMAZON_TAG is filled in.
import {appStorage} from './user-storage.js';
import {getLanguage} from './i18n.js';

export const AMAZON_TAG='';          // ← Amazonアソシエイトのトラッキングid（例 'yourid-22'）を入れると、Amazonのおすすめが出ます
const NOW='https://www.nowmusic.jp/';
// path/hash: link to the page that matches the ad (料金ページの該当欄など). utm lets nowmusic's analytics tell which ad was tapped.
const own=(c,path='',hash='')=>`${NOW}${path}?utm_source=voicetuner&utm_medium=app&utm_campaign=promo&utm_content=${c}${hash}`;
const amazon=(q)=>`https://www.amazon.co.jp/s?k=${encodeURIComponent(q)}&tag=${AMAZON_TAG}`;
const now=(id,title,text,path,hash)=>({id,type:'own',weight:1,label:'運営者より',title,text,cta:'詳しく見る',url:()=>own(id,path,hash)});

export const PROMOS=[
  // 歌う人
  now('now-a','歌ってみたの仕上げ、プロに任せませんか？','ピッチ補正＋ミックス｜相談・見積もり無料','planprice/','#mix'),
  now('now-pitch','音程の仕上げは、プロの手で。','本格ピッチ補正＋ミックス｜納期の目安 1〜2週間','planprice/','#mix'),
  now('now-b','歌いたい曲の伴奏音源、作ります。','ピアノ打ち込みなど｜見積もり無料','planprice/','#karaoke'),
  now('now-rec','自分の声を、きちんと録りませんか？','ボーカル録音｜出張にも対応・相談無料','planprice/','#vocal-recording'),
  now('now-video','歌ってみた動画、企画から全部おまかせ。','伴奏・録音・ミックス・撮影・編集まで一括｜相談無料','planprice/','#moveedit'),
  // 曲を作る
  now('now-song','あなたの歌を、オリジナル曲に。','作曲（メロディ・簡易伴奏）｜相談無料','planprice/','#sakkyoku'),
  now('now-arr','弾き語りの曲を、バンドの音に。','アコースティックからバンドまで、編曲のご相談を','planprice/','#arrangement'),
  now('now-ai','AIで作った曲を、本格的な編曲に。','AIリアレンジ｜相談無料','planprice/','#ai-music'),
  // 楽器・バンド
  now('now-gtr','生ギターの録音、おまかせください。','エレキ・アコースティック｜相談無料','planprice/','#gtrec'),
  now('now-band','バンドの曲を、編曲から形にします。','ギター録音を含む編曲プランあり｜相談無料','planprice/','#arrangement'),
  now('now-live','ライブ・演奏の映像、撮影から編集まで。','MV・ライブ映像の撮影・編集｜相談無料','planprice/','#moveedit'),
  // 教室・スクール・講師・法人
  now('now-teach','レッスンや発表会の伴奏音源、作ります。','シンプルな伴奏制作｜見積もり無料','planprice/','#karaoke'),
  now('now-flyer','教室やライブの、チラシ・グッズ制作。','デザインから入稿データ、製造の手配まで相談できます','design/',''),
  now('now-biz','法人・制作会社のご相談も。','必要な工程だけの依頼、継続制作も相談できます','partner/',''),
  // 費用が気になる人
  now('now-est1','制作の費用、先に知りたい方へ。','概算見積もりを、無料でチェックできます','estimate/',''),
  now('now-est2','歌ってみた・伴奏・録音、いくらかかる？','項目を選んで、概算を確認できます','estimate/',''),
  // Amazon (cards appear once AMAZON_TAG is set)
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

const ROTATE_MS=60*1000;
// Always shown: a different one at every launch, and changing every 60 seconds while the app stays open.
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
  setInterval(check,5000);document.addEventListener('visibilitychange',check);
  return {next};
}
