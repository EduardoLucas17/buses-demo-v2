import { useTranslation } from 'react-i18next';
import { Globe } from 'lucide-react';

/** Selector de idioma solo para la pantalla de bienvenida. */
export function LanguageSwitcher() {
  const { i18n, t } = useTranslation();
  const isEn = i18n.language.startsWith('en');

  const toggle = () => {
    void i18n.changeLanguage(isEn ? 'es' : 'en');
  };

  const labelEs = t('language.es');
  const labelEn = t('language.en');

  return (
    <button
      type="button"
      onClick={toggle}
      className="welcome-card group flex flex-col items-center gap-2 opacity-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/60 sm:gap-3"
      aria-label={t('language.toggleAria')}
    >
      <div className="flex h-20 w-20 items-center justify-center rounded-full bg-secondary text-white transition-transform group-hover:scale-105 group-active:scale-95 sm:h-24 sm:w-24">
        <Globe size={40} aria-hidden />
      </div>
      <span className="font-headline text-lg font-bold uppercase tracking-wider text-white sm:text-xl">
        {isEn ? labelEn : labelEs}
      </span>
    </button>
  );
}
