import test,{before,after,afterEach} from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import React from 'react';

const dom=new JSDOM('<!doctype html><html><head></head><body></body></html>',{url:'http://localhost/'});
const win=dom.window;
for(const name of ['window','document','location','history','sessionStorage','localStorage','HTMLElement','HTMLInputElement','HTMLFormElement','Event','MouseEvent','MutationObserver','Node']){
  Object.defineProperty(globalThis,name,{configurable:true,value:name==='window'?win:(win as any)[name]});
}
Object.defineProperty(globalThis,'navigator',{configurable:true,value:win.navigator});
Object.defineProperty(globalThis,'addEventListener',{configurable:true,value:win.addEventListener.bind(win)});
Object.defineProperty(globalThis,'removeEventListener',{configurable:true,value:win.removeEventListener.bind(win)});
Object.defineProperty(globalThis,'dispatchEvent',{configurable:true,value:win.dispatchEvent.bind(win)});
win.scrollTo=()=>{};
(globalThis as any).IS_REACT_ACT_ENVIRONMENT=true;

let App:any,render:any,screen:any,within:any,waitFor:any,cleanup:any,fireEvent:any,act:any,setToken:any;
before(async()=>{
  ({default:App}=await import('../src/App.tsx'));
  ({render,screen,within,waitFor,cleanup,fireEvent,act}=await import('@testing-library/react'));
  ({setToken}=await import('../src/api.ts'));
});
afterEach(()=>{cleanup?.();setToken?.('');win.localStorage.clear();win.history.replaceState({},'','/');});
after(()=>win.close());

const id='11111111-1111-4111-8111-111111111111';
function mockBackend(config:{offline?:boolean}={}){
  const state:any={
    user:{id,email:'teste@example.org',display_name:'Cuidada Teste',role:'caregiver',dark_mode:false,font_scale:1},
    consent:{health:false,chat:false,community:false},moods:[],chatMessages:[],sessionId:'22222222-2222-4222-8222-222222222222',
    trusted:null,emergency:{},reminder:{enabled:false,time_of_day:'21:00',minutes:2},posts:[],adminResources:[]
  };
  globalThis.fetch=async(input:RequestInfo|URL,options:RequestInit={})=>{
    const path=new URL(String(input),'http://localhost').pathname.replace('/api/v1','');
    if(config.offline&&['/techniques','/resources'].includes(path))throw new Error('offline');
    const body=options.body?JSON.parse(String(options.body)):{};
    const method=options.method||'GET';
    let data:any={},status=200;
    if(path==='/auth/register'||path==='/auth/login')data={user:state.user,token:'test-token'};
    else if(path==='/users/me'&&method==='GET')data=state.user;
    else if(path==='/users/me'&&method==='PATCH'){if(body.name!==undefined)state.user.display_name=body.name;if(body.dark_mode!==undefined)state.user.dark_mode=body.dark_mode;if(body.font_scale!==undefined)state.user.font_scale=body.font_scale;data=state.user;}
    else if(path==='/consent'&&method==='GET')data={items:Object.entries(state.consent).map(([purpose,granted])=>({purpose,granted}))};
    else if(path==='/consent'&&method==='PUT'){state.consent[body.purpose]=body.granted;data=body;}
    else if(path==='/mood/history')data={items:state.moods};
    else if(path==='/mood/check-in'){state.moods.unshift({id:'mood-1',...body,created_at:new Date().toISOString()});data={alert:null};}
    else if(path==='/analytics/timeline')data={series:state.moods.map((m:any)=>({date:'2026-11-16',mood:m.mood,stress:m.stress,wellbeing:m.wellbeing,count:1})),total:state.moods.length};
    else if(path==='/analytics/heatmap')data={total:state.moods.length,needed:7-state.moods.length,cells:[],top:[]};
    else if(path==='/alerts/preventive')data={items:[]};
    else if(path==='/chat/history')data={items:[]};
    else if(path==='/chat/session'&&method==='POST')data={session:{id:state.sessionId,mode:body.mode}};
    else if(path==='/chat/message'){state.chatMessages.push(body.text);data=/crise/i.test(body.text)?{type:'crisis',source:'safety',reply:'Procura ajuda humana imediatamente.'}:{type:'unavailable',source:'fallback',reply:'IA temporariamente indisponível.'};}
    else if(path==='/sos/contacts')data={contacts:[{name:'Emergência 112',number:'112',purpose:'Perigo imediato'},{name:'SNS 24',number:'808242424',purpose:'Apoio'},{name:'Linha 1411',number:'1411',purpose:'Prevenção do suicídio'}],trusted:state.trusted};
    else if(path==='/sos/trust-contact'){state.trusted=body;data=body;}
    else if(path==='/emergency-file'&&method==='GET')data={data:state.emergency};
    else if(path==='/emergency-file'&&method==='PUT'){state.emergency=body;data={saved:true};}
    else if(path==='/reminders'&&method==='GET')data=state.reminder;
    else if(path==='/reminders'&&method==='PUT'){state.reminder=body;data=body;}
    else if(path==='/techniques')data={items:[]};
    else if(path==='/resources')data={items:[]};
    else if(path==='/community/posts'&&method==='GET')data={items:state.posts};
    else if(path==='/community/posts'&&method==='POST'){state.posts=[{id:'post-1',status:'pending',created_at:new Date().toISOString(),...body}];data={post:state.posts[0]};}
    else if(path==='/admin/resources'&&method==='GET')data={items:state.adminResources};
    else if(path==='/admin/resources'&&method==='POST'){const resource={id:'resource-1',...body};state.adminResources.push(resource);data=resource;}
    else if(path.startsWith('/admin/resources/')&&method==='PATCH'){const resource=state.adminResources.find((x:any)=>x.id===path.split('/').at(-1));Object.assign(resource,body);data=resource;}
    else if(path==='/admin/community'&&method==='GET')data={items:state.posts};
    else if(path.startsWith('/admin/community/')&&method==='PATCH'){const post=state.posts.find((x:any)=>x.id===path.split('/').at(-1));Object.assign(post,body);data=post;}
    else if(path==='/admin/sos-contacts')data={items:[]};
    else if(path==='/users/me/export')data={profile:state.user};
    else if(path==='/sos/post-flow')data={id:'flow-1'};
    else {status=404;data={error:'Rota mock desconhecida: '+path};}
    return {ok:status<400,status,json:async()=>data} as Response;
  };
  setToken('test-token');
  return state;
}

