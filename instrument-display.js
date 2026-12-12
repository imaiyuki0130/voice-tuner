import {appStorage} from './user-storage.js';
import {noteName as rawNoteName,spellMidi} from './pitch.js';
// shift = written pitch minus concert pitch, in semitones (what a player reads vs. what sounds)
export const instrumentModes={
  'voice':{label:'声・実音表示',short:'',shift:0},
  'trumpet-bb':{label:'B♭管：トランペット・クラリネット・ソプラノサックス',short:'B♭管',shift:2},
  'tenor-bb':{label:'B♭管（低音）：テナーサックス・バスクラリネット',short:'B♭管 低音',shift:14},
  'alto-eb':{label:'E♭管：アルトサックス',short:'E♭管',shift:9},
  'bari-eb':{label:'E♭管（低音）：バリトンサックス',short:'E♭管 低音',shift:21},
  'horn-f':{label:'F管：ホルン',short:'F管',shift:7},
  'clarinet-a':{label:'A管：クラリネット',short:'A管',shift:3},
  'guitar':{label:'ギター・ベース（音名は実音、楽譜は1オクターブ上）',short:'ギター',shift:12,nameShift:0}
};
let instrument='voice';
try{const v=appStorage.getItem('vtm-instrument');if(Object.hasOwn(instrumentModes,v))instrument=v;}catch{}
const shift=()=>instrumentModes[instrument].shift;
export const isTrumpet=()=>shift()!==0;            // true for any transposing mode (name kept for older code)
export const writtenMidi=midi=>midi+shift();
// note names: guitar/bass tuners show sounding pitch (low E string = E2); only the staff is written an octave up
const nameShift=()=>instrumentModes[instrument].nameShift??shift();
const namedMidi=midi=>midi+nameShift();
export const concertMidi=midi=>midi-shift();
// how ♯ / ♭ are written: a base choice, optionally overridden by the key in use (keyFlats true/false, null = no preference)
const acc={base:'sharp',useKey:true,keyFlats:null,dual:false};
export const setAccidentals=o=>Object.assign(acc,o);
export const useFlats=()=>acc.useKey&&acc.keyFlats!==null?acc.keyFlats:acc.base==='flat';
export const accidentalDual=()=>acc.dual;
export const noteName=(midi,language='en')=>rawNoteName(namedMidi(midi),language,useFlats());
// "C♯／D♭4" when the dual display is on and the note is a black key
export function noteNameFull(midi,language='en'){
  if(!acc.dual)return noteName(midi,language);
  const n=namedMidi(midi),s=rawNoteName(n,language,false),f=rawNoteName(n,language,true),re=/-?\d+$/;
  if(s.replace(re,'')===f.replace(re,''))return noteName(midi,language);
  const [a,b]=useFlats()?[f,s]:[s,f];return `${a.replace(re,'')}／${b}`;
}
export const spellWritten=(writtenMidiValue)=>spellMidi(writtenMidiValue,useFlats());
export const getInstrument=()=>instrument;
export const instrumentShort=()=>instrumentModes[instrument].short;
export function setInstrument(value){instrument=Object.hasOwn(instrumentModes,value)?value:'voice';try{appStorage.setItem('vtm-instrument',instrument);}catch{}}
