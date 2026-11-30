import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Input } from '@/components/ui/input'
import { formatTaka, parseAmount } from '@/domain/amount'
import { emergencyTarget } from '@/domain/savings'
import { SAVINGS_SOURCES } from '@/domain/sources'
import { useLedgerContext } from '@/features/ledger/context'
import { useAverageSpent, useSectorActions, useSectors, type Sector, type SectorPatch } from './api'
import { MoveForm, WithdrawForm } from './MoneyForms'
import SplitEditor from './SplitEditor'
import { hasSeededName, useSectorName } from './sectorName'
import SunnahTemplate from './SunnahTemplate'

function useFormat() {
  const { i18n } = useTranslation()
  const locale = i18n.language === 'en' ? 'en' : 'bn'
  const tag = locale === 'en' ? 'en-BD' : 'bn-BD'
  return {
    money: (n: number) => formatTaka(n, locale),
    percent: (n: number) => `${new Intl.NumberFormat(tag, { maximumFractionDigits: 2 }).format(n)}%`,
  }
}

function SectorRow({
  sector,
  canWrite,
  avgSpent,
  onUpdate,
  onDelete,
}: {
  sector: Sector
  canWrite: boolean
  avgSpent: number | null | undefined
  onUpdate: (patch: SectorPatch) => Promise<void>
  onDelete: () => Promise<void>
}) {
  const { t } = useTranslation()
  const fmt = useFormat()
  const label = useSectorName()(sector)
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState(label)
  const [target, setTarget] = useState(sector.targetAmount == null ? '' : String(sector.targetAmount))
  const [error, setError] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [busy, setBusy] = useState(false)
  const [showSource, setShowSource] = useState(false)

  const isUnallocated = sector.kind === 'unallocated'
  const hasTarget = sector.targetAmount != null && sector.targetAmount > 0
  const progress = hasTarget ? Math.min(100, Math.max(0, (sector.balance / sector.targetAmount!) * 100)) : 0

  async function save() {
    const trimmed = name.trim()
    if (!trimmed) return setError(t('savings.needName'))
    let targetAmount: number | null = null
    if (target.trim() !== '') {
      const r = parseAmount(target)
      if (!r.ok) return setError(t('savings.invalidAmount'))
      targetAmount = r.value > 0 ? r.value : null
    }
    setBusy(true)
    setError(null)
    try {
      // An untouched default name stays the seeded one, so it keeps following the language.
      const keepDefault = hasSeededName(sector) && trimmed === label
      await onUpdate(keepDefault ? { targetAmount } : { name: trimmed, targetAmount })
      setEditing(false)
    } catch {
      setError(t('savings.saveFailed'))
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    setBusy(true)
    try {
      await onDelete()
    } catch {
      setError(t('savings.saveFailed'))
    } finally {
      setBusy(false)
      setConfirmDelete(false)
    }
  }

  return (
    <li className="space-y-2 rounded-lg border border-border p-3">
      <div className="flex items-baseline justify-between gap-2">
        <p className="font-medium">{label}</p>
        <p>{t('savings.balance', { amount: fmt.money(sector.balance) })}</p>
      </div>

      {hasTarget && (
        <div className="space-y-1">
          <div
            role="progressbar"
            aria-label={label}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(progress)}
            className="h-2 overflow-hidden rounded-full bg-muted"
          >
            <div className="h-full bg-primary" style={{ width: `${progress}%` }} />
          </div>
          <p className="text-sm text-muted-foreground">
            {t('savings.target', { amount: fmt.money(sector.targetAmount!) })} · {t('savings.progress', { percent: fmt.percent(Math.round(progress)) })}
          </p>
        </div>
      )}

      {isUnallocated ? (
        <p className="text-sm text-muted-foreground">{t('savings.unallocatedNote')}</p>
      ) : (
        <p className="text-sm text-muted-foreground">
          {sector.splitAmount != null
            ? t('savings.splitFixed', { amount: fmt.money(sector.splitAmount) })
            : sector.splitPercent == null
              ? t('savings.noSplit')
              : t('savings.split', { percent: fmt.percent(sector.splitPercent), label: t('savings.suggestionLabel') })}
        </p>
      )}

      {sector.kind === 'emergency' && avgSpent != null && avgSpent > 0 && (
        <div className="space-y-1 text-sm text-muted-foreground">
          <p>
            {t('savings.emergencyHint', {
              min: fmt.money(emergencyTarget(avgSpent).min),
              max: fmt.money(emergencyTarget(avgSpent).max),
            })}
          </p>
          <Button variant="ghost" aria-expanded={showSource} onClick={() => setShowSource(!showSource)}>
            {t('savings.emergencySource')}
          </Button>
          {showSource && (
            <div className="space-y-1 rounded-lg bg-muted p-2">
              <p>{t(SAVINGS_SOURCES.emergencyFund.i18nKey)}</p>
              <p>{SAVINGS_SOURCES.emergencyFund.citation}</p>
              <a href={SAVINGS_SOURCES.emergencyFund.url} target="_blank" rel="noreferrer" className="block break-all underline">
                {SAVINGS_SOURCES.emergencyFund.url}
              </a>
            </div>
          )}
        </div>
      )}

      {editing && (
        <div className="space-y-2">
          <label className="block text-sm font-medium" htmlFor={`name-${sector.id}`}>
            {t('savings.nameField')}
          </label>
          <Input id={`name-${sector.id}`} value={name} onChange={(e) => setName(e.target.value)} />
          <label className="block text-sm font-medium" htmlFor={`target-${sector.id}`}>
            {t('savings.targetField')}
          </label>
          <Input id={`target-${sector.id}`} inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} />
        </div>
      )}
      {error && <p role="alert">{error}</p>}

      {canWrite && !isUnallocated && (
        <div className="flex flex-wrap gap-2">
          {editing ? (
            <>
              <Button onClick={() => void save()} disabled={busy}>
                {t('savings.save')}
              </Button>
              <Button variant="outline" onClick={() => setEditing(false)}>
                {t('common.cancel')}
              </Button>
            </>
          ) : (
            <Button variant="outline" onClick={() => setEditing(true)}>
              {t('savings.edit')}
            </Button>
          )}
          <Button variant="ghost" disabled={sector.balance !== 0} onClick={() => setConfirmDelete(true)}>
            {t('savings.delete')}
          </Button>
        </div>
      )}
      {canWrite && !isUnallocated && sector.balance !== 0 && (
        <p className="text-sm text-muted-foreground">{t('savings.deleteBlocked')}</p>
      )}
      {confirmDelete && (
        <ConfirmDialog
          title={t('savings.deleteTitle')}
          body={t('savings.deleteBody', { name: label })}
          confirmLabel={t('savings.delete')}
          busy={busy}
          onConfirm={() => void remove()}
          onCancel={() => setConfirmDelete(false)}
        />
      )}
    </li>
  )
}

