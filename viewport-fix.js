// iPad / iPhone（特にChrome）では、縦横を回したあとも、ページが古い画面サイズのまま残ることがある
// （右側が空白になり、下の広告が画面の外に出る）。回転や復帰のたびに、viewportを張り直して測り直させる。
const meta=()=>document.querySelector('meta[name=viewport]');
const CONTENT='width=device-width,initial-scale=1,viewport-fit=cover';
let timer=0,lastW=innerWidth,lastH=innerHeight;
function refresh(){
  const m=meta();if(!m)return;
  const n=document.createElement('meta');n.name='viewport';n.content=CONTENT+',minimum-scale=1';   // 一度ちがう値にして、すぐ戻す
  m.replaceWith(n);
  requestAnimationFrame(()=>{n.content=CONTENT;window.dispatchEvent(new Event('resize'));});
}
function schedule(){
  clearTimeout(timer);
  for(const t of [60,350,900])setTimeout(()=>{
    // 画面の向きと、ページが見ている幅・高さが食い違っているときだけ、張り直す
    const land=matchMedia('(orientation:landscape)').matches,vv=window.visualViewport;
    const wrong=land!==(innerWidth>innerHeight)||(vv&&Math.abs(vv.width-document.documentElement.clientWidth)>2&&vv.scale<=1.01);
    if(wrong||t===60)refresh();
  },t);
}
export function setupViewportFix(){
  addEventListener('orientationchange',schedule);
  screen.orientation?.addEventListener?.('change',schedule);
  addEventListener('pageshow',e=>{if(e.persisted)schedule();});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)schedule();});
  // 起動直後にすでに食い違っていたら（回転した状態で開いたとき）も直す
  setTimeout(schedule,300);
  addEventListener('resize',()=>{lastW=innerWidth;lastH=innerHeight;});
}
