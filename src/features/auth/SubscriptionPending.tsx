import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { useSignOut } from './useSignOut'

export default function SubscriptionPending() {
  const { t } = useTranslation()
  const signOut = useSignOut()
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-4 px-4 text-center">
      <h1 className="text-xl font-semibold">{t('subscription.pendingTitle')}</h1>
      <p className="text-muted-foreground">{t('subscription.pendingMessage')}</p>
      {signOut.isError && (
        <p role="alert" className="text-sm text-destructive">
          {t('auth.signOutFailed')}
        </p>
      )}
      <Button variant="outline" disabled={signOut.isPending} onClick={() => signOut.mutate()}>
        {t('auth.signOut')}
      </Button>
    </main>
  )
}
