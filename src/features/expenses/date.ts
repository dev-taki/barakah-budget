import { localDate, monthKey } from '@/domain/month'

/**
 * The date a new entry starts on: today in the user's timezone, or the first day of the viewed
 * month when that is not the current month, so a new entry lands in the list being viewed.
 */
export function defaultEntryDate(now: Date, timeZone: string, viewedMonth?: string): string {
  if (viewedMonth && viewedMonth !== monthKey(now, timeZone)) return viewedMonth
  return localDate(now, timeZone)
}
