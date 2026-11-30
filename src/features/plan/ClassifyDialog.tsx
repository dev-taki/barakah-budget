import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { formatTaka } from '@/domain/amount'
import { classify, type Answers, type Tier } from '@/domain/classify'
import { normalizeItemKey } from '@/domain/itemKey'
import type { QuestionKey } from '@/domain/sources'
import { computeStatus, goalShortfall, previewAdd, wantChecks, type StatusInput } from '@/domain/status'
import { saveVerdict, useVerdict } from './api'
import SourcesSheet from './SourcesSheet'

export type ClassifyResult = { tier: Tier; excess: boolean; answers: Answers; overrideReason?: string }

type Draft = { halal?: boolean; risk?: boolean; hardship?: boolean; excess?: boolean }
const ORDER = ['halal', 'risk', 'hardship', 'excess'] as const
const TIERS: Tier[] = ['necessity', 'need', 'want']

function toAnswers(d: Draft): Answers | null {
  if (d.halal === undefined) return null
  const a: Answers = { halal: d.halal }
  if (d.risk !== undefined) a.risk = d.risk
  if (d.risk === false && d.hardship !== undefined) a.hardship = d.hardship
  if (d.excess !== undefined) a.excess = d.excess
  return a
}

const TIER_SOURCE: Record<Tier, 'risk' | 'hardship' | 'want'> = {
  necessity: 'risk',
  need: 'hardship',
  want: 'want',
}

function TierBadge({ tier }: { tier: Tier }) {
  const { t } = useTranslation()
  const [showSource, setShowSource] = useState(false)
  return (
    <div className="space-y-2">
      <p className="flex items-baseline gap-2">
        <span className="text-xl font-semibold">{t(`classify.tier.${tier}`)}</span>
        <span className="text-sm text-muted-foreground">{t(`classify.tierClassical.${tier}`)}</span>
        <Button
          variant="ghost"
          aria-label={t('classify.tierSource')}
          aria-expanded={showSource}
          onClick={() => setShowSource((s) => !s)}
        >
          ⓘ
        </Button>
      </p>
      {showSource && <SourcesSheet question={TIER_SOURCE[tier]} onClose={() => setShowSource(false)} />}
    </div>
  )
}

function Question({ q, onAnswer }: { q: 'halal' | 'risk' | 'hardship' | 'excess'; onAnswer: (v: boolean) => void }) {
  const { t } = useTranslation()
  const [showSource, setShowSource] = useState(false)
  return (
    <div className="space-y-3">
      <div className="flex items-start gap-2">
        <p className="flex-1 text-base font-medium">{t(`classify.q.${q}`)}</p>
        <Button
          variant="ghost"
          aria-label={t('classify.sourceButton')}
          aria-expanded={showSource}
          onClick={() => setShowSource((s) => !s)}
        >
          ⓘ
        </Button>
      </div>
      {showSource && <SourcesSheet question={q} onClose={() => setShowSource(false)} />}
      <div className="flex gap-2">
        <Button className="flex-1" onClick={() => onAnswer(true)}>
          {t('classify.yes')}
        </Button>
        <Button className="flex-1" variant="outline" onClick={() => onAnswer(false)}>
          {t('classify.no')}
        </Button>
      </div>
    </div>
  )
}

function WantRow({ ok, okText, noText, own }: { ok: boolean; okText: string; noText: string; own?: QuestionKey }) {
  const { t } = useTranslation()
  const [showSource, setShowSource] = useState(false)
  return (
    <li className="space-y-1">
      <div className="flex items-center gap-2 text-sm">
        <span aria-hidden>{ok ? '✓' : '⚠'}</span>
        <span className={ok ? '' : 'font-medium'}>{ok ? okText : noText}</span>
        {own && (
          <>
            <span className="rounded bg-muted px-2 py-0.5 text-xs">{t('classify.ownRule')}</span>
            <Button
              variant="ghost"
              aria-label={t('classify.sourceButtonOwn')}
              aria-expanded={showSource}
              onClick={() => setShowSource((s) => !s)}
            >
              ⓘ
            </Button>
          </>
        )}
      </div>
      {own && showSource && <SourcesSheet question={own} onClose={() => setShowSource(false)} />}
    </li>
  )
}

