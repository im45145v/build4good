#!/usr/bin/env node
// crawl.mjs <N> [--personas a,b] [--no-actions] [--only-actions] [--quick]
// Visits every route as every persona; records status, error boundaries, console/page
// errors, failed requests, empty-state anomalies, gateway (PostgREST) errors and app-log
// errors produced during each page. Then runs actions.mjs. Output: $E2E_HOME/logs/crawl-N.json
import fs from 'node:fs';
import { chromium, instance, PERSONAS, dbRows, newContext, fileSize, gwSince, appSince, gwBrief, sleep } from './harness.mjs';

const args = process.argv.slice(2);
const N = Number(args[0] ?? 0);
const opt = (n) => { const i = args.indexOf(n); return i > 0 ? args[i + 1] : undefined; };
const inst = instance(N);
const personas = (opt('--personas') || Object.keys(PERSONAS).join(',')).split(',');
const QUICK_ALL = args.includes('--quick');
if (args.includes('--only-actions')) { const { runActions } = await import('./actions.mjs'); await runActions(inst, N); process.exit(0); }

// ---------------- route inventory ----------------
const projects = dbRows(inst, `select p.id, p.slug, p.status, p.hidden_at is not null as hidden, p.thread_count, p.open_needs_count, p.member_count, p.update_count, p.ai_enabled from projects p order by p.slug`);
const threads = dbRows(inst, `select t.id, p.slug, t.type, t.reply_count, t.hidden_at is not null as hidden, t.deleted_at is not null as deleted from threads t join projects p on p.id=t.project_id order by t.created_at`);
const posts = dbRows(inst, `select po.id, t.id as thread_id, p.slug from posts po join threads t on t.id=po.thread_id join projects p on p.id=t.project_id order by po.created_at limit 5`);
const people = dbRows(inst, `select handle from users order by handle`);
const needs = dbRows(inst, `select n.id, p.slug from project_needs n join projects p on p.id=n.project_id limit 5`);
const aiRuns = dbRows(inst, `select id from ai_runs limit 3`);
const tags = dbRows(inst, `select slug from tags where is_curated limit 4`);
const discs = dbRows(inst, `select slug from disciplines order by id`);
const skills = dbRows(inst, `select slug from skills limit 3`);

const pick = (pred) => projects.find(pred)?.slug;
const rich = [...new Set([
  pick((p) => p.slug === 'forest-greenness-monitor'), pick((p) => p.status === 'archived'), pick((p) => p.hidden),
  pick((p) => p.status === 'shipped'), pick((p) => p.status === 'sponsored'), pick((p) => p.status === 'idea' && p.thread_count > 2),
  pick((p) => p.status === 'paused'), 'accessible-transit-maps', 'street-dog-feeding',
].filter(Boolean))];
const TABS = ['discussion', 'needs', 'team', 'build', 'updates', 'ai', 'about'];

