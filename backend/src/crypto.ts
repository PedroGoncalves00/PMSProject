import {createCipheriv,createDecipheriv,randomBytes} from 'node:crypto';
let key:Buffer;
export function initializeCrypto(){
  const raw=process.env.ENCRYPTION_KEY||'';
  key=Buffer.from(raw,'base64');
  if(key.length!==32) throw new Error('ENCRYPTION_KEY deve ser uma chave AES de 32 bytes em base64.');
}
export function encrypt(value:unknown):string {
  if(!key) throw new Error('A encriptação não está configurada.');
  const iv=randomBytes(12); const c=createCipheriv('aes-256-gcm',key,iv);
  const plain=typeof value==='string'?value:JSON.stringify(value);
  const ct=Buffer.concat([c.update(plain,'utf8'),c.final()]);
  return [iv,c.getAuthTag(),ct].map(b=>b.toString('base64url')).join('.');
}
export function decrypt(ciphertext:string):string {
  if(!key) throw new Error('A encriptação não está configurada.');
  const [a,b,c]=ciphertext.split('.'); if(!a||!b||!c)throw new Error('Dados cifrados inválidos.');
  const dec=createDecipheriv('aes-256-gcm',key,Buffer.from(a,'base64url'));
  dec.setAuthTag(Buffer.from(b,'base64url'));
  return Buffer.concat([dec.update(Buffer.from(c,'base64url')),dec.final()]).toString('utf8');
}
