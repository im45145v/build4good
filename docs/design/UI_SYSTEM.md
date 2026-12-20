# UI system: "The Workshop Table"

Live guide: `/design` (noindex). Tokens live in `app/globals.css`. Screens: `docs/design/screens/`.
Many disciplines gather around one idea, so the 16 **lens colours are the brand**. Warm paper, ink, one indigo accent, a marigold marker.

## Ground rules
- Use semantic tokens, never raw hex: `bg-background` (paper) < `bg-card` / `bg-surface` < `bg-raised`, wells `bg-sunken`.
  Text: `text-foreground` (ink), `text-ink-2` (secondary), `text-ink-3` (captions). Lines: `border-border`, inputs `border-input`.
- Accent: `bg-primary` / `text-primary` (indigo, AA on paper). Highlights: `bg-marker`. States: `success`, `warning`, `danger` (+ `-soft` backgrounds).
- Dark mode is automatic (tokens switch on `.dark`). Preview a dark island anywhere with `<div className="dark bg-background ...">`.
- Headings (`h1-h4`) are Fraunces automatically. Use the scale classes, not ad hoc sizes: `t-display t-h1 t-h2 t-h3 t-h4 t-lead t-body t-small t-caption t-eyebrow t-num`.
- Numbers in stats/counters: add `t-num` (tabular figures).
- Spacing scale: 4/8/12/16/24/32/48/64 (Tailwind 1,2,3,4,6,8,12,16). Gap inside a card 12-16, between cards 16, between sections 40-48.
- Radii: `rounded-md` inputs/buttons/chips, `rounded-xl` cards/panels, `rounded-2xl` dialogs/empty states, `rounded-full` pills/avatars.
- Never use a tracked all-caps eyebrow. `t-eyebrow` is sentence case with a marker dot (PageHeader draws the dot).
- Colour is never the only signal: lens badges and status pills always include icon + text.
- Motion is CSS only and reduced-motion safe: `stagger` on a grid/list container (children fade up in sequence), `reveal` + `style={{'--i': n}}`, `lift` for hover-raise (Card `variant="interactive"` has it). Use ONE staggered reveal per page.

## Imports
| Need | Import |
| --- | --- |
| Button, IconButton, `buttonVariants()` (style a `<Link>`) | `@/components/ui/button` |
| Card (+Header/Title/Description/Content/Footer/Action) | `@/components/ui/card` |
| Input, Textarea, Select, Checkbox, Switch, Field | `@/components/ui/input` |
| Segmented (native radios, works in GET forms) | `@/components/ui/segmented` |
| Tabs (in-page, client) / TabLinks (route/query tabs, server) | `@/components/ui/tabs`, `@/components/ui/tab-links` |
| Chip, Tag, StatusPill | `@/components/ui/chip` |
| ProgressBar, Meter, Stat | `@/components/ui/meter` |
| PageHeader, Section | `@/components/ui/page-header` |
| Breadcrumbs, Pagination | `@/components/ui/breadcrumbs`, `@/components/ui/pagination` |
| EmptyState (`art`: threads, needs, people, no-results, error) | `@/components/ui/empty-state` |
| Alert, Skeleton / CardSkeleton, Tooltip, Dialog (dialog or sheet), Kbd, Divider, Prose | `@/components/ui/{alert,skeleton,tooltip,dialog,kbd,divider,prose}` |
| Container, PageShell, RailLayout, CardGrid | `@/components/ui/layout` |
| LensBadge (canonical) | `@/components/brand/lens-badge` |
| LensRing, LensDots, LensGlyph, LensCoverageStrip | `@/components/brand/lens-motifs` |
| LensIcon, lensStyle, LENS_CLASSES | `@/components/brand/lens-icons` |
| Avatar, AvatarStack | `@/components/brand/avatar` |
| Spot illustrations | `@/components/brand/illustrations` |
| Logo, Wordmark, BrandLockup | `@/components/logo` |

`components/forum/lens-badge.tsx`, `components/build/lens-chip.tsx`, `components/ai/lens-chip.tsx` are thin wrappers over `LensBadge`; migrate call sites to the brand import when you touch them.

