// Shared helpers for crawl.mjs / actions.mjs (no npm deps; playwright is preinstalled globally).
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
export const { chromium } = (() => {
  for (const id of ['playwright', '/opt/node-tools/node_modules/playwright']) {
    try { return require(id); } catch {}
  }
  throw new Error('playwright not found');
})();

export const E2E_HOME = process.env.E2E_HOME || '/tmp/claude-0/s/730401058765/scratchpad/e2e';
export function instance(N) {
  return {
    N, db: `b4g_${N}`, gw: `http://127.0.0.1:${3101 + N * 10}`, app: `http://127.0.0.1:${3102 + N * 10}`,
    gwLog: `${E2E_HOME}/logs/gateway-${N}.jsonl`, appLog: `${E2E_HOME}/logs/app-${N}.log`,
  };
}

export const PERSONAS = {
  anon: null,
  member: 'asha@build4good.local',
  maintainer: 'kwame@build4good.local',
  admin: 'ada@build4good.local',
  moderator: 'grace@build4good.local',
  'new-user': 'newbie@build4good.local',
  muted: 'petepromo@build4good.local',
};

export function dbRows(inst, query) {
  const out = execFileSync('su', ['postgres', '-c', `psql -p 5432 -d ${inst.db} -At -q`], {
    input: `select coalesce(json_agg(t),'[]'::json) from (${query}) t;`, maxBuffer: 1 << 26,
  }).toString().trim();
  return JSON.parse(out || '[]');
}
export const dbExec = (inst, query) =>
  execFileSync('su', ['postgres', '-c', `psql -p 5432 -d ${inst.db} -At -q -v ON_ERROR_STOP=1`], { input: query }).toString();

export async function login(inst, email) {
  const r = await fetch(`${inst.gw}/__e2e/login`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, create: true }),
  });
  if (!r.ok) throw new Error(`login ${email}: ${r.status} ${await r.text()}`);
  return (await r.json()).cookies;
}

/** Fresh browser context for a persona (anon => no cookies). */
export async function newContext(browser, inst, persona) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, ignoreHTTPSErrors: true });
  const email = PERSONAS[persona];
  if (email) {
    const cookies = await login(inst, email);
    await ctx.addCookies(cookies.map((c) => ({ name: c.name, value: c.value, url: inst.app })));
  }
  return ctx;
}

export const fileSize = (f) => { try { return fs.statSync(f).size; } catch { return 0; } };
export function readSince(f, offset) {
  try {
    const fd = fs.openSync(f, 'r'); const size = fs.fstatSync(fd).size;
    const buf = Buffer.alloc(Math.max(0, size - offset)); fs.readSync(fd, buf, 0, buf.length, offset); fs.closeSync(fd);
    return buf.toString();
  } catch { return ''; }
}
export const gwSince = (inst, off) => readSince(inst.gwLog, off).split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return { raw: l }; } });
const NOISE = /^\s*$|^\s*(GET|POST) .* in \d+ms|Proxy environment|▲|✓|Ready in|Local:|Network:|Next\.js|^\s*-\s/;
export const appSince = (inst, off) => readSince(inst.appLog, off).split('\n').filter((l) => !NOISE.test(l));

/** Compact an gateway entry for reports. */
export function gwBrief(e) {
  if (e.kind !== 'rest') return e;
  const b = e.body && typeof e.body === 'object' ? e.body : { message: String(e.body).slice(0, 300) };
  return { status: e.status, method: e.method, url: e.url, role: e.role || e.jwt, code: b.code, message: b.message, details: b.details, hint: b.hint };
}
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
