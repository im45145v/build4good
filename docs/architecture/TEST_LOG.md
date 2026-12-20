# TEST_LOG: proposed migrations 0005..0010

Validated against a real PostgreSQL 16 cluster (local, port 5432) with a Supabase stub
(roles `anon`/`authenticated`/`service_role`, `auth.users`, `auth.uid()` reading the GUC
`request.jwt.claim.sub`, Supabase-like default privileges). Real migrations
`0001..0004` + `supabase/seed.sql` were applied first, then the six proposed files, then a
test harness (`tests/harness.sql`, schema `tt`) and seven users (admin, moderator, trusted,
member, new accounts, a non-discoverable profile).

Everything under `docs/architecture/tests/` is the exact harness that produced the numbers
below (`all.sh` = recreate DB, apply base, apply 0005..0010, load harness + setup, run test
files, print failing rows and pass/fail count). Tests run `set local role authenticated|anon`
plus the JWT GUC, i.e. RLS and column grants are genuinely exercised; admin-only paths are
checked both as allowed and denied.

## Result

**397 assertions, 397 pass, 0 fail** (final run after all fixes).

| Section | Pass/Total | What was exercised |
|---|---|---|
| setup | 2/2 | trust ladder seed: u1/u3 level 2, u2/u5/u7/u8 level 1, brand-new accounts level 0 |
| B profiles | 22/22 | column-grant lockdown (cannot set is_admin / trust_level / counters / handle_changed_at), handle rules (reserved words, format, unique, 30-day change cooldown), timezone validity, links validator (scheme, count, length), `select email` and `select *` fail for authenticated (documented BREAKING change), `looking_for` subset validator |
| C skills taxonomy | 14/14 | seed = 16 disciplines / 82 skills, anon read, admin-only writes, 25-skill cap per member, counters and `skill_labels` maintained, trust recompute on skill add |
| D forum | 99/99 | `create_thread` rules per type, OP is a post, nesting limited to one level, lens + disclaimer-version stamp on professional disciplines, structured jsonb validation, reactions (4 kinds, no downvote, no self-reaction, rep only counts from trust>=1 reactors), accept / unaccept / re-accept with ledger, self-accepted answer earns nothing, lock / pin (cap 3) / resolve, edit history rows and tombstone delete, mention extraction, notification grouping, spam heuristics (level-0 with >2 links auto-held, >10 links SP001, duplicate body SP002, burst limit RL001), hide/unhide keeps counters correct |
| E comments to posts | 24/24 | backfill creates one `is_legacy` thread per project with same-id posts; hidden state carried over; sync triggers for insert / hide / delete; `comments` stays readable and writable; flags on legacy comments still work |
| F needs, offers, teams | 55/55 | `create_need` (+ required skill slugs, 12-open cap), match scores (u4 65.94, u5 49.35), offer privacy (only author + project managers see), accept / decline / withdraw, slots logic (open -> filled -> reopens when a member leaves), full needs reject offers, role grant implies team row, removal revokes roles, proposer cannot leave, muted users blocked |
| G build layer | 41/41 | milestones and tasks field authority (assignee vs manager), done-task credit, ledger credit/revoke weights, `project_updates`, `project_links` (+ repo backfill), manual `add_contribution`, `project_contributors` view, regression: a fact editor can still save `tech_stack` on projects after the generated `search` column was added |
| G2 feed + hot | 11/11 | `my_feed()` keyset pagination (no dupes / gaps), hidden thread disappears from feed, `hot_threads_mv` refresh and `hot_threads()` |
| H endorsements + attestations | 36/36 | trust gating, `have_interacted` context requirement, no self-endorse, duplicate rejected, 10/day rate limit (RL001), attestation disclaimer acknowledgement stored with version, private evidence table invisible to others, only admin can `verify_attestation`, owner edit resets verification, revoke |
| I moderation | 52/52 | community auto-hold at 3 distinct established reporters, brand-new reporters do not count, single moderator report holds instantly, manager can hide in own project and restore only what they hid, hiding an OP cascades, `resolve_flag`, sanctions (mute blocks post / thread / react / offer / flag / legacy comment), revoke, steward trust sticky, moderation_log written |
| J search | 16/16 | stemming, people found by skill label, non-discoverable users excluded, SQL-injection-safe query handling, hidden content never returned (not even to its author), result limit cap |
| L notifications | 14/14 | clients cannot insert or forge, cannot edit foreign rows, read grouping resets, per-user prefs mute a kind, `thread_wanted` match notifications |
| M privacy + hygiene | 11/11 | `admin_user_contacts` / `admin_find_users` admin-only, anon EXECUTE surface equals the intended allowlist, every public table has RLS, 41 public tables (11 pre-existing + 30 new) |

