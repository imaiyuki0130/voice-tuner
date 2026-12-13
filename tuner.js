import {detectPitch,frequencyToMidi} from './pitch.js';
import {updateTuning} from './tuning.js';
import {createPitchFollower} from './pitch-view.js';
import {responseConfig,smoothPitch} from './pitch-response.js';
import {sensitivityPreset,sensitivityThreshold,signalLevel,inputMeterLevel,inputStatus,createPlaybackBus,playbackGain} from './audio-levels.js';
import {microphoneConstraints,echoStatus} from './mic-processing.js';
import {resumeMicrophoneAudio} from './mic-start.js';
import {appStorage} from './user-storage.js';
import {translate,getLanguage,setLocalizedText,setLocalizedAttribute,localizedOption,localizeTree,initLanguage} from './i18n.js';
import {createHeldKeyboard,instruments,startKeyboardVoice} from './keyboard-audio.js';
import {setupScrollKeyboard} from './scroll-keyboard.js';
import {keyAppearance} from './key-colors.js';
import {writtenMidi,concertMidi,isTrumpet,getInstrument,setInstrument,instrumentModes,instrumentShort,noteName as displayNoteName,noteNameFull as displayNoteNameFull,setAccidentals,useFlats,spellWritten} from './instrument-display.js';
import {createStaff} from './staff.js';
import {setupPromo,amazonActive} from './promo.js';
import {offsetCents} from './temperament.js';
import {createDrone} from './drone.js';
import {createMetronome,createTapTempo} from './metronome.js';
import {createRangeTracker} from './range-tracker.js';
import {detectNotes,chordName} from './multipitch.js';
import {createKeyFinder,keyName,relativeKey,scaleOf,parseKey,keyId,TONIC_NAMES} from './key-finder.js';
import {clampZoom,zoomedSpan,bindPlotZoom} from './plot-zoom.js';
import {createSessionRecorder} from './session-recorder.js';
import {drawTunerMeter} from './tuner-meter.js';
import {setupGuide} from './guide.js';
import {setupMicGate} from './mic-gate.js';
import {setupViewportFix} from './viewport-fix.js';

const $=s=>document.querySelector(s);
const get=(k,d=null)=>{try{const v=appStorage.getItem(k);return v===null?d:v;}catch{return d;}};
const put=(k,v)=>{try{appStorage.setItem(k,String(v));}catch{}};
const message=(t,error=false)=>{setLocalizedText($('#message'),t);$('#message').dataset.kind=error?'error':'info';};
const root=document.documentElement;

/* ---------- state ---------- */
let inGain=null,chSplit=null,gainIdx=0;const GAIN_DB=[0,6,12,18,24];
let audio,stream,source,analyser,frame=0,buffer,micPending=false,history=[],lastAnalysis=0,displayMidi=null,wake=null;
let recordMix=null,playbackBus=null,sessionRecorder=null;
let tuning=updateTuning(null,null,0),viewCenter=63.5,lastViewTime=performance.now(),lastHeard=0;
const pitchFollower=createPitchFollower();
let noteLanguage='en';{const v=get('cantabile-note-language');if(['en','ja','de','it','kana'].includes(v))noteLanguage=v;}
// kids view (rainbow skin): ド レ ミ names, no numbers, plain words
let kids=false;
const nameLang=()=>kids?'kana':noteLanguage;
const noteName=midi=>displayNoteName(midi,nameLang());
const noteNameFull=midi=>displayNoteNameFull(midi,nameLang());   // with the ♯／♭ pair when that option is on
let tunerReference=440;{const n=Number(get('vtm-tuner-reference'));if(n>=400&&n<=480)tunerReference=n;}
let keyboardInstrument='sine';{const v=get('vtm-keyboard-instrument');if(Object.hasOwn(instruments,v))keyboardInstrument=v;else if(matchMedia('(pointer:coarse)').matches)keyboardInstrument='loud';}   // phones/tablets: a bright tone is audible on small speakers
let keyboardColors=false,blackKeyStyle='band';
try{const saved=JSON.parse(get('vtm-keyboard-colors','null'));keyboardColors=saved?.enabled===true;if(['band','plain'].includes(saved?.blackStyle))blackKeyStyle=saved.blackStyle;}catch{}
let plotZoom=clampZoom(get('vtm-plot-zoom',1));
let pitchHold=false;
let noiseFloor=0,noiseSamples=null,noiseTimer=null;
const ads=false;   // the old ad-position demo was removed before release
const CHORDS={single:[0],fifth:[0,7],maj:[0,4,7],min:[0,3,7],'7':[0,4,7,10],maj7:[0,4,7,11],m7:[0,3,7,10],sus4:[0,5,7]};
const CHORD_SUFFIX={single:'',fifth:'5',maj:'',min:'m','7':'7',maj7:'M7',m7:'m7',sus4:'sus4'};
const DEGREE={0:'R',3:'♭3',4:'3',5:'4',7:'5',10:'♭7',11:'7'};
const SKINS=['studio','atelier','stage','paper','rainbow','bird'];
const skin=()=>SKINS.includes(root.dataset.skin)?root.dataset.skin:'studio';
// per-skin graph look: which graph theme "auto" picks, the trace colours and the halo around the trace
const SKIN_PLOT={studio:{dark:true},atelier:{dark:false},
 stage:{dark:true,pitch:{normal:'#2bf0c8',match:'#ff4fa6'},outline:'#000000',bg:'#07060e',glow:true},
 paper:{dark:false,pitch:{normal:'#23201b',match:'#c2452d'},outline:'#fffdf8',bg:'#fffdf8'},
 rainbow:{dark:false,pitch:{normal:'#ff6b6b',match:'#ffb347'},outline:'#ffffff',bg:'#ffffff',rainbow:true},
 bird:{dark:false,pitch:{normal:'#5b9bd8',match:'#f08aa0'},outline:'#fffaf2',bg:'#fffaf2'}};
const SKIN_THEME={studio:'#0c1118',atelier:'#e8eeea',stage:'#0b0a14',paper:'#f5f0e6',rainbow:'#e8f4ff',bird:'#fcf5ea'};
const KID_SKINS=['rainbow','bird'];

{const g=parseInt(get('vtm-input-gain','0'),10);if(g>=0&&g<GAIN_DB.length)gainIdx=g;}
const applyGain=()=>{const db=GAIN_DB[gainIdx];setLocalizedText($('#gain-val'),db?`増幅 ＋${db}dB`:'増幅 なし');$('#gain-down').disabled=gainIdx===0;$('#gain-up').disabled=gainIdx===GAIN_DB.length-1;if(inGain&&audio)inGain.gain.setTargetAtTime(10**(db/20),audio.currentTime,.03);};
/* ---------- restore saved values into the form controls ---------- */
{const set=(id,key,ok)=>{const v=get(key);if(v!==null&&ok(v))$(id).value=v;};
 set('#pitch-response','vtm-pitch-response',v=>['fast','normal','stable'].includes(v));
 set('#time-span','vtm-time-span',v=>['1','3','5','10','15'].includes(v));
 set('#pitch-span','vtm-pitch-span',v=>['12','24','36'].includes(v));
 set('#range','vtm-range',v=>['auto','48','60','72'].includes(v));
 set('#key-width','vtm-key-width',v=>Number(v)>=56&&Number(v)<=100);
 set('#reading-align','cantabile-reading-align',v=>['left','center','right'].includes(v));
 for(const id of ['mic-sensitivity','playback-volume'])set('#'+id,`cantabile-${id}`,v=>Number.isFinite(Number(v)));
 const h=Number(get('cantabile-pitch-height'));if(Number.isFinite(h)&&h>=75&&h<=400)$('#pitch-height').value=String(Math.round(h/5)*5);
 const echo=get('vtm-echo-cancellation');$('#echo-cancellation').checked=echo===null?false:echo!=='false';
 $('#show-tuner').checked=get('cantabile-show-tuner')!=='false';$('#hit-band').checked=get('vtm-hit-band')!=='false';$('#auto-mic').checked=get('vtm-auto-mic')!=='false';{const lw=get('vtm-line-width');if(['thin','normal','thick'].includes(lw))$('#line-width').value=lw;}
 $('#note-language').value=noteLanguage;$('#tuner-reference').value=tunerReference;$('#skin').value=skin();
 $('#key-colors-on').checked=keyboardColors;$('#black-key-colors').value=blackKeyStyle;$('#black-key-colors').disabled=!keyboardColors;
 $('#ad-slot').hidden=true;
}
document.body.dataset.readingAlign=$('#reading-align').value;

/* ---------- ♯ / ♭ spelling and the staff view ---------- */
const staffView=createStaff($('#staff'));
let staffOn=get('vtm-staff')==='true',staffClef=['treble','treble8','bass'].includes(get('vtm-staff-clef'))?get('vtm-staff-clef'):'treble';
{const b=get('vtm-accidental');$('#accidental').value=b==='flat'?'flat':'sharp';$('#accidental-key').checked=get('vtm-accidental-key')!=='false';$('#accidental-dual').checked=get('vtm-accidental-dual')==='true';
 setAccidentals({base:$('#accidental').value,useKey:$('#accidental-key').checked,dual:$('#accidental-dual').checked});document.body.dataset.dual=$('#accidental-dual').checked?'on':'off';
 $('#show-staff').checked=staffOn;$('#staff-clef').value=staffClef;document.body.dataset.staff=staffOn?'on':'off';}
let lastFlats=useFlats();
function staffUpdate(midis){
  if(!staffOn)return;
  const off=staffClef==='treble8'?12:0;
  staffView.render({notes:midis.map(m=>Math.round(writtenMidi(m))+off),clef:staffClef,flats:useFlats(),spell:m=>spellWritten(m)});
}

/* ---------- key assist: estimate the key from what is being sung ---------- */
const keyFinder=createKeyFinder();let keyState={key:null,confidence:0,estimating:true},keyLastAdd=0,keyScale=null,keyTonic=null,keyBadgeText='';
{const a=get('vtm-key-assist'),sel=parseKey(get('vtm-key-select'));
 $('#key-assist').checked=a==='true';if(sel)$('#key-select').value=keyId(sel);
 const r=get('vtm-key-react');if(['slow','normal','fast'].includes(r))$('#key-react').value=r;
 $('#key-lines').checked=get('vtm-key-lines')!=='false';$('#key-outside').checked=get('vtm-key-outside')!=='false';}
const keyEnabled=()=>$('#key-assist').checked;
function activeKey(){if(!keyEnabled())return null;return parseKey($('#key-select').value)||keyState.key;}
function markKeyboards(){
  for(const b of document.querySelectorAll('#keyboard .key,#settings-keyboard .key')){const pc=((Number(b.dataset.midi??b.dataset.pc)||0)%12+12)%12;if(b.dataset.midi===undefined&&b.dataset.pc===undefined)continue;
    b.classList.toggle('in-key',!!keyScale&&keyScale.has(pc));b.classList.toggle('key-tonic',keyTonic!==null&&pc===keyTonic);}
}
let keyMarkSig='';document.addEventListener('vtm-keyboard-rendered',markKeyboards);
const keyUsesFlats=k=>{if(!k)return null;const rel=k.mode==='maj'?k.tonic:(k.tonic+3)%12;return [5,10,3,8,1].includes(rel)?true:[7,2,9,4,11].includes(rel)?false:null;};
let uiReady=false;
function relabelNotes(){lastFlats=useFlats();if(!uiReady)return;for(const b of pitchKeys.values())b.remove();pitchKeys.clear();refreshKeyboards();if(typeof ringBuild==='function'&&$('#poly-ring').firstChild)ringBuild();polyRender();staffUpdateNow();draw();}
function refreshKeyScale(){const k=activeKey();keyScale=k?scaleOf(k):null;keyTonic=k?k.tonic:null;setAccidentals({keyFlats:keyUsesFlats(k)});if(useFlats()!==lastFlats)relabelNotes();const sig=k?keyId(k)+(isTrumpet()?'t':''):'';if(sig!==keyMarkSig){keyMarkSig=sig;markKeyboards();}}
const keyPc=m=>((Math.round(writtenMidi(m))%12)+12)%12;   // keys are read in the notation shown (written pitch for B♭ trumpet)
function updateKeyBadge(){
  {const mk=keyEnabled()?(parseKey($('#key-select').value)||keyState.key):null;$('#drone-from-key').hidden=!mk;$('#scale-play').hidden=!mk;}
  const badge=$('#key-badge');badge.hidden=!keyEnabled();if(!keyEnabled()){keyBadgeText='';return;}
  const manual=parseKey($('#key-select').value),k=manual||keyState.key;
  const text=k?`${keyName(k)}（= ${keyName(relativeKey(k))}）${manual?'':'|'+keyState.confidence}${manual?'|M':''}`:'|E';
  if(text===keyBadgeText)return;keyBadgeText=text;
  const name=$('#key-name');
  if(!k){setLocalizedText(name,'推定中…');$('#key-conf').textContent='';}
  else{name.textContent=`${keyName(k)}（= ${keyName(relativeKey(k))}）`;$('#key-conf').textContent=manual?`🔒 ${translate('固定中')}`:'●'.repeat(keyState.confidence)+'○'.repeat(3-keyState.confidence);}
  setLocalizedText($('#key-lock'),manual?'自動に戻す':'固定');$('#key-lock').hidden=!manual&&!k;
}
function keyAssistTick(now){
  if(!keyEnabled()){if(keyScale){refreshKeyScale();updateKeyBadge();}return;}
  const dt=Math.min(.25,Math.max(0,(now-keyLastAdd)/1000));keyLastAdd=now;
  if(scalePlay)return;   // do not learn the key from our own scale playback
  keyFinder.add(tuning.note!==null&&displayMidi!==null?keyPc(tuning.note):null,dt);
  keyState=keyFinder.update($('#key-react').value);refreshKeyScale();updateKeyBadge();
}
$('#key-assist-quick').checked=$('#key-assist').checked;
$('#key-assist-quick').addEventListener('change',()=>{$('#key-assist').checked=$('#key-assist-quick').checked;$('#key-assist').dispatchEvent(new Event('change'));});
for(const id of ['key-assist','key-select','key-react','key-lines','key-outside'])$('#'+id).addEventListener('change',()=>{
  put('vtm-key-assist',String($('#key-assist').checked));put('vtm-key-select',$('#key-select').value);put('vtm-key-react',$('#key-react').value);put('vtm-key-lines',String($('#key-lines').checked));put('vtm-key-outside',String($('#key-outside').checked));
  if(id==='key-assist'&&$('#key-assist').checked){keyFinder.reset();keyState={key:null,confidence:0,estimating:true};}
  $('#key-assist-quick').checked=$('#key-assist').checked;keyBadgeText='';refreshKeyScale();updateKeyBadge();draw();});
