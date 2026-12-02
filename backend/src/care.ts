import {createHash,randomBytes} from 'node:crypto';
import type {Request,Response,NextFunction,RequestHandler,Router} from 'express';
import {rateLimit} from 'express-rate-limit';
import {z} from 'zod';
import type {PoolClient} from 'pg';
import {pool,query} from './db.js';
import {encrypt,decrypt} from './crypto.js';
import {wellbeingAlerts} from './domain/care.mjs';

type Account={id:string;role:'caregiver'|'dependent'|'admin'};
type CareRequest=Request & {auth?:Account};
const fail=(status:number,message:string):never=>{throw Object.assign(new Error(message),{status});};
const wrap=(fn:(req:CareRequest,res:Response)=>Promise<unknown>):RequestHandler=>(req,res,next:NextFunction)=>{Promise.resolve(fn(req as CareRequest,res)).catch(next);};
const parse=<T extends z.ZodTypeAny>(schema:T,value:unknown):z.infer<T>=>{const r=schema.safeParse(value);if(!r.success)return fail(400,r.error.issues.map(x=>x.message).join('; '));return r.data;};
const uuid=z.string().uuid();
const rating=z.number().int().min(1).max(5);
const recordSchema=z.object({mood:rating.nullable(),pain:z.number().int().min(0).max(10).nullable(),energy:rating.nullable(),sleep:rating.nullable(),note:z.string().trim().max(800).default('')}).strict();
const hash=(code:string)=>createHash('sha256').update(code).digest('hex');
const role=(req:CareRequest,required:Account['role'])=>{const u=req.auth!;if(u.role!==required)fail(403,'Esta funcionalidade está reservada a outro tipo de conta.');return u;};
const monitoringRole=(req:CareRequest)=>{const u=req.auth!;if(u.role==='admin')fail(403,'A administração não tem acesso aos registos da pessoa cuidada.');return u;};
async function transaction<T>(fn:(client:PoolClient)=>Promise<T>):Promise<T>{const c=await pool.connect();try{await c.query('BEGIN');const value=await fn(c);await c.query('COMMIT');return value;}catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}}

