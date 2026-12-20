import type { Metadata } from 'next';
import { Bell, Download, Plus, Settings, Trash2 } from 'lucide-react';
import { DISCIPLINES } from '@/lib/disciplines';
import { PROJECT_STATUSES } from '@/lib/constants';
import { LensBadge } from '@/components/brand/lens-badge';
import { LensCoverageStrip, LensDots, LensGlyph, LensRing } from '@/components/brand/lens-motifs';
import { Avatar, AvatarStack } from '@/components/brand/avatar';
import { EmptyNeedsArt, EmptyPeopleArt, EmptyThreadsArt, ErrorArt, NoResultsArt } from '@/components/brand/illustrations';
import { BrandLockup, Logo } from '@/components/logo';
import { Button, IconButton } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox, Field, Input, Select, Switch, Textarea } from '@/components/ui/input';
import { Chip, StatusPill, Tag } from '@/components/ui/chip';
import { Meter, ProgressBar, Stat } from '@/components/ui/meter';
import { PageHeader, Section } from '@/components/ui/page-header';
import { EmptyState } from '@/components/ui/empty-state';
import { Alert } from '@/components/ui/alert';
import { CardSkeleton, Skeleton } from '@/components/ui/skeleton';
import { Breadcrumbs } from '@/components/ui/breadcrumbs';
import { Pagination } from '@/components/ui/pagination';
import { TabLinks } from '@/components/ui/tab-links';
import { Tooltip } from '@/components/ui/tooltip';
import { Kbd } from '@/components/ui/kbd';
import { Divider } from '@/components/ui/divider';
import { Prose } from '@/components/ui/prose';
import { Container } from '@/components/ui/layout';
import { Segmented } from '@/components/ui/segmented';
import { ChipRemoveDemo, DialogDemo, LoadingButtonDemo, SegmentedDemo, TabsDemo } from './demos';

export const metadata: Metadata = {
  title: 'Design system: build4good',
  description: 'Living style guide for the build4good design system.',
  robots: { index: false, follow: false },
};

function Spec({ id, title, note, children }: { id: string; title: string; note?: string; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="scroll-mt-24 grid gap-5 border-t border-dashed border-input pt-10">
      <div className="grid gap-1">
        <h2 id={`${id}-h`} className="t-h2">{title}</h2>
        {note && <p className="t-small max-w-[70ch] text-ink-2">{note}</p>}
      </div>
      {children}
    </section>
  );
}

const Row = ({ children, className = '' }: { children: React.ReactNode; className?: string }) => (
  <div className={`flex flex-wrap items-center gap-3 ${className}`}>{children}</div>
);
const Cap = ({ children }: { children: React.ReactNode }) => <p className="t-caption mb-2">{children}</p>;

const SURFACES = [
  ['paper', 'bg-paper', 'Page background'],
  ['surface', 'bg-surface', 'Cards'],
  ['raised', 'bg-raised', 'Raised / popovers'],
  ['sunken', 'bg-sunken', 'Wells, inputs bg'],
  ['muted', 'bg-muted', 'Muted fills'],
  ['accent', 'bg-accent', 'Hover tint'],
];
const INK = [
  ['ink', 'bg-ink', 'Text'],
  ['ink-2', 'bg-ink-2', 'Secondary text'],
  ['ink-3', 'bg-ink-3', 'Captions'],
  ['border', 'bg-border', 'Hairline'],
  ['input', 'bg-input', 'Input border'],
];
const BRAND = [
  ['primary', 'bg-primary', 'Primary action'],
  ['primary-soft', 'bg-primary-soft', 'Soft primary'],
  ['marker', 'bg-marker', 'Highlights'],
  ['marker-soft', 'bg-marker-soft', 'Soft marker'],
  ['success', 'bg-success', 'Success'],
  ['warning', 'bg-warning', 'Warning'],
  ['danger', 'bg-danger', 'Danger'],
  ['danger-soft', 'bg-danger-soft', 'Danger soft'],
];

