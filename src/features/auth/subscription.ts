import { supabase } from '@/lib/supabase'

/** True when the build was given VITE_REQUIRE_SUBSCRIPTION=true (Cloud deployments only). */
export function subscriptionRequired(): boolean {
  return import.meta.env.VITE_REQUIRE_SUBSCRIPTION === 'true'
}

/** Calls the is_subscribed() RPC that barakah-budget-cloud's migration adds. */
export async function checkSubscribed(): Promise<boolean> {
  const { data, error } = await supabase.rpc('is_subscribed')
  if (error) throw error
  return data === true
}