function routes(persona) {
  const QUICK = QUICK_ALL || !['anon', 'member', 'admin'].includes(persona);
  const r = [];
  const add = (u, kind = 'page') => r.push({ url: u, kind });
  ['/', '/about', '/ecosystem', '/help-wanted', '/login', '/login?next=/me', '/login?error=link', '/people', '/needs', '/search',
   '/projects/new', '/me', '/me/notifications', '/settings', '/welcome', '/welcome/start',
   '/admin', '/admin/flags', '/admin/hidden', '/admin/log', '/admin/sanctions', '/admin/skills', '/admin/tags', '/admin/users', '/admin/verification',
  ].forEach((u) => add(u));
  // home directory permutations
  add('/?view=all');
  for (const sort of ['new', 'top', 'active', 'bogus']) add(`/?view=all&sort=${sort}`);
  for (const st of ['idea', 'needs-repo', 'active', 'paused', 'sponsored', 'shipped', 'archived', 'bogus']) add(`/?view=all&status=${st}`);
  add('/?view=all&help=1'); add('/?view=all&page=2'); add('/?view=all&page=999'); add('/?view=all&q=map');
  for (const t of tags.slice(0, QUICK ? 1 : 4)) add(`/?view=all&tag=${t.slug}`);
  add('/?view=all&status=active&sort=top&help=1&tag=' + (tags[0]?.slug ?? 'ml'));
  add('/?q=food'); add('/?tag=ml');
  // people
  for (const l of discs.slice(0, QUICK ? 2 : 16)) add(`/people?lens=${l.slug}`);
  add('/people?q=a'); add('/people?avail=open'); add('/people?avail=bogus'); add('/people?topic=health'); add('/people?topic=transport');
  for (const s of skills) add(`/people?skill=${s.slug}`);
  if (needs[0]) add(`/people?need=${needs[0].id}`);
  add('/people?need=not-a-uuid'); add('/people?cur=x');
  for (const h of (QUICK ? people.slice(0, 6) : people)) add(`/u/${h.handle}`);
  add('/u/does-not-exist'); add('/u/ADA'); add('/u/a');
  // needs board
  for (const l of discs.slice(0, QUICK ? 2 : 16)) add(`/needs?lens=${l.slug}`);
  for (const s of ['xs', 's', 'm', 'l', 'xl', 'small', 'bogus']) add(`/needs?size=${s}`);
  for (const s of ['open', 'claimed', 'closed', 'fulfilled', 'bogus']) add(`/needs?status=${s}`);
  add('/needs?fits=me'); add('/needs?fits=1'); add('/needs?q=map'); add('/needs?cursor=garbage'); add('/needs?lens=law&size=s&status=open&q=a');
  // search
  for (const q of ['map', 'food', 'a', '%', 'zzzzzz', "o'brien", 'law & order', 'x'.repeat(200)]) add(`/search?q=${encodeURIComponent(q)}`);
  for (const k of ['project', 'thread', 'post', 'need', 'person', 'bogus']) add(`/search?q=map&kind=${k}`);
  add('/search?q=map&kind=post&page=2');
  // projects
  const slugs = projects.map((p) => p.slug);
  for (const s of (QUICK ? rich : slugs)) add(`/projects/${s}`);
  for (const s of rich) for (const t of TABS.slice(QUICK ? 5 : 0)) add(`/projects/${s}?tab=${t}`);
  add('/projects/forest-greenness-monitor?tab=bogus'); add('/projects/does-not-exist'); add('/projects/does-not-exist?tab=build');
  for (const s of rich) add(`/projects/${s}/t/new`);
  for (const ty of ['question', 'idea', 'feedback', 'bogus']) add(`/projects/forest-greenness-monitor/t/new?type=${ty}`);
  add('/projects/does-not-exist/t/new');
  const thr = persona === 'admin' || persona === 'member' ? threads : threads.filter((_, i) => i % 6 === 0 || threads[i].hidden || threads[i].deleted);
  for (const t of (QUICK ? thr.slice(0, 8) : thr)) add(`/projects/${t.slug}/t/${t.id}`);
  for (const p of posts) add(`/projects/${p.slug}/t/${p.thread_id}#post-${p.id}`);
  add('/projects/forest-greenness-monitor/t/not-a-uuid'); add(`/projects/street-dog-feeding/t/${threads[0]?.id}`); // wrong project for thread
  add('/projects/forest-greenness-monitor/t/00000000-0000-4000-8000-00000000dead');
  // APIs / meta
  add('/api/health', 'api'); add('/feed.xml', 'api'); add('/feed.xml?type=threads', 'api'); add('/feed.xml?type=ideas', 'api'); add('/feed.xml?idea=forest-greenness-monitor', 'api');
  add('/feed.xml?idea=does-not-exist', 'api'); add('/feed.xml?type=bogus', 'api');
  add('/sitemap.xml', 'api'); add('/robots.txt', 'api'); add('/opengraph-image', 'api');
  for (const s of (QUICK ? rich.slice(0, 3) : rich)) add(`/projects/${s}/opengraph-image`, 'api');
  add('/projects/does-not-exist/opengraph-image', 'api');
  for (const a of aiRuns) add(`/api/ai/runs/${a.id}`, 'api');
  add('/api/ai/runs/not-a-uuid', 'api'); add('/api/ai/runs/00000000-0000-4000-8000-00000000dead', 'api');
  add('/api/auth/logout', 'api'); add('/api/auth/email', 'api'); add('/auth/callback', 'api'); add('/auth/callback?code=bad', 'api'); add('/auth/callback?token_hash=bad&type=magiclink', 'api');
  // 404s
  add('/this-does-not-exist'); add('/projects'); add('/u'); add('/admin/nope'); add('/favicon.ico', 'api');
  return r;
}

