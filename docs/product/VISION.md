# build4good: Product Vision

Status: strategy doc. Grounded in the current codebase (idea directory, upvotes, flat comments, lifecycle `idea -> needs-repo -> active -> sponsored -> shipped`, fact sheets, `project_roles`, `activity_log`, flags/hide moderation, Supabase RLS). Target: Cloudflare + Supabase, zero budget.

## 1. Positioning

build4good is a **workshop for public-good ideas**, not a list of them. Anyone posts a half-formed wish ("a free tool that helps tenants read their lease"), and every discipline answers from its own angle: the lawyer flags liability, the architect sketches the space, the designer tests the flow, the NGO field worker says what actually happens on the ground, the coder says what is buildable in a weekend. Then a small team forms and builds, in public, until it ships and we measure what changed.

**Why it wins**

- **vs GitHub Discussions:** GitHub assumes you already have a repo and are a developer. Our audience is the 90% of useful people (lawyers, planners, nurses, teachers) who will never open a repo. We start before the repo exists and hand off to GitHub at `needs-repo`.
- **vs Reddit:** Reddit rewards attention and has no concept of "this thread became a thing." Our threads have a lifecycle, a team, and an outcome. Replies carry a discipline, not just karma.
- **vs Devpost:** Devpost is a 48-hour spike that dies after judging. We are the long tail: ideas that need weeks of cross-disciplinary refinement and a home after the event.
- **vs Open Collective:** They fund things that already exist. We create the things, and money is optional (`sponsored` is a status, not the goal).

Opinionated stance: **structure beats volume.** A forum is only an ecosystem if every post type has a next step and every reply says what lens it comes from.

## 2. Personas (JTBD)

| Persona | Job to be done | Brings | Needs |
| --- | --- | --- | --- |
| **Ideator / citizen** | "I have a problem I see daily; get someone to take it seriously." | Lived problem, motivation | Low-friction posting, prompts that sharpen the idea, visible progress |
| **Architect / planner** | "Shape the space, flow, or system before anyone builds the wrong thing." | Systems and spatial thinking, constraints, diagrams | Image/diagram attach, a clear "review my sketch" thread type, scoped asks |
| **Lawyer / legal advisor** | "Spot legal and compliance traps early, without becoming anyone's counsel." | Risk lens: licensing, privacy law, liability, ToS | Disclaimer-by-default, bounded asks (30-min reviews), no duty-of-care exposure |
| **Designer / UX** | "Make it usable by the real audience." | Research, flows, wireframes, accessibility | Real user context, a place to post mockups, someone to implement |
| **Developer** | "Build something meaningful, with a team, without PM overhead." | Implementation, feasibility, repo | Scoped, de-risked ideas; clear roles; a README-ready brief |
| **Data scientist / analyst** | "Find the dataset and the honest metric." | Data sourcing, modeling, evaluation | Datasets list, privacy guardrails, "is this measurable?" thread type |
| **Domain expert / NGO field worker** | "Make sure this solves the real problem and is safe for the people it serves." | Ground truth, beneficiary access, credibility | Respect for their time, a way to say "this will fail because..." and be heard |
| **Funder / sponsor** | "Find credible, small, shippable work worth backing." | Money, in-kind credits, introductions | Evidence of team and traction, transparent ledger, no spam |
| **Student / learner** | "Get real portfolio work and mentorship." | Energy, time, fresh eyes | Starter tasks, mentors, a record of contribution they can show |
| **Community moderator / steward** | "Keep the room healthy without burning out." | Judgment, context | Queue tooling, clear rules, shared load, escalation path |

## 3. Core loops and flywheel

```
Idea -> Multi-discipline refinement -> Team formation -> Build -> Ship -> Impact
  ^                                                                         |
  +----------------- retro + stories feed new ideas <-----------------------+
```

1. **Idea**: posted with a prompted template (problem, who is affected, what "good" looks like).
2. **Refinement**: each discipline responds through its *lens* (section 4). The idea owner marks which lens answers were accepted and updates the brief. Output: a one-page brief.
3. **Team formation**: needs board plus "I can help" offers; matching nudges; a team of 3 to 6 is confirmed (section 5).
4. **Build**: milestones, updates feed, repo and demo links (section 6).
5. **Ship**: status moves to `shipped`; a Retro thread is opened.
6. **Impact**: owner reports numbers and stories (section 8); the retro seeds new threads.

**Flywheel:** shipped projects with real impact stories -> attract field experts and funders (who bring credibility and real problems) -> better ideas arrive -> more disciplines find a reason to show up -> more shipped projects. The weak link is early on: the *refinement* step. If an idea does not get its first two discipline replies within 72 hours, nothing else matters, so that is where we invest (section 10, empty-room).

