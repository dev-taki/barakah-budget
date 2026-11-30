import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'

export default function PrivacyPage() {
  const { t } = useTranslation()
  const sections: [string, string[]][] = [
    ['personalTitle', ['personal']],
    ['operatorTitle', ['operator1', 'operator2', 'noEncryption']],
    ['dataTitle', ['data']],
    ['rulingTitle', ['ruling']],
    ['deleteTitle', ['delete']],
  ]
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col gap-6 px-4 py-8">
      <header className="space-y-2">
        <p className="text-sm font-medium text-muted-foreground">{t('app.name')}</p>
        <h1 className="text-2xl font-semibold">{t('privacy.title')}</h1>
        <p className="text-muted-foreground">{t('privacy.intro')}</p>
      </header>
      {sections.map(([title, bodies]) => (
        <section key={title} className="space-y-2">
          <h2 className="text-lg font-semibold">{t(`privacy.${title}`)}</h2>
          {bodies.map((b) => (
            <p key={b}>{t(`privacy.${b}`)}</p>
          ))}
        </section>
      ))}
      <Link to="/" className="flex min-h-11 items-center underline">
        {t('privacy.back')}
      </Link>
    </main>
  )
}
