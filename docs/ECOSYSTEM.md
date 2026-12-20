# How build4good works

build4good is a forum for ideas with a workshop attached. People bring different skills, talk an idea through from their own angle, and the ones who want to build it come together as a team. This page explains the moving parts in plain language. (The same content is on the site at `/ecosystem`.)

## The idea lifecycle

1. **Idea.** Anyone posts a problem or an idea, and says what kind of help it needs.
2. **Lenses weigh in.** A lawyer, an architect, a designer, a clinician and a coder each answer from their own angle in threads.
3. **A team forms.** The maintainer turns open questions into small needs; people say "I can help".
4. **Build.** Milestones, tasks, links (repo, demo, docs) and short updates keep it moving.
5. **Ship.** The result is released and a retro thread records what was learned. Anyone can continue a project that stalls.

Statuses on the card: `idea`, `needs-repo` (reached 3 upvotes), `active`, `sponsored`, `shipped`, plus `paused` and `archived`.

## Lenses

A **lens** is your professional angle: architecture, law, design, software, data and ML, GIS, hardware, writing, research, health, domain expertise, funding, project management, translation, accessibility, community. You pick lenses from your skills profile, and you can say which lens you are speaking from on each reply. It is context, not a credential.

Professional lenses (architecture, law, health, funding) automatically stamp the current "peer input, not professional advice" notice on the reply. A verified badge never removes it.

## Threads

Each idea has typed threads:

| Type | Use it to |
|---|---|
| Discussion | talk something through |
| Question | ask something; the author can accept an answer |
| Critique request | ask specific lenses to review something |
| Expert wanted | ask for a named lens; people with that lens are notified |
| Resource | share a useful link or dataset |
| Update | report progress |
| Retro | look back after shipping |

Replies nest one level so conversations stay readable. Reactions are positive or diagnostic only: helpful, insightful, needs evidence, thanks. There are no downvotes. Maintainers can pin up to three threads, usually decisions ("Decision: SMS first"), and lock or resolve threads.

## Needs and "I can help"

A **need** is a small, specific ask with a lens, a size and a time estimate, for example "Review a one-page donor agreement (about 30 minutes)" or "Firmware for the vitals reader (6 hours a week for 8 weeks)". Say "I can help" with a short note; the maintainer accepts or declines kindly. Accepting adds you to the team with a role label. Needs expire after 60 days unless renewed. The needs board (`/needs`) lists everything by lens and size, and `/` shows the ones that fit you.

## Teams, milestones, updates and credit

Teams list who does what by lens. Maintainers add milestones and tasks, link the repo/demo/docs, and post updates. Accepted answers, finished tasks and updates are written to a **contribution ledger** so a legal review counts as much as a commit. Your profile shows accepted work and helpful replies, not only code.

## People and matching

Your profile holds your skills, availability (open, limited, closed, with hours a week) and what you are looking for. You can opt out of discovery at any time; your public posts stay. Matching always uses skills, lens, availability and a little credibility, and only ever suggests, never assigns.

## Ranks (trust levels)

| Level | Name | How you get there |
|---|---|---|
| 0 | New | fresh account |
| 1 | Member | a headline, at least one skill, and a little account age |
| 2 | Trusted | about 10 posts and 5 helpful reactions from established members, or accepted answers |
| 3 | Steward | chosen by admins |

Higher levels mean higher posting limits and the ability to endorse others. New accounts posting several links have their post held for review. There are no leaderboards.

## AI helpers

Optional helpers can summarise a long thread, point out missing lenses, or draft a first reply you then edit. They are always labelled, never post for you, and their output can be reported like anything else.

## Safety

- **Reporting:** report a post, thread, need, update or person with a category (spam, harassment, misinformation, unsafe advice, false credentials, impersonation, off-topic, IP, privacy, other).
- **Review:** three established reporters, or one moderator, can hold content for review. Moderators explain which rule applied; every action goes into a moderation log.
- **Sanctions:** warnings, time-limited mutes (you can still read), and suspensions.
- **Privacy:** emails are never shown to other members; you can leave discovery; attestation evidence is visible only to you and admins.
- **Credentials:** shown as self-declared unless an admin verified them.

## Finding things

- `/` home feed (signed out: how it works and what is happening; signed in: "For you").
- `/?view=all` the full directory with filters.
- `/search?q=` search across ideas, threads, replies, needs and people.
- `/needs`, `/people`, RSS at `/feed.xml`, `/feed.xml?type=threads` and `/feed.xml?idea=<slug>`.

## Running it yourself

See [DEPLOY_CLOUDFLARE.md](DEPLOY_CLOUDFLARE.md) (Workers, Cron Triggers) and [LOCAL_DEV.md](LOCAL_DEV.md). `supabase db reset` loads a demo community so every screen has something to show.
