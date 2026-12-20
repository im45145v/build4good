# build4good: Ranked Backlog

Effort: S = under 1 day, M = 1 to 3 days, L = a week or more. Ranked by impact on the north star (shipped, cross-discipline projects) divided by effort. See [VISION.md](./VISION.md).

| # | Item | Horizon | Effort | Why / notes |
| --- | --- | --- | --- | --- |
| 1 | Cloudflare deploy readiness (OpenNext adapter or Workers config, env/secrets docs, edge-safe code, health check) | Now | M | Unblocks launch; everything else is moot without it |
| 2 | Thread types on comments/posts (Idea, Question, Critique, Expert wanted, Resource, Update, Retro) with per-type templates | Now | M | Turns a flat comment list into a workshop; additive migration |
| 3 | Discipline "speaking as" badge on replies and filter by discipline | Now | S | Cheapest high-signal change; core to the vision |
| 4 | Lens prompts that prefill the reply box per discipline | Now | S | Raises reply quality; content only |
| 5 | Coverage strip ("which lenses have weighed in") on project page | Now | S | Drives the missing-lens call to action; fixes empty-room |
| 6 | Disclaimer auto-appended to legal/medical/financial/structural replies | Now | S | Liability protection; ship before any expert onboarding |
| 7 | Needs board with "I can help" offers on `project_roles` (hours, starter-friendly, accept/decline) | Now | M | Core team-formation mechanic |
| 8 | Profile: disciplines, skills, hours/week, timezone | Now | S | Required for matching and badges |
| 9 | Help-wanted page (open roles + Expert-wanted, filter by discipline) | Now | S | Gives experts a reason to visit |
| 10 | Persistent rate limiting (Workers binding or DB counter) + Turnstile on signup/first post | Now | M | Spam defense; replaces per-instance in-memory limiter |
| 11 | Seed content + welcomers rota (10 real ideas, 5 people per discipline) | Now | M | Non-code; solves the empty-room problem |
| 12 | Weekly digest email matched to profile disciplines (Resend) | Next | M | Retention and matching without ML |
| 13 | Project brief page with pinned lens answers | Next | M | Converts thread chaos into a spec devs can build from |
| 14 | Milestones (max 5) with progress on card | Next | M | Makes build progress visible |
| 15 | Task board lite (3 columns, links to GitHub issues) | Next | M | Coordination without rebuilding Jira |
| 16 | Retro thread + impact card at `shipped` | Next | M | Closes the loop; feeds impact page |
| 17 | Mentor opt-in and student "request a mentor" | Next | M | Student persona; sustains pipeline |
| 18 | Endorsements by discipline (shared-project gated) | Next | M | Reputation without karma |
| 19 | Contribution ledger on profile (derived from `activity_log`) | Next | M | Student portfolio; credit and attribution |
| 20 | Auto-pause after two missed weekly updates + gentle prompts | Next | S | Burnout and zombie-project control |
| 21 | Office hours calendar (ICS) per discipline | Next | S | Low-tech, high-community; content plus a page |
| 22 | Site-wide impact page (self-reported, labeled) | Next | S | Credibility for funders |
| 23 | Verified professional attestation with moderator review | Later | L | Needs process and legal review first |
| 24 | Build weekend toolkit (tag, landing page, retro template) | Later | M | Concentrates attention once the room has people |
| 25 | Funder directory and transparent in-kind/ledger | Later | L | Only after there are shipped projects to fund |
