# Architecture
```mermaid
flowchart LR
  Web[React app] -->|REST| API[Express]
  Web <-->|WebSocket| Hub[ws hub]
  Sim[Simulator] --> DB[(Postgres)]
  Sim --> Hub
  API --> DB
  API --> Groq
  Sim --> Groq
```
## Data model
users, matches, balls (key: match_id, seq), predictions (one per user per over), chat.

## Decisions and trade-offs
- Balls are saved before broadcast, so replay never misses one.
- Live balls are buffered while a reconnecting client gets missed ones.
- SQL computes Ask numbers; the LLM only picks the question type.
- Commentary starts as a template; AI rewrites batches to save free quota, so some lines stay templates.
- Moderation falls back to a word list if the LLM fails.
- Single instance: rate limits are in memory.
- Only the latest 5,000 balls are kept, to fit the free database.

## At 100,000 fans
The single Node process breaks first. Next: several instances with Redis pub/sub and shared rate limits, and cached replay.