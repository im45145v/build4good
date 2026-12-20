import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PROJECT_STATUSES, STATUS_LABELS } from '@/lib/constants';
import { ALLOWED_TRANSITIONS } from '@/lib/lifecycle';

describe('status constants', () => {
  it('every status has a label and a transitions entry', () => {
    for (const s of PROJECT_STATUSES) {
      expect(STATUS_LABELS[s]).toBeTruthy();
      expect(ALLOWED_TRANSITIONS[s]).toBeDefined();
    }
    expect(Object.keys(STATUS_LABELS).sort()).toEqual([...PROJECT_STATUSES].sort());
    expect(Object.keys(ALLOWED_TRANSITIONS).sort()).toEqual([...PROJECT_STATUSES].sort());
  });

  it('transition targets are all valid statuses', () => {
    for (const targets of Object.values(ALLOWED_TRANSITIONS))
      for (const t of targets) expect(PROJECT_STATUSES).toContain(t);
  });

  it('SQL projects.status check matches PROJECT_STATUSES', () => {
    const sql = readFileSync(join(process.cwd(), 'supabase/migrations/0002_projects.sql'), 'utf8');
    const m = /create table public\.projects[\s\S]*?status text not null default 'idea'\s*check \(status in \(([^)]*)\)\)/.exec(sql);
    expect(m, 'projects.status check constraint not found').not.toBeNull();
    const sqlStatuses = [...m![1].matchAll(/'([^']+)'/g)].map((x) => x[1]);
    expect([...sqlStatuses].sort()).toEqual([...PROJECT_STATUSES].sort());
  });
});
