'use client';

import { useState, useTransition } from 'react';
import { Pencil, Plus, X } from 'lucide-react';
import { updateFactSheet } from '@/lib/actions/factsheet';

const MAX_CHIPS = 40;

function Chips({ items, empty }: { items: string[]; empty: string }) {
  if (items.length === 0)
    return <p className="text-sm text-muted-foreground">{empty}</p>;
  return (
    <ul className="flex flex-wrap gap-1.5">
      {items.map((item) => (
        <li
          key={item}
          className="rounded-full bg-secondary px-2.5 py-0.5 text-xs text-secondary-foreground"
        >
          {item}
        </li>
      ))}
    </ul>
  );
}

function ChipEditor({
  label,
  items,
  onChange,
  placeholder,
}: {
  label: string;
  items: string[];
  onChange: (next: string[]) => void;
  placeholder: string;
}) {
  const [draft, setDraft] = useState('');
  const id = `chip-${label.toLowerCase().replace(/\s+/g, '-')}`;

  function add() {
    const value = draft.trim().slice(0, 80);
    setDraft('');
    if (!value || items.includes(value) || items.length >= MAX_CHIPS) return;
    onChange([...items, value]);
  }

  return (
    <div>
      <div className="flex items-center justify-between">
        <label htmlFor={id} className="text-sm font-medium">
          {label}
        </label>
        <span className="text-xs text-muted-foreground">
          {items.length}/{MAX_CHIPS}
        </span>
      </div>
      <div className="mt-1.5 flex gap-2">
        <input
          id={id}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              add();
            }
          }}
          placeholder={placeholder}
          disabled={items.length >= MAX_CHIPS}
          className="h-8 min-w-0 flex-1 rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring"
        />
        <button
          type="button"
          onClick={add}
          className="inline-flex h-8 items-center gap-1 rounded-lg border border-border/70 px-2.5 text-xs text-muted-foreground transition-colors hover:text-foreground"
        >
          <Plus className="size-3.5" />
          Add
        </button>
      </div>
      {items.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {items.map((item) => (
            <li
              key={item}
              className="inline-flex items-center gap-1 rounded-full bg-secondary px-2.5 py-0.5 text-xs text-secondary-foreground"
            >
              {item}
              <button
                type="button"
                aria-label={`Remove ${item}`}
                onClick={() => onChange(items.filter((value) => value !== item))}
                className="rounded-full text-muted-foreground hover:text-foreground"
              >
                <X className="size-3" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function FactSheet({
  projectId,
  features,
  techStack,
  canEdit,
}: {
  projectId: string;
  features: string[];
  techStack: string[];
  canEdit: boolean;
}) {
  const [saved, setSaved] = useState({ features, techStack });
  const [editing, setEditing] = useState(false);
  const [draftFeatures, setDraftFeatures] = useState(features);
  const [draftTech, setDraftTech] = useState(techStack);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (!canEdit && features.length === 0 && techStack.length === 0) return null;

  function startEdit() {
    setDraftFeatures(saved.features);
    setDraftTech(saved.techStack);
    setError(null);
    setNote(null);
    setEditing(true);
  }

  function save() {
    const previous = saved;
    const optimistic = { features: draftFeatures, techStack: draftTech };
    setSaved(optimistic); // optimistic
    setEditing(false);
    setError(null);
    startTransition(async () => {
      try {
        const result = await updateFactSheet({
          projectId,
          features: draftFeatures,
          techStack: draftTech,
        });
        if (result?.error) {
          setSaved(previous); // rollback
          setEditing(true);
          setError(result.error);
        } else {
          setNote(result?.message ?? 'Saved.');
        }
      } catch {
        setSaved(previous);
        setEditing(true);
        setError('Could not save. Try again.');
      }
    });
  }

  return (
    <section aria-labelledby="factsheet-heading" className="mt-10">
      <div className="flex items-center justify-between gap-3">
        <h2 id="factsheet-heading" className="font-heading text-xl font-semibold">
          Fact sheet
        </h2>
        {canEdit && !editing && (
          <button
            type="button"
            onClick={startEdit}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border/70 px-2.5 py-1 text-xs text-muted-foreground transition-colors hover:text-foreground"
          >
            <Pencil className="size-3.5" />
            Edit
          </button>
        )}
      </div>

      {editing ? (
        <div className="mt-4 space-y-5 rounded-xl border border-border/70 bg-card/40 p-4">
          <ChipEditor
            label="Features"
            items={draftFeatures}
            onChange={setDraftFeatures}
            placeholder="e.g. Offline mode — press Enter to add"
          />
          <ChipEditor
            label="Tech stack"
            items={draftTech}
            onChange={setDraftTech}
            placeholder="e.g. Next.js — press Enter to add"
          />
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={save}
              disabled={pending}
              className="inline-flex h-8 items-center rounded-lg bg-primary px-3 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/80 disabled:opacity-60"
            >
              Save
            </button>
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="inline-flex h-8 items-center rounded-lg px-3 text-sm text-muted-foreground hover:text-foreground"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-4 grid gap-5 sm:grid-cols-2">
          <div>
            <h3 className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Features
            </h3>
            <Chips items={saved.features} empty="Nothing listed yet." />
          </div>
          <div>
            <h3 className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Tech stack
            </h3>
            <Chips items={saved.techStack} empty="Nothing listed yet." />
          </div>
        </div>
      )}
      <p role="status" aria-live="polite" className="sr-only">
        {pending ? 'Saving fact sheet' : (note ?? '')}
      </p>
      {error && !editing && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {error}
        </p>
      )}
    </section>
  );
}