$('#key-lock').onclick=()=>{const sel=$('#key-select');if(parseKey(sel.value))sel.value='auto';else if(keyState.key)sel.value=keyId(keyState.key);sel.dispatchEvent(new Event('change'));};

$('#key-quick-select').innerHTML=$('#key-select').innerHTML;$('#key-quick-select').value=$('#key-select').value;
$('#key-select').addEventListener('change',()=>{$('#key-quick-select').value=$('#key-select').value;});
$('#key-quick-select').addEventListener('change',()=>{const v=$('#key-quick-select').value;$('#key-select').value=v;if(v!=='auto')$('#key-assist').checked=true;$('#key-assist').dispatchEvent(new Event('change'));});
// play the scale of the chosen / estimated key (up, then down) as a reference
let scalePlay=null;
async function toggleScale(){
  if(scalePlay){scalePlay.cancel();return;}
  const k=activeKey();if(!k)return;
  try{await ensureAudio();}catch{message('音を開始できませんでした。もう一度お試しください。',true);return;}
  const steps=k.mode==='maj'?[0,2,4,5,7,9,11,12]:[0,2,3,5,7,8,10,12];
  const root=57+(((k.tonic-57)%12)+12)%12,seq=[...steps,...steps.slice(0,-1).reverse()].map(n=>concertMidi(root+n)),shift=12*Math.log2(tunerReference/440);
  let voice=null,timer=0,i=0;const btn=$('#scale-play');setLocalizedText(btn,'■ 止める');
  const done=()=>{voice?.stop();clearTimeout(timer);scalePlay=null;setLocalizedText(btn,'▶ 音階');};
  scalePlay={cancel:done};
  const next=()=>{voice?.stop();if(i>=seq.length){done();return;}voice=startKeyboardVoice(audio,playbackBus,seq[i]+shift,keyboardInstrument,{});i++;timer=setTimeout(next,i===seq.length?1000:520);};
  next();
}
$('#scale-play').onclick=()=>void toggleScale();
refreshKeyScale();updateKeyBadge();

/* ---------- colours of the graph ---------- */
const pitchColors={standard:['#2146c7','#8fa8ff'],green:['#22746b','#62e4be'],blue:['#2563c4','#72bcff'],purple:['#7843bd','#c5a1ff'],pink:['#b52c71','#ff8fc9'],orange:['#ab4c10','#ffac62']};
const validHex=v=>/^#[0-9a-f]{6}$/i.test(v);
let customPitch={normal:'#2146c7',match:'#b3580d'};
try{const saved=JSON.parse(get('cantabile-plot-appearance','null'));
  if(saved&&['auto','light','dark'].includes(saved.theme))$('#plot-theme').value=saved.theme;
  if(saved&&(Object.hasOwn(pitchColors,saved.color)||saved.color==='custom'))$('#pitch-color').value=saved.color;
  for(const k of ['normal','match'])if(validHex(saved?.custom?.[k]))customPitch[k]=saved.custom[k];}catch{}
