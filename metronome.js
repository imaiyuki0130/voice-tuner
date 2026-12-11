// Click track scheduled on the audio clock, so the tempo stays steady even if the screen is busy.
export function createMetronome({ensureAudio,getOutput,onBeat}){
  let timer=null,next=0,beat=0,bpm=90,beats=4,volume=.6,running=false,audio=null;const queue=[];let raf=0;
  function click(time,accent){
    const o=audio.createOscillator(),g=audio.createGain();o.type='square';o.frequency.value=accent?1760:1175;
    g.gain.setValueAtTime(0,time);g.gain.linearRampToValueAtTime(volume*(accent?.5:.35),time+.002);g.gain.exponentialRampToValueAtTime(.0001,time+.05);
    o.connect(g);g.connect(getOutput());o.start(time);o.stop(time+.07);
  }
  function schedule(){
    while(next<audio.currentTime+.12){
      click(next,beat===0);queue.push({time:next,beat});
      next+=60/bpm;beat=(beat+1)%beats;
    }
  }
  function watch(){
    while(queue.length&&queue[0].time<=audio.currentTime){const q=queue.shift();onBeat?.(q.beat);}
    if(running)raf=requestAnimationFrame(watch);
  }
  return {
    get running(){return running;},
    async start(){
      if(running)return;audio=await ensureAudio();running=true;beat=0;next=audio.currentTime+.08;queue.length=0;
      schedule();timer=setInterval(schedule,25);raf=requestAnimationFrame(watch);
    },
    stop(){running=false;clearInterval(timer);cancelAnimationFrame(raf);queue.length=0;onBeat?.(-1);},
    set({tempo,count,vol}={}){
      if(tempo!==undefined)bpm=Math.max(30,Math.min(240,Math.round(tempo)));
      if(count!==undefined){beats=count;beat=Math.min(beat,beats-1);}
      if(vol!==undefined)volume=vol;
    },
    get bpm(){return bpm;}
  };
}
// Tap tempo: the average gap between the last taps, restarted after a pause.
export function createTapTempo(){
  let taps=[];
  return now=>{if(taps.length&&now-taps[taps.length-1]>2000)taps=[];taps.push(now);taps=taps.slice(-5);
    if(taps.length<2)return null;const gaps=[];for(let i=1;i<taps.length;i++)gaps.push(taps[i]-taps[i-1]);
    return Math.round(60000/(gaps.reduce((a,b)=>a+b,0)/gaps.length));};
}
