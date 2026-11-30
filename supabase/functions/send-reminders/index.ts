// Called every five minutes by pg_cron (see migration 0005) with the service-role key.
// Sends each due user one reminder by email (Resend) and/or web push, then marks them
// A user is claimed (reminder_log) before sending, so overlapping runs cannot both send; the
// claim is released only if every attempted channel failed. One user's failure never stops
// the others.
import { createClient } from 'npm:@supabase/supabase-js@2'
import webpush from 'npm:web-push@3.6.7'
import {
  channelsFor,
  isAuthorized,
  isGoneStatus,
  reminderMessage,
  shouldRelease,
  shouldSend,
  type ChannelResult,
  type DueRow,
  type Message,
} from './logic.ts'

const url = Deno.env.get('SUPABASE_URL')!
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const resendKey = Deno.env.get('RESEND_API_KEY')
const from = Deno.env.get('REMINDER_FROM')
const vapidPublic = Deno.env.get('VAPID_PUBLIC_KEY')
const vapidPrivate = Deno.env.get('VAPID_PRIVATE_KEY')
const vapidSubject = Deno.env.get('VAPID_SUBJECT')
const TIMEOUT_MS = 10_000

const supabase = createClient(url, serviceKey, { auth: { persistSession: false } })
const pushConfigured = !!(vapidPublic && vapidPrivate && vapidSubject)
if (pushConfigured) webpush.setVapidDetails(vapidSubject!, vapidPublic!, vapidPrivate!)

async function sendEmail(to: string, message: Message): Promise<boolean> {
  if (!resendKey || !from) return false
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from, to, subject: message.title, text: message.body }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  if (!res.ok) console.error('resend failed', res.status)
  return res.ok
}

/** True when at least one of the user's subscriptions accepted the push. */
async function sendPush(userId: string, message: Message): Promise<boolean> {
  if (!pushConfigured) return false
  const { data, error } = await supabase
    .from('push_subscriptions')
    .select('id, endpoint, p256dh, auth')
    .eq('user_id', userId)
  if (error) throw error
  let delivered = false
  for (const sub of data ?? []) {
    try {
      await webpush.sendNotification(
        { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
        JSON.stringify({ title: message.title, body: message.body, url: '/' }),
        { timeout: TIMEOUT_MS },
      )
      delivered = true
    } catch (e) {
      const status = (e as { statusCode?: number }).statusCode
      if (isGoneStatus(status)) {
        await supabase.from('push_subscriptions').delete().eq('id', sub.id)
      } else {
        console.error('push failed', status)
      }
    }
  }
  return delivered
}

async function remindOne(row: DueRow): Promise<boolean> {
  const claim = await supabase.rpc('claim_reminder', { p_user: row.user_id, p_local_date: row.local_date })
  if (claim.error) {
    console.error('claim_reminder failed', claim.error.message)
    return false
  }
  if (!shouldSend(claim.data as boolean)) return false

  const results: ChannelResult[] = []
  try {
    const message = reminderMessage(row.locale, row.logged_recently)
    for (const channel of channelsFor(row)) {
      let ok = false
      try {
        ok = channel === 'email' ? await sendEmail(row.email!, message) : await sendPush(row.user_id, message)
      } catch (e) {
        console.error(`${channel} threw`, (e as Error).message)
      }
      results.push({ channel, ok })
    }
  } finally {
    if (shouldRelease(results)) {
      const { error } = await supabase.rpc('release_reminder', { p_user: row.user_id, p_local_date: row.local_date })
      if (error) console.error('release_reminder failed', error.message)
    }
  }
  return !shouldRelease(results)
}

Deno.serve(async (req) => {
  if (!isAuthorized(req.headers.get('Authorization'), serviceKey)) {
    return new Response('forbidden', { status: 403 })
  }
  const { data, error } = await supabase.rpc('due_reminders', { p_now: new Date().toISOString() })
  if (error) {
    console.error('due_reminders failed', error.message)
    return new Response('due_reminders failed', { status: 500 })
  }
  const rows = (data ?? []) as DueRow[]
  let reminded = 0
  for (const row of rows) {
    try {
      if (await remindOne(row)) reminded++
    } catch (e) {
      console.error('reminder failed', (e as Error).message)
    }
  }
  return Response.json({ due: rows.length, reminded })
})
