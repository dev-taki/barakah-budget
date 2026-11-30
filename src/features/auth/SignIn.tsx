import { useMutation } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import { AppLogo } from '@/components/AppLogo'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { safeNext, signInWithEmail, signInWithGoogle } from './api'
import { useSession } from './useSession'

export default function SignIn() {
  const { t } = useTranslation()
  const [params] = useSearchParams()
  const next = safeNext(params.get('next'))
  const { session } = useSession()
  const [email, setEmail] = useState('')
  const emailLink = useMutation({ mutationFn: (e: string) => signInWithEmail(e, next) })
  const google = useMutation({ mutationFn: () => signInWithGoogle(next) })

  if (session) return <Navigate to={next} replace />

  function submit(e: FormEvent) {
    e.preventDefault()
    emailLink.mutate(email.trim())
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 px-4">
      <header className="space-y-3">
        <AppLogo className="h-16 w-16 rounded-2xl" />
        <h1 className="text-2xl font-semibold">{t('auth.title')}</h1>
        <p className="text-muted-foreground">{t('auth.subtitle')}</p>
      </header>

      {emailLink.isSuccess ? (
        <p role="status" className="rounded-lg bg-muted p-4">
          {t('auth.checkEmail')}
        </p>
      ) : (
        <form onSubmit={submit} className="flex flex-col gap-3">
          <label htmlFor="email" className="text-sm font-medium">
            {t('auth.emailLabel')}
          </label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          {emailLink.isError && (
            <p role="alert" className="text-sm text-destructive">
              {t('auth.sendFailed')}
            </p>
          )}
          <Button type="submit" disabled={emailLink.isPending}>
            {emailLink.isPending ? t('auth.sending') : t('auth.sendLink')}
          </Button>
        </form>
      )}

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
