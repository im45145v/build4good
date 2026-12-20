# Security

## Threat model

Assets: user accounts and sessions, project content, admin/moderation powers, the service-role key.
Adversaries: anonymous abusers (spam, scraping, enumeration), authenticated bad actors (vote manipulation, content abuse, privilege escalation), and phishers abusing the email flow.

## Controls

**Database (primary boundary).** All tables have Row Level Security (enforced by `tests/migrations-rls.test.ts`). Reads are public except hidden content; writes require `auth.uid()` ownership; admin-only operations check `users.is_admin`; upvotes are unique per user per project; lifecycle transitions are validated in app code (`lib/lifecycle.ts`) and by the database lifecycle functions. The anon key is public by design and only as powerful as RLS allows.

**Sessions.** `proxy.ts` refreshes the Supabase session on every request and redirects unauthenticated users away from non-public paths. Server code calls `getUser()` (verified with Auth) rather than trusting cookies.

**Open redirects.** `lib/safe-next.ts` accepts only same-origin relative paths and rejects `//host`, backslashes, encoded variants, control characters and absolute URLs. The auth callback redirects to `origin + safeNext(next)`.

**Magic links.** `/api/auth/email` and the login form share `lib/magic-link-guard.ts`: email format and 254-char cap, honeypot field (`website`), 5 requests per 10 minutes per IP and per email (429 with `Retry-After`), and a uniform response that never reveals whether an account exists. Link HTML is escaped in the email. The service-role key is used only in `lib/send-magic-link.ts` (server-side).

**Logout** is POST-only with a same-origin check.

**Headers.** `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, and a CSP limited to `base-uri`, `object-src`, `frame-ancestors`. A strict `script-src` is intentionally omitted: it needs per-request nonces for Next's inline scripts and the theme script, which forces dynamic rendering everywhere.

**User content.** Markdown-lite is parsed to an AST and rendered as React elements: no raw HTML, only http(s) links.

**Health endpoint** returns only up/down plus version/commit; errors are not echoed.

## Abuse controls added in migration 0015

See `docs/security/FIXES.md`: trust level 1 needs real posts; auto-hold needs 4 qualified reporters; consent-based team/role invitations;
database-level Discord webhook validation; standing checks in `can_manage_project()`; upvote, AI-run and credit farming limits; magic links are
only printed with `NODE_ENV !== 'production'` and `SMTP_MODE=console`.

## Known limitations

- The in-memory rate limiter is per instance and resets on cold start (serverless). On Workers, bind the `RATE_LIMIT` KV namespace (required in production); without it a stricter per-isolate cap applies. Use Upstash Redis / Vercel KV or a DB-backed counter for real enforcement. Only the magic-link flow is rate limited at the app layer; other writes rely on RLS and database constraints.
- `x-forwarded-for` is trusted as sent by the platform (Vercel sets it); behind other proxies configure the hop count.
- No CAPTCHA; the honeypot stops only naive bots.
- No strict script-src CSP (see above).
- Discord webhook URLs live in `projects.discord_webhook_url`, which is not selectable by clients (column privileges); they are read and written only through security-definer RPCs. Treat them as secrets.
- Email enumeration is mitigated in responses but not timing-perfect.

## Reporting

Open a private security advisory on the GitHub repository rather than a public issue.
