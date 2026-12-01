import { useMutation } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { signInWithEmail } from './api'

export default function EmailForm({ next }: { next: string }) {
  const { t } = useTranslation()
  const [email, setEmail] = useState('')
  const emailLink = useMutation({ mutationFn: (e: string) => signInWithEmail(e, next) })

  function submit(e: FormEvent) {
    e.preventDefault()
    emailLink.mutate(email.trim())
  }

  if (emailLink.isSuccess) {
    return (
      <p role="status" className="rounded-lg bg-muted p-4">
        {t('auth.checkEmail')}
      </p>
    )
  }

  return (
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
  )
}
