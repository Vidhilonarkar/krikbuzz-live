import 'dotenv/config';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { authRouter } from './auth.js';
import { matchRouter } from './matches.js';
import { predictionRouter } from './predictions.js';
import { attachWs } from './ws.js';
import { startSim } from './sim.js';

const app = express();
app.use(helmet(), cors(), express.json());
app.get('/api/health', (req, res) => res.json({ status: 'ok' }));
app.use('/api/auth', authRouter);

app.use('/api/matches', matchRouter);
app.use('/api/matches', predictionRouter);
const port = process.env.PORT || 3000;
const server = app.listen(port, () => console.log(`Running on ${port}`));
attachWs(server);
await startSim();