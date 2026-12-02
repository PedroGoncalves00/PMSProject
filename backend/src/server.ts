import './config.js';
import express,{type NextFunction,type Request,type Response,type RequestHandler} from 'express';
import cors from 'cors';
import helmet from 'helmet';
import {rateLimit} from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import jwt,{type JwtPayload} from 'jsonwebtoken';
import {z} from 'zod';
import {query,pool} from './db.js';
import {initializeCrypto,encrypt,decrypt} from './crypto.js';
import {triage,redactPII,safeOutput,FALLBACK,CRISIS_SELF,CRISIS_DEPENDENT} from './domain/safety.mjs';
import {validateMood,shouldAlert,heatmap,aggregateTimeline,triggers} from './domain/mood.mjs';
import {techniques} from './domain/techniques.mjs';
import {migrateCare,registerCareRoutes,exportCare} from './care.js';

initializeCrypto();
const JWT_SECRET=process.env.JWT_SECRET||'';
if(JWT_SECRET.length<32)throw new Error('JWT_SECRET precisa de pelo menos 32 caracteres aleatórios.');
const app=express();app.disable('x-powered-by');app.set('trust proxy',1);
app.use(helmet({contentSecurityPolicy:false}));app.use(cors({origin:process.env.CORS_ORIGIN?.split(',')||false}));
app.use(express.json({limit:'32kb'}));
const limiter=rateLimit({windowMs:60*1000,limit:80,standardHeaders:'draft-7',legacyHeaders:false});
const loginLimiter=rateLimit({windowMs:15*60*1000,limit:25,standardHeaders:'draft-7',legacyHeaders:false});
const chatLimiter=rateLimit({windowMs:60*1000,limit:12,standardHeaders:'draft-7',legacyHeaders:false});
app.use('/api/v1',limiter);
const router=express.Router();app.use('/api/v1',router);

