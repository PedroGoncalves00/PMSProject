import pg from 'pg';
const {Pool}=pg;
if(!process.env.DATABASE_URL) throw new Error('DATABASE_URL não configurado');
export const pool=new Pool({connectionString:process.env.DATABASE_URL, max:10, idleTimeoutMillis:30000,connectionTimeoutMillis:6000});
export const query=(sql:string, params:unknown[]=[])=>(pool.query(sql,params));
