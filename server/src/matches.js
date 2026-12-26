import { Router } from 'express';
import { pool } from './db/pool.js';
import { requireAuth, requireAdmin } from './auth.js';
import { bowl, scoreOf } from './sim.js';
import { toMessage } from './ws.js';

export const matchRouter = Router();

matchRouter.get('/', async (req, res) => {
  const { rows } = await pool.query(
    `select m.*, (select coalesce(max(seq),0) from balls where match_id=m.id) as "lastSeq" from matches m`);
  res.json({ matches: rows.map(m => ({ ...m, score: m.id === 'demo' ? scoreOf() : null })) });
});

matchRouter.get('/:id/balls', async (req, res) => {
  const { rows } = await pool.query(
    'select * from balls where match_id=$1 and seq>$2 order by seq',
    [req.params.id, Number(req.query.since) || 0]);
  res.json({ balls: rows.map(toMessage) });
});

matchRouter.post('/:id/simulate', requireAuth, requireAdmin, async (req, res) => {
  if (req.params.id !== 'demo') return res.status(404).json({ error: 'Match not found' });
  res.json({ ball: toMessage(await bowl()) });
});