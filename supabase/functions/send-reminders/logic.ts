// Pure decision and message logic for send-reminders. No Deno or network APIs here, so
// Vitest can run it; index.ts holds the I/O.

export type Locale = 'bn' | 'en'

export type DueRow = {
  user_id: string
  email: string | null
  locale: string
  logged_recently: boolean
  want_email: boolean
  want_push: boolean
  local_date: string
}

export type Message = { title: string; body: string }

// The reminder never carries amounts or ledger content: only whether anything was added.
const COPY: Record<Locale, { title: string; logged: string; empty: string }> = {
  bn: {
    title: 'বারাকাহ বাজেট',
    logged: 'আজ আর কিছু যোগ করার আছে?',
    empty: 'আজ এখনো কিছু যোগ করা হয়নি।',
  },
  en: {
    title: 'Barakah Budget',
    logged: 'Anything else to add today?',
    empty: 'Nothing has been added today.',
  },
}

export function reminderMessage(locale: string, loggedRecently: boolean): Message {
  const copy = COPY[locale === 'en' ? 'en' : 'bn']
  return { title: copy.title, body: loggedRecently ? copy.logged : copy.empty }
}

export type Channel = 'email' | 'push'

/** The channels to try for a row. Email needs an address on file. */
export function channelsFor(row: Pick<DueRow, 'email' | 'want_email' | 'want_push'>): Channel[] {
  const channels: Channel[] = []
  if (row.want_email && row.email) channels.push('email')
  if (row.want_push) channels.push('push')
  return channels
}

export type ChannelResult = { channel: Channel; ok: boolean }

/**
 * A user is claimed before anything is sent, so the claim stays when at least one channel got
 * through or there was nothing to try (every channel off). It is released only when every
 * attempted channel failed, so the next five-minute run retries.
 */
export function shouldRelease(attempted: ChannelResult[]): boolean {
  return attempted.length > 0 && attempted.every((r) => !r.ok)
}

/** Sends only for the call that won the claim; a lost claim means another run has this user. */
export function shouldSend(claimed: boolean | null | undefined): boolean {
  return claimed === true
}

/** Web-push answers 404 or 410 once a subscription is gone for good. */
export function isGoneStatus(status: number | undefined): boolean {
  return status === 404 || status === 410
}

/**
 * True only for a request whose Authorization header is exactly `Bearer <service key>`. An
 * unset or empty service key never authorizes anything, so "Bearer undefined" cannot get in.
 */
export function isAuthorized(header: string | null | undefined, serviceKey: string | null | undefined): boolean {
  if (!serviceKey) return false
  return header === `Bearer ${serviceKey}`
}
