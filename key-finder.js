// Estimates the musical key from the notes that are being sung.
// Key-finding by pitch-class profiles (Krumhansl-Schmuckler method), applied to a decaying pitch-class histogram.
// Temperley (2005) profiles: they handle sung melodies better than the original Krumhansl ones
const MAJOR=[5.0,2.0,3.5,2.0,4.5,4.0,2.0,4.5,2.0,3.5,1.5,4.0];
const MINOR=[5.0,2.0,3.5,4.5,2.0,4.0,2.0,4.5,3.5,2.0,1.5,4.0];
const SCALE={maj:[0,2,4,5,7,9,11],min:[0,2,3,5,7,8,10]};
export const TONIC_NAMES=['C','D♭','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
export const keyId=k=>`${k.tonic}-${k.mode}`;
export const parseKey=id=>{const m=/^(\d+)-(maj|min)$/.exec(id||'');return m&&Number(m[1])<12?{tonic:Number(m[1]),mode:m[2]}:null;};
export const keyName=k=>`${TONIC_NAMES[k.tonic]} ${k.mode==='maj'?'Major':'minor'}`;
export const relativeKey=k=>k.mode==='maj'?{tonic:(k.tonic+9)%12,mode:'min'}:{tonic:(k.tonic+3)%12,mode:'maj'};
export const scaleOf=k=>new Set(SCALE[k.mode].map(i=>(i+k.tonic)%12));
export const REACTION={slow:{margin:.14,short:.25},normal:{margin:.09,short:.45},fast:{margin:.05,short:.65}};

function correlate(hist,profile,tonic){
  let sh=0,sp=0;for(let i=0;i<12;i++){sh+=hist[i];sp+=profile[i];}
  const mh=sh/12,mp=sp/12;let num=0,dh=0,dp=0;
  for(let i=0;i<12;i++){const h=hist[(i+tonic)%12]-mh,p=profile[i]-mp;num+=h*p;dh+=h*h;dp+=p*p;}
  return dh>0&&dp>0?num/Math.sqrt(dh*dp):0;
}
const allKeys=[];for(let t=0;t<12;t++)for(const mode of ['maj','min'])allKeys.push({tonic:t,mode});

export function createKeyFinder({longHalfLife=25,shortHalfLife=7,minSeconds=4}={}){
  const long=new Array(12).fill(0),short=new Array(12).fill(0);let current=null,confidence=0;
  const total=h=>h.reduce((a,b)=>a+b,0);
  function decay(h,dt,half){const f=Math.pow(.5,dt/half);for(let i=0;i<12;i++)h[i]*=f;}
  return {
    // note: pitch class 0-11 of a steady sung note; dt: seconds it has been sounding since the last call
    add(pc,dt){
      decay(long,dt,longHalfLife);decay(short,dt,shortHalfLife);
      if(pc===null)return;long[pc]+=dt;short[pc]+=dt;
    },
    update(reaction='normal'){
      const r=REACTION[reaction]||REACTION.normal;
      if(total(long)<minSeconds){return {key:current,confidence:0,estimating:current===null};}
      const useShort=total(short)>=minSeconds*.6;
      const scored=allKeys.map(k=>{const p=k.mode==='maj'?MAJOR:MINOR,l=correlate(long,p,k.tonic),s=useShort?correlate(short,p,k.tonic):l;return {k,score:(1-r.short)*l+r.short*s};}).sort((a,b)=>b.score-a.score);
      const best=scored[0];
      if(!current)current=best.k;
      else if(keyId(best.k)!==keyId(current)){
        const cur=scored.find(x=>keyId(x.k)===keyId(current));
        if(best.score-cur.score>r.margin)current=best.k;
      }
      // confidence: lead over the best key that uses a different set of notes (a relative major/minor pair shares one)
      const set=[...scaleOf(current)].sort().join();const cur=scored.find(x=>keyId(x.k)===keyId(current));
      const other=scored.find(x=>[...scaleOf(x.k)].sort().join()!==set);
      const gap=cur.score-(other?other.score:0);confidence=gap<.05?1:gap<.12?2:3;
      return {key:current,confidence,estimating:false};
    },
    reset(){long.fill(0);short.fill(0);current=null;confidence=0;}
  };
}
