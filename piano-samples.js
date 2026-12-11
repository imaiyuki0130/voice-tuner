const roots=[36,42,48,54,60,66,72,78,84];
const downloads=new Map(),decoded=new WeakMap();
const nearest=midi=>roots.reduce((a,b)=>Math.abs(a-midi)<=Math.abs(b-midi)?a:b);
export async function preparePiano(audio,midi){
 const root=nearest(midi);let cache=decoded.get(audio);if(!cache){cache=new Map();decoded.set(audio,cache);}
 if(!cache.has(root)){
  if(!downloads.has(root))downloads.set(root,fetch(new URL(`audio/piano/${root}.wav`,import.meta.url)).then(r=>{if(!r.ok)throw Error('Piano unavailable');return r.arrayBuffer();}).catch(e=>{downloads.delete(root);throw e;}));
  cache.set(root,downloads.get(root).then(bytes=>audio.decodeAudioData(bytes.slice(0))).catch(e=>{cache.delete(root);throw e;}));
 }
 return {buffer:await cache.get(root),root};
}
export function startSamplePiano(audio,output,midi,sample,{natural=false,onEnded=()=>{}}={}){
 const source=audio.createBufferSource(),gain=audio.createGain(),at=audio.currentTime;
 source.buffer=sample.buffer;source.playbackRate.value=2**((midi-sample.root)/12);
 source.loop=!natural;source.loopStart=5.2;source.loopEnd=6;
 source.connect(gain);gain.connect(output);gain.gain.setValueAtTime(0,at);gain.gain.linearRampToValueAtTime(.32,at+.004);source.start(at);
 let stopped=false;source.onended=()=>{source.disconnect();gain.disconnect();onEnded();};
 return {stop(){if(stopped)return;stopped=true;const t=audio.currentTime;gain.gain.cancelScheduledValues(t);gain.gain.setValueAtTime(.32*Math.min(1,Math.max(0,t-at)/.004),t);gain.gain.linearRampToValueAtTime(0,t+.15);source.stop(t+.16);}};
}
