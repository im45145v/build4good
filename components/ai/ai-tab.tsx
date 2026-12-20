import { Ban, CheckCheck as HandCheck, ShieldCheck, Sparkles, TriangleAlert, Vote } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { EmptyState } from '@/components/ui/empty-state';
import { LensGlyph, LensDots } from '@/components/brand/lens-motifs';
import { lensStyle } from '@/components/brand/lens-icons';
import { createClient } from '@/lib/supabase/server';
import type { TabProps } from '@/components/build/tabs';
import { aiDisabledByEnv, readConfig } from '@/lib/ai/provider';
import { resolveProviders } from '@/lib/ai/orchestrator';
import { DEFAULT_INCUBATION_LENSES, LENS_DEFS, SYNTH_DISCLAIMER, lensDef } from '@/lib/ai/prompts';
import { LENS_IDS } from '@/lib/ai/schemas';
import { aiErrorMessage } from '@/lib/ai/errors';
import { relativeTime } from '@/components/project/time';
import { AiToggle, RunPanel, type LensOption } from './ai-controls';
import { ContentView, FlagList } from './content-view';
import { AiBadge, LensChip } from './lens-chip';
import { OutputActions } from './output-actions';
import { ProposalList, type ProposalView } from './proposal-list';

type Out = {
  id: string; run_id: string; lens: string; model: string | null; content: Record<string, unknown>;
  safety_flags: { code: string; note: string }[]; hidden_at: string | null; hidden_reason: string | null; created_at: string;
};
type ProposalRow = {
  id: string; kind: ProposalView['kind']; title: string; detail: string; priority: number; sources: string[];
  state: ProposalView['state']; created_ref_type: string | null; lens: string | null;
};
type RunRow = { id: string; kind: string; lens: string | null; status: string; error_code: string | null; model: string | null; tokens_in: number | null; tokens_out: number | null; created_at: string };

const LENS_OPTIONS: LensOption[] = LENS_IDS.map((id) => ({
  id, name: LENS_DEFS[id].name, blurb: LENS_DEFS[id].blurb, discipline: LENS_DEFS[id].discipline,
  defaultOn: DEFAULT_INCUBATION_LENSES.includes(id),
}));

function lensName(id: string): { name: string; discipline: string } {
  if (id === 'synthesizer') return { name: 'Incubation report', discipline: 'project-mgmt' };
  const d = lensDef(id);
  return d ? { name: d.name, discipline: d.discipline } : { name: id, discipline: 'general' };
}

function findActiveRun(runs: RunRow[]): RunRow | undefined {
  const now = Date.now();
  return runs.find((r) => ['queued', 'running'].includes(r.status) && now - new Date(r.created_at).getTime() < 150_000);
}

function Disclaimer({ text }: { text: string }) {
  return (
    <div className="flex items-start gap-2 rounded-lg border border-dashed border-input bg-sunken px-3 py-2 text-xs text-ink-2">
      <ShieldCheck className="mt-0.5 size-3.5 shrink-0" aria-hidden />
      <p>
        <strong className="font-semibold text-foreground">AI-generated &middot; not professional advice.</strong> {text}
      </p>
    </div>
  );
}

