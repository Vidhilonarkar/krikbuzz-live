import bcrypt from 'bcryptjs';
import { pool } from './db/pool.js';

for (const [email, name, role, pass] of [
  ['admin@test.com', 'Admin', 'admin', 'Admin@123'],
  ['fan@test.com', 'Fan', 'fan', 'Fan@123'],
]) {
  await pool.query(
    `insert into users(email,name,role,password_hash) values($1,$2,$3,$4)
     on conflict (email) do nothing`,
    [email, name, role, await bcrypt.hash(pass, 10)]);
}
console.log('Users seeded');
await pool.end();