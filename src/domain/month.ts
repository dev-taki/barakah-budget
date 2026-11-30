function parts(at: Date, timeZone: string): { y: string; m: string; d: string } {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const get = (type: string) => fmt.formatToParts(at).find((p) => p.type === type)?.value ?? '';
  return { y: get('year'), m: get('month'), d: get('day') };
}

export function monthKey(at: Date, timeZone: string): string {
  const { y, m } = parts(at, timeZone);
  return `${y}-${m}-01`;
}

export function localDate(at: Date, timeZone: string): string {
  const { y, m, d } = parts(at, timeZone);
  return `${y}-${m}-${d}`;
}
