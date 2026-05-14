import { MapPin, Search as SearchIcon } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useTranslation } from 'react-i18next';
import { usePrefersReducedMotion } from '@/src/shared/a11y/usePrefersReducedMotion';
import { useKioskAiHighlight } from '@/src/application/kiosk/kioskAiHighlightStore';

type Props = {
  origin: string;
  showOriginPicker: boolean;
  originQuery: string;
  onOriginQueryChange: (value: string) => void;
  filteredOrigins: string[];
  onTogglePicker: () => void;
  onSelectCity: (city: string) => void;
  onOpenKeyboardForOrigin: () => void;
};

export function SearchOriginBlock({
  origin,
  showOriginPicker,
  originQuery,
  onOriginQueryChange,
  filteredOrigins,
  onTogglePicker,
  onSelectCity,
  onOpenKeyboardForOrigin,
}: Props) {
  const { t } = useTranslation();
  const reducedMotion = usePrefersReducedMotion();
  const originAiHl = useKioskAiHighlight('search-origin-area');

  return (
    <div
      className={`search-field rounded-lg p-5 sm:rounded-xl sm:p-8 ${
        originAiHl
          ? 'border-2 border-primary/45 bg-primary-fixed/75 ring-2 ring-primary/25'
          : 'border border-outline-variant/15 bg-white'
      }`}
      data-kiosk-ai-key="search-origin-area"
    >
      <p className="mb-3 text-xl font-bold uppercase tracking-widest text-outline">{t('search.originLabel')}</p>
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-3 rounded-2xl border-2 border-outline-variant/25 bg-surface-container-low px-4 py-4 sm:py-5">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-secondary/15 sm:h-14 sm:w-14">
            <MapPin className="text-secondary" size={28} />
          </div>
          <div className="min-w-0 flex-1">
            <p
              className={`font-headline text-2xl font-bold sm:text-3xl ${
                origin.trim() ? 'text-on-surface' : 'text-outline'
              }`}
            >
              {origin.trim() ? origin : t('search.selectOriginPrompt')}
            </p>
            <p className="text-sm text-on-surface-variant">{t('search.originSubline')}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onTogglePicker}
          className="self-start rounded-full border-2 border-outline-variant/30 px-5 py-2 font-headline text-sm font-bold text-primary transition-colors hover:border-secondary hover:bg-secondary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 sm:text-base"
        >
          {showOriginPicker ? t('search.changeOriginClose') : t('search.changeOriginOpen')}
        </button>
        <AnimatePresence>
          {showOriginPicker && (
            <motion.div
              initial={reducedMotion ? false : { height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={reducedMotion ? { opacity: 0 } : { height: 0, opacity: 0 }}
              transition={{ duration: reducedMotion ? 0 : 0.25 }}
              className="overflow-hidden"
            >
              <div className="relative rounded-2xl border border-outline-variant/20 bg-surface-container-lowest">
                <SearchIcon className="pointer-events-none absolute left-4 top-1/2 h-6 w-6 -translate-y-1/2 text-outline" />
                <input
                  id="search-kbd-origin"
                  type="text"
                  inputMode="none"
                  readOnly
                  value={originQuery}
                  onChange={e => onOriginQueryChange(e.target.value)}
                  onClick={onOpenKeyboardForOrigin}
                  onFocus={e => {
                    e.preventDefault();
                    onOpenKeyboardForOrigin();
                  }}
                  placeholder={t('search.originPlaceholder')}
                  aria-label={t('search.originAria')}
                  className="w-full cursor-pointer rounded-2xl border-1 border-outline-variant/70 bg-transparent py-4 pl-14 pr-4 font-headline text-xl text-on-surface outline-none placeholder:text-outline focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 sm:text-2xl"
                />
              </div>
              <ul className="mt-2 max-h-56 overflow-y-auto rounded-2xl border-1 border-outline-variant/4 bg-white">
                {filteredOrigins.map(city => (
                  <li key={city}>
                    <button
                      type="button"
                      onClick={() => onSelectCity(city)}
                      className={`w-full border-b border-outline-variant/10 px-4 py-4 text-left font-headline text-lg transition-colors last:border-0 hover:bg-surface-container focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary sm:py-5 sm:text-xl ${
                        origin === city ? 'bg-secondary/10 font-bold text-primary' : 'text-on-surface'
                      }`}
                    >
                      {city}
                    </button>
                  </li>
                ))}
              </ul>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
