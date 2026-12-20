import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  availabilityFromHours, availabilityLabel, cleanInterests, INTEREST_TOPICS, linksToText, parseLinks,
  primaryLens, profileCompleteness, validateHandle, displayName, trustLabel,
} from '@/lib/people/profile';
import { badgeCount, groupLabel, notificationSentence, type NotificationRow } from '@/lib/people/notifications';
import { fitBand, listJoin, matchExplanation, matchReasons } from '@/lib/people/match';
import { ledgerSentence, summariseLedger } from '@/lib/people/ledger';
import { sanctionDays, roleOf, logActionLabel } from '@/lib/people/moderation';
import { errorCode, flashFrom } from '@/lib/people/flash';

describe('profile completeness', () => {
  it('is zero and not onboarded for an empty profile', () => {
    const c = profileCompleteness({ skillCount: 0 });
    expect(c.percent).toBe(0);
    expect(c.onboarded).toBe(false);
    expect(c.missing[0]).toMatch(/skill/i);
  });
  it('is onboarded once a skill and hours exist', () => {
    const c = profileCompleteness({ skillCount: 2, availability_hours_week: 3 });
    expect(c.onboarded).toBe(true);
    expect(c.percent).toBe(45);
  });
  it('reaches 100 with everything filled in', () => {
    const c = profileCompleteness({
      skillCount: 3, headline: 'Lawyer', bio: 'Hello', location: 'Lisbon', availability_hours_week: 2,
      links: [{ label: 'x', url: 'https://x.test' }], interests: ['health'],
    });
    expect(c.percent).toBe(100);
    expect(c.missing).toEqual([]);
  });
  it('ignores whitespace-only text', () => {
    expect(profileCompleteness({ skillCount: 0, headline: '   ' }).percent).toBe(0);
  });
});

describe('availability', () => {
  it('maps 0 hours to just looking', () => {
    expect(availabilityFromHours(0)).toEqual({ availability: 'limited', hours: 0 });
    expect(availabilityLabel('limited', 0)).toBe('Just looking around');
  });
  it('maps positive hours to open and clamps', () => {
    expect(availabilityFromHours(3)).toEqual({ availability: 'open', hours: 3 });
    expect(availabilityFromHours(500).hours).toBe(80);
    expect(availabilityFromHours(NaN).availability).toBe('limited');
  });
  it('labels states with plain text', () => {
    expect(availabilityLabel('open', 1)).toBe('Open, about 1 hour a week');
    expect(availabilityLabel('open', 5)).toBe('Open, about 5 hours a week');
    expect(availabilityLabel('closed', 5)).toBe('Heads-down');
    expect(availabilityLabel('limited', null)).toBe('Limited');
  });
});

describe('handles', () => {
  it('accepts valid handles and lowercases', () => {
    expect(validateHandle('@Meera-K')).toEqual({ ok: true, handle: 'meera-k' });
  });
  it('rejects short, odd and reserved handles', () => {
    expect(validateHandle('ab').ok).toBe(false);
    expect(validateHandle('-bad').ok).toBe(false);
    expect(validateHandle('has space').ok).toBe(false);
    const r = validateHandle('admin');
    expect(r.ok).toBe(false);
  });
});

