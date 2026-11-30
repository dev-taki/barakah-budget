import { useTranslation } from 'react-i18next'
import { formatTaka } from '@/domain/amount'
import { goalShortfall, type LedgerStatus } from '@/domain/status'

const FIGURES = [
  ['income', 'income'],
  ['plannedLeft', 'plannedLeft'],
  ['spent', 'spent'],
  ['availableNow', 'availableNow'],
  ['saved', 'saved'],
] as const

export default function StatusHeader({ status }: { status: LedgerStatus }) {
  const { t, i18n } = useTranslation()
  const locale = i18n.language === 'en' ? 'en' : 'bn'
  const shortfall = goalShortfall(status)
  return (
    <section aria-label={t('status.title')} className="rounded-lg border border-border p-3">
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-5">
        {FIGURES.map(([key, label]) => (
          <div key={key}>
            <dt className="text-xs text-muted-foreground">{t(`status.${label}`)}</dt>
            <dd className="text-base font-semibold">{formatTaka(status[key], locale)}</dd>
            {key === 'saved' && (
              <dd className="text-xs text-muted-foreground">
                {t('status.goal', { amount: formatTaka(status.savingGoal, locale) })}
              </dd>
            )}
          </div>
        ))}
      </dl>
      {shortfall > 0 && (
        <p className="mt-2 text-sm">{t('status.behindGoal', { amount: formatTaka(shortfall, locale) })}</p>
      )}
    </section>
  )
}
