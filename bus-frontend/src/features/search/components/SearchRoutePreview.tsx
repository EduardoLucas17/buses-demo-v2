import { ArrowRight, MapPin } from 'lucide-react';
import { useTranslation } from 'react-i18next';

type Props = {
  origin: string;
  destination: string;
};

/** Resumen visual del trayecto con datos ya cargados (sin llamadas extra). */
export function SearchRoutePreview({ origin, destination }: Props) {
  const { t } = useTranslation();
  const o = origin.trim();
  const d = destination.trim();
  const hasDest = Boolean(d);

  return (
    <div
      className="search-field rounded-lg border border-primary/20 bg-gradient-to-br from-primary-fixed/60 via-white to-secondary-fixed/25 p-4 sm:rounded-xl sm:p-5 md:p-6"
      aria-label={t('search.routePreviewAria')}
    >
      <p className="mb-3 text-center font-sans text-[10px] font-bold uppercase tracking-[0.2em] text-primary sm:text-xs">
        {t('search.routePreviewLabel')}
      </p>
      <div className="flex flex-wrap items-stretch justify-center gap-2 sm:gap-3">
        <div className="flex min-h-[4rem] min-w-0 flex-1 basis-[min(100%,22rem)] flex-col justify-center rounded-2xl border-2 border-outline-variant/20 bg-white px-3 py-2.5 sm:px-4 sm:py-3 md:min-h-[4.25rem]">
          <span className="mb-0.5 flex items-center gap-1 font-sans text-[9px] font-bold uppercase tracking-wider text-outline sm:text-[10px]">
            <MapPin className="shrink-0 text-secondary" size={14} aria-hidden />
            {t('search.routePreviewFrom')}
          </span>
          <span className="font-headline text-lg font-bold leading-snug text-on-surface sm:text-xl md:text-2xl">
            {o || '—'}
          </span>
        </div>

        <div className="flex shrink-0 items-center justify-center px-1 text-primary">
          <ArrowRight className="h-7 w-7 sm:h-8 sm:w-8 md:h-9 md:w-9" strokeWidth={2} aria-hidden />
        </div>

        <div
          className={`flex min-h-[4rem] min-w-0 flex-1 basis-[min(100%,22rem)] flex-col justify-center rounded-2xl border-2 px-3 py-2.5 sm:px-4 sm:py-3 md:min-h-[4.25rem] ${
            hasDest
              ? 'border-secondary/35 bg-white'
              : 'border-dashed border-outline-variant/35 bg-surface-container-low/80'
          }`}
        >
          <span className="mb-0.5 font-sans text-[9px] font-bold uppercase tracking-wider text-outline sm:text-[10px]">
            {t('search.routePreviewTo')}
          </span>
          <span
            className={`font-headline text-lg font-bold leading-snug sm:text-xl md:text-2xl ${
              hasDest ? 'text-primary-container' : 'text-on-surface-variant'
            }`}
          >
            {hasDest ? d : t('search.routePreviewToPlaceholder')}
          </span>
        </div>
      </div>
    </div>
  );
}