// Idempotent, transactional upgrade for both existing and new databases.
export async function migrateCare(){await transaction(async c=>{
  await c.query('SELECT pg_advisory_xact_lock(726021)');
  await c.query(`DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='users'::regclass AND conname='users_role_check' AND pg_get_constraintdef(oid) NOT LIKE '%dependent%') THEN
      ALTER TABLE users DROP CONSTRAINT users_role_check;
      ALTER TABLE users ADD CONSTRAINT users_role_check CHECK(role IN ('caregiver','dependent','admin'));
    END IF;
  END; $$;
  CREATE TABLE IF NOT EXISTS care_preferences (
    dependent_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    granted boolean NOT NULL DEFAULT false, updated_at timestamptz NOT NULL DEFAULT now()
  );
  CREATE TABLE IF NOT EXISTS care_invites (
    code_hash text PRIMARY KEY, caregiver_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at timestamptz NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
  );
  CREATE INDEX IF NOT EXISTS care_invites_owner_idx ON care_invites(caregiver_id);
  CREATE TABLE IF NOT EXISTS care_links (
    caregiver_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    dependent_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    allow_observations boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY(caregiver_id,dependent_id), CHECK(caregiver_id<>dependent_id)
  );
  CREATE INDEX IF NOT EXISTS care_links_dependent_idx ON care_links(dependent_id);
  CREATE TABLE IF NOT EXISTS care_records (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), dependent_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    author_id uuid REFERENCES users(id) ON DELETE SET NULL,
    source varchar(16) NOT NULL CHECK(source IN ('self','caregiver')),
    payload_encrypted text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
  );
  CREATE INDEX IF NOT EXISTS care_records_subject_idx ON care_records(dependent_id,created_at DESC);
  DELETE FROM care_invites WHERE expires_at<=now();`);
});}
const decode=(r:{id:string;source:string;created_at:string;payload_encrypted:string})=>({id:r.id,source:r.source,created_at:r.created_at,...recordSchema.parse(JSON.parse(decrypt(r.payload_encrypted)))});
export async function exportCare(userId:string){
  const [prefs,links,records]=await Promise.all([
    query('SELECT granted,updated_at FROM care_preferences WHERE dependent_id=$1',[userId]),
    query('SELECT caregiver_id,dependent_id,allow_observations,created_at FROM care_links WHERE caregiver_id=$1 OR dependent_id=$1',[userId]),
    query('SELECT id,source,created_at,payload_encrypted FROM care_records WHERE dependent_id=$1 ORDER BY created_at DESC',[userId])
  ]);
  return {consent:prefs.rows[0]||null,links:links.rows,records:records.rows.map(decode)};
}
const inviteLimiter=rateLimit({windowMs:15*60*1000,limit:12,standardHeaders:'draft-7',legacyHeaders:false,message:{error:'Demasiadas tentativas. Tenta novamente mais tarde.'}});
export function registerCareRoutes(router:Router,auth:RequestHandler){
  router.use('/care',auth,(_req,res,next)=>{res.setHeader('Cache-Control','no-store');next();});
  router.get('/care/overview',wrap(async(req,res)=>{
    const u=monitoringRole(req);
    if(u.role==='dependent'){
      const [pref,links,records]=await Promise.all([
        query('SELECT granted FROM care_preferences WHERE dependent_id=$1',[u.id]),
        query(`SELECT l.caregiver_id AS id,u.display_name,l.allow_observations,l.created_at FROM care_links l JOIN users u ON u.id=l.caregiver_id WHERE l.dependent_id=$1 ORDER BY l.created_at DESC`,[u.id]),
        query('SELECT id,source,created_at,payload_encrypted FROM care_records WHERE dependent_id=$1 ORDER BY created_at DESC,id DESC LIMIT 365',[u.id])
      ]);
      res.json({granted:!!pref.rows[0]?.granted,links:links.rows,records:records.rows.map(decode)});
    }else{
      const links=await query(`SELECT l.dependent_id AS id,u.display_name,l.allow_observations,l.created_at FROM care_links l JOIN users u ON u.id=l.dependent_id JOIN care_preferences p ON p.dependent_id=l.dependent_id AND p.granted WHERE l.caregiver_id=$1 ORDER BY l.created_at DESC`,[u.id]);
      res.json({links:links.rows});
    }
  }));
  router.put('/care/consent',wrap(async(req,res)=>{
    const u=role(req,'dependent');const {granted}=parse(z.object({granted:z.boolean()}).strict(),req.body);
    await transaction(async c=>{
      await c.query('SELECT id FROM users WHERE id=$1 FOR UPDATE',[u.id]);
      await c.query('INSERT INTO care_preferences(dependent_id,granted) VALUES($1,$2) ON CONFLICT(dependent_id) DO UPDATE SET granted=$2,updated_at=now()',[u.id,granted]);
      if(!granted)await c.query('DELETE FROM care_links WHERE dependent_id=$1',[u.id]);
    });res.json({granted});
  }));
  router.post('/care/invites',inviteLimiter,wrap(async(req,res)=>{
    const u=role(req,'caregiver');const code=randomBytes(8).toString('hex').toUpperCase();
    const expires=await transaction(async c=>{
      await c.query('SELECT id FROM users WHERE id=$1 FOR UPDATE',[u.id]);
      await c.query('DELETE FROM care_invites WHERE caregiver_id=$1 OR expires_at<=now()',[u.id]);
      return (await c.query("INSERT INTO care_invites(code_hash,caregiver_id,expires_at) VALUES($1,$2,now()+interval '24 hours') RETURNING expires_at",[hash(code),u.id])).rows[0].expires_at;
    });res.status(201).json({code:`CQC-${code}`,expires_at:expires});
  }));
  router.delete('/care/invites',wrap(async(req,res)=>{const u=role(req,'caregiver');await query('DELETE FROM care_invites WHERE caregiver_id=$1',[u.id]);res.json({revoked:true});}));
  router.post('/care/invites/preview',inviteLimiter,wrap(async(req,res)=>{
    const u=role(req,'dependent');const {code}=parse(z.object({code:z.string().trim().max(24).regex(/^CQC-[0-9a-f]{16}$/i)}).strict(),req.body);
    const p=await query('SELECT granted FROM care_preferences WHERE dependent_id=$1',[u.id]);if(!p.rows[0]?.granted)fail(403,'Autoriza primeiro os registos de bem-estar.');
    const invite=await query(`SELECT u.id,u.display_name FROM care_invites i JOIN users u ON u.id=i.caregiver_id AND u.role='caregiver' WHERE i.code_hash=$1 AND i.expires_at>now()`,[hash(code.toUpperCase().slice(4))]);
    if(!invite.rows[0])fail(404,'Código inválido, expirado ou já utilizado.');res.json(invite.rows[0]);
  }));
  router.post('/care/link',inviteLimiter,wrap(async(req,res)=>{
    const u=role(req,'dependent');const v=parse(z.object({code:z.string().trim().max(24).regex(/^CQC-[0-9a-f]{16}$/i),caregiver_id:uuid,authorize:z.literal(true),allow_observations:z.boolean()}).strict(),req.body);
    await transaction(async c=>{
      await c.query('SELECT id FROM users WHERE id=$1 FOR UPDATE',[u.id]);
      const p=await c.query('SELECT granted FROM care_preferences WHERE dependent_id=$1',[u.id]);if(!p.rows[0]?.granted)fail(403,'Autoriza primeiro os registos de bem-estar.');
      const invite=await c.query(`DELETE FROM care_invites i USING users u WHERE i.code_hash=$1 AND i.caregiver_id=$2 AND i.expires_at>now() AND u.id=i.caregiver_id AND u.role='caregiver' RETURNING i.caregiver_id`,[hash(v.code.toUpperCase().slice(4)),v.caregiver_id]);
      if(!invite.rows[0])fail(404,'Código inválido, expirado ou já utilizado.');
      await c.query('INSERT INTO care_links(caregiver_id,dependent_id,allow_observations) VALUES($1,$2,$3) ON CONFLICT(caregiver_id,dependent_id) DO UPDATE SET allow_observations=EXCLUDED.allow_observations',[invite.rows[0].caregiver_id,u.id,v.allow_observations]);
    });res.status(201).json({linked:true});
  }));
  router.patch('/care/links/:id',wrap(async(req,res)=>{
    const u=role(req,'dependent'),id=parse(uuid,req.params.id),v=parse(z.object({allow_observations:z.boolean()}).strict(),req.body);
    const result=await query('UPDATE care_links SET allow_observations=$3 WHERE dependent_id=$1 AND caregiver_id=$2',[u.id,id,v.allow_observations]);if(!result.rowCount)fail(404,'Associação não encontrada.');res.json(v);
  }));
  router.delete('/care/links/:id',wrap(async(req,res)=>{
    const u=monitoringRole(req),id=parse(uuid,req.params.id);
    const result=await query('DELETE FROM care_links WHERE caregiver_id=$1 AND dependent_id=$2',u.role==='dependent'?[id,u.id]:[u.id,id]);if(!result.rowCount)fail(404,'Associação não encontrada.');res.json({revoked:true});
  }));
  router.get('/care/people/:id',wrap(async(req,res)=>{
    const u=role(req,'caregiver'),id=parse(uuid,req.params.id);
    // Authorization is checked in the same query that reads records. Never return another person's unshared records.
    const result=await query(`SELECT u.display_name,l.allow_observations,r.id,r.source,r.created_at,r.payload_encrypted FROM care_links l JOIN care_preferences p ON p.dependent_id=l.dependent_id AND p.granted JOIN users u ON u.id=l.dependent_id LEFT JOIN LATERAL (SELECT id,source,created_at,payload_encrypted FROM care_records WHERE dependent_id=l.dependent_id ORDER BY created_at DESC,id DESC LIMIT 365) r ON true WHERE l.caregiver_id=$1 AND l.dependent_id=$2 ORDER BY r.created_at DESC,r.id DESC`,[u.id,id]);
    if(!result.rows.length)fail(404,'Pessoa não associada ou autorização revogada.');
    const records=result.rows.filter(r=>r.id).map(decode);res.json({id,display_name:result.rows[0].display_name,allow_observations:result.rows[0].allow_observations,records,alerts:wellbeingAlerts(records)});
  }));
  router.post('/care/records/:id',wrap(async(req,res)=>{
    const u=monitoringRole(req),id=parse(uuid,req.params.id),v=parse(recordSchema,req.body);
    if(u.role==='dependent'&&[v.mood,v.pain,v.energy,v.sleep].some(x=>x===null))fail(400,'Preenche os quatro indicadores do autorrelato.');
    if(u.role==='caregiver'&&[v.mood,v.pain,v.energy,v.sleep].every(x=>x===null)&&!v.note)fail(400,'Indica pelo menos um indicador ou uma observação.');
    const record=await transaction(async c=>{
      if(u.role==='dependent'&&id!==u.id)fail(404,'Pessoa não encontrada.');
      const p=await c.query('SELECT granted FROM care_preferences WHERE dependent_id=$1 FOR UPDATE',[id]);if(!p.rows[0]?.granted)fail(403,'Não existe autorização para este registo.');
      if(u.role==='caregiver'){
        const l=await c.query('SELECT allow_observations FROM care_links WHERE caregiver_id=$1 AND dependent_id=$2 FOR UPDATE',[u.id,id]);if(!l.rows[0]?.allow_observations)fail(403,'A pessoa cuidada não autorizou observações deste cuidador.');
      }
      return (await c.query('INSERT INTO care_records(dependent_id,author_id,source,payload_encrypted) VALUES($1,$2,$3,$4) RETURNING id,source,created_at,payload_encrypted',[id,u.id,u.role==='dependent'?'self':'caregiver',encrypt(v)])).rows[0];
    });res.status(201).json({record:decode(record)});
  }));
  router.delete('/care/records/:id',wrap(async(req,res)=>{
    const u=role(req,'dependent'),id=parse(uuid,req.params.id);const r=await query('DELETE FROM care_records WHERE id=$1 AND dependent_id=$2',[id,u.id]);if(!r.rowCount)fail(404,'Registo não encontrado.');res.json({deleted:true});
  }));
}
