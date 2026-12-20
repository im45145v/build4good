#!/usr/bin/env node
// report.mjs <N...>: aggregate crawl-N.json + actions-N.json + lint-N.json into deduped findings
// grouped by owner area (markdown on stdout, raw JSON in logs/report-data.json).
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { E2E_HOME } from './harness.mjs';

const Ns = process.argv.slice(2).length ? process.argv.slice(2) : ['0'];
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const rd = (f) => { try { return JSON.parse(fs.readFileSync(`${E2E_HOME}/logs/${f}`, 'utf8')); } catch { return null; } };

const OWNERS = [
  ['AI', /^\/api\/ai|[?&]tab=ai|ai_|\/ai\b/],
  ['Forum', /^\/projects\/[^/?]+(\/t\/|\?tab=(discussion|about)|$)/],
  ['Build', /^\/needs|[?&]tab=(needs|build|updates|team)|needs|tasks|offers|milestone/],
  ['People', /^\/(people|welcome|me|u|settings|admin|login|auth)|^\/api\/auth/],
  ['Home', /^\/($|\?)|^\/(search|feed\.xml|sitemap|robots|opengraph)/],
];
const ownerOfRoute = (u, extra = '') => { for (const [o, re] of OWNERS) if (re.test(u) || (extra && re.test(extra))) return o; return 'Other'; };
const ownerOfFile = (f) => {
  if (!f) return null;
  if (/^(lib\/ai|components\/ai|lib\/actions\/ai|app\/api\/ai)/.test(f)) return 'AI';
  if (/^(app\/projects\/\[slug\]|components\/forum|lib\/forum|lib\/actions\/forum)/.test(f)) return 'Forum';
  if (/^(components\/build|app\/needs|lib\/build|lib\/actions\/(needs|build))/.test(f)) return 'Build';
  if (/^(app\/(people|welcome|me|u|settings|admin)|components\/(people|notifications|nav|admin)|lib\/people|lib\/actions\/(people|notifications|moderation))/.test(f)) return 'People';
  if (/^(app\/page|app\/search|lib\/home|components\/(home|directory)|app\/(feed|sitemap|robots))/.test(f)) return 'Home';
  if (/^supabase/.test(f)) return 'DB';
  return null;
};
function grep(pattern) {
  try { return execFileSync('grep', ['-rnF', '--include=*.ts', '--include=*.tsx', pattern, 'app', 'lib', 'components'], { cwd: ROOT }).toString().trim().split('\n').slice(0, 4).map((l) => l.split(':').slice(0, 2).join(':') + ' ' + l.split(':').slice(2).join(':').trim().slice(0, 100)); } catch { return []; }
}
function locate(gw) {
  const u = decodeURIComponent(gw.url || '');
  const rpc = u.match(/^\/rpc\/([a-z_0-9]+)/);
  if (rpc) return grep(`rpc('${rpc[1]}'`);
  const t = u.match(/^\/([a-z_0-9]+)\?/)?.[1];
  const sel = u.match(/select=([^&]+)/)?.[1];
  let hits = [];
  if (sel) { const head = sel.split(',')[0].replace(/\(.*/, ''); hits = grep(sel.slice(0, 40)); if (!hits.length && t) hits = grep(`.from('${t}')`); }
  else if (t) hits = grep(`.from('${t}')`);
  return hits;
}

const PROBE = /^\/(projects|upvotes|posts)$|^\/projects\?slug=eq\.forest-greenness-monitor$|select=\*&limit=3|users\?select=email&limit=3|discord_webhook_url=not\.is\.null|or=\(hidden_at|hidden_at=not\.is\.null|^\/users\?id=eq|^\/rpc\/(admin_user_contacts|project_webhook_internal)$/;
const rows = new Map();
function add(sig, o) {
  const cur = rows.get(sig) ?? { sig, count: 0, personas: new Set(), routes: new Set(), ...o };
  cur.count++; if (o.persona) cur.personas.add(o.persona); if (o.route) cur.routes.add(o.route);
  rows.set(sig, cur);
}

for (const N of Ns) {
  const crawl = rd(`crawl-${N}.json`);
  for (const r of crawl?.results ?? []) {
    if (!r.bad) continue;
    for (const g of r.gw ?? []) {
      if (g.status === 404 && /\/auth\/v1|jwks/.test(g.url || '')) continue;
      if (PROBE.test(decodeURIComponent(g.url || ''))) continue; // requests made by rls-probe.mjs while a crawl was running
      const pattern = (g.url || '').replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, '<uuid>').replace(/offset=\d+/, 'offset=N').replace(/=eq\.[^&]*/g, '=eq.X').replace(/=in\.\([^)]*\)/g, '=in.(…)');
      add(`gw|${g.status}|${g.code}|${g.message}|${pattern}`, { kind: 'postgrest', persona: r.persona, route: r.url, gw: g, owner: ownerOfRoute(r.url, g.url) });
    }
    for (const l of r.appErrors ?? []) add(`app|${l.slice(0, 120)}`, { kind: 'app-log', persona: r.persona, route: r.url, msg: l, owner: ownerOfRoute(r.url) });
    if (r.boundary) add(`boundary|${r.url.replace(/[0-9a-f-]{36}/g, '<uuid>')}`, { kind: 'error-boundary', persona: r.persona, route: r.url, msg: r.boundary, owner: ownerOfRoute(r.url) });
    if (r.navError) add(`nav|${r.url}|${r.navError}`, { kind: 'nav-error', persona: r.persona, route: r.url, msg: r.navError, owner: ownerOfRoute(r.url) });
    if (r.status >= 500) add(`5xx|${r.url}|${r.status}`, { kind: 'http-5xx', persona: r.persona, route: r.url, msg: `${r.status} ${r.bodySnippet ?? ''}`, owner: ownerOfRoute(r.url) });
    if (r.status === 200 && /not found/i.test(r.title || '') && !(r.anomalies ?? []).some((a) => a.startsWith('soft 404'))) (r.anomalies ??= []).push(`soft 404: HTTP 200 for a "${r.title}" page (loading.tsx streams the response before notFound() runs)`);
    if (/spammy-crypto-thing/.test(r.url) && r.persona !== 'admin') r.anomalies = (r.anomalies ?? []).filter((a) => !/member_count|thread_count/.test(a));
    for (const a of r.anomalies ?? []) add(`anom|${a.replace(/\d+/g, 'N')}|${a.startsWith('soft 404') ? r.url.split('?')[0].replace(/\/(projects|u)\/[^/?]+/, '/$1/<x>').replace(/\/t\/[^/?]+/, '/t/<x>') : r.url.replace(/\/projects\/[^/?]+/, '/projects/<slug>')}`, { kind: 'empty-state', persona: r.persona, route: r.url, msg: a, owner: ownerOfRoute(r.url) });
    for (const c of r.pageerrors ?? []) add(`pageerror|${c.slice(0, 100)}`, { kind: 'pageerror', persona: r.persona, route: r.url, msg: c, owner: ownerOfRoute(r.url) });
    for (const c of r.console ?? []) add(`console|${c.slice(0, 100)}`, { kind: 'console', persona: r.persona, route: r.url, msg: c, owner: ownerOfRoute(r.url) });
    for (const c of r.failed ?? []) add(`failed|${c.replace(/[0-9a-f-]{36}/g, '<uuid>').slice(0, 100)}`, { kind: 'failed-request', persona: r.persona, route: r.url, msg: c, owner: ownerOfRoute(r.url) });
  }
  const act = rd(`actions-${N}.json`);
  for (const a of act?.results ?? []) {
    if (a.pass) continue;
    const owner = ownerOfRoute('', a.action + ' ' + (a.action.match(/upvote|thread|reply|react|flag|answer|pin/) ? '/projects/x/t/' : ''));
    for (const f of a.failures ?? []) add(`act|${a.action}|${f.slice(0, 100)}`, { kind: 'action-failed', persona: a.persona, route: a.action, msg: f, owner: ACTION_OWNER(a.action) });
    for (const g of a.gw ?? []) add(`act-gw|${a.action}|${g.code}|${g.message}`, { kind: 'postgrest', persona: a.persona, route: `action:${a.action}`, gw: g, owner: ACTION_OWNER(a.action) });
    for (const l of a.appErrors ?? []) add(`act-app|${a.action}|${l.slice(0, 100)}`, { kind: 'app-log', persona: a.persona, route: `action:${a.action}`, msg: l, owner: ACTION_OWNER(a.action) });
    if (a.harness && !(a.failures ?? []).length && !(a.gw ?? []).length) add(`harness|${a.action}`, { kind: 'harness-could-not-drive', persona: a.persona, route: `action:${a.action}`, msg: a.harness, owner: 'Harness' });
    for (const p of a.pageerrors ?? []) add(`act-pe|${a.action}|${p.slice(0, 80)}`, { kind: 'pageerror', persona: a.persona, route: `action:${a.action}`, msg: p, owner: ACTION_OWNER(a.action) });
  }
  const lint = rd(`lint-${N}.json`);
  for (const f of lint ?? []) if (!f.kind.endsWith('(info)')) add(`lint|${f.kind}|${f.file}:${f.line}`, { kind: 'lint-' + f.kind, route: `${f.file}:${f.line}`, msg: f.msg ?? f.message, owner: ownerOfFile(f.file) ?? 'Other', file: `${f.file}:${f.line}` });
}
function ACTION_OWNER(name) {
  if (/ai-/.test(name)) return 'AI';
  if (/upvote|create-thread|reply|react|flag-a-post|accept-answer|pin-lock|follow|freshness/.test(name)) return 'Forum';
  if (/offer|need|task|update|milestone/.test(name)) return 'Build';
  if (/onboarding|endorse|admin|muted|settings|notifications|magic|logout|set-status|me-/.test(name)) return 'People';
  if (/create-project|search/.test(name)) return 'Home';
  return 'Other';
}
const list = [...rows.values()].map((r) => ({ ...r, personas: [...r.personas], routes: [...r.routes].slice(0, 6), nRoutes: r.routes.size, where: r.gw ? locate(r.gw) : [] }));
for (const r of list) { if (r.where?.length && ownerOfFile(r.where[0].split(':')[0]) && r.kind === 'postgrest') r.owner = ownerOfFile(r.where[0].split(':')[0]); }
fs.writeFileSync(`${E2E_HOME}/logs/report-data.json`, JSON.stringify(list, null, 1));
const byOwner = {};
for (const r of list) (byOwner[r.owner] ??= []).push(r);
let md = '';
for (const [o, items] of Object.entries(byOwner).sort()) {
  md += `\n### ${o} (${items.length})\n\n| Kind | Where | Persona(s) | Detail | Source |\n|---|---|---|---|---|\n`;
  for (const r of items) {
    const detail = r.gw ? `HTTP ${r.gw.status} ${r.gw.code ?? ''} ${r.gw.message ?? ''}${r.gw.details ? ' / ' + r.gw.details : ''}${r.gw.hint ? ' / hint: ' + r.gw.hint : ''}<br>\`${decodeURIComponent(r.gw.method + ' ' + r.gw.url).slice(0, 220)}\`` : (r.msg ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ').slice(0, 300);
    md += `| ${r.kind} | ${r.routes.join('<br>')}${r.nRoutes > 6 ? ` (+${r.nRoutes - 6})` : ''} | ${r.personas.join(', ')} | ${detail.replace(/\|/g, '\\|')} | ${(r.where ?? []).slice(0, 2).join('<br>') || r.file || ''} |\n`;
  }
}
console.log(md);
console.error(`${list.length} distinct findings; ` + Object.entries(byOwner).map(([k, v]) => `${k}:${v.length}`).join(' '));
