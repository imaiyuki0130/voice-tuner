// An optional learning palette, not a universal synesthetic color mapping.
const colors=['#e66b72','#e98c59','#efa941','#e8bf46','#dfcf54','#69b986','#56b6b3','#5da4d5','#668fce','#6e7bc7','#877bc6','#a07ac5'];
export function keyAppearance(midi,enabled=false,blackStyle='band'){
  const pc=((Math.round(midi)%12)+12)%12,black=[1,3,6,8,10].includes(pc),color=colors[pc];
  return {black,color,background:black?'#253c35':enabled?color:'#f7f6ef',foreground:black?'#ffffff':'#142d29',band:enabled&&black&&blackStyle==='band'?color:null};
}
