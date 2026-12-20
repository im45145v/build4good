# Security fixes (response to docs/security/AUDIT.md)

All schema changes are in one idempotent migration, `supabase/migrations/0015_security_fixes.sql` (annotated per finding ID; 0001-0014 untouched).
Verification: `docs/security/repro/run_all.sh` builds a fresh scratch database (stub schema + migrations 0001..0015 + seed), re-applies 0015 to
prove idempotency, runs the 40 negative controls and every repro, and prints PASS (exploit no longer works, or the legitimate path still works)
per finding. Repros were extended with `RESULT|...` verdict lines and positive controls; `_lib.sql` gained `errcode()`, `promote()` and `verdict()` helpers.

## Findings

| ID | Sev | Status | Fix | How verified |
|----|-----|--------|-----|--------------|
| SEC-01 | High | fixed | `revoke insert, delete on comments from authenticated, anon`; both policies dropped. The sync trigger (which skips post guards) is now reachable only by owner/service role. | repro 01: no INSERT privilege, spam post absent |
| SEC-02 | High | fixed | Trust 1 now needs >= 3 visible posts in >= 2 threads and 48 h (headline/skill path removed). Auto-hold needs 4 qualified reporters (trust >= 1, > 7 days, >= 3 posts, < 2 dismissed reports in 90 d) or one moderator; moderation_log now records reporter ids. | repro 02a-d: profile-only and history-less sockpuppets do nothing; 3 established reporters insufficient; 4 still hold (control) |
| SEC-03 | Med | fixed | `posts_b_revision` applies link cap (> 10 -> SP001), new-account hold (> 2 links, trust 0) and forbids adding links to endorsed/accepted posts. | repro 03 |
| SEC-04 | Med | fixed | CHECK `projects_webhook_ok` + validation in `set_project_webhook` (SQLSTATE WH001); existing bad values nulled. `lib/discord.ts`: URL allow-list, `allowed_mentions:{parse:[]}`, `redirect:'manual'`, @everyone/@here/`<@id>` defused, 2000-char cap. `lifecycle.ts` uses the shared validator. | repro 04, tests/discord.test.ts |
| SEC-05 | Med | fixed | New table `project_invitations` (RLS). `add_team_member` and new `invite_to_project` create pending invitations; only the invitee can `respond_to_project_invitation`; `project_roles` client INSERT restricted to the proposer registering themselves (needed by `create_project`); notification payload carries no free text; role labels sanitised. UI: `/me/invitations` page, `respondToInvitation` action, notification text. | repro 05a/05b |
| SEC-06 | Med | fixed | `task_done` credit needs a task not created by its assignee, >= 2 active members, < 5 credits/day/project; `update_posted` needs >= 2 members and 1 credit per author/project/week. | repro 06a-c |
| SEC-07 | Med | fixed | `ai_begin_run`: 10-lens whitelist, no duplicates, trust >= 1 for non-managers, 2 runs/day/idea per participant, stale queued runs (> 10 min) cancelled and excluded from quota. Longer-term option (service-role-only RPC) not taken: server action already passes the user's JWT. | repro 07a-c |
| SEC-08 | Med | fixed | `can_manage_project()` now also requires `can_participate()` (closes every management RPC/policy at once); `continue_project` checks standing and requires trust >= 1 for community take-over (TR001). | repro 08 |
| SEC-09 | Med | fixed | `find_user_for_grant` is GitHub-username only, trust >= 1, 10/day. Email lookup exists only inside `invite_to_project`, trust >= 1, uniform response (void, no error) for known/unknown. `grantFactEditor` rewritten on top of it. | repro 09a/09b |
| SEC-10 | Med | accepted | `users` rows stay publicly readable (profile pages, author chips and PostgREST embeds all depend on it); `is_discoverable` continues to govern search, matching, member lists and invites. Moving bio/location/links behind a view would rewrite every people query concurrently being edited by other agents. Mitigation: sensitive fields are optional; recommend a settings-page notice. Revisit as a `profiles` view later. | repro 10 documents the behaviour |
| SEC-11 | Med | fixed | `resolveTransport()`: links are printed only if `NODE_ENV !== 'production'` AND `SMTP_MODE === 'console'`; resend needs key+from; everything else throws before any user/link is created. Emails redacted from error logs. Workers without KV (or KV failure) use a stricter per-isolate cap (limit/3) plus a one-time warning; KV requirement documented in `wrangler.jsonc` and `rate-limit.ts`. KV binding itself, WAF rule and Turnstile remain deploy-time tasks. | tests/security-magic-link.test.ts |
| SEC-12 | Low | fixed | `revoke select on hot_threads_mv`; `hot_threads()` is definer with hidden/deleted/can_see_project filters. | repro 10 |
| SEC-13 | Low | fixed | `revoke select (is_admin, is_moderator) on users from anon` (authenticated still reads them: used by admin UI). | repro 10 |
| SEC-14 | Low | fixed | `users_avatar_guard` trigger: https only, <= 300 chars; client edits rejected (22023), provider-supplied bad values dropped to null (so OAuth sign-up cannot break). Existing bad rows cleaned. | repro 10 |
| SEC-15 | Low | fixed | `needs_before_insert` / `needs_guard_update` require the thread to belong to the same project. | repro 11 |
| SEC-16 | Low | fixed | `toggle_upvote` is definer with `can_participate()`, visibility check and 60/h rate limit; only upvotes from trust >= 1 accounts older than 3 days count toward auto-promotion (displayed count unchanged). | repro 12 |
| SEC-17 | Low | fixed | Attestation DELETE policy limited to self_declared / pending_verification / verified rows. | repro 12 |
| SEC-18 | Low | mitigated | Added HSTS, COOP `same-origin`, CSP `form-action 'self'` and `img-src 'self' https: data: blob:` in `next.config.ts`. A nonce-based `script-src` is still a documented trade-off. | header values reviewed; no automated test |
| SEC-19 | Low | fixed | `shadcn` moved to devDependencies (package.json + lockfile). It is only used for `@import "shadcn/tailwind.css"` at build time. | `npm ls shadcn`, build unaffected (tsc/tests) |
| SEC-20 | Low | partly fixed | Fixed: look-alike reserved handles (`adm1n`, `m0derator`, `adm-in`), `sanction_user` days 1..365, per-recipient notification cap (60/h, moderation exempt), logout fails closed without Origin/Sec-Fetch-Site, callback `type` allow-listed, `friendlyError` logs code only. Accepted/documented: `search_all` throttling (Cloudflare WAF rule), `post_revisions` retention/erasure path, id-taking read-only oracles (`trust_level_of`, `is_team_member`), AI-context privacy notice, muted-actor mention suppression. | repro 13, tests/security-errors.test.ts |

