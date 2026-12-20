# Data and trust layer: forum for ideas + build ecosystem

Status: PROPOSAL, validated on Postgres 16 (see `TEST_LOG.md`: 397/397 assertions pass).
Files (apply in order, each is idempotent and safe to re-run):

| File | Scope |
|---|---|
| `0005_profiles_skills.proposed.sql` | profile extensions, handles, disclaimers, disciplines + skills taxonomy, member_skills, sanctions, trust ladder, scaled rate limits |
| `0006_forum.proposed.sql` | threads, posts, revisions, reactions, follows, bookmarks, mentions, `comments` migration |
| `0007_needs_teams.proposed.sql` | project_needs, need_skills, offers, team_members |
| `0008_build_layer.proposed.sql` | project_links, milestones, tasks, project_updates, contributions ledger |
| `0009_trust_safety.proposed.sql` | moderation_log, extended flags, moderation RPCs, endorsements, attestations, email lockdown, admin RPCs |
| `0010_notifications_search_match.proposed.sql` | notifications, prefs, FTS, matching functions, feed, hot threads |
| `rollback_0005_0010.proposed.sql` | full rollback (tested, catalog diff = 0 vs. 0004 state) |
| `tests/` | harness and test files that produced TEST_LOG.md |

Conventions inherited from 0004 and kept everywhere: client roles are `anon` / `authenticated`
and only receive explicit (column) grants; `SECURITY DEFINER` functions pin
`search_path`, `revoke ... from public` first, then grant; `is_client_write()` is used only in
SECURITY INVOKER guard triggers; moderation uses `hidden_at` / `hidden_reason` (never hard
delete from the client); `activity_log` is the audit/feed source; every `create table public.x`
is followed by `alter table public.x enable row level security` (checked by
`tests/migrations-rls.test.ts`, replicated over the proposals).

Error codes: `42501` not permitted, `NF001` not found, `22023` invalid input,
`RL001` rate limited (from `check_rate_limit`), `SP001` / `SP002` spam (too many links /
duplicate body), `TL001` thread locked, `ST001` bad status transition (0004).

---------------------------------------------------------------------------------------------

## 1. Overview and ERD

```
                       users --< member_skills >-- skills >-- disciplines
                         |  \                                     |
                         |   `-< endorsements (by discipline) ----'
                         |   `-< attestations (+ attestation_private)
                         |   `-< user_sanctions, notifications, notification_prefs
                         |
 projects (0002) --< threads --< posts --< reactions, post_revisions, mentions
     |    |   \         |  `-< thread_wanted_disciplines
     |    |    \        `-< thread_follows, bookmarks(polymorphic)
     |    |     `-< project_follows
     |    |
     |    +--< project_needs --< need_skills >-- skills
     |    |          `--< offers
     |    +--< team_members      (identity/credit)   project_roles (0003, permissions)
     |    +--< milestones --< tasks
     |    +--< project_updates, project_links
     |    `--< contributions (ledger)  <- accepted posts, done tasks, updates, manual
     |
 flags (0002/0004, extended) -> moderation_log ; activity_log (0004) -> feed_events -> my_feed()
```

New tables (30): disclaimers, disciplines, skills, skill_requests, member_skills,
user_sanctions, threads, thread_wanted_disciplines, posts, post_revisions, reactions,
project_follows, thread_follows, bookmarks, mentions, project_needs, need_skills, offers,
team_members, project_links, milestones, tasks, project_updates, contributions,
moderation_log, endorsements, attestations, attestation_private, notifications,
notification_prefs. Plus views `feed_events`, `flag_queue`, `member_discipline_stats`,
`project_contributors` and materialised view `hot_threads_mv`.

### Key design decisions

1. **Posts, not comments.** A thread's opening post is a `posts` row with `is_op`. Replies
   nest exactly one level (`parent_post_id` must itself be top-level). Flat comments were
   too weak for critique / Q&A; deeper nesting hurts mobile reading and moderation.
