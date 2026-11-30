import { describe, expect, it } from 'vitest';
import { formatTaka, parseAmount } from './amount';

describe('parseAmount', () => {
  it('parses Bangla digits', () => {
    expect(parseAmount('৩৫০০')).toEqual({ ok: true, value: 3500 });
  });
  it('strips commas', () => {
    expect(parseAmount('3,500')).toEqual({ ok: true, value: 3500 });
  });
  it('handles Bangla digits with commas and decimals', () => {
    expect(parseAmount('৩,৫০০.৫০')).toEqual({ ok: true, value: 3500.5 });
  });
  it('allows the taka sign and surrounding spaces', () => {
    expect(parseAmount('৳ 3,500')).toEqual({ ok: true, value: 3500 });
    expect(parseAmount(' ৳3500 ')).toEqual({ ok: true, value: 3500 });
  });
  it('rejects misplaced commas and inner spaces', () => {
    for (const bad of ['1,2,3', ',,5', '1 2']) {
      expect(parseAmount(bad)).toEqual({ ok: false, error: 'invalid' });
    }
  });
  it('accepts Western and lakh grouping', () => {
    expect(parseAmount('1,234,567')).toEqual({ ok: true, value: 1234567 });
    expect(parseAmount('12,34,567')).toEqual({ ok: true, value: 1234567 });
    expect(parseAmount('১,০০,০০০')).toEqual({ ok: true, value: 100000 });
  });
  it('treats unicode minus and en dash as negative', () => {
    expect(parseAmount('\u221220')).toEqual({ ok: false, error: 'negative' });
    expect(parseAmount('\u201320')).toEqual({ ok: false, error: 'negative' });
  });
  it('rounds half up on the decimal string', () => {
    expect(parseAmount('1.005')).toEqual({ ok: true, value: 1.01 });
  });
  it('accepts a leading decimal point', () => {
    expect(parseAmount('.5')).toEqual({ ok: true, value: 0.5 });
  });
  it('rejects values above numeric(12,2)', () => {
    expect(parseAmount('10000000000')).toEqual({ ok: false, error: 'too_large' });
    expect(parseAmount('9999999999.99')).toEqual({ ok: true, value: 9999999999.99 });
  });
  it('rejects empty', () => {
    expect(parseAmount('')).toEqual({ ok: false, error: 'empty' });
    expect(parseAmount('  ')).toEqual({ ok: false, error: 'empty' });
  });
  it('rejects negative', () => {
    expect(parseAmount('-20')).toEqual({ ok: false, error: 'negative' });
  });
  it('rejects invalid', () => {
    expect(parseAmount('abc')).toEqual({ ok: false, error: 'invalid' });
    expect(parseAmount('1.2.3')).toEqual({ ok: false, error: 'invalid' });
  });
  it('rounds to 2 places', () => {
    expect(parseAmount('1.239')).toEqual({ ok: true, value: 1.24 });
  });
});

describe('formatTaka', () => {
  it('prefixes the taka sign in English', () => {
    expect(formatTaka(3500, 'en')).toBe('৳3,500');
  });
  it('uses Bangla digits in Bangla', () => {
    expect(formatTaka(3500, 'bn')).toBe('৳৩,৫০০');
  });
  it('puts the minus sign before the taka sign', () => {
    expect(formatTaka(-1500, 'bn')).toBe('−৳১,৫০০');
    expect(formatTaka(-1500, 'en')).toBe('−৳1,500');
  });
  it('never shows a negative zero', () => {
    expect(formatTaka(-0, 'bn')).toBe('৳০');
    expect(formatTaka(-2.84e-14, 'bn')).toBe('৳০');
    expect(formatTaka(-0.004, 'en')).toBe('৳0');
  });
});