const plotDark=()=>{const v=$('#plot-theme').value;return v==='dark'||(v==='auto'&&SKIN_PLOT[skin()].dark);};
function selectedPitchColors(dark=plotDark()){
  const c=$('#pitch-color').value;
  if(c==='custom')return customPitch;
  if(skin()==='studio'&&dark&&c==='standard')return {normal:'#5ee6b8',match:'#ffb454'};
  {const sp=SKIN_PLOT[skin()];if(c==='standard'&&sp.pitch&&dark===sp.dark)return sp.pitch;}
  return {normal:(pitchColors[c]||pitchColors.standard)[dark?1:0],match:dark?'#ffbb66':'#b3580d'};
}
function contrast(a,b){const lum=h=>{const c=[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return c[0]*.2126+c[1]*.7152+c[2]*.0722;};const x=lum(a),y=lum(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);}
let colors={};
function readColors(){const s=getComputedStyle($('#plot')),v=n=>s.getPropertyValue(n).trim();
  const root_=getComputedStyle(root),r=n=>root_.getPropertyValue(n).trim();
  colors={plot:v('--plot'),grid:v('--grid'),gridC:v('--grid-c'),text:v('--plot-text'),hit:r('--hit'),flat:r('--flat'),sharp:r('--sharp'),mute:r('--mute'),line:r('--line2'),ink:r('--ink')};}
function applyPlotAppearance(save=false){
  const dark=plotDark(),pc=selectedPitchColors(dark),sp_=SKIN_PLOT[skin()],bg=sp_.bg&&dark===sp_.dark?sp_.bg:dark?(skin()==='studio'?'#090c10':'#0e1a18'):'#fafbf8';
  $('#plot').dataset.theme=dark?'dark':'light';
  for(const el of [$('#plot'),$('.pitch-color-preview')]){el.style.setProperty('--pitch-color',pc.normal);el.style.setProperty('--match-color',pc.match);}
  $('.pitch-color-preview').style.background=bg;$('.pitch-color-preview').style.color=dark?'#e6f0eb':'#263c39';
  $('#pitch-custom').hidden=$('#pitch-color').value!=='custom';
  for(const k of ['normal','match']){$('#pitch-custom-'+k).value=customPitch[k];$('#pitch-hex-'+k).value=customPitch[k].toUpperCase();$('#pitch-hex-'+k).setAttribute('aria-invalid','false');}
  setLocalizedText($('#pitch-color-warning'),Math.min(contrast(pc.normal,bg),contrast(pc.match,bg))<3?'背景に近い色です。見やすくするには、より明暗差のある色か標準の配色を選んでください。':'');
  if(save)put('cantabile-plot-appearance',JSON.stringify({theme:$('#plot-theme').value,color:$('#pitch-color').value,custom:customPitch}));
  readColors();
}

/* ---------- keyboards ---------- */
function styleKey(button,midi){const a=keyAppearance(writtenMidi(midi),keyboardColors,blackKeyStyle);button.classList.toggle('colored-key',keyboardColors);button.style.setProperty('--key-background',a.background);button.style.setProperty('--key-foreground',a.foreground);button.style.setProperty('--key-band',a.band||'transparent');}
// iOS Safari: lets sound play even with the silent switch on, and allows the mic and sound together
let micStarting=false;
function setAudioSession(){try{if(navigator.audioSession)navigator.audioSession.type=(stream||micStarting)?'play-and-record':'playback';}catch{}}
function onAudioState(){if(audio.state==='running')return;if(stream)message('電話などで音声が中断されました。「マイクを停止」を押してから、もう一度マイクを開始してください。',true);}
async function ensureAudio(){
  setAudioSession();
  if(!audio){audio=new(window.AudioContext||window.webkitAudioContext)({latencyHint:'interactive'});recordMix=audio.createMediaStreamDestination();playbackBus=createPlaybackBus(audio,recordMix,$('#playback-volume').value);audio.addEventListener('statechange',onAudioState);}
  if(audio.state!=='running')await audio.resume();return audio;
}
const heldKeyboard=createHeldKeyboard({ensureAudio,getOutput:()=>playbackBus,getInstrument:()=>keyboardInstrument,getReference:()=>tunerReference,getLatch:()=>pitchHold,canPlay:()=>true,onError:()=>message('鍵盤の音を開始できませんでした。もう一度お試しください。',true)});
$('#keyboard-instrument').replaceChildren(...Object.entries(instruments).map(([id,p])=>localizedOption(p.label,id)));$('#keyboard-instrument').value=keyboardInstrument;
$('#keyboard-instrument').onchange=()=>{heldKeyboard.stopAll();keyboardInstrument=$('#keyboard-instrument').value;$('#pitch-instrument').value=keyboardInstrument;put('vtm-keyboard-instrument',keyboardInstrument);};
$('#keyboard-stop').onclick=()=>heldKeyboard.stopAll();

// hold / mute / tone controls under the graph
const holdControls=document.createElement('div');holdControls.className='pitch-hold-controls';holdControls.dataset.i18nSkip='';
holdControls.innerHTML='<button type="button" id="pitch-hold" aria-pressed="false"></button><button type="button" id="pitch-mute"></button><label class="pitch-tone"><span id="pitch-tone-label"></span><select id="pitch-instrument"></select></label><p class="hint" id="pitch-hold-help" hidden></p>';
$('.graph-wrap').insertBefore(holdControls,$('.gesture-tip'));
$('#pitch-instrument').replaceChildren(...Object.entries(instruments).map(([id,p])=>localizedOption(p.label,id)));$('#pitch-instrument').value=keyboardInstrument;
$('#pitch-instrument').onchange=()=>{$('#keyboard-instrument').value=$('#pitch-instrument').value;$('#keyboard-instrument').dispatchEvent(new Event('change'));};
function syncPitchHold(){const en=getLanguage()==='en';$('#pitch-tone-label').textContent=en?'Tone':'音色';$('#pitch-hold').textContent=en?'Hold tone'+(pitchHold?' · On':' · Off'):'音を保持'+(pitchHold?'：オン':'：オフ');$('#pitch-hold').setAttribute('aria-pressed',String(pitchHold));{const kh=$('#kb-hold'),km=$('#kb-mute');if(kh){kh.textContent=$('#pitch-hold').textContent;kh.setAttribute('aria-pressed',String(pitchHold));}if(km)km.textContent=en?'■ Mute':'■ 消音';}$('#pitch-mute').textContent=en?'■ Mute':'■ 消音';$('#pitch-hold-help').hidden=!pitchHold;$('#pitch-hold-help').textContent=en?'Tap another key to change notes; tap the same key to stop. For a continuous tone, choose sine or organ. Piano and plucked sounds fade naturally.':'別の鍵盤で切り替え、同じ鍵盤でもう一度押すと停止。長く鳴らすにはサイン波・オルガンがおすすめ。ピアノなどは自然に減衰します。';}
$('#pitch-hold').onclick=()=>{heldKeyboard.stopAll();pitchHold=!pitchHold;syncPitchHold();};
$('#pitch-mute').onclick=()=>heldKeyboard.stopAll();

// the keyboard drawn beside the graph shares the graph's pitch-to-height mapping
const pitchKeys=new Map();
function drawPitchKeyboard(low,high,top,bottom,width){
  const host=$('#pitch-keyboard'),step=(bottom-top)/(high-low);
  host.style.width=`${width}px`;host.style.top=`${top}px`;host.style.height=`${bottom-top}px`;
  const first=Math.ceil(low-.5),last=Math.floor(high+.5);
  for(const [m,b] of pitchKeys)if(m<first||m>last){heldKeyboard.releaseButton(b);b.remove();pitchKeys.delete(m);}
  for(let m=last;m>=first;m--){
    let b=pitchKeys.get(m);
    if(!b){b=document.createElement('button');b.type='button';b.className='pitch-key '+([1,3,6,8,10].includes((writtenMidi(m)%12+12)%12)?'accidental':'natural');heldKeyboard.bind(b,m,{latch:true});pitchKeys.set(m,b);}
    styleKey(b,m);
    b.style.top=`${(high-m-.5)*step}px`;b.style.height=`${step}px`;b.style.fontSize=`${Math.max(8,Math.min(12,step*.66))}px`;
    const tuned=tuning.locked&&tuning.note===m;
    b.classList.toggle('poly-hit',polyOn&&polyShown.has(m));
    b.classList.toggle('in-tune',tuned);
    {const inK=keyScale?keyScale.has(keyPc(m)):false;b.classList.toggle('in-key',!!keyScale&&inK);b.classList.toggle('out-key',!!keyScale&&!inK);b.classList.toggle('key-tonic',keyTonic!==null&&keyPc(m)===keyTonic);}
    setLocalizedText(b,`${tuned?'✓ ':''}${noteName(m)}`);
    setLocalizedAttribute(b,'aria-label',`${noteName(m)} を鳴らす（グラフ左鍵盤）${tuned?'・音程が合っています':''}`);
    if(host.children[last-m]!==b)host.insertBefore(b,host.children[last-m]||null);
  }
}
// small keyboard in the settings, to try a tone
function createSettingsKeyboard(){
  heldKeyboard.stopAll();const container=$('#settings-keyboard');container.replaceChildren();
  function key(offset,black,position){const b=document.createElement('button');b.className=`key ${black?'black':'white'}`;setLocalizedText(b,noteName(60+offset));setLocalizedAttribute(b,'aria-label',`${noteName(60+offset)} を鳴らす`);if(black)b.style.left=`${position*12.5-4}%`;heldKeyboard.bind(b,60+offset);styleKey(b,60+offset);container.append(b);}
  [0,2,4,5,7,9,11,12].forEach(o=>key(o,false));[[1,1],[3,2],[6,4],[8,5],[10,6]].forEach(([o,p])=>key(o,true,p));
}
const scrollKeyboard=setupScrollKeyboard({held:heldKeyboard,styleKey,noteName});
const refreshKeyboards=()=>{createSettingsKeyboard();scrollKeyboard.render();};
$('#key-colors-on').onchange=$('#black-key-colors').onchange=()=>{keyboardColors=$('#key-colors-on').checked;blackKeyStyle=$('#black-key-colors').value;$('#black-key-colors').disabled=!keyboardColors;put('vtm-keyboard-colors',JSON.stringify({enabled:keyboardColors,blackStyle:blackKeyStyle}));refreshKeyboards();draw();};
createSettingsKeyboard();

/* ---------- instrument mode, reference pitch, note names ---------- */
const flatName=m=>['C','D♭','D','E♭','E','F','G♭','G','A♭','A','B♭','B'][((m%12)+12)%12]+(Math.floor(m/12)-1);
function syncInstrument(){
  const en=getLanguage()==='en',sel=$('#playing-instrument');
  if(!sel.options.length)sel.replaceChildren(...Object.entries(instrumentModes).map(([id,m])=>localizedOption(m.label,id)));
  sel.value=getInstrument();
  if(getInstrument()==='guitar'){$('#instrument-help').textContent=en?'Note names show sounding pitch (low E string = E2). The staff is written an octave higher, as in guitar and bass music.':'音名は実音で出します（6弦の開放はE2）。楽譜は、ギター・ベースの楽譜と同じく、1オクターブ上に書きます。';}
  else if(isTrumpet()){const c=60-(writtenMidi(60)-60),hz=440*2**((c-69)/12);
    $('#instrument-help').textContent=en?`Written C4 sounds ${flatName(c)} (about ${Math.round(hz)} Hz). Note names use written pitch; detection uses concert pitch.`:`楽譜のド（C4）は実音${flatName(c)}（約${Math.round(hz)} Hz）。音名は移調表示、判定は実音です。`;}
  else $('#instrument-help').textContent=en?'Displays concert pitch.':'実際に鳴っている音の高さを表示します。';
  const badge=$('#instrument-badge');badge.hidden=!isTrumpet();if(isTrumpet()){badge.textContent=getInstrument()==='guitar'?(en?'Guitar/bass':'ギター・ベース'):(en?'Transposed: ':'移調表示：')+translate(instrumentShort());}
}
$('#playing-instrument').addEventListener('change',()=>{keyFinder.reset();keyState={key:null,confidence:0,estimating:true};keyMarkSig='';});
$('#playing-instrument').onchange=()=>{
  if(sessionRecorder?.active()){$('#playing-instrument').value=getInstrument();$('#instrument-help').textContent=getLanguage()==='en'?'Stop recording before changing instruments.':'録画を停止してから楽器を切り替えてください。';return;}
  heldKeyboard.stopAll();setInstrument($('#playing-instrument').value);if(analyser){analyser.fftSize=responseConfig($('#pitch-response').value,audio.sampleRate,detectRange().minHz).fftSize;buffer=new Float32Array(analyser.fftSize);}for(const b of pitchKeys.values())b.remove();pitchKeys.clear();refreshKeyboards();syncInstrument();resetReadout();draw();
};
$('#instrument-badge').onclick=()=>{if(!$('#app-settings').open)$('#open-settings').click();};
$('#tuner-reference').onchange=()=>{const input=$('#tuner-reference'),n=Number(input.value);if(!input.value||!input.checkValidity()){input.reportValidity();input.value=tunerReference;return;}heldKeyboard.stopAll();tunerReference=n;put('vtm-tuner-reference',String(n));resetReadout();if(audio)drone.retune(audio);};
const staffUpdateNow=()=>{if(!staffOn)return;if(polyOn&&polyShown.size)staffUpdate([...polyShown]);else if(tuning.note!==null&&displayMidi!==null)staffUpdate([tuning.note]);else staffUpdate([]);};
$('#accidental').onchange=$('#accidental-key').onchange=$('#accidental-dual').onchange=()=>{
  put('vtm-accidental',$('#accidental').value);put('vtm-accidental-key',String($('#accidental-key').checked));put('vtm-accidental-dual',String($('#accidental-dual').checked));
  setAccidentals({base:$('#accidental').value,useKey:$('#accidental-key').checked,dual:$('#accidental-dual').checked,keyFlats:keyUsesFlats(activeKey())});document.body.dataset.dual=$('#accidental-dual').checked?'on':'off';relabelNotes();
};
$('#show-staff').onchange=$('#staff-clef').onchange=()=>{staffOn=$('#show-staff').checked;staffClef=$('#staff-clef').value;put('vtm-staff',String(staffOn));put('vtm-staff-clef',staffClef);document.body.dataset.staff=staffOn?'on':'off';staffView.clear();staffUpdateNow();};
$('#note-language').onchange=()=>{noteLanguage=$('#note-language').value;put('cantabile-note-language',noteLanguage);for(const b of pitchKeys.values())b.remove();pitchKeys.clear();refreshKeyboards();resetReadout();draw();};
$('#reading-align').onchange=()=>{document.body.dataset.readingAlign=$('#reading-align').value;put('cantabile-reading-align',$('#reading-align').value);};

/* ---------- display settings ---------- */
function resizePitchPlot(){
  const height=Number($('#pitch-height').value),phone=matchMedia('(max-width:699px)').matches,landscape=matchMedia('(orientation:landscape) and (max-height:520px)').matches;
  const base=landscape?Math.max(150,innerHeight-110):phone?Math.max(220,Math.min(520,innerHeight-Math.max(300,($('#plot').getBoundingClientRect().top+scrollY))-120)):Math.max(420,Math.min(760,innerHeight-210));
  $('#plot').style.height=`${Math.round(base*height/100)}px`;
  setLocalizedText($('#height-value'),`${height}%`);setLocalizedAttribute($('#pitch-height'),'aria-valuetext',`標準の${height}パーセント`);
  $('#height-down').disabled=height<=75;$('#height-up').disabled=height>=400;draw();
}
function setPitchHeight(v){const h=Math.max(75,Math.min(400,Math.round(v/5)*5));$('#pitch-height').value=String(h);resizePitchPlot();put('cantabile-pitch-height',String(h));}
$('#pitch-height').oninput=()=>setPitchHeight(Number($('#pitch-height').value));
$('#height-down').onclick=()=>setPitchHeight(Number($('#pitch-height').value)-5);
$('#height-up').onclick=()=>setPitchHeight(Number($('#pitch-height').value)+5);
{const f=get('vtm-follow-mode');if(['center','edge'].includes(f))$('#follow-mode').value=f;}
let followOn=get('vtm-follow-on')!=='false';
function syncFollowBtn(){const b=$('#plot-follow');setLocalizedText(b,followOn?'追従：オン':'追従：オフ');b.setAttribute('aria-pressed',String(followOn));}
$('#plot-follow').onclick=()=>{followOn=!followOn;put('vtm-follow-on',String(followOn));syncFollowBtn();draw();};syncFollowBtn();
$('#follow-mode').onchange=()=>put('vtm-follow-mode',$('#follow-mode').value);
$('#hit-band').onchange=()=>{put('vtm-hit-band',String($('#hit-band').checked));draw();};
{const apply=()=>{document.documentElement.style.setProperty('--note-scale',$('#note-size').value);document.documentElement.style.setProperty('--meter-scale',$('#meter-size').value);requestAnimationFrame(()=>{drawMeter();resizePitchPlot();});};
  for(const [id,key] of [['note-size','vtm-note-size'],['meter-size','vtm-meter-size']]){const v=get(key);if(v&&[...$('#'+id).options].some(o=>o.value===v))$('#'+id).value=v;$('#'+id).onchange=()=>{put(key,$('#'+id).value);apply();};}
  apply();}
let meterStyle='note',streamSpan=7,meterRange=50;
{const v=get('vtm-meter-style');if(v==='stream')meterStyle='stream';$('#meter-style').value=meterStyle;
  $('#meter-style').onchange=()=>{meterStyle=$('#meter-style').value;put('vtm-meter-style',meterStyle);drawMeter();};}
{const sync=()=>{$('#meter-range-row').hidden=meterStyle==='stream';$('#meter-notes-row').hidden=meterStyle!=='stream';};
  for(const [id,key,set] of [['meter-range','vtm-meter-range',v=>{meterRange=v;}],['meter-notes','vtm-meter-notes',v=>{streamSpan=v;}]]){
    const v=get(key);if(v&&[...$('#'+id).options].some(o=>o.value===v))$('#'+id).value=v;set(Number($('#'+id).value));
    $('#'+id).onchange=()=>{put(key,$('#'+id).value);set(Number($('#'+id).value));drawMeter();};}
  sync();$('#meter-style').addEventListener('change',sync);}
{const apply=()=>{document.body.dataset.help=$('#show-help').checked?'on':'off';};$('#show-help').checked=get('vtm-help')==='true';apply();$('#show-help').onchange=()=>{put('vtm-help',String($('#show-help').checked));apply();requestAnimationFrame(()=>{resizePitchPlot();draw();});};}
$('#auto-mic').onchange=()=>put('vtm-auto-mic',String($('#auto-mic').checked));
$('#line-width').onchange=()=>{put('vtm-line-width',$('#line-width').value);draw();};
$('#height-reset').onclick=()=>setPitchHeight(100);
// on-graph buttons and Shift+wheel change the vertical size (Ctrl+wheel keeps changing the time axis)
const stepHeight=d=>setPitchHeight(Number($('#pitch-height').value)+d);
$('#plot-taller').onclick=()=>stepHeight(10);$('#plot-shorter').onclick=()=>stepHeight(-10);
$('#plot').addEventListener('wheel',e=>{if(!e.shiftKey||e.ctrlKey)return;e.preventDefault();const d=e.deltaY||e.deltaX;if(d)stepHeight(d<0?10:-10);},{passive:false});
addEventListener('keydown',e=>{if(e.target.closest?.('input,select,textarea')||$('#app-settings').open||e.ctrlKey||e.metaKey||e.altKey)return;if(e.key==='+'||e.key==='='){stepHeight(10);}else if(e.key==='-'||e.key==='_'){stepHeight(-10);}});
$('#height-reset').onclick=()=>setPitchHeight(100);
function setPlotZoom(v){plotZoom=clampZoom(v);$('#plot-zoom').value=String(Math.round(plotZoom*100));$('#plot-zoom-value').textContent=Math.round(plotZoom*100)+'%';put('vtm-plot-zoom',String(plotZoom));draw();}
$('#plot-zoom').oninput=()=>setPlotZoom(Number($('#plot-zoom').value)/100);
$('#zoom-out').onclick=()=>setPlotZoom(plotZoom/1.2);$('#zoom-in').onclick=()=>setPlotZoom(plotZoom*1.2);$('#zoom-reset').onclick=()=>setPlotZoom(1);
// on-graph speed buttons: a larger zoom shows fewer seconds across the graph, so the trace flows faster
$('#plot-faster').onclick=()=>setPlotZoom(plotZoom*1.25);$('#plot-slower').onclick=()=>setPlotZoom(plotZoom/1.25);
bindPlotZoom($('#pitch'),{get:()=>plotZoom,set:setPlotZoom,getHeight:()=>Number($('#pitch-height').value),setHeight:setPitchHeight});
$('#plot-zoom').value=String(Math.round(plotZoom*100));$('#plot-zoom-value').textContent=Math.round(plotZoom*100)+'%';
$('#pitch-span').onchange=()=>{put('vtm-pitch-span',$('#pitch-span').value);resizePitchPlot();};
$('#time-span').onchange=()=>{put('vtm-time-span',$('#time-span').value);setPlotZoom(1);};
$('#range').onchange=()=>{put('vtm-range',$('#range').value);draw();};
$('#key-width').oninput=()=>{put('vtm-key-width',$('#key-width').value);draw();};
$('#show-tuner').onchange=()=>{put('cantabile-show-tuner',String($('#show-tuner').checked));$('#meter-wrap').hidden=!$('#show-tuner').checked;draw();};
$('#meter-wrap').hidden=!$('#show-tuner').checked;
for(const id of ['plot-theme','pitch-color'])$('#'+id).onchange=()=>{applyPlotAppearance(true);draw();};
for(const k of ['normal','match']){
  $('#pitch-custom-'+k).oninput=()=>{customPitch[k]=$('#pitch-custom-'+k).value;applyPlotAppearance(true);draw();};
  $('#pitch-hex-'+k).oninput=()=>{const i=$('#pitch-hex-'+k),v=i.value.trim();i.setAttribute('aria-invalid',String(!validHex(v)));if(validHex(v)){customPitch[k]=v;applyPlotAppearance(true);draw();}};
  $('#pitch-hex-'+k).onblur=()=>applyPlotAppearance();
}
$('#pitch-color-reset').onclick=()=>{$('#pitch-color').value='standard';applyPlotAppearance(true);draw();};
$('#skin').onchange=()=>{const v=SKINS.includes($('#skin').value)?$('#skin').value:'studio';root.dataset.skin=v;put('cantabile-skin',v);try{localStorage.setItem('cantabile-skin',v);}catch{}
  const m=document.querySelector('meta[name=theme-color]');if(m)m.content=SKIN_THEME[v];applyPlotAppearance();draw();};

/* ---------- microphone settings ---------- */
function syncSensitivityPreset(){const p=sensitivityPreset($('#mic-sensitivity').value);for(const b of document.querySelectorAll('[data-sensitivity]'))b.setAttribute('aria-pressed',String(Number(b.dataset.sensitivity)===p));setLocalizedText($('#sensitivity-preset-status'),p===null?'カスタム：スライダーで微調整中':'スライダーでさらに微調整できます。');}
for(const id of ['mic-sensitivity','playback-volume']){
  $('#'+id).oninput=()=>{setLocalizedText($('#'+id+'-value'),`${$('#'+id).value}％`);if(id==='mic-sensitivity')syncSensitivityPreset();
    if(id==='playback-volume'&&playbackBus)playbackBus.gain.setTargetAtTime(playbackGain($('#'+id).value),audio.currentTime,.02);put(`cantabile-${id}`,$('#'+id).value);};
  setLocalizedText($('#'+id+'-value'),`${$('#'+id).value}％`);
}
for(const b of document.querySelectorAll('[data-sensitivity]'))b.onclick=()=>{$('#mic-sensitivity').value=b.dataset.sensitivity;$('#mic-sensitivity').dispatchEvent(new Event('input',{bubbles:true}));};
syncSensitivityPreset();
$('#gain-down').onclick=()=>{gainIdx=Math.max(0,gainIdx-1);put('vtm-input-gain',gainIdx);applyGain();};
$('#gain-up').onclick=()=>{gainIdx=Math.min(GAIN_DB.length-1,gainIdx+1);put('vtm-input-gain',gainIdx);applyGain();};
applyGain();
{const C=$('#input-channel');const v=get('vtm-input-channel');if(['mix','0','1'].includes(v))C.value=v;
 C.onchange=()=>{put('vtm-input-channel',C.value);if(stream){stopMic();userStopped=false;void startMic();}};}
{const K=$('#kids-mode');K.checked=get('vtm-kids')!=='0';
 const apply=()=>{const on=KID_SKINS.includes(skin())&&K.checked;$('#kids-row').hidden=!KID_SKINS.includes(skin());if(on===kids)return;kids=on;document.body.dataset.kids=on?'on':'off';if(!on)$('#note').style.color='';
  for(const b of pitchKeys.values())b.remove();pitchKeys.clear();refreshKeyboards();if($('#poly-ring').firstChild)ringBuild();resetReadout();draw();};
 K.onchange=()=>{put('vtm-kids',K.checked?1:0);apply();};
 new MutationObserver(apply).observe(root,{attributes:true,attributeFilter:['data-skin']});setTimeout(apply,0);$('#kids-row').hidden=!KID_SKINS.includes(skin());}
{const F=$('#freq-layout'),R=$('#show-ref'),V=$('#show-verdict');
 const fv=get('vtm-freq-layout');if(['below','side','off'].includes(fv))F.value=fv;
 R.checked=get('vtm-show-ref')!=='0';V.checked=get('vtm-show-verdict')!=='0';
 const ap=()=>{const d=document.body.dataset;d.freq=F.value;d.ref=R.checked?'on':'off';d.verdict=V.checked?'on':'off';requestAnimationFrame(()=>window.dispatchEvent(new Event('resize')));};
 F.onchange=()=>{put('vtm-freq-layout',F.value);ap();};R.onchange=()=>{put('vtm-show-ref',R.checked?1:0);ap();};V.onchange=()=>{put('vtm-show-verdict',V.checked?1:0);ap();};ap();}
{const L=$('#layout');const ap=()=>{document.body.dataset.layout=L.value;requestAnimationFrame(()=>window.dispatchEvent(new Event('resize')));};
 const v=get('vtm-layout');if(v==='stack')L.value='stack';ap();L.onchange=()=>{put('vtm-layout',L.value);ap();};}
{const tg=$('#simple-toggle');const setSimple=(on,save=true)=>{document.body.dataset.simple=on?'on':'off';tg.setAttribute('aria-pressed',on);tg.setAttribute('aria-label',on?'シンプル表示をやめる':'シンプル表示（配信向け）に切り替え');if(save)put('vtm-simple',on?1:0);requestAnimationFrame(()=>{window.dispatchEvent(new Event('resize'));});};
 const q=new URLSearchParams(location.search).get('simple');
 setSimple(q!==null?q!=='0':get('vtm-simple')==='1',q===null);
 tg.onclick=()=>setSimple(document.body.dataset.simple!=='on');}
{const top=document.querySelector('header.top'),ro=document.querySelector('.sticky-read');
 const pin=()=>{const b=document.body,on=b.dataset.simple==='on',lsPhone=innerHeight<=520&&innerWidth<=1000&&innerWidth>innerHeight;
  const stacked=b.dataset.layout==='stack'||(innerWidth<700&&!lsPhone);
  b.dataset.pin=on&&stacked?'on':'off';
  b.style.setProperty('--top-h',top.offsetHeight+'px');b.style.setProperty('--readout-h',ro.offsetHeight+'px');};
 // fixed (not sticky): iOS browsers lose sticky once their toolbars collapse
 new ResizeObserver(pin).observe(ro);new ResizeObserver(pin).observe(top);
 addEventListener('resize',pin);addEventListener('orientationchange',pin);
 new MutationObserver(pin).observe(document.body,{attributes:true,attributeFilter:['data-simple','data-layout']});pin();}
$('#pitch-response').onchange=()=>{put('vtm-pitch-response',$('#pitch-response').value);if(analyser){analyser.fftSize=responseConfig($('#pitch-response').value,audio.sampleRate,detectRange().minHz).fftSize;buffer=new Float32Array(analyser.fftSize);}lastAnalysis=0;displayMidi=null;};
$('#echo-cancellation').onchange=()=>{put('vtm-echo-cancellation',String($('#echo-cancellation').checked));setLocalizedText($('#echo-status'),'次にマイクを開始すると設定を反映します。');};
$('#test-volume').onclick=async()=>{try{await ensureAudio();const osc=audio.createOscillator(),g=audio.createGain();osc.frequency.value=440*2**((60-69)/12);g.gain.setValueAtTime(0,audio.currentTime);g.gain.linearRampToValueAtTime(.13,audio.currentTime+.02);g.gain.linearRampToValueAtTime(0,audio.currentTime+.8);osc.connect(g);g.connect(playbackBus);osc.start();osc.stop(audio.currentTime+.85);}catch{message('音を再生できませんでした。もう一度お試しください。');}};

let deviceRefresh=0;
const lockInputSelection=()=>{$('#audio-input').disabled=!!stream||micPending;$('#echo-cancellation').disabled=!!stream||micPending;};
async function refreshInputs(){
  if(!navigator.mediaDevices?.enumerateDevices){setLocalizedText($('#input-status'),'このブラウザーでは入力機器の一覧を取得できません。端末の標準入力を使います。');return;}
  const revision=++deviceRefresh;
  try{
    const devices=await navigator.mediaDevices.enumerateDevices();if(revision!==deviceRefresh)return;
    const inputs=devices.filter(d=>d.kind==='audioinput'&&d.deviceId),selected=$('#audio-input').value,options=[localizedOption('端末の標準入力','')];
    for(const [i,d] of inputs.entries()){const o=d.label?new Option(d.label,d.deviceId):localizedOption(`マイク入力 ${i+1}`,d.deviceId);if(d.label)o.dataset.i18nSkip='';options.push(o);}
    if(selected&&!inputs.some(d=>d.deviceId===selected))options.push(localizedOption('選択した機器が見つかりません（接続を確認）',selected));
    $('#audio-input').replaceChildren(...options);$('#audio-input').value=selected;lockInputSelection();
    setLocalizedText($('#input-status'),inputs.some(d=>d.label)?'表示された機器から選べます。切り替えるときはマイクを停止してください。':'マイクを開始して使用を許可すると、機器名を取得できます。外部機器が出ない場合は接続後に一覧を更新してください。');
  }catch{setLocalizedText($('#input-status'),'入力機器の一覧を取得できませんでした。マイクの許可と機器の接続を確認してください。');}
}
$('#refresh-inputs').onclick=refreshInputs;
$('#audio-input').onchange=()=>{setLocalizedText($('#input-status'),'次にマイクを開始すると、選択した入力を使用します。');cancelNoise();noiseFloor=0;$('#noise-gate').checked=false;$('#noise-gate').disabled=true;setLocalizedText($('#noise-status'),'マイクを変更しました。必要なら再測定してください。');};
navigator.mediaDevices?.addEventListener?.('devicechange',refreshInputs);void refreshInputs();

// background-noise measurement: ignore input below the measured floor
function noiseThreshold(samples){
  const v=samples.filter(n=>Number.isFinite(n)&&n>=0).sort((a,b)=>a-b);if(v.length<20)throw Error('short');
  const floor=Math.max(.001,v[Math.floor((v.length-1)*.9)]*2);if(floor>.05)throw Error('loud');return floor;
}
function cancelNoise(){clearTimeout(noiseTimer);noiseSamples=null;$('#measure-noise').disabled=false;}
$('#measure-noise').onclick=async()=>{
  cancelNoise();heldKeyboard.stopAll();$('#measure-noise').disabled=true;await startMic();
  if(!stream||document.hidden){cancelNoise();setLocalizedText($('#noise-status'),'マイクを開始できませんでした。');return;}
  noiseSamples=[];setLocalizedText($('#noise-status'),'歌わずに2秒間お待ちください。');
  noiseTimer=setTimeout(()=>{const rec=noiseSamples||[];cancelNoise();
    try{noiseFloor=noiseThreshold(rec);$('#noise-gate').disabled=false;$('#noise-gate').checked=true;setLocalizedText($('#noise-status'),'測定しました。これより小さい入力は無視します。');}
    catch(e){noiseFloor=0;$('#noise-gate').checked=false;$('#noise-gate').disabled=true;setLocalizedText($('#noise-status'),e.message==='loud'?'周囲の音が大きすぎて基準を作れませんでした。静かな場所で測り直してください。':'十分なデータが取れませんでした。もう一度お試しください。');}
  },2000);
};

/* ---------- bird (ことり skin): sits on the pitch bar, moves with the voice, face shows how it sits ---------- */
let birdHit=0;
function birdShow(face,cents){const b=$('#bird');if(!b||skin()!=='bird')return;
  b.dataset.face=face;b.style.setProperty('--bx',String(Math.max(-1,Math.min(1,(cents||0)/50))));}
/* ---------- readout ---------- */
function resetReadout(){pitchFollower.reset();birdHit=0;birdShow('sleepy',0);if(staffOn)staffUpdate(polyOn&&polyShown.size?[...polyShown]:[]);setLocalizedText($('#note'),'♪');$('#note').dataset.idle='1';setLocalizedText($('#frequency'),'声を出すと音名が表示されます');setText($('#offset'),offsetLabel());displayMidi=null;tuning=updateTuning(tuning,null,performance.now());const v=$('#verdict');v.dataset.state='';setLocalizedText(v,stream?'音を探しています':'マイクを開始してください');}
function updateReadout(hz,now){
  if(hz&&tuning.note!==null){
    lastHeard=now;const c=Math.round(tuning.cents),abs=Math.abs(c),v=$('#verdict');
    setText($('#note'),kids?noteName(tuning.note).replace(/-?\d+$/,''):noteNameFull(tuning.note));if(kids&&skin()==='rainbow'){const hu=((Math.round(tuning.note)%12)+12)%12*30;$('#note').style.color=`hsl(${hu} 80% ${hu>=40&&hu<=200?36:48}%)`;}delete $('#note').dataset.idle;if(!polyOn||!polyShown.size)staffUpdate([tuning.note]);setText($('#frequency'),`${hz.toFixed(1)} Hz · ${c>0?'+':c<0?'−':''}${Math.abs(c)} ${translate('セント')}`);setText($('#offset'),offsetLabel());
    if(tuning.locked||Math.abs(c)<=8)birdHit++;else birdHit=0;
    birdShow(tuning.locked||abs<=8?(birdHit>40?'excited':'happy'):abs<=18?'wink':c<0?'tilted':'tilted-r',c);
    if(kids){if(tuning.locked||abs<=8){v.dataset.state='hit';setLocalizedText(v,'★ ぴったり！');}else if(abs<=18){v.dataset.state='near';setLocalizedText(v,'もうちょっと！');}else{v.dataset.state=c>0?'sharp':'flat';setLocalizedText(v,c>0?'すこし たかいよ ↓':'すこし ひくいよ ↑');}}
    else if(tuning.locked||abs<=5){v.dataset.state='hit';setLocalizedText(v,'✓ ジャスト！');}
    else if(abs<=10){v.dataset.state='hit';setLocalizedText(v,'ほぼジャスト');}
    else{v.dataset.state=c>0?'sharp':'flat';setLocalizedText(v,c>0?`${abs} セント 高め ↓ 少し下げて`:`${abs} セント 低め ↑ 少し上げて`);}
  }else if(now-lastHeard>400)resetReadout();
}
const setText=(el,t)=>{if(el.textContent!==t)el.textContent=t;};

/* ---------- drawing ---------- */
/* ---------- continuous (stream) meter: note names run along one strip, like a hardware tuner ---------- */
let streamPos=null;
function drawStream(ctx,w,h,s,e,mid,mono){
  const ty=34,th=26,span=streamSpan,per=(e-s)/span;
  const has=tuning.note!==null,target=has?tuning.note+tuning.cents/100:null;
  if(has){streamPos=(streamPos===null||Math.abs(target-streamPos)>2.5)?target:streamPos+(target-streamPos)*.4;}
  const pos=streamPos??60,col=!has?colors.mute:tuning.locked?colors.hit:tuning.cents<0?colors.flat:colors.sharp;
  ctx.font=`700 14px ${mono}`;ctx.textBaseline='alphabetic';
  ctx.textAlign='left';ctx.fillStyle=colors.flat;ctx.fillText(translate('♭ 低い'),s,18);
  ctx.textAlign='right';ctx.fillStyle=colors.sharp;ctx.fillText(translate('高い ♯'),e,18);
  ctx.save();ctx.beginPath();ctx.roundRect(s,ty,e-s,th,th/2);ctx.clip();
  ctx.fillStyle=colors.line+'55';ctx.fillRect(s,ty,e-s,th);
  ctx.fillStyle=colors.hit+'66';ctx.fillRect(mid-per*.05,ty,per*.1,th);               // in-tune zone, ±5 cents
  ctx.globalAlpha=has?1:.5;
  const first=Math.floor(pos-span/2-1),last=Math.ceil(pos+span/2+1);
  for(let n=first;n<=last;n++){
    const x=mid+(n-pos)*per;
    for(let q=1;q<5;q++){const xx=x+q*per/5;if(xx<s||xx>e)continue;ctx.strokeStyle=colors.mute;ctx.lineWidth=1.2;ctx.beginPath();ctx.moveTo(xx,ty+th-9);ctx.lineTo(xx,ty+th-2);ctx.stroke();}
    const near=Math.abs(n-pos)<.5;
    ctx.strokeStyle=near&&has?col:colors.mute;ctx.lineWidth=near?3:2;ctx.beginPath();ctx.moveTo(x,ty+th-17);ctx.lineTo(x,ty+th-2);ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle=colors.line;ctx.lineWidth=1.5;ctx.beginPath();ctx.roundRect(s,ty,e-s,th,th/2);ctx.stroke();
  // note names under the strip; the one at the centre is emphasised
  ctx.textAlign='center';
  for(let n=first;n<=last;n++){
    const x=mid+(n-pos)*per;if(x<s+8||x>e-8)continue;
    const near=Math.abs(n-pos)<.5,fade=Math.max(0,1-Math.abs(x-mid)/(per*3.6));
    ctx.globalAlpha=(has?1:.5)*(near?1:.35+.65*fade);
    ctx.font=`${near?800:600} ${near?18:14}px ${mono}`;ctx.fillStyle=near&&has?col:colors.mute;
    ctx.fillText(noteName(n),x,h-6);
  }
  ctx.globalAlpha=1;
  drawTargetMarks(ctx,mid,ty,th);
  // fixed needle in the middle; the strip slides under it
  if(has){ctx.shadowColor=col;ctx.shadowBlur=12;ctx.fillStyle=col;ctx.beginPath();ctx.roundRect(mid-4,ty-6,8,th+12,4);ctx.fill();ctx.shadowBlur=0;
    ctx.strokeStyle=colors.ink||'#fff';ctx.lineWidth=2;ctx.beginPath();ctx.roundRect(mid-4,ty-6,8,th+12,4);ctx.stroke();}
}
/* target marks: a ▼ above and a ▲ below the centre; they change colour and grow as the pitch gets close */
function drawTargetMarks(ctx,mid,ty,th){
  const has=tuning.note!==null,ab=has?Math.abs(tuning.cents):99,inTune=has&&(tuning.locked||ab<=5);
  const near=has?Math.max(0,Math.min(1,1-ab/30)):0;
  const col=!has?colors.mute:inTune?colors.hit:tuning.cents<0?colors.flat:colors.sharp;
  const k=inTune?1.55:1+.3*near,w=8*k,hgt=10*k;
  ctx.save();ctx.globalAlpha=has?(inTune?1:.55+.45*near):.45;ctx.fillStyle=col;
  if(inTune){ctx.shadowColor=colors.hit;ctx.shadowBlur=14;}
  ctx.beginPath();ctx.moveTo(mid-w,ty-9-hgt);ctx.lineTo(mid+w,ty-9-hgt);ctx.lineTo(mid,ty-9);ctx.closePath();ctx.fill();            // ▼ above
  ctx.beginPath();ctx.moveTo(mid-w,ty+th+9+hgt);ctx.lineTo(mid+w,ty+th+9+hgt);ctx.lineTo(mid,ty+th+9);ctx.closePath();ctx.fill();    // ▲ below
  ctx.restore();
}
let meterMk=1;
function drawMeter(){
  const canvas=$('#meter');if(canvas.closest('[hidden]'))return;
  // bar meter is drawn slimmer than the stream meter: its canvas is 90/112 as tall
  const mk=meterStyle==='stream'?1:90/112;if(mk!==meterMk){meterMk=mk;document.documentElement.style.setProperty('--mk',String(mk));requestAnimationFrame(resizePitchPlot);}
  let r=Math.min(devicePixelRatio||1,2),w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
  if(canvas.width!==Math.round(w*r)||canvas.height!==Math.round(h*r)){canvas.width=Math.round(w*r);canvas.height=Math.round(h*r);}
  const ctx=canvas.getContext('2d');ctx.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);ctx.clearRect(0,0,w,h);
  const H=meterStyle==='stream'?112:90,k=h/H;ctx.scale(k,k);w=w/k;h=H;
  const pad=12,s=pad,e=w-pad,mid=(s+e)/2,R=meterRange,X=c=>s+(Math.max(-R,Math.min(R,c))+R)/(2*R)*(e-s);
  const ty=meterStyle==='stream'?34:28,th=meterStyle==='stream'?26:17,mono='"Hiragino Sans","Yu Gothic UI","Noto Sans JP",system-ui,sans-serif';
  if(meterStyle==='stream'){drawStream(ctx,w,h,s,e,mid,mono);return;}
  // direction words: where "low" and "high" are
  ctx.font=`700 14px ${mono}`;ctx.textBaseline='alphabetic';
  ctx.textAlign='left';ctx.fillStyle=colors.flat;ctx.fillText(translate(kids?'ひくい':'♭ 低い'),s,18);
  ctx.textAlign='right';ctx.fillStyle=colors.sharp;ctx.fillText(translate(kids?'たかい':'高い ♯'),e,18);
  // track: three zones, the in-tune zone (±5 cents) clearly marked
  ctx.save();ctx.beginPath();ctx.roundRect(s,ty,e-s,th,th/2);ctx.clip();
  ctx.fillStyle=colors.flat+'38';ctx.fillRect(s,ty,X(-5)-s,th);
  ctx.fillStyle=colors.sharp+'38';ctx.fillRect(X(5),ty,e-X(5),th);
  ctx.fillStyle=colors.hit+'66';ctx.fillRect(X(-5),ty,X(5)-X(-5),th);
  // fill from the centre to the current pitch, so the size of the gap reads at a glance
  if(tuning.note!==null){const c=Math.max(-50,Math.min(50,tuning.cents)),col=tuning.locked?colors.hit:c<0?colors.flat:colors.sharp;
    ctx.fillStyle=col+'cc';ctx.fillRect(Math.min(mid,X(c)),ty,Math.abs(X(c)-mid),th);}
  ctx.restore();
  ctx.strokeStyle=colors.line;ctx.lineWidth=1.5;ctx.beginPath();ctx.roundRect(s,ty,e-s,th,th/2);ctx.stroke();
  // ticks and numbers under the track
  ctx.lineCap='round';ctx.font=`600 13px ${mono}`;ctx.textAlign='center';
  for(let q=-5;q<=5;q++){if(q===0)continue;const ct=q*R/5,x=X(ct),major=q%5===0;ctx.strokeStyle=ct===0?colors.hit:colors.mute;ctx.lineWidth=major?2.5:1.5;ctx.beginPath();ctx.moveTo(x,ty+th+4);ctx.lineTo(x,ty+th+(major?13:9));ctx.stroke();}
  ctx.fillStyle=colors.mute;
  if(!kids)for(const ct of [-R,-R/2,0,R/2,R]){ctx.textAlign=ct===-R?'left':ct===R?'right':'center';ctx.fillText(ct>0?`+${ct}`:ct<0?`−${-ct}`:'0',X(ct),h-6);}
  drawTargetMarks(ctx,mid,ty,th);
  // needle: a tall bar with a pointer, always above the track
  if(tuning.note!==null){const x=X(tuning.cents),col=tuning.locked?colors.hit:tuning.cents<0?colors.flat:colors.sharp;
    ctx.shadowColor=col;ctx.shadowBlur=12;ctx.fillStyle=col;ctx.beginPath();ctx.roundRect(x-4,ty-6,8,th+12,4);ctx.fill();ctx.shadowBlur=0;
    ctx.strokeStyle=colors.ink||'#fff';ctx.lineWidth=2;ctx.beginPath();ctx.roundRect(x-4,ty-6,8,th+12,4);ctx.stroke();}
}
let lastKbw=null;
function draw(target=null){
  if(target?.recording!==true)target=null;
  drawMeter();
  const canvas=target?.canvas||$('#pitch'),ctx=canvas.getContext('2d'),dark=plotDark();
  const w=target?.w||canvas.clientWidth,h=target?.h||canvas.clientHeight;if(!w||!h)return;
  const ratio=Math.min(devicePixelRatio||1,2);
  if(!target&&(canvas.width!==Math.round(w*ratio)||canvas.height!==Math.round(h*ratio))){canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);}
  ctx.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);ctx.clearRect(0,0,w,h);
  if(target){ctx.fillStyle=dark?'#090c10':'#fafbf7';ctx.fillRect(0,0,w,h);}
  const viewTime=performance.now();
  if(!target){
    if($('#range').value==='auto'&&!followOn)pitchFollower.reset();
    else if($('#range').value==='auto')viewCenter=pitchFollower.update(viewCenter,displayMidi,(viewTime-lastViewTime)/1000,Number($('#pitch-span').value),$('#follow-mode').value);
    else{viewCenter=Number($('#range').value)+3.5;pitchFollower.reset();}
    lastViewTime=viewTime;
  }
  const pitchSpan=Number($('#pitch-span').value),keyWidth=target?.keyWidth??Number($('#key-width').value);
  if(!target&&lastKbw!==keyWidth){lastKbw=keyWidth;$('#plot').style.setProperty('--kbw',`${keyWidth}px`);}
  const low=viewCenter-pitchSpan/2,high=viewCenter+pitchSpan/2,left=keyWidth+8,top=16,bottom=h-38,plotW=w-left-10,y=m=>bottom-(m-low)/(high-low)*(bottom-top);
  if(!target)drawPitchKeyboard(low,high,top,bottom,keyWidth);
  const step=(bottom-top)/(high-low);
  if(tuning.note!==null){const a=tuning.note;ctx.fillStyle=(tuning.locked?colors.hit:selectedPitchColors(dark).normal)+'22';ctx.fillRect(left,y(a)-step/2,plotW+2,step);}
  ctx.font='14px sans-serif';ctx.lineWidth=1;
  for(let m=Math.ceil(low);m<=Math.floor(high);m++){const kl=keyScale&&$('#key-lines').checked;ctx.globalAlpha=kl&&!keyScale.has(keyPc(m))?.4:1;ctx.lineWidth=kl&&keyScale.has(keyPc(m))?(keyPc(m)===keyTonic?2.2:1.6):1;ctx.strokeStyle=writtenMidi(m)%12===0?(dark?'#4d6760':'#bdcabe'):(dark?'#22302c':'#e6e9df');if(skin()==='studio'&&dark)ctx.strokeStyle=writtenMidi(m)%12===0?colors.gridC:colors.grid;if(kl&&keyScale.has(keyPc(m)))ctx.strokeStyle=keyPc(m)===keyTonic?(selectedPitchColors(dark).match):(dark?'#4f8774':'#7fa793');ctx.beginPath();ctx.moveTo(left,y(m));ctx.lineTo(w-8,y(m));ctx.stroke();}ctx.globalAlpha=1;ctx.lineWidth=1;
  if($('#hit-band').checked){
    // every note gets a +-5 cent "hit zone" and small +-10 / +-25 cent ticks, so how far off you are can be read from the graph
    const tw=Math.max(3,step*.1);
    for(let m=Math.ceil(low-.5);m<=Math.floor(high+.5);m++){
      const c=y(m);ctx.fillStyle=colors.hit+(tuning.note===m?'3a':'18');ctx.fillRect(left,c-tw/2,plotW+2,tw);
      if(step>=26){ctx.strokeStyle=dark?'#7f98a0':'#7d8f87';ctx.lineWidth=1;ctx.beginPath();
        for(const ct of [-25,-10,10,25]){const yy=y(m+ct/100),len=Math.abs(ct)===25?9:5;ctx.moveTo(left,yy);ctx.lineTo(left+len,yy);ctx.moveTo(w-8,yy);ctx.lineTo(w-8-len,yy);}
        ctx.stroke();}
    }
  }
  const seconds=zoomedSpan(Number($('#time-span').value),plotZoom),now=performance.now()/1000,from=now-seconds,x=t=>left+(t-from)/seconds*plotW;
  ctx.save();ctx.beginPath();ctx.rect(left,top,plotW,bottom-top);ctx.clip();
  ctx.lineCap='round';ctx.lineJoin='round';let prev=null;const segments=[],pc=selectedPitchColors(dark);
  for(const p of history){
    if(p.time<from||p.midi===null){prev=null;continue;}
    if(prev&&Math.abs(p.midi-prev.midi)<=3)segments.push([x(prev.time),y(prev.midi),x(p.time),y(p.midi),p.inTune,!!keyScale&&$('#key-outside').checked&&!keyScale.has(keyPc(p.midi)),p.midi]);
    prev=p;
  }
  // outline first, colour second: a continuous line instead of beads
  // chord drone: mark the chord tones (R, 3, 5 …) so the singer can see which one they are on
  if(drone?.on&&drone.intervals.length>1){const r=drone.root,ints=drone.intervals,cc=dark?'#ffd166':'#c27c0e';
    ctx.save();ctx.font='700 12px sans-serif';ctx.textAlign='right';ctx.textBaseline='middle';
    for(let m=Math.ceil(low);m<=Math.floor(high);m++){const iv=((m-r)%12+12)%12;if(!ints.includes(iv))continue;
      const yy=y(m),on=tuning.note===m;ctx.globalAlpha=on?.95:.6;ctx.strokeStyle=cc;ctx.lineWidth=iv===0?3:2;ctx.setLineDash(iv===0?[]:[8,5]);
      ctx.beginPath();ctx.moveTo(left,yy);ctx.lineTo(w-34,yy);ctx.stroke();ctx.setLineDash([]);
      ctx.globalAlpha=1;ctx.fillStyle=cc;ctx.fillText(DEGREE[iv]||'',w-12,yy);}
    ctx.restore();}
  const sk=SKIN_PLOT[skin()],skinLine=sk.dark===dark&&$('#pitch-color').value==='standard';
  const rainbowHue=m=>`hsl(${(((Math.round(m)%12)+12)%12)*30} 88% ${dark?62:55}%)`;
  for(const pass of [0,1])for(const [x1,y1,x2,y2,matched,outside,mm] of segments){
    const lw={thin:.45,normal:.65,thick:1}[$('#line-width').value]||.65,width=Math.max(1.4,(matched?5:2.5)*lw);ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);
    if(pass===0){ctx.strokeStyle=skinLine&&sk.outline?sk.outline:dark?'#e6f0eb':'#16302c';ctx.lineWidth=width+Math.max(1,2*lw);}
    else{ctx.strokeStyle=outside?(dark?'#d6a2ff':'#8a3fc7'):skinLine&&sk.rainbow?rainbowHue(mm):matched?pc.match:pc.normal;ctx.lineWidth=skinLine&&sk.rainbow&&matched?width*1.3:width;
      if(skinLine&&sk.glow){ctx.shadowColor=ctx.strokeStyle;ctx.shadowBlur=matched?14:8;}}
    ctx.stroke();ctx.shadowBlur=0;
  }
  // rainbow skin: a star where the voice sits right on the note
  if(skinLine&&sk.rainbow&&tuning.locked&&segments.length){const [,,sx,sy]=segments[segments.length-1],r=9;
    ctx.beginPath();for(let i=0;i<10;i++){const a=-Math.PI/2+i*Math.PI/5,rr=i%2?r*.45:r;ctx.lineTo(sx+rr*Math.cos(a),sy+rr*Math.sin(a));}ctx.closePath();
    ctx.fillStyle='#ffd23f';ctx.strokeStyle='#e0a400';ctx.lineWidth=1.5;ctx.fill();ctx.stroke();}
  ctx.restore();
  ctx.fillStyle=dark?'#c3d3cc':'#6d756a';ctx.fillText(translate(`← 過去${Math.round(seconds*10)/10}秒`),left,h-12);
  if(!target){sessionRecorder?.paint({render:draw});return;}
  if($('#show-tuner').checked)drawTunerMeter(ctx,{left,width:plotW,tuning,noteName,dark,translate,compact:true});
  sessionRecorder?.paint({keyAppearance:n=>keyAppearance(writtenMidi(n),keyboardColors,blackKeyStyle),canvas,w,h,dark,low,high,top,bottom,keyWidth,tuning,noteName,showTuner:$('#show-tuner').checked,phase:null});
}

