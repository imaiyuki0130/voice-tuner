
export function clampZoom(value){
 const number=Number(value);
 return Math.max(.5,Math.min(4,Number.isFinite(number)&&number>0?number:1));
}
export const zoomedSpan=(seconds,zoom)=>seconds/clampZoom(zoom);
export const wheelZoom=(zoom,delta,mode=0)=>clampZoom(zoom*Math.exp(-Math.max(-240,Math.min(240,delta*(mode===1?16:mode===2?240:1)))*.002));

export function bindPlotZoom(canvas,{get,set,getHeight=()=>100,setHeight=()=>{}}){
 canvas.addEventListener('wheel',event=>{
  if(!event.ctrlKey)return;
  event.preventDefault();set(wheelZoom(get(),event.deltaY,event.deltaMode));
 },{passive:false});
 let gesture=null;
 const gaps=touches=>({x:Math.abs(touches[0].clientX-touches[1].clientX),y:Math.abs(touches[0].clientY-touches[1].clientY)});
 canvas.addEventListener('touchstart',event=>{
  if(event.touches.length===2){
   event.preventDefault();gesture={...gaps(event.touches),zoom:get(),height:getHeight(),axis:null};
  }else gesture=null;
 },{passive:false});
 canvas.addEventListener('touchmove',event=>{
  if(event.touches.length!==2||!gesture)return;
  event.preventDefault();
  const gap=gaps(event.touches),dx=Math.abs(gap.x-gesture.x),dy=Math.abs(gap.y-gesture.y);
  // Lock the axis after intentional movement, so diagonal jitter cannot switch it.
  if(!gesture.axis){if(Math.max(dx,dy)<4)return;gesture.axis=dy>dx?'y':'x';}
  const axis=gesture.axis,scale=(Math.max(24,gesture[axis])+gap[axis]-gesture[axis])/Math.max(24,gesture[axis]);
  if(axis==='y')setHeight(Math.max(75,Math.min(400,gesture.height*scale)));
  else set(clampZoom(gesture.zoom*scale));
 },{passive:false});
 const reset=()=>{gesture=null;};
 canvas.addEventListener('touchend',reset);
 canvas.addEventListener('touchcancel',reset);
}
