import { useTranslation } from 'react-i18next'

/** The app icon, shown the way Vendschat shows its logo: above sign-in, and in the app header. */
export function AppLogo({ className = 'h-10 w-10', alt }: { className?: string; alt?: string }) {
  const { t } = useTranslation()
  return (
    <img
      src="/icon-192.png"
      alt={alt ?? t('app.name')}
      width={192}
      height={192}
      className={`object-contain ${className}`}
    />
  )
}