type AuthUser={id:string;role:'caregiver'|'dependent'|'admin';email:string};
type AuthRequest=Request & {auth?:AuthUser};
type AsyncHandler=(req:AuthRequest,res:Response,next:NextFunction)=>Promise<unknown>;
const wrap=(fn:AsyncHandler):RequestHandler=>(req,res,next)=>{Promise.resolve(fn(req as AuthRequest,res,next)).catch(next);};
const fail=(status:number,message:string):never=>{const e=new Error(message) as Error&{status?:number};e.status=status;throw e;};
const parse=<T extends z.ZodTypeAny>(schema:T,source:unknown):z.infer<T>=>{const r=schema.safeParse(source);if(!r.success)return fail(400,r.error.issues.map(x=>x.message).join('; '));return r.data;};
const idParam=z.string().uuid();
const plainText=(max=1200)=>z.string().trim().min(1).max(max);
const auth:RequestHandler=wrap(async(req,res,next)=>{
  const token=req.get('authorization')?.replace(/^Bearer\s+/i,'');if(!token)return fail(401,'Inicia sessão para continuar.');
  let decoded:string|JwtPayload;
  try{decoded=jwt.verify(token,JWT_SECRET,{algorithms:['HS256'],issuer:'cuidar-de-quem-cuida'});}catch{return fail(401,'Sessão inválida ou expirada.');}
  if(typeof decoded==='string'||typeof decoded.sub!=='string')return fail(401,'Sessão inválida.');
  const {rows}=await query('SELECT id,email,role FROM users WHERE id=$1',[decoded.sub]);if(!rows[0])return fail(401,'Conta não encontrada.');
  req.auth=rows[0] as AuthUser;next();
});
const optionalAuth:RequestHandler=wrap(async(req,res,next)=>{
  const token=req.get('authorization')?.replace(/^Bearer\s+/i,'');
  if(token){try{const claims=jwt.verify(token,JWT_SECRET,{algorithms:['HS256'],issuer:'cuidar-de-quem-cuida'}) as JwtPayload;
  const {rows}=await query('SELECT id,email,role FROM users WHERE id=$1',[claims.sub]);req.auth=rows[0] as AuthUser|undefined;}catch{}}
  next();
});
const admin:RequestHandler=(req,res,next)=>{if((req as AuthRequest).auth?.role!=='admin')return next(Object.assign(new Error('Acesso reservado ao administrador.'),{status:403}));next();};
const health:RequestHandler=wrap(async(req,res,next)=>{
  const {rows}=await query("SELECT purpose FROM consents WHERE user_id=$1 AND granted=true AND purpose IN ('health')",[req.auth!.id]);
  if(!rows.length)return fail(403,'É necessário conceder consentimento de dados de saúde.');next();
});
const chatConsent:RequestHandler=wrap(async(req,res,next)=>{
  const {rows}=await query("SELECT purpose FROM consents WHERE user_id=$1 AND granted=true AND purpose IN ('chat','health')",[req.auth!.id]);
  if(rows.length<2)return fail(403,'É necessário conceder os consentimentos de saúde e chat.');next();
});
const makeToken=(u:{id:string;role:string})=>jwt.sign({role:u.role},JWT_SECRET,{subject:u.id,issuer:'cuidar-de-quem-cuida',expiresIn:'8h',algorithm:'HS256'});
const publicContacts=[{name:'Emergência 112',number:'112',purpose:'Emergência'},{name:'SNS 24',number:'808242424',purpose:'Aconselhamento em saúde'},{name:'Linha 1411',number:'1411',purpose:'Prevenção do suicídio'}];
router.get('/health',(_req,res)=>res.json({ok:true,version:'1.0.0'}));
router.post('/auth/register',loginLimiter,wrap(async(req,res)=>{
  const v=parse(z.object({name:plainText(80),email:z.string().email().max(254).transform(s=>s.toLowerCase()),password:z.string().min(10).max(128),role:z.enum(['caregiver','dependent']).default('caregiver')}),req.body);
  const hash=await bcrypt.hash(v.password,12);
  try{
    const {rows}=await query('INSERT INTO users(display_name,email,password_hash,role) VALUES($1,$2,$3,$4) RETURNING id,email,display_name,role',[v.name,v.email,hash,v.role]);
    res.status(201).json({user:rows[0],token:makeToken(rows[0])});
  }catch(e){if((e as {code?:string}).code==='23505')return fail(409,'Já existe uma conta com este email.');throw e;}
}));
router.post('/auth/login',loginLimiter,wrap(async(req,res)=>{
  const v=parse(z.object({email:z.string().email().transform(s=>s.toLowerCase()),password:z.string()}),req.body);
  const {rows}=await query('SELECT * FROM users WHERE email=$1',[v.email]);
  if(!rows[0]||!(await bcrypt.compare(v.password,rows[0].password_hash)))return fail(401,'Credenciais inválidas.');
  res.json({user:{id:rows[0].id,email:rows[0].email,display_name:rows[0].display_name,role:rows[0].role,dark_mode:rows[0].dark_mode,font_scale:rows[0].font_scale},token:makeToken(rows[0])});
}));
router.get('/users/me',auth,wrap(async(req,res)=>{
  const {rows}=await query('SELECT id,email,display_name,role,dark_mode,font_scale,created_at FROM users WHERE id=$1',[req.auth!.id]);res.json(rows[0]);
}));
router.patch('/users/me',auth,wrap(async(req,res)=>{
  const v=parse(z.object({dark_mode:z.boolean().optional(),font_scale:z.number().min(1).max(2).optional(),name:z.string().trim().min(1).max(80).optional()}),req.body);
  const {rows}=await query('UPDATE users SET dark_mode=COALESCE($1,dark_mode),font_scale=COALESCE($2,font_scale),display_name=COALESCE($3,display_name) WHERE id=$4 RETURNING id,display_name,dark_mode,font_scale',[v.dark_mode??null,v.font_scale??null,v.name??null,req.auth!.id]);res.json(rows[0]);
}));
router.get('/consent',auth,wrap(async(req,res)=>{
  const {rows}=await query('SELECT purpose,granted,updated_at FROM consents WHERE user_id=$1',[req.auth!.id]);res.json({items:rows});
}));
router.put('/consent',auth,wrap(async(req,res)=>{
  const v=parse(z.object({purpose:z.enum(['health','chat','community']),granted:z.boolean()}),req.body);
  await query('INSERT INTO consents(user_id,purpose,granted) VALUES($1,$2,$3) ON CONFLICT(user_id,purpose) DO UPDATE SET granted=$3,updated_at=now()',[req.auth!.id,v.purpose,v.granted]);
  res.json({purpose:v.purpose,granted:v.granted});
}));
router.post('/users/me/export',auth,wrap(async(req,res)=>{
  const uid=req.auth!.id;
  const [user,consents,moods,convos,messages,trust,emergency,posts,reminders,alerts,events,followups]=await Promise.all([
    query('SELECT email,display_name,created_at FROM users WHERE id=$1',[uid]),
    query('SELECT purpose,granted,updated_at FROM consents WHERE user_id=$1',[uid]),
    query('SELECT mood,stress,wellbeing,triggers,created_at FROM moods WHERE user_id=$1 ORDER BY created_at DESC',[uid]),
    query('SELECT id,mode,created_at FROM conversations WHERE user_id=$1',[uid]),
    query('SELECT m.direction,m.body_encrypted,m.source,m.created_at FROM messages m JOIN conversations c ON c.id=m.conversation_id WHERE c.user_id=$1 ORDER BY m.created_at',[uid]),
    query('SELECT name,phone FROM trust_contacts WHERE user_id=$1',[uid]),
    query('SELECT payload_encrypted FROM emergency_files WHERE user_id=$1',[uid]),
    query('SELECT nickname,body,status,created_at FROM community_posts WHERE user_id=$1',[uid]),
    query('SELECT enabled,time_of_day,minutes FROM reminders WHERE user_id=$1',[uid]),
    query('SELECT text,created_at FROM alerts WHERE user_id=$1',[uid]),
    query('SELECT origin,action,created_at FROM sos_events WHERE user_id=$1',[uid]),
    query('SELECT happened,feeling,next_step,created_at FROM post_sos WHERE user_id=$1',[uid])
  ]);
  const care=await exportCare(uid);
  res.setHeader('Cache-Control','no-store');res.json({care,exported_at:new Date().toISOString(),profile:user.rows[0],consents:consents.rows,moods:moods.rows,conversations:convos.rows,messages:messages.rows.map(m=>({...m,body:decrypt(m.body_encrypted),body_encrypted:undefined})),trust_contact:trust.rows[0]||null,emergency_file:emergency.rows[0]?JSON.parse(decrypt(emergency.rows[0].payload_encrypted)):null,community:posts.rows,reminders:reminders.rows,alerts:alerts.rows,sos_events:events.rows,post_sos:followups.rows});
}));
router.delete('/users/me',auth,wrap(async(req,res)=>{
  const v=parse(z.object({password:z.string()}),req.body);
  const {rows}=await query('SELECT password_hash FROM users WHERE id=$1',[req.auth!.id]);
  if(!rows[0]||!(await bcrypt.compare(v.password,rows[0].password_hash)))return fail(403,'Palavra-passe incorreta.');
  await query('DELETE FROM users WHERE id=$1',[req.auth!.id]);res.json({deleted:true});
}));
router.get('/mood/triggers',auth,(_req,res)=>res.json({triggers}));
router.post('/mood/check-in',auth,health,wrap(async(req,res)=>{
  const v=parse(z.object({mood:z.number().int(),stress:z.number().int(),wellbeing:z.number().int().nullable().optional(),triggers:z.array(z.string()).default([])}),req.body);
  const error=validateMood(v);if(error)return fail(400,error);
  const {rows}=await query('INSERT INTO moods(user_id,mood,stress,wellbeing,triggers) VALUES($1,$2,$3,$4,$5) RETURNING *',[req.auth!.id,v.mood,v.stress,v.wellbeing??null,v.triggers]);
  const last=(await query('SELECT stress FROM moods WHERE user_id=$1 ORDER BY created_at DESC,id DESC LIMIT 2',[req.auth!.id])).rows;
  const alertCount=(await query('SELECT COUNT(*)::int AS n FROM alerts WHERE user_id=$1 AND created_at>=CURRENT_DATE',[req.auth!.id])).rows[0].n;
  let alert=null;
  if(shouldAlert(last,alertCount)){
    const out=await query('INSERT INTO alerts(user_id,text) VALUES($1,$2) RETURNING id,text,created_at',[req.auth!.id,'Os teus últimos dois registos indicam stress elevado. Se puderes, considera uma pausa ou contactar alguém de confiança.']);alert=out.rows[0];
  }
  res.status(201).json({entry:rows[0],alert});
}));
router.get('/mood/history',auth,health,wrap(async(req,res)=>{
  const {rows}=await query('SELECT id,mood,stress,wellbeing,triggers,created_at FROM moods WHERE user_id=$1 ORDER BY created_at DESC LIMIT 365',[req.auth!.id]);res.json({items:rows});
}));
router.get('/analytics/timeline',auth,health,wrap(async(req,res)=>{
  const period=['day','week','month'].includes(String(req.query.period))?String(req.query.period):'day';
  const {rows}=await query("SELECT mood,stress,wellbeing,created_at FROM moods WHERE user_id=$1 AND created_at>now()-interval '12 months' ORDER BY created_at",[req.auth!.id]);
  res.json({period,series:aggregateTimeline(rows,period),total:rows.length});
}));
router.get('/analytics/heatmap',auth,health,wrap(async(req,res)=>{
  const {rows}=await query('SELECT stress,created_at FROM moods WHERE user_id=$1 ORDER BY created_at DESC LIMIT 365',[req.auth!.id]);
  res.json({total:rows.length,needed:Math.max(0,7-rows.length),cells:rows.length>=7?heatmap(rows):[],top:rows.length>=7?heatmap(rows).slice(0,3):[]});
}));
router.get('/alerts/preventive',auth,health,wrap(async(req,res)=>{
  const {rows}=await query('SELECT id,text,created_at FROM alerts WHERE user_id=$1 ORDER BY created_at DESC LIMIT 20',[req.auth!.id]);res.json({items:rows});
}));
router.post('/chat/session',auth,chatConsent,wrap(async(req,res)=>{
  const {mode}=parse(z.object({mode:z.enum(['listen','suggest']).default('listen')}),req.body);
  const {rows}=await query('INSERT INTO conversations(user_id,mode) VALUES($1,$2) RETURNING id,mode,created_at',[req.auth!.id,mode]);res.status(201).json({session:rows[0]});
}));
router.get('/chat/history',auth,chatConsent,wrap(async(req,res)=>{
  const {rows}=await query('SELECT id,mode,created_at FROM conversations WHERE user_id=$1 ORDER BY created_at DESC LIMIT 50',[req.auth!.id]);res.json({items:rows});
}));
router.get('/chat/session/:id',auth,chatConsent,wrap(async(req,res)=>{
  const sid=parse(idParam,req.params.id);const {rows:conversation}=await query('SELECT id,mode FROM conversations WHERE id=$1 AND user_id=$2',[sid,req.auth!.id]);if(!conversation[0])return fail(404,'Conversa não encontrada.');
  const {rows}=await query('SELECT direction,body_encrypted,source,created_at FROM messages WHERE conversation_id=$1 ORDER BY created_at ASC',[sid]);
  res.json({session:conversation[0],messages:rows.map(m=>({direction:m.direction,text:decrypt(m.body_encrypted),source:m.source,created_at:m.created_at}))});
}));
async function openaiResponse(message:string,mode:'listen'|'suggest',intense:boolean){
  const key=process.env.OPENAI_API_KEY?.trim();const model=process.env.OPENAI_MODEL||'gpt-4.1-mini';
  if(!key)return null;
  const instruction=[
    'És um assistente virtual de apoio emocional para cuidadores informais em Portugal. Nunca afirmes ser humano.',
    'Responde sempre em português europeu, de forma empática e sem julgamento.',
    'Não diagnostiques, não prescrevas medicação nem sugiras doses. Não substituis profissionais nem serviços de emergência.',
    mode==='listen'?'Escuta e valida emoções; evita sugestões não solicitadas.':'Depois de escutares, podes sugerir uma técnica breve de alívio, se apropriada.',
    intense?'Responde com um máximo de 40 palavras.':'Mantém respostas concisas.'
  ].join(' ');
  const response=await fetch('https://api.openai.com/v1/chat/completions',{method:'POST',headers:{'Content-Type':'application/json','Authorization':`Bearer ${key}`},body:JSON.stringify({model,messages:[{role:'system',content:instruction},{role:'user',content:message}],temperature:0.4,max_tokens:160}),signal:AbortSignal.timeout(15000)});
  if(!response.ok)throw new Error(`OpenAI respondeu ${response.status}`);
  const data=await response.json() as {choices?:{message?:{content?:string}}[]};
  return safeOutput(data.choices?.[0]?.message?.content||'',intense);
}
router.post('/chat/message',chatLimiter,auth,chatConsent,wrap(async(req,res)=>{
  const v=parse(z.object({sessionId:z.string().uuid(),text:plainText(2000)}),req.body);
  const {rows}=await query('SELECT id,mode FROM conversations WHERE id=$1 AND user_id=$2',[v.sessionId,req.auth!.id]);
  if(!rows[0])return fail(404,'Conversa não encontrada.');
  const mode=rows[0].mode as 'listen'|'suggest';const decision=triage(v.text);
  await query("INSERT INTO messages(conversation_id,direction,body_encrypted,source) VALUES($1,'user',$2,'user')",[v.sessionId,encrypt(v.text)]);
  let type='reply',reply=FALLBACK,source='fallback',httpStatus=200;
  if(decision.kind==='self'){type='crisis';reply=CRISIS_SELF;source='safety';}
  else if(decision.kind==='dependent'){type='dependent';reply=CRISIS_DEPENDENT;source='safety';}
  else{
    const intense=/\b(?:muito|exaust|desesperad|ansios|stress|cansad)\b/i.test(v.text);
    try{
      const safe=redactPII(v.text);
      const response=await openaiResponse(safe,mode,intense);
      if(response){reply=response;source='openai';}else{type='unavailable';source='fallback';}
    }catch{type='unavailable';source='fallback';}
  }
  await query('INSERT INTO messages(conversation_id,direction,body_encrypted,source) VALUES($1,$2,$3,$4)',[v.sessionId,source==='safety'?'safety':'assistant',encrypt(reply),source]);
  res.status(httpStatus).json({type,reply,source,contacts:type==='crisis'||type==='dependent'||type==='unavailable'?publicContacts:[],requiresUserAction:true});
}));
router.get('/sos/contacts',optionalAuth,wrap(async(req,res)=>{
  let trusted=null;
  if(req.auth){const {rows}=await query('SELECT name,phone FROM trust_contacts WHERE user_id=$1',[req.auth.id]);trusted=rows[0]||null;}
  const current=(await query(`SELECT id,code,name,number,purpose,verified_at FROM sos_contacts WHERE active=true ORDER BY CASE code WHEN '112' THEN 0 WHEN 'sns24' THEN 1 WHEN '1411' THEN 2 ELSE 3 END`)).rows;
  res.json({contacts:current.length?current:publicContacts,trusted});
}));
router.put('/sos/trust-contact',auth,wrap(async(req,res)=>{
  const v=parse(z.object({name:plainText(120),phone:z.string().min(5).max(32).regex(/^[+\d\s().-]+$/)}),req.body);
  await query('INSERT INTO trust_contacts(user_id,name,phone) VALUES($1,$2,$3) ON CONFLICT(user_id) DO UPDATE SET name=$2,phone=$3',[req.auth!.id,v.name,v.phone]);res.json(v);
}));
router.post('/sos/trigger',optionalAuth,wrap(async(req,res)=>{
  const v=parse(z.object({origin:z.enum(['button','chat','offline']).default('button'),action:z.enum(['view','112','sns24','1411','trusted','file']).default('view')}),req.body);
  if(req.auth)await query('INSERT INTO sos_events(user_id,origin,action) VALUES($1,$2,$3)',[req.auth.id,v.origin,v.action]);
  // NEVER initiate any call or send messages server-side.
  res.status(201).json({logged:!!req.auth,contacts:publicContacts,disclaimer:'As chamadas e mensagens requerem ação explícita do utilizador.'});
}));
router.get('/emergency-file',auth,wrap(async(req,res)=>{
  const {rows}=await query('SELECT payload_encrypted,updated_at FROM emergency_files WHERE user_id=$1',[req.auth!.id]);
  res.json(rows[0]?{data:JSON.parse(decrypt(rows[0].payload_encrypted)),updated_at:rows[0].updated_at}:{data:{},updated_at:null});
}));
router.put('/emergency-file',auth,wrap(async(req,res)=>{
  const v=parse(z.object({person:z.string().max(80).default(''),conditions:z.string().max(500).default(''),allergies:z.string().max(500).default(''),medication:z.string().max(500).default(''),doctor:z.string().max(120).default(''),planB:z.string().max(1200).default('')}),req.body);
  await query('INSERT INTO emergency_files(user_id,payload_encrypted) VALUES($1,$2) ON CONFLICT(user_id) DO UPDATE SET payload_encrypted=$2,updated_at=now()',[req.auth!.id,encrypt(v)]);res.json({saved:true});
}));
router.post('/sos/post-flow',auth,wrap(async(req,res)=>{
  const v=parse(z.object({happened:z.string().max(500).default(''),feeling:z.string().max(500).default(''),next_step:z.string().max(500).default('')}),req.body);
  const {rows}=await query('INSERT INTO post_sos(user_id,happened,feeling,next_step) VALUES($1,$2,$3,$4) RETURNING id,created_at',[req.auth!.id,v.happened,v.feeling,v.next_step]);res.status(201).json(rows[0]);
}));
router.get('/techniques',(_req,res)=>res.json({items:techniques}));
router.get('/reminders',auth,wrap(async(req,res)=>{const {rows}=await query('SELECT enabled,time_of_day,minutes FROM reminders WHERE user_id=$1',[req.auth!.id]);res.json(rows[0]||{enabled:false,time_of_day:'21:00',minutes:2});}));
router.put('/reminders',auth,wrap(async(req,res)=>{
  const v=parse(z.object({enabled:z.boolean(),time_of_day:z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),minutes:z.number().int().min(1).max(3)}),req.body);
  await query('INSERT INTO reminders(user_id,enabled,time_of_day,minutes) VALUES($1,$2,$3,$4) ON CONFLICT(user_id) DO UPDATE SET enabled=$2,time_of_day=$3,minutes=$4,updated_at=now()',[req.auth!.id,v.enabled,v.time_of_day,v.minutes]);res.json(v);
}));
router.get('/resources',wrap(async(req,res)=>{
  const kind=typeof req.query.kind==='string'?req.query.kind:'',council=typeof req.query.council==='string'?req.query.council:'';
  const {rows}=await query('SELECT id,name,kind,council,phone,website,description,verified_at FROM resources WHERE active=true AND ($1::text=\'\' OR kind=$1) AND ($2::text=\'\' OR council=$2) ORDER BY name LIMIT 200',[kind,council]);res.json({items:rows});
}));
router.get('/admin/sos-contacts',auth,admin,wrap(async(_req,res)=>{
  const {rows}=await query(`SELECT * FROM sos_contacts ORDER BY CASE code WHEN '112' THEN 0 WHEN 'sns24' THEN 1 WHEN '1411' THEN 2 ELSE 3 END`);res.json({items:rows});
}));
router.patch('/admin/sos-contacts/:id',auth,admin,wrap(async(req,res)=>{
  const id=parse(idParam,req.params.id);
  const v=parse(z.object({name:z.string().min(1).max(160).optional(),number:z.string().regex(/^[+\d\s().-]+$/).min(3).max(40).optional(),purpose:z.string().min(1).max(200).optional(),verified_at:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),active:z.boolean().optional()}),req.body);
  const old=(await query('SELECT * FROM sos_contacts WHERE id=$1',[id])).rows[0];if(!old)return fail(404,'Contacto não encontrado.');
  if(old.code==='112'&&(v.number&&v.number!=='112'||v.active===false))return fail(400,'O 112 não pode ser alterado ou desativado.');
  const n={...old,...v};const {rows}=await query('UPDATE sos_contacts SET name=$1,number=$2,purpose=$3,verified_at=$4,active=$5,updated_at=now() WHERE id=$6 RETURNING *',[n.name,n.number,n.purpose,n.verified_at,n.active,id]);res.json(rows[0]);
}));
router.get('/admin/resources',auth,admin,wrap(async(_req,res)=>{const {rows}=await query('SELECT * FROM resources ORDER BY name');res.json({items:rows});}));
const resourceSchema=z.object({name:plainText(160),kind:plainText(60),council:plainText(80),phone:z.string().max(40).nullable().optional(),website:z.string().url().max(500).refine(u=>u.startsWith('https://'),'O site deve usar HTTPS.').nullable().optional(),description:z.string().max(1400).default(''),verified_at:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),active:z.boolean().default(true)});
router.post('/admin/resources',auth,admin,wrap(async(req,res)=>{
  const v=parse(resourceSchema,req.body);const {rows}=await query('INSERT INTO resources(name,kind,council,phone,website,description,verified_at,active) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *',[v.name,v.kind,v.council,v.phone??null,v.website??null,v.description,v.verified_at??null,v.active]);res.status(201).json(rows[0]);
}));
router.patch('/admin/resources/:id',auth,admin,wrap(async(req,res)=>{
  const id=parse(idParam,req.params.id);const v=parse(resourceSchema.partial(),req.body);
  const before=(await query('SELECT * FROM resources WHERE id=$1',[id])).rows[0];if(!before)return fail(404,'Recurso não encontrado.');
  const n={...before,...v};const {rows}=await query('UPDATE resources SET name=$1,kind=$2,council=$3,phone=$4,website=$5,description=$6,verified_at=$7,active=$8 WHERE id=$9 RETURNING *',[n.name,n.kind,n.council,n.phone,n.website,n.description,n.verified_at,n.active,id]);res.json(rows[0]);
}));
router.post('/community/posts',auth,wrap(async(req,res)=>{
  const granted=(await query("SELECT granted FROM consents WHERE user_id=$1 AND purpose='community'",[req.auth!.id])).rows[0]?.granted;
  if(!granted)return fail(403,'Concede consentimento de comunidade antes de publicar.');
  const v=parse(z.object({nickname:plainText(80),body:plainText(1200)}),req.body);
  const {rows}=await query('INSERT INTO community_posts(user_id,nickname,body) VALUES($1,$2,$3) RETURNING id,nickname,body,status,created_at',[req.auth!.id,v.nickname,v.body]);res.status(201).json({post:rows[0],note:'A publicação fica pendente de moderação.'});
}));
router.get('/community/posts',optionalAuth,wrap(async(req,res)=>{
  const {rows}=await query("SELECT id,nickname,body,created_at,status FROM community_posts WHERE status='approved' OR ($1::uuid IS NOT NULL AND user_id=$1) ORDER BY created_at DESC LIMIT 100",[req.auth?.id||null]);res.json({items:rows});
}));
router.post('/community/posts/:id/report',auth,wrap(async(req,res)=>{
  const id=parse(idParam,req.params.id);const post=(await query("SELECT id FROM community_posts WHERE id=$1 AND status='approved'",[id])).rows[0];if(!post)return fail(404,'Publicação não encontrada.');
  await query('INSERT INTO community_reports(post_id,reporter_id) VALUES($1,$2) ON CONFLICT DO NOTHING',[id,req.auth!.id]);res.json({reported:true});
}));
router.get('/admin/community',auth,admin,wrap(async(_req,res)=>{const {rows}=await query('SELECT id,nickname,body,status,created_at FROM community_posts ORDER BY created_at DESC LIMIT 200');res.json({items:rows});}));
router.patch('/admin/community/:id',auth,admin,wrap(async(req,res)=>{
  const id=parse(idParam,req.params.id);const {status}=parse(z.object({status:z.enum(['approved','hidden'])}),req.body);
  const {rows}=await query('UPDATE community_posts SET status=$1 WHERE id=$2 RETURNING id,status',[status,id]);if(!rows[0])return fail(404,'Publicação não encontrada.');res.json(rows[0]);
}));
registerCareRoutes(router,auth);
router.use((_req,res)=>res.status(404).json({error:'Rota não encontrada.'}));
app.use((err:unknown,_req:Request,res:Response,_next:NextFunction)=>{
  const e=err as {status?:number;code?:string;message?:string};
  const status=e.status||((e.code==='23503'||e.code==='22P02')?400:500);
  if(status>=500)console.error('Erro interno:',e.code||e.message?.split('\n')[0]);
  res.status(status).json({error:status>=500?'Ocorreu um erro interno. Tenta novamente.':e.message||'Pedido inválido.'});
});
async function bootstrap(){
  await migrateCare();
  const email=process.env.ADMIN_BOOTSTRAP_EMAIL?.toLowerCase().trim();const pass=process.env.ADMIN_BOOTSTRAP_PASSWORD||'';
  if(email&&pass.length>=12){
    const exists=(await query('SELECT id FROM users WHERE email=$1',[email])).rows[0];
    if(!exists){await query("INSERT INTO users(email,display_name,password_hash,role) VALUES($1,'Administrador',$2,'admin')",[email,await bcrypt.hash(pass,12)]);console.info('Conta administrativa inicial criada.');}
  }
  // Automatic purge: 90 days maximum for stored conversations and messages.
  await query("DELETE FROM conversations WHERE created_at<now()-interval '90 days'");
  const maintenance=setInterval(()=>{query("DELETE FROM conversations WHERE created_at<now()-interval '90 days'").catch(()=>console.error('Falha na manutenção da retenção'));},60*60*1000);
  maintenance.unref();
}
const port=Number(process.env.PORT||4000);
bootstrap().then(()=>app.listen(port,'0.0.0.0',()=>console.info(`API pronta na porta ${port}`)))
  .catch(e=>{console.error('Falha na inicialização:',e.message);process.exit(1);});
export {app};
