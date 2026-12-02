import './config.js';
import bcrypt from 'bcryptjs';
import {randomBytes} from 'node:crypto';
import {query,pool} from './db.js';
const email='demonstracao@cuidar.local';
const password=randomBytes(9).toString('base64url')+'Aa1!';
try{
 const existing=(await query('SELECT id FROM users WHERE email=$1',[email])).rows[0];
 if(existing){console.log('A conta de demonstração já existe. Para recriar, elimine-a através da aplicação.');}
 else{
   const u=(await query("INSERT INTO users(email,display_name,password_hash) VALUES($1,'Cuidador Demo',$2) RETURNING id",[email,await bcrypt.hash(password,12)])).rows[0];
   await query("INSERT INTO consents(user_id,purpose,granted) VALUES($1,'health',true),($1,'chat',true)",[u.id]);
   for(let i=0;i<15;i++){
     const mood=2+(i%4),stress=1+(i*3%5);
     await query("INSERT INTO moods(user_id,mood,stress,wellbeing,triggers,created_at) VALUES($1,$2,$3,$4,'{}'::text[],now()-$5::interval)",[u.id,mood,stress,Math.max(1,6-stress),`${(14-i)*8} hours`]);
   }
   console.log('Conta de demonstração com dados INTEIRAMENTE FICTÍCIOS criada.');
   console.log(`Email: ${email}`);console.log(`Palavra-passe: ${password}`);
   console.log('Guarde estas credenciais; esta palavra-passe não será apresentada novamente.');
 }
}finally{await pool.end();}
