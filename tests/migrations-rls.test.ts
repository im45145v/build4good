import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const dir = join(process.cwd(), 'supabase/migrations');
const sql = readdirSync(dir)
  .filter((f) => f.endsWith('.sql'))
  .sort()
  .map((f) => readFileSync(join(dir, f), 'utf8'))
  .join('\n');

describe('migrations', () => {
  const created = [...sql.matchAll(/create table (?:if not exists )?public\.(\w+)/gi)].map((m) => m[1]);

  it('creates tables', () => expect(created.length).toBeGreaterThan(0));

  it.each([...new Set(created)])('public.%s has RLS enabled', (table) => {
    const re = new RegExp(`alter table (?:only )?public\\.${table}\\s+enable row level security`, 'i');
    expect(re.test(sql), `missing "alter table public.${table} enable row level security"`).toBe(true);
  });
});