/**
 * The Need/Want check. Asks the maqasid questions in order (skipped when this ledger already holds a
 * verdict for the item), shows the tier and, for a want, the gentle checks. Warnings never block.
 */
export default function ClassifyDialog({
  ledgerId,
  itemName,
  itemTotal,
  input,
  kind = 'plan',
  onDone,
  onCancel,
}: {
  kind?: 'plan' | 'expense'
  ledgerId: string
  itemName: string
  itemTotal: number
  input: StatusInput
  onDone: (r: ClassifyResult) => void
  onCancel?: () => void
}) {
  const { t, i18n } = useTranslation()
  const locale = i18n.language === 'en' ? 'en' : 'bn'
  const titleId = useId()
  const itemKey = normalizeItemKey(itemName)
  const stored = useVerdict(ledgerId, itemKey)
  const [draft, setDraft] = useState<Draft>({})
  const [reask, setReask] = useState(false)
  const [overriding, setOverriding] = useState(false)
  const [overrideTier, setOverrideTier] = useState<Tier | null>(null)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  const reused = !reask && stored.data ? stored.data : null
  const answers = reused ? reused.answers : toAnswers(draft)
  const result = reused
    ? ({ status: 'classified', tier: reused.tier, excess: !!reused.answers.excess } as const)
    : answers
      ? classify(answers)
      : ({ status: 'needs_answer', next: 'halal' } as const)

  const status = computeStatus(input)
  const after = previewAdd(input, { kind, amount: itemTotal })
  // The plan-overrun rule (planned left below zero) applies to plan adds only; an expense is
  // judged on the saving goal alone.
  const behind =
    kind === 'plan'
      ? Math.max(goalShortfall(after), after.plannedLeft < 0 ? -after.plannedLeft : 0)
      : goalShortfall(after)

  function answer(q: (typeof ORDER)[number], v: boolean) {
    setDraft((d) => {
      const next = { ...d, [q]: v }
      if (q === 'risk' && v) delete next.hardship
      return next
    })
  }
  function goBack() {
    setDraft((d) => {
      const last = [...ORDER].reverse().find((k) => d[k] !== undefined)
      if (!last) return d
      const next = { ...d }
      delete next[last]
      return next
    })
  }

  async function confirm(tier: Tier, excess: boolean, a: Answers, overrideReason?: string) {
    setBusy(true)
    setFailed(false)
    try {
      if (!reused || overrideReason !== undefined) {
        await saveVerdict(ledgerId, itemKey, { tier, answers: a, overrideReason })
      }
      onDone({ tier, excess, answers: a, ...(overrideReason !== undefined ? { overrideReason } : {}) })
    } catch {
      setFailed(true)
      setBusy(false)
    }
  }

  let body: React.ReactNode
  if (stored.isPending && !!itemKey) {
    body = <p role="status">{t('classify.loading')}</p>
  } else if (result.status === 'not_halal') {
    body = (
      <div className="space-y-3">
        <p>{t('classify.notHalal')}</p>
        <div className="flex gap-2">
          <Button variant="outline" onClick={goBack}>
            {t('classify.back')}
          </Button>
          <Button onClick={onCancel}>{t('classify.close')}</Button>
        </div>
      </div>
    )
  } else if (result.status === 'needs_answer') {
    body = (
      <div className="space-y-3">
        <Question key={result.next} q={result.next === 'halal' ? 'halal' : result.next} onAnswer={(v) => answer(result.next, v)} />
        {draft.halal !== undefined && (
          <Button variant="ghost" onClick={goBack}>
            {t('classify.back')}
          </Button>
        )}
      </div>
    )
  } else {
    const a = answers as Answers
    const tier = overriding && overrideTier ? overrideTier : result.tier
    const reasonText = reason.trim()
    const blocked = overriding && !reasonText
    const checks = wantChecks(itemTotal, status)
    body = (
      <div className="space-y-4">
        {reused && <p className="text-sm text-muted-foreground">{t('classify.remembered')}</p>}
        <div>
          <p className="text-sm text-muted-foreground">{t('classify.result')}</p>
          <TierBadge tier={tier} />
        </div>
        {result.excess && <p className="text-sm">{t('classify.excessNudge')}</p>}
        {tier === 'want' && (
          <section className="space-y-2">
            <h3 className="text-sm font-semibold">{t('classify.wantChecks')}</h3>
            <ul className="space-y-1">
              <WantRow ok={checks.affordTwice} okText={t('classify.twiceOk')} noText={t('classify.twiceNo')} own="affordTwice" />
              <WantRow ok={checks.fullAmountNow} okText={t('classify.fullOk')} noText={t('classify.fullNo')} />
            </ul>
            {(!checks.affordTwice || !checks.fullAmountNow) && (
              <p className="text-sm text-muted-foreground">{t('classify.warnHint')}</p>
            )}
          </section>
        )}
        <div className="space-y-1 text-sm">
          <p>
            {kind === 'plan'
              ? t('classify.after', { amount: formatTaka(after.plannedLeft, locale) })
              : t('classify.afterExpense', { amount: formatTaka(after.availableNow, locale) })}
          </p>
          {behind > 0 && <p className="font-medium">{t('classify.behind', { amount: formatTaka(behind, locale) })}</p>}
        </div>

        {overriding ? (
          <div className="space-y-2">
            <div role="group" aria-label={t('classify.override')} className="flex gap-1">
              {TIERS.map((x) => (
                <Button
                  key={x}
                  variant={tier === x ? 'default' : 'outline'}
                  aria-pressed={tier === x}
                  onClick={() => setOverrideTier(x)}
                >
                  {t(`classify.tier.${x}`)}
                </Button>
              ))}
            </div>
            <label htmlFor={`${titleId}-reason`} className="block text-sm font-medium">
              {t('classify.overrideReason')}
            </label>
            <p className="text-xs text-muted-foreground">{t('classify.overrideHint')}</p>
            <textarea
              id={`${titleId}-reason`}
              className="min-h-20 w-full rounded-lg border border-border bg-background p-3 text-base"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            <Button
              variant="ghost"
              onClick={() => {
                setOverriding(true)
                setOverrideTier(result.tier)
              }}
            >
              {t('classify.override')}
            </Button>
            {reused ? (
              <Button variant="ghost" onClick={() => setReask(true)}>
                {t('classify.reask')}
              </Button>
            ) : (
              <Button variant="ghost" onClick={goBack}>
                {t('classify.back')}
              </Button>
            )}
          </div>
        )}

        {failed && <p role="alert" className="text-sm text-destructive">{t('classify.saveFailed')}</p>}
        <Button
          className="w-full"
          disabled={busy || blocked}
          onClick={() => void confirm(tier, result.excess, a, overriding ? reasonText : undefined)}
        >
          {busy ? t('classify.saving') : t('classify.confirm')}
        </Button>
      </div>
    )
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="max-h-full w-full max-w-sm space-y-4 overflow-y-auto rounded-xl bg-background p-5"
      >
        <div className="space-y-1">
          <h2 id={titleId} className="text-lg font-semibold">
            {t('classify.title')}
          </h2>
          <p className="text-sm text-muted-foreground">
            {t('classify.forItem', { name: itemName.trim(), total: formatTaka(itemTotal, locale) })}
          </p>
        </div>
        {body}
        {onCancel && result.status !== 'not_halal' && (
          <Button variant="ghost" className="w-full" onClick={onCancel}>
            {t('common.cancel')}
          </Button>
        )}
      </div>
    </div>
  )
}
