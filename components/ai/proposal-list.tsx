'use client';

import Link from 'next/link';
import { useState, useTransition } from 'react';
import { Check, Pencil, X } from 'lucide-react';
import { acceptProposal, rejectProposal } from '@/lib/actions/ai';
import { LensChip } from './lens-chip';

export type ProposalView = {
  id: string; kind: 'need' | 'milestone' | 'question' | 'risk'; title: string; detail: string; priority: number;
  sources: { id: string; name: string; discipline: string }[];
  state: 'proposed' | 'accepted' | 'rejected'; refType: string | null;
};

const KIND_LABEL = { need: 'Need', milestone: 'Milestone', question: 'Question', risk: 'Risk' } as const;
const KIND_HINT = {
  need: 'Accepting posts a real Need that people can offer to fill.',
  milestone: 'Accepting adds a milestone to the build plan.',
  question: 'Accepting opens a question thread in the forum.',
  risk: 'Accepting opens a discussion thread about this risk.',
} as const;

function ProposalRow({ p, slug, canManage }: { p: ProposalView; slug: string; canManage: boolean }) {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(p.title);
  const [detail, setDetail] = useState(p.detail);
  const [state, setState] = useState(p.state);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  function accept() {
    setMsg(null);
    start(async () => {
      const r = await acceptProposal(p.id, editing ? { title, detail } : undefined);
      if (r.error) setMsg({ ok: false, text: r.error });
      else { setState('accepted'); setEditing(false); setMsg({ ok: true, text: r.message ?? 'Accepted.' }); }
    });
  }
  function reject() {
    setMsg(null);
    start(async () => {
      const r = await rejectProposal(p.id);
      if (r.error) setMsg({ ok: false, text: r.error });
      else { setState('rejected'); setMsg({ ok: true, text: 'Rejected.' }); }
    });
  }

  const dest = p.refType === 'need' ? 'needs' : p.refType === 'milestone' ? 'build' : 'discussion';
  const btn = 'inline-flex min-h-9 items-center gap-1.5 rounded-lg border px-3 text-sm font-medium transition-colors disabled:opacity-50';
  return (
    <li className={`rounded-xl border p-4 ${state === 'rejected' ? 'opacity-60' : ''}`}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded bg-primary/10 px-1.5 py-0.5 text-xs font-semibold text-primary">{KIND_LABEL[p.kind]}</span>
        {p.sources.map((s) => <LensChip key={s.id} discipline={s.discipline} name={s.name} />)}
        {state === 'accepted' && (
          <Link href={`/projects/${slug}?tab=${dest}`} className="ml-auto text-xs font-medium text-primary underline-offset-4 hover:underline">
            Accepted: view
          </Link>
        )}
        {state === 'rejected' && <span className="ml-auto text-xs text-muted-foreground">Rejected</span>}
      </div>
      {editing ? (
        <div className="mt-3 space-y-2">
          <label className="block text-xs font-medium" htmlFor={`t-${p.id}`}>Title</label>
          <input id={`t-${p.id}`} value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)}
            className="h-10 w-full rounded-lg border border-input bg-transparent px-2.5 text-base md:text-sm" />
          <label className="block text-xs font-medium" htmlFor={`d-${p.id}`}>Details</label>
          <textarea id={`d-${p.id}`} value={detail} maxLength={400} rows={3} onChange={(e) => setDetail(e.target.value)}
            className="w-full rounded-lg border border-input bg-transparent px-2.5 py-2 text-base md:text-sm" />
        </div>
      ) : (
        <>
          <h4 className="mt-2 font-medium leading-snug">{p.title}</h4>
          {p.detail && <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{p.detail}</p>}
        </>
      )}
      {canManage && state === 'proposed' && (
        <div className="mt-3 space-y-2">
          <p className="text-xs text-muted-foreground">{KIND_HINT[p.kind]}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={accept} disabled={pending} className={`${btn} border-primary bg-primary text-primary-foreground hover:bg-primary/90`}>
              <Check className="size-4" aria-hidden /> {editing ? 'Save & accept' : 'Accept'}
            </button>
            {!editing && (
              <button type="button" onClick={() => setEditing(true)} disabled={pending} className={`${btn} hover:bg-muted`}>
                <Pencil className="size-4" aria-hidden /> Edit &amp; accept
              </button>
            )}
            <button type="button" onClick={reject} disabled={pending} className={`${btn} hover:bg-muted`}>
              <X className="size-4" aria-hidden /> Reject
            </button>
          </div>
        </div>
      )}
      {msg && <p role="status" className={`mt-2 text-xs ${msg.ok ? 'text-muted-foreground' : 'text-destructive'}`}>{msg.text}</p>}
    </li>
  );
}

export function ProposalList({ proposals, slug, canManage }: { proposals: ProposalView[]; slug: string; canManage: boolean }) {
  if (proposals.length === 0) return <p className="text-sm text-muted-foreground">No proposals yet.</p>;
  return (
    <ul className="space-y-3">
      {proposals.map((p) => <ProposalRow key={p.id} p={p} slug={slug} canManage={canManage} />)}
    </ul>
  );
}
