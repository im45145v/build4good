import { flashFrom } from '@/lib/people/flash';

export default function StatusBanner({ saved, error }: { saved?: string; error?: string }) {
  const f = flashFrom({ saved, error });
  if (!f) return null;
  return f.kind === 'error' ? (
    <p role="alert" className="mb-6 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{f.text}</p>
  ) : (
    <p role="status" className="mb-6 rounded-lg bg-primary/10 px-3 py-2 text-sm">{f.text}</p>
  );
}
