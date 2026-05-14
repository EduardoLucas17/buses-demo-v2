import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

/**
 * Jerarquía (DESIGN.md): cuerpo/etiquetas → Inter (`font-sans`); titular pantalla → Poppins (`font-headline`).
 */
export function SearchScreenHeader() {
  const { t } = useTranslation();

  const greeting = useMemo(() => {
    const h = new Date().getHours();
    if (h >= 5 && h < 12) return t('search.greetingMorning');
    if (h >= 12 && h < 20) return t('search.greetingAfternoon');
    return t('search.greetingEvening');
  }, [t]);

  return (
    <div className="search-header">
      <p className="mb-1.5 font-sans text-[11px] font-bold uppercase tracking-[0.22em] text-secondary sm:text-xs">
        {t('search.stepEyebrow')}
      </p>
      <p className="mb-2 font-sans text-lg font-semibold leading-snug text-on-surface sm:text-xl md:text-2xl">
        {greeting}
      </p>
      <h1 className="mb-2.5 font-headline text-2xl font-extrabold leading-[1.12] tracking-tight text-primary sm:text-3xl md:text-4xl">
        {t('search.title')}
      </h1>
   
    </div>
  );
}
