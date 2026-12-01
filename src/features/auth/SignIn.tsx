import { useMutation } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import { AppLogo } from '@/components/AppLogo'
import { Button } from '@/components/ui/button'
import { safeNext, signInWithGoogle } from './api'
import { phoneAuthEnabled } from './authMode'
import EmailForm from './EmailForm'
import PhoneForm from './PhoneForm'
import { useSession } from './useSession'

export default function SignIn() {
  const { t } = useTranslation()
  const [params] = useSearchParams()
  const next = safeNext(params.get('next'))
  const { session } = useSession()
  const google = useMutation({ mutationFn: () => signInWithGoogle(next) })

  if (session) return <Navigate to={next} replace />

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 px-4">
      <header className="space-y-3">
        <AppLogo className="h-16 w-16 rounded-2xl" />
        <h1 className="text-2xl font-semibold">{t('auth.title')}</h1>
        <p className="text-muted-foreground">{t('auth.subtitle')}</p>
      </header>

      {phoneAuthEnabled() ? <PhoneForm next={next} /> : <EmailForm next={next} />}

      <div className="flex items-center gap-3 text-sm text-muted-foreground">
        <span className="h-px flex-1 bg-border" />
        {t('auth.or')}
        <span className="h-px flex-1 bg-border" />
      </div>

      <Button variant="outline" onClick={() => google.mutate()} disabled={google.isPending}>
        {t('auth.google')}
      </Button>
      {google.isError && (
        <p role="alert" className="text-sm text-destructive">
          {t('errors.generic')}
        </p>
      )}
      <Link to="/privacy" className="flex min-h-11 items-center justify-center text-sm text-muted-foreground underline">
        {t('privacy.title')}
      </Link>
    </main>
  )
}
