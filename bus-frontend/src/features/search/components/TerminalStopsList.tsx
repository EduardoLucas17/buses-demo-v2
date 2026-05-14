import { useTranslation } from 'react-i18next';
import {
  KioskRailScrollPanel,
  KioskRailRow,
} from '@/src/features/kiosk/components/KioskRailPickList';

/**
 * Lista de paradas (`bus.droping.point`) dentro de una ciudad. Se usa
 * dos veces en `TerminalSelect` (origen + destino) — antes vivía como
 * componente local, extraído como parte de H6 del audit ruflo para
 * bajar la LoC de la screen.
 */

export type StopRow = { id: number; name: string };

export function TerminalStopsList({
  stops,
  selectedId,
  onSelect,
  accent,
  variant = 'default',
}: {
  stops: StopRow[];
  selectedId: number | null;
  onSelect: (id: number) => void;
  accent: 'secondary' | 'primary';
  variant?: 'default' | 'split';
}) {
  const { t } = useTranslation();
  const railAccent = accent === 'primary' ? 'primary' : 'secondary';
  const longList = stops.length > 12;

  const scrollSplit =
    'flex-1 min-h-0 scroll-y-touch scroll-y-kiosk-list no-scrollbar overflow-y-auto px-2 py-3 pr-10 sm:px-3.5 sm:py-4 sm:pr-11';
  const scrollDefault =
    'scroll-y-touch scroll-y-kiosk-list no-scrollbar max-h-[min(43vh,19.8rem)] overflow-y-auto px-2 py-3 pr-10 sm:max-h-[min(45vh,21.6rem)] sm:px-3.5 sm:py-4 sm:pr-11';

  return (
    <div className={variant === 'split' ? 'flex min-h-0 min-w-0 flex-1 flex-col' : undefined}>
      <KioskRailScrollPanel
        showFadeHint={longList}
        shellClassName={variant === 'split' ? 'flex min-h-0 min-w-0 flex-1 flex-col' : ''}
        scrollAreaClassName={variant === 'split' ? scrollSplit : scrollDefault}
      >
        <ul
          className={`flex flex-col ${variant === 'split' ? 'gap-2.5 sm:gap-3' : 'gap-2.5 sm:gap-3'}`}
          role="listbox"
          aria-label={t('terminal.listHeading')}
        >
          {stops.map(s => (
            <li key={s.id} className="min-w-0">
              <KioskRailRow
                label={s.name}
                selected={selectedId === s.id}
                onPick={() => onSelect(s.id)}
                accent={railAccent}
                listbox
              />
            </li>
          ))}
        </ul>
      </KioskRailScrollPanel>
    </div>
  );
}
