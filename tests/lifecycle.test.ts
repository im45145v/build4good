import { describe, expect, it } from 'vitest';
import {
  ALLOWED_TRANSITIONS,
  nextStatuses,
  transitionError,
  validateTransition,
} from '@/lib/lifecycle';
import { PROJECT_STATUSES } from '@/lib/constants';

describe('lifecycle transition matrix', () => {
  for (const from of PROJECT_STATUSES) {
    for (const to of PROJECT_STATUSES) {
      const expected = from !== to && ALLOWED_TRANSITIONS[from].includes(to);
      it(`${from} -> ${to} is ${expected ? 'allowed' : 'rejected'}`, () => {
        expect(validateTransition(from, to)).toBe(expected);
        expect(transitionError(from, to) === null).toBe(expected);
      });
    }
  }

  it('archived is terminal', () => {
    expect(nextStatuses('archived')).toEqual([]);
  });

  it('never lists self-transitions', () => {
    for (const s of PROJECT_STATUSES) expect(ALLOWED_TRANSITIONS[s]).not.toContain(s);
  });

  it('unknown statuses have no transitions', () => {
    expect(nextStatuses('bogus')).toEqual([]);
    expect(validateTransition('bogus', 'idea')).toBe(false);
    expect(validateTransition('idea', 'bogus')).toBe(false);
  });

  it('error message names both states', () => {
    expect(transitionError('idea', 'shipped')).toContain('"idea"');
    expect(transitionError('idea', 'shipped')).toContain('"shipped"');
  });
});
