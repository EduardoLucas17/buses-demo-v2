/**
 * Modal/Dialog M3.
 *
 * NO usa Radix (instalación pendiente Fase 2 nice-to-have). Por
 * ahora implementación simple con focus trap básico + backdrop click
 * + Escape close. Suficiente para kiosk touch-only (sin teclado
 * usuario, solo VirtualKeyboard).
 *
 * Z-index nombrado:
 * - backdrop: var(--z-modal-backdrop)  // 100
 * - modal:    var(--z-modal)           // 60
 */

import {
  useCallback,
  useEffect,
  useRef,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useKioskReducedMotion } from '@/src/shared/a11y/useKioskReducedMotion';
import { cn } from './cn';

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  description?: string;
  children: ReactNode;
  /**
   * Si false, click backdrop NO cierra modal (acción crítica).
   * Default: true.
   */
  dismissible?: boolean;
  className?: string;
  size?: 'sm' | 'md' | 'lg' | 'fullscreen';
}

const SIZE_CLASSES: Record<NonNullable<ModalProps['size']>, string> = {
  sm: 'max-w-md',
  md: 'max-w-2xl',
  lg: 'max-w-4xl',
  fullscreen: 'w-screen h-screen max-w-none rounded-none',
};

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  dismissible = true,
  className,
  size = 'md',
}: ModalProps) {
  const reduced = useKioskReducedMotion();
  const dialogRef = useRef<HTMLDivElement>(null);

  const handleKeyDown = useCallback(
    (e: KeyboardEvent<HTMLDivElement>) => {
      if (e.key === 'Escape' && dismissible) {
        e.stopPropagation();
        onClose();
      }
    },
    [dismissible, onClose],
  );

  useEffect(() => {
    if (open && dialogRef.current) {
      // Focus el modal para que screen readers anuncien.
      dialogRef.current.focus();
    }
  }, [open]);

  const initial = reduced ? { opacity: 1 } : { opacity: 0, scale: 0.96 };
  const animate = reduced
    ? { opacity: 1 }
    : { opacity: 1, scale: 1 };
  const exit = reduced ? { opacity: 0 } : { opacity: 0, scale: 0.96 };

  return (
    <AnimatePresence>
      {open && (
        <>
          {/* Backdrop */}
          <motion.div
            className="fixed inset-0 bg-scrim/40 z-modal-backdrop"
            onClick={dismissible ? onClose : undefined}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            aria-hidden
          />
          {/* Dialog */}
          <motion.div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={title ? 'modal-title' : undefined}
            aria-describedby={description ? 'modal-desc' : undefined}
            tabIndex={-1}
            onKeyDown={handleKeyDown}
            className={cn(
              'fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-modal',
              'w-[calc(100vw-2rem)]',
              SIZE_CLASSES[size],
              'rounded-xl bg-surface-container-high text-on-surface',
              'shadow-[var(--shadow-elevation-2)]',
              'p-8 outline-none',
              'focus-visible:ring-4 focus-visible:ring-primary/30',
              size === 'fullscreen' &&
                'left-0 top-0 translate-x-0 translate-y-0',
              className,
            )}
            initial={initial}
            animate={animate}
            exit={exit}
            transition={{
              duration: reduced ? 0.05 : 0.22,
              ease: [0.2, 0, 0, 1],
            }}
          >
            {title && (
              <h2
                id="modal-title"
                className="mb-2 text-headline-medium font-semibold"
              >
                {title}
              </h2>
            )}
            {description && (
              <p id="modal-desc" className="mb-6 text-body-medium text-on-surface-variant">
                {description}
              </p>
            )}
            {children}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
