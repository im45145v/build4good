import type { Metadata } from 'next';
import Link from 'next/link';
import { revokeAttestation, verifyAttestation } from '@/lib/actions/moderation';
import { BadgeCheck, Check, X } from 'lucide-react';
import { btnDanger, btnGhost, btnPrimary, Card, Empty, fieldCls, Flash, ListHeading, PageHead, Row, Rows, When } from '@/components/admin/ui';
import ConfirmSubmit from '@/components/admin/confirm-submit';
import { Avatar } from '@/components/brand/avatar';
import { Chip } from '@/components/ui/chip';
import { requireAdminPage } from '../guard';

export const metadata: Metadata = { title: 'Credential verification — build4good' };

type Priv = { evidence_url: string | null; credential_ref: string | null };
type Row = {
  id: string; credential_type: string; title: string; issuer: string | null; jurisdiction: string | null;
  year_obtained: number | null; expires_on: string | null; status: string; created_at: string;
  member: { name: string | null; handle: string } | null;
  discipline: { label: string } | null;
  attestation_private: Priv | Priv[] | null;
};

export default async function AdminVerificationPage({ searchParams }: { searchParams: Promise<{ done?: string; error?: string }> }) {
  const sp = await searchParams;
  const { supabase } = await requireAdminPage('/admin/verification');
  const select =
    'id, credential_type, title, issuer, jurisdiction, year_obtained, expires_on, status, created_at, member:users!attestations_user_id_fkey(name, handle), discipline:disciplines(label), attestation_private(evidence_url, credential_ref)';
  const [pendingRes, verifiedRes] = await Promise.all([
    supabase.from('attestations').select(select).eq('status', 'pending_verification').order('created_at').limit(100),
    supabase.from('attestations').select(select).eq('status', 'verified').order('updated_at', { ascending: false }).limit(25),
  ]);
  const pending = (pendingRes.data ?? []) as unknown as Row[];
  const verified = (verifiedRes.data ?? []) as unknown as Row[];
  const priv = (r: Row): Priv | null => (Array.isArray(r.attestation_private) ? r.attestation_private[0] : r.attestation_private) ?? null;

  const head = (r: Row) => {
    const who = r.member ? (r.member.name ?? r.member.handle) : 'Unknown';
    return (
      <div className="flex gap-3">
        <Avatar seed={r.member?.handle ?? who} name={who} size={36} />
        <div className="grid min-w-0 gap-0.5">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-semibold">
            {r.title}
            <Chip tone="neutral" icon={<BadgeCheck aria-hidden />}>{r.credential_type}</Chip>
            {r.discipline?.label && <Chip tone="primary">{r.discipline.label}</Chip>}
          </p>
          <p className="text-sm text-ink-2">
            {r.member ? <Link href={`/u/${r.member.handle}`} className="font-medium text-primary hover:underline">{who}</Link> : who}
            {r.issuer ? `, ${r.issuer}` : ''}{r.jurisdiction ? `, ${r.jurisdiction}` : ''}{r.year_obtained ? `, ${r.year_obtained}` : ''}
          </p>
        </div>
      </div>
    );
  };

  return (
    <div>
      <PageHead title="Credential verification" count={pending.length}>
        A verified badge means an admin saw evidence. It never grants authority, and the advice disclaimer still applies.
      </PageHead>
      <Flash done={sp.done} error={sp.error} />
      <ListHeading count={pending.length}>Waiting for review</ListHeading>
      {pending.length === 0 ? <Empty>No credentials are waiting. Members submit them from their profile.</Empty> : (
        <ul className="grid gap-4">
          {pending.map((r) => {
            const p = priv(r);
            return (
              <Card key={r.id}>
                {head(r)}
                <p className="t-caption mt-3 text-ink-3">Requested <When iso={r.created_at} />{r.expires_on ? `, expires ${r.expires_on}` : ''}</p>
                <div className="mt-2 rounded-lg border-l-[3px] border-l-primary/50 bg-sunken p-3 text-sm">
                  {p?.evidence_url ? <a href={p.evidence_url} rel="noopener noreferrer nofollow" target="_blank" className="break-all font-medium text-primary hover:underline">{p.evidence_url}</a> : <span className="text-ink-2">No evidence link given.</span>}
                  {p?.credential_ref && <p className="t-caption mt-1 text-ink-3">Reference: {p.credential_ref}</p>}
                </div>
                <form action={verifyAttestation} className="mt-4 flex flex-wrap items-center gap-2">
                  <input type="hidden" name="attestation_id" value={r.id} />
                  <label className="sr-only" htmlFor={`n-${r.id}`}>Note</label>
                  <input id={`n-${r.id}`} name="note" maxLength={1000} placeholder="Private note (optional)" className={`${fieldCls} min-w-48 flex-1 sm:max-w-sm`} />
                  <button type="submit" name="verify" value="true" className={btnPrimary}><Check aria-hidden />Verify</button>
                  <button type="submit" name="verify" value="false" className={btnGhost}><X aria-hidden />Reject</button>
                </form>
              </Card>
            );
          })}
        </ul>
      )}

      <div className="mt-10">
        <ListHeading count={verified.length}>Recently verified</ListHeading>
        {verified.length === 0 ? <p className="t-small text-ink-3">Verified credentials will show here.</p> : (
          <Rows>
            {verified.map((r) => (
              <Row key={r.id} className="grid gap-3">
                {head(r)}
                <form action={revokeAttestation} className="flex flex-wrap items-center gap-2 sm:pl-12">
                  <input type="hidden" name="attestation_id" value={r.id} />
                  <label className="sr-only" htmlFor={`rv-${r.id}`}>Reason for revoking</label>
                  <input id={`rv-${r.id}`} name="reason" required minLength={3} maxLength={1000} placeholder="Reason for revoking" className={`${fieldCls} min-w-48 flex-1 sm:max-w-xs`} />
                  <ConfirmSubmit
                    triggerClassName={btnDanger}
                    label="Revoke"
                    title="Revoke this credential?"
                    description="The verified badge is removed from the member's profile straight away. They can submit it again with new evidence."
                    confirmLabel="Revoke credential"
                  />
                </form>
              </Row>
            ))}
          </Rows>
        )}
      </div>
    </div>
  );
}
