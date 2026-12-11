const selectionKey='vtm-user-selection',listKey='vtm-user-list';
const owned=k=>(k.startsWith('vtm-')||k.startsWith('cantabile-'))&&!k.startsWith('vtm-person:')&&!['vtm-user-selection','vtm-user-list'].includes(k);
const keys=store=>Array.from({length:store.length},(_,i)=>store.key(i)).filter(Boolean);
export function createUserStorage(local,session){
 let id='default';try{id=session.getItem(selectionKey)||'default';}catch{}
 if(!/^(default|guest|u-[a-z0-9-]+)$/.test(id))id='default';
 const prefix=id==='default'?'':`vtm-person:${id}:`;
 const backend=()=>id==='guest'?session:local;
 const currentKeys=()=>keys(backend()).filter(k=>prefix?k.startsWith(prefix):owned(k));
 return {
  id,getItem:k=>backend().getItem(prefix+k),setItem:(k,v)=>backend().setItem(prefix+k,String(v)),removeItem:k=>backend().removeItem(prefix+k),
  export(){return Object.fromEntries(currentKeys().map(k=>[k.slice(prefix.length),backend().getItem(k)]));},
  clear(){for(const k of currentKeys())backend().removeItem(k);},
  users(){try{const list=JSON.parse(local.getItem(listKey)||'[]');return Array.isArray(list)?list.filter(x=>/^u-[a-z0-9-]+$/.test(x.id)&&typeof x.name==='string').slice(0,20):[];}catch{return [];}},
  add(name){const list=this.users();if(list.length>=20)throw Error('利用者は20人までです。');const user={id:'u-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,9),name:name.trim().slice(0,40)};if(!user.name)throw Error('呼び名を入力してください。');local.setItem(listKey,JSON.stringify([...list,user]));return user.id;},
  select(next){if(next!=='default'&&next!=='guest'&&!this.users().some(x=>x.id===next))throw Error('利用者が見つかりません。');if(id==='guest')this.clear();session.setItem(selectionKey,next);}
 };
}
// Lazy delegates keep storage-denied browsers usable via existing error handling.
const proxy=type=>({get length(){return globalThis[type].length;},key:i=>globalThis[type].key(i),getItem:k=>globalThis[type].getItem(k),setItem:(k,v)=>globalThis[type].setItem(k,v),removeItem:k=>globalThis[type].removeItem(k)});
export const appStorage=createUserStorage(proxy('localStorage'),proxy('sessionStorage'));
