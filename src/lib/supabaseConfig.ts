/** True when the build was given a Supabase URL and anon key (the two VITE_ values of the guide). */
export function isSupabaseConfigured(): boolean {
  return !!import.meta.env.VITE_SUPABASE_URL && !!import.meta.env.VITE_SUPABASE_ANON_KEY
}

/**
 * True when the API answered that the app's tables do not exist: the SQL file was not run yet.
 * Anything else (a network error, a permission error) is not evidence of that.
 */
export function isMissingSchemaError(error: { code?: string } | null | undefined): boolean {
  return error?.code === 'PGRST205' || error?.code === '42P01'
}
