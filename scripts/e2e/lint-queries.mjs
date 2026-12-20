#!/usr/bin/env node
// lint-queries.mjs <N>: static cross-check of the app's PostgREST usage against the live schema.
//  * every .rpc('fn', {args}) : function exists, arg names match proargnames, role privileges
//  * every .from('t') ... select('<literal>') (also literals in the following 600 chars): GET /t?select=<lit>&limit=1 as service_role
// Output: $E2E_HOME/logs/lint-N.json (+ printed summary). Does not need the Next app, only DB + gateway.
import fs from 'node:fs';
import path from 'node:path';
import { instance, dbRows, E2E_HOME } from './harness.mjs';
import { serviceKey } from './jwt.mjs';

const N = Number(process.argv[2] ?? 0); const inst = instance(N);
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const files = [];
(function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) {
  if (['node_modules', '.next', '.open-next', '.git', 'scripts', 'docs', 'tests'].includes(e.name)) continue;
  const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (/\.(ts|tsx)$/.test(e.name)) files.push(p);
} })(ROOT);

const findings = [];
const lineOf = (src, idx) => src.slice(0, idx).split('\n').length;

// ---- RPC ----
const procs = dbRows(inst, `select p.proname, p.proargnames, p.pronargs, p.pronargdefaults,
  has_function_privilege('anon', p.oid, 'execute') anon, has_function_privilege('authenticated', p.oid, 'execute') auth,
  has_function_privilege('service_role', p.oid, 'execute') svc
  from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public'`);
const byName = new Map(); for (const p of procs) (byName.get(p.proname) ?? byName.set(p.proname, []).get(p.proname)).push(p);
for (const f of files) {
  const src = fs.readFileSync(f, 'utf8');
  for (const m of src.matchAll(/\.rpc\(\s*(['"`])([a-z_0-9]+)\1\s*(?:,\s*(\{[\s\S]*?\n?\s*\}|[a-zA-Z_.]+))?\s*[,)]/g)) {
    const name = m[2]; const rel = path.relative(ROOT, f); const line = lineOf(src, m.index);
    const cands = byName.get(name);
    if (!cands) { findings.push({ kind: 'rpc-missing', file: rel, line, fn: name, msg: `function public.${name} does not exist` }); continue; }
    const argsTxt = m[3] && m[3].startsWith('{') ? m[3] : null;
    if (argsTxt) {
      // top-level keys: identifier followed by ':' or shorthand `,`/`}`
      const keys = [...argsTxt.replace(/\([^()]*\)/g, '()').matchAll(/(?:^|[{,]\s*)([a-z_][a-z_0-9]*)\s*(?::|(?=[,}]))/gi)].map((x) => x[1]);
      const ok = cands.some((p) => keys.every((k) => (p.proargnames ?? []).includes(k)));
      if (!ok) findings.push({ kind: 'rpc-arg-mismatch', file: rel, line, fn: name, keys, accepted: cands.map((p) => p.proargnames), msg: `rpc ${name}: call keys [${keys}] do not match arg names` });
      const required = Math.min(...cands.map((p) => p.pronargs - p.pronargdefaults));
      if (keys.length < required) findings.push({ kind: 'rpc-missing-required-args', file: rel, line, fn: name, keys, msg: `rpc ${name}: ${keys.length} args passed, ${required} required` });
    } else if (cands.every((p) => p.pronargs - p.pronargdefaults > 0)) {
      findings.push({ kind: 'rpc-missing-required-args', file: rel, line, fn: name, msg: `rpc ${name} called with no args but needs some` });
    }
    const p0 = cands[0];
    const usesAdmin = /createAdminClient|getProjectWebhookInternal/.test(src);
    if (!p0.auth && !usesAdmin) findings.push({ kind: 'rpc-no-authenticated-grant', file: rel, line, fn: name, msg: `rpc ${name}: authenticated cannot EXECUTE and file does not use the service-role client` });
    else if (!p0.anon && !p0.auth === false && !usesAdmin) { /* authenticated-only: fine unless called for anon */ findings.push({ kind: 'rpc-anon-denied(info)', file: rel, line, fn: name, msg: `rpc ${name}: anon cannot EXECUTE (check it is never called signed-out)` }); }
  }
}

// ---- selects ----
const svc = serviceKey();
const seen = new Set();
async function trySelect(table, sel, rel, line) {
  const key = `${table}|${sel}`; if (seen.has(key)) return; seen.add(key);
  const url = `${inst.gw}/rest/v1/${table}?select=${encodeURIComponent(sel)}&limit=1`;
  const r = await fetch(url, { headers: { apikey: svc, authorization: `Bearer ${svc}` } });
  if (!r.ok) { const b = await r.json().catch(() => ({})); findings.push({ kind: 'select-error', file: rel, line, table, select: sel.slice(0, 300), status: r.status, code: b.code, message: b.message, hint: b.hint, details: b.details }); }
}
const tables = new Set(dbRows(inst, `select table_name as tbl from information_schema.tables where table_schema='public'`).map((r) => r.tbl));
for (const f of files) {
  const src = fs.readFileSync(f, 'utf8'); const rel = path.relative(ROOT, f);
  for (const m of src.matchAll(/\.from\(\s*['"`]([a-z_0-9]+)['"`]\s*\)/g)) {
    const table = m[1];
    if (!tables.has(table)) { if (!/storage/.test(src.slice(Math.max(0, m.index - 40), m.index))) findings.push({ kind: 'from-missing-table', file: rel, line: lineOf(src, m.index), table, msg: `table/view ${table} does not exist` }); continue; }
    const win = src.slice(m.index, m.index + 700).split(/\.from\(/)[1] ?? '';
    const sm = win.match(/\.select\(\s*(?:(['"`])((?:(?!\1)[^\\]|\\.)*?)\1)/);
    if (sm && !sm[2].includes('${')) await trySelect(table, sm[2].replace(/\s+/g, ' ').trim(), rel, lineOf(src, m.index));
  }
  // shared column constants: const FOO_COLS = '...'  used with an explicit table in the name?  (skipped; runtime crawl covers)
}
const out = `${E2E_HOME}/logs/lint-${N}.json`;
fs.writeFileSync(out, JSON.stringify(findings, null, 1));
const by = {}; for (const x of findings) by[x.kind] = (by[x.kind] ?? 0) + 1;
console.log(`lint: ${seen.size} distinct selects checked, ${findings.length} findings`, by, '->', out);
for (const x of findings.filter((x) => !x.kind.endsWith('(info)'))) console.log(`- ${x.kind} ${x.file}:${x.line} ${x.msg ?? x.message ?? ''} ${x.select ? '[' + x.select.slice(0, 120) + ']' : ''}`);
