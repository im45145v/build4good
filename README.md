build4good is a non-commercial public-good project — a zero-budget platform where people post social-impact project ideas and volunteer contributors turn them into living projects.

It runs fully locally: Supabase (Postgres + Auth) in Docker, GitHub OAuth, and email magic links. No cloud accounts are required except GitHub.

## What works today

- **Directory** (`/`) — public read, featured ideas first, then most recent activity, tag filter, 20 per page.
- **Post an idea** (`/projects/new`) — auth-gated; live preview, summary ≤ 500 chars, up to 5 curated tags (request a new one), help-needed chips, optional repo URL and Discord request.
- **Idea page** (`/projects/[slug]`) — public read, upvote toggle with `N/3 upvotes to open a repo`, comments and suggestions, flag button.
- **Admin** (`/admin/tags`) — pending tag requests, approve/reject (admins only).
- **Auth** — GitHub OAuth and email magic links; sessions refresh in middleware.

Out of scope for now: status transitions, fact-sheet editing, Discord/GitHub integrations, and moderation hiding.

## Quick start

```bash
cp .env.example .env          # fill in the keys printed by `supabase start`
supabase start
supabase db reset             # applies migrations + demo seed
npm run dev
# open http://localhost:3000
```

## Env vars

`.env` (used by the Next.js app):

```
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
NEXT_PUBLIC_SUPABASE_ANON_KEY=<from supabase start output>
SUPABASE_SERVICE_ROLE_KEY=<from supabase start output>
SMTP_MODE=console
RESEND_API_KEY=
EMAIL_FROM=build4good <noreply@localhost>
NEXT_PUBLIC_SITE_URL=http://localhost:3000
```

`supabase/.env` (read by the Supabase CLI for `supabase/config.toml`):

```
SUPABASE_AUTH_GITHUB_CLIENT_ID=
SUPABASE_AUTH_GITHUB_SECRET=
```

## Demo data

`supabase db reset` runs `supabase/migrations/*` and `supabase/seed.sql`, which loads the 15 curated tags, two featured projects (Forest Greenness Monitor, Street Dog Feeding) with tags, comments (including suggestions) and upvotes, plus three demo users. The seeded `ada@build4good.local` account is an admin so `/admin/tags` is explorable locally.

To promote your own account to admin, run this against the local database:

```sql
update public.users set is_admin = true where email = 'you@example.com';
```

## GitHub OAuth

Create an OAuth app at https://github.com/settings/developers:

- Homepage URL: `http://localhost:3000`
- Authorization callback URL: `http://127.0.0.1:54321/auth/v1/callback`

Then copy the Client ID and Secret into `supabase/.env` (see `supabase/.env.example`) and restart `supabase start`. The callback points at the local Supabase Auth service, which then hands the session back to `http://localhost:3000/auth/callback`.

## SMTP mode

- `console` (dev, default): the magic link is printed to the terminal that runs `npm run dev` — no external service needed.
- `resend` (prod): the magic link is emailed via Resend; requires `RESEND_API_KEY`.

## Security model

Every table has Row Level Security. Reads are public; writes require a session, and writes to a user's own rows are checked against `auth.uid()`. Only admins can manage tags or triage tag requests. Upvotes are unique per user per project at the database level.

## License

MIT. build4good is a non-commercial public-good project.