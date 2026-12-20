# Local development

## Prerequisites

Node 22, Docker, and the [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started).

## Setup

1. `cp .env.example .env`
2. `supabase start` and copy the printed anon and service-role keys into `.env`
3. `supabase db reset` (applies `supabase/migrations/*` plus `seed.sql`)
4. `npm install && npm run dev`
5. Open http://localhost:3000

## GitHub OAuth (optional locally)

Create an OAuth app at https://github.com/settings/developers:

- Homepage URL: `http://localhost:3000`
- Callback URL: `http://127.0.0.1:54321/auth/v1/callback`

Put the Client ID and Secret in `supabase/.env` (see `supabase/.env.example`) and restart `supabase start`.

## Email

- `SMTP_MODE=console` (default): magic links are printed in the terminal running `npm run dev`.
- `SMTP_MODE=resend`: sends via Resend (`RESEND_API_KEY`, `EMAIL_FROM`).

Magic links are rate limited (5 / 10 min per IP and per email). Restart the dev server to clear the in-memory counters.

## Database

- psql: `docker exec -it supabase_db_build4good psql -U postgres -d postgres`
- Promote an admin: `update public.users set is_admin = true where email = 'you@example.com';`
- Seeded admin: `ada@build4good.local`
- Add a migration: `supabase migration new <name>`. Every new table must `enable row level security` (a test enforces this).

## Checks before pushing

```bash
npm run lint && npm run typecheck && npm test && npm run build
```

## Troubleshooting

- Redirected to `/login?error=...`: the auth callback failed (expired link, cancelled OAuth). Request a new link.
- Wrong redirect host after login: check `NEXT_PUBLIC_SITE_URL`; when unset the request origin is used.
- `/api/health` returns 503: Supabase is not reachable or migrations were not applied.