/* ---------- tuning system (equal / just / Pythagorean) ---------- */
let temperament=['equal','just','pythagorean'].includes(get('vtm-temperament'))?get('vtm-temperament'):'equal';
let temperRoot=(get('vtm-temper-root')==='auto'||/^(\d|1[01])$/.test(get('vtm-temper-root')||''))?get('vtm-temper-root'):'auto';
const temperRootPc=()=>temperRoot!=='auto'?Number(temperRoot):(activeKey()?.tonic??0);
const temperOffset=m=>temperament==='equal'?0:offsetCents(temperament,temperRootPc(),m);
function offsetLabel(){
  const base=translate(`基準 A4 = ${tunerReference} Hz（実音）`);
  return temperament==='equal'?base:`${base} · ${translate(temperament==='just'?'純正律':'ピタゴラス音律')} ${TONIC_NAMES[temperRootPc()]}`;
}
$('#temperament').value=temperament;$('#temper-root').value=temperRoot;$('#temper-root-wrap').hidden=temperament==='equal';
for(const id of ['temperament','temper-root'])$('#'+id).addEventListener('change',()=>{
  temperament=$('#temperament').value;temperRoot=$('#temper-root').value;put('vtm-temperament',temperament);put('vtm-temper-root',temperRoot);
  $('#temper-root-wrap').hidden=temperament==='equal';setText($('#offset'),offsetLabel());});

