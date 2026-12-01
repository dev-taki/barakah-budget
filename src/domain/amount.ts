export type ParseAmountResult =
  | { ok: true; value: number }
  | { ok: false; error: 'empty' | 'invalid' | 'negative' | 'too_large' };

const BANGLA_ZERO = 0x09e6;
const MAX_CENTS = 999999999999n; // numeric(12,2): 9,999,999,999.99

// Plain digits, Western grouping (1,234,567) or South Asian lakh grouping (12,34,567).
const NUMBER = /^(?:(\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})+,\d{3})(?:\.(\d*))?|\.(\d+))$/;

export function toAsciiDigits(input: string): string {
  return input.replace(/[\u09E6-\u09EF]/g, (ch) => String(ch.charCodeAt(0) - BANGLA_ZERO));
}

export function parseAmount(input: string): ParseAmountResult {
  let rest = toAsciiDigits(input).trim();
  if (rest === '') return { ok: false, error: 'empty' };
  let negative = false;
  if (/^[-\u2212\u2013]/.test(rest)) {
    negative = true;
    rest = rest.slice(1).trim();
  }
  if (rest.startsWith('৳')) rest = rest.slice(1).trim();
  const m = NUMBER.exec(rest);
  if (!m) return { ok: false, error: 'invalid' };
  if (negative) return { ok: false, error: 'negative' };

  const intPart = (m[1] ?? '0').replace(/,/g, '');
  const frac = (m[2] ?? m[3] ?? '').padEnd(3, '0');
  let cents = BigInt(intPart) * 100n + BigInt(frac.slice(0, 2));
  if (frac[2] >= '5') cents += 1n; // round half up on the decimal string
  if (cents > MAX_CENTS) return { ok: false, error: 'too_large' };
  return { ok: true, value: Number(cents) / 100 };
}

/** "৳১,৫০০", and "−৳১,৫০০" for a negative amount: the sign goes before the taka sign. */
export function formatTaka(value: number, locale: 'bn' | 'en'): string {
  const tag = locale === 'bn' ? 'bn-BD' : 'en-BD';
  // Rounded to the paisa first, so a float residue such as −2.8e-14 is zero, never "−৳০".
  const paisa = Math.round(value * 100);
  const body = new Intl.NumberFormat(tag, { maximumFractionDigits: 2 }).format(Math.abs(paisa) / 100);
  return paisa < 0 ? `\u2212৳${body}` : `৳${body}`;
}