2. **Lens, not role.** Each post may carry a discipline `lens_discipline_id`
   ("speaking as an architect"). It is self-declared context, never an authority claim.
   Professional disciplines (architecture, legal, health, funding) stamp the current
   `advice-v1` disclaimer version on the post.
3. **Reactions are positive or diagnostic only**: `helpful`, `insightful`,
   `needs_evidence`, `thanks`. No downvote. Only reactions from trust >= 1 users count for
   reputation (`counts_for_rep`).
4. **project_roles stay permissions; team_members are identity and credit.** A role grant
   (maintainer, fact_editor) implies a team row; removing the team row revokes roles; the
   proposer is automatically a member and cannot leave.
5. **Feed = fan-out on read** over `activity_log` (`feed_events` view,
   `my_feed()` keyset on `(created_at, id)`); the only materialised piece is
   `hot_threads_mv`. Nothing is copied per follower.
6. **Trust ladder** (section 11) drives rate-limit multipliers and who may endorse, whose
   reports count and whose reactions earn reputation.
7. **Legacy `comments`** are converted, not replaced (section 4.3).

---------------------------------------------------------------------------------------------

## 2. Skills, profiles (0005)

### users extensions
`handle` (unique, lower-case, 3-30 chars, reserved list e.g. admin / support / moderator,
auto-generated by `gen_handle` for existing and new users, changeable once per 30 days),
`headline` (120), `bio` (2000), `location` (80), `timezone` (validated against
`pg_timezone_names`), `links` (jsonb array of `{label,url}`, https/http only, max count and
length via `links_ok`), `availability` (`open|limited|unavailable`),
`availability_hours_week`, `looking_for text[]` (subset of a fixed vocabulary via
`text_array_subset`), `is_discoverable`, `onboarding_completed_at`, `email_digest`,
`is_moderator`, `trust_level`, counters (`post_count`, `helpful_received_count`,
`accepted_answer_count`, `contribution_count`), `skill_labels` (denormalised text for FTS).
Clients may update only profile fields; role, trust and counters change only through
triggers / definer RPCs. `handle_new_user` is redefined to derive a handle.

### Taxonomy
`disciplines(id, slug, name, is_professional, sort_order, ...)` seeded with 16:
architecture, legal, design-ux, frontend, backend, mobile, data-ml, gis, hardware-embedded,
writing-comms, research, domain-expertise (health, education, environment ... as skills),
funding-finance, project-management, translation, accessibility.
`skills(id, discipline_id, slug, name)` 82 seeded rows (e.g. `user-research` lives in
`research`). Admin-managed; members propose missing ones via `skill_requests`.
`member_skills(user_id, skill_id, level 1-5, years, hours_per_week, open_to_mentor)`; cap 25
per member; maintains `users.skill_labels` and triggers a trust recompute.
`disclaimers(kind, version, body)` seeded `advice-v1` and `attestation-v1`;
`current_disclaimer_version(kind)` is public so the UI can render the same text that is
stamped.

### Trust helpers (all in 0005)
`is_moderator()`, `trust_level_of(uuid)`, `is_trusted(uuid)`, `can_participate()` (false for
muted users), `check_rate_limit_scaled(key, base, window)` (limit x1/2/4/8 by trust level),
`recompute_trust_level(uuid)`, `recompute_all_trust_levels()` (cron).

---------------------------------------------------------------------------------------------

## 3. Forum (0006)

