# Security audit: community platform (migrations 0005-0014, server actions, AI, worker)

Scope: Next.js 16.5 + Supabase (Postgres RLS) on Cloudflare Workers (OpenNext). Migrations 0001..0014 plus `supabase/seed.sql`
were applied to a throwaway Postgres 16 database on the stub schema (`docs/architecture/tests/stub.sql`) and attacked with
`set role anon|authenticated` plus `request.jwt.claim.sub`. Application code and migrations were read, not modified.
Every finding below marked CONFIRMED has a re-runnable script in `docs/security/repro/`. Items marked SUSPECTED are from code
reading only.

Re-run everything on a fresh DB:

```
su postgres -c "psql -p 5432 -q -c 'create database sec_audit2'"
for f in docs/architecture/tests/stub.sql docs/architecture/tests/harness.sql supabase/migrations/*.sql supabase/seed.sql; do
  su postgres -c "psql -p 5432 -d sec_audit2 -q -v ON_ERROR_STOP=1" < $f; done
su postgres -c "psql -p 5432 -d sec_audit2 -f docs/security/repro/NN_*.sql"
```

## Executive summary

The database boundary is in good shape: every table has RLS, every one of the 128 `SECURITY DEFINER` functions pins
`search_path`, nothing uses dynamic SQL, cron/internal functions (`refresh_hot_threads`, `recompute_all_trust_levels`,
`expire_needs`, `prune_notifications`, `notify`, `_set_hidden`, `ledger_*`, `project_webhook_internal`) are not executable by
`anon`/`authenticated`, `users.email` is column-protected, privilege columns (`is_admin`, `is_moderator`, `trust_level`) cannot
be written by clients, all views are `security_invoker`, URL columns are constrained to http(s), and the Next layer consistently
goes through the user's RLS client with server-side `getUser()`. The cron path has no HTTP entry point (Workers `scheduled()` only).
`docs/security/repro/00_negative_controls.sql` proves ~40 forged-write/escalation attempts are rejected.

The real weaknesses are in the **trust and anti-abuse layer**, not in raw access control:

1. A leftover legacy `comments` write path skips every forum anti-spam guard (High).
2. Trust level 1 is self-service (headline + one skill + 24 h) and 3 such sockpuppets can auto-hide anyone's content (High).
3. Several write paths (edit, task/update ledger credit, team/role grants, AI run RPC, continue_project, webhook URL) have
   checks only in the Next action or only on INSERT, so direct PostgREST calls bypass them (Medium).
4. Suspended/muted users keep most management powers because `can_participate()` is not part of `can_manage_project()`.

No Critical issue (no anon read of private data, no privilege escalation to admin/moderator, no secret leak) was found.

Counts: Critical 0, High 2, Medium 9, Low 9 (plus informational notes).

## Findings

Severity is for the production Cloudflare deployment. "Repro" is a file in `docs/security/repro/`.

