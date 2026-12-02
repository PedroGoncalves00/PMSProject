// Run only with a local, running API and a test database. Creates and deletes fictional accounts.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
const BASE=process.env.CQC_TEST_API||'http://localhost:4000/api/v1';
const runId=randomUUID();const password=`Teste-${runId}`;const accounts=[];
async function call(path,method='GET',token='',data,expected=200){const res=await fetch(BASE+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`}:{})},...(data===undefined?{}:{body:JSON.stringify(data)})});const body=await res.json();assert.equal(res.status,expected,`${method} ${path}: ${JSON.stringify(body)}`);return body;}
async function account(name,role){const a=await call('/auth/register','POST','',{name,email:`${name}-${runId}@example.org`,password,role},201);accounts.push(a);return a;}
try{
  const caregiver=await account('cuidador','caregiver'),dependent=await account('pessoa','dependent'),outsider=await account('terceiro','caregiver');
  const c=caregiver.token,d=dependent.token,o=outsider.token,id=dependent.user.id,cid=caregiver.user.id;
  assert.equal(dependent.user.role,'dependent');
  await call('/auth/register','POST','',{name:'admin',email:`admin-${runId}@example.org`,password,role:'admin'},400);
  await call(`/care/people/${id}`,'GET',o,undefined,404);
  await call(`/care/people/${id}`,'GET',c,undefined,404);
  const payload={mood:2,pain:8,energy:2,sleep:3,note:'Registo fictício de integração'};
  await call(`/care/records/${id}`,'POST',d,payload,403);
  await call('/care/consent','PUT',d,{granted:true});
  await call(`/care/records/${id}`,'POST',d,{...payload,pain:11},400);
  await call(`/care/records/${id}`,'POST',d,{...payload,mood:null},400);
  const own=await call(`/care/records/${id}`,'POST',d,payload,201);assert.equal(own.record.source,'self');
  const invite=await call('/care/invites','POST',c,undefined,201);
  const preview=await call('/care/invites/preview','POST',d,{code:invite.code});assert.equal(preview.id,cid);
  await call('/care/link','POST',d,{code:invite.code,caregiver_id:cid,authorize:false,allow_observations:false},400);
  await call('/care/link','POST',d,{code:invite.code,caregiver_id:outsider.user.id,authorize:true,allow_observations:false},404);
  await call('/care/link','POST',d,{code:invite.code,caregiver_id:cid,authorize:true,allow_observations:false},201);
  // Avoid more than 12 invite requests per IP; single-use code is tested with preview.
  await call('/care/invites/preview','POST',d,{code:invite.code},404);
  const overview=await call('/care/overview','GET',c);assert.equal(overview.links[0].id,id);
  const detail=await call(`/care/people/${id}`,'GET',c);assert.equal(detail.records[0].note,payload.note);assert.equal(detail.alerts.length,2);
  await call(`/care/people/${id}`,'GET',o,undefined,404);
  await call(`/care/records/${id}`,'POST',c,payload,403);
  await call(`/care/records/${id}`,'POST',o,payload,403);
  await call(`/care/links/${cid}`,'PATCH',d,{allow_observations:true});
  const observed=await call(`/care/records/${id}`,'POST',c,{mood:null,pain:null,energy:null,sleep:null,note:'Observação fictícia'},201);assert.equal(observed.record.source,'caregiver');
  const ownOverview=await call('/care/overview','GET',d);assert.equal(ownOverview.records.length,2);
  const exported=await call('/users/me/export','POST',d);assert.equal(exported.care.records.length,2);
  await call(`/care/records/${observed.record.id}`,'DELETE',d);
  await call(`/care/links/${cid}`,'DELETE',d);
  await call(`/care/people/${id}`,'GET',c,undefined,404);
  await call(`/care/records/${id}`,'POST',c,payload,403);
  const second=await call('/care/invites','POST',c,undefined,201);
  await call('/care/link','POST',d,{code:second.code,caregiver_id:cid,authorize:true,allow_observations:true},201);
  await call('/care/consent','PUT',d,{granted:false});
  await call(`/care/people/${id}`,'GET',c,undefined,404);
  await call(`/care/records/${id}`,'POST',d,payload,403);
  const ownAfter=await call('/care/overview','GET',d);assert.equal(ownAfter.records.length,1);assert.equal(ownAfter.granted,false);
  console.log('PASSOU: papéis, consentimento, associação, reutilização de código, permissões, autorrelatos, observações, exportação e revogação.');
}finally{
  for(const a of accounts.reverse())try{await call('/users/me','DELETE',a.token,{password});}catch(e){console.error('Não foi possível limpar uma conta fictícia:',a.user.email,e.message);}
}