| Table | Notes |
|---|---|
| `threads` | `project_id`, `type` in discussion / question / critique_request / expert_wanted / resource / update / retro, `title`, `is_pinned` (max 3 per project), `is_locked`, `is_resolved`, `accepted_post_id`, `is_legacy`, counters (`reply_count`, `reactions`, `last_activity_at`), `hidden_at/reason`, `deleted_at`. |
| `thread_wanted_disciplines` | for `expert_wanted` / `critique_request`: which disciplines are asked for (drives `thread_match` notifications). |
| `posts` | `thread_id`, `parent_post_id` (one level), `is_op`, `body` (<= 10k), `lens_discipline_id`, `structured jsonb` (validated by `structured_ok`: object, bounded size/depth), `advice_disclaimer_version`, `edited_at`, counters per reaction kind, `hidden_at`, `deleted_at` (tombstone). |
| `post_revisions` | previous body saved on every edit (author + moderators read). |
| `reactions(post_id, user_id, kind)` | PK on all three; `counts_for_rep` set from the reactor's trust at insert time. |
| `project_follows`, `thread_follows` | `thread_follows.muted` lets someone silence a thread they posted in. |
| `bookmarks(user_id, item_type, item_id)` | polymorphic, strictly private. |
| `mentions` | extracted `@handle` mentions per post (max 10) feeding notifications. |

RPCs (the supported write paths for sensitive actions): `create_thread(project, type, title,
body, lens, structured, wanted_discipline_slugs)`, `delete_post`, `delete_thread`,
`set_thread_state(thread, pinned, locked)`, `resolve_thread`, `accept_post` (thread author or
project manager; self-accept earns nothing), `toggle_reaction(post, kind)`.
Plain INSERT into `posts` (reply) is allowed by RLS for participants; guards enforce
nesting, locked threads (`TL001`) and spam.

### 3.1 Posting pipeline (BEFORE INSERT on posts, definer)
participation check -> locked check -> nesting check -> structured validation -> lens
disclaimer stamp -> spam heuristics (section 11) -> rate limits `post` (20/h, scaled) and
`post_burst` (4/min).

### 3.2 Edit history
BEFORE UPDATE guard (invoker) restricts clients to `body`, `lens`, `structured`; a definer
trigger inserts a `post_revisions` row and applies the `post_edit` limit (40/h). Deleting
sets `deleted_at` and blanks body (tombstone keeps thread shape and counters).

### 3.3 Migrating `comments`
Decision: **convert, keep the table.** Rationale: zero-downtime, reversible, existing
flags and activity_log rows keep working.
* `legacy_thread_for(project)` creates (once) one `is_legacy` thread per project titled
  "Earlier comments".
* `import_comment_as_post(comment)` creates a post **with the same id** (so a flag whose
  `item_id` is a comment id resolves to the same post), carrying `created_at`, author,
  `hidden_at/reason`; `is_suggestion` becomes `structured = {"suggestion": true}`.
* A one-time backfill DO block imports all existing rows.
* Trigger `comments_sync_to_posts` mirrors later comment inserts / hides / deletes during
  the transition, so the old UI keeps working.
* `comments` itself is untouched (only its INSERT policy now also requires
  `can_participate()`).
* Cut-over plan: ship UI on posts; later migration `0011` drops the sync trigger, renames
  `comments` to `comments_legacy` (kept 1 release), then drops it. Not part of 0005..0010.

---------------------------------------------------------------------------------------------

## 4. Needs board and teams (0007)

* `project_needs`: `project_id`, `discipline_id`, `title`, `description`, `hours_per_week`
  estimate, `duration_weeks`, `slots` / `filled`, `status` open / filled / closed, `expires_at`
  (default 60 days, `expire_needs()` cron), `is_remote`, `hidden_at`. Max 12 open needs per
  project. Skills in `need_skills` (any discipline, max 8). Clients may only toggle
  open <-> closed; filling is driven by accepted offers (slots logic reopens when a member
  leaves).
* `offers`: "I can help" (`message` <= 1000, `hours_per_week`, `status`
  pending / accepted / declined / withdrawn). One live offer per (need, user). Visible to the
  offerer and project managers only. `respond_to_offer(offer, accept, role, note)`,
  `withdraw_offer`.