test('consentimento explícito desbloqueia o chat, a falha da IA e o botão de crise',async()=>{
  const state=mockBackend();
  render(<App/>);
  const nav=await screen.findByRole('navigation',{name:'Navegação principal'});
  fireEvent.click(within(nav).getByRole('button',{name:'Chat'}));
  await screen.findByText('Antes de continuares');
  fireEvent.click(screen.getByRole('button',{name:'Autorizo estas finalidades'}));
  await screen.findByRole('button',{name:/Quero apenas desabafar/});
  assert.equal(state.consent.health,true);assert.equal(state.consent.chat,true);
  fireEvent.click(screen.getByRole('button',{name:/Quero apenas desabafar/}));
  const input=await screen.findByPlaceholderText('Escreve ao teu ritmo…');
  fireEvent.change(input,{target:{value:'Olá'}});
  fireEvent.click(screen.getByRole('button',{name:/Enviar/}));
  await screen.findByText('Assistente de IA indisponível');
  assert.deepEqual(state.chatMessages,['Olá']);
  fireEvent.change(input,{target:{value:'Estou em crise'}});
  fireEvent.click(screen.getByRole('button',{name:/Enviar/}));
  await screen.findByText('Possível situação de crise');
  fireEvent.click(screen.getByRole('button',{name:'Nova conversa'}));
  await screen.findByRole('button',{name:/Quero apenas desabafar/});
});

test('registo emocional guarda valores, abre painel e muda período',async()=>{
  const state=mockBackend();
  render(<App/>);
  const nav=await screen.findByRole('navigation',{name:'Navegação principal'});
  fireEvent.click(within(nav).getByRole('button',{name:'Registar'}));
  await screen.findByText('Antes de continuares');
  fireEvent.click(screen.getByRole('button',{name:'Autorizo estas finalidades'}));
  await screen.findByRole('button',{name:'Como está o teu humor?: 4 de 5'});
  fireEvent.click(screen.getByRole('button',{name:'Como está o teu humor?: 4 de 5'}));
  fireEvent.click(screen.getByRole('button',{name:'Quanto stress sentes?: 3 de 5'}));
  fireEvent.click(screen.getByRole('button',{name:'Guardar registo'}));
  await screen.findByRole('heading',{name:'Registo concluído'});
  assert.equal(state.moods[0].mood,4);
  fireEvent.click(screen.getByRole('button',{name:'Ver o meu progresso'}));
  await screen.findByText('Registos dos últimos 12 meses');
  await screen.findByRole('img',{name:/Gráfico de humor/});
  await act(async()=>{fireEvent.click(screen.getByRole('button',{name:'Mês'}));});
  assert.equal(win.location.pathname,'/analytics');
});

