// Works offline: pages and scripts try the network first (so updates show up), sounds and icons come from the cache.
const CACHE='voice-tuner-v68';
const SHELL=['./','index.html','tuner.js','tuner.css','tuner-en.js','i18n.js','pitch.js','multipitch.js','staff.js','promo.js','guide.js','mic-gate.js','viewport-fix.js',...['sleepy','happy','excited','wink','tilted','tilted-r'].map(k=>`bird/${k}.jpg`),'privacy.html','tuning.js','pitch-view.js','pitch-response.js','audio-levels.js','mic-processing.js','mic-start.js','keyboard-audio.js','piano-samples.js','scroll-keyboard.js','key-colors.js','instrument-display.js','user-storage.js','plot-zoom.js','session-recorder.js','tuner-meter.js','key-finder.js','temperament.js','drone.js','metronome.js','range-tracker.js','manifest.webmanifest','icon-180.png','icon-192.png','icon-512.png',
 ...[36,42,48,54,60,66,72,78,84].map(n=>`audio/piano/${n}.wav`),'audio/piano/CREDITS.txt','audio/piano/LICENSE.txt'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>Promise.all(SHELL.map(u=>c.add(new Request(u,{cache:'reload'})).catch(()=>{})))).then(()=>self.skipWaiting()));});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});
self.addEventListener('fetch',e=>{
  const req=e.request;if(req.method!=='GET'||new URL(req.url).origin!==location.origin)return;
  const heavy=/\.(wav|png|jpg|txt)$/.test(new URL(req.url).pathname);
  if(heavy){e.respondWith(caches.match(req).then(hit=>hit||fetch(req).then(res=>{const copy=res.clone();caches.open(CACHE).then(c=>c.put(req,copy));return res;})));return;}
  e.respondWith(fetch(req,{cache:'no-cache'}).then(res=>{const copy=res.clone();caches.open(CACHE).then(c=>c.put(req,copy));return res;}).catch(()=>caches.match(req).then(hit=>hit||caches.match('index.html'))));
});
