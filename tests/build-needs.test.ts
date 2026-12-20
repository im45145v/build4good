import { describe, expect, it } from 'vitest';
import {
  decodeOfferMessage,
  effectiveNeedStatus,
  encodeOfferMessage,
  fitsLens,
  fitsTime,
  needSize,
  pastHalfway,
  sizeFromHours,
  sizeRange,
  windowDaysLeft,
  windowEndsAt,
} from '@/lib/build/needs';
import { decodeCursor, encodeCursor } from '@/lib/build/cursor';

describe('need sizing', () => {
  it('maps hours to S/M/L/XL', () => {
    expect(sizeFromHours(1)).toBe('S');
    expect(sizeFromHours(3)).toBe('M');
    expect(sizeFromHours(8)).toBe('L');
    expect(sizeFromHours(13)).toBe('XL');
    expect(sizeFromHours(null)).toBeNull();
    expect(sizeFromHours(0)).toBeNull();
  });
  it('derives effort from total, weekly x duration, or weekly', () => {
    expect(needSize({ est_hours_total: 8 })).toBe('L');
    expect(needSize({ est_hours_week: 3, duration_weeks: 4 })).toBe('L');
    expect(needSize({ est_hours_week: 1 })).toBe('S');
  });
  it('size ranges tile the hour line without gaps', () => {
    expect(sizeRange('S')).toEqual({ min: 1, max: 1 });
    expect(sizeRange('M')).toEqual({ min: 2, max: 4 });
    expect(sizeRange('L')).toEqual({ min: 5, max: 12 });
    expect(sizeRange('XL')).toEqual({ min: 13, max: null });
  });
});

describe('status and windows', () => {
  const now = Date.parse('2026-06-10T00:00:00Z');
  it('treats expired open needs as closed', () => {
    expect(effectiveNeedStatus('open', '2026-06-01T00:00:00Z', now)).toBe('closed');
    expect(effectiveNeedStatus('open', '2026-07-01T00:00:00Z', now)).toBe('open');
    expect(effectiveNeedStatus('filled', '2026-06-01T00:00:00Z', now)).toBe('filled');
  });
  it('computes window end, days left and halfway', () => {
    const start = '2026-06-01T00:00:00Z';
    expect(windowEndsAt(start, '2w').toISOString()).toBe('2026-06-15T00:00:00.000Z');
    expect(windowDaysLeft(start, '2w', now)).toBe(5);
    expect(windowDaysLeft(start, '1w', now)).toBe(0);
    expect(pastHalfway(start, '2w', now)).toBe(true);
    expect(pastHalfway(start, '1m', Date.parse('2026-06-10T00:00:00Z'))).toBe(false);
  });
});

describe('offer message encoding', () => {
  it('round-trips tags and note', () => {
    const m = encodeOfferMessage({ note: 'I reviewed three of these', gentle: true, window: '2w' });
    expect(m).toBe('[gentle][window:2w] I reviewed three of these');
    expect(decodeOfferMessage(m)).toEqual({ note: 'I reviewed three of these', gentle: true, window: '2w' });
  });
  it('uses a default note long enough for the database check', () => {
    const m = encodeOfferMessage({});
    expect(m.length).toBeGreaterThanOrEqual(10);
    expect(decodeOfferMessage(m)).toEqual({ note: m, gentle: false, window: null });
  });
  it('caps the note at 280 characters', () => {
    const d = decodeOfferMessage(encodeOfferMessage({ note: 'x'.repeat(500) }));
    expect(d.note).toHaveLength(280);
  });
});

describe('fit checks', () => {
  it('needs availability and enough hours', () => {
    expect(fitsTime({ est_hours_week: 3 }, { availability: 'open', availability_hours_week: 5 })).toBe(true);
    expect(fitsTime({ est_hours_week: 6 }, { availability: 'open', availability_hours_week: 5 })).toBe(false);
    expect(fitsTime({ est_hours_week: 1 }, { availability: 'closed', availability_hours_week: 5 })).toBe(false);
    expect(fitsTime({ est_hours_week: 1 }, null)).toBe(false);
  });
  it('matches lenses by discipline id', () => {
    expect(fitsLens({ discipline_id: 2 }, { disciplineIds: [1, 2] })).toBe(true);
    expect(fitsLens({ discipline_id: 3 }, { disciplineIds: [1, 2] })).toBe(false);
  });
});

describe('keyset cursor', () => {
  const ts = '2026-06-10T12:00:00.123456+00:00';
  const id = '0f8fad5b-d9cb-469f-a165-70867728950e';
  it('round-trips', () => {
    expect(decodeCursor(encodeCursor(ts, id))).toEqual({ createdAt: ts, id });
  });
  it('rejects tampered cursors', () => {
    expect(decodeCursor('nope')).toBeNull();
    expect(decodeCursor(encodeCursor('1); drop table', id))).toBeNull();
    expect(decodeCursor(encodeCursor(ts, 'not-a-uuid'))).toBeNull();
    expect(decodeCursor(null)).toBeNull();
  });
});