* `team_members(project_id, user_id, role, joined_at, left_at, added_by)` with
  `add_team_member`, `remove_team_member`. Accepting an offer creates the team row (and, if
  `role` is maintainer / fact_editor, the matching `project_roles` row).
* Existing data: proposers and current `project_roles` holders are backfilled into
  `team_members`; `projects.help_needed text[]` stays as legacy tags (not migrated into needs
  automatically; UI can offer "turn into need").
* RPC `create_need(project, discipline_slug, title, description, hours, weeks, slots,
  remote, ..., required_skill_slugs)`; rate limit `need` 6/day, `offer` 5/day.

---------------------------------------------------------------------------------------------

## 5. Build layer (0008)

* `project_links(kind repo / demo / docs / design / chat / other, url, label)` with URL
  validation; the existing `existing_repo_url` is backfilled as a repo link.
* `milestones(title, description, due_on, status planned / active / done)`.
* `tasks(title, status todo / doing / blocked / done, assignee_id, due_on, milestone_id)`:
  assignee changes only their own status; managers do the rest (`tasks_guard`).
* `project_updates(title, body, kind progress / release / call_for_help ...)` posted by team
  members; they appear in the feed and award a ledger entry.
* `contributions` ledger: `kind` (accepted_answer, task_done, update, manual, ...),
  `weight`, `source_type/source_id` (unique per source), `revoked_at`. Auto-logged by triggers
  (`ledger_on_accept`, `ledger_on_task`, `project_updates_after_change`) and revoked when the
  source is undone / hidden. `add_contribution(project, user, kind, weight, note)` for
  managers (20/day). View `project_contributors` aggregates weights per person.

---------------------------------------------------------------------------------------------

## 6. Endorsements and attestations (0009)

* `endorsements(endorser_id, endorsee_id, discipline_id, note)`: requires endorser trust >= 1,
  not self, `have_interacted(a, b)` (shared thread / team / offer), unique per triple,
  10/day. `member_discipline_stats` view = endorsement count by discipline.
* `attestations`: self-declared professional claims (`discipline`, `credential`,
  `jurisdiction`, `reference` ...) with status self_declared / pending_verification /
  verified / rejected / revoked. Insert requires acknowledging the current
  `attestation-v1` disclaimer (version + timestamp stored). Evidence goes to the private
  `attestation_private` table (owner + admins only). Owner edits reset verification; only
  `verify_attestation` (admin) sets `verified`. UI must always render "self-declared" unless
  `status = 'verified'`, and a verified badge never removes the advice disclaimer.

---------------------------------------------------------------------------------------------

## 7. Notifications and feed (0010)

* `notifications(user_id, kind, actor_id, project_id, thread_id, post_id, need_id, meta,
  dedupe_key, read_at, created_at)`. Insert is internal (`notify()` definer, not granted).
  Grouping: a partial unique index on `(user_id, dedupe_key) where read_at is null` makes
  repeated events (ten replies in a thread) one row with a counter until read.
* Kinds: reply, mention, offer_received, offer_response, team_added, accepted_answer,
  endorsed, thread_match, need_match, sanction, content_hidden.
* Fan-out caps: <= 200 followers per event, <= 25 matched members per need.
* `notification_prefs(user_id, kind, in_app, email)`; default on. `mark_notifications_read`,
  `prune_notifications()` (cron, deletes read items > 60 days).
* Need matching notifies up to 25 best-scoring members via a DEFERRED constraint trigger
  (so `need_skills` exist when scores are computed).
* Feed: `feed_events` view over `activity_log` (new actions: thread_created, answer_accepted,
  need_posted, update_posted, offer_accepted, milestone_done), partial index
  `activity_log_feed_idx`; `my_feed(limit, before_created_at, before_id, scope)` returns
  followed projects + own team, keyset paginated. `hot_threads_mv` (score by recent replies,
  reactions, decay) refreshed by `refresh_hot_threads()`; `hot_threads(limit)` reads it.

