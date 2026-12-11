// Draw on the pitch canvas itself so recordings include the exact same meter.
export function drawTunerMeter(ctx,{left,width,tuning,noteName,dark,translate,compact=false}){
  if(width<80)return;
  const top=12,height=compact?52:76,pad=18,start=left+pad,end=left+width-pad,mid=(start+end)/2,axis=top+(compact?29:43);
  ctx.save();ctx.fillStyle=dark?'rgba(12,22,29,.68)':'rgba(239,245,240,.72)';ctx.fillRect(left,top,width,height);
  ctx.strokeStyle=dark?'#9eafb755':'#56766855';ctx.lineWidth=1;ctx.strokeRect(left+.5,top+.5,width-1,height-1);
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='12px sans-serif';
  ctx.fillStyle=dark?'#dce9e4':'#31584e';
  const title=tuning.note===null?'—':`${tuning.locked?'✓ ':''}${noteName(tuning.note)}  ·  ${Math.round(tuning.cents)>0?'+':''}${Math.round(tuning.cents)} ct`;
  ctx.fillText(title,mid,top+(compact?10:15));
  ctx.lineWidth=1;
  for(let cents=-50;cents<=50;cents+=5){const x=start+(cents+50)/100*(end-start),major=cents%25===0;
    ctx.strokeStyle=cents<0?'#5f7fd6':cents>0?'#c78552':'#3f8f6e';ctx.beginPath();ctx.moveTo(x,axis-(major?8:4));ctx.lineTo(x,axis+(major?8:4));ctx.stroke();
  }
  ctx.fillStyle=dark?'#9be3b126':'#468a6120';ctx.fillRect(mid-(end-start)*.05,axis-12,(end-start)*.1,24);
  ctx.font='10px sans-serif';ctx.fillStyle=dark?'#d1e0da':'#48655b';ctx.textAlign='left';ctx.fillText('−50',start,top+(compact?44:65));ctx.textAlign='center';ctx.fillText('0',mid,top+(compact?44:65));ctx.textAlign='right';ctx.fillText('+50',end,top+(compact?44:65));
  if(tuning.note!==null){const x=start+(Math.max(-50,Math.min(50,tuning.cents))+50)/100*(end-start);
    const color=tuning.locked?'#3dbb8d':tuning.cents<0?'#6f8cff':'#f0985f';ctx.shadowColor=color;ctx.shadowBlur=10;ctx.fillStyle=color;ctx.fillRect(x-3,axis-13,6,26);
  }
  ctx.restore();
}
