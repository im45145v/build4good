# build4good Design Spec: from idea directory to discussion workspace

Status: proposal for implementation. Stack assumptions: Next.js App Router, Tailwind v4, base-ui/shadcn, lucide-react, no new dependencies. Existing tokens in `app/globals.css` (warm amber primary, oklch neutrals, 0.75rem radius) are kept and extended.

## 1. Empathize: five journey maps

Today: a directory plus an idea page with flat comments. Nothing distinguishes a lawyer's comment from a coder's, and nothing converts talk into work.

**J1. Empty-room newcomer (Asha, design student, 6 hrs/week).** Arrives from a share link, sees 20 cards, none obviously hers. Fear: "my comment will vanish." Needs a 60-second path to one low-risk first action matched to her skill, and a human reply within 48h.

**J2. Lawyer with 20 minutes (Meera, privacy counsel).** Must read 40 comments to find the one legal question. Needs a claimable, time-boxed Need answerable in 5 to 10 minutes, framed as peer input, not formal advice. Fear: open-ended obligation.

**J3. Maintainer drowning in noise (Dev, proposer).** Cheerleading, legal worry, design ideas and duplicates are mixed; nothing shows what is decided. Needs topic threads, pinned decisions and open questions, and a weekly "what changed".

**J4. Architect with a lens (Tomas, urban planner).** Has spatial and code insight, not technical. Needs a discipline badge, a prompt that draws out his angle, and proof coders respond (one cites his reply in a decision).

**J5. NGO lead / funder (Lin).** Has a problem and a small grant, not a solution. Needs a "Problem brief" mode, verified roles, milestones and a public update cadence for her board.

Insight: people arrive with a discipline and a few hours, not an interest in a platform. Route attention (skill x time x excitement) and convert talk into claimed, bounded work.

## 2. Define: five How-Might-We statements

1. HMW make a first contribution feel safe and worthwhile within 5 minutes for someone with no network here?
2. HMW let a time-poor expert give high-value input in one sitting without reading everything?
3. HMW turn a sprawling discussion into visible decisions and open questions the maintainer can trust?
4. HMW make different disciplines' contributions legible and respected side by side, not ranked by who codes?
5. HMW convert discussion into a team with roles, a repo, and shipped updates, and credit everyone who helped?

## 3. Ideate: the eight ideas we build

1. **Lens-tagged threads and replies**: a thread reads as a multi-angle review.
2. **"Add your lens" composer** with per-discipline prompts: lowers blank-page fear.
3. **Needs board with "I can help"**: bounded, claimable asks turn goodwill into work.
4. **Decision log and open questions**: maintainers promote replies, cutting noise.
5. **3-question onboarding, personalised feed**: no profile homework.
6. **Contribution ledger**: a legal review counts as much as a commit.
7. **Skill-based matching**: "Ideas that need you", "People this idea needs".
8. **Weekly digest, quiet notifications**: "3 things only you can do".

Parked: AI summaries, office hours, grant bounties, multilingual threads.

## 4. Prototype specification

### a) Information architecture and sitemap

```
/                          Feed (signed-out: Explore; signed-in: personalised "For you")
/explore                   Directory (current home: search, tags, status, sort)
/ideas/new                 Post an idea or a Problem brief   (was /projects/new; keep redirect)
/ideas/[slug]              Idea workspace (tabs via ?tab= or nested segments)
  ?tab=discussion|needs|team|build|updates|about   default: discussion
/ideas/[slug]/t/[threadId] Thread view (deep-linkable, shareable)
/needs                     Global needs board (filter by lens, time, status)
/people                    Discover people
/u/[username]              Member profile
/welcome                   3-question onboarding (first sign-in only)
/me                        Dashboard: my claims, my threads, my ideas
/me/settings               Profile, skills, availability, notifications
/me/notifications          Inbox
/about, /login, /admin/*   unchanged
/projects/[slug]           301 -> /ideas/[slug]  (keep for existing links, RSS, OG)
```

Nav: Logo, Feed, Explore, Needs, People, [Post an idea], bell, avatar. Mobile: bottom tab bar (Feed, Explore, Post, Needs, Me), hidden while a composer is focused.

### b) Idea page as discussion workspace

Desktop layout (>= 1024px), max width 72rem:

