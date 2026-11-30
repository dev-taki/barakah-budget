import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { lineTotal } from '@/domain/money'
import { formatTaka, parseAmount } from '@/domain/amount'
import type { Tier } from '@/domain/classify'
import { normalizeItemKey } from '@/domain/itemKey'
import { previewAdd } from '@/domain/status'
import { useLedgerStatus } from '@/features/ledger/api'
import { useLedgerContext } from '@/features/ledger/context'
import { usePlanActions, usePlanItems, type PlanItem } from './api'
import SourcesSheet from './SourcesSheet'
import ClassifyDialog, { type ClassifyResult } from './ClassifyDialog'

const text = (n: number) => String(n)

function ItemRow({
  item,
  canWrite,
  onSave,
  onDelete,
}: {
  item: PlanItem
  canWrite: boolean
  onSave: (q: number, p: number) => Promise<void>
  onDelete: () => void
}) {
  const { t, i18n } = useTranslation()
  const locale = i18n.language === 'en' ? 'en' : 'bn'
  const [editing, setEditing] = useState(false)
  const [qty, setQty] = useState(text(item.quantity))
  const [price, setPrice] = useState(text(item.unitPrice))
  const [error, setError] = useState<string | null>(null)

  async function save() {
    const q = parseAmount(qty)
    const p = parseAmount(price)
    if (!q.ok || q.value <= 0) return setError(t('plan.invalidQuantity'))
    if (!p.ok) return setError(t('plan.invalidPrice'))
    setError(null)
    try {
      await onSave(q.value, p.value)
      setEditing(false)
    } catch {
      setError(t('plan.saveFailed'))
    }
  }

  return (
    <li className="space-y-2 rounded-lg border border-border p-3">
      <div className="flex items-baseline justify-between gap-2">
        <p className="font-medium">{item.name}</p>
        <p>{formatTaka(lineTotal(item.quantity, item.unitPrice), locale)}</p>
      </div>
      {!editing && (
        <p className="text-sm text-muted-foreground">
          {item.quantity} × {formatTaka(item.unitPrice, locale)}
          {item.excess && ` · ${t('plan.excessTag')}`}
        </p>
      )}
      {editing && (
        <div className="flex gap-2">
          <Input aria-label={t('plan.quantityField')} inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} />
          <Input aria-label={t('plan.unitPriceField')} inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} />
        </div>
      )}
      {canWrite && (
        <div className="flex gap-2">
          {editing ? (
            <Button onClick={() => void save()}>{t('plan.save')}</Button>
          ) : (
            <Button variant="outline" onClick={() => setEditing(true)}>
              {t('plan.edit')}
            </Button>
          )}
          <Button variant="ghost" onClick={onDelete}>
            {t('plan.delete')}
          </Button>
        </div>
      )}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </li>
  )
}

type Pending = { name: string; quantity: number; unitPrice: number }

/**
 * Unsaved drafts (the add form) belong to one ledger and month: switching either starts a fresh form,
 * the same way ExpenseForm is keyed.
 */
export default function PlanPage() {
  const { ledgerId, month } = useLedgerContext()
  return <PlanPageView key={`${ledgerId}:${month}`} />
}