describe('links and lenses', () => {
  it('parses "label | url" lines', () => {
    const { links, error } = parseLinks('Site | https://a.test\nhttps://www.b.test/x');
    expect(error).toBeUndefined();
    expect(links).toEqual([
      { label: 'Site', url: 'https://a.test' },
      { label: 'b.test', url: 'https://www.b.test/x' },
    ]);
    expect(linksToText(links)).toContain('Site | https://a.test');
  });
  it('rejects javascript: and more than 6 links', () => {
    expect(parseLinks('x | javascript:alert(1)').error).toBeTruthy();
    const many = Array.from({ length: 7 }, (_, i) => `https://e${i}.test`).join('\n');
    expect(parseLinks(many).error).toBeTruthy();
  });
  it('picks the primary lens by count then earliest skill', () => {
    expect(primaryLens([])).toBeNull();
    expect(primaryLens([
      { discipline_slug: 'design', created_at: '2026-01-02' },
      { discipline_slug: 'legal', created_at: '2026-01-01' },
    ])).toBe('legal');
    expect(primaryLens([
      { discipline_slug: 'design', created_at: '2026-01-02' },
      { discipline_slug: 'design', created_at: '2026-01-02' },
      { discipline_slug: 'legal', created_at: '2026-01-01' },
    ])).toBe('design');
  });
  it('names people without exposing email', () => {
    expect(displayName({ name: ' Asha ', handle: 'asha1' })).toBe('Asha');
    expect(displayName({ name: null, handle: 'asha1' })).toBe('asha1');
    expect(displayName({})).toBe('A member');
    expect(trustLabel(2)).toBe('Trusted');
    expect(trustLabel(9)).toBe('Steward');
  });
});

describe('interests stay in sync with migration 0013', () => {
  const sql = readFileSync(join(process.cwd(), 'supabase/migrations/0013_people_tweaks.sql'), 'utf8');
  const inSql = [...sql.match(/array\[([^\]]+)\]/)![1].matchAll(/'([a-z-]+)'/g)].map((m) => m[1]).sort();
  it('has the same slugs', () => {
    expect(INTEREST_TOPICS.map((t) => t.slug).sort()).toEqual(inSql);
  });
  it('cleans unknown and duplicate topics', () => {
    expect(cleanInterests(['health', 'health', 'nope'])).toEqual(['health']);
  });
});

const base: NotificationRow = {
  id: 1, type: 'reply', count: 1, read_at: null, created_at: '2026-01-01T10:00:00Z', data: {},
  actor: { name: 'Dev', handle: 'dev' }, project: { slug: 'food-rescue', title: 'Food rescue' }, thread_id: 't1',
};

describe('notification sentences', () => {
  it('describes a direct reply and links to the thread', () => {
    const s = notificationSentence({ ...base, data: { direct: true } });
    expect(s.text).toBe('Dev replied to you on Food rescue.');
    expect(s.href).toContain('/projects/food-rescue');
  });
  it('groups many replies', () => {
    expect(notificationSentence({ ...base, count: 3 }).text).toMatch(/^3 new replies in a thread on Food rescue/);
    expect(notificationSentence({ ...base, count: 1 }).text).toMatch(/replied in a thread you follow/);
  });
  it('falls back to "Someone" without an actor', () => {
    expect(notificationSentence({ ...base, actor: null, type: 'mention' }).text).toBe('Someone mentioned you on Food rescue.');
  });
  it('handles offer decisions and acceptance', () => {
    expect(notificationSentence({ ...base, type: 'offer_decided', data: { status: 'accepted' } }).tone).toBe('positive');
    expect(notificationSentence({ ...base, type: 'offer_decided', data: { status: 'declined' } }).text).toMatch(/not taken this time/);
    expect(notificationSentence({ ...base, type: 'answer_accepted' }).text).toMatch(/Accepted/);
  });
  it('uses the discipline label for endorsements and matches', () => {
    expect(notificationSentence({ ...base, type: 'endorsement' }, { disciplineLabel: 'Law & policy' }).text).toBe('Dev endorsed you for Law & policy.');
    expect(notificationSentence({ ...base, type: 'thread_match' }, { disciplineLabel: 'Design & UX' }).text).toMatch(/Design & UX input/);
  });
  it('explains moderation notices with a reason and appeal hint', () => {
    const s = notificationSentence({ ...base, type: 'moderation', actor: null, data: { status: 'hidden', reason: 'Off topic' } });
    expect(s.tone).toBe('notice');
    expect(s.text).toContain('Reason: Off topic');
    expect(s.text).toContain('appeal');
  });
  it('never throws on unknown kinds', () => {
    expect(notificationSentence({ ...base, type: 'mystery' }).text).toBeTruthy();
  });
  it('formats badges and groups by day', () => {
    expect(badgeCount(5)).toBe('5');
    expect(badgeCount(150)).toBe('99+');
    const now = new Date('2026-03-10T15:00:00');
    expect(groupLabel('2026-03-10T09:00:00', now)).toBe('Today');
    expect(groupLabel('2026-03-07T09:00:00', now)).toBe('This week');
    expect(groupLabel('2026-02-01T09:00:00', now)).toBe('Earlier');
  });
});

