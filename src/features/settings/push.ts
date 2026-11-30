import { supabase } from '@/lib/supabase'

/** The Home Screen requirement is an iOS rule: web push works there only for an installed app. */
export function isIos(): boolean {
  try {
    const ua = navigator.userAgent
    return /iPad|iPhone|iPod/.test(ua) || (ua.includes('Mac') && navigator.maxTouchPoints > 1)
  } catch {
    return false
  }
}

export function isStandalone(): boolean {
  try {
    return (
      window.matchMedia?.('(display-mode: standalone)').matches === true ||
      (navigator as unknown as { standalone?: boolean }).standalone === true
    )
  } catch {
    return false
  }
}

export function pushSupported(): boolean {
  try {
    return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
  } catch {
    return false
  }
}

/** Why push cannot be turned on here, or null when it can. */
export function pushBlocker(vapidPublicKey: string | undefined): 'ios-install' | 'unsupported' | 'unconfigured' | null {
  if (isIos() && !isStandalone()) return 'ios-install'
  if (!pushSupported()) return 'unsupported'
  if (!vapidPublicKey) return 'unconfigured'
  return null
}

function keyBytes(base64Url: string): Uint8Array<ArrayBuffer> {
  const padded = base64Url.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(base64Url.length / 4) * 4, '=')
  const raw = atob(padded)
  const out = new Uint8Array(new ArrayBuffer(raw.length))
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i)
  return out
}

/** Asks permission, subscribes, and stores the subscription. */
export async function subscribeToPush(vapidPublicKey: string): Promise<PushSubscriptionJSON> {
  if (!pushSupported()) throw new Error('push-unsupported')
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') throw new Error('push-denied')
  // The app's one service worker (written by vite-plugin-pwa) imports sw-push.js, so there is
  // nothing to register here: wait for it.
  const registration = await navigator.serviceWorker.ready
  const subscription =
    (await registration.pushManager.getSubscription()) ??
    (await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: keyBytes(vapidPublicKey),
    }))
  const json = subscription.toJSON()
  const { endpoint, keys } = json
  if (!endpoint || !keys?.p256dh || !keys.auth) throw new Error('push-invalid-subscription')
  const { error } = await supabase.rpc('save_push_subscription', {
    p_endpoint: endpoint,
    p_p256dh: keys.p256dh,
    p_auth: keys.auth,
  })
  if (error) throw error
  return json
}

/** Removes this browser's subscription, on the server and in the browser. */
export async function unsubscribeFromPush(): Promise<void> {
  if (!pushSupported()) return
  const registration = await navigator.serviceWorker.getRegistration()
  const subscription = await registration?.pushManager.getSubscription()
  if (!subscription) return
  await supabase.from('push_subscriptions').delete().eq('endpoint', subscription.endpoint)
  await subscription.unsubscribe()
}
