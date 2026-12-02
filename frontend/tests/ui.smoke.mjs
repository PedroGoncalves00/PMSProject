import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {existsSync} from 'node:fs';
import {chromium} from 'playwright';

const PORT=5187,BASE=`http://127.0.0.1:${PORT}`;
let server,browser,browserProblem='';

before(async()=>{
  server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port',String(PORT),'--strictPort'],{cwd:process.cwd(),stdio:'ignore'});
  for(let i=0;i<100;i++){
    if(server.exitCode!==null)throw new Error('O servidor Vite terminou antes de iniciar.');
    try{const response=await fetch(BASE);if(response.ok)break;}catch{}
    if(i===99)throw new Error('Vite não iniciou na porta '+PORT);
    await new Promise(resolve=>setTimeout(resolve,150));
  }
  try{browser=await chromium.launch({headless:true,...(existsSync('/usr/bin/chromium')?{executablePath:'/usr/bin/chromium'}:{})});}
  catch(e){browserProblem=String(e).split('\n')[0];}
});
after(async()=>{await browser?.close();if(server&&!server.killed){server.kill('SIGTERM');}});

async function mockApi(page,{offline=false}={}){
  const user={id:'11111111-1111-4111-8111-111111111111',email:'pedro-teste@example.org',display_name:'Pessoa de Teste',role:'caregiver',dark_mode:false,font_scale:1};
  const state={user,consents:{health:false,chat:false,community:false},moods:[],sessions:[],messages:{},trusted:null,emergency:{},reminder:{enabled:false,time_of_day:'21:00',minutes:2},posts:[],profileUpdates:[],sosLogs:0};
  await page.route('**/api/v1/**',async route=>{
    const req=route.request(),path=new URL(req.url()).pathname.replace('/api/v1',''),method=req.method();
    if(offline&&['/techniques','/resources'].includes(path))return route.abort('failed');
    const input=req.postData()?JSON.parse(req.postData()):{};
    let status=200,data={};
    if(path==='/auth/register'&&method==='POST')data={user,token:'test-token'};
    else if(path==='/auth/login'&&method==='POST')data={user,token:'test-token'};
    else if(path==='/users/me'&&method==='GET')data=user;
    else if(path==='/users/me'&&method==='PATCH'){user.display_name=input.name??user.display_name;user.dark_mode=input.dark_mode??user.dark_mode;user.font_scale=input.font_scale??user.font_scale;data={...user};state.profileUpdates.push(data);}
    else if(path==='/users/me/export')data={profile:user,consents:state.consents,moods:state.moods};
    else if(path==='/users/me'&&method==='DELETE')data={deleted:true};
    else if(path==='/consent'&&method==='GET')data={items:Object.entries(state.consents).map(([purpose,granted])=>({purpose,granted}))};
    else if(path==='/consent'&&method==='PUT'){state.consents[input.purpose]=input.granted;data={purpose:input.purpose,granted:input.granted};}
    else if(path==='/mood/check-in'&&method==='POST'){const item={id:crypto.randomUUID(),...input,created_at:new Date().toISOString()};state.moods.unshift(item);data={entry:item,alert:null};status=201;}
    else if(path==='/mood/history')data={items:state.moods};
    else if(path==='/analytics/timeline')data={period:new URL(req.url()).searchParams.get('period'),total:state.moods.length,series:state.moods.map(m=>({date:m.created_at.slice(0,10),mood:m.mood,stress:m.stress,wellbeing:m.wellbeing,count:1}))};
    else if(path==='/analytics/heatmap')data={total:state.moods.length,needed:Math.max(0,7-state.moods.length),cells:[],top:[]};
    else if(path==='/alerts/preventive')data={items:[]};
    else if(path==='/chat/history')data={items:state.sessions.map(s=>({id:s.id,created_at:s.created_at}))};
    else if(path==='/chat/session'&&method==='POST'){const session={id:crypto.randomUUID(),mode:input.mode,created_at:new Date().toISOString()};state.sessions.push(session);state.messages[session.id]=[];data={session};status=201;}
    else if(path.startsWith('/chat/session/')&&method==='GET'){const id=path.split('/').at(-1);data={session:state.sessions.find(s=>s.id===id),messages:state.messages[id]};}
    else if(path==='/chat/message'&&method==='POST'){const crisis=/crise|suic/i.test(input.text),reply=crisis?'Situação de crise detetada. Procura apoio humano e usa o SOS se houver perigo.':'O assistente de IA está temporariamente indisponível. Podes procurar apoio humano.';const source=crisis?'safety':'fallback';state.messages[input.sessionId].push({direction:'user',text:input.text,source:'user'},{direction:crisis?'safety':'assistant',text:reply,source});data={reply,source,type:crisis?'crisis':'unavailable'};}
    else if(path==='/sos/contacts')data={contacts:[{name:'Emergência 112',number:'112',purpose:'Perigo imediato'},{name:'SNS 24',number:'808242424',purpose:'Aconselhamento em saúde'},{name:'Linha 1411',number:'1411',purpose:'Apoio psicológico'}],trusted:state.trusted};
    else if(path==='/sos/trust-contact'&&method==='PUT'){state.trusted=input;data=input;}
    else if(path==='/sos/trigger'){state.sosLogs++;data={logged:true};}
    else if(path==='/emergency-file'&&method==='GET')data={data:state.emergency};
    else if(path==='/emergency-file'&&method==='PUT'){state.emergency=input;data={saved:true};}
    else if(path==='/sos/post-flow')data={id:crypto.randomUUID()};
    else if(path==='/techniques')data={items:[]};
    else if(path==='/reminders'&&method==='GET')data=state.reminder;
    else if(path==='/reminders'&&method==='PUT'){state.reminder=input;data=input;}
    else if(path==='/resources')data={items:[{id:crypto.randomUUID(),name:'Apoio local',kind:'Apoio',council:'Funchal',phone:null,website:null,description:'Apoio de teste',verified_at:null}]};
    else if(path==='/community/posts'&&method==='GET')data={items:state.posts};
    else if(path==='/community/posts'&&method==='POST'){const post={id:crypto.randomUUID(),...input,status:'pending',created_at:new Date().toISOString()};state.posts.push(post);data={post};status=201;}
    else if(path.match(/^\/community\/posts\/.+\/report$/))data={reported:true};
    else {status=404;data={error:'Rota de teste não definida: '+path};}
    await route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)});
  });
  return state;
}

