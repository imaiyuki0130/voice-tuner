import {appStorage} from './user-storage.js';
import {noteName as rawNoteName} from './pitch.js';
let instrument='voice';
try{if(appStorage.getItem('vtm-instrument')==='trumpet-bb')instrument='trumpet-bb';}catch{}
export const isTrumpet=()=>instrument==='trumpet-bb';
export const writtenMidi=midi=>midi+(isTrumpet()?2:0);
export const concertMidi=midi=>midi-(isTrumpet()?2:0);
export const noteName=(midi,language='en')=>rawNoteName(writtenMidi(midi),language);
export const getInstrument=()=>instrument;
export function setInstrument(value){instrument=value==='trumpet-bb'?value:'voice';try{appStorage.setItem('vtm-instrument',instrument);}catch{}}
