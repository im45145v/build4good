import type { Metadata } from 'next';
import Link from 'next/link';
import { revokeAttestation, verifyAttestation } from '@/lib/actions/moderation';
import { btnDanger, btnGhost, btnPrimary, Card, Empty, fieldCls, Flash, PageHead, When } from '@/components/admin/ui';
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

  const head = (r: Row) => (
    <>
      <p className="font-medium">
        {r.title}
        <span className="ml-2 text-xs font-normal text-muted-foreground">{r.credential_type} · {r.discipline?.label}</span>
      </p>
      <p className="text-sm text-muted-foreground">
        {r.member ? <Link href={`/u/${r.member.handle}`} className="text-primary hover:underline">{r.member.name ?? r.member.handle}</Link> : 'Unknown'}
        {r.issuer ? ` · ${r.issuer}` : ''}{r.jurisdiction ? ` · ${r.jurisdiction}` : ''}{r.year_obtained ? ` · ${r.year_obtained}` : ''}
      </p>
    </>
  );

  return (
    <div className="py-8">
      <PageHead title="Credential verification">
        A verified badge means an admin saw evidence. It never grants authority, and the advice disclaimer still applies.
      </PageHead>
      <Flash done={sp.done} error={sp.error} />
      <h2 className="mb-3 text-sm font-medium uppercase tracking-wide text-muted-foreground">Waiting ({pending.length})</h2>
      {pending.length === 0 ? <Empty>No credentials are waiting for review.</Empty> : (
        <ul className="flex flex-col gap-4">
          {pending.map((r) => {
            const p = priv(r);
            return (
              <Card key={r.id}>
                {head(r)}
                <p className="mt-2 text-xs text-muted-foreground">Requested <When iso={r.created_at} />{r.expires_on ? ` · expires ${r.expires_on}` : ''}</p>
                <div className="mt-2 rounded-xl bg-muted/50 p-3 text-sm">
                  {p?.evidence_url ? <a href={p.evidence_url} rel="noopener noreferrer nofollow" target="_blank" className="break-all text-primary hover:underline">{p.evidence_url}</a> : <span className="text-muted-foreground">No evidence link given.</span>}
                  {p?.credential_ref && <p className="mt-1 text-xs text-muted-foreground">Reference: {p.credential_ref}</p>}
                </div>
                <form action={verifyAttestation} className="mt-3 flex flex-wrap items-end gap-2">
                  <input type="hidden" name="attestation_id" value={r.id} />
                  <label className="sr-only" htmlFor={`n-${r.id}`}>Note</label>
                  <input id={`n-${r.id}`} name="note" maxLength={1000} placeholder="Private note (optional)" className={`${fieldCls} w-60`} />
                  <button type="submit" name="verify" value="true" className={btnPrimary}>Verify</button>
                  <button type="submit" name="verify" value="false" className={btnGhost}>Reject</button>
                </form>
              </Card>
            );
          })}
        </ul>
      )}

      <h2 className="mb-3 mt-10 text-sm font-medium uppercase tracking-wide text-muted-foreground">Recently verified ({verified.length})</h2>
      {verified.length === 0 ? <p className="text-sm text-muted-foreground">None yet.</p> : (
        <ul className="flex flex-col gap-3">
          {verified.map((r) => (
            <Card key={r.id} className="p-4">
              {head(r)}
              <form action={revokeAttestation} className="mt-2 flex flex-wrap items-end gap-2">
                <input type="hidden" name="attestation_id" value={r.id} />
                <label className="sr-only" htmlFor={`rv-${r.id}`}>Reason for revoking</label>
                <input id={`rv-${r.id}`} name="reason" required minLength={3} maxLength={1000} placeholder="Reason for revoking" className={`${fieldCls} w-60`} />
                <button type="submit" className={btnDanger}>Revoke</button>
              </form>
            </Card>
          ))}
        </ul>
      )}
    </div>
  );
}
