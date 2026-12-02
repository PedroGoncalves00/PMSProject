import {useEffect,useMemo,useRef,useState,type CSSProperties,type FormEvent,type ReactNode} from 'react';
import {api,getToken,setToken} from './api';
import Care from './Care';
import {clearOfflineEmergency,hasOfflineEmergency,loadOfflineEmergency,saveOfflineEmergency} from './offline';
import {offlineTechniques} from './offline-techniques';
import type {Alert,Message,Mood,Page,Resource,Technique,User} from './types';

type Base={go:(p:Page)=>void;user:User|null;notify:(v:string,kind?:'error'|'success')=>void};
const pages:Page[]=['home','chat','mood','analytics','sos','emergency','post-sos','techniques','reminders','resources','community','profile','privacy','admin','login','register','care'];
const PHONE=[{label:'Emergência 112',number:'112',detail:'Perigo imediato',className:'danger'},{label:'SNS 24',number:'808242424',detail:'Orientação em saúde',className:''},{label:'Linha 1411',number:'1411',detail:'Apoio e prevenção do suicídio',className:''}];
const today=(d:string|Date)=>new Date(d).toLocaleDateString('pt-PT',{day:'2-digit',month:'short',year:'numeric'});
const niceTime=(d:string)=>new Date(d).toLocaleString('pt-PT',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'});
const msg=(e:unknown)=>e instanceof Error?e.message:String(e);
type ConsentPurpose='health'|'chat'|'community';
const CONSENT_LABEL:Record<ConsentPurpose,string>={health:'Registos de saúde emocional',chat:'Conversa com o assistente',community:'Partilha na comunidade'};
const QUICK_PAUSE_KEY='cqc_quick_pause_minutes';
const RELAX_MESSAGES=[
  'Este momento é teu. Não precisas de fazer mais nada agora.',
  'O teu descanso também merece espaço.',
  'Respira ao teu ritmo. Não há pressa.',
  'Podes abrandar, mesmo que seja só por um instante.',
  'Não tens de resolver tudo neste momento.',
  'Uma pequena pausa também é uma forma de cuidar.',
  'Repara no que está à tua volta, sem julgamentos.',
  'Deixa os ombros descansar, se te for confortável.',
  'Está tudo bem em fazer as coisas um passo de cada vez.',
  'Leva contigo esta sensação de tranquilidade.'
];
const formatPauseTime=(seconds:number)=>`${Math.floor(seconds/60).toString().padStart(2,'0')}:${(seconds%60).toString().padStart(2,'0')}`;
const startQuickPause=(go:(p:Page)=>void,minutes:number)=>{try{sessionStorage.setItem(QUICK_PAUSE_KEY,String(minutes));}catch{}go('techniques');};
const glyph:Record<string,string>={home:'⌂',chat:'◉',mood:'♡',analytics:'▥',sos:'✚',resources:'✦',profile:'◌',privacy:'⊙',techniques:'◈',reminders:'◷',community:'♧',admin:'⚙',care:'♥',emergency:'▤','post-sos':'☀'};
function Icon({name}:{name:string}){return <span className="ico" aria-hidden="true">{glyph[name]||'•'}</span>}
function Panel({children,className=''}:{children:ReactNode;className?:string}){return <div className={`panel ${className}`}>{children}</div>}
function Button({children,onClick,variant='primary',disabled=false,type='button',className=''}:{children:ReactNode;onClick?:()=>void;variant?:'primary'|'outline'|'soft'|'danger';disabled?:boolean;type?:'button'|'submit';className?:string}){return <button className={`btn btn-${variant} ${className}`} type={type} disabled={disabled} onClick={onClick}>{children}</button>}
function Field({label,value,onChange,type='text',placeholder='',required=false,maxLength}:{label:string;value:string;onChange:(v:string)=>void;type?:string;placeholder?:string;required?:boolean;maxLength?:number}){return <label className="field"><span>{label}</span><input type={type} value={value} onChange={e=>onChange(e.target.value)} placeholder={placeholder} required={required} maxLength={maxLength}/></label>}
function SectionTitle({eyebrow,title,desc}:{eyebrow?:string;title:string;desc?:string}){return <div className="section-head">{eyebrow&&<p className="eyebrow">{eyebrow}</p>}<h1>{title}</h1>{desc&&<p className="lead">{desc}</p>}</div>}
function Empty({title,body,action}:{title:string;body:string;action?:ReactNode}){return <div className="empty"><span className="empty-illustration">✦</span><h3>{title}</h3><p>{body}</p>{action}</div>}

export default function App(){
  const [page,setPage]=useState<Page>(()=>{const route=location.pathname.slice(1) as Page;return pages.includes(route)?route:'home';});
  const [user,setUser]=useState<User|null>(null);const [boot,setBoot]=useState(Boolean(getToken()));
  const [darkMode,setDarkMode]=useState(()=>{try{return localStorage.getItem('cqc_theme')==='dark';}catch{return false;}});
  const [themeSaving,setThemeSaving]=useState(false);
  const [online,setOnline]=useState(navigator.onLine);const [notice,setNotice]=useState<{text:string;kind:string}|null>(null);
  const [reminderOpen,setReminderOpen]=useState(false);
  const [reminderMinutes,setReminderMinutes]=useState(2);
  const notify=(text:string,kind:'error'|'success'='success')=>{setNotice({text,kind});};
  const go=(p:Page)=>{history.pushState({page:p},'',`/${p==='home'?'':p}`);setPage(p);window.scrollTo({top:0,behavior:'smooth'});setNotice(null);};
  useEffect(()=>{
    const pop=()=>{const p=location.pathname.slice(1) as Page;setPage(pages.includes(p)?p:'home');};
    const yes=()=>setOnline(true),no=()=>setOnline(false);addEventListener('popstate',pop);addEventListener('online',yes);addEventListener('offline',no);
    return()=>{removeEventListener('popstate',pop);removeEventListener('online',yes);removeEventListener('offline',no);};
  },[]);
  useEffect(()=>{if(!getToken()){setBoot(false);return;}api<User>('/users/me').then(u=>setUser(u)).catch(()=>{setToken('');setUser(null);}).finally(()=>setBoot(false));},[]);
  useEffect(()=>{const expired=()=>{setUser(null);go('login');notify('A sessão expirou. Inicia sessão novamente.','error');};addEventListener('cqc-auth-expired',expired);return()=>removeEventListener('cqc-auth-expired',expired);},[]);
  useEffect(()=>{if(user)setDarkMode(!!user.dark_mode);},[user?.id,user?.dark_mode]);
  useEffect(()=>{document.documentElement.dataset.theme=darkMode?'dark':'light';try{localStorage.setItem('cqc_theme',darkMode?'dark':'light');}catch{}},[darkMode]);
  useEffect(()=>{document.documentElement.style.fontSize=`${(user?.font_scale||1)*16}px`;},[user?.font_scale]);
  useEffect(()=>{
    if(!user||user.role==='dependent'){setReminderOpen(false);return;}
    let active=true;let preference:{enabled:boolean;time_of_day:string}|null=null;
    const check=()=>{if(!active||!preference?.enabled)return;
      const now=new Date(),parts=preference.time_of_day.slice(0,5).split(':').map(Number);
      const minutesSince=(now.getHours()*60+now.getMinutes())-(parts[0]*60+parts[1]);
      // Ao voltar à aplicação, permite um pequeno atraso se o navegador suspendeu temporizadores.
      if(minutesSince<0||minutesSince>30)return;
      const date=[now.getFullYear(),now.getMonth()+1,now.getDate()].join('-'),key=`cqc_reminder_seen_${user.id}`;
      try{if(localStorage.getItem(key)===date)return;localStorage.setItem(key,date);}catch{}
      setReminderOpen(true);
    };
    const refresh=()=>api<{enabled:boolean;time_of_day:string;minutes:number}>('/reminders').then(x=>{if(active){preference=x;setReminderMinutes(x.minutes);check();}}).catch(()=>{});
    refresh();const timer=window.setInterval(check,15000);addEventListener('cqc-reminders-updated',refresh);document.addEventListener('visibilitychange',check);
    return()=>{active=false;clearInterval(timer);removeEventListener('cqc-reminders-updated',refresh);document.removeEventListener('visibilitychange',check);};
  },[user?.id]);
  const logout=()=>{setToken('');setUser(null);go('home');notify('Sessão terminada.');};
  const toggleDarkMode=async()=>{
    if(themeSaving)return;
    const next=!darkMode;
    setDarkMode(next);
    if(!user)return;
    setUser(previous=>previous?{...previous,dark_mode:next}:previous);
    setThemeSaving(true);
    try{await api('/users/me',{method:'PATCH',data:{dark_mode:next}});}
    catch{notify('O tema foi alterado neste dispositivo, mas não foi possível guardar a preferência na conta.','error');}
    finally{setThemeSaving(false);}
  };
  const base={go,user,notify};
  const restricted= !['home','sos','emergency','resources','techniques','login','register'].includes(page);
  let content:ReactNode;
  if(boot)content=<div className="loading"><span className="spinner"/> A carregar...</div>;
  else if(restricted&&!user)content=<Panel><Empty title="Inicia sessão" body="Para utilizar esta funcionalidade, inicia sessão. O ecrã SOS continua disponível sem conta." action={<Button onClick={()=>go('login')}>Iniciar sessão</Button>}/></Panel>;
  else if(user?.role==='dependent'&&!['home','care','sos','resources','profile','privacy','login','register'].includes(page))content=<Panel><Empty title="Área da pessoa cuidada" body="Podes registar o teu bem-estar na tua área." action={<Button onClick={()=>go('care')}>O meu bem-estar</Button>}/></Panel>;
  else switch(page){
    case'login':case'register':content=<AuthPage key={page} {...base} kind={page} setUser={setUser}/>;break;
    case'home':content=user?.role==='dependent'?<Care key={user.id} user={user} notify={notify}/>:<Home {...base}/>;break;
    case'care':content=user?<Care key={user.id} user={user} notify={notify}/>:null;break;
    case'chat':content=<ConsentGate {...base} purposes={['health','chat']}><Chat {...base}/></ConsentGate>;break;
    case'mood':content=<ConsentGate {...base} purposes={['health']}><MoodPage {...base}/></ConsentGate>;break;
    case'analytics':content=<ConsentGate {...base} purposes={['health']}><Analytics {...base}/></ConsentGate>;break;
    case'sos':content=<Sos {...base} online={online}/>;break;
    case'emergency':content=<Emergency {...base} online={online}/>;break;
    case'post-sos':content=<PostSOS {...base}/>;break;
    case'techniques':content=<Techniques {...base}/>;break;
    case'reminders':content=<Reminders {...base}/>;break;
    case'resources':content=<Resources {...base}/>;break;
    case'community':content=<Community {...base}/>;break;
    case'profile':content=<Profile {...base} setUser={setUser} logout={logout}/>;break;
    case'privacy':content=<Privacy {...base} logout={logout}/>;break;
    case'admin':content=user?.role==='admin'?<Admin {...base}/>:<Empty title="Acesso reservado" body="Área disponível apenas para administradores."/>;break;
    default:content=<Home {...base}/>;
  }
  const nav:[Page,string][]=user?.role==='dependent'?[['home','Início'],['care','Bem-estar'],['resources','Recursos'],['profile','Conta']]:[['home','Início'],['chat','Chat'],['mood','Registar'],['analytics','Painel'],...(user?.role==='caregiver'?([['care','Pessoa cuidada']] as [Page,string][]):[]),['resources','Recursos']];
  const otherNav:[Page,string][]=user?.role==='dependent'?[['privacy','Privacidade']]:[['techniques','Micro-pausas'],['reminders','Lembretes'],['community','Comunidade'],['profile','Conta e privacidade']];
  return <div className="app-shell">
    <aside className="sidebar">
      <button className="brand" onClick={()=>go('home')}><span className="brand-mark">♡</span><span><strong>Cuidar de<br/>Quem Cuida</strong><small>Um espaço para ti</small></span></button>
      <p className="side-label">O TEU ESPAÇO</p>
      <nav aria-label="Navegação principal">{nav.map(([id,label])=><button key={id} aria-current={page===id?'page':undefined} onClick={()=>go(id)} className={`nav-item ${page===id?'selected':''}`}><Icon name={id}/>{label}</button>)}</nav>
      <p className="side-label">MAIS APOIO</p>
      <nav aria-label="Outras opções">{otherNav.map(([id,label])=><button key={id} aria-current={page===id?'page':undefined} onClick={()=>go(id)} className={`nav-item ${page===id?'selected':''}`}><Icon name={id}/>{label}</button>)}{user?.role==='admin'&&<button onClick={()=>go('admin')} className="nav-item"><Icon name="admin"/>Administração</button>}</nav>
      <div className="side-bottom"><div className="online-status"><span className={online?'status-dot':'status-dot offline'}/>{online?'Ligação disponível':'Sem ligação de dados'}</div><p>O botão SOS está sempre acessível, mesmo sem sessão.</p></div>
    </aside>
    <div className="main-area">
      <header className="topbar"><div className="top-left"><span className="top-mark">♡</span><span className="top-app">Cuidar de Quem Cuida</span><span className="top-tag">MVP académico</span></div><div className="top-actions">{!online&&<span className="offline-chip">Sem internet</span>}<button className="theme-toggle" type="button" onClick={toggleDarkMode} disabled={themeSaving} aria-label={darkMode?'Ativar modo claro':'Ativar modo escuro'} title={darkMode?'Ativar modo claro':'Ativar modo escuro'} aria-pressed={darkMode}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{darkMode?<><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/></>:<path d="M20.5 14.7A8.7 8.7 0 0 1 9.3 3.5 8.7 8.7 0 1 0 20.5 14.7Z"/>}</svg></button>{user?<button className="account-chip" onClick={()=>go('profile')} aria-label="Abrir perfil">{user.display_name.charAt(0).toUpperCase()}</button>:<button className="text-link" onClick={()=>go('login')}>Entrar</button>}<button className="sos-shortcut" onClick={()=>go('sos')} aria-label="Abrir SOS"><Icon name="sos"/> SOS</button></div></header>
      {notice&&<div className={`toast ${notice.kind}`} role="status">{notice.text}<button aria-label="Fechar mensagem" onClick={()=>setNotice(null)}>×</button></div>}
      {reminderOpen&&<div className="reminder-banner" role="status"><div><strong>Chegou a hora da tua pausa.</strong><p>Se te for possível, reserva uns minutos para cuidar de ti.</p></div><Button variant="soft" onClick={()=>{setReminderOpen(false);startQuickPause(go,reminderMinutes);}}>Começar pausa</Button><button className="subtle-link" onClick={()=>setReminderOpen(false)}>Agora não</button></div>}
      <main className="content" id="conteudo">{content}</main>
      <footer className="site-footer">Plataforma experimental de apoio emocional. Não substitui profissionais de saúde nem serviços de emergência.</footer>
    </div>
    <nav className="mobile-nav" aria-label="Navegação móvel">{nav.map(([id,label])=><button key={id} className={page===id?'current':''} onClick={()=>go(id)} aria-label={label}><Icon name={id}/><span>{label}</span></button>)}</nav>
  </div>;
}

function ConsentGate({go,notify,purposes,children}:Base&{purposes:ConsentPurpose[];children:ReactNode}){
  const [granted,setGranted]=useState<ConsentPurpose[]|null>(null);
  const [error,setError]=useState('');const[busy,setBusy]=useState(false);
  const refresh=()=>api<{items:{purpose:ConsentPurpose;granted:boolean}[]}>('/consent')
    .then(r=>{setGranted(r.items.filter(x=>x.granted).map(x=>x.purpose));setError('');})
    .catch(e=>{setGranted([]);setError(msg(e));});
  useEffect(()=>{refresh();},[]);
  const missing=purposes.filter(p=>!granted?.includes(p));
  const authorize=async()=>{setBusy(true);setError('');try{
    for(const purpose of missing)await api('/consent',{method:'PUT',data:{purpose,granted:true}});
    await refresh();notify('Consentimentos guardados. Podes continuar.');
  }catch(e){await refresh();setError(msg(e));}finally{setBusy(false);}};
  if(granted===null)return <Panel><div className="loading"><span className="spinner"/> A verificar consentimentos…</div></Panel>;
  if(!missing.length)return <>{children}</>;
  return <Panel className="form-narrow"><p className="eyebrow">PRIVACIDADE EM PRIMEIRO LUGAR</p><h2>Antes de continuares</h2>
    <p>Esta funcionalidade utiliza informação pessoal e necessita da tua autorização explícita para:</p>
    <ul>{missing.map(p=><li key={p}>{CONSENT_LABEL[p]}</li>)}</ul>
    <p className="muted">A autorização é opcional e pode ser revogada a qualquer momento em Privacidade. Não precisas de a conceder para utilizar o SOS.</p>
    {error&&<p className="form-error" role="alert">{error}</p>}
    <div className="button-row"><Button disabled={busy} onClick={authorize}>{busy?'A guardar…':'Autorizo estas finalidades'}</Button>
      <Button variant="outline" onClick={()=>go('privacy')}>Gerir consentimentos</Button></div>
  </Panel>;
}

function AuthPage({go,notify,kind,setUser}:Base&{kind:'login'|'register';setUser:(u:User)=>void}){
  const [name,setName]=useState('');const [email,setEmail]=useState('');const [accountRole,setAccountRole]=useState<'caregiver'|'dependent'>('caregiver');const[pass,setPass]=useState('');const[busy,setBusy]=useState(false);const[error,setError]=useState('');
  const submit=async(e:FormEvent)=>{e.preventDefault();setBusy(true);setError('');try{
    const body=kind==='register'?{name,email,password:pass,role:accountRole}:{email,password:pass};
    const r=await api<{user:User;token:string}>(`/auth/${kind==='register'?'register':'login'}`,{method:'POST',data:body});setToken(r.token);setUser(r.user);go('home');notify('Bem-vindo/a! Confirma os consentimentos antes de registar dados de saúde.');
  }catch(err){setError(msg(err));}finally{setBusy(false);}};
  return <div className="auth-layout"><div className="auth-art"><div className="ambient-orb">♡</div><p className="eyebrow">UM LUGAR SEGURO</p><h1>Cuidar dos outros começa também por cuidar de ti.</h1><p>Um momento para respirar, organizar o que sentes e encontrar apoio, ao teu ritmo.</p></div>
  <Panel className="auth-card"><p className="eyebrow">A TUA CONTA</p><h2>{kind==='register'?'Criar conta':'Que bom ter-te de volta'}</h2><p className="muted">{kind==='register'?'Podes usar um nome fictício. Escolhe o tipo de conta que corresponde ao teu papel.':'Inicia sessão para encontrares os teus registos e conversas.'}</p><form onSubmit={submit} className="form-stack">{kind==='register'&&<label className="field"><span>Tipo de conta</span><select value={accountRole} onChange={e=>setAccountRole(e.target.value as 'caregiver'|'dependent')}><option value="caregiver">Cuidador informal</option><option value="dependent">Pessoa cuidada</option></select></label>}{kind==='register'&&<Field label="Nome ou pseudónimo" value={name} onChange={setName} maxLength={80} required/>}<Field label="Email" value={email} onChange={setEmail} type="email" required/><Field label="Palavra-passe" value={pass} onChange={setPass} type="password" required/>{kind==='register'&&<small className="muted">Mínimo de 10 caracteres. A informação de saúde exige consentimento separado.</small>}{error&&<p className="form-error" role="alert">{error}</p>}<Button type="submit" disabled={busy}>{busy?'A processar…':kind==='register'?'Criar conta':'Entrar na minha conta'}</Button></form><div className="auth-switch">{kind==='register'?'Já tens conta?':'Ainda não tens conta?'} <button className="inline-link" onClick={()=>go(kind==='register'?'login':'register')}>{kind==='register'?'Iniciar sessão':'Criar conta'}</button></div><button onClick={()=>go('sos')} className="subtle-link">Precisas de ajuda urgente? Abrir SOS</button></Panel></div>;
}
function Home({go,user}:Base){
  const [last,setLast]=useState<Mood|null>(null);const [alert,setAlert]=useState<Alert|null>(null);
  useEffect(()=>{if(!user)return;api<{items:Mood[]}>('/mood/history').then(r=>setLast(r.items[0]||null)).catch(()=>{});api<{items:Alert[]}>('/alerts/preventive').then(r=>setAlert(r.items[0]||null)).catch(()=>{});},[user]);
  return <><div className="hero"><div><p className="eyebrow">UM MOMENTO PARA TI <span className="mini-star">✦</span></p><h1>{user?`Olá, ${user.display_name.split(' ')[0]}.`:'Olá, bem-vindo/a.'}<br/><em>Como te sentes hoje?</em></h1><p>Mesmo nos dias mais exigentes, mereces ser ouvido/a. Estamos aqui para te ajudar a encontrar um momento de calma.</p><div className="hero-buttons"><Button onClick={()=>go(user?'chat':'login')}><Icon name="chat"/> Falar agora</Button><Button onClick={()=>go(user?'mood':'login')} variant="outline"><Icon name="mood"/> Registar como me sinto</Button></div></div><div className="hero-figure" aria-hidden="true"><div className="shape-blob"><span className="heart-drawing">♡</span><span className="shape-stars">✧ ✦</span></div><div className="quote-bubble">Um passo de cada vez.</div></div></div>
  {user?.role==='caregiver'&&<Panel className="care-home-link"><div><p className="eyebrow">ACOMPANHAMENTO</p><h2>Pessoa cuidada</h2><p className="muted">Consulta registos de bem-estar, evolução e observações das pessoas associadas.</p></div><Button onClick={()=>go('care')}>Ver acompanhamento →</Button></Panel>}
  {alert&&<Panel className="attention-panel"><span className="accent-dot"/><div><strong>Uma pausa pode fazer diferença</strong><p>{alert.text}</p></div><Button variant="soft" onClick={()=>go('techniques')}>Explorar pausas</Button></Panel>}
  <div className="content-heading"><div><p className="eyebrow">O TEU BEM-ESTAR</p><h2>Pequenos passos, ao teu ritmo</h2></div></div>
  <div className="feature-grid"><button className="feature feature-chat" onClick={()=>go(user?'chat':'login')}><span className="feature-icon"><Icon name="chat"/></span><span className="feature-text"><strong>Preciso de desabafar</strong><small>Um espaço para seres ouvido/a, sem julgamentos.</small><span className="feature-cta">Começar conversa <b>→</b></span></span></button><button className="feature feature-mood" onClick={()=>go(user?'mood':'login')}><span className="feature-icon"><Icon name="mood"/></span><span className="feature-text"><strong>Como me sinto?</strong><small>Regista o teu estado emocional em poucos segundos.</small><span className="feature-cta">Fazer registo <b>→</b></span></span></button><button className="feature feature-stats" onClick={()=>go(user?'analytics':'login')}><span className="feature-icon"><Icon name="analytics"/></span><span className="feature-text"><strong>O meu progresso</strong><small>Conhece melhor os teus padrões ao longo do tempo.</small><span className="feature-cta">Ver evolução <b>→</b></span></span></button></div>
  <div className="bottom-grid"><Panel className="summary-panel"><p className="eyebrow">O TEU ÚLTIMO REGISTO</p>{last?<><h3>Obrigado por cuidares de ti.</h3><p className="muted">Registado a {niceTime(last.created_at)}</p><div className="rating-summary"><span>Humor <strong>{last.mood}/5</strong></span><span>Stress <strong>{last.stress}/5</strong></span></div></>:<Empty title="Ainda não há registos" body="Começa com um check-in breve, sem pressão." action={<Button variant="outline" onClick={()=>go(user?'mood':'login')}>Fazer primeiro registo</Button>}/>}</Panel><Panel className="calm-panel"><div className="calm-art">☾</div><p className="eyebrow">UMA PAUSA É PERMITIDA</p><h3>Respira. Não tens de resolver tudo agora.</h3><p className="muted">Experimenta uma pausa de 1 a 3 minutos.</p><Button variant="soft" onClick={()=>go('techniques')}>Explorar micro-pausas</Button></Panel></div>
  <div className="help-strip"><span>✚</span><div><strong>Precisas de ajuda imediata?</strong><p>O ecrã SOS reúne contactos de apoio e está acessível mesmo sem login.</p></div><Button variant="danger" onClick={()=>go('sos')}>Abrir SOS</Button></div></>;
}
function Chat({go,notify}:Base){
  const [session,setSession]=useState('');const[mode,setMode]=useState<'listen'|'suggest'>('listen');const [text,setText]=useState('');const [messages,setMessages]=useState<Message[]>([]);const [busy,setBusy]=useState(false);const[error,setError]=useState('');const[safety,setSafety]=useState<'crisis'|'dependent'|''>('');const[history,setHistory]=useState<{id:string;created_at:string}[]>([]);
  const [historyError,setHistoryError]=useState(false);const[unavailable,setUnavailable]=useState(false);
  const refresh=()=>api<{items:{id:string;created_at:string}[]}>('/chat/history').then(x=>{setHistory(x.items);setHistoryError(false);}).catch(()=>setHistoryError(true));
  useEffect(()=>{refresh();},[]);
  const start=async(m:'listen'|'suggest')=>{setBusy(true);setError('');try{const r=await api<{session:{id:string}}>('/chat/session',{method:'POST',data:{mode:m}});setMode(m);setSession(r.session.id);setSafety('');setUnavailable(false);setMessages([{direction:'assistant',text:'Olá. Sou um assistente virtual de apoio emocional e não substituo pessoas ou profissionais de saúde. Estou aqui para te ouvir. Como estás hoje?'}]);refresh();}catch(e){setError(msg(e));}finally{setBusy(false);}};
  const open=async(id:string)=>{setError('');setBusy(true);try{const r=await api<{session:{mode:'listen'|'suggest'};messages:Message[]}>(`/chat/session/${id}`);setSession(id);setMode(r.session.mode);setMessages([{direction:'assistant',text:'Sou um assistente virtual de apoio emocional, não um profissional de saúde.'},...r.messages]);setSafety('');setUnavailable(r.messages.at(-1)?.source==='fallback');}catch(e){setError(msg(e));}finally{setBusy(false);}};
  const send=async(e:FormEvent)=>{e.preventDefault();if(!text.trim()||busy||!session)return;const sent=text.trim();setText('');setMessages(x=>[...x,{direction:'user',text:sent}]);setBusy(true);setError('');setUnavailable(false);try{const r=await api<{reply:string;type:string;source:string}>('/chat/message',{method:'POST',data:{sessionId:session,text:sent}});setMessages(x=>[...x,{direction:r.source==='safety'?'safety':'assistant',text:r.reply,source:r.source}]);setUnavailable(r.type==='unavailable');if(r.type==='crisis'||r.type==='dependent')setSafety(r.type);}catch(err){setMessages(x=>x.slice(0,-1));setText(sent);setError(`Não foi possível enviar a mensagem. Podes tentar novamente. ${msg(err)}`);}finally{setBusy(false);}};
  return <><SectionTitle eyebrow="UM ESPAÇO PARA DESABAFAR" title="Falar faz bem." desc="Um assistente virtual que procura escutar sem julgar. A conversa não substitui apoio profissional."/>
  {!session?<div className="two-col">
    <Panel className="chat-entry">
      <div className="large-soft-icon">♡</div><h2>O que precisas neste momento?</h2>
      <p>Escolhe como queres começar. Podes mudar de ideias a qualquer momento.</p>
      <button className="choice-card" onClick={()=>start('listen')} disabled={busy}><strong>Quero apenas desabafar</strong><small>Um espaço de escuta, sem sugestões não pedidas.</small><b>→</b></button>
      <button className="choice-card" onClick={()=>start('suggest')} disabled={busy}><strong>Gostava de receber uma sugestão</strong><small>Escuta e técnicas breves, se forem úteis para ti.</small><b>→</b></button>
      {error&&<p className="form-error" role="alert">{error}</p>}
    </Panel>
    <Panel><h3>Conversas anteriores</h3><p className="muted">As conversas são guardadas durante um máximo de 90 dias.</p>
      {historyError&&<div className="info-box">Não foi possível carregar o histórico. <Button variant="outline" onClick={refresh}>Tentar novamente</Button></div>}
      {!historyError&&(history.length===0?<p className="muted">Ainda não existem conversas.</p>:<div className="history-list">{history.map(h=><button key={h.id} disabled={busy} onClick={()=>open(h.id)}>Conversa de {niceTime(h.created_at)} <span>→</span></button>)}</div>)}
      <div className="info-box">Se a IA estiver indisponível, verás uma mensagem de contingência e os contactos de apoio. Não são simuladas respostas de IA.</div>
    </Panel>
  </div>:<div className="chat-layout">
    <Panel className="chat-main">
      <div className="chat-toolbar"><div><strong><span className="small-avatar">♡</span> Assistente virtual</strong><p className="muted">{mode==='listen'?'Modo: escuta':'Modo: escuta e sugestões'}</p></div>
        <Button variant="outline" disabled={busy} onClick={()=>{setSession('');setMessages([]);setSafety('');setUnavailable(false);setError('');}}>Nova conversa</Button>
      </div>
      <div className="messages" role="log" aria-live="polite">{messages.map((m,i)=><div key={i} className={`bubble ${m.direction==='user'?'mine':m.direction==='safety'?'safety':''}`}><span className="bubble-author">{m.direction==='user'?'Tu':m.direction==='safety'?'Aviso de segurança':'Assistente virtual'}</span><p>{m.text}</p>{m.source==='fallback'&&<small>Mensagem predefinida — sem resposta da IA</small>}</div>)}{busy&&<div className="bubble"><span className="spinner"/> A processar…</div>}</div>
      {safety&&<div className="safety-actions"><strong>{safety==='dependent'?'Possível emergência médica':'Possível situação de crise'}</strong><p>Esta classificação automática é experimental. Se houver perigo imediato, utiliza os contactos de emergência.</p><Button variant="danger" onClick={()=>go('sos')}>Abrir SOS e contactos</Button></div>}
      {unavailable&&!safety&&<div className="info-box" role="status"><strong>Assistente de IA indisponível</strong><p>A tua mensagem foi guardada, mas não foi possível obter uma resposta da IA. Podes continuar a escrever ou procurar apoio humano.</p><Button variant="outline" onClick={()=>go('sos')}>Ver contactos de apoio</Button></div>}
      {error&&<p className="form-error" role="alert">{error}</p>}
      <form onSubmit={send} className="chat-composer"><label className="sr-only" htmlFor="chat-message">Mensagem</label>
        <textarea id="chat-message" placeholder="Escreve ao teu ritmo…" rows={2} maxLength={2000} value={text} onChange={e=>setText(e.target.value)}
          onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();e.currentTarget.form?.requestSubmit();}}}/>
        <Button type="submit" disabled={!text.trim()||busy}>Enviar ↑</Button>
      </form><p className="disclaimer">Não partilhes dados identificativos. O filtro de crise não substitui ajuda humana.</p>
    </Panel>
    <aside className="chat-side"><Panel><p className="eyebrow">PAUSA CURTA</p><h3>Precisas de um momento?</h3><p>Experimenta uma das técnicas guiadas de respiração ou orientação sensorial.</p><Button variant="soft" onClick={()=>go('techniques')}>Ver técnicas</Button></Panel><Panel><h3>Ajuda humana</h3><p>Em situações difíceis, também podes falar com serviços de apoio.</p><Button variant="outline" onClick={()=>go('sos')}>Ver contactos</Button></Panel></aside>
  </div>}
  </>;
}
function MoodPage({go,notify}:Base){
  const[mood,setMood]=useState(0);const[stress,setStress]=useState(0);const[wellbeing,setWellbeing]=useState(0);const[tags,setTags]=useState<string[]>([]);const[busy,setBusy]=useState(false);
  const [saved,setSaved]=useState(false);const OPTIONS=['Falta de descanso','Preocupação','Falta de apoio','Outro'];
  const save=async()=>{setBusy(true);try{const r=await api<{alert?:Alert}>('/mood/check-in',{method:'POST',data:{mood,stress,wellbeing:wellbeing||null,triggers:tags}});setSaved(true);notify(r.alert?'Registo guardado. Tens também uma mensagem de prevenção.':'Registo guardado. Obrigado por cuidares de ti.');}catch(e){notify(msg(e),'error');}finally{setBusy(false);}};
  return <><SectionTitle eyebrow="CHECK-IN EMOCIONAL" title={saved?'Obrigado por cuidares de ti.':'Como te sentes agora?'} desc="Um pequeno registo pode ajudar-te a reconhecer padrões ao longo do tempo. Não há respostas certas ou erradas."/>{saved?<Panel className="centered"><div className="large-soft-icon">✓</div><h2>Registo concluído</h2><p>O teu estado de ânimo foi guardado com data e hora. Podes continuar ao teu ritmo.</p><div className="button-row"><Button onClick={()=>go('analytics')}>Ver o meu progresso</Button><Button variant="outline" onClick={()=>{setMood(0);setStress(0);setWellbeing(0);setTags([]);setSaved(false);}}>Novo registo</Button></div></Panel>:<div className="checkin-layout"><Panel className="checkin-form"><div className="step-number">01 <span>COMO ESTÁS?</span></div><Scale title="Como está o teu humor?" hint="1 — Muito em baixo · 5 — Muito bem" value={mood} onChange={setMood}/><div className="form-separator"/><div className="step-number">02 <span>NÍVEL DE STRESS</span></div><Scale title="Quanto stress sentes?" hint="1 — Muito pouco · 5 — Muito elevado" value={stress} onChange={setStress}/><div className="form-separator"/><div className="step-number">03 <span>OPCIONAL</span></div><Scale title="E o teu bem-estar geral?" hint="Podes deixar em branco" value={wellbeing} onChange={setWellbeing}/><div className="form-separator"/><h3>O que pode estar a influenciar o teu dia?</h3><p className="muted">Opcional — podes selecionar várias causas.</p><div className="tag-list">{OPTIONS.map(t=><button key={t} className={`tag ${tags.includes(t)?'active':''}`} onClick={()=>setTags(x=>x.includes(t)?x.filter(y=>y!==t):[...x,t])}>{t}</button>)}</div><div className="form-actions"><Button disabled={!mood||!stress||busy} onClick={save}>{busy?'A guardar…':'Guardar registo'}</Button><small>Humor e stress são obrigatórios. Percurso mínimo: 3 toques.</small></div></Panel><Panel className="sidebar-hint"><div className="large-soft-icon">✧</div><h3>Um minuto só para ti.</h3><p>Não precisas de preencher tudo. A tua informação é privada e só é guardada com o teu consentimento.</p><p className="muted">Não há classificações nem objetivos diários obrigatórios.</p></Panel></div>}</>;
}
function Scale({title,hint,value,onChange}:{title:string;hint:string;value:number;onChange:(v:number)=>void}){return <div className="scale"><h3>{title}</h3><p className="muted">{hint}</p><div className="rating-row" role="group" aria-label={title}>{[1,2,3,4,5].map(v=><button className={v===value?'picked':''} key={v} aria-label={`${title}: ${v} de 5`} aria-pressed={value===v} onClick={()=>onChange(value===v?0:v)}>{v}</button>)}</div></div>}
function SparkChart({items,keyName}:{items:{date:string;mood:number;stress:number;wellbeing:number|null}[];keyName:'mood'|'stress'}){
  const W=650,H=200,L=30,R=15,T=20,B=32;const d=items.map((x,i)=>`${i===0?'M':'L'} ${L+(items.length<2?0:i/(items.length-1))*(W-L-R)} ${T+(5-x[keyName])*(H-T-B)/4}`).join(' ');
  return <div className="chart-wrap"><svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Gráfico de ${keyName==='mood'?'humor':'stress'}, escala de 1 a 5`}><g stroke="var(--line)" strokeWidth="1">{[1,2,3,4,5].map(v=><line key={v} x1={L} y1={T+(5-v)*(H-T-B)/4} x2={W-R} y2={T+(5-v)*(H-T-B)/4}/>)}</g><g fill="var(--muted)" fontSize="12">{[1,2,3,4,5].map(v=><text x="10" y={T+(5-v)*(H-T-B)/4+4} key={v}>{v}</text>)}</g>{items.length>0&&<path d={d} fill="none" stroke={keyName==='mood'?'#488f77':'#da8b70'} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"/>}{items.map((item,i)=><circle key={i} cx={L+(items.length<2?0:i/(items.length-1))*(W-L-R)} cy={T+(5-item[keyName])*(H-T-B)/4} r="5" fill={keyName==='mood'?'#488f77':'#da8b70'}><title>{item.date}: {item[keyName]}/5</title></circle>)}</svg><div className="axis-label"><span>{items[0]?.date||''}</span><span>{items[items.length-1]?.date||''}</span></div></div>;
}
function Analytics({go,notify}:Base){
  const[period,setPeriod]=useState<'day'|'week'|'month'>('week');const[data,setData]=useState<{series:{date:string;mood:number;stress:number;wellbeing:number|null;count:number}[];total:number}>({series:[],total:0});
  const[heat,setHeat]=useState<{total:number;needed:number;cells:{day:string;hour:number;average:number}[];top:{day:string;hour:number;average:number}[]}>({total:0,needed:7,cells:[],top:[]});const[alerts,setAlerts]=useState<Alert[]>([]);const[busy,setBusy]=useState(true);
  useEffect(()=>{setBusy(true);Promise.all([api<any>(`/analytics/timeline?period=${period}`),api<any>('/analytics/heatmap'),api<any>('/alerts/preventive')]).then(([a,b,c])=>{setData(a);setHeat(b);setAlerts(c.items||[]);}).catch(e=>notify(msg(e),'error')).finally(()=>setBusy(false));},[period]);
  const avg=(key:'mood'|'stress')=>data.series.length?(data.series.reduce((s,x)=>s+x[key],0)/data.series.length).toFixed(1):'—';
  return <><SectionTitle eyebrow="O TEU PROGRESSO" title="Conhecer os teus padrões." desc="Uma visão simples dos registos para identificares momentos mais exigentes. Estes gráficos não constituem avaliação clínica."/>
  <div className="stats-grid"><Panel className="stat-card"><span className="muted">Registos dos últimos 12 meses</span><strong>{data.total}</strong><span className="tiny-green">Ao teu ritmo</span></Panel><Panel className="stat-card"><span className="muted">Humor médio</span><strong>{avg('mood')} <small>/ 5</small></strong></Panel><Panel className="stat-card"><span className="muted">Stress médio</span><strong>{avg('stress')} <small>/ 5</small></strong></Panel></div>
  <Panel><div className="panel-heading"><div><h2>Evolução emocional</h2><p className="muted">Médias dos teus registos, não diagnósticos.</p></div><div className="segmented" role="group" aria-label="Período dos gráficos">{([['day','Dia'],['week','Semana'],['month','Mês']] as const).map(([value,label])=><button key={value} className={period===value?'active':''} onClick={()=>setPeriod(value)}>{label}</button>)}</div></div>{busy?<p>A carregar registos…</p>:data.series.length===0?<Empty title="Ainda não há dados" body="Faz um check-in para começar a observar a tua evolução." action={<Button onClick={()=>go('mood')}>Fazer check-in</Button>}/>:<><h3 className="chart-title"><span className="legend-dot mood"/> Humor</h3><SparkChart items={data.series} keyName="mood"/><h3 className="chart-title"><span className="legend-dot stress"/> Stress</h3><SparkChart items={data.series} keyName="stress"/></>}</Panel>
  <div className="two-col top-gap"><Panel><h2>Períodos de maior exaustão</h2><p className="muted">Mapa por dia e hora, disponível após 7 registos.</p>{heat.needed>0?<div className="info-box">Faltam {heat.needed} registos para apresentar o mapa de calor. O painel já mostra a evolução disponível.</div>:<><div className="heat-grid">{heat.cells.slice(0,35).map((c,i)=><div key={i} style={{opacity:Math.max(.3,c.average/5),background:`${c.average>=4?'#c16a5b':'#5d9c83'}`}} title={`${c.day}, ${c.hour}:00 — stress ${c.average}/5`}>{c.hour}h</div>)}</div><p className="muted">Períodos com maior stress médio:</p>{heat.top.map((x,i)=><p className="heat-top" key={i}>{today(x.day)}, {x.hour}h — <strong>{x.average}/5</strong></p>)}</>}</Panel><Panel><h2>Mensagens de prevenção</h2><p className="muted">Um alerta é apresentado após dois registos consecutivos de stress elevado, no máximo uma vez por dia.</p>{alerts.length?alerts.slice(0,3).map(a=><div key={a.id} className="alert-small"><span>✧</span><p>{a.text}<small>{niceTime(a.created_at)}</small></p></div>):<Empty title="Sem alertas" body="Não existem mensagens preventivas recentes."/>}<Button variant="outline" onClick={()=>go('techniques')}>Experimentar uma pausa</Button></Panel></div></>;
}

function Sos({go,user,notify,online}:Base&{online:boolean}){
  const [trusted,setTrusted]=useState<{name:string;phone:string}|null>(null);const[name,setName]=useState('');const[phone,setPhone]=useState('');const[editing,setEditing]=useState(false);
  const [contactList,setContactList]=useState(PHONE);
  useEffect(()=>{if(!online)return;api<{contacts:{name:string;number:string;purpose:string}[];trusted:{name:string;phone:string}|null}>('/sos/contacts').then(x=>{setTrusted(x.trusted);if(x.contacts?.length)setContactList(x.contacts.map(c=>({label:c.name,number:c.number,detail:c.purpose,className:c.number==='112'?'danger':''})));if(x.trusted){setName(x.trusted.name);setPhone(x.trusted.phone);}}).catch(()=>{});},[online,user]);
  const saveTrusted=async()=>{try{const r=await api<{name:string;phone:string}>('/sos/trust-contact',{method:'PUT',data:{name,phone}});setTrusted(r);setEditing(false);notify('Contacto de confiança guardado.');}catch(e){notify(msg(e),'error');}};
  const simulateCall=(number:string)=>notify(`Modo de demonstração: nenhuma chamada foi efetuada para ${number}.`);
  return <><div className="sos-hero"><p className="eyebrow">ACESSO PRIORITÁRIO · DEMONSTRAÇÃO</p><h1>Precisas de ajuda agora?</h1><p>Esta é uma aplicação académica. Os números são apresentados para consulta e os botões apenas simulam chamadas. Se existir uma emergência real, contacta os serviços de emergência fora da aplicação.</p><div className="sos-availability"><span className="status-dot"/> Ecrã consultável sem ligação de dados. Nenhum botão desta versão efetua chamadas ou envia mensagens.</div></div>
  <div className="sos-grid">{contactList.map((c,i)=><Panel key={i} className={i===0?'emergency-panel':''}><span className={`sos-icon ${i===0?'red':''}`}>{c.number==='112'?'✚':'☎'}</span><h2>{c.label}</h2><p>{c.detail}</p><Button variant={i===0?'danger':'primary'} className="full" onClick={()=>simulateCall(c.number)}>Simular chamada para {c.number==='808242424'?'808 24 24 24':c.number}</Button><p className="small-note">Demonstração: este botão nunca inicia uma chamada telefónica.</p></Panel>)}</div>
  <div className="two-col top-gap"><Panel>
    <div className="panel-heading"><div><p className="eyebrow">A TUA REDE DE APOIO</p><h2>Contacto de confiança</h2></div><Button variant="outline" onClick={()=>setEditing(!editing)}>{editing?'Fechar':trusted?'Editar':'Definir'}</Button></div>
    {editing?<div className="form-stack">
      <Field label="Nome" value={name} onChange={setName} maxLength={120}/>
      <Field label="Telemóvel" value={phone} onChange={setPhone} type="tel" maxLength={32}/>
      {user?<Button onClick={saveTrusted} disabled={!name.trim()||!phone.trim()}>Guardar contacto</Button>:<>
        <p>É necessário iniciar sessão antes de guardar um contacto.</p>
        <Button variant="outline" onClick={()=>go('login')}>Iniciar sessão para guardar</Button>
      </>}
    </div>:trusted?<><p className="contact-name">{trusted.name}</p><p className="muted">{trusted.phone}</p><Button variant="outline" className="full" onClick={()=>notify('Modo de demonstração: nenhum SMS foi aberto ou enviado.')}>Simular SMS de apoio</Button><p className="small-note">Demonstração: nenhuma aplicação de mensagens é aberta e nenhum SMS é enviado.</p></>:<p className="muted">Podes definir uma pessoa de confiança e preparar uma mensagem de pedido de apoio.</p>}
  </Panel>
  <Panel><p className="eyebrow">INFORMAÇÃO IMPORTANTE</p><h2>Ficha de emergência e Plano B</h2><p className="muted">Consulta informação opcional sobre a pessoa cuidada e o que fazer caso não possas continuar a prestar cuidados.</p><div className="button-row"><Button variant="soft" onClick={()=>go('emergency')}>Abrir ficha</Button><Button variant="outline" onClick={()=>go('post-sos')}>Acompanhamento</Button></div>{!online&&<p className="offline-chip inline">Sem internet — podes desbloquear a ficha guardada com PIN.</p>}</Panel></div>
  <Panel className="sos-footer"><strong>Nota de segurança</strong><p>Este produto académico não substitui serviços de emergência. O filtro automático de crise não está clinicamente validado. Em caso de dúvida ou perigo, procura ajuda humana diretamente.</p></Panel></>;
}
function Emergency({go,notify,online,user}:Base&{online:boolean}){
  type Data={person:string;conditions:string;allergies:string;medication:string;doctor:string;planB:string};
  const blank:Data={person:'',conditions:'',allergies:'',medication:'',doctor:'',planB:''};
  const[data,setData]=useState<Data>(blank);const[pin,setPin]=useState('');const[offlineData,setOfflineData]=useState<Data|null>(null);const[busy,setBusy]=useState(false);
  const[localSaved,setLocalSaved]=useState(hasOfflineEmergency());
  useEffect(()=>{if(!online||!user)return;api<{data:Partial<Data>}>('/emergency-file').then(r=>setData({...blank,...r.data})).catch(()=>{});},[online]);
  const update=(key:keyof Data,value:string)=>setData(v=>({...v,[key]:value}));
  const save=async()=>{setBusy(true);try{await api('/emergency-file',{method:'PUT',data});notify('Ficha e Plano B guardados no servidor.');}catch(e){notify(msg(e),'error');}finally{setBusy(false);}};
  const storeLocal=async()=>{try{await saveOfflineEmergency(data,pin);setLocalSaved(true);setPin('');notify('Cópia cifrada para consulta offline guardada neste dispositivo.');}catch(e){notify(msg(e),'error');}};
  const openLocal=async()=>{try{const v=await loadOfflineEmergency(pin);setOfflineData(v);setPin('');notify('Ficha offline desbloqueada.');}catch(e){notify(msg(e),'error');}};
  return <><SectionTitle eyebrow="PLANO DE APOIO" title="Ficha de emergência e Plano B" desc="Dados opcionais, apenas os que considerares necessários. Podes guardar uma cópia cifrada neste dispositivo para acesso offline."/>
  <div className="two-col"><Panel><h2>Ficha de emergência</h2><p className="muted">Não preenches nenhum campo obrigatório sobre a pessoa cuidada.</p><div className="form-stack"><Field label="Nome ou referência opcional" value={data.person} onChange={v=>update('person',v)}/><label className="field"><span>Condições relevantes</span><textarea value={data.conditions} onChange={e=>update('conditions',e.target.value)} rows={2}/></label><label className="field"><span>Alergias (se existirem)</span><textarea value={data.allergies} onChange={e=>update('allergies',e.target.value)} rows={2}/></label><label className="field"><span>Medicação — apenas para consulta</span><textarea value={data.medication} onChange={e=>update('medication',e.target.value)} rows={2}/></label><Field label="Médico/contacto de apoio" value={data.doctor} onChange={v=>update('doctor',v)}/><label className="field"><span>Plano B: se eu não puder cuidar</span><textarea value={data.planB} onChange={e=>update('planB',e.target.value)} rows={4} placeholder="Pessoa substituta, rotina, contactos importantes…"/></label><Button disabled={busy||!online||!user} onClick={save}>{busy?'A guardar…':'Guardar no servidor'}</Button>{(!online||!user)&&<p className="muted">Para guardar no servidor, precisas de ligação e de iniciar sessão. A cópia local cifrada pode ser consultada com o teu PIN.</p>}</div></Panel><div className="vertical-panels"><Panel><h2>Proteger uma cópia offline</h2><p className="muted">A cópia no dispositivo é cifrada com AES-GCM e uma chave derivada do PIN. Não guardamos o teu PIN. Usa pelo menos 6 caracteres e evita PINs fáceis de adivinhar.</p><Field label="PIN para cifrar/desbloquear" type="password" value={pin} onChange={setPin}/><div className="button-row"><Button variant="soft" disabled={pin.length<6} onClick={storeLocal}>Guardar cópia offline</Button><Button variant="outline" disabled={!localSaved||!pin} onClick={openLocal}>Desbloquear cópia</Button></div>{localSaved&&<button className="subtle-link" onClick={()=>{clearOfflineEmergency();setLocalSaved(false);setOfflineData(null);notify('Cópia offline eliminada deste navegador.');}}>Eliminar cópia offline</button>}</Panel>{offlineData&&<Panel className="offline-open"><h3>Ficha desbloqueada (offline)</h3>{Object.entries(offlineData).map(([k,v])=><p key={k}><strong>{({person:'Pessoa',conditions:'Condições',allergies:'Alergias',medication:'Medicação',doctor:'Médico',planB:'Plano B'} as any)[k]}:</strong> {v||'—'}</p>)}</Panel>}<Panel><h3>Importante</h3><p className="muted">A ficha não é enviada automaticamente a hospitais ou contactos. Evita guardar dados desnecessários. A consulta offline só funciona depois de guardares a cópia neste navegador e depois de a aplicação ter sido aberta online.</p><Button variant="outline" onClick={()=>go('sos')}>Voltar ao SOS</Button></Panel></div></div></>;
}
function PostSOS({go,notify}:Base){const[happened,setHappened]=useState('');const[feeling,setFeeling]=useState('');const[next,setNext]=useState('');const[done,setDone]=useState(false);const[busy,setBusy]=useState(false);
  const save=async()=>{if(busy||![happened,feeling,next].some(x=>x.trim()))return;setBusy(true);try{await api('/sos/post-flow',{method:'POST',data:{happened,feeling,next_step:next}});setDone(true);notify('Acompanhamento guardado.');}catch(e){notify(msg(e),'error');}finally{setBusy(false);}};
  return <><SectionTitle eyebrow="DEPOIS DE UM MOMENTO DIFÍCIL" title="Como estás agora?" desc="Se quiseres, reserva alguns minutos para refletir. Este acompanhamento é opcional e não constitui aconselhamento clínico."/><Panel className="form-narrow">{done?<Empty title="Obrigado por partilhares" body="Podes voltar ao teu ritmo quando quiseres." action={<Button onClick={()=>go('home')}>Voltar ao início</Button>}/>:<div className="form-stack"><label className="field"><span>O que aconteceu?</span><textarea rows={3} value={happened} onChange={e=>setHappened(e.target.value)} maxLength={500}/></label><label className="field"><span>Como te sentes agora?</span><textarea rows={3} value={feeling} onChange={e=>setFeeling(e.target.value)} maxLength={500}/></label><label className="field"><span>Qual pode ser um pequeno próximo passo?</span><textarea rows={3} value={next} onChange={e=>setNext(e.target.value)} maxLength={500}/></label><Button disabled={busy||![happened,feeling,next].some(x=>x.trim())} onClick={save}>{busy?'A guardar…':'Guardar reflexão'}</Button></div>}</Panel></>;
}
function Techniques({notify}:Base){
  const[items,setItems]=useState<Technique[]>([]);
  const[active,setActive]=useState<Technique|null>(null);
  const[filter,setFilter]=useState('todas');
  const[offline,setOffline]=useState(false);
  const[remaining,setRemaining]=useState(0);
  const[status,setStatus]=useState<'running'|'paused'|'finished'>('paused');
  const[session,setSession]=useState(0);
  const deadline=useRef(0);
  const begin=(technique:Technique)=>{setActive(technique);setRemaining(technique.minutes*60);setStatus('running');setSession(n=>n+1);};

  useEffect(()=>{
    setItems(offlineTechniques);
    try{
      const quick=sessionStorage.getItem(QUICK_PAUSE_KEY);
      if(quick!==null){sessionStorage.removeItem(QUICK_PAUSE_KEY);const minutes=Number(quick);const technique=offlineTechniques[0];begin({...technique,minutes:[1,2,3].includes(minutes)?minutes:technique.minutes});}
    }catch{}
    api<{items:Technique[]}>('/techniques').then(x=>{setItems(x.items);setOffline(false);}).catch(()=>setOffline(true));
  },[]);
  useEffect(()=>{if(active)window.scrollTo({top:0,behavior:'smooth'});},[active?.id]);
  useEffect(()=>{
    if(!active||status!=='running')return;
    deadline.current=Date.now()+remaining*1000;
    const tick=()=>{
      const left=Math.max(0,Math.ceil((deadline.current-Date.now())/1000));
      setRemaining(left);
      if(left===0)setStatus('finished');
    };
    const timer=window.setInterval(tick,250);
    document.addEventListener('visibilitychange',tick);
    return()=>{window.clearInterval(timer);document.removeEventListener('visibilitychange',tick);};
  },[active?.id,status,session]);

  const picked=items.filter(t=>filter==='todas'||t.time===filter||t.time==='qualquer');
  if(active){
    const total=active.minutes*60;
    const elapsed=Math.max(0,total-remaining);
    const percent=Math.min(100,Math.round(elapsed/total*100));
    const stepIndex=Math.min(active.steps.length-1,Math.floor(elapsed/total*active.steps.length));
    const messageIndex=Math.floor(elapsed/20)%RELAX_MESSAGES.length;
    const pause=()=>{const left=Math.max(0,Math.ceil((deadline.current-Date.now())/1000));setRemaining(left);setStatus(left>0?'paused':'finished');};
    const restart=()=>{setRemaining(total);setStatus('running');setSession(n=>n+1);};
    if(status==='finished')return <div className="pause-session">
      <section className="pause-complete" role="status">
        <span className="pause-complete-badge" aria-hidden="true">✓</span>
        <p className="eyebrow">UM MOMENTO SÓ TEU</p>
        <h1>Pausa concluída!</h1>
        <p>Reservaste {active.minutes} {active.minutes===1?'minuto':'minutos'} para ti. Cada pequeno momento de descanso conta.</p>
        <div className="button-row pause-controls"><Button onClick={()=>{setActive(null);notify('Pausa concluída. Espero que tenha sido um momento tranquilo.');}}>Ver outras micro-pausas</Button><Button variant="outline" onClick={restart}>Repetir exercício</Button></div>
      </section>
    </div>;
    return <div className="pause-session">
      <div className="pause-top"><Button variant="outline" onClick={()=>setActive(null)}>← Voltar às micro-pausas</Button><span className={`pause-state ${status==='paused'?'is-paused':''}`} aria-live="polite">{status==='running'?'● Pausa a decorrer':'Ⅱ Temporizador em pausa'}</span></div>
      <section className={`pause-ambient ${status==='paused'?'is-paused':''}`} aria-label={`Pausa guiada: ${active.title}`}>
        <p className="eyebrow">PAUSA GUIADA</p>
        <h1>{active.title}</h1>
        <p className="pause-subtitle">Segue ao teu ritmo. As mensagens e os passos mudam automaticamente.</p>
        <div className="pause-timer" style={{'--pause-progress':`${percent}%`} as CSSProperties} role="progressbar" aria-label="Progresso da micro-pausa" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
          <div className="pause-timer-inner"><span className="pause-timer-glyph" aria-hidden="true">✦</span><strong role="timer" aria-live="off" aria-label={`Tempo restante: ${formatPauseTime(remaining)}`}>{formatPauseTime(remaining)}</strong><small>tempo restante</small></div>
        </div>
        <div className="pause-quote" aria-live="polite" aria-atomic="true"><span aria-hidden="true">“</span><p key={messageIndex}>{RELAX_MESSAGES[messageIndex]}</p></div>
        <div className="button-row pause-controls"><Button onClick={status==='running'?pause:()=>setStatus('running')}>{status==='running'?'Ⅱ Pausar':'▶ Retomar'}</Button><Button variant="outline" onClick={restart}>↻ Recomeçar</Button></div>
      </section>
      <div className="pause-guide-card" aria-live="polite">
        <div className="pause-guide-heading"><span>PASSO {stepIndex+1} DE {active.steps.length}</span><small>Orientação do exercício</small></div>
        <p>{active.steps[stepIndex]}</p>
        <div className="pause-step-dots" aria-hidden="true">{active.steps.map((_,index)=><span key={index} className={index<=stepIndex?'current':''}/>)}</div>
      </div>
      <button className="pause-skip" onClick={()=>setActive(null)}>Terminar antes do tempo</button>
    </div>;
  }
  return <><SectionTitle eyebrow="UM MOMENTO DE DESCANSO" title="Pequenas pausas, grande diferença." desc="Escolhe um exercício: abre-se um ecrã tranquilo com mensagens relaxantes, passos guiados e um temporizador de 1 a 3 minutos. Podes parar quando quiseres."/>{offline&&<div className="info-box" role="status">Sem acesso ao servidor. As 16 técnicas incluídas na aplicação continuam disponíveis.</div>}<div className="segmented on-line" role="group">{[['todas','Todas'],['dia','Dia'],['noite','Noite']].map(([key,label])=><button key={key} className={filter===key?'active':''} onClick={()=>setFilter(key)}>{label}</button>)}</div>
    <div className="tech-grid">{picked.map(t=><button className="tech-card" onClick={()=>begin(t)} key={t.id}><div className="tech-orb">✦</div><span className="tech-length">{t.minutes} min · {t.time==='qualquer'?'Qualquer hora':t.time}</span><strong>{t.title}</strong><span>Começar a pausa →</span></button>)}</div>
  </>;
}
function Reminders({go,notify}:Base){const[enabled,setEnabled]=useState(false);const[time,setTime]=useState('21:00');const[minutes,setMinutes]=useState(2);const[busy,setBusy]=useState(false);const[preview,setPreview]=useState(false);
  const[saved,setSaved]=useState(false);const[saveError,setSaveError]=useState('');
  useEffect(()=>{api<{enabled:boolean;time_of_day:string;minutes:number}>('/reminders').then(x=>{setEnabled(x.enabled);setTime(x.time_of_day.slice(0,5));setMinutes(x.minutes);}).catch(e=>notify(msg(e),'error'));},[]);
  const markEdited=()=>{setSaved(false);setSaveError('');};
  const save=async()=>{if(busy)return;setBusy(true);setSaved(false);setSaveError('');try{await api('/reminders',{method:'PUT',data:{enabled,time_of_day:time,minutes}});dispatchEvent(new Event('cqc-reminders-updated'));setSaved(true);}catch(e){setSaveError(msg(e));notify(msg(e),'error');}finally{setBusy(false);}};
  return <><SectionTitle eyebrow="PREVENÇÃO E BEM-ESTAR" title="Lembra-te de fazer uma pausa." desc="Configura uma preferência de lembrete, sem pressões nem penalizações."/><Panel className="form-narrow"><div className="form-stack"><label className="checkbox-row"><input type="checkbox" checked={enabled} onChange={e=>{setEnabled(e.target.checked);markEdited();}}/> Quero receber um lembrete quando tiver a aplicação aberta</label><Field label="Hora preferida" type="time" value={time} onChange={v=>{setTime(v);markEdited();}}/><label className="field"><span>Duração da pausa</span><select value={minutes} onChange={e=>{setMinutes(Number(e.target.value));markEdited();}}><option value={1}>1 minuto</option><option value={2}>2 minutos</option><option value={3}>3 minutos</option></select></label><Button disabled={busy||!time} onClick={save}>{busy?'A guardar…':'Guardar preferência'}</Button>
    {saved&&<div className="reminder-saved" role="status"><span className="reminder-saved-icon" aria-hidden="true">✓</span><div><strong>Preferência guardada com sucesso!</strong><p>{enabled?`O teu lembrete ficou definido para as ${time}, com uma pausa de ${minutes} ${minutes===1?'minuto':'minutos'}.`:'Os lembretes ficaram desativados.'}</p></div></div>}
    {saveError&&<div className="form-error" role="alert">Não foi possível guardar o lembrete: {saveError}</div>}
    <Button variant="outline" onClick={()=>setPreview(true)}>Testar lembrete agora</Button>
    {preview&&<div className="info-box" role="status"><strong>Está na hora de fazer uma pausa!</strong><p>Uma pausa de {minutes} {minutes===1?'minuto':'minutos'} pode ajudar-te a descansar.</p><div className="button-row"><Button onClick={()=>startQuickPause(go,minutes)}>Começar pausa</Button><Button variant="outline" onClick={()=>setPreview(false)}>Fechar</Button></div></div>}
    <div className="info-box"><strong>Como funciona</strong><p>Os lembretes aparecem à hora escolhida enquanto a aplicação estiver aberta. Não enviamos notificações com a aplicação fechada ou em segundo plano.</p></div><Button variant="outline" onClick={()=>go('techniques')}>Explorar micro-pausas</Button></div></Panel></>;
}
function Resources({go,notify}:Base){const[items,setItems]=useState<Resource[]>([]);const[kind,setKind]=useState('');const[council,setCouncil]=useState('');const[error,setError]=useState(false);
  const refresh=()=>api<{items:Resource[]}>('/resources').then(x=>{setItems(x.items);setError(false);}).catch(()=>{setError(true);setItems(PHONE.map((x,i)=>({id:`offline-${i}`,name:x.label,kind:i===0?'Emergência':i===1?'Saúde':'Apoio psicológico',council:'Portugal',phone:x.number,website:null,description:x.detail,verified_at:null})));});
  useEffect(()=>{refresh();},[]);
  const kinds=[...new Set(items.map(x=>x.kind))],councils=[...new Set(items.map(x=>x.council))];const visible=items.filter(x=>(!kind||x.kind===kind)&&(!council||x.council===council));
  return <><SectionTitle eyebrow="REDES DE APOIO" title="Não precisas de fazer tudo sozinho/a." desc="Encontra serviços, contactos e recursos. Confirma os horários e a informação diretamente junto das entidades."/>
  {error&&<div className="info-box" role="status">Não foi possível obter o catálogo do servidor. Estão disponíveis apenas os três contactos nacionais incluídos na aplicação. <Button variant="outline" onClick={refresh}>Tentar novamente</Button></div>}
  <Panel>
    <div className="filter-row">
      <label className="field"><span>Tipo de recurso</span><select value={kind} onChange={e=>setKind(e.target.value)}><option value="">Todos os tipos</option>{kinds.map(k=><option key={k}>{k}</option>)}</select></label>
      <label className="field"><span>Concelho / âmbito</span><select value={council} onChange={e=>setCouncil(e.target.value)}><option value="">Todas as áreas</option>{councils.map(c=><option key={c}>{c}</option>)}</select></label>
    </div>
    <div className="resource-grid">{visible.length?visible.map(r=><article key={r.id} className="resource-card">
      <span className="resource-kind">{r.kind}</span><h3>{r.name}</h3><p className="muted">{r.description}</p>
      <span className="small-note">{r.council} · {r.verified_at?`Verificado em ${today(r.verified_at)}`:'Data de verificação por confirmar'}</span>
      <div className="button-row">
        {r.phone&&<Button variant="outline" onClick={()=>notify(`Modo de demonstração: nenhuma chamada foi efetuada para ${r.phone}.`)}>Simular chamada</Button>}
        {r.website&&<a className="btn btn-soft" href={r.website} target="_blank" rel="noreferrer">Ver site oficial ↗</a>}
      </div>
    </article>):<Empty title="Sem resultados" body="Tenta outro filtro."/>}</div>
  </Panel><p className="small-note top-gap">Modo de demonstração: os botões de contacto não realizam chamadas. O catálogo contém os recursos atualmente registados na base de dados. A meta de 30 recursos locais permanece dependente da recolha e validação da equipa.</p></>;
}
function Community({user,go,notify}:Base){const[items,setItems]=useState<{id:string;nickname:string;body:string;status:string;created_at:string}[]>([]);const[nickname,setNickname]=useState(user?.display_name||'');const[body,setBody]=useState('');const[permission,setPermission]=useState(false);
  const refresh=()=>api<{items:any[]}>('/community/posts').then(x=>setItems(x.items)).catch(e=>notify(msg(e),'error'));
  useEffect(()=>{refresh();api<{items:{purpose:string;granted:boolean}[]}>('/consent').then(x=>setPermission(Boolean(x.items.find(p=>p.purpose==='community')?.granted))).catch(()=>{});},[]);
  const grant=async()=>{try{await api('/consent',{method:'PUT',data:{purpose:'community',granted:true}});setPermission(true);notify('Consentimento de comunidade registado.');}catch(e){notify(msg(e),'error');}};
  const post=async()=>{try{await api('/community/posts',{method:'POST',data:{nickname,body}});setBody('');refresh();notify('Publicação enviada para moderação. Ainda não é visível aos outros utilizadores.');}catch(e){notify(msg(e),'error');}};
  const report=async(id:string)=>{try{await api(`/community/posts/${id}/report`,{method:'POST',data:{}});notify('Denúncia registada para revisão.');}catch(e){notify(msg(e),'error');}};
  return <><SectionTitle eyebrow="JUNTOS SOMOS MAIS FORTES" title="Partilhar experiências." desc="Um espaço moderado para partilhares vivências. Usa um pseudónimo e evita publicar dados de terceiros."/><div className="two-col"><Panel><h2>Partilhar algo</h2>{!permission?<><p className="muted">Para publicar, precisas de dar um consentimento separado. Podes revogá-lo na área de privacidade.</p><Button onClick={grant}>Conceder consentimento</Button></>:<div className="form-stack"><Field label="Nome fictício" value={nickname} onChange={setNickname}/><label className="field"><span>A tua mensagem</span><textarea rows={6} maxLength={1200} value={body} onChange={e=>setBody(e.target.value)} placeholder="Uma experiência, um conselho de organização, uma palavra de apoio…"/></label><Button disabled={!nickname.trim()||!body.trim()} onClick={post}>Enviar para moderação</Button></div>}<p className="small-note">As mensagens não são publicadas automaticamente. O sistema não oferece chat privado entre membros.</p></Panel><Panel><h2>Vivências partilhadas</h2>{items.length===0?<Empty title="Ainda não há publicações" body="O espaço será preenchido quando existirem contribuições aprovadas."/>:items.map(p=><article className="post" key={p.id}><div><strong>{p.nickname}</strong><span>{today(p.created_at)}</span></div><p>{p.body}</p>{p.status!=='approved'?<span className="pending">Pendente de moderação</span>:<button className="subtle-link" onClick={()=>report(p.id)}>Denunciar publicação</button>}</article>)}</Panel></div></>;
}
function Profile({user,setUser,go,notify,logout}:Base&{setUser:(u:User)=>void;logout:()=>void}){
  const[displayName,setDisplayName]=useState(user?.display_name||'');const[dark,setDark]=useState(!!user?.dark_mode);const[scale,setScale]=useState(Number(user?.font_scale||1));
  useEffect(()=>{setDark(!!user?.dark_mode);},[user?.dark_mode]);
  const save=async()=>{try{const r=await api<Partial<User>>('/users/me',{method:'PATCH',data:{name:displayName,dark_mode:dark,font_scale:scale}});setUser({...user!,...r});notify('Preferências guardadas.');}catch(e){notify(msg(e),'error');}};
  return <><SectionTitle eyebrow="O TEU ESPAÇO" title="Conta e preferências" desc="Mantém o controlo da tua experiência e dos teus dados."/><div className="two-col"><Panel><div className="profile-avatar">{user?.display_name.charAt(0).toUpperCase()}</div><h2>{user?.display_name}</h2><p className="muted">{user?.email}</p><div className="form-stack"><Field label="Nome ou pseudónimo" value={displayName} onChange={setDisplayName}/><label className="checkbox-row"><input type="checkbox" checked={dark} onChange={e=>setDark(e.target.checked)}/> Ativar modo noite</label><label className="field"><span>Tamanho de letra: {Math.round(scale*100)}%</span><input type="range" min="1" max="2" step="0.1" value={scale} onChange={e=>setScale(Number(e.target.value))}/></label><Button onClick={save}>Guardar preferências</Button></div></Panel><Panel><h2>Gestão de conta</h2><div className="menu-list"><button onClick={()=>go('privacy')}><Icon name="privacy"/><span><strong>Privacidade e consentimentos</strong><small>Exportar/apagar dados e alterar autorizações</small></span><b>→</b></button>{user?.role!=='dependent'&&<><button onClick={()=>go('emergency')}><Icon name="emergency"/><span><strong>Ficha e Plano B</strong><small>Preparar informação para situações imprevistas</small></span><b>→</b></button><button onClick={()=>go('reminders')}><Icon name="reminders"/><span><strong>Preferências de lembretes</strong><small>Hora e duração da pausa</small></span><b>→</b></button></>}{user?.role==='dependent'&&<button onClick={()=>go('care')}><Icon name="care"/><span><strong>O meu bem-estar</strong><small>Registos, cuidadores e autorizações</small></span><b>→</b></button>}{user?.role==='admin'&&<button onClick={()=>go('admin')}><Icon name="admin"/><span><strong>Administração</strong><small>Gerir recursos e publicações</small></span><b>→</b></button>}</div><Button variant="outline" onClick={logout}>Terminar sessão</Button></Panel></div></>;
}
function Privacy({notify,logout,user,go}:Base&{logout:()=>void}){
  const[checks,setChecks]=useState<Record<string,boolean>>({health:false,chat:false,community:false});const[pass,setPass]=useState('');const[confirm,setConfirm]=useState(false);
  const refresh=()=>api<{items:{purpose:string;granted:boolean}[]}>('/consent').then(r=>setChecks(Object.fromEntries(r.items.map(x=>[x.purpose,x.granted])))).catch(()=>{});
  useEffect(()=>{refresh();},[]);
  const toggle=async(purpose:string)=>{const granted=!checks[purpose];try{await api('/consent',{method:'PUT',data:{purpose,granted}});setChecks(x=>({...x,[purpose]:granted}));notify(`Consentimento ${granted?'concedido':'revogado'}.`);}catch(e){notify(msg(e),'error');}};
  const exportData=async()=>{try{const x=await api('/users/me/export',{method:'POST',data:{}});const blob=new Blob([JSON.stringify(x,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='cuidar-de-quem-cuida-exportacao.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);notify('Exportação preparada. Guarda o ficheiro com cuidado: contém dados pessoais.');}catch(e){notify(msg(e),'error');}};
  const deleteAccount=async()=>{if(!confirm)return;try{await api('/users/me',{method:'DELETE',data:{password:pass}});clearOfflineEmergency();logout();}catch(e){notify(msg(e),'error');}};
  return <><SectionTitle eyebrow="A TUA PRIVACIDADE" title="Os teus dados, as tuas escolhas." desc="Podes conceder ou revogar o consentimento para cada finalidade e solicitar uma cópia ou eliminação dos teus dados."/><div className="two-col"><Panel><h2>Consentimentos</h2>{user?.role==='dependent'?<><p>Gere as autorizações de acompanhamento e os cuidadores associados na tua área de bem-estar.</p><Button onClick={()=>go('care')}>Gerir acompanhamento</Button></>:<><p className="muted">As funcionalidades que tratam dados de saúde ou conversas exigem autorização explícita.</p>{[['health','Registos emocionais e análise','Permite guardar humor, stress e ver o teu progresso.'],['chat','Conversa com assistente','Permite guardar mensagens e, se configurado, enviar texto higienizado à IA.'],['community','Partilha na comunidade','Permite publicar vivências com moderação.']].map(([k,title,description])=><div className="consent-row" key={k}><div><strong>{title}</strong><p>{description}</p></div><button className={`toggle ${checks[k]?'on':''}`} role="switch" aria-checked={!!checks[k]} onClick={()=>toggle(k)} aria-label={`Consentimento: ${title}`}><span/></button></div>)}</>}</Panel><Panel><h2>Exportação e eliminação</h2><p className="muted">Exporta a tua informação em JSON, incluindo registos e conversas. O ficheiro descarregado não é cifrado: guarda-o com cuidado.</p><Button variant="outline" onClick={exportData}>Descarregar os meus dados</Button><div className="form-separator"/><h3>Eliminar conta</h3><p className="muted">Esta ação elimina a tua conta e os dados associados no servidor. Não pode ser revertida.</p><label className="checkbox-row"><input type="checkbox" checked={confirm} onChange={e=>setConfirm(e.target.checked)}/> Compreendo que esta ação é permanente.</label>{confirm&&<div className="form-stack"><Field type="password" label="Confirma com a tua palavra-passe" value={pass} onChange={setPass}/><Button variant="danger" disabled={!pass} onClick={deleteAccount}>Eliminar definitivamente</Button></div>}<div className="info-box">As conversas são eliminadas do servidor, no máximo, 90 dias após a sua criação. A cópia offline pode ser removida na ficha de emergência.</div></Panel></div></>;
}
function Admin({notify}:Base){const[resources,setResources]=useState<Resource[]>([]);const[posts,setPosts]=useState<{id:string;nickname:string;body:string;status:string}[]>([]);
  const [contacts,setContacts]=useState<{id:string;code:string;name:string;number:string;purpose:string;verified_at:string|null;active:boolean}[]>([]);
  const [newName,setNewName]=useState('');const[newKind,setNewKind]=useState('Apoio');const[newCouncil,setNewCouncil]=useState('Funchal');const[newPhone,setNewPhone]=useState('');const[newWebsite,setNewWebsite]=useState('');const[newDesc,setNewDesc]=useState('');
  const refresh=()=>{api<{items:Resource[]}>('/admin/resources').then(x=>setResources(x.items)).catch(()=>{});api<{items:any[]}>('/admin/community').then(x=>setPosts(x.items)).catch(()=>{});api<{items:any[]}>('/admin/sos-contacts').then(x=>setContacts(x.items)).catch(()=>{});};
  useEffect(()=>{refresh();},[]);
  const addResource=async()=>{try{await api('/admin/resources',{method:'POST',data:{name:newName,kind:newKind,council:newCouncil,phone:newPhone||null,website:newWebsite||null,description:newDesc,active:true,verified_at:null}});setNewName('');setNewPhone('');setNewWebsite('');setNewDesc('');refresh();notify('Recurso criado. Confirma os dados antes de divulgação.');}catch(e){notify(msg(e),'error');}};
  const toggleResource=async(r:Resource)=>{try{await api(`/admin/resources/${r.id}`,{method:'PATCH',data:{active:!r.active}});refresh();notify('Recurso atualizado.');}catch(e){notify(msg(e),'error');}};
  const moderate=async(id:string,status:'approved'|'hidden')=>{try{await api(`/admin/community/${id}`,{method:'PATCH',data:{status}});refresh();notify('Publicação revista.');}catch(e){notify(msg(e),'error');}};
  const verifyContact=async(c:{id:string})=>{try{await api(`/admin/sos-contacts/${c.id}`,{method:'PATCH',data:{verified_at:new Date().toISOString().slice(0,10)}});refresh();notify('Contacto marcado como verificado nesta data. Confirma primeiro os números em fontes oficiais.');}catch(e){notify(msg(e),'error');}};
  return <><SectionTitle eyebrow="ÁREA RESTRITA" title="Administração e moderação" desc="Gestão de recursos e revisão das publicações enviadas pelos cuidadores."/>
  <div className="two-col"><Panel><h2>Adicionar recurso</h2>
    <div className="form-stack">
      <Field label="Nome" value={newName} onChange={setNewName} maxLength={160}/>
      <Field label="Tipo" value={newKind} onChange={setNewKind} maxLength={60}/>
      <Field label="Concelho" value={newCouncil} onChange={setNewCouncil} maxLength={80}/>
      <Field label="Telefone (opcional)" value={newPhone} onChange={setNewPhone} maxLength={40}/>
      <Field label="Site HTTPS (opcional)" type="url" value={newWebsite} onChange={setNewWebsite} placeholder="https://..." maxLength={500}/>
      <label className="field"><span>Descrição</span><textarea value={newDesc} onChange={e=>setNewDesc(e.target.value)} maxLength={1400} rows={3}/></label>
      <Button disabled={!newName.trim()||!newKind.trim()||!newCouncil.trim()} onClick={addResource}>Criar recurso</Button>
    </div>
    <h3 className="top-gap">Contactos de emergência ({contacts.length})</h3><p className="muted">Confirma os números em fontes oficiais antes de assinalar uma nova verificação. O 112 não pode ser alterado.</p>
    <div className="admin-list">{contacts.map(c=><div key={c.id}><span><strong>{c.name} — {c.number}</strong><small>{c.verified_at?`Verificado: ${today(c.verified_at)}`:'Data de verificação por confirmar'}</small></span><Button variant="outline" onClick={()=>verifyContact(c)}>Confirmar verificação</Button></div>)}</div>
    <h3 className="top-gap">Recursos existentes ({resources.length})</h3><div className="admin-list">{resources.map(r=><div key={r.id}><span><strong>{r.name}</strong><small>{r.council} · {r.active?'Publicado':'Oculto'} · {r.verified_at?'Verificado':'Por verificar'}</small></span><Button variant="outline" onClick={()=>toggleResource(r)}>{r.active?'Ocultar':'Publicar'}</Button></div>)}</div></Panel><Panel><h2>Publicações da comunidade</h2><p className="muted">As novas publicações ficam pendentes até à aprovação do administrador.</p><div className="admin-list">{posts.map(p=><div key={p.id} className="admin-post"><span><strong>{p.nickname} · {p.status}</strong><small>{p.body}</small></span><div className="button-row"><Button variant="soft" onClick={()=>moderate(p.id,'approved')}>Aprovar</Button><Button variant="outline" onClick={()=>moderate(p.id,'hidden')}>Ocultar</Button></div></div>)}{!posts.length&&<p className="muted">Sem publicações por rever.</p>}</div></Panel></div></>;
}
