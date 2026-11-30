export type ParseAmountResult =
  | { ok: true; value: number }
  | { ok: false; error: 'empty' | 'invalid' | 'negative' };

const BANGLA_ZERO = 0x09e6;

function toAsciiDigits(input: string): string {
  return input.replace(/[০-৯]/g, (ch) => String(ch.charCodeAt(0) - BANGLA_ZERO));
}

export function parseAmount(input: string): ParseAmountResult {
  const cleaned = toAsciiDigits(input).replace(/[,৳\s]/g, '');
  if (cleaned === '') return { ok: false, error: 'empty' };
  if (cleaned.startsWith('-')) return { ok: false, error: 'negative' };
  if (!/^(\d+\.?\d*|\.\d+)$/.test(cleaned)) return { ok: false, error: 'invalid' };
  const value = Math.round(Number(cleaned) * 100) / 100;
  if (!Number.isFinite(value)) return { ok: false, error: 'invalid' };
  return { ok: true, value };
}

export function formatTaka(value: number, locale: 'bn' | 'en'): string {
  const tag = locale === 'bn' ? 'bn-BD' : 'en-BD';
  const body = new Intl.NumberFormat(tag, { maximumFractionDigits: 2 }).format(value);
  return `৳${body}`;
}
