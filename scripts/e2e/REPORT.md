# E2E run report

Harness: real Next 16.5 (`next build` + `next start`, plus `next dev` for the magic-link scenarios) against real Postgres 16 +
real PostgREST 12.2.12, seeded from `supabase/migrations/0001..0015` + `supabase/seed.sql` (all applied with `ON_ERROR_STOP`,
**zero SQL errors, nothing worked around**). See `README.md` for commands, `users.md` for personas.

Runs (code at HEAD `3c8e3bc` plus other agents' uncommitted design work; the app copy is rebuilt per run):

| What | Result |
| --- | --- |
| Page loads crawled | **2573** (351 distinct route shapes x 7 personas: anon, member, maintainer, admin, moderator, new-user, muted). Run A = 1821 full loads on the pre-design build, run B = 752 loads on the latest build |
| Server-action scenarios | **35** driven through the UI and verified in the DB: 33 pass, 2 fail (both listed below) |
| PostgREST non-2xx during the crawl | 3 distinct shapes (416 on out-of-range `projects` page, 401 anon `match_people_for_need`, 403 'not allowed' on the same RPC for non-managers); all listed below (the rest of the log is my own RLS probes, filtered out) |
| Static query lint (`lint-queries.mjs`) | 151 distinct `.from().select('...')` literals + 64 `.rpc()` call sites checked against the live schema: **0 errors** (embed hints such as `posts!posts_thread_id_fkey!inner`, `offers_user_id_fkey`, `member_skills!inner(skills!inner(disciplines!inner(slug)))` all resolve; every RPC arg name matches `proargnames`) |
| RLS / grant probe (`rls-probe.mjs`) | 53 probes as anon + member (email/webhook columns, hidden rows, private tables, privilege escalation, spoofed authors): **0 leaks** |
| Error boundaries / hydration errors / page errors / console errors on 2573 loads | **0** (after the TAB_IDS fix below) |

## Fixed while I was working (found by the very first crawl)

| Area | Finding | Status |
| --- | --- | --- |
| Forum | **Every `/projects/[slug]` rendered "Something went wrong" (HTTP 200)**: `app/projects/[slug]/page.tsx` called `TAB_IDS.includes()` on a const exported from the `'use client'` module `components/forum/project-tabs.tsx` (a client reference on the server: `TypeError: s.TAB_IDS.includes is not a function`). | Fixed by another agent in `3d8dd57` (moved to `lib/forum/tabs.ts`). Re-verified: 0 boundaries afterwards. |

## Open findings, by owner area

Severity: **H** breaks a feature, **M** wrong behaviour users or crawlers see, **L** noise / hardening.

### People (`app/people|welcome|me|u|settings|admin/**`, `components/people|nav`, `lib/people/**`, `lib/actions/people|notifications|moderation.ts`)

| # | Sev | Where / persona | What happens (exact) | Source | Suggested fix |
| --- | --- | --- | --- | --- | --- |
| P1 | **H** | `/welcome/start` wizard, new-user (scenario `onboarding-wizard`) | Clicking **Next on step 2 submits the form** and lands on `/?welcome=1`; step 3 (topics, headline, handle) is unreachable. DB afterwards: `onboarding_completed_at` set, `handle` = auto default, `interests = {}`. Cause: the same React element slot flips from `<Button type="button" onClick={next}>` to the step-3 submit button during the click, so the browser's default submit activation fires. Reproduced on both builds. | `components/people/onboarding-wizard.tsx:337-342` (`{step < 3 ? <Button type="button" ...> : <FinishButton/>}`) | Give the two branches distinct `key`s (`key="next"` / `key="finish"`) so React remounts instead of mutating the button, or advance steps with `onClick` + `e.preventDefault()` and render the finish button only after a re-render (`useEffect`/`flushSync`). |
| P2 | M | `/u/<unknown>`, `/u/a`, all personas | HTTP **200** with a "Profile not found" page (+`noindex`) instead of 404. Same root cause as H/F3 below. | `app/u/[username]/page.tsx:137` (`notFound()`), `app/loading.tsx` | See Cross-cutting C1. |
| P3 | L | Sign-out when the site is opened as `http://127.0.0.1:PORT` | `POST /api/auth/logout` returns **403 Forbidden** from the browser: the CSRF check compares `Origin` with `request.nextUrl.origin`, which Next derives as `http://localhost:PORT` (curl with `Origin: http://localhost:PORT` gets 200, with `Origin: http://127.0.0.1:PORT` 403). Works on `localhost`, on Cloudflare (real host) and Vercel, so this is a local-dev / reverse-proxy hazard, not a prod outage. Scenario falls back to a `Sec-Fetch-Site` request to continue. | `app/api/auth/logout/route.ts:10-13` | Compare `new URL(origin).host` with `request.headers.get('x-forwarded-host') ?? request.headers.get('host')` (or with `new URL(process.env.NEXT_PUBLIC_SITE_URL).origin`). |
| P4 | L | `/people?need=<id>` as anon (HTTP 401) and as any non-manager (HTTP 403) | `POST /rpc/match_people_for_need` -> `42501 permission denied for function match_people_for_need` (anon; grant is `authenticated` only) / `42501 not allowed` (signed in, not a manager). The page handles it (shows `needNotice`), so users see a friendly message, but every such visit logs a failing request. | `app/people/page.tsx:63` (also `lib/actions/needs.ts:290`) | Only call the RPC when the viewer is signed in and `can_manage_project`; otherwise set `needNotice` directly. |
| P5 | L (docs) | Production build, `/login` magic link | `SMTP_MODE=console` is now refused unless `NODE_ENV !== 'production'` (`resolveTransport`): production-mode `next start` logs `magic link failed: No mail transport ...` and the user silently gets no email (uniform OK response by design). `README.md:69` and `.env.example:9` still say console is the default. Verified end to end against `next dev`: `admin/users` + `generate_link` + `/auth/callback` + `/me` all work for an existing and a brand-new address. | `README.md:69`, `.env.example:9`, `lib/send-magic-link.ts:26-37` | Document that local production builds need `SMTP_MODE=resend`; keep the fail-closed behaviour. |

### Forum (`app/projects/[slug]/**`, `components/forum/**`, `lib/forum/**`, `lib/actions/forum.ts`)

| # | Sev | Where / persona | What happens (exact) | Source | Suggested fix |
| --- | --- | --- | --- | --- | --- |
| F1 | M | Thread page, reply composer, **muted user** `petepromo` (scenario `muted-user-cannot-post`) | The composer is rendered normally. Submitting is correctly refused by the DB (`POST /posts?select=id,hidden_at` -> **403 `42501` `participation_restricted`**, nothing stored) but the user only sees *"You do not have permission to do that. If you think this is a mistake, try signing in again."* (wrong advice for a mute). `lib/build/errors.ts:26` already maps `participation_restricted` for the build layer; the forum path maps only SQLSTATE. | `lib/actions/errors.ts:31-32`, `lib/actions/forum.ts:144-230` (createPost/createThread/toggleReaction), composer rendered at `app/projects/[slug]/t/[threadId]/page.tsx:396` | In the forum actions map `error.message === 'participation_restricted'` to "Your account is muted for now; you can still read and follow ideas." and pass a `muted` flag to `ReplyComposer`/`NewThreadForm` so they render that notice instead of the form. |
| F2 | M | `/projects/<unknown>`, `/projects/<hidden>` (anon, member, maintainer, moderator), `/projects/x/t/<bad-uuid>` and thread-under-wrong-project | HTTP **200** "Idea not found" / "Thread not found" (+`noindex`) instead of 404. (Moderators also get "Idea not found" for a hidden idea; only the proposer/admin sees it. Probably intended, `/admin/hidden` is their entry point.) | `app/projects/[slug]/page.tsx:102`, `app/projects/[slug]/t/[threadId]/page.tsx:81`, `app/loading.tsx` | Cross-cutting C1. |

### Build (`components/build/**`, `app/needs/**`, `lib/build/**`, `lib/actions/needs.ts|build.ts`)

No failing runtime behaviour. Scenarios all green: I-can-help offer (stored, window prefix `[window:2w]` added to `offers.message`), manager Accept (team row + notification), add need, add task + move task, post update, milestone/link forms render, need appears on `/needs` immediately. `/needs` with every lens/size/status/fits/q/cursor permutation (incl. garbage values) returned 200 with no PostgREST errors.

### AI (`lib/ai/**`, `components/ai/**`, `lib/actions/ai.ts`, `app/api/ai/**`)

No failures with `AI_PROVIDER=mock`: enable switch (`projects.ai_enabled`), *Incubate this idea* (7 `ai_runs` succeeded), accept a proposal (`ai_proposals.state='accepted'`), `/api/ai/runs/<id>` returns 401 for anon and 404 for unknown ids (owner 200 not verified).

### Home (`app/page.tsx`, `app/search/**`, `lib/home/**`, `components/home|directory/**`, feed/sitemap)

| # | Sev | Where / persona | What happens (exact) | Source | Suggested fix |
| --- | --- | --- | --- | --- | --- |
| H1 | M | `/?view=all&page=999` (any `page` beyond the last), all personas | `GET /projects?select=id,slug,title,summary,status,upvote_count,featured,help_needed,thread_count,open_needs_count,project_tags(tags(slug,label))&order=featured.desc,updated_at.desc&offset=19960&limit=20` -> **416 `PGRST103` "Requested range not satisfiable", "An offset of 19960 was requested, but there are only 38 rows."** The page renders 200 with an empty directory (error ignored: `const { data, count } = ...`). | `components/home/directory-view.tsx:75-76,147` | If `error?.code === 'PGRST103'` (or `from >= total`) redirect to the last page (`redirect(directoryHref(state, { page: totalPages }))`), and/or clamp `currentPage` using the `count` from a head query first. |
| H2 | L | `/projects/new` (every signed-in persona) | The live-preview card is a `ProjectCard` with `slug: ''`, so it renders `<a href="/projects">Your idea title</a>`. `/projects` is not a route; Next prefetches `GET /projects?_rsc=...` -> 404 on every load, and in the browser that prefetch never completes so `networkidle` is never reached (the crawl timed out at 60 s; harness now caps the idle wait). | `components/project-form.tsx:277-289` (`slug: ''`), `components/project-card.tsx:87` | Render the preview as a non-link (`<div>`/`href={undefined}`), or pass `prefetch={false}`. The empty-state in `app/me/invitations/page.tsx:71` also links to the non-route `/projects`: point it at `/`. |

### DB (`supabase/**`)

No findings: stub + 15 migrations + seed apply cleanly on PG16; PostgREST schema cache loads (51 relations, 48 relationships, 87 functions); RPC grants behave as designed (`anon` cannot call `match_people_for_need`, `project_webhook_internal` is service-role only, `admin_user_contacts` is staff-only); RLS probes clean. Auto-promotion works: the 3rd upvote on `open-bus-times` moved `idea` -> `needs-repo` and the un-upvote decremented.

### Cross-cutting

| # | Sev | Finding | Source | Suggested fix |
| --- | --- | --- | --- | --- |
| C1 | M | **Soft 404s.** `notFound()` pages return HTTP 200 (with `<meta name="robots" content="noindex">`) for unknown projects, hidden projects, unknown profiles and unknown/mismatched threads; only truly unrouted paths (`/this-does-not-exist`, `/projects`, `/u`, `/admin/nope`) return 404. Cause: a root-level `app/loading.tsx` makes Next stream the shell before the page runs, so the status line is already sent when `notFound()` throws. Matters for Cloudflare cache rules, link checkers and SEO (the `noindex` meta mitigates indexing). | `app/loading.tsx` (root), `notFound()` call sites listed in P2/F2 | Drop the root `loading.tsx` (keep route-specific ones under segments that never call `notFound()`), or resolve existence in `generateMetadata`/layout before streaming. |

## Resolved (E2E fixer pass, instance 4, production build)

Every item below was re-verified with the harness against a fresh DB + a fresh `next build`/`next start`.

| # | Finding | Fix | Proof |
| --- | --- | --- | --- |
| P1 | Wizard step 2 "Next" submitted the form | `components/people/onboarding-wizard.tsx`: distinct `key`s on the Next / Finish buttons so React remounts instead of mutating the node | `onboarding-wizard` scenario now walks all 3 steps, fills headline + handle, submits and lands on `/?welcome=1`; DB: `onboarding_completed_at` set, `handle=e2e-newbie`, headline saved, 1 `member_skills` row |
| F1 | Muted user got the composer and a generic error | `lib/forum/standing.ts` (`getActiveRestriction` reads the caller's own `user_sanctions` row, allowed by the 0005 RLS policy); `ReplyComposer` / `NewThreadForm` render "Your account is muted until <date>" instead of the form (thread view, nested reply composer, `t/new`); `friendlyError` maps `participation_restricted` | `muted-user-cannot-post` passes: no textarea on thread or `t/new`, notice visible, 0 posts stored |
| H1 | `?page=999` -> 416 PGRST103 + empty directory | `components/home/directory-view.tsx`: for page > 1 a one-row probe learns the total; out-of-range pages `redirect()` (307) to the last page (error path kept as a safety net). `/search` (RPC offset, capped) and `/people`, `/needs` (cursors) have no range pattern | `curl /?view=all&page=999` -> 307 `/?view=all&page=2`; crawl: no 416 in the gateway log |
| H2 | Links to non-route `/projects` | `ProjectCard` renders a plain `<span>` when `slug` is empty (idea-form preview); `app/me/invitations/page.tsx` -> `/?view=all` | crawl of `/projects/new`: no `GET /projects?_rsc` 404 |
| P4 | 401/403 from `match_people_for_need` on `/people?need=` | `app/people/page.tsx`: only calls the RPC when signed in and `can_manage_project` (the friendly notice is unchanged) | crawl: no 401/403 shapes in the gateway log. `lib/actions/needs.ts:findPeopleForNeed` already requires a signed-in user and is only reachable from the manager UI, left as is |
| P3 | Logout CSRF compared Origin with `nextUrl.origin` | `lib/security/origin.ts` `isSameOriginRequest`: Origin host must equal `x-forwarded-host`, `Host`, the request origin host or the `NEXT_PUBLIC_SITE_URL` host; missing Origin still needs `Sec-Fetch-Site` same-origin/none (fail closed); foreign / `null` / malformed / suffix-spoofed origins are rejected. Mostly a harness/proxy artefact, but now robust for custom domains and proxies | `tests/security-origin.test.ts` (4 tests); `logout` scenario passes using a real 127.0.0.1 Origin |
| P5 | Docs said SMTP console is the default | `README.md`, `.env.example`, `docs/DEPLOY_CLOUDFLARE.md`: production needs `SMTP_MODE=resend` + `RESEND_API_KEY` + `EMAIL_FROM` (`wrangler.jsonc` already sets `resend`) | text only |
| C1 | Soft 404s (HTTP 200) | Next streams the shell before the page runs whenever a `loading.tsx` (or `<Suspense>`) is above it, and a layout inside that boundary is too late (docs: file-conventions/loading.md "Status codes"). Removed the root `app/loading.tsx` and the `loading.tsx` of `projects/[slug]` and `projects/[slug]/t/[threadId]` (detail routes, which call `notFound()`); skeleton moved to `components/ui/route-skeleton.tsx` and re-added as per-segment `loading.tsx` on the list pages `/people`, `/search`, `/help-wanted` (`/needs` already had its own); `/` keeps its skeleton through a `<Suspense>` around the landing/for-you branch only (the directory branch must be able to 307). `/me`, `/settings`, `/admin/*`, `/projects/new` have no skeleton so their redirects and 404s keep real status codes | prod build: `/projects/nope`, `/u/nobodyx`, `/projects/nope/t/<uuid>` -> **404**; anon `/admin*` -> 307 `/login`; member (non-staff) `/admin`, `/admin/flags`, `/admin/tags`, `/admin/users` -> **404**; moderator `/admin/tags` -> 404, `/admin/flags` -> 200 |

Trade-off: idea and thread detail pages now have no route-level skeleton (client navigations wait for the server render); everything else keeps one.

Harness changes (scenarios were stale against the redesigned UI, not app bugs): `onboarding-wizard` (skill chip selector, new "Finish and see my ideas" label, asserts step 3 + `welcome=1`), `reply-professional-lens` (lens picker is a radio-chip group), `add-and-move-task` (task actions are a `<details>` menu), `admin-flag-queue-hide` (confirmation dialog), `muted-user-cannot-post` (asserts the notice, uses an unlocked thread), `rls-probe.mjs` (`ai_outputs` are public by design for opted-in ideas; the probe now checks only that no row belongs to a non-opted-in/hidden idea).

Final runs: 35/35 action scenarios pass; `lint-queries.mjs` 0 errors (36 info lines = RPCs anon cannot execute, expected); `rls-probe.mjs` 0 leaks / 53 probes; `crawl.mjs 4 --quick --no-actions` 1281 page loads (7 personas x 183 routes), 0 flagged (no 4xx/5xx PostgREST responses, error boundaries or console errors); `npx tsc --noEmit`, `npm run lint` (0 errors), `npm test` (28 files, 471+ tests) green.

## What the crawl proved works (so nobody re-checks it)

* Every page-level route above for 7 personas returns without an error boundary: `/`, `/?view=all` with every `sort` (new/top/active/bogus), every `status` (idea/needs-repo/active/paused/sponsored/shipped/archived/bogus), `help`, `tag`, `q`, `page`; `/people` with every lens, avail, topic, skill, need; `/needs` permutations; `/search` with 8 query shapes x 6 `kind`s (incl. `%`, quotes, 200-char input); all 39 project pages, 7 tabs on 9 representative projects (archived, hidden, shipped, sponsored, paused, idea, active), every thread (as admin/member; sample for others), post permalinks, `t/new` per type; admin pages for admin, moderator (flags/hidden/log/sanctions) and non-staff access to `/admin*` (member: HTTP 200 but the body is the not-found page, verified by body text for 9 admin routes; moderator gets not-found body on `/admin/tags`, `/admin/skills`, `/admin/verification`, admin-only; same soft-404 mechanism as C1, so the HTTP status is 200, not 404); `/me`, `/settings`, `/welcome*`.
* API/meta routes: `/api/health`, `/feed.xml` (ideas, threads, `idea=<slug>`, bogus), `/sitemap.xml`, `/robots.txt`, `/opengraph-image`, `/projects/<slug>/opengraph-image` (incl. unknown slug), `/api/ai/runs/*`, `/auth/callback` (bad code / bad token_hash redirect to `/login?error=`), `/api/auth/email` + `/api/auth/logout` (405 on GET).
* Actions verified in DB: upvote + auto-promote + un-upvote; anon upvote -> `/login`; create thread; expert-wanted thread with legal lens; professional-lens reply with disclaimer checkbox (and nested general reply); react; flag a post; accept/unmark answer; pin/lock/resolve; offer + manager accept (+notification); add need; add/move task; post update; follow project/thread, bookmark thread; endorse; maintainer status change (`active` -> `sponsored`); admin restore hidden; moderator hide-and-close (writes `moderation_log`); AI enable/incubate/accept; create project; notifications mark-all-read; profile save; search typing; logout.
* Content freshness after mutations: thread/update/need created earlier in the run are visible on the project page, updates tab and `/needs` for an anonymous visitor (no stale cache).

## Caveats

* The fake GoTrue emulates `/user`, refresh-token grant, `admin/users`, `admin/generate_link`, `/verify`, `/logout`, `/settings`; JWKS is 404 so supabase-js `getClaims()` falls back to `getUser()` (verified to work, HS256 tokens carry no `kid`). Not emulated: passwords, OAuth/PKCE `code` exchange (GitHub button), OTP expiry/single-use, refresh-token rotation, MFA, rate limits, email delivery, Realtime, Storage.
* Runs on Node (`next start`), not workerd/OpenNext; Cloudflare-specific runtime behaviour (KV/R2 bindings, `getCloudflareContext`, the cron `worker.ts` scheduled handlers) is not exercised. The sandbox's HTTP proxy env must bypass loopback (`NO_PROXY=127.0.0.1,localhost`).
* Other agents edited the repo during the run; run A (full) predates the design-system commit, run B (quick, 4 personas, 188 routes each) and the action scenarios ran on the latest tree. `/projects/new` idle timeouts in run B were the H2 prefetch, not a hang in the app.
* Mutating scenarios change data: reset with `./stack-down.sh N; ./db-up.sh N; ./stack-up.sh N` before re-running.
