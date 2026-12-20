# Contributing

Thanks for helping! build4good is a non-commercial public-good project.

## Setup

See [docs/LOCAL_DEV.md](docs/LOCAL_DEV.md).

## Workflow

1. Branch from `main`.
2. Keep changes focused; add or update tests in `tests/` for pure logic.
3. Run `npm run lint && npm run typecheck && npm test && npm run build`.
4. Open a PR describing what and why. CI must pass.

## Conventions

- Next.js 16: read the relevant guide in `node_modules/next/dist/docs/` before using framework APIs (`proxy.ts` replaces `middleware.ts`).
- New tables need RLS enabled in the same migration; a test fails otherwise.
- Status changes go through `lib/lifecycle.ts`; update the SQL check and the README diagram if you add statuses.
- Never import the service-role client in client components; never commit secrets.
- Prefer existing components in `components/ui/` and the theme tokens in `app/globals.css`.

## Security issues

Do not open public issues; see [docs/SECURITY.md](docs/SECURITY.md).
