'use client';

import Link from 'next/link';
import { useState, useTransition } from 'react';
import { Check, CircleHelp, Flag, Hand, Pencil, TriangleAlert, X } from 'lucide-react';
import { cn } from 'cn';
import { Button } from '@/components/ui/button';
import { fieldCls } from '@/components/build/ui';
import { acceptProposal, rejectProposal } from '@/lib/actions/ai';
import { LensChip } from './lens-chip';

export type ProposalView = {
  id: string; kind: 'need' | 'milestone' | 'question' | 'risk'; title: string; detail: string; priority: number;
  sources: { id: string; name: string; discipline: string }[];
  state: 'proposed' | 'accepted' | 'rejected'; refType: string | null;
};

const KIND_LABEL = { need: 'Need', milestone: 'Milestone', question: 'Question', risk: 'Risk' } as const;
const KIND_STYLE = {
  need: { Icon: Hand, cls: 'bg-primary-soft text-primary-soft-foreground' },
  milestone: { Icon: Flag, cls: 'bg-success-soft text-success' },
  question: { Icon: CircleHelp, cls: 'bg-marker-soft text-foreground' },
  risk: { Icon: TriangleAlert, cls: 'bg-warning-soft text-warning' },
} as const;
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
  const K = KIND_STYLE[p.kind];
  return (
    <li className={cn('flex flex-col rounded-xl border border-border bg-card p-4 shadow-xs', state === 'rejected' && 'opacity-60', state === 'accepted' && 'border-success/40')}>
      <div className="flex flex-wrap items-center gap-2">
        <span className={cn('inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-semibold', K.cls)}><K.Icon aria-hidden className="size-3.5" />{KIND_LABEL[p.kind]}</span>
        {p.sources.map((s) => <LensChip key={s.id} discipline={s.discipline} name={s.name} />)}
        {state === 'accepted' && (
          <Link href={`/projects/${slug}?tab=${dest}`} className="ml-auto text-xs font-semibold text-success underline-offset-4 hover:underline">
            Accepted: view
          </Link>
        )}
        {state === 'rejected' && <span className="ml-auto text-xs text-ink-2">Rejected</span>}
      </div>
      {editing ? (
        <div className="mt-3 space-y-2">
          <label className="block text-xs font-semibold" htmlFor={`t-${p.id}`}>Title</label>
          <input id={`t-${p.id}`} value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} className={fieldCls} />
          <label className="block text-xs font-semibold" htmlFor={`d-${p.id}`}>Details</label>
          <textarea id={`d-${p.id}`} value={detail} maxLength={400} rows={3} onChange={(e) => setDetail(e.target.value)} className={fieldCls} />
        </div>
      ) : (
        <>
          <h4 className="t-h4 mt-2.5">{p.title}</h4>
          {p.detail && <p className="mt-1 text-sm leading-relaxed text-ink-2">{p.detail}</p>}
        </>
      )}
      {canManage && state === 'proposed' && (
        <div className="mt-auto space-y-2 pt-3">
          <p className="text-xs text-ink-3">{KIND_HINT[p.kind]}</p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={accept} disabled={pending} leadingIcon={<Check />}>
              {editing ? 'Save & accept' : 'Accept'}
            </Button>
            {!editing && (
              <Button size="sm" variant="outline" onClick={() => setEditing(true)} disabled={pending} leadingIcon={<Pencil />}>
                Edit &amp; accept
              </Button>
            )}
            <Button size="sm" variant="ghost" onClick={reject} disabled={pending} leadingIcon={<X />}>
              Reject
            </Button>
          </div>
        </div>
      )}
      {msg && <p role="status" className={`mt-2 text-xs ${msg.ok ? 'text-ink-2' : 'text-destructive'}`}>{msg.text}</p>}
    </li>
  );
}

export function ProposalList({ proposals, slug, canManage }: { proposals: ProposalView[]; slug: string; canManage: boolean }) {
  if (proposals.length === 0) return <p className="text-sm text-ink-2">No proposals yet.</p>;
  return (
    <ul className="grid gap-3 md:grid-cols-2">
      {proposals.map((p) => <ProposalRow key={p.id} p={p} slug={slug} canManage={canManage} />)}
    </ul>
  );
}
