import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import LanguageDetector from 'i18next-browser-languagedetector';
import translationES from '@/src/locales/es/translation.json';
import translationEN from '@/src/locales/en/translation.json';

function setDocumentLang(lng: string) {
  const short = lng.split('-')[0] ?? 'es';
  if (short === 'en') {
    document.documentElement.lang = 'en';
  } else if (short === 'qu') {
    document.documentElement.lang = 'qu';
  } else {
    document.documentElement.lang = 'es';
  }
}

void i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: {
      es: { translation: translationES },
      en: { translation: translationEN },
      // Quechua: por ahora hereda strings de ES como fallback hasta
      // tener traducción completa con hablante nativo. El switcher
      // sigue visible (diferenciador kiosk Perú) pero el contenido
      // muestra ES — preferible a romper la app o mostrar keys raw.
      qu: { translation: translationES },
    },
    fallbackLng: 'es',
    supportedLngs: ['es', 'en', 'qu'],
    nonExplicitSupportedLngs: true, // 'es-PE' → 'es', 'qu-PE' → 'qu'
    load: 'languageOnly',
    interpolation: { escapeValue: false },
    detection: {
      order: ['localStorage', 'navigator'],
      caches: ['localStorage'],
      lookupLocalStorage: 'i18nextLng',
    },
  });

setDocumentLang(i18n.language);
i18n.on('languageChanged', lng => {
  setDocumentLang(lng);
});

export default i18n;
