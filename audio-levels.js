export const sensitivityPresets=[300,1500,5000];
export const sensitivityPreset=value=>sensitivityPresets.includes(Number(value))?Number(value):null;
export function sensitivityThreshold(percent=300){
  const value=Number(percent);
  // Lower the amplitude gate without relaxing the pitch periodicity test.
  return .001/(Math.max(50,Math.min(10000,Number.isFinite(value)?value:300))/100);
}
export function playbackGain(percent=150){
  const value=Number(percent);
  return Math.max(0,Math.min(200,Number.isFinite(value)?value:150))*.06;
}
export function signalLevel(samples){
  let mean=0,peak=0,power=0;
  for(const x of samples){mean+=x;peak=Math.max(peak,Math.abs(x));}
  mean/=samples.length||1;
  for(const x of samples)power+=(x-mean)**2;
  return {rms:Math.sqrt(power/(samples.length||1)),peak};
}
export function createPlaybackBus(audio,recordMix,percent){
  const gain=audio.createGain(),compressor=audio.createDynamicsCompressor(),ceiling=audio.createWaveShaper();
  gain.gain.value=playbackGain(percent);
  compressor.threshold.value=-3;compressor.knee.value=3;compressor.ratio.value=20;
  compressor.attack.value=.003;compressor.release.value=.15;
  // Leave sustained notes louder; catch transient overshoot at the final output.
  ceiling.curve=Float32Array.from({length:4097},(_,i)=>Math.max(-.95,Math.min(.95,i/2048-1)));
  gain.connect(compressor);compressor.connect(ceiling);ceiling.connect(audio.destination);ceiling.connect(recordMix);
  return gain;
}

export function inputMeterLevel(rms){
  return Math.max(0,Math.min(100,(20*Math.log10(Math.max(rms,1e-6))+110)/110*100));
}
export function inputStatus(level,threshold,pitch,noiseFloor=0){
  if(level.peak>=.98)return '入力が大きすぎます。マイクから少し離れてください。';
  if(level.rms<threshold)return noiseFloor>0&&threshold===noiseFloor?'雑音除去の基準以下です。小さな声を拾うには雑音除去をオフにしてください。':'入力が小さめです。声を出して感度を調整してください。';
  return pitch?'音程を検出しています':'音は届いています。音程を探しています。';
}
