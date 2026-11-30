import { describe, expect, it } from 'vitest';
import { classify } from './classify';

describe('classify', () => {
  it('stops at not halal', () => {
    expect(classify({ halal: false })).toEqual({ status: 'not_halal' });
    expect(classify({ halal: false, risk: true, excess: false })).toEqual({ status: 'not_halal' });
  });
  it('asks risk first', () => {
    expect(classify({ halal: true })).toEqual({ status: 'needs_answer', next: 'risk' });
  });
  it('asks excess after a risk yes', () => {
    expect(classify({ halal: true, risk: true })).toEqual({ status: 'needs_answer', next: 'excess' });
  });
  it('classifies necessity', () => {
    expect(classify({ halal: true, risk: true, excess: false })).toEqual({
      status: 'classified',
      tier: 'necessity',
      excess: false,
    });
  });
  it('asks hardship after a risk no', () => {
    expect(classify({ halal: true, risk: false })).toEqual({ status: 'needs_answer', next: 'hardship' });
  });
  it('classifies need', () => {
    expect(classify({ halal: true, risk: false, hardship: true, excess: true })).toEqual({
      status: 'classified',
      tier: 'need',
      excess: true,
    });
  });
  it('asks excess after hardship', () => {
    expect(classify({ halal: true, risk: false, hardship: false })).toEqual({
      status: 'needs_answer',
      next: 'excess',
    });
  });
  it('classifies want', () => {
    expect(classify({ halal: true, risk: false, hardship: false, excess: false })).toEqual({
      status: 'classified',
      tier: 'want',
      excess: false,
    });
  });
});
