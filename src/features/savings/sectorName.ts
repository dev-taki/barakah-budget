import { useTranslation } from 'react-i18next'
import type { SectorKind } from '@/domain/savings'

/**
 * The names the database gives the default sectors (seed_savings_sectors in 0004_savings.sql),
 * and the one the Sunnah template gives its family sector. They are stored in Bangla; while a
 * sector still carries its seeded name it is shown in the reader's language, from its kind.
 * Once someone renames it, their name is shown as typed.
 */
export const SEEDED_SECTOR_NAMES: Partial<Record<SectorKind, string>> = {
  emergency: 'জরুরি তহবিল',
  sadaqah: 'সদকা',
  investment: 'হালাল বিনিয়োগ',
  goal: 'লক্ষ্য',
  family: 'পরিবার',
  unallocated: 'অবণ্টিত',
}

export function hasSeededName(s: { name: string; kind: SectorKind }): boolean {
  return SEEDED_SECTOR_NAMES[s.kind] === s.name
}

/** A function that gives a sector's display name in the current language. */
export function useSectorName(): (s: { name: string; kind: SectorKind }) => string {
  const { t } = useTranslation()
  return (s) => (hasSeededName(s) ? t(`savings.kind.${s.kind}`) : s.name)
}