test('SOS abre e permite guardar contacto e ficha, sem acionar chamadas',async()=>{
  const state=mockBackend();
  render(<App/>);
  const sos=await screen.findByRole('button',{name:'Abrir SOS'});
  fireEvent.click(sos);
  await screen.findByRole('heading',{name:'Precisas de ajuda agora?'});
  fireEvent.click(screen.getByRole('button',{name:'Definir'}));
  fireEvent.change(screen.getByLabelText('Nome',{exact:true}),{target:{value:'Amiga Teste'}});
  fireEvent.change(screen.getByLabelText('Telemóvel'),{target:{value:'+351 900 000 000'}});
  fireEvent.click(screen.getByRole('button',{name:'Guardar contacto'}));
  await screen.findByText('Amiga Teste');
  assert.equal(state.trusted.name,'Amiga Teste');
  fireEvent.click(screen.getByRole('button',{name:'Abrir ficha'}));
  await screen.findByRole('button',{name:'Guardar no servidor'});
  fireEvent.change(screen.getByLabelText('Nome ou referência opcional'),{target:{value:'Pessoa fictícia'}});
  fireEvent.click(screen.getByRole('button',{name:'Guardar no servidor'}));
  await waitFor(()=>assert.equal(state.emergency.person,'Pessoa fictícia'));
  const pin=screen.getByLabelText('PIN para cifrar/desbloquear');
  fireEvent.change(pin,{target:{value:'12345678'}});
  fireEvent.click(screen.getByRole('button',{name:'Guardar cópia offline'}));
  await screen.findByText('Cópia cifrada para consulta offline guardada neste dispositivo.');
  fireEvent.change(pin,{target:{value:'12345678'}});
  fireEvent.click(screen.getByRole('button',{name:'Desbloquear cópia'}));
  await screen.findByRole('heading',{name:'Ficha desbloqueada (offline)'});
});

test('SOS, recursos e SMS simulam ações sem abrir ligações telefónicas',async()=>{
  mockBackend({offline:true});
  render(<App/>);
  fireEvent.click(await screen.findByRole('button',{name:'Abrir SOS'}));
  await screen.findByRole('heading',{name:'Precisas de ajuda agora?'});
  assert.equal(document.querySelectorAll('a[href^="tel:"],a[href^="sms:"]').length,0);
  fireEvent.click(screen.getByRole('button',{name:'Simular chamada para 112'}));
  await screen.findByText('Modo de demonstração: nenhuma chamada foi efetuada para 112.');

  fireEvent.click(screen.getByRole('button',{name:'Definir'}));
  fireEvent.change(screen.getByLabelText('Nome',{exact:true}),{target:{value:'Contacto de Teste'}});
  fireEvent.change(screen.getByLabelText('Telemóvel'),{target:{value:'900000000'}});
  fireEvent.click(screen.getByRole('button',{name:'Guardar contacto'}));
  await screen.findByRole('button',{name:'Simular SMS de apoio'});
  fireEvent.click(screen.getByRole('button',{name:'Simular SMS de apoio'}));
  await screen.findByText('Modo de demonstração: nenhum SMS foi aberto ou enviado.');
  assert.equal(document.querySelectorAll('a[href^="tel:"],a[href^="sms:"]').length,0);

  const nav=screen.getByRole('navigation',{name:'Navegação principal'});
  fireEvent.click(within(nav).getByRole('button',{name:'Recursos'}));
  await screen.findByText(/Não foi possível obter o catálogo do servidor/);
  const call=screen.getAllByRole('button',{name:'Simular chamada'})[0];
  fireEvent.click(call);
  await screen.findByText(/Modo de demonstração: nenhuma chamada foi efetuada para/);
  assert.equal(document.querySelectorAll('a[href^="tel:"],a[href^="sms:"]').length,0);
});