/* ---------- practice tools: drone, metronome, range ---------- */
{
  const restore=(id,key,ok)=>{const v=get(key);if(v!==null&&ok(v))$(id).value=v;};
  restore('#drone-note','vtm-drone-note',v=>/^(\d|1[01])$/.test(v));restore('#drone-octave','vtm-drone-octave',v=>['2','3','4','5'].includes(v));
  restore('#drone-volume','vtm-drone-volume',v=>Number(v)>=5&&Number(v)<=100);$('#drone-fifth').checked=get('vtm-drone-fifth')==='true';
  {const v=get('vtm-drone-chord');$('#drone-chord').value=CHORDS[v]?v:($('#drone-fifth').checked?'fifth':'single');}
  restore('#beats','vtm-beats',v=>['2','3','4','5','6'].includes(v));restore('#metro-volume','vtm-metro-volume',v=>Number(v)>=5&&Number(v)<=100);
}
const droneChordName=()=>noteName(Number($('#drone-note').value)+60).replace(/-?\d+$/,'')+CHORD_SUFFIX[$('#drone-chord').value];
var drone=createDrone({ensureAudio,getOutput:()=>playbackBus,getReference:()=>tunerReference});
const droneParams=()=>({note:12*(Number($('#drone-octave').value)+1)+Number($('#drone-note').value),intervals:CHORDS[$('#drone-chord').value]||[0],volume:Number($('#drone-volume').value)/100});
function droneButton(){const on=drone.on;$('#drone-toggle').setAttribute('aria-pressed',String(on));const ch=$('#drone-chord').value!=='single';$('#drone-toggle').textContent=ch?(getLanguage()==='en'?(on?`Stop ${droneChordName()}`:`Play ${droneChordName()}`):(on?`${droneChordName()} を止める`:`${droneChordName()} を鳴らす`)):translate(on?'ドローンを止める':'ドローンを鳴らす');draw();}
$('#drone-toggle').onclick=async()=>{
  try{if(drone.on){drone.stop(audio);}else{await drone.update(droneParams());await drone.start();}}catch{message('音を再生できませんでした。もう一度お試しください。');}
  droneButton();};
