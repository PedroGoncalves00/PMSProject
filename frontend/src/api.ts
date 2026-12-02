const BASE='/api/v1';
let token=sessionStorage.getItem('cqc_token')||'';
export const getToken=()=>token;
export const setToken=(value:string)=>{token=value;if(value)sessionStorage.setItem('cqc_token',value);else sessionStorage.removeItem('cqc_token');};
export async function api<T=any>(path:string,options:{method?:string;data?:unknown;signal?:AbortSignal}={}):Promise<T>{
  const headers:Record<string,string>={'Accept':'application/json'};
  if(options.data!==undefined)headers['Content-Type']='application/json';
  if(token)headers.Authorization=`Bearer ${token}`;
  let r:Response;
  try{r=await fetch(`${BASE}${path}`,{method:options.method||'GET',headers,body:options.data===undefined?undefined:JSON.stringify(options.data),signal:options.signal,cache:'no-store'});}
  catch{throw new Error('Sem ligação ao servidor. Verifica a internet. O SOS mantém os contactos disponíveis.');}
  let body:any;try{body=await r.json();}catch{body={};}
  if(!r.ok){if(r.status===401&&token){setToken('');window.dispatchEvent(new Event('cqc-auth-expired'));}throw new Error(body.error||`Erro do servidor (${r.status}).`);}
  return body as T;
}
