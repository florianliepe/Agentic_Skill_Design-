import type {Case} from './sbo-types';

export type Health='Connected'|'Offline'|'Retrying'|'Timed out'|'Unavailable'|'Expired';
export function report(state:Health,status=0,duration=0){
  if(typeof window==='undefined')return;
  if(state!=='Connected'){
    try{
      const key='skill-design.diagnostics.v1';
      const entries=JSON.parse(sessionStorage.getItem(key)||'[]');
      entries.push({at:new Date().toISOString(),state,status,ms:Math.round(duration)});
      sessionStorage.setItem(key,JSON.stringify(entries.slice(-25)));
    }catch{/* Diagnostics must never block access. */}
  }
  window.dispatchEvent(new CustomEvent('studio-health',{detail:state}));
}

type Backup={draft:Case;base?:Case};
const prefix='skill-design.backup.v1.';
const encoder=new TextEncoder();
async function vault(scope:string){
  const digest=await crypto.subtle.digest('SHA-256',encoder.encode(scope));
  const name=prefix+Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
  const fresh=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
  const key=await new Promise<CryptoKey>((resolve,reject)=>{
    const open=indexedDB.open('skill-design.device',1);
    open.onupgradeneeded=()=>open.result.createObjectStore('keys');
    open.onerror=()=>reject(open.error);
    open.onsuccess=()=>{
      const db=open.result,tx=db.transaction('keys','readwrite'),keys=tx.objectStore('keys'),get=keys.get(name);
      get.onsuccess=()=>{if(!get.result)keys.add(fresh,name);};
      tx.oncomplete=()=>{db.close();resolve(get.result||fresh);};
      tx.onabort=()=>{db.close();reject(tx.error);};
    };
  });
  return {key,name};
}
const keys=new Map<string,ReturnType<typeof vault>>();
function getVault(scope:string){
  if(!keys.has(scope))keys.set(scope,vault(scope).catch(e=>{keys.delete(scope);throw e;}));
  return keys.get(scope)!;
}
let queue=Promise.resolve();
export function backup(scope:string,data:Backup|null){
  const job=queue.then(async()=>{
    const {key,name}=await getVault(scope);
    if(!data){localStorage.removeItem(name);return;}
    const iv=crypto.getRandomValues(new Uint8Array(12));
    const expires=Date.now()+86400000;
    const bytes=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:encoder.encode(name+expires)},key,encoder.encode(JSON.stringify(data))));
    let raw='';
    for(let i=0;i<bytes.length;i+=8192)raw+=String.fromCharCode(...bytes.subarray(i,i+8192));
    localStorage.setItem(name,JSON.stringify({iv:[...iv],expires,body:btoa(raw)}));
  });
  queue=job.catch(()=>{});
  return job;
}
export async function recover(scope:string):Promise<Backup|null>{
  await queue;
  const {key,name}=await getVault(scope);
  for(const id of Object.keys(localStorage).filter(k=>k.startsWith(prefix))){
    try{if(JSON.parse(localStorage.getItem(id)!).expires<=Date.now())localStorage.removeItem(id);}
    catch{localStorage.removeItem(id);}
  }
  const raw=localStorage.getItem(name);
  if(!raw)return null;
  const {iv,expires,body}=JSON.parse(raw);
  const bytes=Uint8Array.from(atob(body),c=>c.charCodeAt(0));
  const clear=await crypto.subtle.decrypt({name:'AES-GCM',iv:new Uint8Array(iv),additionalData:encoder.encode(name+expires)},key,bytes);
  return JSON.parse(new TextDecoder().decode(clear));
}
