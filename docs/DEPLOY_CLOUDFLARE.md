# Deploying build4good to Cloudflare Workers

Stack: Next.js 16 (App Router) on Workers via `@opennextjs/cloudflare` (OpenNext), Supabase (Postgres + Auth + RLS), Resend for email.

Important: the adapter requires Next `>=16.5.2` (we are on 16.5.x). `proxy.ts` runs as a **Node.js middleware**, which OpenNext marks *experimental*. The build works and behavior is unchanged (session refresh + /me, /admin gate). Smoke-test login and protected routes after each upgrade.

## 1. Supabase
1. Create a project at supabase.com.
2. `supabase link --project-ref <ref> && supabase db push` (do NOT push `seed.sql`).
3. Auth > URL Configuration: Site URL `https://your-domain`; Redirect URLs: `https://your-domain/auth/callback` (and `https://*.workers.dev/auth/callback` for previews if wanted).
4. GitHub OAuth app: callback `https://<ref>.supabase.co/auth/v1/callback`; enable GitHub provider in Supabase with client ID/secret.
5. First admin: `update public.users set is_admin = true where email = '...';`

## 2. Resend
Verify your sending domain, create an API key, set `EMAIL_FROM` to an address on that domain.

## 3. Cloudflare setup
```bash
npx wrangler login
# Edit wrangler.jsonc "vars": NEXT_PUBLIC_SITE_URL, NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, EMAIL_FROM
npx wrangler secret put SUPABASE_SERVICE_ROLE_KEY
npx wrangler secret put RESEND_API_KEY
```
`NEXT_PUBLIC_*` values are inlined at **build time**, so also export them (or put them in `.env.production`) wherever you run `npm run deploy`. In CI they come from GitHub repository *variables*.

Optional shared rate limiter (KV):
```bash
npx wrangler kv namespace create RATE_LIMIT
```
Paste the id into the `kv_namespaces` block in `wrangler.jsonc` (uncomment). With the binding present, `rateLimitAsync` uses KV; otherwise it falls back to per-isolate memory. KV is eventually consistent and non-atomic: a speed bump, not a hard guarantee. For hard limits add a Cloudflare WAF rate-limiting rule on `/api/auth/email` and `/login`.

Optional ISR cache (only needed if you add prerendered ISR pages): `npx wrangler r2 bucket create build4good-cache`, uncomment the `r2_buckets` block and the R2 lines in `open-next.config.ts`. Today everything data-driven is dynamic; `/feed.xml` and `/sitemap.xml` are `force-dynamic` with `Cache-Control` headers, so no cache binding is needed.

Then run `npm run cf-typegen` after changing bindings.

## 4. Deploy
```bash
npm run preview   # local Workers runtime (needs .dev.vars from .dev.vars.example + .env.local)
npm run deploy    # build + deploy
```
Custom domain: Workers & Pages > build4good > Settings > Domains & Routes > Add custom domain (DNS must be on Cloudflare), or add a `routes` entry with `custom_domain: true` in `wrangler.jsonc`. Then update Supabase Site URL and `NEXT_PUBLIC_SITE_URL`, and rebuild.

## 5. CI
`.github/workflows/ci.yml` has `deploy-cloudflare` (push to main) and `preview-cloudflare` (same-repo PRs, `opennextjs-cloudflare upload`, a non-promoted version). Both skip silently unless repository secrets `CLOUDFLARE_API_TOKEN` (Workers edit permission) and `CLOUDFLARE_ACCOUNT_ID` exist. Set repo variables `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_SITE_URL`.

## 6. Runtime notes
- Bundle: worker upload is ~2.4 MiB gzip (free limit 3 MiB, paid 10 MiB). Keep an eye on it after adding dependencies; run `npx wrangler deploy --dry-run`.
- `after()` (Discord notices) works on Workers through OpenNext's `waitUntil` integration.
- Security headers come from `next.config.ts` and are applied by the Worker; `public/_headers` only sets immutable caching for `/_next/static/*`.
- `/api/health` checks Supabase connectivity and works on Workers.
- Free plan CPU limit is 10 ms/request; Next SSR may exceed it on busy routes. The Workers Paid plan (about $5/month) is recommended for production.

## 7. Rollback
`npx wrangler versions list` then `npx wrangler rollback <version-id>` (or Dashboard > Deployments > Rollback). Database migrations are not rolled back by this; write forward-fix migrations.

## 8. Why Supabase and not D1
RLS policies, Auth (magic link, GitHub OAuth), triggers and RPCs live in Postgres; D1 (SQLite) would mean rewriting auth, RLS and the lifecycle triggers. We keep Supabase Postgres. If DB latency from Workers becomes an issue, Cloudflare Hyperdrive could pool connections later (mention only; not configured).