```
+--------------------------------------------------------------------------------+
| < Explore   [Needs repo]  Food rescue routing       [Upvote 42] [Follow] [Share]|
| Summary one-liner ...                          Tags: #food #logistics           |
| Stepper: Idea > Needs repo > Active > Sponsored > Shipped                       |
+--------------------------------------------------------------------------------+
| Discussion 24 | Needs 6 | Team 5 | Build | Updates 3 | About                    |
+-----------------------------------------------------+--------------------------+
|  Lens filter: [All][Code][Design][Legal][Arch]...   |  RAIL (sticky)           |
|  Sort: Active | New | Unanswered   [+ Start thread]|  Open questions (3)     |
|                                                     |  Decisions (2)           |
|  [pin] DECISION  Use SMS first, not an app   Legal  |  Lenses present:         |
|  ---------------------------------------------------|   Code 4 Design 2 Legal 1|
|  [Legal] Is donor data a privacy risk?   7 replies  |   Arch 0  <- "Missing:   |
|    Meera K., 2h ago  [Open question]                |   Architecture. Invite?" |
|  [Design] Pickup flow for non-literate users 5      |  Needs you (matched)     |
|  ...                                                |  [I can help] ...        |
+-----------------------------------------------------+--------------------------+
```

Mobile: sticky action bar (Upvote, Follow, Share); tabs scroll horizontally with scroll-snap; rail becomes a collapsed "At a glance" card above the list.

**Tabs**
- **Discussion**: thread list (default).
- **Needs**: board of claimable asks for this idea (section c).
- **Team**: roles grouped by lens, open roles with "I can help", contribution highlights. Reuses `components/project/team.tsx`.
- **Build**: repo/demo/docs links (`fact-sheet.tsx`), milestones list (title, owner, state: todo/doing/done, due), linked issues, funding links, `status` stepper. Empty: "No build yet. Claim the first milestone or add one."
- **Updates**: reverse-chronological maintainer posts plus automatic activity (`activity-timeline.tsx`). Subscribe toggle.
- **About**: the idea body (`markdown-lite`), problem statement, who it helps, features, tech stack, proposer.

URL strategy: `?tab=` param for simplicity under Cloudflare/edge caching; tab panels server-rendered per tab (only the active one fetched). `role="tablist"`, arrow-key navigation, Home/End.

**Thread row**: up to 2 lens badges (+n), title, 2-line preview, author with lens, reply count, participating-lens dots, last activity, state chip. Whole row is one link; min height 56px.

**Thread view** (`/ideas/[slug]/t/[threadId]`):

```
< Back to Discussion
[Legal] Is donor data a privacy risk?          [Open question v]
Started by Meera K. (Privacy counsel) 2h ago
+ ------------------------------------------------------------+
| Meera K. [Legal]  2h   "We would store phone numbers of..."  |
|   [Helpful 6] [Reply] [Cite] [...]                           |
+ ------------------------------------------------------------+
|  Dev S. [Code] 1h   reply (indented once, max depth 2)       |
+ ------------------------------------------------------------+
| "Summary so far" (maintainer-editable)  - Consensus: ...     |
+ ------------------------------------------------------------+
| ADD YOUR LENS  [Code][Design][Legal][Arch][Domain][Other v]  |
|  Prompt (changes with lens): "What regulation or contract..."|
|  [ markdown-lite textarea ]                                  |
|  Reply type: ( ) Insight ( ) Question ( ) Risk ( ) Resource  |
|  [ ] I can take this on  -> creates a Need                   |
|                                    [Post as Legal lens]      |
+ ------------------------------------------------------------+
```

Rules: depth max 2 (deeper replies attach to the parent); reply kinds shown with icon + text (Insight, Question, Risk, Resource); "Helpful" instead of upvote on replies. Maintainer actions: Decision, Open question, Resolve, Pin, Move, Hide, Flag (existing moderation).

**Lens prompts** (placeholder plus 3 sentence-stem chips per lens): full list in `COPY_AND_TONE.md`. Lens defaults to the user's primary lens, switchable per reply; a "General" lens exists.

**Composer** (c): min 3 rows, 5000 chars (existing limit), draft in `localStorage` per thread, Cmd/Ctrl+Enter submits, optimistic row, errors keep text (reuse `COMMENT_ERRORS` keys).

### c) Needs board and "I can help" flow

A **Need** = ask with: title, lens required, size (S 30m / M 2h / L 1 day / XL multi-day), type (Review, Research, Design, Build, Write, Introduce), status (open, claimed, in review, done), optional deadline, optional linked thread.

```
Needs (idea page)      Filter: [All lenses v] [Any size v] [Open v]
+---------------------------------------------------------------+
| [Legal] Review draft privacy notice        S ~30 min   OPEN   |
| Context: ...2 lines                      [I can help]         |
+---------------------------------------------------------------+
| [Design] 3 screens for SMS fallback  M ~2h  CLAIMED by Asha   |
|                                       due Fri  [View]         |
+---------------------------------------------------------------+
```

