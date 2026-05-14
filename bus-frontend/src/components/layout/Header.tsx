import { Undo, RotateCcw } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useViaje } from '@/src/application/viaje/useViaje';
import { KioskCompanyLogo } from '@/src/components/branding/KioskCompanyLogo';
import { shellClasses } from '@/src/shared/layout/shellClasses';

export default function Header() {
  const { t } = useTranslation();
  const { state, handleBack, handleReset } = useViaje();
  const { screen } = state;

  return (
    <header className={shellClasses.header}>
      <div className="flex min-w-0 flex-1 items-center gap-3 sm:gap-6 md:gap-8">
        <KioskCompanyLogo alt={t('header.logoAlt')} className="h-10 w-auto object-contain sm:h-12 md:h-16" />
      </div>
      <div className="flex shrink-0 items-center gap-2 sm:gap-4">
        {screen !== 'WELCOME' && (
          <button
            type="button"
            onClick={handleBack}
            className="flex touch-manipulation items-center gap-1 rounded-xl border border-outline-variant/25 px-4 py-2 font-headline text-sm font-bold text-outline transition-colors hover:bg-surface-container-low motion-safe:active:scale-[0.98] sm:gap-2 sm:rounded-2xl sm:px-8 sm:py-3.5 sm:text-base"
          >
            <Undo className="h-5 w-5 shrink-0 sm:h-6 sm:w-6" aria-hidden />{' '}
            <span className="hidden sm:inline">{t('header.back')}</span>
          </button>
        )}
        <button
          type="button"
          onClick={handleReset}
          className="flex touch-manipulation items-center gap-1 rounded-xl border border-primary/25 px-4 py-2 font-headline text-sm font-bold text-primary transition-colors hover:bg-primary-fixed/40 motion-safe:active:scale-[0.98] sm:gap-2 sm:rounded-2xl sm:px-8 sm:py-3.5 sm:text-base"
        >
          <RotateCcw className="h-5 w-5 shrink-0 sm:h-6 sm:w-6" aria-hidden />{' '}
          <span className="hidden sm:inline">{t('header.reset')}</span>
        </button>
      </div>
    </header>
  );
}