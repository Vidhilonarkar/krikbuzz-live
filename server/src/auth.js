import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { pool } from './db/pool.js';

export const authRouter = Router();
const creds = z.object({
  email: z.string().email().toLowerCase(),
  password: z.string().min(6).max(72),
});
const signup = creds.extend({ name: z.string().trim().min(1).max(40) });

function send(res, u) {
  const user = { id: u.id, email: u.email, name: u.name, role: u.role };
  const token = jwt.sign(user, process.env.JWT_SECRET, { expiresIn: '7d' });
  res.json({ token, user });
}

authRouter.post('/signup', async (req, res) => {
  const p = signup.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Invalid input' });
  const { email, password, name } = p.data;
  const { rows } = await pool.query(
    `insert into users(email,name,password_hash) values($1,$2,$3)
     on conflict (email) do nothing returning *`,
    [email, name, await bcrypt.hash(password, 10)]);
  if (!rows[0]) return res.status(409).json({ error: 'Email already used' });
  send(res, rows[0]);
});

authRouter.post('/login', async (req, res) => {
  const p = creds.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Invalid input' });
  const { rows } = await pool.query('select * from users where email=$1', [p.data.email]);
  if (!rows[0] || !(await bcrypt.compare(p.data.password, rows[0].password_hash)))
    return res.status(401).json({ error: 'Wrong email or password' });
  send(res, rows[0]);
});

export function requireAuth(req, res, next) {
  try {
    const token = req.headers.authorization?.split(' ')[1];
    req.user = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ error: 'Login required' });
  }
}

export const requireAdmin = (req, res, next) =>
  req.user.role === 'admin' ? next() : res.status(403).json({ error: 'Admin only' });