---------------------------------------------------------------------------------------------

## 8. Search and matching (0010)

* Generated `search tsvector` columns with GIN on projects, threads, posts, project_needs
  and users (headline, bio, handle, `skill_labels`); `pg_trgm` (installed in schema
  `extensions`) for handle / name / title fuzzy matching.
* `search_all(q, kinds text[], limit, offset)`: SECURITY DEFINER with explicit
  public-visibility rules (hidden / deleted / non-discoverable never returned, even to the
  author), per-branch top-k so cost is bounded. Uses `websearch_to_tsquery` (safe for raw
  user input).
* `need_user_score(need, user)` -> 0..100: skills 45, discipline 25, availability 20,
  credibility 10 (endorsements, accepted answers, trust).
* `match_people_for_need(need_id, limit)`: project managers and moderators only, 60/h, only
  discoverable users with availability != unavailable.
* `match_needs_for_user(limit)`: pinned to `auth.uid()`; open public needs scored against the
  caller's skills.

---------------------------------------------------------------------------------------------

## 9. RLS matrix

R = read, W = write (own rows unless noted). "mgr" = project manager (proposer or
maintainer, `can_manage_project`), "mod" = `is_moderator()` or admin, "team" =
`is_team_member`. Hidden rows are visible only to their author, mgr of that project and mod.

| Table | anon read | authenticated read | write path |
|---|---|---|---|
| disciplines, skills, disclaimers | yes | yes | admin only |
| skill_requests | no | own + admin | insert own; admin triages |
| member_skills | yes | yes | own rows (cap 25) |
| user_sanctions | no | own + mod | RPC only (`sanction_user`, `revoke_sanction`, `admin_set_user_standing`) |
| threads | non-hidden of visible projects | + own/mgr/mod hidden | `create_thread` RPC; author/mgr edits via guard; state via RPCs |
| posts | non-hidden, non-deleted-body | + own/mgr/mod | participants insert replies; author edits (revisioned); delete via RPC |
| post_revisions | no | author + mod | trigger only |
| reactions | yes (counts) | yes | `toggle_reaction`; own rows |
| project_follows / thread_follows / bookmarks | no | own | own |
| mentions | yes | yes | trigger only |
| project_needs, need_skills | open public needs | + mgr hidden | `create_need`; mgr update (guarded) |
| offers | no | offerer + mgr of that project | insert own; respond via RPC |
| team_members | yes | yes | RPCs |
| project_links, milestones, tasks, project_updates | yes | yes | mgr (tasks: assignee limited) / team |
| contributions | yes | yes | triggers + `add_contribution` |
| endorsements | yes | yes | insert own (guarded); delete own |
| attestations | non-private columns | yes | own insert/update (guarded); verify admin |
| attestation_private | no | owner + admin | owner |
| flags | no | reporter + mod | insert own (+ category) |
| moderation_log | no | mod | trigger / RPC only |
| notifications / notification_prefs | no | own | read flag via RPC; prefs own |

Column privileges: `users` clients can SELECT public profile columns only (no `email`) and
UPDATE profile fields only. `service_role` has full access for cron endpoints.

---------------------------------------------------------------------------------------------

## 10. Privacy

* **Emails are never selectable by clients.** 0009 revokes `select (email)` from
  `anon` and `authenticated`. Admin screens use `admin_user_contacts(uuid[])` (admin only,
  rate-limited 120/h, audited) and `admin_find_users(query, limit)`.
* `attestation_private` holds credential evidence, owner + admin only.
* `is_discoverable = false` removes a person from search, matching and member lists
  (their public content stays).
* Offers are visible only to the offerer and the project's managers.
* Bookmarks, notifications, prefs, follows are strictly owner-only.
* `search_all` and views run with definer rights but re-implement the visibility rules
  explicitly; hidden content is never exposed.

### BREAKING changes and required app changes

