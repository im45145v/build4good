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
# Production must run with SMTP_MODE=resend (the "console" mode is refused outside `next dev`; sign-in emails would silently not be sent).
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
- Bundle (measured 2026-12-20): `wrangler deploy --dry-run` reports 11303 KiB raw / **2687 KiB gzip (2.62 MiB)** against a 3 MiB free / 10 MiB paid limit, so headroom on the free plan is only ~0.38 MiB. Biggest contributors (gzip): `next/og` (the two `opengraph-image.tsx` routes) = resvg.wasm 519 KiB + yoga.wasm 28 KiB + Geist font 58 KiB + @vercel/og JS (~536 KiB raw) is roughly 0.7 MiB, i.e. a quarter of the bundle; `supabase-js` is bundled twice (once per Turbopack chunk group: ssr and non-ssr, 217 KiB raw each); the Next runtime (`app-page-turbo` 755 KiB raw, `app-route-turbo` 194 KiB raw) is the rest. Cheapest big win: replace the dynamic OG images with static PNGs in `public/` (about -0.7 MiB gzip). Re-measure after adding dependencies.
- `after()` and `ctx.waitUntil` were verified in workerd (local): work scheduled with `after()` keeps running (including `fetch`) after the response is sent. Real Workers cap post-response `waitUntil` time (about 30 s), see `docs/ai/SETUP.md` section 6.
- `getCloudflareContext().env` exposes `vars`, secrets and bindings (verified: KV `RATE_LIMIT` rate-limits across requests; `process.env.*` is also populated). With no `AI` binding, `readConfig().ai` is `null` and the AI feature shows "unavailable" (use `AI_PROVIDER=mock` locally).
- `NEXT_PUBLIC_*` are inlined into the server and client bundles at build time (verified: the build-time value wins over `wrangler.jsonc` `vars` for app code). Only `lib/cron.ts` reads `NEXT_PUBLIC_SUPABASE_URL` at runtime (from `vars`), so keep the `vars` value identical to the build value. Server secrets (`SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY`) are read at request time only; with marker values set in `.dev.vars` during the build, 0 occurrences were found in `.next`, `.open-next/assets` or the server bundle.
- `opennextjs-cloudflare build` reads `.dev.vars` (prints "Using secrets defined in .dev.vars") to load env for `next build`; it does not bundle them.
- Security headers come from `next.config.ts` and are applied by the Worker; `public/_headers` only sets immutable caching for `/_next/static/*`.
- `/api/health` checks Supabase connectivity and works on Workers.
- Free plan CPU limit is 10 ms/request; Next SSR may exceed it on busy routes. The Workers Paid plan (about $5/month) is recommended for production.

## 7. Rollback
`npx wrangler versions list` then `npx wrangler rollback <version-id>` (or Dashboard > Deployments > Rollback). Database migrations are not rolled back by this; write forward-fix migrations.

## 8. Why Supabase and not D1
RLS policies, Auth (magic link, GitHub OAuth), triggers and RPCs live in Postgres; D1 (SQLite) would mean rewriting auth, RLS and the lifecycle triggers. We keep Supabase Postgres. If DB latency from Workers becomes an issue, Cloudflare Hyperdrive could pool connections later (mention only; not configured).

## 9. Scheduled jobs (Cron Triggers)
The community layer needs four maintenance jobs. They are service-role-only Postgres functions (granted to `service_role`, revoked from clients), called from a Cloudflare Cron Trigger through Supabase REST (`POST /rest/v1/rpc/<name>`).

| Cron (UTC) | RPC | Purpose |
|---|---|---|
| `*/5 * * * *` | `refresh_hot_threads` | refresh the `hot_threads_mv` ranking |
| `0 * * * *` | `recompute_all_trust_levels`, `expire_needs` | trust ladder; close needs past `expires_at` |
| `15 3 * * *` | `prune_notifications` | delete read notifications older than 60 days |

How it is wired:
- `wrangler.jsonc` has `"main": "worker.ts"` (a custom entry) and `"triggers": { "crons": [...] }`.
- `worker.ts` re-exports the generated OpenNext `fetch` handler (`.open-next/worker.js`) and adds `scheduled(controller, env, ctx)`, which branches on `controller.cron` using `lib/cron.ts` (pure, unit tested in `tests/home-cron.test.ts`). If you enable the OpenNext Durable Object queue / tag cache, also re-export `DOQueueHandler` and `DOShardedTagCache` from `worker.ts` (commented line included).
- The schedules in `wrangler.jsonc` must match `CRON_JOBS` in `lib/cron.ts`; the test checks this.
- Required: `SUPABASE_SERVICE_ROLE_KEY` as a Worker secret (`npx wrangler secret put SUPABASE_SERVICE_ROLE_KEY`) and `NEXT_PUBLIC_SUPABASE_URL` in `vars`. Without the key the job logs `missing Supabase URL or service role key` and does nothing.
- Failures are logged (`wrangler tail`, or Workers Logs since observability is on) and never throw, so one failing job does not block the others in the same run.

Test locally:
```bash
npx opennextjs-cloudflare build
npx wrangler dev --test-scheduled           # then: curl "http://localhost:8787/__scheduled?cron=*/5+*+*+*+*"
npx wrangler deploy --dry-run               # verifies the custom entry still bundles
```
Verified locally in workerd (wrangler 4.176, `wrangler dev --local --test-scheduled`, against a fake Supabase REST server): each cron string calls exactly its RPCs (`POST /rest/v1/rpc/<name>`, body `{}`, `apikey` and `Authorization: Bearer <service role key>`), logs `[cron <expr>] <rpc> ok`, a 500 response logs `failed (500) boom` and the next RPC still runs, an unreachable Supabase logs `failed (0) Network connection lost.`, and an unregistered cron string logs a warning and calls nothing. Not verified: a real Cloudflare Cron Trigger firing in production, and the missing-key path in workerd (covered by `tests/home-cron.test.ts`).

Free plan note: Cron Triggers are available on the free plan, but five-minute runs count towards the daily request budget; the paid plan is recommended anyway (see section 6).

## 10. Local verification recipe (verified 2026-12-20)
```bash
# .dev.vars (gitignored): NEXT_PUBLIC_* + SUPABASE_SERVICE_ROLE_KEY=... + SMTP_MODE=console
#   (console only works for local `next dev`; any production build/Worker needs SMTP_MODE=resend + RESEND_API_KEY, otherwise no email is sent)
# .env.production for the build: NEXT_PUBLIC_SITE_URL / SUPABASE_URL / ANON_KEY
npm run cf:build
npx wrangler dev --local --test-scheduled      # workerd on http://localhost:8787
curl -i localhost:8787/api/health
curl "localhost:8787/__scheduled?cron=*/5+*+*+*+*"
```
Smoke results against an empty fake Supabase: `/ /about /login /needs /people /search?q=x /feed.xml /sitemap.xml /robots.txt /opengraph-image /api/health` return 200 with the security headers from `next.config.ts` (CSP, X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy); `/me` and `/admin` redirect 307 to `/login?next=...` (Node `proxy.ts` runs in workerd); `/_next/static/*` gets the immutable `Cache-Control` from `public/_headers`; no "No such module" or unsupported-API errors. Notes: `rsync` is not required, but Turbopack refuses a symlinked `node_modules`, so build in a real checkout. Not verified: the `AI` binding (needs a Cloudflare account; remote-only), real Supabase auth flows, deployed (non-local) behaviour and CPU limits.