## Clean claims re-verified after 0015 (repro 14 + 00)

RLS enabled on every public table (including `project_invitations`), `search_path` pinned on every definer function (135), cron/internal functions
(`refresh_hot_threads`, `recompute_*`, `expire_needs`, `prune_notifications`, `project_webhook_internal`, `_set_hidden`, `_active_team_size`,
`_create_invitation`, `notify`, `ledger_credit`) not executable by anon/authenticated, all views `security_invoker`, `users.email` not selectable,
and all 40 negative controls still denied.

## run_all.sh output

```
== building sec_fix_run
== re-applying 0015 (idempotency)
== negative controls (00): every forged write must stay denied

FINDING                    STATUS DETAIL
00-negative-controls       PASS   39 controls denied/filtered, none allowed
CLEAN-1-rls                PASS   every public table has RLS enabled: none missing
CLEAN-2-search-path        PASS   135 definer functions, all with search_path pinned
CLEAN-3-cron-not-executable PASS   cron / internal functions are not executable by anon or authenticated
CLEAN-4-notify-ledger      PASS   notify() and ledger_credit() stay internal
CLEAN-5-views-invoker      PASS   all public views are security_invoker
CLEAN-6-email-column       PASS   users.email not selectable by clients
SEC-01                     PASS   authenticated has no INSERT on comments; no spam post landed
SEC-02a                    PASS   profile-only sockpuppets cannot unlock trust 1 or hide content
SEC-02b                    PASS   trust-1 accounts without >= 3 posts and 7 days of history are not counted as reporters
SEC-02c-3reports           PASS   three established reporters are no longer enough
SEC-02d-control            PASS   four established reporters still trigger the hold (mechanism intact, logged with reporter ids)
SEC-03                     PASS   over-cap edit rejected; 5-link edit by a new account is held (hidden_at set)
SEC-04                     PASS   only discord webhook URLs are storable (RPC and CHECK constraint)
SEC-05a                    PASS   victim is not added; no role row; notification has no attacker text
SEC-05b-control            PASS   invitee can still join by accepting (feature intact)
SEC-06a                    PASS   solo self-assigned tasks earn nothing
SEC-06b-control            PASS   task assigned by someone else and finished is still credited
SEC-06c                    PASS   self-created tasks of a team member earn nothing
SEC-07a                    PASS   bogus lens and untrusted callers create no runs
SEC-07b                    PASS   one participant is capped at 2 runs/day per idea
SEC-07c-control            PASS   maintainer can still incubate
SEC-08                     PASS   suspended and unestablished users cannot take over or manage
SEC-09a                    PASS   trust-0 cannot look up accounts; email-based invites from trust-0 are silently ignored
SEC-09b                    PASS   invite_to_project answers identically (OK, no row data) for known and unknown emails
SEC-10                     PASS   ACCEPTED: public profile model; is_discoverable governs search/matching/member lists (see FIXES.md)
SEC-12                     PASS   anon/authenticated cannot read hot_threads_mv; hot_threads() filters hidden threads
SEC-13                     PASS   anon cannot read is_admin / is_moderator
SEC-14                     PASS   data: URIs, http:// and >300-char avatars are rejected; short https URLs still allowed
SEC-15                     PASS   cross-project thread link rejected
SEC-16                     PASS   new accounts do not auto-promote; muted accounts cannot vote
SEC-17                     PASS   revoked attestation survives an owner delete attempt
SEC-20a-handles            PASS   look-alike reserved handles rejected; normal handles still allowed
SEC-20b-sanction-days      PASS   sanction durations outside 1..365 days rejected
SEC-20c-notify-cap         PASS   per-recipient cap of 60/hour; moderation notices exempt

ALL PASS
```

## Behaviour changes other areas should know about

- Trust level 1 is no longer awarded for a headline plus a skill. Anything that needed level 1 (endorsements, attestations, 2x rate limits,
  community upvote promotion, AI runs on other people's ideas, email-based invites) now needs real posts. `supabase/seed.sql` pins five endorsers to level 1
  before inserting endorsements (the final `recompute_all_trust_levels()` still derives everyone from activity).
- `add_team_member` no longer adds anyone: it creates a pending invitation. UI should link to `/me/invitations` (done for notifications).
- `SMTP_MODE=console` works only with `next dev` / `NODE_ENV !== 'production'`. `scripts/e2e/app-up.sh` runs `next start`; it needs `SMTP_MODE=resend`
  with a stub, `app-dev.sh`, or a JWT-minted session instead of reading links from logs.
- `can_manage_project()` is false for muted/suspended accounts, so they also lose read access to their own hidden items.
