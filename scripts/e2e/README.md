# e2e harness (no Docker)

Runs the real Next.js app against a real Postgres 16 + real PostgREST 12 (the same major as Supabase), seeds it with
`supabase/migrations/*.sql` + `supabase/seed.sql`, crawls every route as several personas with Playwright and drives the
main server actions through the UI. supabase-js returns `{error}` instead of throwing, so the key signal is the
**gateway log**: every non-2xx PostgREST response (plus the app's own stderr) is recorded per page/action.

Everything is per-instance `N` (0..9): database `b4g_N`, PostgREST `3100+10N`, gateway `3101+10N`, app `3102+10N`.
Scratch (binaries, pids, logs, app copies) lives in `$E2E_HOME` (default `/tmp/claude-0/s/<session>/scratchpad/e2e`,
see `common.sh`). Nothing outside `scripts/e2e/` is touched; the app is rsync-style copied into `$E2E_HOME/app-N`.

## Quick start

```bash
cd scripts/e2e
export NO_PROXY=127.0.0.1,localhost        # the sandbox has an HTTP proxy env; keep loopback direct
./db-up.sh 2                               # drop+create b4g_2, stub + migrations + seed (ON_ERROR_STOP)
./stack-up.sh 2                            # PostgREST :3120 + gateway :3121
./app-up.sh 2                              # copy repo -> $E2E_HOME/app-2, next build, next start :3122
node crawl.mjs 2                           # every route x every persona, then actions.mjs  (~25 min)
node crawl.mjs 2 --quick --personas anon,admin --no-actions     # fast smoke
node crawl.mjs 2 --only-actions            # just the server-action scenarios
node actions.mjs 2 --only upvote-autopromote,create-thread
node lint-queries.mjs 2                    # static: rpc names/args/grants + every select() literal vs the live schema
```

Re-run after fixing code: `./app-up.sh 2` (re-copies the repo and rebuilds) or `./app-dev.sh 2` for `next dev`.
Reset data: `./stack-down.sh 2; ./db-up.sh 2; ./stack-up.sh 2` (the scenarios mutate data, so reset between runs).
Stop everything: `./app-down.sh N; ./stack-down.sh N`.

## Files

| File | Purpose |
| --- | --- |
| `common.sh` | ports, paths, shared dev JWT secret |
| `stub.sql` | Supabase stand-in: roles (+`authenticator`), `auth.users`, `auth.uid()/role()/jwt()` reading `request.jwt.claims`, `extensions` schema + pg_trgm, default privileges |
| `db-up.sh N` | create `b4g_N`, apply stub, all migrations, seed (stops at the first SQL error) |
| `stack-up.sh / stack-down.sh N` | PostgREST + `gateway.mjs` (pid files in `$E2E_HOME/pids`) |
| `gateway.mjs` | proxies `/rest/v1/*` to PostgREST and logs every non-2xx as JSON lines (`logs/gateway-N.jsonl`); fake GoTrue (`/auth/v1/user`, `token?grant_type=refresh_token`, `admin/users`, `admin/generate_link`, `verify`, `settings`, `logout`, `.well-known/jwks.json` = 404); `POST /__e2e/login {email, create?}` returns the `sb-127-auth-token` cookie(s) |
| `jwt.mjs`, `mint-jwt.mjs` | HS256 helpers (`node:crypto`), cookie builder in the exact `@supabase/ssr` format (`base64-` + base64url(JSON), chunked at 3180) |
| `app-sync.sh / app-up.sh / app-dev.sh / app-down.sh` | per-instance app copy (hard-linked `node_modules`: Turbopack rejects a symlink out of the root), `.env.local`, build/start |
| `harness.mjs` | shared helpers (personas, db helper, log offsets) |
| `crawl.mjs` | route inventory from the DB + `find app -name page.tsx`; per page: status, error-boundary text, console/page errors, failed requests, empty-state anomalies, gateway + app-log lines produced by that page. Output `logs/crawl-N.json` |
| `actions.mjs` | ~30 server-action scenarios driven through the UI, each verified in the DB. Output `logs/actions-N.json` |
| `lint-queries.mjs` | static check of every `.rpc()` and `.select('...')` literal against the live schema |
| `users.md` | seeded accounts / personas |
| `REPORT.md` | findings of the last full run |

## Reading results

* `logs/gateway-N.jsonl` - one line per non-2xx PostgREST response: `{method,url,status,role,sub,body:{code,message,hint,details},reqBody}`.
  `tail -f` it while clicking around in a browser (`http://127.0.0.1:<app port>`; log in by opening
  `curl -XPOST :<gw>/__e2e/login -d '{"email":"ada@build4good.local"}'` and setting the cookie it returns).
* `logs/app-N.log` - Next stderr (server-action `console.error`s, React render errors).
* `crawl-N.json` entries with `bad: true` are the flagged page loads.

## Caveats (what the fake GoTrue is not)

* Tokens are HS256 with a dev secret (real Supabase now signs with asymmetric keys + JWKS; `getClaims()` falls back to `getUser()` here).
* No passwords, OAuth, PKCE `code` exchange, OTP expiry/single-use, rate limits, MFA, email sending (`SMTP_MODE=console`).
* `generate_link`/`verify` use a stateless base64 token; `/token` only does `refresh_token` (refresh tokens never rotate or expire).
* No Realtime, Storage, Edge Functions, or Cloudflare runtime (`next start` on Node, not workerd/OpenNext).
* `request.jwt.claim.sub` GUC style is not used by PostgREST 12, only `request.jwt.claims`; `stub.sql` handles both like Supabase does.
