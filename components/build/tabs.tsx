// STUB — owned by the Build agent (needs / team / build / updates tabs).
// Contract: each tab is an async server component taking TabProps.
export type TabProps = {
  project: { id: string; slug: string; title: string; status: string };
  userId: string | null;
  canManage: boolean;
};

export async function NeedsTab(_props: TabProps) { return null; }
export async function TeamTab(_props: TabProps) { return null; }
export async function BuildTab(_props: TabProps) { return null; }
export async function UpdatesTab(_props: TabProps) { return null; }
