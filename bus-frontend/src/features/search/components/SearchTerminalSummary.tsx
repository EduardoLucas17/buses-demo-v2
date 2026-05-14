import { MapPin } from 'lucide-react';
import { useTranslation } from 'react-i18next';

type Props = {
  /** Nombre de la ciudad de origen (`bus.point`), p. ej. Lima. */
  cityName: string;
  /** Ir a la pantalla donde se elige el terminal concreto (requiere ciudad destino + fechas). */
  onChooseTerminals: () => void;
  canNavigateToTerminals: boolean;
};

/** Ciudad de salida del viaje; el terminal concreto se confirma en el paso siguiente. */
export function SearchTerminalSummary({
  cityName,
  onChooseTerminals,
  canNavigateToTerminals,
}: Props) {
  const { t } = useTranslation();
  const label = cityName.trim() || t('search.terminalUnset');

  return (
    <div
      className="search-field rounded-lg border border-outline-variant/15 bg-white p-4 sm:rounded-xl sm:p-6 md:p-7"
      data-kiosk-ai-key="search-terminal-summary"
    >
      <p className="mb-2.5 font-headline text-lg font-bold uppercase tracking-[0.18em] text-outline sm:text-xl">{t('search.originLabel')}</p>
      <div className="flex flex-col gap-3 md:gap-4">
        <div className="flex items-center gap-3 rounded-2xl border-2 border-outline-variant/25 bg-surface-container-low px-3 py-3 sm:gap-3.5 sm:px-4 sm:py-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-secondary/15 sm:h-14 sm:w-14">
            <MapPin className="text-secondary" size={24} aria-hidden />
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-headline text-xl font-bold leading-tight text-on-surface sm:text-2xl md:text-3xl">{label}</p>
            <p className="mt-0.5 font-sans text-xs leading-snug text-on-surface-variant sm:text-sm">{t('search.cityOriginSubline')}</p>
          </div>
        </div>
     
      </div>
    </div>
  );
}