| ID | Sev | Area | Where | Status |
|----|-----|------|-------|--------|
| SEC-01 | High | Forum spam guards | `0006_forum.sql` `import_comment_as_post` / `comments_sync_to_posts`; `0004` `grant insert ... on comments` | CONFIRMED (01) |
| SEC-02 | High | Trust and moderation | `0005` `recompute_trust_level`; `0009:277` `flags_after_insert` | CONFIRMED (02) |
| SEC-03 | Med | Forum spam guards | `0006` `posts_a_guard_update` / `posts_b_revision` | CONFIRMED (03) |
| SEC-04 | Med | SSRF / injection | `0004:528` `set_project_webhook`; `lib/actions/lifecycle.ts:17,230`; `lib/discord.ts:12` | CONFIRMED (04) |
| SEC-05 | Med | Consent / harassment | `0007:599` `add_team_member`; `0003:140` project_roles INSERT policy | CONFIRMED (05) |
| SEC-06 | Med | Reputation integrity | `0008:479` `ledger_on_task`, `project_updates_after_change` | CONFIRMED (06) |
| SEC-07 | Med | AI abuse / DoS | `0011_ai.sql` `ai_begin_run` | CONFIRMED (07) |
| SEC-08 | Med | Authorisation | `0004:625` `continue_project`; `can_manage_project` vs `can_participate` | CONFIRMED (08) |
| SEC-09 | Med | Enumeration | `0004:691` `find_user_for_grant` | CONFIRMED (09) |
| SEC-10 | Med | Privacy | `0003:165` users SELECT policy; `0005:212` anon column grants | CONFIRMED (10) |
| SEC-11 | Med | Auth / logs | `lib/send-magic-link.ts:63`, `lib/rate-limit.ts`, `wrangler.jsonc:26` | code-confirmed |
| SEC-12 | Low | Info exposure | `0010:810` `hot_threads_mv` (no RLS, anon SELECT) | CONFIRMED (10) |
| SEC-13 | Low | Info exposure | `users.is_admin`, `users.is_moderator` granted to anon | CONFIRMED (10) |
| SEC-14 | Low | Privacy / abuse | `users.avatar_url` unconstrained | CONFIRMED (10) |
| SEC-15 | Low | Integrity | `project_needs.thread_id` client-writable, no same-project check | CONFIRMED (11) |
| SEC-16 | Low | Vote manipulation | `0004:471` `toggle_upvote` (3 upvotes auto-promote, no gating) | CONFIRMED (12) |
| SEC-17 | Low | Trust and safety | attestations DELETE policy | CONFIRMED (12) |
| SEC-18 | Low | Headers | `next.config.ts` | code-confirmed |
| SEC-19 | Low | Supply chain | `package.json` `shadcn` in `dependencies` | npm audit |
| SEC-20 | Low | Misc | see list | mixed |

### SEC-01 (High) Legacy `comments` INSERT bypasses all forum anti-spam guards

- Where: `0004_hardening.sql:870` still grants `INSERT (project_id, user_id, body, is_suggestion) on public.comments` to
  `authenticated`. The `comments_sync_to_posts` trigger (0006) copies each comment into the public "Earlier comments" thread via
  `import_comment_as_post`, which sets `app.skip_post_guards = on` and `app.skip_notifications = on`. The app no longer uses the
  table (`grep from('comments')` is empty), but PostgREST still exposes it.
- Reproduction: `repro/01_comments_bypass_post_guards.sql`. A trust-0 account inserting a post with 40 links is rejected
  (`too_many_links`); the same body inserted into `comments` is published unhidden (40 links), and two identical bodies both land
  (duplicate check skipped). Also skips control-character stripping, the trust-0 link hold, scaled rate limit (uses a flat 30/h)
  and mention/reply notifications.
- Impact: link spam / SEO spam / phishing in public threads by brand-new accounts, bypassing the main spam control.
- Fix (preferred, app does not use the table):

```sql
-- 0015_security_fixes.sql
revoke insert, delete on public.comments from authenticated;
drop policy if exists "users write their own comments" on public.comments;
drop policy if exists "users delete their own comments" on public.comments;
-- if comments must stay writable, run the posts guards instead of skipping them:
--   in import_comment_as_post remove set_config('app.skip_post_guards','on') for client-originated rows.
```

### SEC-02 (High) Trust level 1 is self-service; 3 sockpuppets can auto-hide any content

- Where: `recompute_trust_level` (0005:633) grants level 1 when `created_at <= now()-24h AND (post_count >= 2 OR (headline IS NOT NULL
  AND has any member_skill))`. Headline and skills are self-set, so zero posts are required. `flags_after_insert` (0009:277) then hides a
  thread/post/need/update when 3 distinct reporters with `trust_level >= 1` and age > 3 days report it, unless the author is level 3
  (level 3 is not reachable organically: `recompute_trust_level` caps at 2).