async function register(page){
  await page.goto(BASE);
  await page.getByRole('button',{name:'Entrar',exact:true}).click();
  await page.getByRole('button',{name:'Criar conta',exact:true}).click();
  await page.getByLabel('Nome ou pseudónimo').fill('Pessoa de Teste');
  await page.getByLabel('Email').fill('pedro-teste@example.org');
  await page.getByLabel('Palavra-passe').fill('PalavraPasse1234!');
  await page.getByRole('button',{name:'Criar conta',exact:true}).click();
  await page.getByRole('heading',{name:/Olá, Pessoa/}).waitFor();
}

test('registo, consentimentos, chat, crise, registo emocional e painel',async(t)=>{
  if(!browser)return t.skip('Navegador indisponível: '+browserProblem);
  const page=await browser.newPage();const state=await mockApi(page);
  await register(page);
  const nav=page.getByRole('navigation',{name:'Navegação principal'});
  await nav.getByRole('button',{name:'Chat'}).click();
  await page.getByText('Antes de continuares').waitFor();
  await page.getByRole('button',{name:'Autorizo estas finalidades'}).click();
  assert.equal(state.consents.health,true);assert.equal(state.consents.chat,true);
  await page.getByRole('button',{name:/Quero apenas desabafar/}).click();
  await page.locator('#chat-message').fill('Estou muito cansado');
  await page.locator('#chat-message').press('Enter');
  await page.getByText('Assistente de IA indisponível',{exact:true}).waitFor();
  await page.locator('#chat-message').fill('Estou em crise');
  await page.getByRole('button',{name:/Enviar/}).click();
  await page.getByText('Possível situação de crise').waitFor();
  await page.getByRole('button',{name:'Nova conversa'}).click();
  await page.getByRole('button',{name:/Conversa de/}).first().waitFor();
  await nav.getByRole('button',{name:'Registar'}).click();
  await page.getByRole('button',{name:'Como está o teu humor?: 4 de 5'}).click();
  await page.getByRole('button',{name:'Quanto stress sentes?: 3 de 5'}).click();
  await page.getByRole('button',{name:'Guardar registo'}).click();
  await page.getByRole('heading',{name:'Registo concluído'}).waitFor();
  await page.getByRole('button',{name:'Ver o meu progresso'}).click();
  await page.getByText('Registos dos últimos 12 meses').waitFor();
  assert.equal(state.moods.length,1);
  await page.getByRole('button',{name:'Mês'}).click();
  assert.equal(new URL(page.url()).pathname,'/analytics');
  await page.close();
});