function AddSector({ onAdd }: { onAdd: (name: string) => Promise<unknown> }) {
  const { t } = useTranslation()
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)
  async function add() {
    if (!name.trim()) return setError(t('savings.needName'))
    setError(null)
    try {
      await onAdd(name.trim())
      setName('')
    } catch {
      setError(t('savings.saveFailed'))
    }
  }
  return (
    <section aria-label={t('savings.addTitle')} className="space-y-2 rounded-lg border border-border p-3">
      <h3 className="font-semibold">{t('savings.addTitle')}</h3>
      <label className="block text-sm font-medium" htmlFor="new-sector">
        {t('savings.nameField')}
      </label>
      <Input id="new-sector" value={name} onChange={(e) => setName(e.target.value)} />
      {error && <p role="alert">{error}</p>}
      <Button onClick={() => void add()}>{t('savings.addButton')}</Button>
    </section>
  )
}

export default function SavingsPage() {
  const { t } = useTranslation()
  const { ledgerId, month, canWrite } = useLedgerContext()
  const sectors = useSectors(ledgerId)
  const avg = useAverageSpent(ledgerId, month)
  const actions = useSectorActions(ledgerId, month)
  const [splitting, setSplitting] = useState(false)

  if (sectors.isError) {
    return (
      <div className="space-y-3">
        <p role="alert">{t('savings.loadFailed')}</p>
        <Button onClick={() => void sectors.refetch()}>{t('common.retry')}</Button>
      </div>
    )
  }
  const list = sectors.data ?? []

  async function applySunnah() {
    // The family sector is found by its kind, whatever it is called now or in which language.
    let familyId = list.find((s) => s.kind === 'family')?.id
    if (!familyId) familyId = await actions.addFamily.mutateAsync()
    const thirds = new Map<string, number>([[familyId, 33.33]])
    for (const s of list) {
      if (s.kind === 'sadaqah') thirds.set(s.id, 33.33)
      if (s.kind === 'investment') thirds.set(s.id, 33.34)
    }
    const splits = [
      ...list.filter((s) => s.kind !== 'unallocated' && !thirds.has(s.id)).map((s) => ({ id: s.id, percent: 0, amount: null })),
      ...[...thirds].map(([id, percent]) => ({ id, percent, amount: null })),
    ]
    await actions.setSplits.mutateAsync(splits)
  }

  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-lg font-semibold">{t('savings.title')}</h2>
      <p className="text-sm text-muted-foreground">{t('savings.suggestionNote')}</p>
      <p className="text-sm text-muted-foreground">{t('savings.recordNote')}</p>

      {sectors.isPending && <p role="status">{t('common.loading')}</p>}
      <ul className="flex flex-col gap-2">
        {list.map((s) => (
          <SectorRow
            key={s.id}
            sector={s}
            canWrite={canWrite}
            avgSpent={avg.data}
            onUpdate={(patch) => actions.update.mutateAsync({ id: s.id, patch })}
            onDelete={() => actions.remove.mutateAsync(s.id)}
          />
        ))}
      </ul>

      {canWrite && list.length > 0 && (
        <>
          {splitting ? (
            <SplitEditor
              sectors={list}
              onSave={(splits) => actions.setSplits.mutateAsync(splits)}
              onCancel={() => setSplitting(false)}
            />
          ) : (
            <Button variant="outline" onClick={() => setSplitting(true)}>
              {t('savings.editSplits')}
            </Button>
          )}
          <WithdrawForm sectors={list} onSave={(v) => actions.withdraw.mutateAsync(v)} />
          <MoveForm sectors={list} onSave={(v) => actions.move.mutateAsync(v)} />
          <AddSector onAdd={(name) => actions.addCustom.mutateAsync(name)} />
        </>
      )}
      <SunnahTemplate canWrite={canWrite && list.length > 0} onApply={applySunnah} />
    </div>
  )
}