## Key props
- **Button**: `variant` primary(default) | secondary | outline | ghost | danger | destructive (soft) | lens | link; `size` xs sm default lg xl icon icon-xs/sm/lg; `loading`, `leadingIcon`, `trailingIcon`. One primary per view. `IconButton` needs `label`.
- **Card**: `variant` default | flat | raised | interactive | featured (marigold edge) | sunken; `size="sm"`. Vary weights on a page so there is hierarchy: one `featured`/`raised`, most `default`/`flat`. For whole-card links put a link in the title with `after:absolute after:inset-0`.
- **LensBadge**: `slug`, `size` sm|md|lg, `variant` soft|filled|outline, `label`, `iconOnly`.
- **LensRing**: `slugs` (lenses that contributed; dupes ok), `size` px, `showCount`. Put it on idea cards/headers to show "how many angles so far".
- **LensDots**: overlapping glyphs for rows ("who weighed in"), `max`, `size`.
- **Avatar**: `seed` (user id or handle, stable), `name`, `src`, `lens` (primary lens, draws a ring), `size` px. **AvatarStack**: `people[]`, `max`.
- **StatusPill**: `status` is a `ProjectStatus`; distinct icon + hue for all seven.
- **PageHeader**: `eyebrow, title, description, actions, breadcrumbs, meta, size` display|h1|h2.
- **EmptyState**: say what the screen is for + one action. Errors: what happened + how to fix. No apologies.

## Recipes
**Page header + filter bar + card grid**
```tsx
<PageShell>
  <Container>
    <PageHeader eyebrow="Needs board" title="Small asks, real impact" description="..." actions={<Link className={buttonVariants()} href="/projects/new">Post an idea</Link>} />
    <form method="get" className="mb-6 flex flex-wrap items-center gap-3">
      <Input name="q" placeholder="Search" className="max-w-xs" />
      <Segmented label="Sort" name="sort" defaultValue="hot" options={[...]} />
      <Button variant="outline" type="submit">Apply</Button>
    </form>
    {items.length ? <CardGrid className="stagger">{items.map(i => <Card variant="interactive" key={i.id}>...</Card>)}</CardGrid>
      : <EmptyState art="no-results" title="Nothing matches" description="Try fewer filters." />}
    <Pagination page={p} totalPages={n} hrefFor={(x) => `?page=${x}`} className="mt-10" />
  </Container>
</PageShell>
```
**List row** (threads, people): `<li className="flex items-start gap-3 border-b border-dashed border-input py-4">` with `Avatar`, a `t-h4` title, a `t-caption` meta line, `LensDots` + `StatusPill` on the right. No card per row; rows share one `Card variant="flat"` or the page background.

**Detail page with sticky rail**
```tsx
<Container size="wide"><PageHeader breadcrumbs=... title=... meta={<><StatusPill .../><LensRing slugs=... size={36}/></>} />
  <RailLayout rail={<><Card>actions</Card><Card variant="sunken">lenses present</Card></>}>
    <TabLinks label="Idea sections" tabs=... />  {/* main column */}
  </RailLayout>
</Container>
```
**Form**: one `Card` (or none) with `grid gap-4`; each control wrapped in `Field` (label, hint, error; `required` adds `*`); submit row right-aligned with `Button` primary + `Button variant="ghost"` cancel; use `Alert kind="danger"` above the form for server errors; `loading` on the submit button while pending.

## Containers
`Container size` reading (68ch, long text) | content (1120, default) | wide (1280). Rail layouts are 1fr + 20rem from `lg`. Vertical rhythm: `PageShell` (top 24-48, bottom 48-96, fluid). Mobile bottom tab bar is fixed; the footer already reserves space for it.

## Do / Don't
- Do use tokens; do give every icon-only control a label; do keep one accent per view; do show lens + status with icon and text.
- Don't hard-code `bg-white`, `text-gray-*`, `#hex`, or `rounded-lg` on everything; don't nest cards inside cards; don't stagger every section (one orchestrated reveal); don't add ALL-CAPS labels; don't build another lens badge.

## Fonts and Cloudflare
Fonts are self-hosted via `@fontsource-variable/{fraunces,hanken-grotesk,jetbrains-mono}` imported in `app/layout.tsx`: static woff2 assets served by Workers static assets, nothing bundled into the Worker and no runtime font fetch. Background motifs are CSS/inline SVG (no images). OG images use `next/og` with system serif and the shared parts in `components/brand/og-parts.tsx`.