Flow "I can help": tap opens a bottom sheet (dialog on desktop): read-only "What you'd do", time window (this week / 2 weeks / a month), optional 280-char note, "I'm new here, go gentle" checkbox, then "Claim this". Status becomes `claimed`; maintainer is notified; a calm reminder at 50% of the window; one-click Release; claims auto-release after the window. Done: claimer posts a link or text, maintainer accepts, which writes to the ledger. `/needs` shows all needs with "Fits your lens" and "Fits your time" badges.

Empty state: "No open needs. Good. Want to ask for something specific?" [Add a need]. Only maintainers/team see "Add a need"; others see "Suggest a need" which posts into Discussion.

### d) Member profile

```
[Avatar]  Meera K.            [Follow] [Invite to idea v]
Privacy counsel | Lisbon | Availability: 2 hrs/week, evenings (green dot "Open")
Lenses: [Legal*] [Policy]      Skills: GDPR, contracts, data protection
Excited by: education, health, privacy
---------------------------------------------------------------
Tabs: Contributions | Ideas | Threads | About
Contribution ledger (filterable by type):
 - Accepted need: "Review draft privacy notice" on Food rescue  . 2 wks ago
 - 14 replies, 9 marked Helpful   - 1 decision authored
 Stats row: Needs done 6 | Helpful 41 | Ideas 2 | Streak: none (we avoid streaks)
```

Availability: Open (hours, days), Limited, Heads-down. Email never shown; location and hours optional. Endorsements are a count, not a leaderboard; the ledger lists only accepted work and helpful replies. No streaks, no global ranking.

### e) Discover people and skill matching

`/people`: grid of person cards (avatar, name, primary lens badge, 2 skills, availability dot+text, "Excited by" tags). Filters: Lens (multi), Availability (Open now / 1+ hr / 5+ hr), Topic. Search by skill text. Empty: "No one matches yet. Invite someone you know with this skill." [Copy invite link].

Matching (always show why, e.g. "Because you are a designer with 3 hrs/week"): score = lens +3, topic +2, time fit +1, recency +1, unanswered > 3 days +1. Surfaces: For-you feed and `/needs` badges; idea-page rail "People this idea needs" (3 Open members, Invite, 5 invites/day); profile "Ideas that need you". Opt-out toggle "Suggest me to idea owners".

### f) Onboarding (3 questions, then the feed)

Route `/welcome`, shown once after first sign-in, skippable ("Skip, show me everything"). One question per screen on mobile, one card on desktop, progress "1 of 3", back link.

```
1 of 3   What do you do?
 [Software] [Design/UX] [Legal] [Architecture/Urban] [Health/Education/Domain]
 [NGO/Community] [Funding] [Student/Learning] [Something else: ________]
 (choose up to 2; first is your primary lens)

2 of 3   How much time do you have?
 ( ) 1 hour a week   ( ) 3 hours   ( ) 5+ hours   ( ) Just looking around

3 of 3   What excites you?  (pick up to 3)
 [Health] [Education] [Climate] [Housing] [Food] [Civic tech] [Accessibility] ...

 [Show me my feed]
```

Landing: `/` personalised "For you": (1) "Your first 10 minutes" card with exactly 3 actionable items matched to lens+time (one small Need, one thread with an unanswered question for their lens, one idea to follow); (2) ideas feed ranked by match; (3) "From people you follow". The first-reply flow shows a welcome note: "First reply? The maintainer will see you are new." Data written: `profiles.lens[]`, `hours_per_week`, `interests[]`. All stored values editable in settings.

### g) Notifications and digest

In-app bell (unread, 99+) and `/me/notifications`, grouped by idea. Events: reply to your thread, claim/completion of your need, mention, your reply marked Decision/Helpful, new need matching your lens, update on followed idea, invitation. Email off by default except digest, mentions, invites; quiet hours.

Weekly digest (Resend, `lib/email/digest.ts`), max once a week, skipped if empty. Subject "3 things only you can do this week"; sections: needs that fit you (max 3, with time), questions awaiting your lens (max 3), followed-idea changes (max 5); one-click unsubscribe and "Pause 4 weeks".

### h) Mobile-first layouts, empty states, loading states

Breakpoints: 360 base, `md` 768, `lg` 1024. Single column; rail and filters collapse into sheets. Composer is a bottom sheet with `env(safe-area-inset-bottom)`. Sticky action bar on the idea page; tabs scroll horizontally with edge fade.

