import { useMutation } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { signOut } from './api'

/** Signs out, then goes to /signin. `isError` stays true until the next attempt, for an alert. */
export function useSignOut() {
  const navigate = useNavigate()
  return useMutation({
    mutationFn: signOut,
    onSuccess: () => void navigate('/signin', { replace: true }),
  })
}
