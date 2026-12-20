'use client';

import { useState } from 'react';
import { Bell, Heart, Lightbulb, MessageSquare, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Segmented } from '@/components/ui/segmented';
import { Tabs } from '@/components/ui/tabs';
import { Chip } from '@/components/ui/chip';

export function DialogDemo() {
  const [dialog, setDialog] = useState(false);
  const [sheet, setSheet] = useState(false);
  return (
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" onClick={() => setDialog(true)}>Open dialog</Button>
      <Button variant="outline" onClick={() => setSheet(true)}>Open sheet</Button>
      <Dialog
        open={dialog}
        onClose={() => setDialog(false)}
        title="Claim this need?"
        description="You will get a quiet reminder in a week. You can release it any time."
        footer={<><Button variant="ghost" onClick={() => setDialog(false)}>Not now</Button><Button onClick={() => setDialog(false)}>Claim need</Button></>}
      >
        <p className="text-sm text-ink-2">Needs are small and bounded: about an hour of your attention, framed as peer input.</p>
      </Dialog>
      <Dialog open={sheet} onClose={() => setSheet(false)} title="Filters" variant="sheet" footer={<Button onClick={() => setSheet(false)}>Show results</Button>}>
        <p className="text-sm text-ink-2">Sheets hold secondary controls without leaving the page.</p>
      </Dialog>
    </div>
  );
}

export function SegmentedDemo() {
  const [v, setV] = useState('hot');
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Segmented label="Sort" name="demo-sort" value={v} onChange={setV} options={[{ value: 'hot', label: 'Hot' }, { value: 'new', label: 'New' }, { value: 'open', label: 'Needs help', count: 6 }]} />
      <span className="text-sm text-ink-2">Selected: <b className="text-foreground">{v}</b></span>
    </div>
  );
}

export function TabsDemo() {
  return (
    <Tabs
      label="Demo tabs"
      tabs={[
        { id: 'a', label: 'Discussion', count: 24, icon: <MessageSquare aria-hidden />, content: <p className="text-sm text-ink-2">Threads from every discipline, newest decisions first.</p> },
        { id: 'b', label: 'Needs', count: 6, icon: <Lightbulb aria-hidden />, content: <p className="text-sm text-ink-2">Small, claimable asks that turn goodwill into work.</p> },
        { id: 'c', label: 'Team', icon: <Heart aria-hidden />, content: <p className="text-sm text-ink-2">Who is building this, and in which role.</p> },
      ]}
    />
  );
}

export function ChipRemoveDemo() {
  const [items, setItems] = useState(['Legal', 'Maps', 'Accessibility']);
  return (
    <div className="flex flex-wrap items-center gap-2">
      {items.map((i) => <Chip key={i} tone="primary" onRemove={() => setItems((x) => x.filter((y) => y !== i))}>{i}</Chip>)}
      {items.length === 0 && <Button size="xs" variant="outline" leadingIcon={<Plus />} onClick={() => setItems(['Legal', 'Maps', 'Accessibility'])}>Reset</Button>}
    </div>
  );
}

export function LoadingButtonDemo() {
  const [l, setL] = useState(false);
  return (
    <Button
      loading={l}
      leadingIcon={<Bell />}
      onClick={() => { setL(true); setTimeout(() => setL(false), 1600); }}
    >
      {l ? 'Saving' : 'Click to load'}
    </Button>
  );
}