- Reproduction: `repro/02_trust1_selfservice_and_brigade.sql`: three zero-post accounts (headline + one skill) report an honest
  new user's first thread; thread and post are hidden with `auto: held after community reports`.
- Impact: cheap censorship and harassment of new/honest contributors, plus a free unlock of level-1 powers (endorsements,
  attestations, 2x rate-limit multipliers, reputation-counting reactions).
- Fix:

```sql
-- level 1 requires organic activity (drop the profile-only path)
create or replace function public.recompute_trust_level(p_uid uuid) returns smallint ... -- in the v_new := 1 branch use:
  if u.created_at <= now() - interval '24 hours' and u.post_count >= 2 then v_new := 1; end if;

-- reporters count only if they have real standing, and brigades need independent history
-- in flags_after_insert, replace the reporter filter:
  and u.trust_level >= 1 and u.created_at < now() - interval '7 days' and u.post_count >= 3
-- and raise the threshold to 4 for items by authors with trust_level >= 1; always notify moderators when auto-hold fires
-- (insert into moderation_log already exists; surface it in /admin/flags with the reporter ids).
```

### SEC-03 (Medium) Editing a post bypasses link cap and new-account hold

- Where: `posts_before_insert` enforces `>10 links => SP001` and the trust-0 hold only on INSERT; `posts_a_guard_update` and
  `posts_b_revision` (0006:505, 537) do not.
- Reproduction: `repro/03_post_edit_bypasses_link_hold.sql`: trust-0 post "hello" edited to 60 links stays visible.
- Impact: same as SEC-01 via a two-step. Also allows bait-and-switch edits of posts that already have helpful reactions or are the
  accepted answer.
- Fix (add to `posts_b_revision`, which already runs as definer on UPDATE):

```sql
declare v_links int;
...
  select count(*) into v_links from regexp_matches(new.body, 'https?://', 'gi');
  if v_links > 10 then raise exception 'too_many_links' using errcode = 'SP001'; end if;
  if public.trust_level_of(old.author_id) = 0 and v_links > 2 and new.hidden_at is null then
    new.hidden_at := now(); new.hidden_reason := 'auto: held for review (new account, multiple links)';
  end if;
-- optionally: raise if old.helpful_count > 0 or the post is threads.accepted_post_id (edit lock after endorsement)
```

### SEC-04 (Medium) Discord webhook URL is validated only in the Next action

- Where: `WEBHOOK_PATTERN` is in `lib/actions/lifecycle.ts:17-18,230`; `set_project_webhook` (0004:528) stores any text. `project_webhook` returns
  it to managers and `postToDiscord` (`lib/discord.ts:12`) POSTs to it on status change and on auto-promotion
  (`getProjectWebhookInternal`).
- Reproduction: `repro/04_webhook_arbitrary_url.sql`: a brand-new account creates a project and stores
  `http://169.254.169.254/latest/meta-data/` through the RPC.
- Impact: any account can make the worker send POST requests with attacker-chosen JSON-ish content to any public URL (blind SSRF,
  reflection / probing). `wrangler.jsonc` sets `global_fetch_strictly_public`, which blocks private ranges, so this is limited to public
  hosts. Also `content` contains user-controlled project titles and `allowed_mentions` is not set, so a title containing
  `@everyone` pings a Discord server.
- Fix:

```sql
update public.projects set discord_webhook_url = null
 where discord_webhook_url !~* '^https://(canary\.|ptb\.)?discord(app)?\.com/api/webhooks/[0-9]+/[A-Za-z0-9_-]+$';
alter table public.projects add constraint projects_webhook_ok check (
  discord_webhook_url is null or discord_webhook_url ~* '^https://(canary\.|ptb\.)?discord(app)?\.com/api/webhooks/[0-9]+/[A-Za-z0-9_-]+$');
```
```ts
// lib/discord.ts
const response = await fetch(url, { method: 'POST', redirect: 'manual',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ ...payload, allowed_mentions: { parse: [] } }) });
```