test('preferências, lembretes, emergência, ficha com PIN, comunidade e exportação',async(t)=>{
  if(!browser)return t.skip('Navegador indisponível: '+browserProblem);
  const page=await browser.newPage();const state=await mockApi(page);
  await register(page);
  await page.getByRole('navigation',{name:'Outras opções'}).getByRole('button',{name:'Lembretes'}).click();
  await page.getByRole('button',{name:'Testar lembrete agora'}).click();
  await page.getByText('Está na hora de fazer uma pausa!').waitFor();
  await page.getByRole('button',{name:'Fechar'}).click();
  await page.getByRole('button',{name:'Guardar preferência'}).click();
  assert.equal(state.reminder.time_of_day,'21:00');
  await page.getByRole('button',{name:'Abrir SOS',exact:true}).click();
  await page.getByRole('button',{name:'Definir'}).click();
  await page.getByLabel('Nome',{exact:true}).fill('Contacto Teste');
  await page.getByLabel('Telemóvel').fill('+351 900 000 000');
  await page.getByRole('button',{name:'Guardar contacto'}).click();
  await page.getByText('Contacto Teste').waitFor();
  await page.getByRole('button',{name:'Abrir ficha'}).click();
  await page.getByLabel('Nome ou referência opcional').fill('Pessoa A');
  await page.getByRole('button',{name:'Guardar no servidor'}).click();
  assert.equal(state.emergency.person,'Pessoa A');
  await page.getByLabel('PIN para cifrar/desbloquear').fill('123456789');
  await page.getByRole('button',{name:'Guardar cópia offline'}).click();
  await page.getByLabel('PIN para cifrar/desbloquear').fill('123456789');
  await page.getByRole('button',{name:'Desbloquear cópia'}).click();
  await page.getByRole('heading',{name:'Ficha desbloqueada (offline)'}).waitFor();
  await page.getByRole('navigation',{name:'Outras opções'}).getByRole('button',{name:'Comunidade'}).click();
  await page.getByRole('button',{name:'Conceder consentimento'}).click();
  await page.getByLabel('A tua mensagem').fill('Experiência de teste');
  await page.getByRole('button',{name:'Enviar para moderação'}).click();
  await page.getByText('Pendente de moderação').waitFor();
  await page.getByRole('navigation',{name:'Outras opções'}).getByRole('button',{name:'Conta e privacidade'}).click();
  await page.getByLabel('Nome ou pseudónimo').fill('Nome Atualizado');
  await page.getByRole('button',{name:'Guardar preferências'}).click();
  assert.equal(state.user.display_name,'Nome Atualizado');
  await page.getByRole('button',{name:/Privacidade e consentimentos/}).click();
  const downloadPromise=page.waitForEvent('download');
  await page.getByRole('button',{name:'Descarregar os meus dados'}).click();
  const download=await downloadPromise;
  assert.match(download.suggestedFilename(),/exportacao\.json/);
  await page.close();
});

test('micro-pausas e recursos continuam acessíveis sem API; ecrã móvel não transborda',async(t)=>{
  if(!browser)return t.skip('Navegador indisponível: '+browserProblem);
  const page=await browser.newPage({viewport:{width:390,height:844}});
  await mockApi(page,{offline:true});
  await page.goto(BASE+'/techniques');
  await page.getByText('As 16 técnicas incluídas na aplicação').waitFor();
  assert.equal(await page.locator('.tech-card').count(),16);
  await page.getByRole('button',{name:'Noite',exact:true}).click();
  assert.equal(await page.locator('.tech-card').count(),12);
  await page.locator('.tech-card').first().click();
  assert.equal(await page.locator('.tech-card').count(),0);
  await page.getByRole('timer').waitFor();
  await page.getByRole('button',{name:'Ⅱ Pausar'}).click();
  await page.getByRole('button',{name:'▶ Retomar'}).click();
  await page.getByRole('button',{name:'← Voltar às micro-pausas'}).click();
  assert.equal(await page.locator('.tech-card').count(),12);
  await page.getByRole('navigation',{name:'Navegação móvel'}).getByRole('button',{name:'Recursos'}).click();
  await page.getByText('Não foi possível obter o catálogo').waitFor();
  assert.equal(await page.locator('.resource-card').count(),3);
  const width=await page.evaluate(()=>[document.documentElement.scrollWidth,window.innerWidth]);
  assert.ok(width[0]<=width[1]+2,'Conteúdo excede a largura móvel: '+width);
  await page.getByRole('button',{name:'Abrir SOS'}).first().click().catch(async()=>{await page.getByRole('button',{name:'Abrir SOS',exact:true}).click();});
  await page.getByRole('heading',{name:'Precisas de ajuda agora?'}).waitFor();
  assert.equal(await page.locator('a[href^="tel:"],a[href^="sms:"]').count(),0);
  await page.getByRole('button',{name:'Simular chamada para 112'}).click();
  await page.getByText('Modo de demonstração: nenhuma chamada foi efetuada para 112.').waitFor();
  await page.close();
});
