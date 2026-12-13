export function detectPitch(samples, sampleRate, minRms=0.008,{minHz=65,maxHz=1100}={}) {
  let mean=0; for(const x of samples) mean+=x; mean/=samples.length;
  let power=0; for(const x of samples) power+=(x-mean)**2;
  if(Math.sqrt(power/samples.length)<Math.max(0.00001,minRms)) return null;
  const max=Math.min(Math.floor(sampleRate/minHz),Math.floor(samples.length/2)-1),min=Math.max(2,Math.floor(sampleRate/maxHz)),n=samples.length-max,d=new Float32Array(max+1);
  let running=0; d[0]=1;
  for(let tau=1;tau<=max;tau++){let sum=0;for(let i=0;i<n;i++){const delta=samples[i]-samples[i+tau];sum+=delta*delta;}running+=sum;d[tau]=running?sum*tau/running:1;}
  let tau=min;while(tau<max&&d[tau]>=.15)tau++;if(tau===max)return null;
  while(tau+1<=max&&d[tau+1]<d[tau])tau++;
  const left=d[tau-1],mid=d[tau],right=d[tau+1]??mid,denom=left-2*mid+right;
  const frequency=sampleRate/(tau+(denom?(left-right)/(2*denom):0));
  return frequency>=minHz&&frequency<=maxHz?frequency:null;
}
export const frequencyToMidi=hz=>69+12*Math.log2(hz/440);
export const midiToFrequency=midi=>440*2**((midi-69)/12);
const NAMES={
  en:[['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'],['C','D♭','D','E♭','E','F','G♭','G','A♭','A','B♭','B']],
  ja:[['ハ','嬰ハ','ニ','嬰ニ','ホ','ヘ','嬰ヘ','ト','嬰ト','イ','嬰イ','ロ'],['ハ','変ニ','ニ','変ホ','ホ','ヘ','変ト','ト','変イ','イ','変ロ','ロ']],
  de:[['C','Cis','D','Dis','E','F','Fis','G','Gis','A','B','H'],['C','Des','D','Es','E','F','Ges','G','As','A','B','H']],
  kana:[['ド','ド♯','レ','レ♯','ミ','ファ','ファ♯','ソ','ソ♯','ラ','ラ♯','シ'],['ド','レ♭','レ','ミ♭','ミ','ファ','ソ♭','ソ','ラ♭','ラ','シ♭','シ']],
  it:[['Do','Do♯','Re','Re♯','Mi','Fa','Fa♯','Sol','Sol♯','La','La♯','Si'],['Do','Re♭','Re','Mi♭','Mi','Fa','Sol♭','Sol','La♭','La','Si♭','Si']]
};
export function noteName(midi, language='en', flats=false){
  const n=Math.round(midi),t=NAMES[language]||NAMES.en;
  return t[flats?1:0][((n%12)+12)%12]+(Math.floor(n/12)-1);
}
// letter / accidental / octave for drawing on a staff (English letters)
export function spellMidi(midi, flats=false){
  const n=Math.round(midi),name=NAMES.en[flats?1:0][((n%12)+12)%12];
  return {letter:name[0],acc:name[1]||'',octave:Math.floor(n/12)-1};
}