1. `select email` / `select *` on `public.users` now fails for `authenticated`.
   `app/admin/flags` and `app/admin/tags` read `users.email`: switch to
   `admin_user_contacts` or drop email from those queries; replace any `select('*')` on users
   with an explicit column list.
2. `users.github_username` is no longer client-writable (it comes from OAuth via
   `handle_new_user`).
3. `flags` accept new `item_type`s (thread, post, need, update, user) and an optional
   `category`; existing UI continues to work (defaults to `other`). `moderate_item` and
   `resolve_flag` now permit moderators (not only admins); hiding a *project* stays
   admin-only.
4. `comments` INSERT now also requires `can_participate()` (muted users).
5. New SQLSTATEs the UI should map to messages: RL001, SP001, SP002, TL001.

---------------------------------------------------------------------------------------------

## 11. Trust and safety

### Trust ladder (`users.trust_level`, `recompute_trust_level`)
| Level | Name | How |
|---|---|---|
| 0 | New | account < ~1 day or no profile evidence |
| 1 | Member | headline + at least one skill + account age, no sanctions |
| 2 | Trusted | >= ~10 posts and >= ~5 helpful reactions received (from trust >= 1) or accepted answers |
| 3 | Steward | manual only (`admin_set_user_standing`); sticky against recompute |

Rate limits scale x1 / x2 / x4 / x8 by level. Level 0 users cannot endorse, their reports do
not count toward auto-hold, and their reactions do not earn reputation. Active sanctions cap
trust at 0. `recompute_all_trust_levels()` runs hourly.

### Rate-limit registry (`check_rate_limit`, `_scaled` where scaled)
post 20/h, post_burst 4/min, post_edit 40/h, thread 3/day, react 60/h, need 6/day,
offer 5/day, add_member 10/day, project_link 20/h, task 30/h, task_edit 60/h,
project_update 6/day, credit 20/day, flag 20/h, endorse 10/day, attestation 5/day,
match_people 60/h, admin_contacts 120/h. Existing 0004 limits unchanged (create_project 5/h,
tag_request 5/day, ...).

### Abuse cases and mitigations
| Abuse | Mitigation |
|---|---|
| Link / SEO spam by new accounts | level 0: > 2 links auto-hold (`hidden_at`, appears in queue); > 10 links rejected SP001 |
| Copy-paste flooding | duplicate body by same author rejected SP002; burst limit RL001 |
| Sock-puppet reputation | reactions count for rep only from trust >= 1; self-accepted answers earn nothing; endorsements need trust >= 1 + prior interaction + 10/day |
| Brigading reports | community auto-hold only at 3 distinct *established* reporters (trust >= 1, account >= 3 days); a single moderator report holds immediately; managers restore only what they hid |
| Fake credentials | attestations default to self-declared, verification is admin-only and resets on edit, disclaimer acknowledgement stored with version |
| Unsafe professional advice | lens on professional disciplines stamps `advice-v1` disclaimer on the post; UI shows it; report category `unsafe_advice` |
| Harassment | report categories (spam, harassment, misinformation, unsafe_advice, false_credentials, impersonation, off_topic, ip_violation, privacy, other); sanctions (mute with expiry, ban) block post/thread/react/offer/flag/comment |
| Need / offer spam | 12 open needs per project, offers 5/day, need expiry 60 days, muted users cannot offer |
| Scraping emails | column revoke + admin-only RPC |
| Notification flooding | grouped by dedupe key, fan-out caps, per-kind prefs |
| Pin / lock abuse | pin cap 3; lock only by mgr or mod; all in activity/moderation log |
| Moderator abuse | every hide/restore/sanction writes `moderation_log`; managers cannot restore moderator-hidden items |

