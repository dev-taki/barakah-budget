import { describe, expect, it } from 'vitest';
import { QUESTION_SOURCES } from './sources';

describe('QUESTION_SOURCES', () => {
  it('has all seven entries', () => {
    expect(Object.keys(QUESTION_SOURCES).sort()).toEqual(
      ['affordTwice', 'excess', 'halal', 'hardship', 'order', 'risk', 'want'],
    );
  });
  it('marks affordTwice as the app’s own rule with no citation', () => {
    expect(QUESTION_SOURCES.affordTwice.isOwnRule).toBe(true);
    expect(QUESTION_SOURCES.affordTwice.citation).toBeUndefined();
    expect(QUESTION_SOURCES.halal.citation).toContain('2:168');
  });
  it('cites every other entry', () => {
    for (const [k, v] of Object.entries(QUESTION_SOURCES)) {
      if (k !== 'affordTwice') expect(v.citation?.length).toBeGreaterThan(0);
    }
  });
});
