// Safari may leave resume() pending until a user gesture. Do not leave the
// microphone button disabled indefinitely when attempting automatic startup.
export async function resumeMicrophoneAudio(ensureAudio,automatic,timeoutMs=1500){
  if(!automatic)return ensureAudio();
  let timer;
  try{return await Promise.race([ensureAudio(),new Promise((_,reject)=>{
    timer=setTimeout(()=>{const e=new Error('Audio needs a user gesture');e.name='AudioGestureRequired';reject(e);},timeoutMs);
  })]);}finally{clearTimeout(timer);}
}