## 4. The forum model

### Thread types
Each type has a template and a defined "done" state. The existing project/idea is the anchor; threads hang off it (or stand alone for community-level asks).

| Type | Purpose | Template prompts | Done when |
| --- | --- | --- | --- |
| **Idea** | Propose something to build | Problem, who suffers, what exists, what "good" looks like | Promoted (3 upvotes already exists) |
| **Question** | Ask a discipline a specific thing | Context, what you tried, who you need | Answer accepted |
| **Critique / Review request** | "Please poke holes" on a sketch, flow, legal draft, schema | What artifact, what kind of feedback, deadline | Asker marks reviewed |
| **Expert wanted** | Request a specific skill for N hours | Skill, hours, deadline, whether it is remote | Offer accepted |
| **Resource** | Share a dataset, template, grant, tutorial | What it is, license, who it helps | Never "done"; can be pinned |
| **Update** | Owner progress note | What changed, what is next, blockers | Posts to the feed |
| **Retro** | After ship or pause | What worked, what did not, impact numbers | Closes the project loop |

### Discipline-tagged replies
A reply may carry an optional **"speaking as"** tag from a controlled list (Architect, Legal, Designer, Developer, Data, Domain expert, Funder, Student, Moderator). Rules:
- Self-declared tag by default, shown as a small badge: "As an architect...". No credential claim is implied.
- Replies are sortable by tag, so an idea owner can say "show me only legal and domain replies."
- A thread shows a **coverage strip**: which lenses have weighed in and which are missing. Missing lenses become a call to action ("No legal view yet: ask").

### Lenses (structured contributions)
A lens is a short prompt set shown when someone replies "as X". It is optional guidance, a template that fills the reply box, not a form.

- **Architect/planner:** What are the components and boundaries? What is the simplest structure that works? What breaks at 10x use?
- **Legal:** What data is collected and under which law? Who is liable if it is wrong? License and terms needed? (Auto-appends the disclaimer, section 7.)
- **Designer:** Who is the primary user? What is the 3-step happy path? Accessibility and low-bandwidth concerns?
- **Developer:** Smallest buildable slice in two weekends? Stack? What is the riskiest unknown?
- **Data:** What data exists, is it licensed, what is the honest success metric?
- **Domain/NGO:** Does this match how the work is really done? Who could this harm? Who would adopt it first?
- **Funder:** What would you need to see to back this? Size of ask?
- **Student:** What could I take on as a first task? What would I need to learn?

Lens answers can be **pinned to the project brief** by the owner, which is how a rambling thread becomes a usable spec.

## 5. Team formation mechanics

- **Needs board** on each project: open roles (reuse `project_roles`) with skill, hours/week, duration, and "starter-friendly" flag.
- **"I can help" offer:** one-click offer on a role or an Expert-wanted thread, with a one-line note and availability. Owner accepts or declines with a reason (kept short).
- **Matching by skills and availability:** profiles carry disciplines (multi-select), skills, hours/week, timezone, languages. A weekly "ideas needing you" digest matches open roles to profiles. No ML: tag overlap plus recency.
- **Small teams by design:** cap active core team at 6; beyond that, "contributors." Each team has an owner and a named **steward** (can be the same person) responsible for unblocking.
- **Rituals:** 
  - 72-hour first-response promise for new ideas (a volunteer "welcomers" rota).
  - Weekly update (a 3-line post; missing two in a row flags the project `paused` with a gentle prompt).
  - Kickoff checklist at team confirmation (goal, scope, comms channel, definition of done).
  - Honest exits: "step back" is a one-click, no-shame action that releases the role.

## 6. Build-together ecosystem

- **Milestones (max 5 per project):** title, done-when, target date. Progress bar on the card.
- **Task board lite:** three columns (To do / Doing / Done), assigned to team members, links to GitHub issues instead of duplicating them. We are not rebuilding Jira.
- **Updates feed:** global and per-project, powered by the existing `activity_log`, RSS exists already (`/feed.xml`).
- **Repo and demo links:** already in the fact sheet; add a "last commit" freshness badge via a cached GitHub API call.
- **Docs/wiki lite:** one markdown "brief" page per project (the pinned lens answers), plus a small set of linked docs. Markdown-lite renderer already exists.
- **Help wanted:** a global page aggregating open roles and Expert-wanted threads, filterable by discipline and hours.
- **Mentorship:** experienced members opt in as mentors (disciplines, capacity of 1 to 2 mentees); students request a mentor on a starter task.
- **Office hours:** a recurring public calendar slot per discipline ("Legal office hours, first Tuesday"), hosted on any free video tool; listed on the site with an ICS link.
- **Build weekends:** quarterly themed events (e.g. "Climate resilience"). Mechanism: a tag + date range + landing page + leaderboard of shipped things (not points). Ideas in `needs-repo` get featured; the event ends with a Retro, not a prize.

