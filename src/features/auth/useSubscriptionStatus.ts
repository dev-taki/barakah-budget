import { useQuery } from '@tanstack/react-query'
import { checkSubscribed } from './subscription'

export function useSubscriptionStatus(enabled: boolean) {
  const query = useQuery({ queryKey: ['is-subscribed'], queryFn: checkSubscribed, enabled, retry: false })
  // isPending, not isLoading: isLoading is isPending && isFetching, which is false while a
  // check is offline/paused (fetchStatus 'paused', network mode 'online') — that would let an
  // unverified visitor fall through every check in AuthGate instead of seeing the loading state.
  return { subscribed: query.data, isLoading: query.isPending, isError: query.isError, refetch: query.refetch }
}
