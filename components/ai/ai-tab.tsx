import { ShieldCheck } from 'lucide-react';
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
    <p className="flex items-start gap-2 text-xs text-muted-foreground">
      <ShieldCheck className="mt-0.5 size-3.5 shrink-0" aria-hidden />
      <span><strong className="font-semibold">AI-generated, not professional advice.</strong> {text}</span>
    </p>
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
    <header className="space-y-3 rounded-2xl border bg-card p-5">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-lg font-semibold">AI collaborators</h2>
        <AiBadge />
      </div>
      <p className="max-w-prose text-sm leading-relaxed text-muted-foreground">
        AI lenses add one perspective each: sharpening the problem, stress-testing it, spotting legal or accessibility questions.
        They never post as people, never vote, and never change anything on their own. Every suggestion waits for a maintainer to accept it.
      </p>
      <AiToggle projectId={project.id} enabled={enabled} canManage={canManage} />
    </header>
  );

  if (!enabled) {
    return (
      <div className="space-y-5">
        {header}
        {!canManage && (
          <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
            The maintainers have not invited AI collaborators to this idea.
          </p>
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
    <div className="space-y-8">
      {header}

      <RunPanel
        projectId={project.id} lenses={LENS_OPTIONS} signedIn={Boolean(userId)} canManage={canManage}
        blockedReason={blockedReason} activeRunId={active?.id ?? null}
      />

      {report && reportContent && (
        <section aria-labelledby="ai-report" className="space-y-4 rounded-2xl border bg-card p-5">
          <div className="flex flex-wrap items-center gap-2">
            <h2 id="ai-report" className="text-lg font-semibold">Incubation report</h2>
            <AiBadge />
            <span className="text-xs text-muted-foreground">{relativeTime(report.created_at)}{report.model ? ` \u00b7 ${report.model}` : ''}</span>
          </div>
          {report.hidden_at && (
            <p role="status" className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm">
              Held by safety checks and visible only to maintainers and moderators.
              {report.hidden_reason ? ` (${report.hidden_reason})` : ''}
            </p>
          )}
          <p className="leading-relaxed">{reportContent.summary}</p>
          {reportContent.headline_risks && reportContent.headline_risks.length > 0 && (
            <div>
              <h3 className="mb-1.5 text-sm font-semibold">Headline risks</h3>
              <ul className="list-disc space-y-1 pl-5 text-sm leading-relaxed">
                {reportContent.headline_risks.map((r, i) => <li key={i}>{r}</li>)}
              </ul>
            </div>
          )}
          <FlagList flags={report.safety_flags} />
          {reportContent.conflicts && reportContent.conflicts.length > 0 && (
            <div>
              <h3 className="mb-1.5 text-sm font-semibold">Where the lenses disagree</h3>
              <ul className="space-y-2 text-sm">
                {reportContent.conflicts.map((c, i) => (
                  <li key={i} className="rounded-lg border p-3"><strong>{c.topic}</strong>
                    <ul className="mt-1 list-disc pl-5">{c.views.map((v, j) => <li key={j}>{v}</li>)}</ul>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {reportContent.lenses && (
            <div>
              <h3 className="mb-1.5 text-sm font-semibold">Lenses in this report</h3>
              <ul className="flex flex-wrap gap-2 text-sm">
                {reportContent.lenses.map((l) => {
                  const n = lensName(l.lens);
                  return (
                    <li key={l.lens} className="flex items-center gap-1.5">
                      {l.status === 'succeeded' ? (
                        <a href={`#lens-${l.lens}`} className="underline-offset-4 hover:underline"><LensChip discipline={n.discipline} name={n.name} /></a>
                      ) : (
                        <span className="text-muted-foreground">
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
          <h2 id="ai-proposals" className="text-lg font-semibold">Proposals</h2>
          {canManage ? (
            <p className="text-sm text-muted-foreground">Accepting creates a normal record that you and the team own. Rejecting stops the AI from suggesting the same thing again.</p>
          ) : (
            <p className="text-sm text-muted-foreground">Maintainers decide which proposals become needs, milestones or questions.</p>
          )}
          {open.length > 0 && <ProposalList proposals={open} slug={project.slug} canManage={canManage} />}
          {decided.length > 0 && (
            <details className="text-sm">
              <summary className="min-h-9 cursor-pointer select-none py-1.5 font-medium">Decided ({decided.length})</summary>
              <div className="mt-2"><ProposalList proposals={decided} slug={project.slug} canManage={false} /></div>
            </details>
          )}
        </section>
      )}

      {lensOutputs.length > 0 && (
        <section aria-labelledby="ai-lenses" className="space-y-3">
          <h2 id="ai-lenses" className="text-lg font-semibold">Lens outputs</h2>
          <ul className="space-y-3">
            {lensOutputs.map((o) => {
              const def = lensDef(o.lens);
              const n = lensName(o.lens);
              return (
                <li key={o.id} id={`lens-${o.lens}`} className="scroll-mt-20 rounded-xl border bg-card">
                  <details open={lensOutputs.length === 1}>
                    <summary className="flex min-h-11 cursor-pointer flex-wrap items-center gap-2 px-4 py-3">
                      <LensChip discipline={n.discipline} name={n.name} />
                      <AiBadge />
                      <span className="text-xs text-muted-foreground">{relativeTime(o.created_at)}{o.model ? ` \u00b7 ${o.model}` : ''}</span>
                      {o.hidden_at && <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-xs">Held for review</span>}
                    </summary>
                    <div className="space-y-4 border-t px-4 py-4">
                      <p className="leading-relaxed">{String(o.content.summary ?? '')}</p>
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
          <h2 id="ai-history" className="text-lg font-semibold">Run history</h2>
          <ul className="divide-y rounded-xl border text-sm">
            {runs.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5">
                <span className="font-medium">{r.kind === 'incubation' ? 'Incubation' : lensName(r.lens ?? '').name}</span>
                <span className="text-muted-foreground">{r.status}{r.error_code ? ` (${r.error_code})` : ''}</span>
                <span className="ml-auto text-xs text-muted-foreground">
                  {relativeTime(r.created_at)}{r.model ? ` \u00b7 ${r.model}` : ''}
                  {r.tokens_in != null ? ` \u00b7 ${(r.tokens_in ?? 0) + (r.tokens_out ?? 0)} tokens` : ''}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {!report && lensOutputs.length === 0 && (
        <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
          No AI output yet. {userId ? 'Pick a lens above to get started.' : 'Sign in to ask a lens.'}
        </p>
      )}
    </div>
  );
}
