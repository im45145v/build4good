# build4good

A non-commercial public-good platform and **a workshop for ideas that help people**. Someone posts an idea; people with different skills (law, architecture, design, health, translation, code and more) weigh in from their own angle, a team forms around small specific needs, and they build and ship it together. Next.js 16 + Supabase (Postgres, Auth, RLS), deployed to Cloudflare Workers with `@opennextjs/cloudflare`; optional Resend for email.

New here? Read [docs/ECOSYSTEM.md](docs/ECOSYSTEM.md) for how the community works.

## Features

**Home and discovery**
- `/` is a landing page for visitors (how it works, live Impact Pulse, lenses that have joined, featured ideas, open needs, hot threads) and a personalised "For you" feed once signed in: a "Your first 10 minutes" card with three matched actions, ideas ranked by match, hot threads and updates from ideas you follow.
- The full directory (search, status filter, sorts, tags, "needs a hand", pagination) lives at `/?view=all`.
- Unified search at `/search` across ideas, threads, replies, needs and people, grouped by type with highlighted snippets (Postgres full-text search; hidden content is never returned).
- RSS: `/feed.xml` (ideas), `/feed.xml?type=threads`, `/feed.xml?idea=<slug>`; `sitemap.xml` includes ideas and public threads; `robots.txt`; JSON-LD (Organization, WebSite + SearchAction); dynamic Open Graph images.

**Forum for ideas**
- Typed threads per idea (discussion, question, critique request, expert wanted, resource, update, retro), one-level replies, accepted answers, pinned decisions.
- **Lenses:** every reply can speak "as" a discipline (16 of them). Professional lenses automatically stamp a versioned "peer input, not professional advice" disclaimer.
- Helpful / insightful / needs-evidence / thanks reactions (no downvotes), mentions, follows, bookmarks, notifications.

**From talk to team**
- Needs board with sizes and lenses, "I can help" offers, accept/decline, team roster by lens.
- Milestones, tasks, project updates and a contribution ledger that credits non-code work.
- Skills profiles with availability, matching ("Ideas that need you", "People this idea needs"), endorsements by lens, self-declared and verified attestations.

**Lifecycle**
- Statuses: `idea -> needs-repo -> active -> sponsored -> shipped`, plus `paused` and `archived`.
- Fact sheet (repo, demo, docs, funding links), team roles, activity timeline, Discord webhooks.
- **Auto-promote:** an idea reaching **3 upvotes** moves to `needs-repo`.

**Trust and safety**
- Trust ladder (New, Member, Trusted, Steward) scaling rate limits; spam heuristics hold risky posts for review.
- Report categories, moderator queue, sanctions (mute with expiry), full moderation log; admins can hide content.
- Emails are never exposed to clients; people can opt out of discovery; GitHub OAuth and email magic links with rate limits; security headers, open-redirect-safe `next`, POST-only logout.

**Ops**
- Cloudflare Workers deployment with Cron Triggers (hot threads every 5 minutes, trust levels and need expiry hourly, notification pruning daily). See [docs/DEPLOY_CLOUDFLARE.md](docs/DEPLOY_CLOUDFLARE.md).
- `supabase db reset` loads a living demo community: about 29 people across all 16 lenses, 39 ideas, 57 threads, needs, offers, teams, milestones, endorsements and notifications.

## Quick start

```bash
cp .env.example .env     # fill in the keys printed by `supabase start`
supabase start
supabase db reset        # migrations + demo seed
npm install
npm run dev              # http://localhost:3000
```

More detail in [docs/LOCAL_DEV.md](docs/LOCAL_DEV.md).

## Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | Dev server |
| `npm run build` / `npm start` | Production build / serve |
| `npm run lint` | ESLint |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Vitest unit tests |

## Environment variables

| Var | Required | Notes |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | yes | Supabase API URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | yes | Public anon key (RLS protects data) |
| `SUPABASE_SERVICE_ROLE_KEY` | yes | Server only; bypasses RLS. Never prefix with `NEXT_PUBLIC_` |
| `NEXT_PUBLIC_SITE_URL` | prod | Public origin, no trailing slash. Used in emails and OAuth redirects |
| `SMTP_MODE` | yes | `resend` (required in production: `NODE_ENV=production` refuses `console` and sends no email) or `console` (local `next dev` only: prints magic links to the terminal) |
| `RESEND_API_KEY` | if resend | Production needs `SMTP_MODE=resend` + this key |
| `EMAIL_FROM` | if resend | Verified sender, e.g. `build4good <hello@yourdomain>` |
| `VERCEL_GIT_COMMIT_SHA` / `GIT_COMMIT_SHA` | no | Shown by `/api/health` |

