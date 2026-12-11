export const responseModes={
 fast:{interval:16,weight:1,windowSeconds:.034},
 normal:{interval:30,weight:.8,windowSeconds:.045},
 stable:{interval:30,weight:.55,windowSeconds:.085}
};
export function responseConfig(mode,rate=48000){
 const p=responseModes[mode]||responseModes.normal;
 const required=Math.max(rate*p.windowSeconds,rate/65*2.2);
 return {...p,fftSize:Math.min(32768,2**Math.ceil(Math.log2(required)))};
}
export function smoothPitch(previous,current,weight){
 return current===null?null:previous===null||Math.abs(current-previous)>1?current:previous*(1-weight)+current*weight;
}