describe('match explanations', () => {
  it('lists matched skills then availability', () => {
    const t = matchExplanation({ matched_skills: ['GDPR', 'Contracts'], availability: 'open', availability_hours_week: 3 });
    expect(t).toBe('Has GDPR and Contracts. Open, about 3 hours a week.');
  });
  it('falls back to discipline overlap', () => {
    expect(matchReasons({ discipline_overlap: true, availability: 'closed' }, 'Law & policy')).toEqual(['Works in Law & policy']);
  });
  it('has a safe default and band names', () => {
    expect(matchExplanation({})).toBe('A possible fit for this need.');
    expect(fitBand(80)).toBe('strong');
    expect(fitBand(50)).toBe('good');
    expect(fitBand(null)).toBe('possible');
    expect(listJoin(['a', 'b', 'c'])).toBe('a, b and c');
  });
});

describe('ledger and moderation helpers', () => {
  it('writes ledger lines for non-code work', () => {
    expect(ledgerSentence({ id: '1', kind: 'answer_accepted', note: null, weight: 1, created_at: '', project: { slug: 'p', title: 'Food rescue' } }).text).toBe('Reply accepted on Food rescue');
    expect(ledgerSentence({ id: '2', kind: 'manual', note: 'Reviewed the privacy notice', weight: 1, created_at: '' }).text).toBe('Reviewed the privacy notice');
    const s = summariseLedger([{ kind: 'task_done' }, { kind: 'task_done' }, { kind: 'update_posted' }]);
    expect(s).toMatchObject({ needs: 2, updates: 1, total: 3 });
  });
  it('validates sanction durations', () => {
    expect(sanctionDays('warning', '7')).toBeNull();
    expect(sanctionDays('mute', '7')).toBe(7);
    expect(sanctionDays('suspend', 'forever')).toBeNull();
    expect(sanctionDays('mute', 'abc')).toBeUndefined();
    expect(sanctionDays('ban', '7')).toBeUndefined();
  });
  it('resolves roles and labels', () => {
    expect(roleOf({ is_admin: true })).toBe('admin');
    expect(roleOf({ is_moderator: true })).toBe('moderator');
    expect(roleOf(null)).toBeNull();
    expect(logActionLabel('auto_hold')).toMatch(/Auto-held/);
    expect(logActionLabel('some_new_action')).toBe('some new action');
  });
  it('maps database errors to safe codes', () => {
    expect(errorCode({ message: 'handle_changed_recently' })).toBe('handle_recent');
    expect(errorCode({ message: 'no_shared_context', code: '22023' })).toBe('no_shared_context');
    expect(errorCode({ code: 'RL001' })).toBe('rate_limited');
    expect(errorCode({ code: '42501' })).toBe('forbidden');
    expect(errorCode(null)).toBe('generic');
    expect(flashFrom({ error: 'nope' })?.kind).toBe('error');
    expect(flashFrom({ saved: 'profile' })?.text).toBe('Profile saved.');
    expect(flashFrom({})).toBeNull();
  });
});

describe('sanction activity', () => {
  it('treats revoked and ended sanctions as inactive', async () => {
    const { isSanctionActive } = await import('@/lib/people/moderation');
    const now = Date.parse('2026-01-10T00:00:00Z');
    expect(isSanctionActive({ ends_at: null }, now)).toBe(true);
    expect(isSanctionActive({ ends_at: '2026-01-11T00:00:00Z' }, now)).toBe(true);
    expect(isSanctionActive({ ends_at: '2026-01-09T00:00:00Z' }, now)).toBe(false);
    expect(isSanctionActive({ revoked_at: '2026-01-05T00:00:00Z', ends_at: null }, now)).toBe(false);
  });
});
