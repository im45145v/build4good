# Seeded accounts (instance DB b4g_N, same ids on every instance)

Log in with `POST http://127.0.0.1:<gateway>/__e2e/login {"email": "..."}` (returns the `sb-127-auth-token` cookie)
or `node scripts/e2e/mint-jwt.mjs <email> --session --instance N`. There are no passwords.

| Persona (crawl.mjs) | Email | Why |
| --- | --- | --- |
| anon | (none) | signed-out visitor |
| member | `asha@build4good.local` | regular member, trust level 1, 2 design skills, not on any team |
| maintainer | `kwame@build4good.local` | proposer + only team member of `accessible-transit-maps` (active, has needs/offers/tasks) |
| admin | `ada@build4good.local` | `users.is_admin = true`; also proposer of ~11 ideas, trust level 2 |
| moderator | `grace@build4good.local` | `users.is_moderator = true`; proposer of ~11 ideas |
| new-user | `newbie@build4good.local` | created on first login (`create:true`); `onboarding_completed_at` is null, no skills |
| muted | `petepromo@build4good.local` | has an active `user_sanctions` row (kind `mute`) |

Other useful people: `casey` (tl0, onboarded, no skills/teams), `jamal` (proposer of `community-fridge-routing`),
`linus`/`ingrid`/`meera`/`rosa` (trust level 2), `omar` (3 skills, no team). Every seeded handle is `<name>@build4good.local`.

Role flags live in `public.users` (`is_admin`, `is_moderator`); project managers are `projects.proposer_id` or
rows in `team_members`/`project_roles` (see `public.can_manage_project`). Mutes are `public.user_sanctions`.

Interesting projects: `forest-greenness-monitor` (4 threads, 3 upvotes), `open-bus-times` (idea with 2 upvotes: the next
upvote auto-promotes it to `needs-repo`), `spammy-crypto-thing` (hidden), `old-radio-archive` / `pollinator-counts`
(archived), `tide-table-api` / `open-pantry-map` / `school-garden-curriculum` (shipped), `grant-writing-copilot` (sponsored).
