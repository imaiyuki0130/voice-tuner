// マイクの許可がないとき、許可するまで操作できないようにする案内画面。
// startMic() の結果（成功・失敗）を受けて、表示と非表示を切り替えます。
import {getLanguage} from './i18n.js';

const T={
  ja:{
    ask:{title:'マイクの許可が必要です',body:'このアプリは、声や楽器の音を聞いて、音程を調べます。マイクを許可すると、すぐに使えます。声は端末の中で解析しています。',btn:'マイクを許可する'},
    denied:{title:'マイクが許可されていません',body:'マイクを許可するまで、このアプリは使えません。下の手順で、許可してください。許可すると、自動で使えるようになります。',btn:'許可したので、もう一度試す'},
    nomic:{title:'マイクが見つかりません',body:'マイクが接続されているか、ほかのアプリで使っていないかを、確認してください。',btn:'もう一度試す'},
    unsupported:{title:'このブラウザでは、使えません',body:'マイクが使えるブラウザで、開き直してください。iPhoneは「Safari」、Androidは「Chrome」がおすすめです。',btn:'もう一度試す'},
    inapp:{title:'アプリの中では、マイクが使えない場合があります',lead:'マイクを許可するまで、このアプリは使えません。ブラウザで開き直すと、許可できます。',body:'LINEなどの中で開いている場合は、ブラウザで開き直してください。画面の「…」や共有のボタンから、「ブラウザで開く」（または「Safariで開く」）を選びます。'},
    copy:'このページのURLをコピー',copied:'コピーしました。Safariなどに貼り付けてください。',
    how:'許可のしかた',
    steps:{
      iosSafari:['アドレスバーの左にある「ぁあ」（または「aA」）を押します。','「Webサイトの設定」を押して、「マイク」を「許可」にします。','だめなときは、iPhoneの「設定」→「Safari」→「マイク」を、「確認」または「許可」にします。'],
      iosChrome:['iPhoneの「設定」を開いて、「Chrome」を押します。','「マイク」をオンにします。','このページに戻ると、自動で使えるようになります。'],
      iosOther:['iPhoneの「設定」を開いて、使っているブラウザのアプリを押します。','「マイク」をオンにします。','このページに戻ると、自動で使えるようになります。'],
      android:['アドレスバーの左にある、鍵（または調整）のアイコンを押します。','「権限」（または「サイトの設定」）を押して、「マイク」を「許可」にします。','このページを、更新します。'],
      pc:['アドレスバーの左にあるアイコンを押します。','「サイトの設定」などから、「マイク」を「許可」にします。','このページを、更新します。']
    }
  },
  en:{
    ask:{title:'Microphone access is needed',body:'This app listens to your voice or instrument to check the pitch. Allow the microphone to start. Audio is analysed on your device.',btn:'Allow microphone'},
    denied:{title:'Microphone is not allowed',body:'The app cannot be used until the microphone is allowed. Follow the steps below; it starts automatically once allowed.',btn:'I allowed it — try again'},
    nomic:{title:'No microphone found',body:'Check that a microphone is connected and not in use by another app.',btn:'Try again'},
    unsupported:{title:'This browser is not supported',body:'Open this page in a browser that supports the microphone (Safari on iPhone, Chrome on Android).',btn:'Try again'},
    inapp:{title:'The microphone may not work inside apps',lead:'The app cannot be used until the microphone is allowed. Opening it in your browser lets you allow it.',body:'If you opened this inside another app, open it in your browser instead (use the “…” or share button, then “Open in browser”).'},
    copy:'Copy this page URL',copied:'Copied. Paste it into Safari or another browser.',
    how:'How to allow it',
    steps:{
      iosSafari:['Tap “aA” at the left of the address bar.','Tap “Website Settings” and set Microphone to Allow.','Or: Settings → Safari → Microphone → Ask / Allow.'],
      iosChrome:['Open the iPhone Settings app and tap Chrome.','Turn Microphone on.','Return to this page; it starts automatically.'],
      iosOther:['Open the iPhone Settings app and tap your browser.','Turn Microphone on.','Return to this page; it starts automatically.'],
      android:['Tap the lock (or tune) icon at the left of the address bar.','Open Permissions (or Site settings) and set Microphone to Allow.','Reload this page.'],
      pc:['Click the icon at the left of the address bar.','Open Site settings and set Microphone to Allow.','Reload this page.']
    }
  }
};

