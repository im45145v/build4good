#!/usr/bin/env node
// mint-jwt.mjs <anon|service_role|email> [--session] [--ttl secs] [--url http://127.0.0.1:3101] [--instance N]
//   anon | service_role -> the API key JWTs written to .env.local
//   <email>            -> user access token (needs the DB; looks the user up in b4g_N)
//   --session          -> full session JSON + cookie(s) for @supabase/ssr instead
import { execFileSync } from 'node:child_process';
import { anonKey, serviceKey, userAccessToken, buildSession, sessionCookies } from './jwt.mjs';

const args = process.argv.slice(2);
const flag = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args.splice(i, 2)[1] : d; };
const wantSession = args.includes('--session') && args.splice(args.indexOf('--session'), 1);
const inst = flag('--instance', '0');
const ttl = Number(flag('--ttl', '3600'));
const url = flag('--url', `http://127.0.0.1:${3101 + Number(inst) * 10}`);
const who = args[0];
if (!who) { console.error('usage: mint-jwt.mjs <anon|service_role|email> [--session]'); process.exit(2); }
if (who === 'anon') { console.log(anonKey()); process.exit(0); }
if (who === 'service_role') { console.log(serviceKey()); process.exit(0); }

const esc = (s) => "'" + String(s).replace(/'/g, "''") + "'";
const out = execFileSync('su', ['postgres', '-c', `psql -p 5432 -d b4g_${inst} -At -q`], {
  input: `select row_to_json(t) from (select id, email, raw_user_meta_data as user_metadata, raw_app_meta_data as app_metadata from auth.users where email = ${esc(who)}) t;`,
}).toString().trim();
if (!out) { console.error('no such user: ' + who); process.exit(1); }
const user = JSON.parse(out);
if (wantSession) {
  const s = buildSession(user, ttl);
  console.log(JSON.stringify({ session: s, cookies: sessionCookies(s, url) }, null, 2));
} else console.log(userAccessToken(user, ttl));
