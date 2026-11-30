import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import bn from './bn.json'
import en from './en.json'

void i18n.use(initReactI18next).init({
  resources: { bn: { translation: bn }, en: { translation: en } },
  lng: 'bn',
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
})

function syncDocument(lng: string) {
  document.documentElement.lang = lng
  document.title = i18n.t('app.name')
}
syncDocument(i18n.language)
i18n.on('languageChanged', syncDocument)

export default i18n