// ---------------- anomaly checks ----------------
const BOUNDARY = /Something went wrong|Application error|This page couldn.t be found|Internal Server Error|Unhandled Runtime Error|Digest:/i;
async function anomalies(page, route, persona) {
  const out = [];
  const u = new URL(route.url, 'http://x');
  const slugM = u.pathname.match(/^\/projects\/([^/]+)$/);
  try {
    if (slugM) {
      const p = projects.find((x) => x.slug === slugM[1]);
      const tab = u.searchParams.get('tab') || 'discussion';
      if (p && p.hidden && persona !== 'admin') return out; // hidden ideas render the not-found page
      if (p && tab === 'discussion' && p.thread_count > 0 && !p.hidden && persona !== 'x') {
        const n = await page.locator(`a[href^="/projects/${p.slug}/t/"]`).count();
        if (n === 0) out.push(`project has thread_count=${p.thread_count} in DB but page shows 0 thread links`);
      }
      if (p && tab === 'needs' && p.open_needs_count > 0) {
        const txt = await page.locator('main').innerText();
        if (/no (open )?needs/i.test(txt)) out.push(`project has open_needs_count=${p.open_needs_count} but page says no needs`);
      }
      if (p && tab === 'team' && p.member_count > 0) {
        const n = await page.locator('main a[href^="/u/"]').count();
        if (n === 0) out.push(`project has member_count=${p.member_count} but team tab shows no member links`);
      }
      if (p && tab === 'updates' && p.update_count > 0) {
        const txt = await page.locator('main').innerText();
        if (/no updates/i.test(txt)) out.push(`project has update_count=${p.update_count} but updates tab says none`);
      }
    }
    if (u.pathname === '/' && !u.search) {
      const n = await page.locator('a[href^="/projects/"]').count();
      if (n === 0) out.push('home feed shows zero project links');
    }
    if (u.pathname === '/' && u.searchParams.get('view') === 'all' && u.search === '?view=all') {
      const n = await page.locator('a[href^="/projects/"]').count();
      if (n === 0) out.push('directory shows zero project links');
    }
    if (u.pathname === '/people' && !u.search) {
      const n = await page.locator('a[href^="/u/"]').count();
      if (n === 0) out.push('/people shows zero profile links');
    }
    if (u.pathname === '/needs' && !u.search && needs.length) {
      const n = await page.locator('a[href^="/projects/"]').count();
      if (n === 0) out.push(`/needs shows zero need links (DB has ${needs.length}+ needs)`);
    }
    if (u.pathname === '/search' && ['map', 'food'].includes(u.searchParams.get('q') || '') && !u.searchParams.get('kind')) {
      const n = await page.locator('main a[href]').count();
      if (n < 3) out.push(`search for "${u.searchParams.get('q')}" returned almost nothing (${n} links)`);
    }
    if (/^\/u\/[^/]+$/.test(u.pathname) && people.some((x) => `/u/${x.handle}` === u.pathname)) {
      const t = await page.locator('main').innerText();
      if (t.length < 80) out.push('profile page nearly empty');
    }
    const tm = u.pathname.match(/^\/projects\/([^/]+)\/t\/([0-9a-f-]{36})$/);
    if (tm) {
      const th = threads.find((x) => x.id === tm[2]);
      if (th && th.slug === tm[1] && !th.hidden && !th.deleted && th.reply_count > 0) {
        const n = await page.locator('[id^="post-"]').count();
        if (n < 2) out.push(`thread has reply_count=${th.reply_count} but only ${n} post element(s) rendered`);
      }
    }
  } catch (e) { out.push('anomaly-check error: ' + e.message); }
  return out;
}