### Report flow
user reports (`flags` insert with category) -> `flags_after_insert` may auto-hold ->
`flag_queue` view (open flags grouped per item with reporter count) -> moderator uses
`moderate_item(type, id, hide, reason)` / `resolve_flag(flag, 'dismissed'|'actioned')` /
`sanction_user(user, kind, days, reason)` -> author is notified (`content_hidden`,
`sanction`) -> `moderation_log` row.

### Advice disclaimers
Two versioned texts in `disclaimers`: `advice-v1` ("Community discussion, not professional
advice; verify with a licensed professional; no client relationship") shown on any post with
a professional lens, and `attestation-v1` acknowledged when claiming credentials. Bump the
version by inserting a new row; old posts keep the version they were stamped with.

---------------------------------------------------------------------------------------------

## 12. Performance and operations

* Keyset pagination everywhere: threads by `(last_activity_at, id)`, posts by
  `(created_at, id)`, feed by `(created_at, id)`, notifications by `(created_at, id)`.
  **Queries must include `hidden_at is null and deleted_at is null`** to use the partial
  indexes (also under RLS).
* Counters (thread/reply/reaction/follower/needs/member/update counts, user counters) are
  trigger-maintained; they are denormalised hints, not security data.
* GIN on every `search` column; trigram on handle / name / title.
* RLS policies use `(select auth.uid())` style subselects where hot, and threads/posts SELECT
  policies are inlined (no function call per row).
* Measurements: TEST_LOG.md (all hot paths < 10 ms except the deliberately broad
  `search_all`, 270 ms at 48k matches).

### Cloudflare / scheduled endpoints (service role, e.g. Workers Cron Triggers calling
a protected route or direct SQL via Hyperdrive/PostgREST RPC)
| Job | Function | Cadence |
|---|---|---|
| trust ladder | `recompute_all_trust_levels()` | hourly |
| expire needs | `expire_needs()` | hourly |
| prune notifications | `prune_notifications()` | daily |
| hot threads | `refresh_hot_threads()` | every ~5 min |

All four are executable by `service_role` only (revoked from clients).

---------------------------------------------------------------------------------------------

## 13. Migration plan and rollback

1. Apply 0005, 0006, 0007, 0008, 0009, 0010 in order (each is a single transaction-safe file,
   re-runnable). 0006 contains the `comments` backfill; on large tables run it off-peak.
2. Deploy app changes listed in section 10 **before or together with 0009** (email revoke).
   0005..0008 and 0010 are additive for existing screens.
3. Schedule the four cron jobs (section 12).
4. Promote first admin / moderator rows (`users.is_admin`, `users.is_moderator`) manually.
5. Ship forum UI; keep `comments` UI path working through the sync trigger until cut-over
   migration 0011 (drop sync trigger, rename `comments` to `comments_legacy`).

Rollback: `rollback_0005_0010.proposed.sql` (single transaction). Destroys all new
tables/data, restores 0004 functions, policies, constraints, grants (email select returns),
drops added columns/indexes. `comments` rows are preserved. If only part is wanted (e.g.
roll back just 0010), drop its objects manually: the dependency order is
0010 -> 0009 -> 0008 -> 0007 -> 0006 -> 0005.

## 14. Known limitations / open items

* Counters can drift on hard deletes done via service role (e.g. deleting a need row
  directly); `recount_*` helpers are not provided.
* `projects.help_needed text[]` remains as legacy tags next to the new needs.
* No user-to-user blocking table yet; moderation is the only recourse.
* Notification fan-out is capped (200 followers / 25 matches) by design; email delivery is
  not implemented (only the `email_digest` / `email` prefs are stored; needs a Worker).
* Hidden content is invisible in search even to its author (author can open it by link).
* Moderator semantics: moderators act site-wide on content and sanctions; only admins hide
  whole projects, verify attestations, set stewards or read emails.
* Realtime (Supabase Realtime on `notifications`) is not configured in these files.
* Search is Postgres FTS (english config); multilingual stemming and typo tolerance beyond
  trigram would need an external index (e.g. Cloudflare Vectorize / a search worker).
