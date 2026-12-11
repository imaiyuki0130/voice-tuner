import {writtenMidi} from './instrument-display.js';
import {translate,getLanguage,setLocalizedText,setLocalizedAttribute,localizedOption,localizeTree,initLanguage} from './i18n.js';
// Capture the rendered pitch graph and its overlays, using the same live state.
export function createSessionRecorder({startMic,getAudio,redraw}){
  const button=document.querySelector('#session-record'),status=document.querySelector('#session-status');
  const playButton=document.querySelector('#session-play');
  const saveButton=document.createElement('button');saveButton.id='session-save';saveButton.type='button';saveButton.disabled=true;setLocalizedText(saveButton,'保存');playButton.after(saveButton);
  saveButton.onclick=()=>document.querySelector('#session-takes a[download]')?.click();
  const refreshPlay=()=>{saveButton.disabled=!!recorder||pending||!document.querySelector('#session-takes a[download]');if(playButton){playButton.disabled=!!recorder||!document.querySelector('#session-takes video');setLocalizedText(playButton,'▶ 再生');}};
  if(playButton)playButton.onclick=async()=>{
    const video=document.querySelector('#session-takes video');if(!video)return;
    if(['free','training','quest'].includes(document.body.dataset.mode)){document.dispatchEvent(new CustomEvent('vtm-play-recording',{detail:video}));return;}
    try{if(video.paused){video.scrollIntoView({block:'nearest',behavior:'smooth'});await video.play();}else video.pause();}catch{setLocalizedText(status,'動画の再生ボタンをタップしてください。');}
  };
  const output=document.createElement('canvas'),ctx=output.getContext('2d');
  let recordingView=null,recorder=null,capture=null,timer=null,started=0,pending=false,urls=[],retainedBytes=0,completion=Promise.resolve(null),complete=()=>{};
  function cleanup(){clearInterval(timer);capture?.getTracks().forEach(t=>t.stop());capture=null;}
  function stop(){if(recorder?.state==='recording'){button.disabled=true;setLocalizedText(status,'動画を準備しています…');recorder.stop();}return completion;}
  function paint({render,keyAppearance,canvas,w,h,dark,low,high,top,bottom,keyWidth,tuning,noteName,showTuner,phase}){
    if(!recorder||recorder.state!=='recording')return;
    if(render){ctx.save();try{render(recordingView);}finally{ctx.restore();}return;}
    if(w<2||h<2)return;
    // The graph has already been rendered directly at the recording's fixed size.
    ctx.save();ctx.beginPath();ctx.rect(0,top,keyWidth,bottom-top);ctx.clip();
    const step=(bottom-top)/(high-low);ctx.font='12px sans-serif';ctx.textAlign='right';ctx.textBaseline='middle';
    for(let n=Math.ceil(low-.5);n<=Math.floor(high+.5);n++){
      const black=[1,3,6,8,10].includes((writtenMidi(n)%12+12)%12),hit=tuning.locked&&tuning.note===n;
      const y=top+(high-n-.5)*step,width=black?keyWidth*.78:keyWidth;
      const appearance=keyAppearance?.(n);ctx.fillStyle=hit?'#9ad8ad':appearance?.background||(black?'#253c35':'#f7f6ef');ctx.fillRect(0,y,width,step);if(!hit&&appearance?.band){ctx.fillStyle=appearance.band;ctx.fillRect(0,y,5,step);}
      ctx.strokeStyle='#aab5aa';ctx.lineWidth=.5;ctx.strokeRect(0,y,width,step);
      ctx.fillStyle=hit?'#123e24':appearance?.foreground||(black?'#fff':'#34473d');ctx.fillText(translate(`${hit?'✓ ':''}${noteName(n)}`),width-6,y+step/2);
    }ctx.restore();
    ctx.fillStyle=dark?'#cad5dc':'#506a60';ctx.font='12px sans-serif';ctx.textAlign='right';ctx.fillText(translate(phase||'チューナー'),w-12,h-12);
  }
  async function start(){
    if(recorder?.state==='recording')return true;if(pending||recorder)return false;
    if(!window.MediaRecorder||!output.captureStream){setLocalizedText(status,'このブラウザーはチューナーの録画に対応していません。別のブラウザーでお試しください。');return false;}
    document.dispatchEvent(new Event('vtm-stop-playback'));pending=true;button.disabled=true;saveButton.disabled=true;if(playButton)playButton.disabled=true;for(const v of document.querySelectorAll?.('#session-takes video')||[])v.pause();
    try{
      if(!await startMic())throw Error('マイクを開始できませんでした。画面のマイク設定を確認してください。');
      const graph=document.querySelector('#pitch');
      if(graph.clientWidth<2||graph.clientHeight<2)throw Error('チューナーを表示してから録画してください。');
      // Encoder dimensions remain fixed even if the live layout changes.
      const ratio=Math.min(2,1280/Math.max(graph.clientWidth,graph.clientHeight));
      output.width=Math.max(2,Math.round(graph.clientWidth*ratio/2)*2);output.height=Math.max(2,Math.round(graph.clientHeight*ratio/2)*2);
      recordingView={recording:true,canvas:output,w:graph.clientWidth,h:graph.clientHeight,keyWidth:Number(document.querySelector('#key-width').value)};
      capture=output.captureStream(25);const audioTrack=getAudio().getAudioTracks()[0];
      if(!audioTrack)throw Error('録音する音声入力がありません。');
      capture.addTrack(audioTrack.clone());
      const mime=['video/mp4;codecs=avc1.42E01E,mp4a.40.2','video/webm;codecs=vp8,opus','video/webm','video/mp4'].find(t=>MediaRecorder.isTypeSupported(t));
      const current=new MediaRecorder(capture,mime?{mimeType:mime}:undefined);recorder=current;
      completion=new Promise(resolve=>{complete=resolve;});
      const parts=[];let failed=false,partBytes=0,limitReached=false;
      current.ondataavailable=e=>{if(e.data.size){parts.push(e.data);partBytes+=e.data.size;if(partBytes>=128*1024*1024){limitReached=true;stop();}}};
      current.onerror=()=>{failed=true;setLocalizedText(status,'録画中にエラーが発生しました。記録できた部分を保存します。');stop();};
      current.onstop=()=>{
        cleanup();recorder=null;button.disabled=false;setLocalizedText(button,'● 録画');
        if(!parts.length){setLocalizedText(status,'動画を作成できませんでした。');refreshPlay();complete(null);return;}
        const blob=new Blob(parts,{type:current.mimeType||parts[0].type}),url=URL.createObjectURL(blob);
        // Replace only once a new take exists; a failed attempt keeps the previous take.
        document.dispatchEvent(new Event('vtm-stop-playback'));
        for(const old of document.querySelectorAll('#session-takes video')){old.pause();old.removeAttribute('src');old.load();}
        for(const old of urls){document.dispatchEvent(new CustomEvent('vtm-remove-recording',{detail:old}));URL.revokeObjectURL(old);}
        document.querySelector('#session-takes').replaceChildren();urls=[url];retainedBytes=blob.size;
        const card=document.createElement('div');card.className='session-take';
        const title=document.createElement('p');setLocalizedText(title,`録画 ${new Date().toLocaleTimeString(getLanguage()==='ja'?'ja-JP':'en-GB')}`);
        const video=document.createElement('video');video.controls=true;video.playsInline=true;video.src=url;video.preload='metadata';
        video.onplay=()=>{if(playButton)setLocalizedText(playButton,'Ⅱ 一時停止');};video.onpause=video.onended=()=>{if(playButton)setLocalizedText(playButton,'▶ 再生');};
        const replay=document.createElement('button');setLocalizedText(replay,'チューナーで再生');replay.onclick=()=>{if(!recorder)document.dispatchEvent(new CustomEvent('vtm-play-recording',{detail:video}));};
        const link=document.createElement('a');link.href=url;link.download=`vtm-${Date.now()}.${blob.type.includes('mp4')?'mp4':'webm'}`;setLocalizedText(link,'動画を端末に保存');
        const notice=document.createElement('p');notice.className='recording-save-notice';setLocalizedText(notice,'最新の録画1件のみ保持します。次の録画で置き換わるため、残したい動画は端末に保存してください。');link.onclick=()=>setLocalizedText(notice,'保存操作を開始しました。端末にファイルがあるか確認してください。');
        const remove=document.createElement('button');setLocalizedText(remove,'削除');remove.onclick=()=>{if(!window.confirm(translate('この録画を削除しますか？未保存の動画は復元できません。')))return;document.dispatchEvent(new CustomEvent('vtm-remove-recording',{detail:url}));video.pause();video.removeAttribute('src');video.load();URL.revokeObjectURL(url);urls=urls.filter(x=>x!==url);retainedBytes-=blob.size;card.remove();refreshPlay();};
        complete(video);
        card.append(title,video,replay,link,remove,notice);document.querySelector('#session-takes').prepend(card);refreshPlay();
        setLocalizedText(status,limitReached?'録画の保管上限で停止しました。動画を端末に保存してください。':failed?'記録できた部分を保存しました。再生して内容をご確認ください。':'録画できました。再生して確認し、残したい動画を端末に保存してください。');
      };
      current.start(1000);started=performance.now();redraw();setLocalizedText(button,'■ 録画を停止');
      const update=()=>{const seconds=Math.floor((performance.now()-started)/1000);setLocalizedText(status,`録画中 ${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')} / 5:00`);if(seconds>=300)stop();};
      update();timer=setInterval(update,250);return true;
    }catch(e){cleanup();recorder=null;complete(null);setLocalizedText(status,`録画を開始できませんでした。${e.message||''}`);return false;}
    finally{pending=false;button.disabled=false;if(!recorder)refreshPlay();}
  };
  button.onclick=()=>recorder?.state==='recording'?stop():start();
  window.addEventListener('beforeunload',e=>{if(recorder||urls.length){e.preventDefault();e.returnValue='';}});
  return {paint,stop,start,active:()=>!!recorder||pending,hasTakes:()=>urls.length>0};
}
