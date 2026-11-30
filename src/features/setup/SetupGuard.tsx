import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { supabase } from '@/lib/supabase'
import { isMissingSchemaError, isSupabaseConfigured } from '@/lib/supabaseConfig'
import SetupNotice from './SetupNotice'

/**
 * Shows the setup notice instead of the app when there is no Supabase connection, or when the
 * API says the tables do not exist. Any other failure (offline, permissions) is not a setup
 * problem, so the app renders as usual and reports it itself.
 */
export default function SetupGuard({ children }: { children: ReactNode }) {
  const configured = isSupabaseConfigured()
  const probe = useQuery({
    queryKey: ['setup-probe'],
    enabled: configured,
    retry: false,
    staleTime: Infinity,
    queryFn: async () => {
      const { error } = await supabase.from('profiles').select('id').limit(1)
      return isMissingSchemaError(error)
    },
  })
  if (!configured || probe.data === true) return <SetupNotice />
  return <>{children}</>
}
