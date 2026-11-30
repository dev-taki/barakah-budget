import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { signOut } from '@/features/auth/api'
import { useSession } from '@/features/auth/useSession'
import {
  createInvite,
  fetchMembers,
  householdErrorKey,
  leaveHousehold,
  membersKey,
  myHouseholdKey,
  removeMember,
  useMyHousehold,
  type Member,
  type Role,
} from './api'

export default function HouseholdSettings() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { session } = useSession()
  const { household } = useMyHousehold()
  const me = session?.user.id
  const householdId = household?.id

  const members = useQuery({
    queryKey: membersKey(householdId ?? ''),
    queryFn: () => fetchMembers(householdId!),
    enabled: !!householdId,
  })

  const [inviteLink, setInviteLink] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [removing, setRemoving] = useState<Member | null>(null)
  const [leaving, setLeaving] = useState(false)

  const invite = useMutation({
    mutationFn: (role: Role) => createInvite(householdId!, role),
    onSuccess: (token) => {
      setCopied(false)
      setInviteLink(`${window.location.origin}/invite/${token}`)
    },
  })
  const remove = useMutation({
    mutationFn: (userId: string) => removeMember(householdId!, userId),
    onSuccess: async () => {
      setRemoving(null)
      await queryClient.invalidateQueries({ queryKey: membersKey(householdId!) })
    },
    onError: () => setRemoving(null),
  })
  const leave = useMutation({
    mutationFn: () => leaveHousehold(householdId!),
    onSuccess: async () => {
      setLeaving(false)
      await queryClient.invalidateQueries({ queryKey: myHouseholdKey })
      void navigate('/', { replace: true })
    },
    onError: () => setLeaving(false),
  })

  if (!household) return null
  const isOwner = household.ownerId === me
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'
  const failure = invite.error ?? remove.error

  async function copy() {
    if (!inviteLink) return
    try {
      await navigator.clipboard.writeText(inviteLink)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  async function share() {
    if (!inviteLink) return
    try {
      await navigator.share({ text: t('household.shareText'), url: inviteLink })
    } catch {
      // The person closed the share sheet; nothing to do.
    }
  }

  return (
    <main className="mx-auto max-w-lg space-y-8 px-4 py-6">
      <header className="space-y-1">
        <Link to="/" className="text-sm text-muted-foreground underline">
          {t('app.name')}
        </Link>
        <h1 className="text-2xl font-semibold">{household.name}</h1>
        <h2 className="text-muted-foreground">{t('household.title')}</h2>
      </header>

      {failure && (
        <p role="alert" className="rounded-lg bg-muted p-3 text-sm">
          {t(householdErrorKey(failure, 'other'))}
        </p>
      )}
      {leave.isError && (
        <p role="alert" className="rounded-lg bg-muted p-3 text-sm">
          {t(householdErrorKey(leave.error, 'leave'))}
        </p>
      )}

      <ul className="divide-y divide-border rounded-lg border border-border">
        {(members.data ?? []).map((m) => (
          <li key={m.userId} className="flex items-center justify-between gap-3 p-3">
            <div>
              <p className="font-medium">
                {m.displayName}
                {m.userId === me && ` (${t('household.you')})`}
              </p>
              <p className="text-sm text-muted-foreground">
                {t(`household.roles.${m.role}`)}
                {m.userId === household.ownerId && ` · ${t('household.owner')}`}
              </p>
            </div>
            {isOwner && m.userId !== me && (
              <Button variant="outline" onClick={() => setRemoving(m)}>
                {t('household.remove')}
              </Button>
            )}
          </li>
        ))}
      </ul>

      {isOwner && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">{t('household.inviteTitle')}</h2>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => invite.mutate('partner')} disabled={invite.isPending}>
              {t('household.invitePartner')}
            </Button>
            <Button
              variant="outline"
              onClick={() => invite.mutate('viewer')}
              disabled={invite.isPending}
            >
              {t('household.inviteViewer')}
            </Button>
          </div>
          {inviteLink && (
            <div className="space-y-2 rounded-lg bg-muted p-3">
              <label htmlFor="invite-link" className="text-sm font-medium">
                {t('household.inviteLink')}
              </label>
              <input
                id="invite-link"
                readOnly
                value={inviteLink}
                onFocus={(e) => e.currentTarget.select()}
                className="w-full rounded-md border border-border bg-background px-2 py-2 text-sm"
              />
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => void copy()}>
                  {copied ? t('household.copied') : t('household.copy')}
                </Button>
                {canShare && (
                  <Button variant="outline" onClick={() => void share()}>
                    {t('household.share')}
                  </Button>
                )}
              </div>
              <p className="text-sm text-muted-foreground">{t('household.inviteHint')}</p>
            </div>
          )}
        </section>
      )}

      <div className="flex flex-col gap-2">
        <Button variant="outline" onClick={() => setLeaving(true)}>
          {t('household.leave')}
        </Button>
        <Button variant="ghost" onClick={() => void signOut()}>
          {t('auth.signOut')}
        </Button>
      </div>

      {removing && (
        <ConfirmDialog
          title={t('household.removeTitle', { name: removing.displayName })}
          body={t('household.removeBody')}
          confirmLabel={t('household.confirmRemove')}
          busy={remove.isPending}
          onConfirm={() => remove.mutate(removing.userId)}
          onCancel={() => setRemoving(null)}
        />
      )}
      {leaving && (
        <ConfirmDialog
          title={t('household.leaveTitle')}
          body={t('household.leaveBody')}
          confirmLabel={t('household.confirmLeave')}
          busy={leave.isPending}
          onConfirm={() => leave.mutate()}
          onCancel={() => setLeaving(false)}
        />
      )}
    </main>
  )
}
