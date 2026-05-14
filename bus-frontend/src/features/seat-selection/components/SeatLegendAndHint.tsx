import { useEffect, useState } from 'react';
import { Info, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';

export type SeatLegendCategory = { label: string; variant: 'default' | 'premium' | 'economy' };

type Props = {
  /** No usado en el rediseño — la leyenda ahora es fija (libre/ocupado/selección). */
  categories?: SeatLegendCategory[];
};

const HINT_STORAGE_KEY = 'kiosk.seatSelection.hintSeen.v1';
const HINT_AUTO_HIDE_MS = 9000;

function Dot({ color, label }: { color: 'primary' | 'gray' | 'amber'; label: string }) {
  const cls =
    color === 'primary'
      ? 'bg-primary ring-primary/20'
      : color === 'amber'
        ? 'bg-secondary ring-secondary/30'
        : 'bg-outline/55 ring-outline/20';
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 font-headline text-[0.72rem] font-bold text-on-surface sm:text-xs">
      <span className={`inline-block h-2.5 w-2.5 rounded-full ring-4 ${cls}`} aria-hidden />
      {label}
    </span>
  );
}

export function SeatLegendAndHint(_props: Props) {
  const [showHint, setShowHint] = useState(false);

  useEffect(() => {
    try {
      if (sessionStorage.getItem(HINT_STORAGE_KEY)) return;
    } catch {
      // noop — sessionStorage puede no existir (modo restringido)
    }
    setShowHint(true);
    const t = window.setTimeout(() => dismiss(), HINT_AUTO_HIDE_MS);
    return () => window.clearTimeout(t);
  }, []);

  function dismiss() {
    setShowHint(false);
    try {
      sessionStorage.setItem(HINT_STORAGE_KEY, '1');
    } catch {
      // noop
    }
  }

  return (
    <>
      <div
        className="mb-2 flex shrink-0 flex-wrap items-center justify-center gap-x-4 gap-y-1.5 px-2 sm:mb-2.5 sm:gap-x-5"
        role="group"
        aria-label="Leyenda del mapa de asientos"
      >
        <Dot color="primary" label="Libre" />
        <Dot color="gray" label="Ocupado" />
        <Dot color="amber" label="Selección" />
      </div>

      <AnimatePresence>
        {showHint ? (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2 }}
            className="mb-2 flex items-center gap-2 rounded-full border border-secondary/25 bg-secondary-fixed/60 px-3 py-1.5 text-xs font-medium text-on-surface sm:mb-2.5 sm:text-sm"
            role="status"
          >
            <Info size={14} className="shrink-0 text-secondary" aria-hidden />
            <span className="flex-1">
              <span className="font-bold text-primary">Toca</span> para elegir o quitar ·{' '}
              <span className="font-bold text-primary">Mantén presionado</span> para ver detalles
            </span>
            <button
              type="button"
              onClick={dismiss}
              aria-label="Ocultar sugerencia"
              className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-outline transition-colors hover:bg-white/70"
            >
              <X size={13} />
            </button>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </>
  );
}
