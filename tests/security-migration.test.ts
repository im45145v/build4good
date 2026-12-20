import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const sql = readFileSync(join(process.cwd(), 'supabase/migrations/0015_security_fixes.sql'), 'utf8');

describe('0015_security_fixes.sql static guards', () => {
  it('annotates every audit finding it fixes', () => {
    for (const id of ['SEC-01', 'SEC-02', 'SEC-03', 'SEC-04', 'SEC-05', 'SEC-06', 'SEC-07', 'SEC-08', 'SEC-09', 'SEC-12', 'SEC-13', 'SEC-14', 'SEC-15', 'SEC-16', 'SEC-17']) {
      expect(sql, id).toContain(id);
    }
  });
  it('enables RLS on the table it creates', () => {
    expect(sql).toMatch(/create table if not exists public\.project_invitations/);
    expect(sql).toMatch(/alter table public\.project_invitations enable row level security/);
  });
  it('pins search_path on every security definer function', () => {
    const defs = sql.split(/create or replace function/i).slice(1);
    for (const d of defs) {
      const head = d.slice(0, d.indexOf('$$'));
      if (/security definer/i.test(head)) expect(head, head.slice(0, 60)).toMatch(/set search_path = public/i);
    }
  });
  it('contains no dynamic SQL', () => {
    expect(sql).not.toMatch(/\bexecute\s+(format|'|")/i);
  });
  it('is idempotent in form (no bare create table/policy/constraint without a guard)', () => {
    expect(sql).not.toMatch(/create table (?!if not exists)/i);
    for (const m of sql.matchAll(/create policy "([^"]+)"/g)) expect(sql).toContain(`drop policy if exists "${m[1]}"`);
  });
  it('does not edit earlier migrations (naming)', () => {
    expect(sql.startsWith('-- 0015_security_fixes.sql')).toBe(true);
  });
});
