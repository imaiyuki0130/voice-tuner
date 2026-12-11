// A soft sustained tone (optionally with its fifth) to sing against.
export function createDrone({ensureAudio,getOutput,getReference}){
  let voice=null,midi=57,fifth=false,level=.5;
  const freq=m=>getReference()*Math.pow(2,(m-69)/12);
  function build(audio){
    const master=audio.createGain(),parts=[];master.gain.value=0;master.connect(getOutput());
    const add=(m,amp)=>{for(const [mult,a] of [[1,1],[2,.28],[3,.1]]){const o=audio.createOscillator(),g=audio.createGain();o.type='sine';o.frequency.value=freq(m)*mult;g.gain.value=amp*a;o.connect(g);g.connect(master);o.start();parts.push({o,m,mult,base:amp*a,g});}};
    add(midi,.5);if(fifth)add(midi+7,.3);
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
    async update({note,withFifth,volume}={}){
      if(note!==undefined)midi=note;if(withFifth!==undefined)fifth=withFifth;if(volume!==undefined)level=volume;
      if(!voice)return;const audio=await ensureAudio();
      if(note!==undefined||withFifth!==undefined){this.stop(audio);await this.start();}
      else voice.master.gain.setTargetAtTime(level*.5,audio.currentTime,.05);
    },
    retune(audio){if(!voice)return;for(const p of voice.parts)p.o.frequency.setTargetAtTime(freq(p.m)*p.mult,audio.currentTime,.05);}
  };
}
