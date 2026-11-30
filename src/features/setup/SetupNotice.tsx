import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'

/** Shown instead of the app when it has no Supabase connection or the database has no tables yet. */
export default function SetupNotice() {
  const { t } = useTranslation()
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-4 px-4">
      <h1 className="text-2xl font-semibold">{t('setup.noticeTitle')}</h1>
      <p role="status" className="text-muted-foreground">
        {t('setup.noticeBody')}
      </p>
      <Link to="/setup" className="flex min-h-11 items-center font-medium underline">
        {t('setup.noticeLink')}
      </Link>
    </main>
  )
}