for(const id of ['drone-note','drone-octave','drone-chord','drone-volume'])$('#'+id).addEventListener(id==='drone-volume'?'input':'change',()=>{
  put('vtm-drone-note',$('#drone-note').value);put('vtm-drone-octave',$('#drone-octave').value);put('vtm-drone-chord',$('#drone-chord').value);put('vtm-drone-volume',$('#drone-volume').value);
  drone.update(droneParams());droneButton();});
$('#drone-from-key').onclick=()=>{const k=parseKey($('#key-select').value)||keyState.key;if(!k)return;$('#drone-note').value=String(((concertMidi(k.tonic)%12)+12)%12);$('#drone-note').dispatchEvent(new Event('change'));};

const bpmDots=()=>{const host=$('#beat-dots');host.replaceChildren(...Array.from({length:Number($('#beats').value)},(_,i)=>{const d=document.createElement('span');d.className=i===0?'dot accent':'dot';return d;}));};
const metro=createMetronome({ensureAudio,getOutput:()=>playbackBus,onBeat:i=>{[...$('#beat-dots').children].forEach((d,n)=>d.classList.toggle('on',n===i));}});
const tapTempo=createTapTempo();
function setBpm(v,save=true){const b=Math.max(30,Math.min(240,Math.round(v)));$('#bpm-value').textContent=String(b);$('#bpm-slider').value=String(b);metro.set({tempo:b});if(save)put('vtm-bpm',String(b));}
{const b=Number(get('vtm-bpm'));setBpm(Number.isFinite(b)&&b>=30&&b<=240?b:90,false);}
metro.set({count:Number($('#beats').value),vol:Number($('#metro-volume').value)/100});bpmDots();
$('#bpm-down').onclick=()=>setBpm(Number($('#bpm-value').textContent)-1);$('#bpm-up').onclick=()=>setBpm(Number($('#bpm-value').textContent)+1);
$('#bpm-slider').oninput=()=>setBpm(Number($('#bpm-slider').value));
$('#bpm-tap').onclick=()=>{const t=tapTempo(performance.now());if(t)setBpm(t);};
$('#beats').onchange=()=>{put('vtm-beats',$('#beats').value);metro.set({count:Number($('#beats').value)});bpmDots();};
$('#metro-volume').oninput=()=>{put('vtm-metro-volume',$('#metro-volume').value);metro.set({vol:Number($('#metro-volume').value)/100});};
$('#metro-toggle').onclick=async()=>{
  try{if(metro.running)metro.stop();else await metro.start();}catch{message('音を再生できませんでした。もう一度お試しください。');}
  const on=metro.running;$('#metro-toggle').setAttribute('aria-pressed',String(on));setLocalizedText($('#metro-toggle'),on?'メトロノームを止める':'メトロノームを鳴らす');};

