import { useQuery } from '@tanstack/react-query'
import { checkSubscribed } from './subscription'

export function useSubscriptionStatus(enabled: boolean) {
  const query = useQuery({ queryKey: ['is-subscribed'], queryFn: checkSubscribed, enabled, retry: false })
  return { subscribed: query.data, isLoading: query.isLoading, isError: query.isError, refetch: query.refetch }
}