test('lembretes guardam preferência e permitem testar o aviso',async()=>{
  const state=mockBackend();
  render(<App/>);
  const nav=await screen.findByRole('navigation',{name:'Outras opções'});
  fireEvent.click(within(nav).getByRole('button',{name:'Lembretes'}));
  await screen.findByRole('button',{name:'Guardar preferência'});
  fireEvent.click(screen.getByRole('button',{name:'Testar lembrete agora'}));
  await screen.findByText('Está na hora de fazer uma pausa!');
  fireEvent.click(screen.getByRole('button',{name:'Fechar'}));
  fireEvent.click(screen.getByRole('button',{name:'Guardar preferência'}));
  await waitFor(()=>assert.equal(state.reminder.time_of_day,'21:00'));
  await screen.findByText('Preferência guardada com sucesso!');
  fireEvent.click(screen.getByLabelText('Hora preferida'));
  fireEvent.change(screen.getByLabelText('Hora preferida'),{target:{value:'20:30'}});
  assert.equal(screen.queryByText('Preferência guardada com sucesso!'),null);
  fireEvent.click(screen.getByRole('button',{name:'Guardar preferência'}));
  await waitFor(()=>assert.equal(state.reminder.time_of_day,'20:30'));
  await screen.findByText('Preferência guardada com sucesso!');
  await screen.findByText('Os lembretes ficaram desativados.');
  fireEvent.click(screen.getByRole('checkbox',{name:/Quero receber um lembrete/}));
  assert.equal(screen.queryByText('Preferência guardada com sucesso!'),null);
  fireEvent.click(screen.getByRole('button',{name:'Guardar preferência'}));
  await waitFor(()=>assert.equal(state.reminder.enabled,true));
  await screen.findByText(/O teu lembrete ficou definido para as 20:30/);
});

test('técnicas de apoio mantêm botões e filtros quando a API falha',async()=>{
  mockBackend({offline:true});
  win.history.replaceState({},'','/techniques');
  render(<App/>);
  await screen.findByText(/As 16 técnicas incluídas/);
  assert.equal(document.querySelectorAll('.tech-card').length,16);
  fireEvent.click(screen.getByRole('button',{name:'Noite'}));
  // Noite inclui técnicas noturnas e as disponíveis a qualquer hora.
  assert.equal(document.querySelectorAll('.tech-card').length,12);
  fireEvent.click(document.querySelector('.tech-card')!);
  await screen.findByText('PAUSA GUIADA');
  assert.equal(document.querySelectorAll('.tech-card').length,0,'A grelha deixa de aparecer durante a pausa');
  assert.equal(screen.getByRole('timer').textContent,'02:00');
  assert.equal(screen.getByRole('progressbar',{name:'Progresso da micro-pausa'}).getAttribute('aria-valuenow'),'0');
  assert.ok(screen.getByText('Este momento é teu. Não precisas de fazer mais nada agora.'));
  fireEvent.click(screen.getByRole('button',{name:'Ⅱ Pausar'}));
  assert.ok(screen.getByText('Ⅱ Temporizador em pausa'));
  fireEvent.click(screen.getByRole('button',{name:'▶ Retomar'}));
  fireEvent.click(screen.getByRole('button',{name:'↻ Recomeçar'}));
  assert.equal(screen.getByRole('timer').textContent,'02:00');
  fireEvent.click(screen.getByRole('button',{name:'← Voltar às micro-pausas'}));
  assert.equal(document.querySelectorAll('.tech-card').length,12);
});

