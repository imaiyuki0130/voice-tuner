// A soft sustained tone or chord to sing against.
export function createDrone({ensureAudio,getOutput,getReference}){
  let voice=null,midi=57,ints=[0],level=.5;
  const freq=m=>getReference()*Math.pow(2,(m-69)/12);
  function build(audio){
    const master=audio.createGain(),parts=[];master.gain.value=0;master.connect(getOutput());
    const add=(m,amp)=>{for(const [mult,a] of [[1,1],[2,.28],[3,.1]]){const o=audio.createOscillator(),g=audio.createGain();o.type='sine';o.frequency.value=freq(m)*mult;g.gain.value=amp*a;o.connect(g);g.connect(master);o.start();parts.push({o,m,mult,base:amp*a,g});}};
    ints.forEach((iv,i)=>add(midi+iv,i?.3/Math.sqrt(ints.length-1):.5));
    return {master,parts};
  }
  return {
    get on(){return !!voice;},
    async start(){
      if(voice)return;const audio=await ensureAudio();voice=build(audio);
      voice.master.gain.setTargetAtTime(level*.5,audio.currentTime,.12);
    },
    stop(audio){
      if(!voice)return;const v=voice;voice=null;
      if(audio){v.master.gain.setTargetAtTime(0,audio.currentTime,.1);setTimeout(()=>{for(const p of v.parts){try{p.o.stop();}catch{}}v.master.disconnect();},600);}
      else{for(const p of v.parts){try{p.o.stop();}catch{}}}
    },
    // a changed note or fifth is rebuilt quietly while sounding
    get intervals(){return ints;},get root(){return midi;},
    async update({note,intervals,withFifth,volume}={}){
      if(withFifth!==undefined&&intervals===undefined)intervals=withFifth?[0,7]:[0];
      if(note!==undefined)midi=note;if(intervals!==undefined)ints=intervals;if(volume!==undefined)level=volume;
      if(!voice)return;const audio=await ensureAudio();
      if(note!==undefined||intervals!==undefined){this.stop(audio);await this.start();}
      else voice.master.gain.setTargetAtTime(level*.5,audio.currentTime,.05);
    },
    retune(audio){if(!voice)return;for(const p of voice.parts)p.o.frequency.setTargetAtTime(freq(p.m)*p.mult,audio.currentTime,.05);}
  };
}
