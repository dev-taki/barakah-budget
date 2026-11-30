export function normalizeItemKey(name: string): string {
  return name
    .replace(/[‌‍]/g, '')
    .normalize('NFC')
    .trim()
    .replace(/\s+/g, ' ')
    .toLocaleLowerCase('en');
}
