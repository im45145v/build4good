// HS256 JWT helpers (node:crypto only) + session/cookie builders shared by the
// gateway, mint-jwt.mjs and crawl.mjs.
import crypto from 'node:crypto';

export const SECRET =
  process.env.E2E_JWT_SECRET || 'e2e-dev-jwt-secret-0123456789-abcdefghijklmnop';

const b64u = (b) => Buffer.from(b).toString('base64url');

export function sign(payload, secret = SECRET) {
  const h = b64u(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const p = b64u(JSON.stringify(payload));
  const s = crypto.createHmac('sha256', secret).update(`${h}.${p}`).digest('base64url');
  return `${h}.${p}.${s}`;
}

export function verify(token, secret = SECRET) {
  const parts = String(token || '').split('.');
  if (parts.length !== 3) throw new Error('malformed');
  const expect = crypto.createHmac('sha256', secret).update(`${parts[0]}.${parts[1]}`).digest();
  const got = Buffer.from(parts[2], 'base64url');
  if (got.length !== expect.length || !crypto.timingSafeEqual(got, expect)) throw new Error('bad signature');
  const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString());
  if (payload.exp && payload.exp < Math.floor(Date.now() / 1000)) throw new Error('expired');
  return payload;
}

const now = () => Math.floor(Date.now() / 1000);
const TEN_YEARS = 10 * 365 * 86400;

export const anonKey = (secret = SECRET) =>
  sign({ iss: 'e2e', role: 'anon', iat: now(), exp: now() + TEN_YEARS }, secret);
export const serviceKey = (secret = SECRET) =>
  sign({ iss: 'e2e', role: 'service_role', iat: now(), exp: now() + TEN_YEARS }, secret);

/** user = {id,email,user_metadata,app_metadata,...} */
export function userAccessToken(user, ttl = 3600) {
  return sign({
    iss: 'e2e', aud: 'authenticated', role: 'authenticated',
    sub: user.id, email: user.email, phone: '',
    app_metadata: user.app_metadata || { provider: 'email', providers: ['email'] },
    user_metadata: user.user_metadata || {},
    session_id: crypto.randomUUID(), is_anonymous: false,
    iat: now(), exp: now() + ttl,
  });
}

export const refreshTokenFor = (user) => 'rt.' + b64u(user.id);
export const userIdFromRefresh = (t) =>
  String(t).startsWith('rt.') ? Buffer.from(String(t).slice(3), 'base64url').toString() : null;

export function buildSession(user, ttl = 3600) {
  return {
    access_token: userAccessToken(user, ttl),
    token_type: 'bearer',
    expires_in: ttl,
    expires_at: now() + ttl,
    refresh_token: refreshTokenFor(user),
    user,
  };
}

/**
 * Cookies @supabase/ssr (0.12, cookieEncoding base64url) expects:
 * name `sb-<first hostname label>-auth-token`, value `base64-`+base64url(JSON),
 * split into `.0 .1 ...` chunks when encodeURIComponent(value) > 3180 chars.
 */
export function sessionCookies(session, supabaseUrl) {
  const ref = new URL(supabaseUrl).hostname.split('.')[0];
  const key = `sb-${ref}-auth-token`;
  const value = 'base64-' + Buffer.from(JSON.stringify(session)).toString('base64url');
  const MAX = 3180;
  if (encodeURIComponent(value).length <= MAX) return [{ name: key, value }];
  const out = []; let rest = encodeURIComponent(value); let i = 0;
  while (rest.length) {
    let head = rest.slice(0, MAX);
    const esc = head.lastIndexOf('%');
    if (esc > MAX - 3) head = head.slice(0, esc);
    out.push({ name: `${key}.${i++}`, value: decodeURIComponent(head) });
    rest = rest.slice(head.length);
  }
  return out;
}
