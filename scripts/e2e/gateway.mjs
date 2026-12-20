#!/usr/bin/env node
// e2e gateway: proxies /rest/v1/* to PostgREST (logging every non-2xx as JSON
// lines) and fakes the slice of GoTrue that the app + @supabase/ssr use.
//   node gateway.mjs --port 3101 --pgrst 3100 --db b4g_0 --log logs/gateway-0.jsonl
import http from 'node:http';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { verify, buildSession, sessionCookies, userIdFromRefresh } from './jwt.mjs';

const arg = (n, d) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : d; };
const PORT = Number(arg('--port', 3101));
const PGRST = Number(arg('--pgrst', 3100));
const DB = arg('--db', 'b4g_0');
const LOG = arg('--log', `gateway-${DB}.jsonl`);
const PGPORT = arg('--pgport', '5432');
const SELF = `http://127.0.0.1:${PORT}`;

const logLine = (o) => fs.appendFileSync(LOG, JSON.stringify({ ts: Date.now(), ...o }) + '\n');

// ---------- tiny SQL helper (psql as postgres; no npm deps) ----------
const lit = (s) => "'" + String(s).replace(/'/g, "''") + "'";
function sql(query) {
  return new Promise((resolve, reject) => {
    const p = spawn('su', ['postgres', '-c', `psql -p ${PGPORT} -d ${DB} -At -q -v ON_ERROR_STOP=1`]);
    let out = '', err = '';
    p.stdout.on('data', (d) => (out += d)); p.stderr.on('data', (d) => (err += d));
    p.on('close', (code) => code === 0 ? resolve(out.trim()) : reject(new Error(err.trim() || `psql exit ${code}`)));
    p.stdin.end(`select coalesce(json_agg(t), '[]'::json) from (${query}) t;`);
  });
}
function exec(query) {
  return new Promise((resolve, reject) => {
    const p = spawn('su', ['postgres', '-c', `psql -p ${PGPORT} -d ${DB} -At -q -v ON_ERROR_STOP=1`]);
    let out = '', err = '';
    p.stdout.on('data', (d) => (out += d)); p.stderr.on('data', (d) => (err += d));
    p.on('close', (code) => code === 0 ? resolve(out.trim()) : reject(new Error(err.trim() || `psql exit ${code}`)));
    p.stdin.end(query);
  });
}
const rows = async (q) => JSON.parse((await sql(q)) || '[]');
const USER_COLS = `id, aud, role, email, email_confirmed_at, raw_app_meta_data as app_metadata,
  raw_user_meta_data as user_metadata, created_at, updated_at, last_sign_in_at`;
const shapeUser = (r) => ({
  id: r.id, aud: 'authenticated', role: 'authenticated', email: r.email, phone: '',
  email_confirmed_at: r.email_confirmed_at, confirmed_at: r.email_confirmed_at,
  app_metadata: r.app_metadata || { provider: 'email', providers: ['email'] },
  user_metadata: r.user_metadata || {},
  identities: [], created_at: r.created_at, updated_at: r.updated_at,
  last_sign_in_at: r.last_sign_in_at, is_anonymous: false,
});
const userById = async (id) => { const r = await rows(`select ${USER_COLS} from auth.users where id = ${lit(id)}::uuid`); return r[0] && shapeUser(r[0]); };
const userByEmail = async (e) => { const r = await rows(`select ${USER_COLS} from auth.users where lower(email) = lower(${lit(e)})`); return r[0] && shapeUser(r[0]); };
async function createUser(email, meta = {}) {
  const id = crypto.randomUUID();
  await exec(`insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
    confirmation_token, recovery_token, email_change_token_new, email_change, email_change_token_current, phone_change,
    phone_change_token, reauthentication_token, raw_app_meta_data, raw_user_meta_data, is_super_admin, created_at, updated_at)
    values (${lit(id)}, '00000000-0000-0000-0000-000000000000', 'authenticated','authenticated', ${lit(email)}, '', now(),
    '','','','','','','','', '{"provider":"email","providers":["email"]}', ${lit(JSON.stringify(meta))}::jsonb, false, now(), now())`);
  return userById(id);
}

// ---------- helpers ----------
const CORS = (req) => ({
  'access-control-allow-origin': req.headers.origin || '*',
  'access-control-allow-credentials': 'true',
  'access-control-allow-headers': req.headers['access-control-request-headers'] || '*',
  'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
  'access-control-expose-headers': '*',
  vary: 'Origin',
});
const readBody = (req) => new Promise((res) => { const c = []; req.on('data', (d) => c.push(d)); req.on('end', () => res(Buffer.concat(c))); });
const send = (req, res, status, obj, extra = {}) => {
  res.writeHead(status, { 'content-type': 'application/json', ...CORS(req), ...extra });
  res.end(obj === undefined ? '' : JSON.stringify(obj));
};
const authErr = (req, res, status, code, msg) => send(req, res, status, { code: status, error_code: code, msg });
const bearer = (req) => (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
const hashedToken = (email) => Buffer.from(JSON.stringify({ e: email, n: crypto.randomUUID(), t: Date.now() })).toString('base64url');

async function handleAuth(req, res, url) {
  const p = url.pathname.replace(/^\/auth\/v1/, '');
  const body = req.method === 'GET' ? {} : (() => { return readBody(req); })();
  const raw = await body;
  let json = {};
  try { if (raw && raw.length) json = JSON.parse(raw.toString()); } catch {}

  if (req.method === 'GET' && p === '/user') {
    let claims;
    try { claims = verify(bearer(req)); } catch (e) { return authErr(req, res, 401, 'bad_jwt', 'invalid JWT: ' + e.message); }
    if (claims.role !== 'authenticated') return authErr(req, res, 403, 'bad_jwt', 'not a user token');
    const u = await userById(claims.sub);
    return u ? send(req, res, 200, u) : authErr(req, res, 403, 'user_not_found', 'User from sub claim in JWT does not exist');
  }
  if (req.method === 'POST' && p === '/token') {
    const gt = url.searchParams.get('grant_type');
    if (gt === 'refresh_token') {
      const id = userIdFromRefresh(json.refresh_token);
      const u = id && (await userById(id));
      if (!u) return authErr(req, res, 400, 'refresh_token_not_found', 'Invalid Refresh Token: Refresh Token Not Found');
      return send(req, res, 200, buildSession(u));
    }
    return authErr(req, res, 400, 'unsupported_grant_type', `grant_type ${gt} not emulated`);
  }
  if (req.method === 'GET' && p === '/.well-known/jwks.json') return send(req, res, 404, { code: 404, msg: 'no jwks (HS256 dev secret)' });
  if (req.method === 'GET' && p === '/settings') return send(req, res, 200, { external: { email: true }, disable_signup: false, mailer_autoconfirm: true });
  if (req.method === 'POST' && p === '/logout') return send(req, res, 204);
  if (req.method === 'POST' && p === '/admin/users') {
    // service_role only
    try { if (verify(bearer(req)).role !== 'service_role') throw 0; } catch { return authErr(req, res, 403, 'not_admin', 'User not allowed'); }
    if (!json.email) return authErr(req, res, 422, 'validation_failed', 'email required');
    if (await userByEmail(json.email)) return authErr(req, res, 422, 'email_exists', 'A user with this email address has already been registered');
    return send(req, res, 200, await createUser(json.email, json.user_metadata || {}));
  }
  if (req.method === 'POST' && p === '/admin/generate_link') {
    try { if (verify(bearer(req)).role !== 'service_role') throw 0; } catch { return authErr(req, res, 403, 'not_admin', 'User not allowed'); }
    const u = await userByEmail(json.email || '');
    if (!u) return authErr(req, res, 404, 'user_not_found', 'User not found');
    const ht = hashedToken(u.email);
    return send(req, res, 200, {
      action_link: `${SELF}/auth/v1/verify?token=${ht}&type=magiclink`, email_otp: '123456',
      hashed_token: ht, redirect_to: json.redirect_to || '', verification_type: json.type || 'magiclink', ...u,
    });
  }
  if (req.method === 'POST' && p === '/verify') {
    let email;
    try { email = JSON.parse(Buffer.from(String(json.token_hash || ''), 'base64url').toString()).e; } catch {}
    const u = email && (await userByEmail(email));
    if (!u) return authErr(req, res, 403, 'otp_expired', 'Email link is invalid or has expired');
    return send(req, res, 200, buildSession(u));
  }
  return authErr(req, res, 404, 'not_emulated', `fake GoTrue: ${req.method} ${p} not implemented`);
}

async function handleE2E(req, res, url) {
  if (url.pathname === '/__e2e/health') return send(req, res, 200, { ok: true, db: DB });
  if (url.pathname === '/__e2e/login' && req.method === 'POST') {
    const j = JSON.parse((await readBody(req)).toString() || '{}');
    let u = await userByEmail(j.email || '');
    if (!u && j.create && j.email) u = await createUser(j.email, { name: j.name || j.email.split('@')[0] });
    if (!u) return send(req, res, 404, { error: 'no such user ' + j.email });
    const session = buildSession(u, j.ttl || 3600);
    return send(req, res, 200, { session, cookies: sessionCookies(session, SELF) });
  }
  return send(req, res, 404, { error: 'unknown __e2e route' });
}

function proxy(req, res, url) {
  const started = Date.now();
  const target = url.pathname.replace(/^\/rest\/v1/, '') + url.search;
  const chunks = [];
  req.on('data', (d) => chunks.push(d));
  req.on('end', () => {
    const reqBody = Buffer.concat(chunks);
    const headers = { ...req.headers, host: `127.0.0.1:${PGRST}` };
    const up = http.request({ host: '127.0.0.1', port: PGRST, path: target || '/', method: req.method, headers }, (pr) => {
      const out = []; let size = 0;
      pr.on('data', (d) => { if (size < 20000) { out.push(d); size += d.length; } });
      const h = { ...pr.headers, ...CORS(req) };
      res.writeHead(pr.statusCode, h);
      pr.pipe(res);
      pr.on('end', () => {
        if (pr.statusCode >= 300 && !req.headers['x-e2e-probe']) {
          let who = {};
          try { const c = verify(bearer(req)); who = { role: c.role, sub: c.sub }; } catch (e) { who = { jwt: 'invalid:' + e.message }; }
          let body = Buffer.concat(out).toString();
          try { body = JSON.parse(body); } catch {}
          logLine({ kind: 'rest', method: req.method, url: target, status: pr.statusCode, ms: Date.now() - started,
            ...who, body, reqBody: reqBody.length && req.method !== 'GET' ? reqBody.toString().slice(0, 1500) : undefined,
            profile: req.headers['accept-profile'] || req.headers['content-profile'] });
        }
      });
    });
    up.on('error', (e) => { logLine({ kind: 'rest', method: req.method, url: target, status: 502, body: String(e) }); send(req, res, 502, { message: 'PostgREST unreachable: ' + e.message }); });
    up.end(reqBody);
  });
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, SELF);
  try {
    if (req.method === 'OPTIONS') { res.writeHead(204, CORS(req)); return res.end(); }
    if (url.pathname.startsWith('/rest/v1')) return proxy(req, res, url);
    if (url.pathname.startsWith('/auth/v1')) return await handleAuth(req, res, url);
    if (url.pathname.startsWith('/__e2e/')) return await handleE2E(req, res, url);
    return send(req, res, 404, { message: 'gateway: no route ' + url.pathname });
  } catch (e) {
    logLine({ kind: 'gateway-error', url: req.url, error: String(e && e.stack || e) });
    send(req, res, 500, { message: String(e.message || e) });
  }
}).listen(PORT, '127.0.0.1', () => console.log(`gateway ${PORT} -> postgrest ${PGRST}, db ${DB}`));
