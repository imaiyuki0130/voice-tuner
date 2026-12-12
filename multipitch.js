// Experimental multi-note detection: spectral peaks → harmonic salience → iterative partial cancellation.
// Gives note names for 2–3 simultaneous sounds. Precision is much lower than the single-note tuner.
const MIN_HZ=75,MAX_HZ=1100,TOL=2**(45/1200);
export function detectNotes(db,sampleRate,fftSize,{maxNotes=3,minDb=-80}={}){
  const df=sampleRate/fftSize,n=db.length;let peakDb=-Infinity;
  for(let i=1;i<n;i++)if(db[i]>peakDb)peakDb=db[i];
  if(!(peakDb>minDb))return [];
  // local maxima with parabolic interpolation, within 50 dB of the strongest
  const floor=peakDb-50,peaks=[];
  const lo=Math.max(2,Math.floor(60/df)),hi=Math.min(n-2,Math.ceil(5200/df));
  for(let i=lo;i<hi;i++){
    const a=db[i-1],b=db[i],c=db[i+1];
    if(b>a&&b>=c&&b>floor){const d=a-2*b+c,p=d?0.5*(a-c)/d:0;peaks.push({f:(i+p)*df,amp:Math.pow(10,(b-d*p*p/4)/20)});}
  }
  // vibrato splits one partial into side peaks: merge neighbours (within ~70 cents) into one energy-weighted peak
  peaks.sort((x,y)=>x.f-y.f);
  const merged=[];for(const p of peaks){const l=merged[merged.length-1];if(l&&p.f/l.f<1.04){const e=l.amp*l.amp+p.amp*p.amp;l.f=(l.f*l.amp+p.f*p.amp)/(l.amp+p.amp);l.amp=Math.sqrt(e);}else merged.push({f:p.f,amp:p.amp});}
  peaks.length=0;peaks.push(...merged);
  peaks.sort((x,y)=>y.amp-x.amp);if(peaks.length>60)peaks.length=60;
  if(peaks.length<3)return [];
  const found=[];
  for(let round=0;round<maxNotes;round++){
    let best=null;
    const cands=new Set();
    for(const p of peaks.slice(0,24))for(let k=1;k<=4;k++){const f0=p.f/k;if(f0>=MIN_HZ&&f0<=MAX_HZ)cands.add(Math.round(f0*4)/4);}
    for(const f0 of cands){
      let score=0,matched=0,sumF=0,sumW=0,low=false,fund=false;const used=[];
      for(let h=1;h<=10;h++){
        const target=f0*h;let m=null;
        for(const p of peaks)if(p.f>=target/TOL&&p.f<=target*TOL&&(!m||p.amp>m.amp))m=p;
        if(m){matched++;score+=Math.sqrt(m.amp)/Math.pow(h,.35);sumF+=m.amp*(m.f/h);sumW+=m.amp;used.push(m);if(h<=2)low=true;if(h===1)fund=true;}
      }
      if(matched<3||!low)continue;
      // the fundamental itself must be present: a note whose lowest partial is empty is just the overtone series of another note
      if(!fund)continue;
      score*=Math.pow(matched/10,.8);
      if(!best||score>best.score)best={f0:sumF/sumW,score,used};
    }
    if(!best)break;
    if(found.length&&best.score<found[0].score*.2)break;
    const midi=69+12*Math.log2(best.f0/440);
    if(!found.some(x=>Math.abs(x.midi-midi)<.7))found.push({midi,score:best.score,f0:best.f0});
    for(const p of best.used)p.amp*=.35;        // shared partials stay partly alive so octaves / fifths can still be found
  }
  return found.sort((a,b)=>a.midi-b.midi);
}
// name a chord from pitch classes (root-position or inversion); null if unknown
const SHAPES=[['',[0,4,7]],['m',[0,3,7]],['dim',[0,3,6]],['aug',[0,4,8]],['sus4',[0,5,7]],['sus2',[0,2,7]],['7',[0,4,7,10]],['maj7',[0,4,7,11]],['m7',[0,3,7,10]],['m7♭5',[0,3,6,10]]];
const NAMES=['C','D♭','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
export function chordName(midis){
  const pcs=[...new Set(midis.map(m=>((Math.round(m)%12)+12)%12))];if(pcs.length<3)return null;
  const bass=((Math.round(midis[0])%12)+12)%12;let hit=null;
  for(const root of pcs){const set=new Set(pcs.map(p=>(p-root+12)%12));
    for(const [suffix,shape] of SHAPES){if(shape.length===set.size&&shape.every(s=>set.has(s))){
      const cand={root,suffix};if(!hit||root===bass)hit=cand;}}}
  return hit?NAMES[hit.root]+hit.suffix:null;
}