## Idempotency and rollback

* Re-applied 0005..0010 a second time on a populated database with `ON_ERROR_STOP=1`: no
  errors, no data loss.
* `rollback_0005_0010.proposed.sql` applied to a populated database (after the t1 test
  data): ran clean in a single transaction. A catalog snapshot (tables + RLS flag, all
  columns incl. defaults, constraints, indexes, triggers, policies, function body md5s,
  views, table / column / function privileges) of the rolled-back DB was identical to the
  snapshot taken right after 0001..0004 (0 diff lines).
* Round trip: rollback then re-apply 0005..0010: clean.
* `tests/migrations-rls.test.ts` regex (`create table public.x` must have a matching
  `alter table public.x enable row level security`) replicated in Python over all six proposed
  files: 31 new tables, 0 missing.

## Performance (synthetic load: 6,010 threads, 48k posts, 5,008 users)

| Query | Plan / time |
|---|---|
| keyset thread list per project (superuser) | `threads_project_activity_idx`, 0.1 ms |
| same under RLS as `authenticated` (predicate must include `hidden_at is null and deleted_at is null` to hit the partial index) | index scan, ~0.5 ms |
| posts of a thread, ordered | `posts_thread_idx`, 0.13 ms (0.36 ms under RLS) |
| FTS on posts | GIN bitmap on `posts_search_idx`, ~2 ms |
| handle / name trigram search | `users_handle_trgm_idx`, 0.14 ms |
| `search_all` broad query (48k matches) | 270 ms (per-branch top-k) |
| `my_feed(30)` | 8 ms |
| `refresh_hot_threads` (concurrent) | 170-190 ms |

## Bugs found by testing (and fixed in the proposed SQL)

1. Generated `search` tsvector column broke the jsonb-diff guards (`to_jsonb(new) - ...`):
   `posts`/`threads` guards now exclude `search`, and 0010 re-defines 0004's
   `projects_guard_update` the same way (otherwise fact-editor saves on projects fail with
   42501 once 0010 is applied). Regression test in section G.
2. `is_client_write()` is always false inside SECURITY DEFINER functions (`current_user` =
   owner). Guards that must distinguish client writes are SECURITY INVOKER; rate limits are
   done in separate DEFINER triggers (invoker triggers cannot call `check_rate_limit`).
   Affected: attestations (split in two triggers), posts, threads, tasks.
3. Need-match notifications fired before `need_skills` rows existed (wrong scores): now a
   DEFERRED constraint trigger.
4. `create_need` restricted skills to the need's discipline (user-research lives in
   `research`): now any discipline, max 8.
5. Needs guard left status `open` when slots == filled: now `filled`.
6. `offers_before_insert` raised NF001 for muted users before RLS got to say no: explicit
   `can_participate()` check gives 42501.
7. anon could EXECUTE the 0001/0002 trigger functions `handle_new_user` and
   `touch_project_on_comment`: revoked in 0005.
8. `search_all` as SECURITY INVOKER over 48k matches cost 5.4 s because RLS ran per row; now
   SECURITY DEFINER with explicit public-visibility rules (270 ms).
9. `match_needs_for_user` invoker could not call the revoked `need_user_score`: now definer
   pinned to `auth.uid()`.
10. Trust recompute demoted manually seeded users: tests seed real evidence instead.

## Not covered / limits of this validation

* No Supabase Auth / PostgREST in the loop: the role + JWT-GUC stub approximates it. Real
  PostgREST also needs `NOTIFY pgrst, 'reload schema'` (done by Supabase on migration).
* No pg_cron: the cron jobs listed in DATA_MODEL.md section 12 were called manually.
* Realtime publication and Storage are not touched by these files.
* Concurrency (races on counters) was reasoned about (all counters are trigger-maintained
  `update ... set n = n + 1` / recounts) but not stress-tested.
