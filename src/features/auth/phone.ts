const BD_MOBILE = /^01[3-9]\d{8}$/

/** Converts a local Bangladeshi mobile number to E.164, or null if it isn't one. */
export function toE164Bangladesh(input: string): string | null {
  const digits = input.replace(/[\s-]/g, '')
  if (!BD_MOBILE.test(digits)) return null
  return `+880${digits.slice(1)}`
}