export function detectBrowser(ua=navigator.userAgent){
  const ios=/iPhone|iPad|iPod/.test(ua)||(/Macintosh/.test(ua)&&navigator.maxTouchPoints>1);
  const inApp=/Line\/|FBAN|FBAV|Instagram|Twitter|MicroMessenger|KAKAOTALK|Snapchat|TikTok|NAVER/i.test(ua)||(ios&&!/Safari/.test(ua));
  if(inApp)return 'inapp';
  if(ios)return /CriOS/.test(ua)?'iosChrome':/FxiOS|EdgiOS|OPiOS/.test(ua)?'iosOther':'iosSafari';
  if(/Android/.test(ua))return 'android';
  return 'pc';
}

export function setupMicGate({retry}){
  const dlg=document.createElement('dialog');dlg.id='mic-gate';dlg.className='mic-gate';dlg.setAttribute('aria-labelledby','mic-gate-title');dlg.setAttribute('data-i18n-skip','');
  dlg.innerHTML='<div class="mic-gate-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="44" height="44"><rect x="9" y="3" width="6" height="11" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></div><h2 id="mic-gate-title"></h2><p class="mic-gate-body"></p><div class="mic-gate-inapp" hidden><p class="mic-gate-inapp-text"></p></div><button type="button" class="primary mic-gate-btn"></button><details class="mic-gate-how" hidden open><summary></summary><ol></ol></details><button type="button" class="mic-gate-copy" hidden></button><p class="mic-gate-copied" role="status"></p>';
  document.body.append(dlg);
  const $=s=>dlg.querySelector(s);
  let mode=null,busy=false;
  dlg.addEventListener('cancel',e=>e.preventDefault());   // Esc では閉じない
  const L=()=>T[getLanguage()==='en'?'en':'ja'];
  function render(){
    const t=L(),b=detectBrowser(),c=t[mode];if(!c)return;
    $('#mic-gate-title').textContent=c.title;$('.mic-gate-body').textContent=c.body;
    const btn=$('.mic-gate-btn');btn.textContent=c.btn;btn.disabled=busy;
    const inapp=b==='inapp';
    $('.mic-gate-inapp').hidden=!inapp;if(inapp)$('.mic-gate-inapp-text').textContent=t.inapp.body;
    const how=$('.mic-gate-how'),showHow=mode==='denied';
    how.hidden=!showHow;if(showHow){how.querySelector('summary').textContent=t.how;how.querySelector('ol').replaceChildren(...t.steps[inapp?'pc':b].map(s=>{const li=document.createElement('li');li.textContent=s;return li;}));
      if(inapp)how.hidden=true;}
    const copy=$('.mic-gate-copy');copy.hidden=!(inapp||mode==='unsupported');copy.textContent=t.copy;
    if(inapp){$('#mic-gate-title').textContent=t.inapp.title;$('.mic-gate-body').textContent=t.inapp.lead;}
  }
  $('.mic-gate-btn').onclick=async()=>{busy=true;render();try{await retry();}finally{busy=false;if(dlg.open)render();}};
  $('.mic-gate-copy').onclick=async()=>{const msg=$('.mic-gate-copied');
    try{await navigator.clipboard.writeText(location.href);msg.textContent=L().copied;}catch{msg.textContent=location.href;}};
  const show=m=>{mode=m;render();if(!dlg.open)dlg.showModal();document.body.classList.add('mic-gated');};
  const hide=()=>{const was=dlg.open;mode=null;if(dlg.open)dlg.close();document.body.classList.remove('mic-gated');if(was)document.dispatchEvent(new Event('vtm-mic-gate-closed'));};
  // 許可の状態を調べる（対応していないブラウザでは null）
  const state=async()=>{try{return (await navigator.permissions.query({name:'microphone'})).state;}catch{return null;}};
  async function fail(e,{automatic}){
    const n=e?.name;
    if(n==='Unsupported'){show('unsupported');return;}
    if(n==='NotAllowedError'||n==='SecurityError'){
      const s=await state();
      // 自動で始めた直後は、まず「許可する」ボタンを出す（画面をタップしないと、確認が出ない端末があるため）
      show(s==='denied'||!automatic?'denied':'ask');return;}
    if(['NotFoundError','OverconstrainedError','NotReadableError','AbortError'].includes(n)){show('nomic');return;}
  }
  // 設定を直して戻ってきたとき、自動でやり直す
  const again=()=>{if(dlg.open&&mode==='denied'&&!busy)void retry(true);};
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)again();});
  navigator.permissions?.query({name:'microphone'}).then(p=>{p.onchange=()=>{if(p.state==='granted')again();};}).catch(()=>{});
  return {fail,hide,isOpen:()=>dlg.open};
}