Empty states (icon, why, one action): no threads "Nobody has spoken yet. Start the first thread."; missing lens "No architects here yet. Invite one."; no needs "No open needs. Want to ask for something specific?"; no people match "Invite someone you know" [Copy invite link]; empty feed [Edit interests] [Post an idea]; notifications "All quiet."

### i) Visual language

**Tokens (extend `app/globals.css`).** Keep existing. Add type scale 12/14/16/18/20/24/30/36 (body 16, never below 14), 68ch reading column, `--shadow-1`, `--shadow-2`.

**Discipline color system.** Each lens has a tinted background and an accessible foreground. Never rely on color alone: every badge has an icon and the lens name. Contrast of text on its badge background, measured (WCAG relative luminance): all >= 4.5:1.

| Lens | Icon (lucide) | Light fg / bg | Ratio | Dark fg / bg | Ratio |
| --- | --- | --- | --- | --- | --- |
| Code | `Code2` | #1D4ED8 / #E8EEFD | 5.8 | #9DB8FF / #1B2547 | 7.7 |
| Design | `Palette` | #A21CAF / #F8E8FA | 5.4 | #E9A3F0 / #3A1A40 | 7.8 |
| Legal | `Scale` | #92400E / #FBEFD9 | 6.2 | #F2B766 / #3B2A10 | 7.7 |
| Architecture | `Building2` | #0F766E / #DDF5F1 | 4.8 | #6FD8CB / #0F3330 | 8.0 |
| Domain expert | `Stethoscope` | #166534 / #E3F5E8 | 6.3 | #7ADC9B / #12341F | 8.2 |
| NGO/Community | `HeartHandshake` | #B91C4B / #FCE6ED | 5.3 | #F7A0BB / #40172A | 7.8 |
| Funding | `Landmark` | #5B21B6 / #EEE6FB | 7.4 | #C0A4F5 / #2A1A4A | 7.3 |
| Student | `GraduationCap` | #0E6A8F / #DFF1F8 | 5.2 | #7CCBEB / #10303F | 7.6 |
| General | `MessageCircle` | muted-foreground / muted | existing | existing | existing |

Implement as CSS vars `--lens-code-fg`, `--lens-code-bg` etc. in `:root` and `.dark`, exposed via `@theme inline` as `--color-lens-code`, `--color-lens-code-bg`. Badge border: `1px` at fg with 35% alpha (decorative). Badge text 12px/medium minimum; if rendered on `--card` (white), the tinted bg still applies so ratios hold. Re-verify any new pair before merge (script: relative luminance, threshold 4.5).

**Iconography:** lucide-react only, 16px inline, 20px in buttons, `aria-hidden` with adjacent text; icon-only buttons need `aria-label`. Stroke 1.75.

**Motion:** purposeful, fast (120-200ms ease-out, sheets 240ms), small (translate <= 8px). Allowed: tab underline, sheet slide, claim check draw, reply fade-in. Under `prefers-reduced-motion`: opacity or instant only (global rule exists). No autoplay, parallax or confetti.

**Voice:** see `COPY_AND_TONE.md` for rules and 20 sample strings.

### j) Component inventory with props

`Lens = 'code'|'design'|'legal'|'architecture'|'domain'|'community'|'funding'|'student'|'general'`, in `lib/lenses.ts` as `{ key, label, icon, prompt, stems[] }`. (c) = client component.