export async function AiTab({ project, userId, canManage }: TabProps) {
  const supabase = await createClient();
  const cfg = readConfig();

  const [{ data: proj }, { data: settings }] = await Promise.all([
    supabase.from('projects').select('ai_enabled').eq('id', project.id).maybeSingle(),
    supabase.from('ai_settings').select('enabled, provider').eq('id', true).maybeSingle(),
  ]);
  const enabled = Boolean(proj?.ai_enabled);

  const header = (
    <header className="relative overflow-hidden rounded-2xl border border-border bg-raised p-5 shadow-sm sm:p-6">
      <div aria-hidden className="pointer-events-none absolute -left-8 -top-8 size-32 rounded-full bg-primary/10 blur-2xl" />
      <div className="relative grid gap-4">
        <div className="flex items-start gap-3">
          <span aria-hidden className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <Sparkles className="size-5" />
          </span>
          <div className="grid gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="t-h2">AI collaborators</h2>
              <AiBadge />
            </div>
            <p className="t-small max-w-[62ch] text-ink-2">
              AI lenses add one perspective each: sharpening the problem, stress-testing it, spotting legal or accessibility questions.
            </p>
          </div>
        </div>
        <ul className="flex flex-wrap gap-2 text-xs font-medium">
          {[
            [Ban, 'Never posts as a person'],
            [Vote, 'Never votes'],
            [HandCheck, 'Waits for a maintainer to accept'],
          ].map(([I, t]) => {
            const Icon = I as typeof Ban;
            return (
              <li key={t as string} className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1 text-ink-2">
                <Icon aria-hidden className="size-3.5 text-primary" />
                {t as string}
              </li>
            );
          })}
        </ul>
        <AiToggle projectId={project.id} enabled={enabled} canManage={canManage} />
      </div>
    </header>
  );

  if (!enabled) {
    return (
      <div className="space-y-5">
        {header}
        {!canManage && (
          <EmptyState compact art="threads" title="No AI collaborators here" description="The maintainers have not invited AI collaborators to this idea." />
        )}
      </div>
    );
  }

  // Availability / quota messaging
  let blockedReason: string | null = null;
  if (aiDisabledByEnv(cfg.env) || settings?.enabled === false) blockedReason = 'AI collaborators are paused right now. Existing reports stay visible.';
  else if (!resolveProviders(cfg, (settings?.provider as string | undefined) ?? 'auto')) blockedReason = 'AI is unavailable on this deployment right now. Existing reports stay visible.';
  if (!blockedReason && userId) {
    const { data: gate } = await supabase.rpc('ai_run_gate', { p_project_id: project.id });
    if (gate === 'budget') blockedReason = 'AI is resting for today. It comes back after 00:00 UTC.';
    else if (gate === 'project_limit') blockedReason = 'This idea has used its AI runs for today. Try again tomorrow.';
    else if (gate === 'paused') blockedReason = 'AI collaborators are paused right now.';
  }

  const [outsRes, propsRes, runsRes] = await Promise.all([
    supabase.from('ai_outputs')
      .select('id, run_id, lens, model, content, safety_flags, hidden_at, hidden_reason, created_at')
      .eq('project_id', project.id).order('created_at', { ascending: false }).limit(40),
    supabase.from('ai_proposals')
      .select('id, kind, title, detail, priority, sources, state, created_ref_type, lens')
      .eq('project_id', project.id).order('created_at', { ascending: false }).limit(80),
    userId
      ? supabase.from('ai_runs')
        .select('id, kind, lens, status, error_code, model, tokens_in, tokens_out, created_at')
        .eq('project_id', project.id).is('parent_run_id', null).order('created_at', { ascending: false }).limit(8)
      : Promise.resolve({ data: [] as RunRow[] }),
  ]);
  const outputs = (outsRes.data ?? []) as Out[];
  const proposalRows = (propsRes.data ?? []) as ProposalRow[];
  const runs = (runsRes.data ?? []) as RunRow[];

  const report = outputs.find((o) => o.lens === 'synthesizer') ?? null;
  const latestByLens = new Map<string, Out>();
  for (const o of outputs) if (o.lens !== 'synthesizer' && !latestByLens.has(o.lens)) latestByLens.set(o.lens, o);
  const lensOutputs = [...latestByLens.values()];

  let ratings = new Map<string, number>();
  if (userId && outputs.length) {
    const { data: fb } = await supabase.from('ai_feedback').select('output_id, rating').in('output_id', outputs.map((o) => o.id));
    ratings = new Map(((fb ?? []) as { output_id: string; rating: number }[]).map((f) => [f.output_id, f.rating]));
  }

  const active = findActiveRun(runs);

  const toView = (p: ProposalRow): ProposalView => ({
    id: p.id, kind: p.kind, title: p.title, detail: p.detail, priority: p.priority,
    sources: (p.sources?.length ? p.sources : p.lens ? [p.lens] : []).filter((s) => s !== 'synthesizer').map((s) => ({ id: s, ...lensName(s) })),
    state: p.state, refType: p.created_ref_type,
  });
  const open = proposalRows.filter((p) => p.state === 'proposed').sort((a, b) => a.priority - b.priority).map(toView);
  const decided = proposalRows.filter((p) => p.state !== 'proposed').slice(0, 10).map(toView);

  const reportContent = report?.content as (Record<string, unknown> & {
    summary?: string; headline_risks?: string[]; conflicts?: { topic: string; views: string[] }[];
    lenses?: { lens: string; status: string; error_code: string | null; output_id: string | null; hidden: boolean }[];
  }) | undefined;

  return (
    <div className="space-y-10">
      {header}

      <RunPanel
        projectId={project.id} lenses={LENS_OPTIONS} signedIn={Boolean(userId)} canManage={canManage}
        blockedReason={blockedReason} activeRunId={active?.id ?? null}
      />

      {report && reportContent && (
        <section aria-labelledby="ai-report" className="space-y-5 rounded-2xl border border-border bg-raised p-5 shadow-md sm:p-7">
          <div className="flex flex-wrap items-center gap-2">
            <h2 id="ai-report" className="t-h2">Incubation report</h2>
            <AiBadge />
            <span className="t-caption">{relativeTime(report.created_at)}{report.model ? ` \u00b7 ${report.model}` : ''}</span>
            {reportContent.lenses && <LensDots className="ml-auto" size={26} slugs={reportContent.lenses.filter((l) => l.status === 'succeeded').map((l) => lensName(l.lens).discipline)} />}
          </div>
          {report.hidden_at && (
            <Alert kind="warning" title="Held by safety checks">
              Visible only to maintainers and moderators.{report.hidden_reason ? ` (${report.hidden_reason})` : ''}
            </Alert>
          )}
          <p className="t-lead max-w-[62ch] text-foreground">{reportContent.summary}</p>
          {reportContent.headline_risks && reportContent.headline_risks.length > 0 && (
            <div className="rounded-xl border border-warning/30 bg-warning-soft/60 p-4">
              <h3 className="t-h4 mb-2 flex items-center gap-2"><TriangleAlert aria-hidden className="size-4 text-warning" />Headline risks</h3>
              <ul className="list-disc space-y-1 pl-5 text-sm leading-relaxed">
                {reportContent.headline_risks.map((r, i) => <li key={i}>{r}</li>)}
              </ul>
            </div>
          )}
          <FlagList flags={report.safety_flags} />
          {reportContent.conflicts && reportContent.conflicts.length > 0 && (
            <div>
              <h3 className="t-h4 mb-2">Where the lenses disagree</h3>
              <ul className="grid gap-2 text-sm sm:grid-cols-2">
                {reportContent.conflicts.map((c, i) => (
                  <li key={i} className="rounded-lg border border-border bg-card p-3"><strong>{c.topic}</strong>
                    <ul className="mt-1 list-disc pl-5 text-ink-2">{c.views.map((v, j) => <li key={j}>{v}</li>)}</ul>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {reportContent.lenses && (
            <div>
              <h3 className="t-h4 mb-2">Lenses in this report</h3>
              <ul className="flex flex-wrap gap-2 text-sm">
                {reportContent.lenses.map((l) => {
                  const n = lensName(l.lens);
                  return (
                    <li key={l.lens} className="flex items-center gap-1.5">
                      {l.status === 'succeeded' ? (
                        <a href={`#lens-${l.lens}`} className="underline-offset-4 hover:underline"><LensChip discipline={n.discipline} name={n.name} /></a>
                      ) : (
                        <span className="text-ink-2">
                          <LensChip discipline={n.discipline} name={n.name} className="opacity-60" />{' '}
                          {l.status === 'skipped' ? 'skipped to stay within budget' : `unavailable (${aiErrorMessage(l.error_code).toLowerCase().replace(/\.$/, '')})`}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
          <Disclaimer text={SYNTH_DISCLAIMER} />
          <OutputActions outputId={report.id} canManage={canManage} signedIn={Boolean(userId)} initialRating={ratings.get(report.id) ?? null} />
        </section>
      )}

      {(open.length > 0 || decided.length > 0) && (
        <section aria-labelledby="ai-proposals" className="space-y-3">
          <div>
            <h2 id="ai-proposals" className="t-h2">Proposals <span className="t-num text-base font-normal text-ink-3">{open.length}</span></h2>
            <p className="t-small text-ink-2">
              {canManage
                ? 'Accepting creates a normal record that you and the team own. Rejecting stops the AI from suggesting the same thing again.'
                : 'Maintainers decide which proposals become needs, milestones or questions.'}
            </p>
          </div>
          {open.length > 0 && <ProposalList proposals={open} slug={project.slug} canManage={canManage} />}
          {decided.length > 0 && (
            <details className="text-sm">
              <summary className="min-h-9 cursor-pointer select-none py-1.5 font-semibold">Decided ({decided.length})</summary>
              <div className="mt-2"><ProposalList proposals={decided} slug={project.slug} canManage={false} /></div>
            </details>
          )}
        </section>
      )}

      {lensOutputs.length > 0 && (
        <section aria-labelledby="ai-lenses" className="space-y-3">
          <h2 id="ai-lenses" className="t-h2">Lens outputs</h2>
          <ul className="grid gap-3">
            {lensOutputs.map((o) => {
              const def = lensDef(o.lens);
              const n = lensName(o.lens);
              return (
                <li key={o.id} id={`lens-${o.lens}`} style={lensStyle(n.discipline)} className="scroll-mt-20 overflow-hidden rounded-xl border border-border border-l-4 border-l-[hsl(var(--lens-h)_55%_50%)] bg-card shadow-xs">
                  <details open={lensOutputs.length === 1}>
                    <summary className="flex min-h-14 cursor-pointer flex-wrap items-center gap-2.5 px-4 py-3">
                      <LensGlyph slug={n.discipline} size={32} />
                      <span className="t-h4">{n.name}</span>
                      <AiBadge />
                      <span className="t-caption">{relativeTime(o.created_at)}{o.model ? ` \u00b7 ${o.model}` : ''}</span>
                      {o.hidden_at && <span className="rounded-full bg-warning-soft px-2 py-0.5 text-xs font-semibold text-warning">Held for review</span>}
                    </summary>
                    <div className="space-y-4 border-t border-dashed border-input px-4 py-4">
                      <p className="max-w-[68ch] leading-relaxed">{String(o.content.summary ?? '')}</p>
                      <FlagList flags={o.safety_flags} />
                      <ContentView content={o.content} />
                      <Disclaimer text={String(o.content.disclaimer ?? def?.disclaimer ?? '')} />
                      <OutputActions outputId={o.id} canManage={canManage} signedIn={Boolean(userId)} initialRating={ratings.get(o.id) ?? null} />
                    </div>
                  </details>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {runs.length > 0 && (
        <section aria-labelledby="ai-history" className="space-y-2">
          <h2 id="ai-history" className="t-h3">Run history</h2>
          <ul className="divide-y divide-dashed divide-input rounded-xl border border-border bg-card text-sm">
            {runs.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5">
                <span className="font-semibold">{r.kind === 'incubation' ? 'Incubation' : lensName(r.lens ?? '').name}</span>
                <span className={r.status === 'failed' ? 'text-destructive' : 'text-ink-2'}>{r.status}{r.error_code ? ` (${r.error_code})` : ''}</span>
                <span className="t-num ml-auto text-xs text-ink-3">
                  {relativeTime(r.created_at)}{r.model ? ` \u00b7 ${r.model}` : ''}
                  {r.tokens_in != null ? ` \u00b7 ${(r.tokens_in ?? 0) + (r.tokens_out ?? 0)} tokens` : ''}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {!report && lensOutputs.length === 0 && (
        <EmptyState compact art="threads" title="No AI output yet" description={userId ? 'Pick lenses above and incubate the idea to get started.' : 'Sign in to ask a lens.'} />
      )}
    </div>
  );
}