test('micro-pausa muda frases e passos ao longo do tempo, permite pausa e termina automaticamente',async()=>{
  mockBackend({offline:true});
  win.history.replaceState({},'','/techniques');
  render(<App/>);
  await screen.findByText(/As 16 técnicas incluídas/);
  const originalNow=Date.now;
  let virtualNow=originalNow();
  try{
    Date.now=()=>virtualNow;
    fireEvent.click(document.querySelector('.tech-card')!);
    assert.equal(screen.getByRole('timer').textContent,'02:00');
    virtualNow+=21_000;
    await act(async()=>{await new Promise(resolve=>setTimeout(resolve,350));});
    assert.equal(screen.getByRole('timer').textContent,'01:39');
    assert.ok(screen.getByText('O teu descanso também merece espaço.'));
    virtualNow+=40_000;
    await act(async()=>{await new Promise(resolve=>setTimeout(resolve,350));});
    assert.equal(screen.getByRole('timer').textContent,'00:59');
    assert.match(document.querySelector('.pause-guide-heading')?.textContent||'',/PASSO 2 DE 3/);
    fireEvent.click(screen.getByRole('button',{name:'Ⅱ Pausar'}));
    virtualNow+=30_000;
    await act(async()=>{await new Promise(resolve=>setTimeout(resolve,350));});
    assert.equal(screen.getByRole('timer').textContent,'00:59','Pausar deve congelar o tempo');
    fireEvent.click(screen.getByRole('button',{name:'▶ Retomar'}));
    virtualNow+=65_000;
    await act(async()=>{await new Promise(resolve=>setTimeout(resolve,350));});
    await screen.findByRole('heading',{name:'Pausa concluída!'});
    fireEvent.click(screen.getByRole('button',{name:'Repetir exercício'}));
    assert.equal(screen.getByRole('timer').textContent,'02:00');
    fireEvent.click(screen.getByRole('button',{name:'Terminar antes do tempo'}));
    assert.equal(document.querySelectorAll('.tech-card').length,16);
  }finally{Date.now=originalNow;}
});

test('começar pausa no lembrete inicia diretamente um temporizador com a duração escolhida',async()=>{
  mockBackend();
  render(<App/>);
  const nav=await screen.findByRole('navigation',{name:'Outras opções'});
  fireEvent.click(within(nav).getByRole('button',{name:'Lembretes'}));
  await screen.findByRole('button',{name:'Guardar preferência'});
  fireEvent.change(screen.getByLabelText('Duração da pausa'),{target:{value:'3'}});
  fireEvent.click(screen.getByRole('button',{name:'Testar lembrete agora'}));
  fireEvent.click(screen.getByRole('button',{name:'Começar pausa'}));
  await screen.findByText('PAUSA GUIADA');
  assert.equal(screen.getByRole('timer').textContent,'03:00');
  assert.equal(document.querySelectorAll('.tech-card').length,0);
});

test('comunidade, perfil, privacidade e exportação respondem às ações',async()=>{
  const state=mockBackend();
  render(<App/>);
  const nav=await screen.findByRole('navigation',{name:'Outras opções'});
  fireEvent.click(within(nav).getByRole('button',{name:'Comunidade'}));
  await screen.findByRole('button',{name:'Conceder consentimento'});
  fireEvent.click(screen.getByRole('button',{name:'Conceder consentimento'}));
  await screen.findByLabelText('A tua mensagem');
  fireEvent.change(screen.getByLabelText('A tua mensagem'),{target:{value:'Uma experiência fictícia para moderação'}});
  fireEvent.click(screen.getByRole('button',{name:'Enviar para moderação'}));
  await screen.findByText('Pendente de moderação');
  assert.equal(state.posts.length,1);
  fireEvent.click(within(nav).getByRole('button',{name:'Conta e privacidade'}));
  await screen.findByRole('button',{name:'Guardar preferências'});
  fireEvent.change(screen.getByLabelText('Nome ou pseudónimo'),{target:{value:'Nome Preferido'}});
  fireEvent.click(screen.getByRole('button',{name:'Guardar preferências'}));
  await waitFor(()=>assert.equal(state.user.display_name,'Nome Preferido'));
  fireEvent.click(screen.getByRole('button',{name:/Privacidade e consentimentos/}));
  const health=await screen.findByRole('switch',{name:/Registos emocionais/});
  fireEvent.click(health);
  await waitFor(()=>assert.equal(state.consent.health,true));
  (win.HTMLAnchorElement.prototype as any).click=()=>{}; // Em JSDOM apenas; navegador real descarrega o JSON.
  fireEvent.click(screen.getByRole('button',{name:'Descarregar os meus dados'}));
  await screen.findByText(/Exportação preparada/);
});

