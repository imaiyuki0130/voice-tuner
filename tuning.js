// A short settling time and hysteresis keep the indication from flickering.
export function updateTuning(previous, midi, now) {
  if (!Number.isFinite(midi)) return {note:null,cents:0,since:null,locked:false};
  const note=Math.round(midi),cents=(midi-note)*100;
  const same=previous?.note===note;
  const held=same&&previous.locked&&Math.abs(cents)<=8;
  const since=Math.abs(cents)<=5?(same&&previous.since!==null?previous.since:now):null;
  return {note,cents,since,locked:!!held||(since!==null&&now-since>=150)};
}