const rangeTracker=createRangeTracker();
{const l=Number(get('vtm-range-low')),h=Number(get('vtm-range-high'));if(get('vtm-range-low')!==null&&Number.isFinite(l)&&Number.isFinite(h))rangeTracker.load(l,h);}
function renderRange(){
  const el=$('#range-result'),l=rangeTracker.low,h=rangeTracker.high;
  if(l===null){setLocalizedText(el,rangeTracker.measuring?'測定中… 声を出してください':'まだ測定していません');return;}
  el.textContent=`${translate('最低')} ${noteName(l)} ～ ${translate('最高')} ${noteName(h)}（${translate('約')}${((h-l)/12).toFixed(1)} ${translate('オクターブ')}）${rangeTracker.measuring?' …':''}`;
}
function finishRange(){
  rangeTracker.stop();$('#range-toggle').setAttribute('aria-pressed','false');setLocalizedText($('#range-toggle'),'測定を始める');
  if(rangeTracker.low!==null){put('vtm-range-low',String(rangeTracker.low));put('vtm-range-high',String(rangeTracker.high));}renderRange();}
$('#range-toggle').onclick=async()=>{
  if(rangeTracker.measuring){finishRange();return;}
  if(!stream&&!await startMic())return;
  const keep=[rangeTracker.low,rangeTracker.high];rangeTracker.start();
  $('#range-toggle').setAttribute('aria-pressed','true');setLocalizedText($('#range-toggle'),'測定を終える');renderRange();void keep;};
$('#range-reset').onclick=()=>{if(rangeTracker.measuring)finishRange();rangeTracker.load(null,null);put('vtm-range-low','');put('vtm-range-high','');renderRange();};
renderRange();

/* ---------- install / offline ---------- */
if('serviceWorker' in navigator&&/^https?:$/.test(location.protocol)){
  const had=!!navigator.serviceWorker.controller;let reloaded=false;
  navigator.serviceWorker.addEventListener('controllerchange',()=>{if(had&&!reloaded){reloaded=true;location.reload();}});   // a new version took over: reload once so it is used right away
  addEventListener('load',()=>{navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).then(r=>{r.update?.();}).catch(()=>{});});
  fetch('./sw.js',{cache:'no-store'}).then(r=>r.text()).then(x=>{const m=x.match(/voice-tuner-(v\d+)/);if(m)$('#build-id').textContent='ビルド '+m[1];}).catch(()=>{});
}
let installPrompt=null;
addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e;$('#install-app').hidden=false;});
addEventListener('appinstalled',()=>{$('#install-app').hidden=true;installPrompt=null;});
$('#install-app').onclick=async()=>{if(!installPrompt)return;installPrompt.prompt();try{await installPrompt.userChoice;}catch{}installPrompt=null;$('#install-app').hidden=true;};

/* ---------- chord mode (experimental): which notes are sounding together ---------- */
let polyOn=get('vtm-poly')==='true',polyAnalyser=null,polyDb=null,lastPoly=0;const polyCounts=new Map();let polyShown=new Set();
function polyRender(){
  const row=$('#poly-row');row.hidden=!polyOn;if(!polyOn)return;
  const mids=[...polyShown].sort((a,b)=>a-b),chord=mids.length>=3?chordName(mids.map(m=>writtenMidi(m))):null;
  const chips=$('#poly-chips');chips.replaceChildren(...(mids.length?mids.map(m=>{const e=document.createElement('span');e.className='poly-chip';e.textContent=noteNameFull(m);return e;}):[(()=>{const e=document.createElement('span');e.className='poly-chip empty';e.textContent='—';return e;})()]));
  $('#poly-chord').textContent=chord||'';ringRender();if(mids.length)staffUpdate(mids);
}
function polyUpdate(now){
  if(!polyOn||!polyAnalyser||now-lastPoly<120)return;lastPoly=now;
  polyAnalyser.getFloatFrequencyData(polyDb);
  const shift=12*Math.log2(tunerReference/440),res=detectNotes(polyDb,audio.sampleRate,polyAnalyser.fftSize,{maxNotes:3});
  const present=new Set(res.map(r=>Math.round(r.midi-shift)));
  {const top=res.slice().sort((a,b)=>b.score-a.score)[0];if(top){const m=Math.round(top.midi-shift),cents=(top.midi-shift-m)*100;ringCents=ringMain===m?ringCents*.6+cents*.4:cents;ringMain=m;}else ringMain=null;ringRender();}
  for(const m of present)polyCounts.set(m,(polyCounts.get(m)||0)*.55+1);
  for(const [m,c] of [...polyCounts]){if(!present.has(m)){const v=c*.55;if(v<.3)polyCounts.delete(m);else polyCounts.set(m,v);}}
  const next=new Set([...polyCounts].filter(([m,c])=>c>=1.45||(polyShown.has(m)&&c>=.5)).map(([m])=>m));   // hysteresis: slow to appear, slow to vanish
  if([...next].sort().join()!==[...polyShown].sort().join()){polyShown=next;polyRender();}
}

/* 12-note ring (like a hardware vocal trainer): lit segments = notes sounding, ♭/♯ arrows = how the main note sits */
const RING_NS='http://www.w3.org/2000/svg';let ringMain=null,ringCents=0;
function ringBuild(){
  const svg=$('#poly-ring');svg.replaceChildren();
  const pt=(r,a)=>[(r*Math.sin(a)).toFixed(2),(-r*Math.cos(a)).toFixed(2)];
  for(let pc=0;pc<12;pc++){
    const a0=(pc*30-15+2)*Math.PI/180,a1=(pc*30+15-2)*Math.PI/180,ri=50,ro=96;
    const p=document.createElementNS(RING_NS,'path');
    const [x0,y0]=pt(ro,a0),[x1,y1]=pt(ro,a1),[x2,y2]=pt(ri,a1),[x3,y3]=pt(ri,a0);
    p.setAttribute('d',`M${x0} ${y0}A${ro} ${ro} 0 0 1 ${x1} ${y1}L${x2} ${y2}A${ri} ${ri} 0 0 0 ${x3} ${y3}Z`);p.setAttribute('class','ring-seg');p.dataset.pc=pc;svg.append(p);
    const t=document.createElementNS(RING_NS,'text');const [tx,ty]=pt(74,pc*30*Math.PI/180);t.setAttribute('x',tx);t.setAttribute('y',ty);t.setAttribute('class','ring-label');t.dataset.pc=pc;t.textContent=noteName(concertMidi(60+pc)).replace(/-?\d+$/,'');svg.append(t);
  }
  const mk=(cls,d)=>{const e=document.createElementNS(RING_NS,'path');e.setAttribute('class',cls);e.setAttribute('d',d);svg.append(e);return e;};
  mk('ring-arrow flat','M-14 -12L-38 0L-14 12Z');mk('ring-arrow sharp','M14 -12L38 0L14 12Z');
  const f=document.createElementNS(RING_NS,'text');f.setAttribute('x','-26');f.setAttribute('y','28');f.setAttribute('class','ring-sub');f.textContent='♭';svg.append(f);
  const sh=document.createElementNS(RING_NS,'text');sh.setAttribute('x','26');sh.setAttribute('y','28');sh.setAttribute('class','ring-sub');sh.textContent='♯';svg.append(sh);
  {const st=$('#poly-strip');st.replaceChildren();for(let pc=0;pc<12;pc++){const c=document.createElement('span');c.className='strip-cell';c.dataset.pc=pc;c.textContent=noteName(concertMidi(60+pc)).replace(/-?\d+$/,'');st.append(c);}}
  const dot=document.createElementNS(RING_NS,'circle');dot.setAttribute('r','7');dot.setAttribute('class','ring-dot');svg.append(dot);
}
function ringRender(){
  const svg=$('#poly-ring');if(!svg.firstChild)return;
  const lit=new Map();let first=true;
  for(const m of [...polyShown].sort((a,b)=>a-b)){const pc=((writtenMidi(m)%12)+12)%12;lit.set(pc,m===ringMain?'main':'other');}
  for(const e of svg.querySelectorAll('.ring-seg'))e.dataset.lit=lit.get(Number(e.dataset.pc))||'';
  for(const e of svg.querySelectorAll('.ring-label'))e.dataset.lit=lit.get(Number(e.dataset.pc))||'';
  for(const e of document.querySelectorAll('#poly-strip .strip-cell'))e.dataset.lit=lit.get(Number(e.dataset.pc))||'';
  const has=ringMain!==null&&polyShown.has(ringMain),c=has?ringCents:0;
  svg.querySelector('.ring-arrow.flat').dataset.on=has&&c<-10?'1':'';svg.querySelector('.ring-arrow.sharp').dataset.on=has&&c>10?'1':'';
  svg.querySelector('.ring-dot').dataset.on=has&&Math.abs(c)<=10?'1':'';
}
function polyReset(){polyCounts.clear();polyShown=new Set();ringMain=null;polyRender();}
function syncPolyUi(){$('#poly-quick').checked=polyOn;$('#poly-top').setAttribute('aria-pressed',polyOn);document.body.dataset.poly=polyOn?'on':'off';if(polyOn&&!$('#poly-ring').firstChild)ringBuild();polyRender();}
{const sel=$('#poly-style');const ok=['compact','strip','chips','ring'];let v=get('vtm-poly-style');if(!ok.includes(v))v='compact';sel.value=v;const apply=()=>{document.body.dataset.polyStyle=sel.value;requestAnimationFrame(()=>{resizePitchPlot();draw();});};document.body.dataset.polyStyle=v;sel.onchange=()=>{put('vtm-poly-style',sel.value);apply();};$('#poly-style-quick').onclick=()=>{sel.value=sel.value==='compact'?'strip':'compact';put('vtm-poly-style',sel.value);apply();};}
$('#poly-top').onclick=()=>{const q=$('#poly-quick');q.checked=!q.checked;q.onchange();};
$('#poly-quick').onchange=()=>{polyOn=$('#poly-quick').checked;put('vtm-poly',String(polyOn));polyReset();syncPolyUi();requestAnimationFrame(()=>{resizePitchPlot();draw();});};
syncPolyUi();

