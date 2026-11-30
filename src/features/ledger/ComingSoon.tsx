import { useTranslation } from 'react-i18next'

/** Stands in for the plan, expenses and savings pages until they are built. */
export default function ComingSoon() {
  const { t } = useTranslation()
  return <p className="text-muted-foreground">{t('ledger.comingSoon')}</p>
}