**components/forum/**
- `lens-badge.tsx` `LensBadge({ lens, size?: 'sm'|'md', showLabel? })`
- `lens-picker.tsx` (c) `({ value, onChange, options?, label })`; `lens-filter-bar.tsx` (c) `({ counts, value: Lens|'all' })` writes `?lens=`
- `thread-list.tsx` `({ threads: ThreadSummary[], emptyAction? })`; `thread-row.tsx` `({ thread })`; `ThreadSummary = { id, title, preview, author, lens: Lens[], replyCount, lenses, lastActivityAt, state?: 'open-question'|'decision'|'resolved', pinned? }`
- `thread-view.tsx` `({ thread, posts: PostData[], canModerate, viewer? })`; `post-card.tsx` `({ post, depth: 0|1, canModerate })`; `PostData = { id, body, lens, kind: 'insight'|'question'|'risk'|'resource', author, createdAt, helpfulCount, viewerHelpful, hidden? }`
- `add-your-lens.tsx` (c) `({ threadId?, ideaId, defaultLens, action, error? })`; `reply-kind-select.tsx` (c); `helpful-button.tsx` (c) `({ postId, count, active, disabled? })`
- `open-questions-rail.tsx`; `lens-coverage.tsx` `({ present: Record<Lens, number>, ideaId, canInvite })`
- `idea-workspace-tabs.tsx` (c) `({ slug, active: Tab, counts })`, `Tab = 'discussion'|'needs'|'team'|'build'|'updates'|'about'`; `idea-header.tsx`; `mobile-action-bar.tsx`
- `notification-bell.tsx` (c) `({ unread, items })`; `notification-list.tsx`

**components/build/**
- `need-card.tsx` `({ need: NeedData, viewerFit?: { lens, time }, onClaim? })`; `NeedData = { id, title, summary, lens, size: 'S'|'M'|'L'|'XL', type, status: 'open'|'claimed'|'review'|'done', claimant?, due?, ideaSlug }`
- `needs-board.tsx` `({ needs, filters, canAdd })`; `claim-sheet.tsx` (c) `({ need, open, onOpenChange, action })`; `need-form.tsx` (c)
- `milestone-list.tsx` `({ milestones: { id, title, owner?, state: 'todo'|'doing'|'done', due? }[], canEdit })`; `update-post.tsx`; `update-composer.tsx`
- Reuse `components/project/{fact-sheet,team,status,activity-timeline,manage-panel}.tsx`.

**components/people/**
- `person-card.tsx` `({ person: PersonData, reason?, action? })`; `PersonData = { id, username, name, avatarUrl?, primaryLens, skills[], availability, interests[] }`
- `availability-pill.tsx` `({ availability: { state: 'open'|'limited'|'heads-down', hoursPerWeek? } })`
- `contribution-ledger.tsx` `({ entries, filter? })`; `skill-chips.tsx`; `people-filters.tsx` (c); `invite-to-idea.tsx` (c); `match-reason.tsx` `({ parts })`
- `onboarding/wizard.tsx` (c) with `StepLens`, `StepTime`, `StepInterests`; `first-ten-minutes.tsx`

**components/ui/** adds: `tabs`, `sheet` (bottom sheet under `md`), `skeleton`, `avatar`, `textarea`, `toggle-group`.

**Data:** `threads`, `posts` (lens, kind, parent_id), `post_helpful`, `needs`, `need_claims`, `milestones`, `updates`, `profiles` (lens[], skills[], hours_per_week, availability, interests[]), `contributions`, `notifications`, `invites`. Existing `comments` migrate to one "General discussion" thread per idea, lens `general`.

### k) Accessibility checklist and usability test

Checklist (WCAG 2.2 AA):
- [ ] Text >= 4.5:1; borders, icons, focus ring >= 3:1; both themes.
- [ ] Never color alone: lens = icon + name; availability = dot + text.
- [ ] One `main`, labelled `nav`, skip link, one `h1`, ordered headings.
- [ ] Tabs: `tablist/tab/tabpanel`, roving tabindex, arrows, Home/End.
- [ ] Composer: visible labels, prompt via `aria-describedby`, errors `role="alert"`.
- [ ] Sheets: focus trap, Escape, focus returns, background inert.
- [ ] Live updates `aria-live="polite"`; no focus theft.
- [ ] Targets >= 44px mobile; no hover-only actions.
- [ ] Reflow at 320px, 200% zoom; reduced-motion honored.
- [ ] Labelled icon buttons; forms work without JS via server actions.
- [ ] axe in CI; keyboard-only, VoiceOver and NVDA passes.

Usability test (5 participants: 2 non-coders, 1 time-poor expert, 1 newcomer, 1 maintainer; 30 min, think-aloud):
1. **Onboard:** "Sign up, tell us who you are, find something to do this week." Pass: < 2 min, picks a matched Need or thread. Watch if "lens" is understood.
2. **Add your lens:** "Open the privacy thread and share a concern from your profession." Pass: posts in < 3 min.
3. **Claim and release:** "You have an hour. Take a task, then change your mind." Pass: claims, finds Release unaided.
4. **Maintainer triage:** "Thirty comments arrived. Mark what is decided and what is open." Pass: uses Decision and Open question states.
5. **Find a person:** "No architect here. Find one and ask for help." Pass: uses lens coverage or People filters, sends invite.
Measures: success, time, errors, SEQ (1 to 7), "Would you return next week?"

## 5. Cloudflare and build order

Server-render tabs via `?tab=`; edge-cache public pages (short `s-maxage` + SWR), bypass with a session cookie. Client JS only for composer, claim sheet, bell, filters, onboarding. Digest and claim expiry run as Cron Triggers hitting authenticated routes.
Order: (1) tokens, lens vars, `LensBadge`, ui primitives; (2) workspace shell, threads, composer, comment migration; (3) Needs and claims; (4) profile fields, onboarding, feed; (5) people and matching; (6) notifications and digest.
