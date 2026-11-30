import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { parseAmount } from '@/domain/amount'
import type { Tier } from '@/domain/classify'
import { normalizeItemKey } from '@/domain/itemKey'
import type { StatusInput } from '@/domain/status'
import ClassifyDialog from '@/features/plan/ClassifyDialog'
import { cn } from '@/lib/utils'
import { defaultEntryDate } from './date'
import { PAYMENT_METHODS, type ExpenseDraft, type PaymentMethod } from './api'

export type PlanOption = { id: string; name: string; tier: Tier }

type Pending = { spentOn: string; name: string; amount: number; paymentMethod: PaymentMethod }

export default function ExpenseForm({
  ledgerId,
  input,
  statusLoading,
  planItems,
  timezone,
  month,
  now,
  onSave,
}: {
  ledgerId: string
  input: StatusInput
  statusLoading: boolean
  planItems: PlanOption[]
  timezone: string
  /** The viewed month; a date default outside the current month is its first day. */
  month?: string
  now?: Date
  onSave: (d: ExpenseDraft) => Promise<void>
}) {
  const { t } = useTranslation()
  const [amount, setAmount] = useState('')
  const [name, setName] = useState('')
  const [date, setDate] = useState(() => defaultEntryDate(now ?? new Date(), timezone, month))
  const [method, setMethod] = useState<PaymentMethod>('cash')
  const [planId, setPlanId] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState<Pending | null>(null)
  const [busy, setBusy] = useState(false)

  function reset() {
    setAmount('')
    setName('')
    setPlanId('')
    setError(null)
    setDate(defaultEntryDate(now ?? new Date(), timezone, month))
  }

  async function save(d: ExpenseDraft) {
    setBusy(true)
    try {
      await onSave(d)
      reset()
    } catch {
      setError(t('expenses.saveFailed'))
    } finally {
      setBusy(false)
      setPending(null)
    }
  }

  function submit() {
    if (statusLoading || busy) return
    const a = parseAmount(amount)
    if (!a.ok) return setError(t('expenses.invalidAmount'))
    if (a.value <= 0) return setError(t('expenses.zeroAmount'))
    const trimmed = name.trim()
    if (!trimmed) return setError(t('expenses.needName'))
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return setError(t('expenses.invalidDate'))
    setError(null)
    const linked = planItems.find((p) => p.id === planId)
    if (linked) {
      void save({
        spentOn: date,
        name: trimmed,
        itemKey: normalizeItemKey(trimmed),
        amount: a.value,
        paymentMethod: method,
        planItemId: linked.id,
        tier: linked.tier,
      })
      return
    }
    setPending({ spentOn: date, name: trimmed, amount: a.value, paymentMethod: method })
  }

  return (
    <div className="flex flex-col gap-2 rounded-lg border border-dashed border-border p-3">
      <Input aria-label={t('expenses.amountField')} inputMode="decimal" placeholder="৳" value={amount} onChange={(e) => setAmount(e.target.value)} />
      <Input aria-label={t('expenses.nameField')} placeholder={t('expenses.namePlaceholder')} value={name} onChange={(e) => setName(e.target.value)} />
      {planItems.length > 0 && (
        <select
          aria-label={t('expenses.planField')}
          className="min-h-11 w-full rounded-lg border border-border bg-background px-3 text-base"
          value={planId}
          onChange={(e) => {
            setPlanId(e.target.value)
            const p = planItems.find((x) => x.id === e.target.value)
            if (p && !name.trim()) setName(p.name)
          }}
        >
          <option value="">{t('expenses.noPlan')}</option>
          {planItems.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      )}
      <Input type="date" aria-label={t('expenses.dateField')} value={date} onChange={(e) => setDate(e.target.value)} />
      <div role="group" aria-label={t('expenses.methodField')} className="flex flex-wrap gap-2">
        {PAYMENT_METHODS.map((m) => (
          <button
            key={m}
            type="button"
            aria-pressed={method === m}
            onClick={() => setMethod(m)}
            className={cn(
              'min-h-11 rounded-lg px-3 text-sm font-medium',
              method === m ? 'bg-primary text-primary-foreground' : 'bg-muted',
            )}
          >
            {t(`expenses.method.${m}`)}
          </button>
        ))}
      </div>
      <Button disabled={statusLoading || busy} onClick={submit}>
        {t('expenses.add')}
      </Button>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {pending && (
        <ClassifyDialog
          kind="expense"
          ledgerId={ledgerId}
          itemName={pending.name}
          itemTotal={pending.amount}
          input={input}
          onCancel={() => setPending(null)}
          onDone={(r) =>
            void save({
              spentOn: pending.spentOn,
              name: pending.name,
              itemKey: normalizeItemKey(pending.name),
              amount: pending.amount,
              paymentMethod: pending.paymentMethod,
              planItemId: null,
              tier: r.tier,
            })
          }
        />
      )}
    </div>
  )
}
