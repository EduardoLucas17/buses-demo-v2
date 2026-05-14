import { ArrowRight } from 'lucide-react';
import { motion } from 'motion/react';
import { useTranslation } from 'react-i18next';
import {
  kioskFooterBarClasses,
  kioskFooterBarFixedClasses,
  kioskFooterPrimaryButtonClasses,
} from '@/src/shared/ui/kioskFooterClasses';

type Props = {
  seatCount: number;
  totalPrice: number;
  onConfirm: () => void;
  /** Texto del botón principal (p. ej. siguiente paso en ida y vuelta). */
  confirmLabel?: string;
  disabled?: boolean;
  /** Cuando va dentro del dock inferior junto al resumen (sin `position: fixed` propio). */
  embedded?: boolean;
  /** Oculta el border-top del footer para que fluya sin línea divisoria con el resumen superior. */
  flatTop?: boolean;
};

export function SeatSelectionFooter({
  seatCount,
  totalPrice,
  onConfirm,
  confirmLabel,
  disabled,
  embedded = false,
  flatTop = false,
}: Props) {
  const { t } = useTranslation();
  const seatLine =
    seatCount === 0
      ? t('seat.footer.totalLabel')
      : seatCount === 1
        ? t('seat.footer.oneSeatSelected')
        : t('seat.footer.seatsSelected', { count: seatCount });
  const defaultConfirm =
    seatCount === 0
      ? t('seat.footer.selectSeats')
      : seatCount === 1
        ? t('seat.footer.confirmOne')
        : t('seat.footer.confirmMany');

  const baseBar = embedded ? kioskFooterBarClasses : kioskFooterBarFixedClasses;
  const barClasses = flatTop ? baseBar.replace('border-t border-outline-variant/20', 'border-t-0') : baseBar;

  return (
    <motion.div
      initial={{ y: 48, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ delay: 0.1, type: 'spring', stiffness: 260, damping: 26 }}
      className={`${barClasses} sm:flex-row sm:items-center sm:justify-between`}
    >
      <div>
        <p className="mb-0.5 text-[10px] font-bold uppercase tracking-widest text-outline sm:text-xs">
          {seatLine}
        </p>
        <p className="font-headline text-3xl font-black tabular-nums text-primary sm:text-4xl">
          S/ {totalPrice.toFixed(2)}
        </p>
      </div>
      <button
        type="button"
        disabled={disabled ?? seatCount === 0}
        onClick={onConfirm}
        className={`${kioskFooterPrimaryButtonClasses(!(disabled ?? seatCount === 0))} sm:max-w-md sm:flex-none`}
      >
        {confirmLabel ?? defaultConfirm}
        <ArrowRight size={22} />
      </button>
    </motion.div>
  );
}