// ---------------- crawl ----------------
const results = [];
const browser = await chromium.launch();
const t0 = Date.now();
const OUT = `${process.env.E2E_HOME || '/tmp/claude-0/s/730401058765/scratchpad/e2e'}/logs/crawl-${N}.json`;
const flush = () => fs.writeFileSync(OUT, JSON.stringify({ at: new Date().toISOString(), routes: results.length, results }, null, 1));
for (const persona of personas) {
  let ctx;
  try { ctx = await newContext(browser, inst, persona); } catch (e) { console.log(`persona ${persona}: SKIPPED (${e.message.slice(0, 120)})`); continue; }
  const page = await ctx.newPage();
  let cur = { console: [], pageerrors: [], failed: [] };
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) cur.console.push(`[${m.type()}] ${m.text().slice(0, 400)}`); });
  page.on('pageerror', (e) => cur.pageerrors.push(String(e.message || e).slice(0, 400)));
  page.on('requestfailed', (rq) => cur.failed.push(`${rq.method()} ${rq.url().slice(0, 200)} ${rq.failure()?.errorText}`));
  page.on('response', (rs) => { if (rs.status() >= 400 && !rs.url().includes('/rest/v1/') && !rs.url().includes('/auth/v1/')) cur.failed.push(`HTTP ${rs.status()} ${rs.request().method()} ${rs.url().slice(0, 200)}`); });
  const list = routes(persona);
  for (const route of list) {
    cur = { console: [], pageerrors: [], failed: [] };
    const g0 = fileSize(inst.gwLog), a0 = fileSize(inst.appLog);
    const rec = { persona, url: route.url, kind: route.kind }; const ts0 = Date.now(); if (process.env.VERBOSE) console.log("..", persona, route.url);
    try {
      if (route.kind === 'api') {
        const rs = await ctx.request.get(inst.app + route.url, { maxRedirects: 0, timeout: 60000 });
        rec.status = rs.status(); rec.ctype = rs.headers()['content-type']; const body = await rs.body(); rec.bytes = body.length;
        if (rs.status() >= 500) rec.bodySnippet = body.toString().slice(0, 300);
      } else {
        const rs = await page.goto(inst.app + route.url, { waitUntil: 'load', timeout: 60000 });
        await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => { rec.idleTimeout = true; }); // e.g. /projects/new: a prefetch of the 404 route /projects never completes
        rec.status = rs?.status(); rec.finalUrl = page.url().replace(inst.app, '');
        rec.title = await page.title();
        const text = await page.locator('body').innerText().catch(() => '');
        rec.textLen = text.length;
        const m = text.match(BOUNDARY); if (m && !(rec.status === 404 && /couldn.t be found/i.test(m[0]))) rec.boundary = m[0];
        rec.anomalies = await anomalies(page, route, persona);
        if (rec.status === 200 && /not found/i.test(rec.title || '')) rec.anomalies.push(`soft 404: HTTP 200 for a "${rec.title}" page (loading.tsx streams the response before notFound() runs)`);
      }
    } catch (e) { rec.navError = String(e.message || e).split('\n')[0]; }
    await sleep(120);
    if (rec.status === 404 || rec.status === 410) { // the document's own failed-load is expected for 404 pages
      cur.console = cur.console.filter((c) => !/Failed to load resource.*404/.test(c));
      cur.failed = cur.failed.filter((c) => !c.includes(route.url.split('#')[0]));
    }
    rec.console = cur.console; rec.pageerrors = cur.pageerrors; rec.failed = cur.failed;
    rec.gw = gwSince(inst, g0).map(gwBrief);
    rec.appErrors = appSince(inst, a0).filter((l) => /error|⨯|failed|TypeError|Unhandled|digest/i.test(l)).slice(0, 8);
    rec.bad = !!(rec.navError || rec.boundary || rec.status >= 500 || rec.gw.length || rec.appErrors.length || rec.pageerrors.length || (rec.anomalies && rec.anomalies.length) || rec.console.length || rec.failed.length);
    rec.ms = Date.now() - ts0; results.push(rec);
    if (rec.bad) process.stdout.write(`! ${persona} ${route.url} -> ${rec.status ?? rec.navError} gw=${rec.gw.length} app=${rec.appErrors.length} anom=${rec.anomalies?.length ?? 0}\n`);
  }
  console.log(`persona ${persona}: ${list.length} routes done (${((Date.now() - t0) / 1000) | 0}s)`);
  flush();
  await ctx.close();
}
await browser.close();
flush();
console.log(`crawled ${results.length} page-loads; ${results.filter((r) => r.bad).length} flagged -> ${OUT}`);

if (!args.includes('--no-actions')) {
  try { const { runActions } = await import('./actions.mjs'); await runActions(inst, N); } catch (e) { if (e.code !== 'ERR_MODULE_NOT_FOUND') throw e; console.log('actions.mjs missing'); }
}