`supabase/.env` holds `SUPABASE_AUTH_GITHUB_CLIENT_ID` / `SUPABASE_AUTH_GITHUB_SECRET` for the local CLI.

## Architecture

```mermaid
flowchart LR
  B[Browser] --> P["proxy.ts<br/>refresh Supabase session,<br/>gate non-public paths"]
  P --> R["React Server Components<br/>(read via anon key + user cookie)"]
  R --> A["Server Actions<br/>(validate, authorize)"]
  A --> RPC["Supabase RPC / queries"]
  RPC --> DB[("Postgres<br/>RLS + triggers")]
  R --> DB
  A -. "service role only for<br/>magic-link generation" .-> AUTH[Supabase Auth Admin]
  A --> D[Discord webhooks]
```

Reads happen in Server Components with the caller's session, so RLS decides what is visible. Mutations go through Server Actions, which validate input and call RPCs or tables guarded by RLS. The service-role key is used only server-side for magic-link generation.

### Project lifecycle

Generated from `ALLOWED_TRANSITIONS` in `lib/lifecycle.ts` (a unit test keeps it in sync with the SQL status check).

```mermaid
stateDiagram-v2
  idea --> needs_repo: needs-repo
  idea --> paused
  idea --> archived
  needs_repo --> idea
  needs_repo --> active
  needs_repo --> paused
  needs_repo --> archived
  active --> sponsored
  active --> shipped
  active --> paused
  active --> archived
  sponsored --> active
  sponsored --> shipped
  sponsored --> paused
  sponsored --> archived
  shipped --> active
  shipped --> paused
  shipped --> archived
  paused --> idea
  paused --> needs_repo
  paused --> active
  paused --> sponsored
  paused --> archived
  archived --> [*]
```

## Security model

Summary: every table has RLS; reads are public except hidden content; writes need a session and are checked against `auth.uid()`; admin actions check `is_admin`. Full threat model and limitations: [docs/SECURITY.md](docs/SECURITY.md).

## Testing and CI

`npm test` runs unit tests in `tests/` covering the lifecycle matrix, slugify, `safeNext` open-redirect fuzzing, rate limiting, Discord webhook behavior, constants/SQL consistency, an RLS-coverage guard over `supabase/migrations/*.sql`, and the markdown-lite parser. GitHub Actions (`.github/workflows/ci.yml`) runs lint, typecheck, tests and build on Node 22; a manual `workflow_dispatch` job boots the Supabase stack. Dependabot updates npm and Actions weekly.

## Deployment on Cloudflare Workers

The app deploys to Cloudflare Workers via `@opennextjs/cloudflare`. Full guide: [docs/DEPLOY_CLOUDFLARE.md](docs/DEPLOY_CLOUDFLARE.md). Quick start: `npm run preview` (local Workers runtime), `npm run deploy` (needs `wrangler login`). Secrets: `SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY`; `NEXT_PUBLIC_*` must exist at build time. Optional `RATE_LIMIT` KV binding enables a shared rate limiter.

## Deployment (Vercel + hosted Supabase + Resend)

1. Create a Supabase project; link and push migrations: `supabase link --project-ref <ref> && supabase db push`. (Do not push `seed.sql` demo data to production.)
2. Create a GitHub OAuth app. Callback URL: `https://<project-ref>.supabase.co/auth/v1/callback`. Enable the GitHub provider in Supabase Auth and paste the client ID/secret.
3. Supabase Auth, URL configuration: Site URL `https://your-domain`; add Redirect URL `https://your-domain/auth/callback` (and your Vercel preview pattern if needed).
4. Create a Resend API key and verify your sending domain.
5. Import the repo into Vercel and set the env vars above (`SMTP_MODE=resend`, `NEXT_PUBLIC_SITE_URL=https://your-domain`).
6. Promote your first admin in the SQL editor: `update public.users set is_admin = true where email = '...';`

Note: the in-memory rate limiter is per serverless instance; see SECURITY.md for the upgrade path.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

MIT.
