# build4good

A non-commercial public-good platform: people post social-impact project ideas and volunteer contributors turn them into living projects. Zero budget by design: Next.js + Supabase (Postgres, Auth) + optional Resend for email.

## Features

**Lifecycle**
- Statuses: `idea -> needs-repo -> active -> sponsored -> shipped`, plus `paused` and `archived` (see the state diagram below).
- Fact sheet (repo, demo, docs, funding links), team roles, and an activity timeline per project.
- Discord webhooks for status changes and activity (fire-and-forget; failures never block users).
- **Auto-promote:** an idea reaching **3 upvotes** moves to `needs-repo`.

**Moderation**
- Flag button on projects and comments; admin flags queue (`/admin/flags`).
- Admins can hide content (`/admin/hidden`); hidden items disappear from public reads via RLS.
- Admin tag management (`/admin/tags`).

**Discovery**
- Search, sorts, tag filters and pagination on the directory.
- Public contributor profiles.
- RSS feed (`/feed.xml`), `sitemap.xml`, `robots.txt`.
- Dynamic Open Graph images for the site and each project.

**Auth and safety**
- GitHub OAuth and email magic links (console output locally, Resend in production).
- Magic-link rate limits (5 per 10 minutes per IP and per email), honeypot, uniform responses.
- Security headers, open-redirect-safe `next` handling, POST-only logout.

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
| `SMTP_MODE` | no | `console` (default) or `resend` |
| `RESEND_API_KEY` | if resend | |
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
