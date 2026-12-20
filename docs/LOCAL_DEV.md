# Local development

1. `supabase start`
2. `supabase db reset` (applies migrations + demo seed)
3. `npm run dev`
4. Open http://localhost:3000

GitHub OAuth: create an OAuth app (https://github.com/settings/developers) with callback `http://127.0.0.1:54321/auth/v1/callback`, then put its Client ID and Secret in `supabase/.env` and restart `supabase start`.

Postgres access: `docker exec -it supabase_db_build4good psql -U postgres -d postgres`.
Promote an admin: `update public.users set is_admin = true where email = 'you@example.com';`.
The seeded admin account is `ada@build4good.local`.

Set `SMTP_MODE=console` (default) to print magic links to the terminal.
Set `SMTP_MODE=resend` to send via Resend (requires `RESEND_API_KEY`).