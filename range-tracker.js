// Finds the lowest and highest notes that were held steadily, ignoring blips and octave glitches.
export function createRangeTracker({holdMs=350}={}){
  let candidate=null,since=0,low=null,high=null,measuring=false;
  return {
    get measuring(){return measuring;},
    get low(){return low;},get high(){return high;},
    start(){measuring=true;candidate=null;low=null;high=null;},
    stop(){measuring=false;candidate=null;},
    load(l,h){low=l;high=h;},
    // midi: sung pitch as a fractional note number, or null when nothing is heard
    update(midi,now){
      if(!measuring)return false;
      const note=Number.isFinite(midi)&&Math.abs(midi-Math.round(midi))<=.4?Math.round(midi):null;
      if(note===null||note!==candidate){candidate=note;since=now;return false;}
      if(now-since<holdMs)return false;
      let changed=false;
      if(low===null||note<low){low=note;changed=true;}
      if(high===null||note>high){high=note;changed=true;}
      return changed;
    }
  };
}
