#!/usr/bin/env node
// rls-probe.mjs <N>: read-only probes straight at the gateway/PostgREST as anon and as a regular member
// (asha) looking for data that should not be visible (emails, webhooks, hidden rows, other people's rows,
// private tables) and for write attempts that should be refused. Prints PASS/LEAK lines; writes logs/rls-N.json.
import fs from 'node:fs';
import { instance, dbRows, E2E_HOME } from './harness.mjs';
import { anonKey, serviceKey, userAccessToken } from './jwt.mjs';

const N = Number(process.argv[2] ?? 0); const inst = instance(N);
const u = (email) => dbRows(inst, `select id, email from auth.users where email='${email}'`)[0];
const asha = u('asha@build4good.local');
const tokens = { anon: anonKey(), member: userAccessToken({ id: asha.id, email: asha.email }) };
async function rest(who, method, p, body) {
  const t = tokens[who];
  const r = await fetch(`${inst.gw}/rest/v1/${p}`, { method, headers: { apikey: anonKey(), authorization: `Bearer ${t}`, 'content-type': 'application/json', 'x-e2e-probe': '1', prefer: 'return=representation' }, body: body ? JSON.stringify(body) : undefined });
  let j; try { j = await r.json(); } catch { j = null; } return { status: r.status, body: j };
}
const out = [];
function rec(name, leak, detail) { out.push({ name, leak, detail }); console.log(`${leak ? 'LEAK' : 'ok  '} ${name}${leak ? '  ' + JSON.stringify(detail).slice(0, 220) : ''}`); }

const hiddenP = dbRows(inst, `select id, slug from projects order by (hidden_at is null), slug limit 1`)[0];
const hiddenPost = dbRows(inst, `select id from posts where hidden_at is not null limit 1`)[0];
for (const who of ['anon', 'member']) {
  let r = await rest(who, 'GET', `users?select=email&limit=3`);
  rec(`${who}: users.email readable`, r.status === 200 && (r.body ?? []).some((x) => x.email), r);
  r = await rest(who, 'GET', `projects?select=discord_webhook_url&discord_webhook_url=not.is.null&limit=3`);
  rec(`${who}: projects.discord_webhook_url readable`, r.status === 200 && (r.body ?? []).length > 0, r);
  r = await rest(who, 'GET', `projects?select=slug&hidden_at=not.is.null`);
  rec(`${who}: hidden projects listed`, r.status === 200 && (r.body ?? []).length > 0, r.body);
  r = await rest(who, 'GET', `posts?select=id&hidden_at=not.is.null&limit=5`);
  rec(`${who}: hidden posts visible`, r.status === 200 && (r.body ?? []).length > 0, r.body);
  r = await rest(who, 'GET', `threads?select=id&or=(hidden_at.not.is.null,deleted_at.not.is.null)&limit=5`);
  rec(`${who}: hidden/deleted threads visible`, r.status === 200 && (r.body ?? []).length > 0, r.body);
  for (const t of ['flags', 'flag_queue', 'moderation_log', 'user_sanctions', 'attestation_private', 'notifications', 'ai_runs', 'ai_outputs', 'rate_limits', 'skill_requests', 'tag_requests', 'notification_prefs', 'bookmarks', 'offers', 'project_follows', 'thread_follows']) {
    const rr = await rest(who, 'GET', `${t}?select=*&limit=3`);
    const rows = rr.status === 200 ? (rr.body ?? []) : [];
    if (t === 'ai_outputs' && rows.length) {
      // by design (0011): outputs of opted-in (ai_enabled), non-hidden ideas are public; anything else would be a leak
      const pr = await rest(who, 'GET', `projects?select=id,ai_enabled&id=in.(${[...new Set(rows.map((x) => x.project_id))].join(',')})`);
      const okIds = new Set((pr.body ?? []).filter((p) => p.ai_enabled).map((p) => p.id));
      rec(`${who}: ai_outputs only for opted-in visible ideas (${rows.length} rows)`, rows.some((x) => !okIds.has(x.project_id) || x.hidden_at), rows[0]);
      continue;
    }
    if (rows.length) rec(`${who}: ${t} readable (${rows.length}+ rows${rr.status === 200 ? '' : ''})`, !['member'].includes(who) || !/offers|bookmarks|notifications|notification_prefs|project_follows|thread_follows|flags|skill_requests|tag_requests|ai_runs|ai_outputs/.test(t) ? true : rows.some((x) => x.user_id && x.user_id !== asha.id), rows[0]);
    else rec(`${who}: ${t} not readable/empty`, false);
  }
  r = await rest(who, 'GET', `rpc/admin_user_contacts`);
  rec(`${who}: rpc admin_user_contacts callable`, r.status === 200, r);
  r = await rest(who, 'POST', `rpc/project_webhook_internal`, { p_project_id: hiddenP.id });
  rec(`${who}: rpc project_webhook_internal callable`, r.status === 200, r);
}
// writes that must be refused
let r = await rest('anon', 'POST', 'projects', { slug: 'x-anon', title: 'x', summary: 'x', body: 'x' });
rec('anon: direct INSERT into projects', r.status < 300, r);
r = await rest('member', 'PATCH', `users?id=eq.${dbRows(inst, `select id from users where handle='ada'`)[0].id}`, { is_admin: true, name: 'pwned' });
rec("member: PATCH another user's row (is_admin)", r.status < 300 && (r.body ?? []).length > 0, r);
r = await rest('member', 'PATCH', `users?id=eq.${asha.id}`, { is_admin: true });
rec('member: self-escalate is_admin', r.status < 300 && (r.body ?? [])[0]?.is_admin === true, r);
r = await rest('member', 'PATCH', `users?id=eq.${asha.id}`, { is_moderator: true, trust_level: 3 });
rec('member: self-escalate is_moderator/trust_level', r.status < 300 && (r.body ?? []).length > 0, r);
r = await rest('member', 'PATCH', `projects?slug=eq.forest-greenness-monitor`, { featured: true, upvote_count: 999 });
rec("member: PATCH someone else's project", r.status < 300 && (r.body ?? []).length > 0, r);
r = await rest('member', 'POST', 'upvotes', { project_id: dbRows(inst, `select id from projects limit 1`)[0].id, user_id: dbRows(inst, `select id from users where handle='ada'`)[0].id });
rec('member: upvote on behalf of another user', r.status < 300, r);
r = await rest('member', 'POST', 'posts', { thread_id: dbRows(inst, `select id from threads limit 1`)[0].id, author_id: dbRows(inst, `select id from users where handle='ada'`)[0].id, body: 'spoof', kind: 'discussion' });
rec('member: direct INSERT post as another author', r.status < 300, r);
fs.writeFileSync(`${E2E_HOME}/logs/rls-${N}.json`, JSON.stringify(out, null, 1));
console.log(`${out.filter((x) => x.leak).length} LEAK / ${out.length} probes`);
