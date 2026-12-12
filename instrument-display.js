import {appStorage} from './user-storage.js';
import {noteName as rawNoteName} from './pitch.js';
// shift = written pitch minus concert pitch, in semitones (what a player reads vs. what sounds)
export const instrumentModes={
  'voice':{label:'声・実音表示',short:'',shift:0},
  'trumpet-bb':{label:'B♭管：トランペット・クラリネット・ソプラノサックス',short:'B♭管',shift:2},
  'tenor-bb':{label:'B♭管（低音）：テナーサックス・バスクラリネット',short:'B♭管 低音',shift:14},
  'alto-eb':{label:'E♭管：アルトサックス',short:'E♭管',shift:9},
  'bari-eb':{label:'E♭管（低音）：バリトンサックス',short:'E♭管 低音',shift:21},
  'horn-f':{label:'F管：ホルン',short:'F管',shift:7},
  'clarinet-a':{label:'A管：クラリネット',short:'A管',shift:3},
  'guitar':{label:'ギター・ベース（楽譜は実音の1オクターブ上）',short:'ギター',shift:12}
};
let instrument='voice';
try{const v=appStorage.getItem('vtm-instrument');if(Object.hasOwn(instrumentModes,v))instrument=v;}catch{}
const shift=()=>instrumentModes[instrument].shift;
export const isTrumpet=()=>shift()!==0;            // true for any transposing mode (name kept for older code)
export const writtenMidi=midi=>midi+shift();
export const concertMidi=midi=>midi-shift();
export const noteName=(midi,language='en')=>rawNoteName(writtenMidi(midi),language);
export const getInstrument=()=>instrument;
export const instrumentShort=()=>instrumentModes[instrument].short;
export function setInstrument(value){instrument=Object.hasOwn(instrumentModes,value)?value:'voice';try{appStorage.setItem('vtm-instrument',instrument);}catch{}}
