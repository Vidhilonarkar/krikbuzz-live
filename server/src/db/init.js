import { pool } from './pool.js';

await pool.query(`
create table if not exists users(
  id serial primary key, email text unique not null, name text not null,
  password_hash text not null, role text not null default 'fan');

create table if not exists matches(
  id text primary key, title text not null);

create table if not exists balls(
  match_id text references matches(id), seq int, innings int not null,
  over_no int not null, ball_no int not null, batter text, bowler text,
  runs int not null, extra_type text, extra_runs int not null default 0,
  is_wicket boolean not null default false, commentary text,
  primary key(match_id, seq));

create table if not exists predictions(
  user_id int references users(id), match_id text references matches(id),
  innings int, over_no int, bucket text not null, points int,
  primary key(user_id, match_id, innings, over_no));

create table if not exists chat(
  id serial primary key, match_id text references matches(id),
  user_id int references users(id), text text not null,
  created_at timestamptz default now());

insert into matches values('demo','Mumbai Mavericks vs Delhi Dynamos')
on conflict do nothing;
`);
console.log('Tables ready');
await pool.end();