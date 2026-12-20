// actions.mjs : drives server actions through the real UI as the right persona.
// Export: runActions(inst, N). Standalone: node actions.mjs <N> [--only name,name]
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium, instance, PERSONAS, dbRows, dbExec, newContext, fileSize, gwSince, appSince, gwBrief, sleep, E2E_HOME, readSince } from './harness.mjs';

const Q = (s) => String(s).replace(/'/g, "''");
const one = (inst, q) => dbRows(inst, q)[0];

export async function runActions(inst, N, only) {
  const browser = await chromium.launch();
  const ctxs = {};
  const getCtx = async (p) => (ctxs[p] ??= await newContext(browser, inst, p));
  const results = [];
  const go = (page, u) => page.goto(inst.app + u, { waitUntil: 'networkidle', timeout: 60000 });
  const alerts = async (page) => (await page.locator('[role=alert]').allInnerTexts().catch(() => [])).map((t) => t.trim()).filter(Boolean);
  const status = async (page) => (await page.locator('[role=status]').allInnerTexts().catch(() => [])).map((t) => t.trim()).filter(Boolean);
  const settle = async (page, ms = 1500) => { await page.waitForLoadState('networkidle').catch(() => {}); await sleep(ms); };

  async function scenario(name, persona, fn) {
    if (only && !only.includes(name)) return;
    const ctx = await getCtx(persona);
    const page = await ctx.newPage();
    const cur = { console: [], pageerrors: [] };
    page.on('console', (m) => { if (m.type() === 'error') cur.console.push(m.text().slice(0, 300)); });
    page.on('pageerror', (e) => cur.pageerrors.push(String(e.message || e).slice(0, 300)));
    const g0 = fileSize(inst.gwLog), a0 = fileSize(inst.appLog);
    const rec = { action: name, persona, notes: [] };
    const note = (s) => rec.notes.push(s);
    // expect(cond, msg): app-level assertion => failure of the APP (not harness)
    const failures = [];
    const expectTrue = (cond, msg) => { if (!cond) failures.push(msg); };
    try { await fn({ page, ctx, note, expectTrue, go: (u) => go(page, u), alerts: () => alerts(page), status: () => status(page), settle: (ms) => settle(page, ms) }); }
    catch (e) { rec.harness = String(e.message || e).split('\n').slice(0, 3).join(' | '); }
    await sleep(300);
    if (rec.notes.some((n) => n.startsWith('SKIPPED'))) rec.skipped = true;
    rec.failures = failures;
    rec.gw = gwSince(inst, g0).map(gwBrief);
    rec.appErrors = appSince(inst, a0).filter((l) => /error|⨯|failed|TypeError|Unhandled|digest/i.test(l)).filter((l) => !(rec.skipped && /No mail transport/.test(l))).slice(0, 8);
    rec.console = cur.console.filter((c) => !/Failed to load resource/.test(c)); rec.pageerrors = cur.pageerrors;
    rec.pass = !rec.harness && !failures.length && !rec.gw.length && !rec.appErrors.length && !rec.pageerrors.length;
    results.push(rec);
    console.log(`${rec.pass ? 'PASS' : rec.harness && !failures.length && !rec.gw.length ? 'HARNESS' : 'FAIL'} ${name} (${persona})${rec.harness ? ' harness: ' + rec.harness : ''}${failures.length ? ' failures: ' + failures.join('; ') : ''} gw=${rec.gw.length} app=${rec.appErrors.length}`);
    await page.close();
  }

  // ---------- data ----------
  const D = {
    promo: one(inst, `select id, slug, upvote_count, status from projects where status='idea' and upvote_count=2 and hidden_at is null order by slug limit 1`),
    fgm: one(inst, `select id, slug from projects where slug='forest-greenness-monitor'`),
  };

  // 1. upvote, with the 3rd upvote auto-promoting idea -> needs-repo
  await scenario('upvote-autopromote', 'member', async ({ page, go, settle, expectTrue, note }) => {
    await go(`/projects/${D.promo.slug}`);
    const btn = page.getByRole('button', { name: /^(Upvote this idea|Upvote\b)/ }).first();
    await btn.click(); await settle();
    const row = one(inst, `select status, upvote_count from projects where id='${D.promo.id}'`);
    note(`before: ${D.promo.status}/${D.promo.upvote_count}  after: ${row.status}/${row.upvote_count}`);
    expectTrue(row.upvote_count === D.promo.upvote_count + 1, `upvote_count did not increment (${row.upvote_count})`);
    expectTrue(row.status === 'needs-repo', `3rd upvote should auto-promote to needs-repo, status=${row.status}`);
    // toggle off then on again via UI
    await go(`/projects/${D.promo.slug}`);
    await page.getByRole('button', { name: /^(You upvoted this|Upvoted)/ }).first().click(); await settle();
    const r2 = one(inst, `select upvote_count from projects where id='${D.promo.id}'`);
    expectTrue(r2.upvote_count === D.promo.upvote_count, `un-upvote did not decrement (${r2.upvote_count})`);
  });

  await scenario('upvote-anon-redirects', 'anon', async ({ page, go, settle, expectTrue }) => {
    await go(`/projects/open-bus-times`);
    await page.getByRole('button', { name: /^(Upvote this idea|Upvote\b)/ }).first().click(); await settle(800);
    expectTrue(/\/login/.test(page.url()), `anon upvote should go to /login, at ${page.url()}`);
  });

  // 2. create thread
  await scenario('create-thread', 'member', async ({ page, go, settle, expectTrue, note, alerts }) => {
    await go(`/projects/${D.fgm.slug}/t/new`);
    await page.getByLabel('Title').fill('E2E harness thread: how do we validate canopy photos?');
    await page.locator('textarea').first().fill('Created by the e2e harness. Looking for ideas on validating user-submitted canopy photos before they reach the index.');
    await page.getByRole('button', { name: /Start thread|Post/ }).last().click();
    await page.waitForURL(/\/t\/[0-9a-f-]{36}/, { timeout: 15000 }).catch(() => {});
    await settle();
    note('landed on ' + page.url().replace(inst.app, ''));
    const a = await alerts(); if (a.length) note('alerts: ' + a.join(' / '));
    const row = one(inst, `select id from threads where title like 'E2E harness thread%'`);
    expectTrue(!!row, 'thread row not created' + (a.length ? ` (UI: ${a.join(' / ')})` : ''));
    expectTrue(/\/t\/[0-9a-f-]{36}/.test(page.url()), 'did not redirect to the new thread');
  });

  await scenario('create-thread-expert-wanted-legal-lens', 'member', async ({ page, go, settle, expectTrue, note, alerts }) => {
    await go(`/projects/${D.fgm.slug}/t/new?type=expert_wanted`);
    await page.getByLabel('Title').fill('E2E harness: need a privacy lawyer for photo consent');
    await page.locator('label', { has: page.locator('input[name=wanted][value=legal]') }).click();
    await page.getByLabel('Speaking as').selectOption('legal').catch((e) => note('lens select: ' + e.message.slice(0, 80)));
    await page.locator('textarea').first().fill('Created by the e2e harness. We need someone to check consent wording for crowd-sourced photos.');
    const ack = page.getByLabel(/I understand this is peer input/); if (await ack.count()) await ack.check();
    await page.getByRole('button', { name: /Post|Start/ }).last().click();
    await page.waitForURL(/\/t\/[0-9a-f-]{36}/, { timeout: 15000 }).catch(() => {});
    await settle();
    const a = await alerts();
    const row = one(inst, `select id, type from threads where title like 'E2E harness: need a privacy%'`);
    note(`thread=${JSON.stringify(row)} alerts=${a.join(' / ')}`);
    expectTrue(!!row, 'expert_wanted thread not created' + (a.length ? ` (UI: ${a.join(' / ')})` : ''));
  });

  // 3. reply with a professional lens + disclaimer, 4. react, 14. flag
  const thr = one(inst, `select t.id, p.slug from threads t join projects p on p.id=t.project_id where p.slug='community-fridge-routing' and t.hidden_at is null and t.deleted_at is null and not t.locked and t.reply_count > 1 order by t.created_at limit 1`);
  await scenario('reply-professional-lens', 'member', async ({ page, go, settle, expectTrue, note, alerts }) => {
    await go(`/projects/${thr.slug}/t/${thr.id}`);
    const before = one(inst, `select count(*)::int c from posts where thread_id='${thr.id}'`).c;
    const form = page.locator('form', { has: page.getByRole('heading', { name: 'Add your lens' }) });
    await form.getByRole('radio', { name: /Legal/ }).check({ force: true });
    await form.locator('textarea').fill('E2E harness reply speaking as legal lens. From a peer perspective, check local food-safety donor rules first.');
    const ack = form.getByLabel(/I understand this is peer input/);
    note('disclaimer checkbox visible: ' + (await ack.count()));
    await ack.check();
    await form.getByRole('button', { name: /Post as/ }).click(); await settle(2500);
    const a = await alerts(); const s = await page.locator('[role=status]').allInnerTexts();
    const after = one(inst, `select count(*)::int c from posts where thread_id='${thr.id}'`).c;
    note(`posts ${before}->${after}; status=${s.join('|')} alerts=${a.join('|')}`);
    expectTrue(after === before + 1, `reply not inserted${a.length ? ` (UI: ${a.join(' / ')})` : ''}`);
  });
  await scenario('reply-general-lens-nested', 'member', async ({ page, go, settle, expectTrue, note, alerts }) => {
    await go(`/projects/${thr.slug}/t/${thr.id}`);
    const before = one(inst, `select count(*)::int c from posts where thread_id='${thr.id}'`).c;
    await page.getByRole('button', { name: /^Reply$/ }).first().click();
    const form = page.locator('form', { has: page.getByRole('heading', { name: 'Reply' }) }).last();
    await form.locator('textarea').fill('E2E harness nested reply, general lens.');
    await form.getByRole('button', { name: /Post reply|Post as/ }).click(); await settle(2500);
    const a = await alerts();
    const after = one(inst, `select count(*)::int c from posts where thread_id='${thr.id}'`).c;
    expectTrue(after === before + 1, `nested reply not inserted${a.length ? ` (UI: ${a.join(' / ')})` : ''}`);
  });
  await scenario('react-to-post', 'member', async ({ page, go, settle, expectTrue, note }) => {
    await go(`/projects/${thr.slug}/t/${thr.id}`);
    const before = one(inst, `select count(*)::int c from reactions`).c;
    const btn = page.locator('[aria-label="Reactions"] button:not([disabled])').first();
    await btn.click(); await settle();
    const after = one(inst, `select count(*)::int c from reactions`).c;
    note(`reactions ${before}->${after}`);
    expectTrue(after === before + 1, 'reaction not stored');
  });
  await scenario('flag-a-post', 'member', async ({ page, go, settle, expectTrue, note, alerts }) => {
    await go(`/projects/${thr.slug}/t/${thr.id}`);
    const before = one(inst, `select count(*)::int c from flags`).c;
    await page.getByRole('button', { name: /Report this post/ }).first().click();
    const grp = page.locator('[role=group][aria-label=Report]');
    await grp.locator('select').selectOption({ index: 1 }).catch(() => {});
    await grp.getByPlaceholder('Details (optional)').fill('e2e harness flag');
    await grp.getByRole('button').first().click(); await settle();
    const after = one(inst, `select count(*)::int c from flags`).c;
    note(`flags ${before}->${after}; alerts=${(await alerts()).join('|')}`);
    expectTrue(after === before + 1, 'flag not stored');
  });

  // 5. accept answer (thread author)
  await scenario('accept-answer', 'admin', async ({ page, go, settle, expectTrue, note }) => {
    const t = one(inst, `select t.id, p.slug from threads t join projects p on p.id=t.project_id where t.type='question' and p.slug='forest-greenness-monitor' and exists (select 1 from posts po where po.thread_id=t.id and po.kind='answer') order by t.created_at limit 1`);
    await go(`/projects/${t.slug}/t/${t.id}`);
    const before = one(inst, `select accepted_post_id from threads where id='${t.id}'`).accepted_post_id;
    const btn = page.getByRole('button', { name: /Accept answer|Unmark answer/ }).first();
    note('accepted before: ' + before);
    await btn.click(); await settle();
    const after = one(inst, `select accepted_post_id, resolved_at is not null r from threads where id='${t.id}'`);
    note('after: ' + JSON.stringify(after));
    expectTrue(before ? !after.accepted_post_id : !!after.accepted_post_id, 'accepted_post_id did not toggle');
  });

  // thread controls as maintainer-ish (moderator)
  const kthr = one(inst, `select t.id, p.slug from threads t join projects p on p.id=t.project_id where p.slug='accessible-transit-maps' and t.hidden_at is null and t.deleted_at is null and not t.locked order by t.created_at limit 1`);
  await scenario('thread-pin-lock-resolve', 'maintainer', async ({ page, go, settle, expectTrue, note }) => {
    await go(`/projects/${kthr.slug}/t/${kthr.id}`);
    for (const label of [/^Pin$/, /^Lock$/, /Mark resolved/]) {
      const b = page.getByRole('button', { name: label }).first();
      if (!(await b.count())) { note('missing control ' + label); continue; }
      await b.click(); await settle(1200);
    }
    const t = one(inst, `select pinned, locked, resolved_at is not null r from threads where id='${kthr.id}'`);
    note(JSON.stringify(t)); expectTrue(t.pinned && t.locked && t.r, 'thread state not applied: ' + JSON.stringify(t));
  });

  // 6. I-can-help offer + manager accept
  const need = one(inst, `select n.id, p.slug from project_needs n join projects p on p.id=n.project_id where p.slug='accessible-transit-maps' and n.status='open' order by n.created_at limit 1`);
  await scenario('offer-help', 'member', async ({ page, go, settle, expectTrue, note, alerts }) => {
    await go(`/projects/${need.slug}?tab=needs`);
    const card = page.locator('li, article, div').filter({ has: page.getByRole('button', { name: /I can help/ }) }).last();
    await page.getByRole('button', { name: /I can help/ }).first().click();
    await page.getByPlaceholder('What you bring, or one question').fill('E2E harness: I can help audit this with a screen reader.');
    await page.getByRole('button', { name: 'Send offer' }).click();
    await settle(2500);
    const a = await alerts();
    const o = one(inst, `select count(*)::int c from offers where message like '%E2E harness%'`).c;
    note(`offers=${o} alerts=${a.join('|')}`);
    expectTrue(o === 1, `offer not stored${a.length ? ` (UI: ${a.join(' / ')})` : ''}`);
  });
  await scenario('accept-offer', 'maintainer', async ({ page, go, settle, expectTrue, note, alerts }) => {
    await go(`/projects/${need.slug}?tab=needs`);
    const toggle = page.getByRole('button', { name: /offered to help/ }).first();
    note('offers panel present: ' + (await toggle.count()));
    await page.getByRole('button', { name: /^Accept$/ }).first().click(); await settle(2500);
    const a = await alerts();
    const m = one(inst, `select count(*)::int c from team_members tm join users u on u.id=tm.user_id where u.handle='asha' and tm.left_at is null`).c;
    note(`asha team rows=${m} alerts=${a.join('|')} notifs(asha, unread)=${one(inst, "select count(*)::int c from notifications n join users u on u.id=n.user_id where u.handle='asha' and n.read_at is null").c}`);
    expectTrue(m >= 1, `accepting the offer did not add asha to the team${a.length ? ` (UI: ${a.join(' / ')})` : ''}`);
  });

  // 7. add need, 8. task add/move, 9. post update
  await scenario('add-need', 'maintainer', async ({ page, go, settle, expectTrue, note, alerts }) => {
    await go(`/projects/accessible-transit-maps?tab=needs`);
    await page.getByRole('button', { name: /Add a need/ }).first().click();
    const dlg = page.locator('[role=dialog], dialog').first();
    await dlg.locator('input[name=title]').fill('E2E harness need: test with a screen reader');
    await dlg.locator('textarea[name=description]').fill('Created by the e2e harness.');
    await dlg.getByRole('button', { name: /Post|Add|Save|Create/ }).last().click(); await settle(2500);
    const a = await alerts();
    const n = one(inst, `select count(*)::int c from project_needs where title like 'E2E harness need%'`).c;
    note(`need rows=${n} alerts=${a.join('|')}`);
    expectTrue(n === 1, `need not created${a.length ? ` (UI: ${a.join(' / ')})` : ''}`);
  });
  await scenario('add-and-move-task', 'maintainer', async ({ page, go, settle, expectTrue, note, alerts }) => {
    await go(`/projects/accessible-transit-maps?tab=build`);
    await page.locator('summary', { hasText: 'Add a task' }).click();
    await page.locator('#task-title').fill('E2E harness task: sketch screen-reader flow');
    await page.getByRole('button', { name: 'Add task' }).click(); await settle(2000);
    const t = one(inst, `select id, status from tasks where title like 'E2E harness task%'`);
    expectTrue(!!t, `task not created (UI: ${(await alerts()).join(' / ')})`);
    await go(`/projects/accessible-transit-maps?tab=build`);
    const menu = page.locator('summary[aria-label^="Actions for E2E harness task"]').first();
    note('task action menus found: ' + (await menu.count()));
    await menu.click();
    await page.getByRole('menuitem', { name: /^Start/ }).first().click(); await settle(1500);
    const t2 = one(inst, `select status from tasks where title like 'E2E harness task%'`);
    note(`status ${t?.status}->${t2?.status}`);
    expectTrue(t && t2 && t2.status !== t.status, 'task status did not change');
  });
  await scenario('post-update', 'maintainer', async ({ page, go, settle, expectTrue, note, alerts }) => {
    await go(`/projects/accessible-transit-maps?tab=updates`);
    await page.locator('#upd-title').fill('E2E harness update: prototype ready');
    await page.locator('#upd-body').fill('Posted by the e2e harness. We have a clickable prototype.');
    await page.getByRole('button', { name: /Post update|Post|Publish/ }).last().click(); await settle(2000);
    const n = one(inst, `select count(*)::int c from project_updates where title like 'E2E harness update%'`).c;
    expectTrue(n === 1, `update not stored (UI: ${(await alerts()).join(' / ')})`);
  });
  await scenario('milestone-and-link', 'maintainer', async ({ page, go, settle, expectTrue, note }) => {
    await go(`/projects/accessible-transit-maps?tab=build`);
    note('milestone form inputs: ' + (await page.locator('input[name=title]').count()));
  });

  // 10. follow / bookmark
  await scenario('follow-and-bookmark', 'member', async ({ page, go, settle, expectTrue, note }) => {
    await go(`/projects/${D.fgm.slug}`);
    const f0 = one(inst, `select count(*)::int c from project_follows`).c, b0 = one(inst, `select count(*)::int c from bookmarks`).c;
    await page.getByRole('button', { name: /^Follow idea/ }).first().click(); await settle(1200);
    const f1 = one(inst, `select count(*)::int c from project_follows`).c;
    expectTrue(f1 === f0 + 1, 'project follow not stored');
    await go(`/projects/${thr.slug}/t/${thr.id}`);
    await page.getByRole('button', { name: /^Save/ }).first().click(); await settle(1200);
    const b1 = one(inst, `select count(*)::int c from bookmarks`).c;
    note(`follows ${f0}->${f1} bookmarks ${b0}->${b1}`);
    expectTrue(b1 === b0 + 1, 'thread bookmark not stored');
    const t0 = one(inst, `select count(*)::int c from thread_follows`).c;
    const ft = page.getByRole('button', { name: /^Follow thread/ }); note('follow-thread button: ' + await ft.count());
    if (await ft.count()) { await ft.first().click(); await settle(1200); expectTrue(one(inst, `select count(*)::int c from thread_follows`).c === t0 + 1, 'thread follow not stored'); }
  });

  // 11. onboarding wizard as brand-new user
  await scenario('onboarding-wizard', 'new-user', async ({ page, go, settle, expectTrue, note, alerts }) => {
    await go('/welcome/start');
    note('url after /welcome/start: ' + page.url().replace(inst.app, ''));
    await page.locator('section[aria-labelledby=q1] button[aria-pressed]', { hasText: 'Design' }).first().click();   // a non-professional lens
    await page.waitForTimeout(500);
    // skill chips (small pill buttons) appear under the chosen lens
    const chip = page.locator('section[aria-labelledby=q1] button[aria-pressed=false]', { hasText: /^UX design$/ }).first();
    note('skill chip found: ' + await chip.count());
    await chip.click();
    await page.getByRole('button', { name: /^Next/ }).click(); await page.waitForTimeout(300);
    const a1 = await alerts(); if (a1.length) note('step1 alert: ' + a1.join('|'));
    await page.getByRole('radio').first().click();
    await page.getByRole('button', { name: /^Next/ }).click(); await page.waitForTimeout(300);
    note('after step 2 Next: ' + page.url().replace(inst.app, ''));
    await sleep(800);
    const handle = page.locator('#handle');
    if (!(await handle.count())) {
      note('after step-2 Next the wizard is not on step 3; url=' + page.url().replace(inst.app, ''));
      expectTrue(false, 'wizard step 3 (handle/headline/topics) is unreachable: clicking Next on step 2 submits the form (button type flips button->submit during the click)');
      await settle(1500);
    } else {
      note('step 3 reached (handle input present), url still ' + page.url().replace(inst.app, ''));
      await page.locator('#headline').fill('E2E newbie headline');
      await handle.fill('e2e-newbie');
      await page.getByRole('button', { name: /Finish and see my ideas/ }).click(); await page.waitForURL(/welcome=1/, { timeout: 15000 }).catch(() => {}); await settle(1500);
      expectTrue(/welcome=1/.test(page.url()), 'did not land on /?welcome=1: ' + page.url());
    }
    const u = one(inst, `select u.onboarding_completed_at is not null done, u.handle, (select count(*)::int from member_skills where user_id=u.id) sk from users u join auth.users a on a.id=u.id where a.email='newbie@build4good.local'`);
    note(JSON.stringify(u) + ' now at ' + page.url().replace(inst.app, '') + ' alerts=' + (await alerts()).join('|'));
    expectTrue(u && u.done, 'onboarding_completed_at not set'); expectTrue(u && u.sk >= 1, 'no skills saved');
  });

  // 12. endorse
  await scenario('endorse', 'member', async ({ page, go, settle, expectTrue, note, alerts }) => {
    const target = one(inst, `select u.handle from users u join member_skills ms on ms.user_id=u.id join skills s on s.id=ms.skill_id where u.handle<>'asha' and exists (select 1 from posts p1 join posts p2 on p1.thread_id=p2.thread_id where p1.author_id=u.id and p2.author_id=(select id from users where handle='asha')) limit 1`)
      ?? { handle: 'ada' };
    await go(`/u/${target.handle}`);
    const sum = page.locator('summary', { hasText: /^Endorse/ });
    note(`target=${target.handle} endorse form: ${await sum.count()}`);
    const e0 = one(inst, `select count(*)::int c from endorsements`).c;
    if (await sum.count()) {
      await sum.click(); await page.locator('#endorse-note').fill('E2E harness endorsement');
      await page.getByRole('button', { name: 'Add endorsement' }).click(); await settle(2000);
    }
    const e1 = one(inst, `select count(*)::int c from endorsements`).c;
    note(`endorsements ${e0}->${e1} alerts=${(await alerts()).join('|')}`);
    expectTrue(e1 === e0 + 1, 'endorsement not stored');
  });

  // 15. maintainer sets status
  await scenario('set-status', 'maintainer', async ({ page, go, settle, expectTrue, note }) => {
    await go('/projects/accessible-transit-maps?tab=about');
    const sel = page.locator('#status-select');
    note('manage panel: ' + (await sel.count()));
    const opts = await sel.locator('option').allTextContents(); note('options: ' + opts.join(','));
    await sel.selectOption({ index: 1 });
    await page.getByRole('button', { name: 'Apply' }).click(); await settle(2000);
    const st = one(inst, `select status from projects where slug='accessible-transit-maps'`).status;
    note(`status now ${st}; msg=${(await page.locator('#manage-heading').locator('xpath=..').innerText()).slice(-120)}`);
    expectTrue(st !== 'active', 'status unchanged');
  });

  // 13. admin moderation
  await scenario('admin-restore-hidden', 'admin', async ({ page, go, settle, expectTrue, note }) => {
    await go('/admin/hidden');
    const btn = page.getByRole('button', { name: /Restore/ }).first();
    note('restore buttons: ' + (await page.getByRole('button', { name: /Restore/ }).count()));
    const h0 = one(inst, `select count(*)::int c from projects where hidden_at is not null`).c + one(inst, `select count(*)::int c from posts where hidden_at is not null`).c + one(inst, `select count(*)::int c from threads where hidden_at is not null`).c;
    await btn.click(); await settle(2000);
    const h1 = one(inst, `select count(*)::int c from projects where hidden_at is not null`).c + one(inst, `select count(*)::int c from posts where hidden_at is not null`).c + one(inst, `select count(*)::int c from threads where hidden_at is not null`).c;
    note(`hidden ${h0}->${h1}`); expectTrue(h1 === h0 - 1, 'hidden count did not drop');
  });
  await scenario('admin-flag-queue-hide', 'moderator', async ({ page, go, settle, expectTrue, note, alerts }) => {
    await go('/admin/flags');
    const btns = page.getByRole('button', { name: /Hide and close/ });
    note('hide buttons on /admin/flags: ' + (await btns.count()));
    if (await btns.count()) {
      await page.locator('input[name=reason]').first().fill('e2e harness hide');
      const h0 = one(inst, `select count(*)::int c from moderation_log`).c;
      await btns.first().click();
      await page.getByRole('button', { name: /^Hide it$/ }).click(); await settle(2000);   // confirmation dialog (ConfirmSubmit)
      const h1 = one(inst, `select count(*)::int c from moderation_log`).c;
      note(`moderation_log ${h0}->${h1} alerts=${(await alerts()).join('|')}`);
      expectTrue(h1 > h0, 'hide-and-close wrote no moderation_log row (first queue item: ' + (await page.locator('main li, main article').first().innerText().catch(() => '?')).slice(0, 80).replace(/\n/g, ' ') + ')');
    }
  });
  await scenario('admin-sanction-user', 'moderator', async ({ page, go, settle, expectTrue, note }) => {
    await go('/admin/sanctions');
    note('sanctions page forms: ' + (await page.locator('form').count()));
  });
  await scenario('admin-users-and-verification-pages', 'admin', async ({ page, go, note }) => {
    for (const u of ['/admin/users', '/admin/verification', '/admin/skills', '/admin/tags', '/admin/log']) { await go(u); note(`${u}: forms=${await page.locator('form').count()}`); }
  });

  // 16. AI tab (mock provider): enable, incubate, accept a proposal
  await scenario('ai-enable-incubate-accept', 'maintainer', async ({ page, go, settle, expectTrue, note, alerts }) => {
    await go('/projects/accessible-transit-maps?tab=ai');
    const sw = page.getByRole('switch').first();
    note('switch present: ' + (await sw.count()));
    if ((await sw.getAttribute('aria-checked')) !== 'true') { await sw.click(); await settle(2500); }
    const ai = one(inst, `select ai_enabled from projects where slug='accessible-transit-maps'`).ai_enabled;
    expectTrue(ai === true, `ai_enabled not set (alerts: ${(await alerts()).join('|')} status: ${(await page.locator('[role=status]').allInnerTexts()).join('|')})`);
    await go('/projects/accessible-transit-maps?tab=ai');
    const inc = page.getByRole('button', { name: /Incubate this idea/ });
    note('incubate button: ' + (await inc.count()));
    await inc.click();
    await page.waitForTimeout(6000); await settle(3000);
    const runs = one(inst, `select count(*)::int c, max(status) s from ai_runs where project_id=(select id from projects where slug='accessible-transit-maps')`);
    note('ai_runs: ' + JSON.stringify(runs) + ' alerts=' + (await alerts()).join('|'));
    expectTrue(runs.c >= 1, `no ai_run created (UI: ${(await alerts()).join(' / ')})`);
    await go('/projects/accessible-transit-maps?tab=ai');
    const acc = page.getByRole('button', { name: /^(Accept|Save & accept)$/ }).first();
    note('accept buttons: ' + (await page.getByRole('button', { name: /^Accept$/ }).count()));
    const pr0 = one(inst, `select count(*)::int c from ai_proposals where state='accepted'`).c;
    if (await acc.count()) { await acc.click(); await settle(3000); }
    const pr1 = one(inst, `select count(*)::int c from ai_proposals where state='accepted'`).c;
    note(`accepted proposals ${pr0}->${pr1} alerts=${(await alerts()).join('|')}`);
    expectTrue(pr1 === pr0 + 1, `proposal not accepted (UI: ${(await alerts()).join(' / ')})`);
  });

  // 17. misc persona checks
  await scenario('muted-user-cannot-post', 'muted', async ({ page, go, settle, expectTrue, note, alerts }) => {
    // pick an unlocked thread now (earlier scenarios lock/hide the seed thread, and a locked notice would win over the mute notice)
    const mt = one(inst, `select t.id, p.slug from threads t join projects p on p.id=t.project_id where p.hidden_at is null and t.hidden_at is null and t.deleted_at is null and not t.locked order by t.created_at limit 1`);
    await go(`/projects/${mt.slug}/t/${mt.id}`);
    await settle(800);
    const composer = await page.locator('textarea[name=body]').count();
    const notice = await page.getByText(/Your account is (muted|suspended)/).count();
    note(`composer textareas=${composer} mute notice=${notice}`);
    expectTrue(composer === 0, 'muted user is still offered the reply composer');
    expectTrue(notice >= 1, 'muted user sees no "Your account is muted" notice on the thread');
    await go(`/projects/${mt.slug}/t/new`);
    await settle(800);
    expectTrue((await page.locator('textarea[name=body]').count()) === 0 && (await page.getByText(/Your account is (muted|suspended)/).count()) >= 1, 'new-thread page still offers the form to a muted user');
    const n = one(inst, `select count(*)::int c from posts where body like 'muted user should not%'`).c;
    expectTrue(n === 0, 'MUTED user was able to post');
  });
  await scenario('create-project', 'member', async ({ page, go, settle, expectTrue, note, alerts }) => {
    await go('/projects/new');
    await page.locator('input[name=title]').fill('E2E harness idea: community tool shed');
    await page.locator('textarea[name=summary]').fill('A shared shed of tools for the block, created by the e2e harness.');
    await page.locator('textarea[name=body]').fill('Longer description of the tool shed idea. Created by the e2e harness to exercise createProject.');
    const cb = page.getByRole('button', { name: /Submit|Post|Create|Share/ }).last();
    await cb.click(); await page.waitForURL(/\/projects\/(?!new)/, { timeout: 15000 }).catch(() => {}); await settle();
    const n = one(inst, `select count(*)::int c from projects where title like 'E2E harness idea%'`).c;
    note('landed ' + page.url().replace(inst.app, '') + ' alerts=' + (await alerts()).join('|'));
    expectTrue(n === 1, `project not created (UI: ${(await alerts()).join(' / ')})`);
  });
  await scenario('notifications-mark-all-read', 'member', async ({ page, go, settle, expectTrue, note, alerts }) => {
    await go('/me/notifications');
    const b = page.getByRole('button', { name: /Mark all (as )?read/i });
    note('mark-all button: ' + (await b.count()));
    if (await b.count()) { await b.first().click(); await settle(1500); }
    note('unread after: ' + one(inst, `select count(*)::int c from notifications n join users u on u.id=n.user_id where u.handle='asha' and n.read_at is null`).c);
  });
  await scenario('settings-save-profile', 'member', async ({ page, go, settle, expectTrue, note, alerts }) => {
    await go('/settings');
    const h = page.locator('input[name=headline]').first();
    note('headline input: ' + (await h.count()));
    await h.fill('E2E harness headline');
    await page.getByRole('button', { name: /Save profile|Save/ }).first().click(); await settle(2000);
    const row = one(inst, `select headline from users where handle='asha'`);
    note('headline now: ' + row.headline + ' alerts=' + (await alerts()).join('|'));
    expectTrue(row.headline === 'E2E harness headline', 'profile headline not saved');
  });
  await scenario('me-dashboard-as-member', 'member', async ({ page, go, note }) => { await go('/me'); note('title: ' + (await page.title())); });
  await scenario('search-ui-typing', 'anon', async ({ page, go, settle, expectTrue, note }) => {
    await go('/search');
    const box = page.locator('input[type=search], input[name=q]').first();
    await box.fill('map'); await box.press('Enter'); await settle(1500);
    note('at ' + page.url().replace(inst.app, '')); expectTrue(/q=map/.test(page.url()), 'search did not navigate with q=map');
  });

  // 18. magic-link login end to end (fake GoTrue: admin/users, generate_link, verify) for an existing + a brand-new address
  for (const [label, email] of [['existing', 'dev@build4good.local'], ['new-address', 'e2e-fresh@example.org']]) {
    await scenario(`magic-link-login-${label}`, 'anon', async ({ page, ctx, go, settle, expectTrue, note, alerts }) => {
      await ctx.clearCookies();
      await go('/login');
      const a0 = fileSize(inst.appLog);
      await page.locator('input[name=email]').fill(email);
      await page.locator('form:has(input[name=email]) button[type=submit]').click(); await settle(3500);
      let log = '', m = null;
      for (let i = 0; i < 16 && !m; i++) { log = readSince(inst.appLog, a0); m = log.match(/https?:\/\/[^\s]+\/auth\/callback\?[^\s]+/); if (!m && /No mail transport/.test(log)) break; if (!m) await sleep(500); }
      note('login UI text: ' + (await page.locator('main').innerText()).replace(/\s+/g, ' ').slice(0, 120));
      if (!m && /No mail transport/.test(log)) { note('SKIPPED: production build refuses SMTP_MODE=console by design (resolveTransport); run this scenario against ./app-dev.sh'); return; }
      expectTrue(!!m, 'no magic link printed to the app log (SMTP_MODE=console)');
      if (m) {
        await page.goto(m[0], { waitUntil: 'networkidle' }); await settle();
        note('after callback: ' + page.url().replace(inst.app, ''));
        expectTrue(!/\/login/.test(page.url()), 'callback bounced back to /login: ' + page.url());
        const me = await page.goto(inst.app + '/me', { waitUntil: 'networkidle' });
        expectTrue(!/\/login/.test(page.url()), '/me redirected to /login after magic-link sign-in');
      }
      await ctx.clearCookies();
    });
  }
  await scenario('logout', 'member', async ({ page, ctx, go, settle, expectTrue, note }) => {
    await go('/me');
    const st = await page.evaluate(async () => (await fetch('/api/auth/logout', { method: 'POST' })).status);
    note('browser fetch POST /api/auth/logout from ' + inst.app + ' -> ' + st);
    if (st === 403) {
      note('FINDING(low): CSRF origin check compares Origin to request.nextUrl.origin, which Next derives as http://localhost:PORT, so sign-out is rejected when the site is opened via 127.0.0.1 (works at localhost). Falling back to a Sec-Fetch-Site request to continue the scenario.');
      const rs = await ctx.request.post(inst.app + '/api/auth/logout', { headers: { 'sec-fetch-site': 'same-origin' } });
      note('fallback status ' + rs.status());
    }
    await page.goto(inst.app + '/me', { waitUntil: 'networkidle' });
    expectTrue(/\/login/.test(page.url()), 'after sign-out /me should redirect to /login, at ' + page.url());
  });
  // 19. freshness: do mutations show up without a manual cache bust?
  await scenario('freshness-after-mutations', 'anon', async ({ page, go, expectTrue, note }) => {
    await go(`/projects/forest-greenness-monitor`);
    const txt = await page.locator('body').innerText(); note('title: ' + await page.title());
    expectTrue(txt.includes('E2E harness thread'), 'project page does not list the thread created earlier in this run (stale cache?)');
    await go(`/projects/accessible-transit-maps?tab=updates`);
    expectTrue((await page.locator('body').innerText()).includes('E2E harness update'), 'update posted earlier is not visible on the updates tab (stale cache?)');
    await go(`/needs`);
    expectTrue((await page.locator('body').innerText()).includes('E2E harness need'), 'need added earlier is not on the global /needs board (stale cache?)');
    await go(`/`);
    note('home ok');
  });

  await browser.close();
  const out = `${E2E_HOME}/logs/actions-${N}.json`;
  fs.writeFileSync(out, JSON.stringify({ at: new Date().toISOString(), results }, null, 1));
  const failed = results.filter((r) => !r.pass);
  console.log(`actions: ${results.length} scenarios, ${failed.length} not passing -> ${out}`);
  return results;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const N = Number(process.argv[2] ?? 0);
  const oi = process.argv.indexOf('--only');
  await runActions(instance(N), N, oi > 0 ? process.argv[oi + 1].split(',') : undefined);
}