## 7. Trust and reputation without gamification rot

Principle: **reputation should describe what you did, not rank who you are.** No global karma score, no leaderboards of people.

- **Endorsements by discipline:** a member can endorse another for a specific discipline only after both took part in the same project or thread. Shown as counts per discipline on the profile ("Legal: 4 endorsements from 3 projects").
- **Contribution ledger:** an append-only profile timeline of what you actually contributed (role on project X, reply accepted on Y, mentored Z), derived from `activity_log`. Public, factual, exportable (students can show it).
- **Accepted-answer count** instead of upvote total for replies; upvotes on ideas only.
- **Verified professional (optional attestation):** for legal, medical, financial, structural-engineering roles. A professional can submit a license/registration reference; a moderator checks it against the public register and adds a "verified" badge (with jurisdiction). It is never required to participate.
- **Disclaimers (non-negotiable):** every legal/medical/financial/structural-tagged reply shows: *"General information from a community member, not professional advice and not a client relationship."* Verified badge text adds: *"Verified registration does not mean this reply is advice to you."* Projects handling sensitive domains get a "needs professional review before launch" checklist item.

## 8. Impact measurement

Impact is self-reported but structured, and verifiable where possible.
- At `shipped`, the Retro asks for: who uses it, how many, one measurable outcome, one story/quote, what was learned.
- Each project has an **impact card** with up to 3 chosen metrics (users served, hours saved, money saved, records processed, etc.) and a date of last update. Stale after 90 days with a prompt.
- Domain experts can **co-sign** an impact claim ("confirmed by the clinic").
- Site-wide impact page: projects shipped, people served (sum of claimed), contributors by discipline, hours contributed. Always shown with "self-reported" label.

## 9. MVP slicing

**Now (this build):** Cloudflare-ready deploy; thread types on top of existing comments (type + discipline tag fields, per-type templates); "speaking as" badges and lens prompts; coverage strip; needs board with "I can help" offers on top of `project_roles`; Updates thread type feeding the activity feed; help-wanted page; profile disciplines; disclaimer on legal/medical replies. All schema changes additive, protected by RLS, covered by the existing RLS test.

**Next:** milestones and brief page; task board lite; weekly digest email (Resend exists); mentor opt-in; endorsements; impact card and Retro; office hours calendar; welcomers rota.

**Later:** verified professional attestation; build weekend toolkit; GitHub freshness badge and issue sync; funder directory and ledger; multilingual UI; ActivityPub/RSS federation; embeddable "idea widget" for NGO sites.

Ranked backlog: see [BACKLOG.md](./BACKLOG.md).

## 10. Risks and mitigations

| Risk | Mitigation |
| --- | --- |
| **Spam and low-quality ideas** | Rate limits on every write (move from in-memory to a Cloudflare Workers rate-limiting binding or DB-backed counter), new-account posting limits, templates that raise effort, flag/hide already built, honeypot, Turnstile (free) on signup and first post |
| **Legal liability of "advice"** | Disclaimers by default, "not a client relationship" language, no private advice channel, verified badge never implies advice, terms of service reviewed by a volunteer lawyer, takedown path |
| **Burnout** (owners and moderators) | Small-team cap, "step back" action, auto-pause after missed updates, moderator rota with 2-week shifts, public "how we pause things" norm |
| **Empty room** (no replies) | Seed with 10 real ideas from partner NGOs; welcomers rota; missing-lens nudges; weekly digest matched by discipline; recruit 5 people per discipline before launch; themed build weekends to concentrate attention |
| **Privacy** | Minimal profile data, no required real names, location only coarse, email never public, project briefs must not contain beneficiary PII (checked in the template), data export and delete account, hidden content stays hidden via RLS |
| **Platform cost surprise** | Stay on Cloudflare Workers free/paid-lowest tier and Supabase free tier; cache public pages at the edge; avoid realtime and heavy storage until needed |

## 11. North-star metric and supporting metrics

**North star: Shipped projects per month with at least 3 contributors from at least 2 different disciplines.** It captures the whole thesis: cross-discipline collaboration that ends in something real.

Supporting metrics:
1. **Time to first discipline reply** on a new idea (target: median under 72 hours).
2. **Lens coverage:** share of ideas reaching 3+ distinct disciplines before `needs-repo`.
3. **Team formation rate:** share of `needs-repo` ideas that confirm a team within 30 days.
4. **Weekly active builders:** members who posted an update, accepted a role, or closed a task in 7 days (not pageviews).
5. **Retro completion rate:** share of shipped/archived projects with a filed Retro and impact card.
