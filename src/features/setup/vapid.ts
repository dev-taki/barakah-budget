function base64Url(bytes: Uint8Array): string {
  let binary = ''
  for (const b of bytes) binary += String.fromCharCode(b)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromBase64Url(value: string): Uint8Array {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(value.length / 4) * 4, '=')
  return Uint8Array.from(atob(padded), (c) => c.charCodeAt(0))
}

export type VapidKeys = { publicKey: string; privateKey: string }

/**
 * A VAPID key pair in the format the `web-push` library expects: ECDSA P-256, the public key
 * as the 65-byte uncompressed point (0x04 prefix) and the private key as the 32-byte scalar,
 * both base64url. Generated in the browser; nothing is sent anywhere.
 */
export async function generateVapidKeys(): Promise<VapidKeys> {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
  const publicKey = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey))
  const jwk = await crypto.subtle.exportKey('jwk', pair.privateKey)
  if (!jwk.d) throw new Error('private key missing')
  return { publicKey: base64Url(publicKey), privateKey: base64Url(fromBase64Url(jwk.d)) }
}
