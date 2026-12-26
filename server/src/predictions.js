import { Router } from 'express';
import { z } from 'zod';
import { pool } from './db/pool.js';
import { requireAuth } from './auth.js';
import { openOver, locked } from './sim.js';

export const predictionRouter = Router();
const body = z.object({
  innings: z.number().int(),
  over: z.number().int(),
  bucket: z.enum(['0-5', '6-10', '11+']),
});

predictionRouter.get('/:id/open', (req, res) => res.json(openOver()));

predictionRouter.post('/:id/predictions', requireAuth, async (req, res) => {
  const p = body.safeParse(req.body);
  if (req.params.id !== 'demo' || !p.success) return res.status(400).json({ error: 'Invalid input' });
  const { innings, over, bucket } = p.data;
  await locked(async () => {
    const open = openOver();
    if (innings !== open.innings || over !== open.over)
      return res.status(409).json({ error: 'Over is locked or not open', open });
    const { rowCount } = await pool.query(
      `insert into predictions(user_id,match_id,innings,over_no,bucket)
       values($1,'demo',$2,$3,$4) on conflict do nothing`,
      [req.user.id, innings, over, bucket]);
    if (!rowCount) return res.status(409).json({ error: 'Already predicted' });
    res.status(201).json({ innings, over, bucket });
  });
});

predictionRouter.get('/:id/leaderboard', async (req, res) => {
  const { rows } = await pool.query(
    `select u.id as "userId", u.name, coalesce(sum(p.points),0)::int as points
     from predictions p join users u on u.id=p.user_id
     where p.match_id=$1 group by u.id order by points desc, u.name limit 50`,
    [req.params.id]);
  res.json({ leaderboard: rows });
});