import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DISCIPLINES, THREAD_KINDS } from '@/lib/disciplines';

const sql = readFileSync(new URL('../supabase/seed.sql', import.meta.url), 'utf8');

function block(startMarker: string, endMarker: string): string {
  const a = sql.indexOf(startMarker);
  const b = sql.indexOf(endMarker, a);
  expect(a, `missing ${startMarker}`).toBeGreaterThan(-1);
  expect(b, `missing ${endMarker}`).toBeGreaterThan(a);
  return sql.slice(a, b);
}

const threadBlock = block('insert into seed_threads values', 'insert into public.threads');
const postBlock = block('insert into seed_posts values', '-- level 1: replies');

const threads = [...threadBlock.matchAll(/^ \('([a-z0-9-]+)', (\d+), '([a-z_]+)', '/gm)].map((m) => ({
  key: m[1],
  project: Number(m[2]),
  type: m[3],
}));
const posts = [...postBlock.matchAll(/^ \('([a-z0-9_]+)','([a-z0-9-]+)',(null|'[a-z0-9_]+'),(\d+),'([a-z-]+)','([a-z]+)',/gm)].map((m) => ({
  key: m[1],
  thread: m[2],
  parent: m[3] === 'null' ? null : m[3].slice(1, -1),
  author: Number(m[4]),
  lens: m[5],
  kind: m[6],
}));

describe('seed.sql community data', () => {
  it('parses a realistic amount of threads and replies', () => {
    expect(threads.length).toBeGreaterThanOrEqual(30);
    expect(posts.length).toBeGreaterThanOrEqual(60);
    // the regex must not silently skip rows: count the quoted-key starts
    expect((threadBlock.match(/^ \('/gm) ?? []).length).toBe(threads.length);
    expect((postBlock.match(/^ \('/gm) ?? []).length).toBe(posts.length);
  });

  it('has unique thread and post keys', () => {
    expect(new Set(threads.map((t) => t.key)).size).toBe(threads.length);
    expect(new Set(posts.map((p) => p.key)).size).toBe(posts.length);
  });

  it('uses valid thread types and covers every kind', () => {
    for (const t of threads) expect(THREAD_KINDS as readonly string[]).toContain(t.type);
    for (const kind of THREAD_KINDS) expect(threads.some((t) => t.type === kind), kind).toBe(true);
  });

  it('gives all 12 new ideas at least one thread', () => {
    for (let n = 101; n <= 112; n++) {
      expect(threads.some((t) => t.project === n), `idea ${n}`).toBe(true);
    }
    // every other visible idea gets a kickoff thread
    expect(sql).toContain("'Kickoff: what would help this idea most?'");
  });

  it('replies reference existing threads; nesting is one level and never under the OP', () => {
    const byKey = new Map(posts.map((p) => [p.key, p]));
    const threadKeys = new Set(threads.map((t) => t.key));
    for (const p of posts) {
      expect(threadKeys.has(p.thread), `${p.key} -> thread ${p.thread}`).toBe(true);
      if (p.parent) {
        const parent = byKey.get(p.parent);
        expect(parent, `${p.key} parent ${p.parent}`).toBeDefined();
        expect(parent!.parent, `${p.key} must reply to a top-level reply`).toBeNull();
        expect(parent!.thread).toBe(p.thread);
      }
    }
  });

  it('only uses known lenses and demo people (1..29)', () => {
    const lenses = new Set(DISCIPLINES.map((d) => d.slug));
    for (const p of posts) {
      expect(lenses.has(p.lens), `${p.key} lens ${p.lens}`).toBe(true);
      expect(p.author).toBeGreaterThanOrEqual(1);
      expect(p.author).toBeLessThanOrEqual(29);
    }
  });

  it('answers only live in question-like threads', () => {
    const type = new Map(threads.map((t) => [t.key, t.type]));
    for (const p of posts.filter((x) => x.kind === 'answer')) {
      expect(['question', 'expert_wanted', 'critique_request']).toContain(type.get(p.thread));
      expect(p.parent).toBeNull();
    }
  });

  it('spans every one of the 16 lenses in replies', () => {
    const used = new Set(posts.map((p) => p.lens));
    for (const d of DISCIPLINES) expect(used.has(d.slug), d.slug).toBe(true);
  });

  it('includes the showcase pieces: legal reply, accepted answer, pinned decision, retro, held post, mute', () => {
    expect(posts.some((p) => p.lens === 'legal' && p.kind === 'answer')).toBe(true);
    expect(sql).toMatch(/accepted_post_id = pg_temp\.k\('post', v\.pkey\)/);
    expect(threadBlock).toMatch(/'Decision: [^']+', \d+, \d+, true,/);
    expect(threads.filter((t) => t.type === 'retro').length).toBeGreaterThanOrEqual(2);
    expect(sql).toContain("'held-casey'");
    expect(sql).toMatch(/'mute'/);
  });

  it('keeps accepted answers inside their thread', () => {
    const m = sql.match(/\(values\n([\s\S]*?)\) as v\(tkey, pkey, age_h\)/);
    expect(m).not.toBeNull();
    const pairs = [...m![1].matchAll(/\('([a-z0-9-]+)','([a-z0-9_]+)',\d+\)/g)];
    expect(pairs.length).toBeGreaterThanOrEqual(8);
    const byKey = new Map(posts.map((p) => [p.key, p]));
    for (const [, t, p] of pairs) expect(byKey.get(p)?.thread, `${p} in ${t}`).toBe(t);
  });

  it('is written to be re-runnable', () => {
    // inserts guarded by a BEFORE trigger must also have a NOT EXISTS guard
    expect(sql).toMatch(/not exists \(select 1 from public\.posts x where x\.id = pg_temp\.k\('post', p\.pkey\)\)/);
    expect(sql).toMatch(/not exists \(select 1 from public\.offers x/);
    expect(sql).toMatch(/not exists \(select 1 from public\.project_needs x/);
    expect(sql).not.toMatch(/\bdelete from\b/i);
  });
});
