// Target pitch of each note relative to a chosen root, for tuning systems other than equal temperament.
const RATIOS={
  just:[1,16/15,9/8,6/5,5/4,4/3,45/32,3/2,8/5,5/3,9/5,15/8],
  pythagorean:[1,256/243,9/8,32/27,81/64,4/3,729/512,3/2,128/81,27/16,16/9,243/128]
};
export const TEMPERAMENTS=['equal','just','pythagorean'];
// cents by which the target note differs from its equal-tempered pitch (the root stays where it is)
export function offsetCents(type,rootPc,midi){
  const table=RATIOS[type];if(!table||!Number.isFinite(midi))return 0;
  const step=(((Math.round(midi)-rootPc)%12)+12)%12;
  return 1200*Math.log2(table[step])-100*step;
}