test('botão de lua alterna o tema e sincroniza com a preferência da conta',async()=>{
  const state=mockBackend();
  render(<App/>);
  const darkButton=await screen.findByRole('button',{name:'Ativar modo escuro'});
  fireEvent.click(darkButton);
  assert.equal(document.documentElement.dataset.theme,'dark');
  assert.equal(localStorage.getItem('cqc_theme'),'dark');
  await waitFor(()=>assert.equal(state.user.dark_mode,true));
  const nav=screen.getByRole('navigation',{name:'Outras opções'});
  fireEvent.click(within(nav).getByRole('button',{name:'Conta e privacidade'}));
  const profileCheckbox=await screen.findByRole('checkbox',{name:'Ativar modo noite'});
  assert.equal((profileCheckbox as HTMLInputElement).checked,true);
  const lightButton=screen.getByRole('button',{name:'Ativar modo claro'});
  await waitFor(()=>assert.equal((lightButton as HTMLButtonElement).disabled,false));
  fireEvent.click(lightButton);
  await waitFor(()=>assert.equal(state.user.dark_mode,false));
  assert.equal(document.documentElement.dataset.theme,'light');
  assert.equal(localStorage.getItem('cqc_theme'),'light');
  assert.equal((profileCheckbox as HTMLInputElement).checked,false);
});

test('modo escuro funciona sem sessão e mantém-se ao reabrir o site',async()=>{
  mockBackend();setToken('');
  render(<App/>);
  fireEvent.click(screen.getByRole('button',{name:'Ativar modo escuro'}));
  assert.equal(document.documentElement.dataset.theme,'dark');
  cleanup();
  render(<App/>);
  assert.ok(screen.getByRole('button',{name:'Ativar modo claro'}));
  assert.equal(document.documentElement.dataset.theme,'dark');
});

test('recursos apresentam contactos incluídos se o servidor não responder',async()=>{
  mockBackend({offline:true});
  win.history.replaceState({},'','/resources');
  render(<App/>);
  await screen.findByText(/Não foi possível obter o catálogo do servidor/);
  assert.equal(document.querySelectorAll('.resource-card').length,3);
  const select=screen.getByLabelText('Tipo de recurso');
  fireEvent.change(select,{target:{value:'Saúde'}});
  assert.equal(document.querySelectorAll('.resource-card').length,1);
});

test('registo e login têm formulários e navegação operacionais',async()=>{
  mockBackend();setToken('');
  render(<App/>);
  fireEvent.click(screen.getByRole('button',{name:'Entrar'}));
  await screen.findByRole('heading',{name:'Que bom ter-te de volta'});
  fireEvent.click(screen.getByRole('button',{name:'Criar conta'}));
  await screen.findByRole('heading',{name:'Criar conta'});
  fireEvent.change(screen.getByLabelText('Nome ou pseudónimo'),{target:{value:'Cuidada Teste'}});
  fireEvent.change(screen.getByLabelText('Email'),{target:{value:'teste@example.org'}});
  fireEvent.change(screen.getByLabelText('Palavra-passe'),{target:{value:'PalavraPasse1234!'}});
  fireEvent.click(screen.getByRole('button',{name:'Criar conta'}));
  await screen.findByRole('heading',{name:/Olá, Cuidada/});
});

test('administração permite criar e ocultar recursos e moderar publicações',async()=>{
  const state=mockBackend();state.user.role='admin';
  state.posts=[{id:'post-1',nickname:'Pessoa Anónima',body:'Publicação de teste',status:'pending',created_at:new Date().toISOString()}];
  render(<App/>);
  const nav=await screen.findByRole('navigation',{name:'Outras opções'});
  fireEvent.click(within(nav).getByRole('button',{name:'Administração'}));
  await screen.findByRole('button',{name:'Criar recurso'});
  fireEvent.change(screen.getByLabelText('Nome',{exact:true}),{target:{value:'Associação Fictícia'}});
  fireEvent.change(screen.getByLabelText('Site HTTPS (opcional)'),{target:{value:'https://example.org'}});
  fireEvent.click(screen.getByRole('button',{name:'Criar recurso'}));
  await screen.findByText('Associação Fictícia');
  assert.equal(state.adminResources.length,1);
  const resourcesList=document.querySelectorAll('.admin-list')[1];
  fireEvent.click(within(resourcesList).getByRole('button',{name:'Ocultar',exact:true}));
  await waitFor(()=>assert.equal(state.adminResources[0].active,false));
  fireEvent.click(within(resourcesList).getByRole('button',{name:'Publicar',exact:true}));
  await waitFor(()=>assert.equal(state.adminResources[0].active,true));
  fireEvent.click(screen.getByRole('button',{name:'Aprovar'}));
  await waitFor(()=>assert.equal(state.posts[0].status,'approved'));
});
