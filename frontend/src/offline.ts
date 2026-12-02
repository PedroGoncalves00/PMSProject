const KEY='cqc_offline_emergency_v1';
const encoder=new TextEncoder(),decoder=new TextDecoder();
const bufToB64=(x:ArrayBuffer|Uint8Array)=>btoa(String.fromCharCode(...new Uint8Array(x)));
const b64ToBuf=(x:string)=>Uint8Array.from(atob(x),c=>c.charCodeAt(0));
async function derive(pin:string,salt:Uint8Array){
  const root=await crypto.subtle.importKey('raw',encoder.encode(pin),'PBKDF2',false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2',salt:salt as BufferSource,iterations:250000,hash:'SHA-256'},root,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
export async function saveOfflineEmergency(data:unknown,pin:string){
  if(pin.length<6)throw new Error('Utiliza um PIN com pelo menos 6 caracteres.');
  if(!crypto?.subtle)throw new Error('Esta funcionalidade requer HTTPS ou localhost.');
  const salt=crypto.getRandomValues(new Uint8Array(16));const iv=crypto.getRandomValues(new Uint8Array(12));
  const key=await derive(pin,salt);const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,encoder.encode(JSON.stringify(data)));
  localStorage.setItem(KEY,JSON.stringify({salt:bufToB64(salt),iv:bufToB64(iv),payload:bufToB64(encrypted)}));
}
export const hasOfflineEmergency=()=>Boolean(localStorage.getItem(KEY));
export const clearOfflineEmergency=()=>localStorage.removeItem(KEY);
export async function loadOfflineEmergency(pin:string){
  const raw=localStorage.getItem(KEY);if(!raw)throw new Error('Não existe ficha offline guardada.');
  const o=JSON.parse(raw);const salt=b64ToBuf(o.salt),iv=b64ToBuf(o.iv),payload=b64ToBuf(o.payload);
  try{const key=await derive(pin,salt);return JSON.parse(decoder.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:iv as BufferSource},key,payload as BufferSource)));}
  catch{throw new Error('PIN incorreto ou dados locais danificados.');}
}
