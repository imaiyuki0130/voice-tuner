import {preparePiano,startSamplePiano} from './piano-samples.js';
export const instruments={
  piano:{label:'ピアノ',partials:[1,.6,.3,.17,.1,.06,.025],attack:.008,decay:.8,hold:.24,release:.09},
  sine:{label:'サイン波',partials:[1],attack:.015,decay:.08,hold:1,release:.04},
  guitar:{label:'アコースティックギター',partials:[1,.5,.28,.08,.2,.05,.07,.025],attack:.006,decay:.45,hold:.18,release:.07},
  flute:{label:'フルート',partials:[1,.18,.07,.025],attack:.07,decay:.15,hold:.85,release:.09},
  violin:{label:'バイオリン',partials:[1,.65,.5,.35,.28,.21,.16,.12,.09,.07],attack:.11,decay:.2,hold:.8,release:.1},
  xylophone:{label:'木琴',partials:[1,.04,.02,.5,.01,.02,.01,.03,.01,.18],attack:.003,decay:.32,hold:.12,release:.055},
  bell:{label:'ベル',partials:[1,.03,.65,.02,.36,.01,.18,.01,.08],attack:.004,decay:1.6,hold:.18,release:.16},
  loud:{label:'スマホ向け（大きめ・響く音）',partials:[1,0,.333,0,.2,0,.143,0,.111,0,.091,0,.077,0,.067],attack:.012,decay:.04,hold:1,release:.06},
  organ:{label:'オルガン',partials:[1,.65,.35,.45,.08,.12,.03,.2],attack:.025,decay:.05,hold:1,release:.08}
};
export function startKeyboardVoice(audio,output,midi,instrument='piano',{natural=false,onEnded=()=>{}}={}){
  const preset=instruments[instrument]||instruments.piano,when=audio.currentTime;
  const osc=audio.createOscillator(),gain=audio.createGain();
  const frequency=440*2**((midi-69)/12),real=new Float32Array(preset.partials.length+1),imag=new Float32Array(real.length);
  preset.partials.forEach((v,i)=>{if(frequency*(i+1)<audio.sampleRate/2)imag[i+1]=v;});
  osc.setPeriodicWave(audio.createPeriodicWave(real,imag));osc.frequency.value=frequency;
  osc.connect(gain);gain.connect(output);const peak=.12;
  gain.gain.setValueAtTime(0,when);gain.gain.linearRampToValueAtTime(peak,when+preset.attack);
  gain.gain.exponentialRampToValueAtTime(peak*preset.hold,when+preset.attack+preset.decay);
  const tail=natural?({piano:8,guitar:5,xylophone:2,bell:8}[instrument]||0):0;
  if(tail)gain.gain.exponentialRampToValueAtTime(.00001,when+preset.attack+preset.decay+tail);
  osc.onended=()=>{osc.disconnect();gain.disconnect();onEnded();};osc.start(when);if(tail)osc.stop(when+preset.attack+preset.decay+tail+.02);
  let stopped=false;
  return {stop(){if(stopped)return;stopped=true;const t=audio.currentTime,elapsed=t-when;
    const level=tail&&elapsed>preset.attack+preset.decay?peak*preset.hold*(.00001/(peak*preset.hold))**Math.min(1,(elapsed-preset.attack-preset.decay)/tail):elapsed<preset.attack?peak*Math.max(0,elapsed)/preset.attack:elapsed<preset.attack+preset.decay?peak*preset.hold**((elapsed-preset.attack)/preset.decay):peak*preset.hold;
    gain.gain.cancelScheduledValues(t);gain.gain.setValueAtTime(level,t);gain.gain.linearRampToValueAtTime(0,t+preset.release);osc.stop(t+preset.release+.01);
  }};
}
// Each press owns a token: releasing before audio permission/resume resolves cannot start a stuck note.
export function createHeldKeyboard({ensureAudio,getOutput,getInstrument,canPlay,onError,getLatch=()=>false,getReference=()=>440}){
  const held=new Map(),latchId=Symbol('vertical-latch');
  function release(id){const entry=held.get(id);if(!entry)return;held.delete(id);entry.voice?.stop();if(![...held.values()].some(v=>v.button===entry.button)){entry.button.classList.remove('playing');entry.button.setAttribute('aria-pressed','false');}}
  function stopAll(){for(const id of [...held.keys()])release(id);}
  async function press(id,button,midi){midi+=12*Math.log2(getReference()/440);if(held.has(id)||!canPlay())return;if(held.size>=24)release(held.keys().next().value);const entry={button,voice:null};held.set(id,entry);button.classList.add('playing');button.setAttribute('aria-pressed','true');try{const audio=await ensureAudio();if(held.get(id)!==entry)return;if(!canPlay()||!button.isConnected){release(id);return;}const instrument=getInstrument();let sample;if(instrument==='piano'){button.setAttribute('aria-busy','true');try{sample=await preparePiano(audio,midi);}finally{button.removeAttribute('aria-busy');}}if(held.get(id)!==entry)return;if(!canPlay()||!button.isConnected||getInstrument()!==instrument){release(id);return;}const options={natural:id===latchId,onEnded:()=>{if(held.get(id)===entry)release(id);}};entry.voice=sample?startSamplePiano(audio,getOutput(),midi,sample,options):startKeyboardVoice(audio,getOutput(),midi,instrument,options);}catch{release(id);onError();}}
  function releaseButton(button){for(const [id,entry]of held)if(entry.button===button)release(id);}
  function bind(button,midi,{scrollable=false,latch=false}={}){let keyboardClickUntil=0;const start=id=>{if(latch&&getLatch()){const same=held.get(latchId)?.button===button;release(latchId);if(!same)void press(latchId,button,midi);}else void press(id,button,midi);};button.setAttribute('aria-pressed','false');
    button.onpointerdown=e=>{if(e.button!==0)return;if(!scrollable||e.pointerType!=='touch')e.preventDefault();try{button.setPointerCapture(e.pointerId);}catch{}start(`pointer:${e.pointerId}`);};
    button.onpointerup=button.onpointercancel=button.onlostpointercapture=e=>release(`pointer:${e.pointerId}`);
    button.onkeydown=e=>{if(![' ','Enter'].includes(e.key))return;e.preventDefault();keyboardClickUntil=Date.now()+300;if(!e.repeat)start(button);};
    button.onkeyup=e=>{if([' ','Enter'].includes(e.key)){e.preventDefault();keyboardClickUntil=Date.now()+300;release(button);}};
    button.onblur=()=>{for(const [id,entry]of held)if(id!==latchId&&entry.button===button)release(id);};
    // Screen-reader synthesized click has no physical release event; play a short preview.
    button.onclick=e=>{if(e.detail!==0||Date.now()<keyboardClickUntil)return;start(button);setTimeout(()=>release(button),600);};
  }
  window.addEventListener('pointerup',e=>release(`pointer:${e.pointerId}`));window.addEventListener('pointercancel',e=>release(`pointer:${e.pointerId}`));
  window.addEventListener('keyup',e=>{if([' ','Enter'].includes(e.key))for(const id of [...held.keys()])if(typeof id!=='string'&&id!==latchId)release(id);});
  window.addEventListener('blur',stopAll);window.addEventListener('pagehide',stopAll);document.addEventListener('visibilitychange',()=>{if(document.hidden)stopAll();});
  return {bind,releaseButton,stopAll};
}