### SEC-05 (Medium) Team membership and maintainer role can be forced on any user

- Where: `add_team_member` (0007:599) and the `project_roles` INSERT policy "managers grant project roles" (0003:140) only check
  that the caller manages the project; the target never consents. The attacker-written `role_label` (<=60 chars) is delivered to the victim
  through `team_members_notify` ("team_joined" notification data).
- Reproduction: `repro/05_nonconsensual_team_and_roles.sql`.
- Impact: attribution abuse and harassment (a person is publicly listed as "funder/maintainer" of a project they never joined; shows on
  their profile roles), notification spam with free text, and a way to hand `maintainer` rights (including the webhook, SEC-04) to a
  victim. Victims can only exit through `remove_team_member`.
- Fix: invitation flow with consent.

```sql
-- project_roles: only for existing active team members, and never to someone who has not accepted
drop policy "managers grant project roles" on public.project_roles;
create policy "managers grant project roles" on public.project_roles for insert to authenticated
  with check (can_manage_project(project_id) and granted_by = auth.uid()
              and exists (select 1 from public.team_members m
                          where m.project_id = project_roles.project_id and m.user_id = project_roles.user_id and m.left_at is null));
-- add_team_member: create a pending row (team_members.status='invited') or an offer with source 'invite'; activate in respond_to_offer-style
-- accept RPC by the invitee. At minimum: require have_interacted() or an existing offer, drop role_label from the notification payload.
```

### SEC-06 (Medium) Contributors can credit themselves (task_done, update_posted)

- Where: `add_contribution` blocks self-credit, but `ledger_on_task` (0008:479) credits `new.assignee_id` when a task becomes `done`,
  and a team member may create a task assigned to self and mark it done; `project_updates_after_change` credits the author. `contributions`
  drives `users.contribution_count`, matching score (`need_user_score`) and `member_discipline_stats`.
- Reproduction: `repro/06_self_credit_farming.sql`: 20 self-made tasks -> `contribution_count = 20`. Anyone can create a project (becoming
  team member) so this needs no collaborator.
- Impact: inflated public reputation and match ranking.
- Fix:

```sql
-- ledger_on_task: only count when someone other than the assignee closed it
if new.status = 'done' and old.status is distinct from 'done' and new.done_by is distinct from new.assignee_id then ... end if;
-- project_updates: do not credit authors who are the project's only team member; weight 0 for self-proposed updates,
-- or cap update_posted credits to 1 per project per week:
--   where not exists (select 1 from contributions c where c.user_id = p_user and c.project_id = p_project and c.kind='update_posted'
--                     and c.created_at > now() - interval '7 days')
```

### SEC-07 (Medium) Any participant can lock the AI feature of any ai-enabled idea (and burn its daily quota)

- Where: `ai_begin_run` (0011) is executable by `authenticated`. For `kind='lens'` it needs only `can_participate()`; lens strings are not
  validated (the whitelist `isLensId` is only in `lib/actions/ai.ts`). Calling it directly inserts a `queued` run that nothing executes.
  That run takes the 3-minute `ai_busy` lock and counts toward `per_project_daily_runs` (default 6).
- Reproduction: `repro/07_ai_quota_dos_direct_rpc.sql`: trust-0 account queues a run with lens `not_a_real_lens`; after 6 such calls (one every
  3 minutes) the maintainer's real incubation fails with `rate_limited`.
- Impact: denial of the AI feature per idea; sockpuppets can also exhaust the global `daily_neuron_budget` via legitimate runs (10 runs per
  user per day; no trust requirement, accounts are free). Output is human-gated (`ai_accept_proposal` is a manager click) so there is no
  privilege path from model output.
- Fix:

```sql
-- in ai_begin_run
if not (p_lenses <@ array['architect','legal_scout','idea_sharpener','impact_analyst','feasibility','accessibility_inclusion',
        'funding_scout','devils_advocate','team_builder','summarizer','domain']) then raise exception 'invalid_run' using errcode='22023'; end if;
if public.trust_level_of(v_uid) < 1 and not public.can_manage_project(p_project_id) then raise exception 'not_established_yet' using errcode='42501'; end if;
-- do not let never-started runs consume the project cap: count only runs that started or are younger than 3 minutes
  and (status <> 'queued' or created_at > now() - interval '3 minutes')
-- and make the cap per (project, user) in addition to the project total.
```
Longer term: revoke `execute on ai_begin_run` from `authenticated` and call it from the server action with a service-role client that passes the verified user id.

### SEC-08 (Medium) Suspended/muted users keep management powers; `continue_project` has no standing check

- Where: `can_manage_project()` does not include `can_participate()`. `continue_project` (0004:625) lets any authenticated user become
  `maintainer` of an archived idea 7 days after archival, with no trust or sanction check. `add_team_member`, `remove_team_member`,
  `set_project_webhook`, `respond_to_offer`, `invite_to_need`, `add_contribution`, `set_thread_state`, `project_roles` INSERT, `project_needs` UPDATE
  and `milestones` writes do not call `can_participate()`.
- Reproduction: `repro/08_suspended_users_keep_powers.sql`: a suspended trust-0 user takes over an archived project; a suspended proposer keeps adding
  members and editing the webhook.
- Impact: sanctions are not effective against project owners; hostile takeover of abandoned ideas by new/suspended accounts.
- Fix:

```sql
-- continue_project, right after the auth check
if not public.can_participate() then raise exception 'participation_restricted' using errcode='42501'; end if;
if public.trust_level_of(v_uid) < 1 and not public.can_manage_project(p_project_id) then raise exception 'not_established_yet' using errcode='42501'; end if;
-- management RPCs: add `or not public.can_participate()` to the existing authorisation check, e.g.
if auth.uid() is null or not public.can_manage_project(p_project_id) or not public.can_participate() then raise exception 'not allowed' using errcode='42501'; end if;
-- RLS write policies on project_roles / project_needs / milestones / need_skills: AND can_participate()
```

### SEC-09 (Medium) `find_user_for_grant` is an email and account oracle

- Where: 0004:691. Callable by anyone who has proposed one project; returns `id, name, github_username` for an exact email; 30 lookups/hour/account.
- Reproduction: `repro/09_find_user_for_grant_email_oracle.sql`.
- Impact: confirm membership of known emails (and obtain user ids) at scale using free sockpuppets. Not a bulk dump.
- Fix: restrict to GitHub username lookups, or return only `id` for email matches and require trust >= 2; lower to 10/day.

```sql
if public.trust_level_of(v_uid) < 2 then raise exception 'not allowed' using errcode='42501'; end if;
perform public.check_rate_limit('find_user', 10, interval '1 day');
return query select u.id, u.name, null::text from public.users u where lower(u.email) = v_ident and u.is_discoverable limit 1;
```

### SEC-10 (Medium) `is_discoverable = false` is not enforced for direct reads

- Where: users SELECT policy is `using (true)` (0003:165) and `anon` has column SELECT on `bio, location, links, timezone, availability*,
  looking_for, interests, headline, trust_level, ...` (0005:212). `is_discoverable` is only honoured by `search_all`, matching and member lists
  (docs/architecture/DATA_MODEL.md:305 promises removal from "search, matching and member lists", so this is a settings-expectation gap).
- Reproduction: `repro/10_privacy_discoverable_and_roles_public.sql`.
- Impact: members who opt out still have bio, location, timezone and links readable by anyone via PostgREST (`/rest/v1/users?handle=eq.x`),
  and enumerable (`?search=fts.term`).
- Fix: either document it, or move sensitive profile columns behind a view:

```sql
revoke select (bio, location, links, timezone, availability, availability_hours_week, looking_for, interests) on public.users from anon, authenticated;
create view public.profiles with (security_invoker = false) as
  select id, handle, name, avatar_url, headline, trust_level, created_at,
         case when is_discoverable or id = auth.uid() or public.is_moderator() then bio end as bio,
         case when is_discoverable or id = auth.uid() or public.is_moderator() then location end as location,
         case when is_discoverable or id = auth.uid() or public.is_moderator() then links end as links
  from public.users;
grant select on public.profiles to anon, authenticated;
```
(Then point `/u/[username]` and people queries at the view.)

### SEC-11 (Medium) Magic-link flow: link logged in non-resend mode, per-isolate rate limit, mail bombing

- Where: `lib/send-magic-link.ts:63` logs the full sign-in link and email via `console.log` whenever `SMTP_MODE !== 'resend'`; `wrangler.jsonc` has
  `observability.enabled = true`, so a mis-set variable puts account-takeover links in Workers Logs. `lib/rate-limit.ts` falls back to an in-memory map
  per isolate when the `RATE_LIMIT` KV is not bound; the KV binding is commented out in `wrangler.jsonc:26`. Because links are made with
  `admin.generateLink` (not Supabase's own mailer), Supabase's per-email send limits do not apply.
- Impact: (a) token exposure in logs if misconfigured; (b) an unauthenticated caller can email arbitrary addresses repeatedly (each isolate
  allows 5 per 10 minutes per address), burning Resend quota and harassing a victim; (c) emails of failed sends end up in logs (`console.error`
  of Supabase error text).
- Fix:

```ts
// lib/send-magic-link.ts
} else if (process.env.NODE_ENV !== 'production') { console.log(`[build4good] magic link for ${email}\n${link}`); }
else { throw new Error('SMTP_MODE must be "resend" in production'); }
```
and uncomment/bind the KV namespace (or use a Cloudflare WAF rate-limiting rule on `POST /api/auth/email`), add Turnstile to the login form,
and never log the email in error paths.

### Low findings

- SEC-12 `hot_threads_mv` has no RLS and is SELECT-able by anon. It contains only ids and a score, but a thread hidden after the last refresh
  (5-minute cron) stays listed with its `thread_id` and `project_id`. Repro 10. Fix: `revoke select on public.hot_threads_mv from anon, authenticated;`
  (the `hot_threads()` function is `security invoker` and also joins `threads`; make it `security definer` with the existing visibility filters, or keep the
  grant and accept the id leak).
- SEC-13 `is_admin` and `is_moderator` are readable by anon (0005:212 grants), advertising privileged accounts for targeting. Repro 10.
  Fix: `revoke select (is_admin) on public.users from anon;` and expose a boolean `is_staff` only where the UI needs a badge.
- SEC-14 `users.avatar_url` has no constraint (`UPDATE` is granted). Any http(s) tracker URL (IP/UA of every profile viewer) or a 200 KB `data:` URI
  can be stored; rendered by plain `<img>` in `components/people/avatar.tsx`. Repro 10.
  Fix: `alter table users add constraint users_avatar_ok check (avatar_url is null or (avatar_url ~* '^https://[^[:space:]]+$' and length(avatar_url) <= 300));`
  plus `img-src` in the CSP (SEC-18).
- SEC-15 `project_needs.thread_id` can point to any thread (also in another project). Repro 11. Fix: `needs_before_insert`/`needs_guard_update`: require
  `exists (select 1 from threads t where t.id = new.thread_id and t.project_id = new.project_id)`.
- SEC-16 Upvotes have no trust or `can_participate()` gate and no rate limit; 3 brand-new (even muted) accounts promote an idea to `needs-repo` and trigger the
  Discord notice. Repro 12. Fix: count only upvotes from trust >= 1 for `auto_promote`, add `can_participate()`, and a per-user hourly cap via `check_rate_limit('upvote', 60, '1 hour')`.
- SEC-17 The attestations DELETE policy has no status restriction: an admin-revoked or rejected attestation can be deleted and re-declared as `self_declared`
  (evidence loss and revocation evasion). Repro 12. Fix: `using (user_id = auth.uid() and status in ('self_declared','pending_verification'))` and keep a tombstone in `moderation_log`.
- SEC-18 Headers: CSP has only `base-uri/object-src/frame-ancestors` (documented trade-off); no `script-src`, `img-src`, `connect-src`, no HSTS, no COOP.
  Fix on Cloudflare: add `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload`, `Cross-Origin-Opener-Policy: same-origin`, `img-src 'self' https: data:` (or an allow-list),
  `form-action 'self'`, and plan a nonce-based `script-src` (OpenNext supports it in middleware). XSS surface found in review is small (no raw HTML; JSON-LD escapes `<`; links are http(s) only).
- SEC-19 `shadcn` (a CLI) is in `dependencies`. `npm audit --omit=dev` reports 1 critical and 6 high advisories, all transitive through that CLI
  (`@modelcontextprotocol/sdk`, `cross-spawn`, `body-parser`, `zod`, `systeminformation`, `undici`). They are not in the Worker bundle (SUSPECTED, not bundled), but move it to `devDependencies`: `npm i -D shadcn`.
- SEC-20 Misc (low impact, mostly SUSPECTED/by design):
  - `search_all` and `/search` are anon-callable with no throttle (5 ranked branches over GIN; capped at 250 rows each). Add a Cloudflare rate-limit rule.
  - Handle impersonation: only exact reserved names are blocked (`users_guard_profile`); look-alikes such as `adm1n`, `moderat0r` are allowed. Add a confusable check or verified badge.
  - Notification spam surfaces: `@mention` (10 per post, 20-40 posts/h), `team_joined` free text (SEC-05), `need_match`/`thread_match` (25 users per need/thread),
    `invite_to_need` (5/day). Add a per-recipient cap in `notify()` (e.g. 30/hour) and ignore mentions of users who muted the actor.
  - `delete_post` replaces the body but `post_revisions` keeps every earlier body for the author and moderators; there is no erase path (privacy/erasure requests).
  - `sanction_user(p_days)` accepts negative or huge values (negative creates an already-expired sanction). Validate `p_days between 1 and 365` or null.
  - `/api/auth/logout` accepts a missing `Origin` (forced logout CSRF, trivial). `verifyOtp` in `app/auth/callback/route.ts` takes `type` from the query string unvalidated (Supabase validates the token).
  - Console logging of raw Postgres error text (`friendlyError` default branch) can contain key values (emails/handles in unique-violation `detail`). Log `code` only.
  - `trust_level_of`, `is_trusted`, `is_team_member(uuid,uuid)` accept arbitrary user ids (read-only oracles; data already public via RLS).
  - The AI context sent to the model includes all visible forum post bodies of the idea; mention this in the privacy notice. Output guard, nonce envelopes, URL allow-listing and
    human-click acceptance look sound (no auto-execution path from model output; `ai_accept_proposal` requires `can_manage_project`).

## Checked and found fine

Database
- RLS enabled on all public tables; no table without RLS; all five views are `security_invoker` (matview see SEC-12).
- All 128 definer functions have `set search_path = public`; no `execute format()`/dynamic SQL in 0005-0014.
- `anon`/`authenticated` cannot execute: `refresh_hot_threads`, `recompute_all_trust_levels`, `recompute_trust_level`, `expire_needs`, `prune_notifications`, `notify`, `_set_hidden`,
  `ledger_credit`, `ledger_revoke`, `project_webhook_internal`, `need_user_score`, `_match_people`, trigger functions. (negative control 00)
- `users.email` not selectable by anon/authenticated; `is_admin`/`is_moderator`/`trust_level`/counters not updatable by clients; `handle` change rate limited with reserved names.
- Clients cannot INSERT into notifications, contributions, team_members, mentions, activity_log, user_sanctions, rate_limits, ai_* tables; cannot read others' notifications, flags, sanctions,
  offers, ai runs, post revisions, `attestation_private`, `moderation_log`; cannot update `ai_settings` (kill switch).
- Definer RPCs that take ids (`respond_to_offer`, `add_contribution`, `remove_team_member`, `invite_to_need`, `match_people_for_need`, `ai_accept_proposal`, `ai_reject_proposal`,
  `ai_delete_output`, `moderate_item`, `set_thread_state`, `accept_post`) verify the caller against the row's own project (no IDOR found).
- Offer acceptance is race-safe: offer row and need row are locked `FOR UPDATE`, slot count re-checked after the lock; `(project,user)` unique on team_members.
- `moderate_item` limits project managers to unhiding what they hid; moderators cannot sanction admins/moderators; hidden/held content, hidden-project content and deleted threads are
  filtered consistently in `search_all`, `can_see_*`, `hot_threads()`, feed views and notification payloads (ids only, no titles).
- URL columns (`project_links.url`, `existing_repo_url`, `evidence_url`, `users.links`) are constrained to `^https?://` at the database; rendering uses `rel="noopener noreferrer nofollow ugc"`.
- Attestation edits reset verification (`attestations_guard`); credentials and professional lens carry a stamped disclaimer version.

Application
- All server actions use the caller's RLS client after `auth.getUser()`; no action trusts a form-supplied user id for authority (user ids in forms are only targets, authorised in SQL).
- Service-role key: only in `lib/supabase/admin.ts` (guarded with `typeof window`), `lib/send-magic-link.ts`, `lib/cron.ts` and server-action `begin()` in `lib/actions/ai.ts`. No `'use client'` module imports them;
  `ANTHROPIC_API_KEY` is read only through `lib/ai/provider.ts` (server). Nothing but `NEXT_PUBLIC_SITE_URL/SUPABASE_URL/SUPABASE_ANON_KEY` is public.
- `/api/ai/runs/[id]` uses the RLS client (401 anonymous, 404 foreign id); there is no HTTP-reachable cron trigger (`worker.ts` `scheduled()` only, jobs are service-role RPCs).
- `proxy.ts` gates only `/me` and `/admin`, but every other authenticated page (`/settings`, `/welcome`, `/projects/new`, `/projects/[slug]/t/new`) redirects unauthenticated users itself, and admin layout 404s non-staff.
- Open redirects: `safeNext` is applied in auth callback, login, onboarding and notification redirects; `safeAdminPath` is a strict allow-list.
- XSS: no user HTML is rendered; the three `dangerouslySetInnerHTML` sites are JSON-LD (escape `<`) and the theme script. RSS feed escapes XML. AI output is rendered as text.
- PostgREST filter injection: `.or()/.ilike()` inputs are stripped of `, ( ) % _ \` (`needs`, `admin/users`) and cursors are regex-validated; `/u/[username]` `ilike` strips wildcards.
- Pagination caps: `search_all` limit 50/offset 200, `my_feed` 100, `match_*` 50-100, feeds 40.
- Magic link response is uniform; `next` is passed through `safeNext`; link HTML escaped; honeypot present.

## Recommended order of fixes

1. SEC-01 and SEC-03 (one migration, 10 lines), SEC-04 (constraint + `allowed_mentions`).
2. SEC-02 and SEC-08 (trust ladder and `can_participate` in management RPCs).
3. SEC-05, SEC-06, SEC-07, SEC-09.
4. SEC-11 before the first production deploy (set `SMTP_MODE=resend`, bind KV, Turnstile).
5. Low items in the next hardening pass; update `docs/SECURITY.md` to reflect the new abuse controls.
