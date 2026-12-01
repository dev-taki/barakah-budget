/** True when the build was given VITE_AUTH_MODE=phone, switching sign-in to phone + OTP. */
export function phoneAuthEnabled(): boolean {
  return import.meta.env.VITE_AUTH_MODE === 'phone'
}
