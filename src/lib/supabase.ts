import { createClient, type SupabaseClient } from '@supabase/supabase-js'

export const supabase: SupabaseClient = createClient(
  import.meta.env.VITE_SUPABASE_URL ?? 'http://127.0.0.1:54321',
  import.meta.env.VITE_SUPABASE_ANON_KEY ?? 'missing-anon-key',
)
