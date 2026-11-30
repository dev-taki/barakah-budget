import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useSession } from '@/features/auth/useSession'
import { profileKey } from '@/features/ledger/api'
import { supabase } from '@/lib/supabase'

export type ReminderSettings = {
  remindersEnabled: boolean
  reminderTime: string
  timezone: string
  reminderEmail: boolean
  reminderPush: boolean
}

/** Reminder times are five-minute steps from 00:00 to 23:50 (the database enforces the same). */
export function snapReminderTime(value: string): string {
  const [h, m] = value.split(':').map(Number)
  if (!Number.isFinite(h) || !Number.isFinite(m)) return '21:00'
  const total = Math.min(h * 60 + Math.floor(m / 5) * 5, 23 * 60 + 50)
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}

export const DEFAULT_TIMEZONE = 'Asia/Dhaka'

const FALLBACK_ZONES = [
  'Asia/Dhaka',
  'Asia/Kolkata',
  'Asia/Karachi',
  'Asia/Dubai',
  'Asia/Riyadh',
  'Asia/Kuala_Lumpur',
  'Asia/Singapore',
  'Europe/London',
  'Europe/Paris',
  'America/New_York',
  'America/Chicago',
  'America/Los_Angeles',
  'Australia/Sydney',
  'UTC',
]

/** The zones offered in the picker; the saved one is kept even when the browser's list lacks it. */
export function timezoneOptions(current?: string): string[] {
  let zones = FALLBACK_ZONES
  try {
    const supported = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.(
      'timeZone',
    )
    if (supported && supported.length > 0) zones = supported
  } catch {
    // Older browsers: the fallback list stands.
  }
  const list = zones.includes(DEFAULT_TIMEZONE) ? zones : [DEFAULT_TIMEZONE, ...zones]
  return current && !list.includes(current) ? [current, ...list] : list
}

export const reminderSettingsKey = (userId: string | undefined) => ['reminder-settings', userId] as const

export function useReminderSettings() {
  const { session } = useSession()
  const userId = session?.user.id
  return useQuery({
    queryKey: reminderSettingsKey(userId),
    enabled: !!userId,
    queryFn: async (): Promise<ReminderSettings> => {
      const { data, error } = await supabase
        .from('profiles')
        .select('reminders_enabled, reminder_time, timezone, reminder_email, reminder_push')
        .eq('id', userId!)
        .single()
      if (error) throw error
      return {
        remindersEnabled: data.reminders_enabled as boolean,
        reminderTime: snapReminderTime(String(data.reminder_time).slice(0, 5)),
        timezone: data.timezone as string,
        reminderEmail: data.reminder_email as boolean,
        reminderPush: data.reminder_push as boolean,
      }
    },
  })
}

export function useSaveReminderSettings() {
  const { session } = useSession()
  const queryClient = useQueryClient()
  const userId = session?.user.id
  return useMutation({
    mutationFn: async (s: ReminderSettings) => {
      const { error } = await supabase
        .from('profiles')
        .update({
          reminders_enabled: s.remindersEnabled,
          reminder_time: s.reminderTime,
          timezone: s.timezone,
          reminder_email: s.reminderEmail,
          reminder_push: s.reminderPush,
        })
        .eq('id', userId!)
        .select('id')
      if (error) throw error
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: reminderSettingsKey(userId) })
      await queryClient.invalidateQueries({ queryKey: profileKey(userId) })
    },
  })
}
