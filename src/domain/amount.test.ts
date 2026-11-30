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
  it('strips taka sign and spaces', () => {
    expect(parseAmount('৳ 1 200')).toEqual({ ok: true, value: 1200 });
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
});