function Swatches({ list }: { list: string[][] }) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
      {list.map(([n, cls, d]) => (
        <div key={n} className="overflow-hidden rounded-lg border border-border bg-card">
          <div className={`${cls} h-12 border-b border-border`} />
          <div className="px-2.5 py-1.5"><p className="text-sm font-semibold">{n}</p><p className="t-caption">{d}</p></div>
        </div>
      ))}
    </div>
  );
}

function Palette() {
  return (
    <div className="grid gap-6">
      <div><Cap>Surfaces</Cap><Swatches list={SURFACES} /></div>
      <div><Cap>Ink and lines</Cap><Swatches list={INK} /></div>
      <div><Cap>Brand and states</Cap><Swatches list={BRAND} /></div>
    </div>
  );
}

const SPECIMEN_LENSES = ['legal', 'architecture', 'software', 'health', 'design'];

export default function DesignPage() {
  return (
    <main className="page-shell">
      <Container className="grid gap-12">
        <PageHeader
          size="display"
          eyebrow="The Workshop Table"
          title="A design system for many hands around one idea"
          description="Warm paper, ink, a blueprint-indigo accent and a marigold marker. Sixteen discipline lenses are the brand colours. Everything below is live: toggle dark mode in the header to check both."
          actions={<><Button leadingIcon={<Download />} variant="outline">Tokens</Button><Button>Use the kit</Button></>}
          meta={<><LensCoverageStrip slugs={DISCIPLINES.map((d) => d.slug)} /><span>16 lenses, 7 statuses, 1 accent</span></>}
        />

        <nav aria-label="On this page" className="-mt-6 flex flex-wrap gap-2 text-sm">
          {['colour', 'type', 'shape', 'lenses', 'people', 'actions', 'forms', 'cards', 'status', 'nav', 'feedback', 'art', 'motion', 'prose', 'layout'].map((s) => (
            <a key={s} href={`#${s}`} className="rounded-full border border-border bg-card px-3 py-1 text-ink-2 hover:border-ring/60 hover:text-foreground">{s}</a>
          ))}
        </nav>

        <Spec id="colour" title="Colour" note="Light and dark are designed separately, not inverted. Tokens are CSS variables, so a wrapper with class dark previews dark anywhere.">
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-border bg-background p-5"><h3 className="t-h4 mb-4">Light</h3><Palette /></div>
            <div className="dark rounded-2xl border border-border bg-background p-5 text-foreground"><h3 className="t-h4 mb-4">Dark</h3><Palette /></div>
          </div>
        </Spec>

        <Spec id="type" title="Typography" note="Fraunces (soft, variable serif) for headings. Hanken Grotesk for text and UI. Tabular numerals for stats. Fluid clamp() sizes; body measure never exceeds 68ch.">
          <div className="grid gap-6 rounded-2xl border border-border bg-card p-6 sm:p-8">
            <div><Cap>t-display</Cap><p className="t-display">Ideas find their people</p></div>
            <div><Cap>t-h1</Cap><p className="t-h1">Forest greenness monitor</p></div>
            <div><Cap>t-h2</Cap><p className="t-h2">What would a planner add?</p></div>
            <div><Cap>t-h3</Cap><p className="t-h3">Three lenses weighed in this week</p></div>
            <div><Cap>t-h4 (Hanken Grotesk 650)</Cap><p className="t-h4">Decision: use open satellite tiles</p></div>
            <div><Cap>t-lead</Cap><p className="t-lead">A lawyer, a surveyor and a coder can each see a different problem in the same sentence. That is the point.</p></div>
            <div><Cap>t-body</Cap><p className="t-body max-w-[68ch]">Post what you want to exist. People with different skills answer from where they stand, and a team forms around the answers that stick. Body copy runs at 16px with a 1.65 line height and a measure under 68 characters.</p></div>
            <div><Cap>t-small / t-caption / t-eyebrow / t-num</Cap>
              <Row className="gap-x-8"><span className="t-small">Small text, 14px</span><span className="t-caption">Caption, 13px</span><span className="t-eyebrow">Eyebrow in sentence case</span><span className="t-num font-display text-3xl font-semibold">1,284 · 0123456789</span></Row>
            </div>
            <div><Cap>marker-underline</Cap><p className="t-h3">Every voice gets <span className="marker-underline">a seat at the table</span>.</p></div>
          </div>
        </Spec>

        <Spec id="shape" title="Radii, shadows, surfaces, motifs" note="Three radii: sm 0.45rem (inputs, chips), md 0.6rem (buttons), lg+ 0.75–1.05rem (cards, dialogs). Shadows are warm and layered. Motifs are CSS only.">
          <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {(['xs', 'sm', 'md', 'lg', 'xl'] as const).map((s) => (
              <div key={s} className="grid h-24 place-items-center rounded-xl border border-border bg-card text-sm font-semibold" style={{ boxShadow: `var(--shadow-${s})` }}>shadow-{s}</div>
            ))}
            <div className="grid h-24 place-items-center rounded-xl border border-border bg-sunken text-sm font-semibold">sunken</div>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="bg-dots mask-fade-b grid h-32 place-items-center rounded-xl border border-border text-sm font-semibold">bg-dots</div>
            <div className="bg-blueprint mask-fade-b grid h-32 place-items-center rounded-xl border border-border text-sm font-semibold">bg-blueprint</div>
            <div className="paper grid h-32 place-items-center rounded-xl text-sm font-semibold">paper (grain on body)</div>
          </div>
        </Spec>

        <Spec id="lenses" title="Lens motifs" note="The visual identity is the idea: many disciplines gathering. LensBadge is the one canonical badge. LensRing shows which of the 16 facets have contributed. All are server-rendered and carry text alternatives.">
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader><CardTitle>LensBadge</CardTitle><CardDescription>sizes sm / md / lg, variants soft / filled / outline</CardDescription></CardHeader>
              <CardContent className="grid gap-3">
                {(['soft', 'filled', 'outline'] as const).map((v) => (
                  <Row key={v}>{(['sm', 'md', 'lg'] as const).map((s) => <LensBadge key={s} slug="legal" size={s} variant={v} />)}<LensBadge slug="software" variant={v} /><LensBadge slug="health" variant={v} iconOnly /></Row>
                ))}
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle>Ring, dots, glyph</CardTitle><CardDescription>2 / 5 / 11 / 16 lenses contributed</CardDescription></CardHeader>
              <CardContent className="grid gap-4">
                <Row className="gap-6">
                  <LensRing slugs={[]} size={56} />
                  <LensRing slugs={['legal', 'design']} size={56} />
                  <LensRing slugs={SPECIMEN_LENSES} size={72} />
                  <LensRing slugs={DISCIPLINES.slice(0, 11).map((d) => d.slug)} size={96} />
                  <LensRing slugs={DISCIPLINES.map((d) => d.slug)} size={120} />
                </Row>
                <Row className="gap-6"><LensDots slugs={SPECIMEN_LENSES} /><LensDots slugs={DISCIPLINES.map((d) => d.slug)} max={6} size={28} /><LensGlyph slug="geospatial" size={36} /><LensGlyph slug="funding" size={36} solid /><LensRing slugs={SPECIMEN_LENSES} size={20} showCount={false} /></Row>
              </CardContent>
            </Card>
          </div>
          <div>
            <Cap>All 16 lenses, light and dark (AA-checked pairs from lib/disciplines.ts)</Cap>
            <div className="grid gap-4 lg:grid-cols-2">
              <div className="flex flex-wrap gap-2 rounded-2xl border border-border bg-background p-4">{DISCIPLINES.map((d) => <LensBadge key={d.slug} slug={d.slug} size="md" />)}</div>
              <div className="dark flex flex-wrap gap-2 rounded-2xl border border-border bg-background p-4">{DISCIPLINES.map((d) => <LensBadge key={d.slug} slug={d.slug} size="md" />)}</div>
            </div>
          </div>
        </Spec>

        <Spec id="people" title="Avatars" note="Deterministic gradient + pattern from the id or handle. A lens ring appears when the person has a primary lens. Broken images fall back to the generated art.">
          <Row className="gap-5">
            {['ada', 'kwame', 'asha', 'grace', 'jamal', 'meera', 'omar'].map((n, i) => (
              <Avatar key={n} seed={n} name={n[0].toUpperCase() + n.slice(1) + ' Test'} size={i === 0 ? 64 : 44} lens={DISCIPLINES[i * 2].slug} />
            ))}
            <Avatar seed="x" name="Plain Avatar" size={32} />
            <Avatar seed="broken" name="Broken Image" src="/nope.png" size={32} />
            <AvatarStack people={['ada', 'kwame', 'asha', 'grace', 'jamal', 'meera'].map((n) => ({ seed: n, name: n }))} max={4} />
          </Row>
        </Spec>

        <Spec id="actions" title="Buttons" note="Primary has a tactile pressed-key edge. One primary per view. Loading blocks clicks and sets aria-busy.">
          <div className="grid gap-4 lg:grid-cols-2">
            {[false, true].map((dark) => (
              <div key={String(dark)} className={`${dark ? 'dark text-foreground' : ''} grid gap-4 rounded-2xl border border-border bg-background p-5`}>
                <Row>
                  <Button>Post an idea</Button><Button variant="secondary">Secondary</Button><Button variant="outline">Outline</Button>
                  <Button variant="ghost">Ghost</Button><Button variant="danger" leadingIcon={<Trash2 />}>Delete</Button>
                  <Button variant="destructive">Soft danger</Button>
                  <span data-lens="legal" style={{ ['--lens-h' as string]: 262 } as React.CSSProperties}><Button variant="lens">Lens</Button></span>
                  <Button variant="link">Link</Button>
                </Row>
                <Row><Button size="xs">xs</Button><Button size="sm">sm</Button><Button>default</Button><Button size="lg">lg</Button><Button size="xl" trailingIcon={<Plus />}>xl</Button></Row>
                <Row><Button disabled>Disabled</Button><Button loading>Loading</Button><IconButton label="Notifications" variant="outline"><Bell /></IconButton><IconButton label="Settings"><Settings /></IconButton><IconButton label="Add" variant="primary" size="icon-lg"><Plus /></IconButton></Row>
              </div>
            ))}
          </div>
          <Row><LoadingButtonDemo /></Row>
        </Spec>

        <Spec id="forms" title="Forms" note="Native controls styled to the system, so they work without JavaScript and in plain GET filter forms.">
          <div className="grid gap-6 lg:grid-cols-2">
            <Card><CardContent className="grid gap-4">
              <Field label="Idea title" htmlFor="f-title" hint="Plain language beats clever."><Input id="f-title" placeholder="Community fridge routing" /></Field>
              <Field label="Summary" htmlFor="f-sum" required><Textarea id="f-sum" placeholder="What should exist, and who is it for?" /></Field>
              <Field label="Discipline" htmlFor="f-disc"><Select id="f-disc" defaultValue="legal">{DISCIPLINES.slice(0, 5).map((d) => <option key={d.slug} value={d.slug}>{d.label}</option>)}</Select></Field>
              <Field label="Contact email" htmlFor="f-err" error="Enter an email like name@example.org."><Input id="f-err" aria-invalid defaultValue="nope" /></Field>
              <Field label="Disabled" htmlFor="f-dis"><Input id="f-dis" disabled defaultValue="Locked" /></Field>
            </CardContent></Card>
            <Card><CardContent className="grid gap-5">
              <label className="flex items-center gap-3 text-sm"><Checkbox defaultChecked /> I can answer in 10 minutes</label>
              <label className="flex items-center gap-3 text-sm"><Checkbox /> Notify me of replies</label>
              <label className="flex items-center gap-3 text-sm"><Switch defaultChecked /> Weekly digest</label>
              <label className="flex items-center gap-3 text-sm"><Switch /> Quiet mode</label>
              <Segmented label="View" name="seg-static" defaultValue="grid" options={[{ value: 'grid', label: 'Grid' }, { value: 'list', label: 'List' }, { value: 'map', label: 'Map' }]} />
              <SegmentedDemo />
            </CardContent></Card>
          </div>
        </Spec>

        <Spec id="cards" title="Cards" note="Five weights, so a page has hierarchy instead of identical boxes. Interactive cards lift on hover; featured cards carry the marigold edge.">
          <div className="stagger grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {([['default', 'Default'], ['flat', 'Flat'], ['raised', 'Raised'], ['interactive', 'Interactive'], ['featured', 'Featured'], ['sunken', 'Sunken']] as const).map(([v, n]) => (
              <Card key={v} variant={v}>
                <CardHeader><CardTitle>{n} card</CardTitle><CardDescription>{v === 'interactive' ? 'Hover me' : 'Hairline, soft shadow'}</CardDescription></CardHeader>
                <CardContent className="flex items-center justify-between"><LensDots slugs={SPECIMEN_LENSES.slice(0, 4)} /><StatusPill status="active" /></CardContent>
              </Card>
            ))}
          </div>
          <Card variant="interactive" className="max-w-3xl">
            <CardContent className="flex items-center gap-4">
              <LensRing slugs={SPECIMEN_LENSES} size={56} />
              <div className="grid flex-1 gap-1"><p className="t-h4">Forest greenness monitor</p><p className="t-small text-ink-2">Track canopy health with open satellite data. Five lenses have weighed in.</p></div>
              <AvatarStack people={['ada', 'kwame', 'asha'].map((n) => ({ seed: n, name: n }))} />
            </CardContent>
          </Card>
        </Spec>

        <Spec id="status" title="Status, chips, tags, stats, meters" note="Every status pairs a distinct icon and hue.">
          <Row>{PROJECT_STATUSES.map((s) => <StatusPill key={s} status={s} />)}</Row>
          <div className="dark flex flex-wrap gap-3 rounded-2xl border border-border bg-background p-4">{PROJECT_STATUSES.map((s) => <StatusPill key={s} status={s} size="md" />)}</div>
          <Row>
            <Chip>Neutral</Chip><Chip tone="primary">Primary</Chip><Chip tone="marker">Marker</Chip><Chip tone="success">Success</Chip><Chip tone="warning">Warning</Chip><Chip tone="danger">Danger</Chip>
            <Tag>food</Tag><Tag>civic-tech</Tag><ChipRemoveDemo />
          </Row>
          <div className="grid gap-6 rounded-2xl border border-border bg-card p-6 sm:grid-cols-3">
            <Stat label="Lenses engaged" value="11" hint="of 16 disciplines" />
            <Stat label="Upvotes" value="2 / 3" hint="one more promotes to Needs repo" />
            <div className="grid content-center gap-3"><ProgressBar label="Milestones" value={62} /><Meter label="Upvotes toward repo" value={2} steps={3} tone="marker" /><ProgressBar label="Shipped" value={100} tone="success" size="sm" /></div>
          </div>
        </Spec>

        <Spec id="nav" title="Navigation primitives">
          <div className="grid gap-6">
            <Breadcrumbs items={[{ label: 'Ideas', href: '/' }, { label: 'Forest greenness monitor', href: '#' }, { label: 'Needs' }]} />
            <TabsDemo />
            <TabLinks label="Route tabs" tabs={[{ href: '#', label: 'Discussion', count: 24, active: true }, { href: '#', label: 'Needs', count: 6 }, { href: '#', label: 'Team' }, { href: '#', label: 'Updates' }]} />
            <Pagination page={4} totalPages={12} hrefFor={(p) => `#p${p}`} />
            <Row><Kbd>⌘</Kbd><Kbd>K</Kbd><span className="text-sm text-ink-2">to search</span></Row>
            <Divider label="or continue with email" />
          </div>
        </Spec>

        <Spec id="feedback" title="Feedback">
          <div className="grid gap-3 lg:grid-cols-2">
            <Alert kind="info" title="Peer input, not professional advice">Replies from lawyers, doctors and financial pros are opinions from volunteers.</Alert>
            <Alert kind="success" title="Need claimed">We will remind you in a week.</Alert>
            <Alert kind="warning" title="This idea is paused">The team is not taking new contributors right now.</Alert>
            <Alert kind="danger" title="Could not post the reply" action={<Button size="xs" variant="outline">Try again</Button>}>Your session expired. Sign in and send it again.</Alert>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"><CardSkeleton /><CardSkeleton /><div className="grid gap-2 rounded-xl border border-border bg-card p-4"><Skeleton className="h-8 w-1/2" /><Skeleton /><Skeleton className="w-3/4" /></div></div>
          <Row><Tooltip label="Ten minutes or less"><Button variant="outline">Hover or focus me</Button></Tooltip><Tooltip label="Opens settings" side="bottom"><IconButton label="Settings"><Settings /></IconButton></Tooltip></Row>
          <DialogDemo />
        </Spec>

        <Spec id="art" title="Illustrations and empty states" note="Spot art in lens colours. EmptyState pairs one with what is missing and the one action to take.">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
            {[EmptyThreadsArt, EmptyNeedsArt, EmptyPeopleArt, NoResultsArt, ErrorArt].map((A, i) => (
              <div key={i} className="rounded-xl border border-border bg-card p-3"><A title={['Empty threads', 'Empty needs', 'Empty people', 'No results', 'Error'][i]} /></div>
            ))}
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <EmptyState art="needs" title="No open needs right now" description="When a team asks for a legal read or a map review, it lands here." action={<Button>Post an idea</Button>} />
            <EmptyState art="error" title="We could not load this page" description="Something broke on our side. Refresh in a minute, or go back to the ideas list." action={<Button variant="outline">Refresh</Button>} />
          </div>
        </Spec>

        <Spec id="motion" title="Motion" note="CSS only, short and purposeful, all disabled under prefers-reduced-motion. One staggered reveal per page, hover lift on interactive cards, pressed-key buttons.">
          <div className="stagger grid gap-3 sm:grid-cols-4">
            {[1, 2, 3, 4].map((n) => <div key={n} className="grid h-20 place-items-center rounded-xl border border-border bg-card text-sm font-semibold">stagger {n}</div>)}
          </div>
          <Row><div className="lift grid h-20 w-40 place-items-center rounded-xl border border-border bg-card text-sm font-semibold">.lift (hover)</div><Logo className="size-14 animate-[float-y_3s_ease-in-out_infinite]" /></Row>
        </Spec>

        <Spec id="prose" title="Prose" note="For rendered markdown-lite: threads, updates, about text.">
          <Prose className="rounded-2xl border border-border bg-card p-6 sm:p-8">
            <h3>Decision: use open satellite tiles</h3>
            <p>After three replies from the <a href="#">geospatial</a> and <a href="#">legal</a> lenses, the team settled on open tiles. Licences matter because the output will be republished.</p>
            <ul><li>Sentinel-2 for canopy greenness</li><li>OpenStreetMap for base layers</li><li>A <code>CC-BY</code> attribution footer</li></ul>
            <blockquote>If the licence is unclear, the map cannot ship.</blockquote>
          </Prose>
        </Spec>

        <Spec id="layout" title="Layout" note="reading 68ch, content 1120px, wide 1280px. Cards grid auto-fills at 19rem. Detail pages use a sticky 20rem rail from lg.">
          <div className="layout-rail rounded-2xl border border-dashed border-input p-4">
            <Section level={3} title="Section heading" description="Optional description." action={<a href="#layout" className="text-primary">View all</a>}><Skeleton /><Skeleton className="w-2/3" /></Section>
            <div className="rail-sticky grid gap-3 rounded-xl border border-border bg-card p-4"><p className="t-h4">Sticky rail</p><p className="t-small text-ink-2">Stays in view while the main column scrolls (lg and up).</p><BrandLockup /></div>
          </div>
        </Spec>
      </Container>
    </main>
  );
}