function PlanPageView() {
  const { t, i18n } = useTranslation()
  const locale = i18n.language === 'en' ? 'en' : 'bn'
  const { ledgerId, month, canWrite } = useLedgerContext()
  const { input, isLoading: statusLoading } = useLedgerStatus(ledgerId, month)
  const items = usePlanItems(ledgerId, month)
  const actions = usePlanActions(ledgerId, month)

  const [name, setName] = useState('')
  const [qty, setQty] = useState('1')
  const [price, setPrice] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState<Pending | null>(null)
  const [showOrder, setShowOrder] = useState(false)

  const q = parseAmount(qty)
  const p = parseAmount(price)
  const total = q.ok && p.ok && q.value > 0 ? lineTotal(q.value, p.value) : null
  const preview = total !== null ? previewAdd(input, { kind: 'plan', amount: total }) : null

  function check() {
    if (statusLoading) return
    if (!name.trim()) return setError(t('plan.needName'))
    if (!q.ok || q.value <= 0) return setError(t('plan.invalidQuantity'))
    if (!p.ok) return setError(t('plan.invalidPrice'))
    setError(null)
    setPending({ name: name.trim(), quantity: q.value, unitPrice: p.value })
  }

  async function finish(r: ClassifyResult) {
    if (!pending) return
    try {
      await actions.add.mutateAsync({
        name: pending.name,
        itemKey: normalizeItemKey(pending.name),
        quantity: pending.quantity,
        unitPrice: pending.unitPrice,
        tier: r.tier,
        excess: r.excess,
      })
      setPending(null)
      setName('')
      setQty('1')
      setPrice('')
    } catch {
      setPending(null)
      setError(t('plan.saveFailed'))
    }
  }

  if (items.isError) {
    return (
      <div className="space-y-3">
        <p role="alert">{t('plan.loadFailed')}</p>
        <Button onClick={() => void items.refetch()}>{t('common.retry')}</Button>
      </div>
    )
  }

  const list = items.data ?? []
  const by = (tier: Tier) => list.filter((i) => i.tier === tier)
  const groups: { key: 'necessity' | 'need' | 'goal' | 'want' }[] = [
    { key: 'necessity' },
    { key: 'need' },
    { key: 'goal' },
    { key: 'want' },
  ]

  const row = (i: PlanItem) => (
    <ItemRow
      key={`${i.id}:${i.quantity}:${i.unitPrice}`}
      item={i}
      canWrite={canWrite}
      onSave={(qn, pr) => actions.update.mutateAsync({ id: i.id, quantity: qn, unitPrice: pr })}
      onDelete={() => actions.remove.mutate(i.id)}
    />
  )

  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-lg font-semibold">{t('plan.title')}</h2>
      <div className="space-y-2">
        <div className="flex items-start gap-2">
          <p className="flex-1 text-sm text-muted-foreground">{t('plan.orderNote')}</p>
          <Button
            variant="ghost"
            aria-label={t('plan.orderSource')}
            aria-expanded={showOrder}
            onClick={() => setShowOrder((s) => !s)}
          >
            ⓘ
          </Button>
        </div>
        {showOrder && <SourcesSheet question="order" onClose={() => setShowOrder(false)} />}
      </div>

      {canWrite && (
        <div className="flex flex-col gap-2 rounded-lg border border-dashed border-border p-3">
          <Input aria-label={t('plan.nameField')} placeholder={t('plan.namePlaceholder')} value={name} onChange={(e) => setName(e.target.value)} />
          <div className="flex gap-2">
            <Input aria-label={t('plan.quantityField')} inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} />
            <Input aria-label={t('plan.unitPriceField')} inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} />
          </div>
          {total !== null && preview && (
            <div className="text-sm">
              <p>{t('plan.total', { amount: formatTaka(total, locale) })}</p>
              <p>{t('plan.preview', { amount: formatTaka(preview.plannedLeft, locale) })}</p>
            </div>
          )}
          <Button disabled={statusLoading} onClick={check}>{t('plan.check')}</Button>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        </div>
      )}

      {list.length === 0 && !items.isPending && input.savingGoal === 0 && (
        <p className="text-muted-foreground">{t('plan.empty')}</p>
      )}

      {groups.map(({ key }) => {
        if (key === 'goal') {
          return (
            <section key={key} className="space-y-2">
              <h3 className="text-sm font-semibold text-muted-foreground">{t('plan.group.goal')}</h3>
              <div className="flex items-baseline justify-between rounded-lg bg-muted p-3">
                <p>{t('plan.goalRow')}</p>
                <p className="font-medium">{formatTaka(input.savingGoal, locale)}</p>
              </div>
            </section>
          )
        }
        const rows = by(key)
        if (rows.length === 0) return null
        return (
          <section key={key} className="space-y-2">
            <h3 className="text-sm font-semibold text-muted-foreground">{t(`plan.group.${key}`)}</h3>
            <ul className="flex flex-col gap-2">{rows.map(row)}</ul>
          </section>
        )
      })}

      {pending && (
        <ClassifyDialog
          ledgerId={ledgerId}
          itemName={pending.name}
          itemTotal={lineTotal(pending.quantity, pending.unitPrice)}
          input={input}
          onDone={(r) => void finish(r)}
          onCancel={() => setPending(null)}
        />
      )}
    </div>
  )
}
