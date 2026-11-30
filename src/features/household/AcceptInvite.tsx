import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { clearPendingInvite } from '@/features/auth/pendingInvite'
import { acceptInvite, householdErrorKey, myHouseholdKey } from './api'

export default function AcceptInvite() {
  const { t } = useTranslation()
  const { token = '' } = useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const started = useRef(false)

  const accept = useMutation({
    mutationFn: (tok: string) => acceptInvite(tok),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: myHouseholdKey })
      void navigate('/', { replace: true })
    },
  })
  const { mutate } = accept

  // An invite is single-use, so guard against React StrictMode's second effect run.
  useEffect(() => {
    if (started.current) return
    started.current = true
    clearPendingInvite()
    mutate(token)
  }, [mutate, token])

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-4 px-4">
      {accept.isError ? (
        <>
          <h1 className="text-xl font-semibold">{t('invite.failedTitle')}</h1>
          <p role="alert">{t(householdErrorKey(accept.error, 'accept'))}</p>
          <Link to="/" className="font-medium underline">
            {t('common.goHome')}
          </Link>
        </>
      ) : (
        <p role="status">{t('invite.accepting')}</p>
      )}
    </main>
  )
}
