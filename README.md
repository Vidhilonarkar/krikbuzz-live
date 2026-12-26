# Krikbuzz Live
Real-time cricket match centre with AI.
Live: https://krikbuzz-live-q64m.onrender.com

## Setup
1. Copy `.env.example` values into `server/.env`
2. `cd server && npm install && node src/db/init.js && node src/seed.js`
3. `cd ../client && npm install && npm run build`
4. `cd ../server && node src/index.js`, then open http://localhost:3000
Tests: `cd server && node --test --test-force-exit`

## Test logins
- Fan: fan@test.com / Fan@123
- Admin: admin@test.com / Admin@123

## Feature status
Done: auth and roles, live feed, replay, predictions, leaderboard, chat with moderation, commentary, Ask, voice Ask.
Not done: Redis scaling, innings summary, push notifications, offline PWA.
Commentary: every ball gets a template line instantly; AI rewrites lines in batches within free limits, so some stay as templates.

## Load test
50 clients, 15 balls: 0 missed, worst spread between clients 658 ms.

## AI usage log
Claude: planning, most of the backend and frontend code, debugging, tests and docs.
My work: setup, database, deployment, testing.
Groq (openai/gpt-oss-20b): commentary, Ask classification, moderation.

## Tests:
 `cd server && node --test --test-force-exit` (API tests run against the live link)