import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { formatTaka } from '@/domain/amount'
import { useMyHousehold } from '@/features/household/api'
import { useLedgerStatus, usePersonalLedgerId, useProfile } from '@/features/ledger/api'
import { useLedgerContext } from '@/features/ledger/context'
import { usePlanItems } from '@/features/plan/api'
import { useAddExpense, useAddTransfer, useAuthorNames, useExpenses, useTransfers, type Expense } from './api'
import ExpenseForm from './ExpenseForm'
import TransferForm from './TransferForm'

const FALLBACK_TZ = 'Asia/Dhaka'

export default function ExpensesPage() {
  const { t, i18n } = useTranslation()
  const locale = i18n.language === 'en' ? 'en' : 'bn'
  const { kind, ledgerId, month, canWrite } = useLedgerContext()
  const { household, partnerHousehold } = useMyHousehold()
  const personal = usePersonalLedgerId()
  const profile = useProfile()
  const { input, isLoading: statusLoading } = useLedgerStatus(ledgerId, month)
  const plan = usePlanItems(ledgerId, month)
  const expenses = useExpenses(ledgerId, month)
  const transfers = useTransfers(ledgerId, month)
  const authors = useAuthorNames(kind === 'household' ? household?.id : undefined)
  const addExpense = useAddExpense(ledgerId)
  const addTransfer = useAddTransfer()

  const timezone = profile.data?.timezone ?? FALLBACK_TZ

  if (expenses.isError) {
    return (
      <div className="space-y-3">
        <p role="alert">{t('expenses.loadFailed')}</p>
        <Button onClick={() => void expenses.refetch()}>{t('common.retry')}</Button>
      </div>
    )
  }

  function author(e: Expense): string | null {
    if (kind === 'personal') return null // a personal ledger holds only its owner's entries
    if (!e.createdBy) return t('expenses.unknownAuthor')
    const a = authors.data?.get(e.createdBy)
    if (!a) return authors.isPending ? null : t('expenses.unknownAuthor')
    return a.isMember ? a.displayName : t('expenses.formerMember', { name: a.displayName })
  }

  const list = expenses.data ?? []
  const moves = transfers.data ?? []
  // A transfer links the personal ledger with the household the user runs as a partner; it is
  // offered there and on the personal ledger, never without a household or on a viewed one.
  const canTransfer =
    !!partnerHousehold &&
    (kind === 'personal' || ledgerId === partnerHousehold.ledgerId) &&
    !!personal.data &&
    !!profile.data

  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-lg font-semibold">{t('expenses.title')}</h2>

      {canWrite && profile.data && (
        <ExpenseForm
          key={`expense:${ledgerId}:${month}`}
          month={month}
          ledgerId={ledgerId}
          input={input}
          statusLoading={statusLoading}
          planItems={(plan.data ?? []).map((p) => ({ id: p.id, name: p.name, tier: p.tier }))}
          timezone={timezone}
          onSave={(d) => addExpense.mutateAsync(d)}
        />
      )}

      {list.length === 0 && !expenses.isPending && <p className="text-muted-foreground">{t('expenses.empty')}</p>}
      <ul className="flex flex-col gap-2">
        {list.map((e) => {
          const by = author(e)
          return (
            <li key={e.id} className="space-y-1 rounded-lg border border-border p-3">
              <div className="flex items-baseline justify-between gap-2">
                <p className="font-medium">{e.name}</p>
                <p>{formatTaka(e.amount, locale)}</p>
              </div>
              <p className="text-sm text-muted-foreground">
                {e.spentOn} · {t(`expenses.method.${e.paymentMethod}`)} · {t(`classify.tier.${e.tier}`)}
                {by && ` · ${t('expenses.loggedBy', { name: by })}`}
              </p>
            </li>
          )
        })}
      </ul>

      {canTransfer && (
        <TransferForm
          key={`transfer:${ledgerId}:${month}`}
          month={month}
          personalLedgerId={personal.data!}
          householdLedgerId={partnerHousehold!.ledgerId}
          timezone={timezone}
          onSave={(d) => addTransfer.mutateAsync(d)}
        />
      )}

      {moves.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-sm font-semibold text-muted-foreground">{t('transfer.listTitle')}</h3>
          <ul className="flex flex-col gap-2">
            {moves.map((m) => (
              <li key={m.id} className="rounded-lg bg-muted p-3 text-sm">
                {t(m.direction === 'in' ? 'transfer.in' : 'transfer.out', {
                  name: m.counterpartName ?? t('transfer.unknownName'),
                  amount: formatTaka(m.amount, locale),
                })}{' '}
                · {m.transferredOn}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