/* ---------- microphone ---------- */
function armAudioResume(){
  const go=()=>{removeEventListener('pointerdown',go,true);removeEventListener('keydown',go,true);audio?.resume().then(()=>{if(stream)message('マイクを使用中です。声は端末内で解析しています。');}).catch(()=>{});};
  addEventListener('pointerdown',go,true);addEventListener('keydown',go,true);
}
const micGate=setupMicGate({retry:(auto=false)=>startMic(auto)});
async function startMic(automatic=false){
  if(stream||micPending)return !!stream;
  if(!navigator.mediaDevices?.getUserMedia){message('マイクに対応したブラウザーで、HTTPSのURLから開いてください。',true);void micGate.fail({name:'Unsupported'},{automatic});return false;}
  micPending=true;micStarting=true;$('#microphone').disabled=true;lockInputSelection();
  try{
    setAudioSession();
    const selected=$('#audio-input').value;
    try{stream=await navigator.mediaDevices.getUserMedia({audio:microphoneConstraints($('#echo-cancellation').checked,selected,$('#input-channel').value!=='mix'),video:false});}
    catch(e1){
      // some phones reject processing options or a stale device id: retry with the plainest request
      if(['NotAllowedError','SecurityError'].includes(e1.name))throw e1;
      if(e1.name==='InvalidStateError'){try{navigator.audioSession.type='auto';}catch{}}
      try{stream=await navigator.mediaDevices.getUserMedia({audio:true});}catch(e2){e2.firstError=e1.name;throw e2;}
    }
    if(document.hidden){stopMic();return false;}
    try{await resumeMicrophoneAudio(ensureAudio,true,automatic?1500:4000);}
    catch(e){if(e.name!=='AudioGestureRequired')throw e;armAudioResume();message('画面を一度タップすると、マイクが動き始めます。',true);}
    source=audio.createMediaStreamSource(stream);analyser=audio.createAnalyser();
    analyser.fftSize=responseConfig($('#pitch-response').value,audio.sampleRate,detectRange().minHz).fftSize;analyser.smoothingTimeConstant=0;
    inGain=audio.createGain();
    {const ch=$('#input-channel').value,got=stream.getAudioTracks()[0]?.getSettings?.().channelCount;
     if(ch!=='mix'&&got!==1){chSplit=audio.createChannelSplitter(2);source.connect(chSplit);chSplit.connect(inGain,Number(ch));}else source.connect(inGain);
     const help=$('#input-channel-help');help.dataset.warn=ch!=='mix'&&got===1?'on':'';
     setLocalizedText(help,ch!=='mix'&&got===1?'この端末・ブラウザーでは、入力が1つにまとめられて届いています。入力1・2を分けられないため、すべての音で測っています。':'弾き語りで、マイクを入力1、ギターを入力2につないだときなどに、片方の音だけで音程を測ります。オーディオインターフェース側で1と2が混ざって送られている場合は、分けられません。');}
    inGain.connect(analyser);source.connect(recordMix);
    polyAnalyser=audio.createAnalyser();polyAnalyser.fftSize=16384;polyAnalyser.smoothingTimeConstant=0;polyDb=new Float32Array(polyAnalyser.frequencyBinCount);inGain.connect(polyAnalyser);applyGain();polyReset();buffer=new Float32Array(analyser.fftSize);
    const track=stream.getAudioTracks()[0];
    track.onmute=()=>message('マイクの音声が一時的に止まりました。通話や他のアプリが使っていないか確認してください。',true);
    track.onended=()=>{stopMic();message('マイク入力が切断されました。接続を確認して入力を選び直してください。',true);void refreshInputs();};
    const settings=track.getSettings(),activeId=settings.deviceId;
    setLocalizedText($('#echo-status'),echoStatus(settings));
    setLocalizedText($('#active-input'),`使用中の入力：${track.label||'ブラウザーから機器名を取得できません'}`);
    history=[];setLocalizedText($('#microphone'),'マイクを停止');$('#microphone').setAttribute('aria-pressed','true');
    message(selected&&activeId&&activeId!==selected?'ブラウザーが別の入力を使用しています。「使用中の入力」を確認してください。':'マイクを使用中です。声は端末内で解析しています。');
    try{wake=await navigator.wakeLock?.request('screen');}catch{}
    setAudioSession();$('#wake-note').hidden=false;setLocalizedText($('#wake-note'),wake?'歌っている間は、画面が暗くなりません。':'この端末では、画面を暗くしない機能が使えません。画面が消えるとマイクが止まるので、端末の自動ロックを長めにしてください。');
    lastAnalysis=0;frame=requestAnimationFrame(tick);void refreshInputs();micGate.hide();return true;
  }catch(e){
    stopMic();
    if(e.name!=='AudioGestureRequired')void micGate.fail(e,{automatic});
    message(e.name==='AudioGestureRequired'?'マイクを使うには「マイクを開始」をタップしてください。':e.name==='NotAllowedError'?'マイクの使用が許可されていません。ブラウザーのサイト設定で許可してから、もう一度お試しください。':['NotFoundError','OverconstrainedError'].includes(e.name)?'選択したマイクを使用できません。一覧を更新して接続を確認するか、端末の標準入力を選んでください。':e.name==='NotReadableError'?`マイクを使用できません。通話・録音・他のブラウザのタブなど、他のアプリがマイクを使っていないか確認してください。（${e.name}）`:`マイクを開始できませんでした。他のアプリの使用状況や接続を確認してください。（${e.name||'Error'}${e.firstError?'/'+e.firstError:''}：${String(e.message||'').slice(0,60)}）`,true);
    return false;
  }finally{micPending=false;micStarting=false;$('#microphone').disabled=false;lockInputSelection();}
}
function stopMic(){
  if(rangeTracker.measuring)finishRange();
  cancelNoise();$('#mic-level').value=0;setLocalizedText($('#mic-level-status'),'マイク停止中');sessionRecorder?.stop();
  cancelAnimationFrame(frame);source?.disconnect();inGain?.disconnect();inGain=null;chSplit?.disconnect();chSplit=null;analyser?.disconnect();
  if(stream)for(const t of stream.getTracks()){t.onended=null;t.stop();}
  try{polyAnalyser?.disconnect();}catch{}polyAnalyser=null;polyReset();
  stream=source=analyser=null;try{wake?.release();}catch{}wake=null;$('#wake-note').hidden=true;setAudioSession();
  setLocalizedText($('#microphone'),'マイクを開始');$('#microphone').setAttribute('aria-pressed','false');
  setLocalizedText($('#active-input'),'使用中の入力：停止中');setLocalizedText($('#echo-status'),'マイク開始後に適用状態を表示します。');
  lockInputSelection();lastHeard=0;resetReadout();draw();
}
let userStopped=false;
const slotSync=()=>{const p=!$('#promo').hidden;$('#ad-slot').hidden=!(ads||p);$('.ad-box').hidden=p||!ads;};
const promo=setupPromo({root:$('#promo'),onChange:slotSync});
$('#promo-sheet').hidden=!amazonActive();   // the Amazon associate notice, only needed once Amazon items are on
$('#microphone').onclick=()=>{if(stream){userStopped=true;stopMic();message('マイクを停止しました。');}else{userStopped=false;void startMic();}};
// mirror of the main mic button inside 設定 → マイク・音 (the main one is hidden in simple view / scrolled away)
{const src=$('#microphone'),dst=$('#mic-settings');const sync=()=>{dst.textContent=src.textContent;dst.setAttribute('aria-pressed',src.getAttribute('aria-pressed')||'false');dst.disabled=src.disabled;};
 dst.onclick=()=>src.onclick();new MutationObserver(sync).observe(src,{attributes:true,childList:true,characterData:true,subtree:true});sync();}
// ギター・ベースは5弦ベースのB0（31 Hz）まで、声と管楽器は C2 から。上は C7 付近まで
const detectRange=()=>getInstrument()==='guitar'?{minHz:29,maxHz:2100}:{minHz:60,maxHz:2100};
function tick(now){
  if(!stream)return;
  polyUpdate(now);
  const rc=responseConfig($('#pitch-response').value,audio.sampleRate,detectRange().minHz);
  if(now-lastAnalysis>=rc.interval){
    lastAnalysis=now;analyser.getFloatTimeDomainData(buffer);
    const reduced=new Float32Array(buffer.length/2);for(let i=0;i<reduced.length;i++)reduced[i]=(buffer[2*i]+buffer[2*i+1])/2;
    const floor=$('#noise-gate').checked?noiseFloor:0,threshold=Math.max(sensitivityThreshold($('#mic-sensitivity').value),floor),level=signalLevel(reduced);
    if(noiseSamples)noiseSamples.push(level.rms);
    $('#mic-level').value=inputMeterLevel(level.rms);
    const hz=detectPitch(reduced,audio.sampleRate/2,threshold,detectRange()),raw=hz?frequencyToMidi(hz*(440/tunerReference)):null;
    setLocalizedText($('#mic-level-status'),inputStatus(level,threshold,hz,floor));
    displayMidi=smoothPitch(displayMidi,raw,rc.weight);
    const tunedMidi=Number.isFinite(displayMidi)?displayMidi-temperOffset(displayMidi)/100:displayMidi;
    tuning=updateTuning(tuning,tunedMidi,now);
    if(polyOn&&document.body.dataset.polyStyle==='ring')history=[];   // the single-note trace is meaningless for chords; the lit keys show the notes instead
    else{history.push({time:now/1000,midi:tunedMidi,inTune:tuning.locked});history=history.filter(p=>p.time>now/1000-32);}
    updateReadout(hz,now);keyAssistTick(now);if(rangeTracker.measuring&&rangeTracker.update(hz?displayMidi:null,now))renderRange();
  }
  draw();frame=requestAnimationFrame(tick);
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&$('#auto-mic').checked&&!userStopped&&!stream&&!micPending)void startMic(true);if(!document.hidden&&audio&&audio.state!=='running'&&(drone.on||metro.running))audio.resume().catch(()=>{});if(document.hidden){heldKeyboard.stopAll();if(stream){stopMic();message('画面を離れたためマイクを停止しました。');}}});

/* ---------- recording, playback overlay ---------- */
sessionRecorder=createSessionRecorder({startMic,getAudio:()=>recordMix.stream,redraw:draw});
{
  const plot=$('#plot'),replay=document.createElement('div');replay.className='tuner-replay';replay.hidden=true;replay.dataset.i18nSkip='';
  const label=document.createElement('span'),close=document.createElement('button'),video=document.createElement('video');
  close.type='button';video.controls=true;video.playsInline=true;video.preload='metadata';replay.append(label,close,video);plot.append(replay);
  const localize=()=>{label.textContent=getLanguage()==='en'?'Recording playback':'録画を再生中';close.textContent=getLanguage()==='en'?'Back to pitch graph':'音程グラフに戻る';};localize();
  const stop=()=>{video.pause();video.removeAttribute('src');video.load();replay.hidden=true;};
  close.onclick=stop;document.addEventListener('vtm-stop-playback',stop);document.addEventListener('vtm-language-change',localize);
  document.addEventListener('vtm-remove-recording',e=>{if(video.src===e.detail)stop();});
  document.addEventListener('vtm-play-recording',async e=>{
    document.querySelectorAll('#session-takes video').forEach(v=>v.pause());
    try{if(!replay.hidden&&video.src===e.detail.src){if(video.paused)await video.play();else video.pause();return;}
      video.src=e.detail.src;replay.hidden=false;plot.scrollIntoView({block:'start',behavior:'instant'});await video.play();}catch{video.controls=true;}
  });
}

/* ---------- settings dialog ---------- */
{
  const dialog=$('#app-settings');
  const open=(page='sound')=>{heldKeyboard.stopAll();for(const b of dialog.querySelectorAll('[data-settings]'))b.setAttribute('aria-pressed',String(b.dataset.settings===page));for(const p of dialog.querySelectorAll('.settings-page'))p.hidden=p.id!=='settings-'+page;if(!dialog.open)dialog.show();document.body.classList.add('settings-open');dialog.scrollTop=0;setTimeout(()=>{resizePitchPlot();draw();},60);};
  $('#open-settings').onclick=()=>{if(dialog.open)dialog.close();else open('sound');};
  for(const b of dialog.querySelectorAll('[data-settings]'))b.onclick=()=>open(b.dataset.settings);
  $('#settings-close').onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>{heldKeyboard.stopAll();document.body.classList.remove('settings-open');setTimeout(()=>{resizePitchPlot();draw();},60);});
  dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();}});
}

setupViewportFix();
setupGuide({openSettings:()=>$('#open-settings').click()});

/* ---------- start ---------- */
new ResizeObserver(()=>draw()).observe($('#pitch'));
window.addEventListener('resize',resizePitchPlot);
document.addEventListener('vtm-language-change',()=>{if($('#poly-ring').firstChild)ringBuild();syncPitchHold();syncInstrument();document.title=getLanguage()==='en'?'Now Pitch Graph Tuner':'Now Pitch Graph Tuner';draw();});
syncPitchHold();syncInstrument();applyPlotAppearance();
initLanguage();
setLocalizedText($('#offset'),`基準 A4 = ${tunerReference} Hz（実音）`);
resizePitchPlot();

/* ---------- phone / tablet comfort ---------- */
// iOS Safari would zoom the whole page on a pinch; on the graph the pinch is ours
for(const el of [$('#plot'),$('.keyboard-drawer')])el?.addEventListener('gesturestart',e=>e.preventDefault());
// keep the sticky mic button just above the ad banner
{const ad=$('#ad-slot'),set=()=>document.documentElement.style.setProperty('--ad-h',ad.hidden?'env(safe-area-inset-bottom,0px)':`${ad.offsetHeight}px`);
 new ResizeObserver(set).observe(ad);new MutationObserver(set).observe(ad,{attributes:true,attributeFilter:['hidden']});set();}
if(/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1))$('#ios-audio-hint').hidden=false;

/* auto start: mic on by default when the page opens */
if($('#auto-mic').checked)setTimeout(()=>{if(!stream&&!micPending&&!document.hidden)void startMic(true);},300);

/* simple mode: show the recorder status line only once it says something new (recording, done, error) */
{const st=$('#session-status');let base=st.textContent;
 new MutationObserver(()=>{st.dataset.custom=st.textContent!==base?'1':'';}).observe(st,{childList:true,characterData:true,subtree:true});
 document.addEventListener('vtm-language-change',()=>setTimeout(()=>{base=st.textContent;st.dataset.custom='';},0));}
uiReady=true;staffUpdateNow();
