import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { AppLogo } from '@/components/AppLogo'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useSession } from '@/features/auth/useSession'
import { createHousehold, extractInviteToken, householdErrorKey, myHouseholdKey } from './api'
import { markOnboarded, selectHousehold } from './selection'

export default function Onboarding() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const userId = useSession().session?.user.id
  const [mode, setMode] = useState<'choose' | 'new' | 'invite'>('choose')
  const [name, setName] = useState('')
  const [link, setLink] = useState('')

  const create = useMutation({
    mutationFn: (n: string) => createHousehold(n),
    onSuccess: async (householdId) => {
      if (userId) selectHousehold(userId, householdId)
      await queryClient.invalidateQueries({ queryKey: myHouseholdKey })
      void navigate('/', { replace: true })
    },
  })

  // The personal ledger needs no household; a household can be started later from settings.
  function skip() {
    if (userId) markOnboarded(userId)
    void navigate('/ledger/personal', { replace: true })
  }

  function submitNew(e: FormEvent) {
    e.preventDefault()
    create.mutate(name)
  }

  function submitInvite(e: FormEvent) {
    e.preventDefault()
    const token = extractInviteToken(link)
    if (token) void navigate(`/invite/${encodeURIComponent(token)}`)
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 px-4">
      <header className="space-y-3">
        <AppLogo className="h-16 w-16 rounded-2xl" />
        <h1 className="text-2xl font-semibold">{t('onboarding.title')}</h1>
        <p className="text-muted-foreground">{t('onboarding.subtitle')}</p>
      </header>

      {mode === 'choose' && (
        <div className="flex flex-col gap-3">
          <Button onClick={() => setMode('new')}>{t('onboarding.newHousehold')}</Button>
          <Button variant="outline" onClick={() => setMode('invite')}>
            {t('onboarding.haveInvite')}
          </Button>
          <Button variant="ghost" onClick={skip}>
            {t('onboarding.skip')}
          </Button>
          <p className="text-sm text-muted-foreground">{t('onboarding.skipHint')}</p>
        </div>
      )}

      {mode === 'new' && (
        <form onSubmit={submitNew} className="flex flex-col gap-3">
          <label htmlFor="household-name" className="text-sm font-medium">
            {t('onboarding.nameLabel')}
          </label>
          <Input
            id="household-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t('onboarding.namePlaceholder')}
            autoFocus
          />
          {create.isError && (
            <p role="alert" className="text-sm text-destructive">
              {t(householdErrorKey(create.error, 'create'))}
            </p>
          )}
          <Button type="submit" disabled={create.isPending || !name.trim()}>
            {create.isPending ? t('onboarding.creating') : t('onboarding.create')}
          </Button>
          <Button variant="ghost" onClick={() => setMode('choose')}>
            {t('common.back')}
          </Button>
        </form>
      )}

      {mode === 'invite' && (
        <form onSubmit={submitInvite} className="flex flex-col gap-3">
          <label htmlFor="invite-link" className="text-sm font-medium">
            {t('onboarding.inviteLabel')}
          </label>
          <Input
            id="invite-link"
            value={link}
            onChange={(e) => setLink(e.target.value)}
            placeholder={t('onboarding.invitePlaceholder')}
            autoFocus
          />
          <Button type="submit" disabled={!link.trim()}>
            {t('onboarding.join')}
          </Button>
          <Button variant="ghost" onClick={() => setMode('choose')}>
            {t('common.back')}
          </Button>
        </form>
      )}
    </main>
  )
}
