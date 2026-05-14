/**
 * TravelingGlow — Apple-Intelligence-style ring que viaja entre
 * fields cuando el agente IA llena el formulario en secuencia.
 *
 * Implementación: `<motion.div layoutId="ai-glow">`. Framer Motion
 * anima la transición de un bbox al siguiente con spring M3
 * emphasized (stiffness 300, damping 28).
 *
 * Uso:
 * ```tsx
 * <TravelingGlow active>
 *   <Field id="origin">...</Field>
 *   <Field id="destination">...</Field>
 * </TravelingGlow>
 * ```
 *
 * Cada `Field` declara `data-ai-glow-target={id}`. El glow es un
 * `motion.div` posicionado absoluto que matchea bbox del field
 * activo. Fade out al `completed-field`.
 *
 * Reduced motion: NO renderiza el ring viajante (BorderBeam
 * estático ya cubre el field individual).
 */

import { useEffect, useState, type ReactNode } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useAiHighlight } from '@/src/application/kiosk/aiHighlightStore';
import { useKioskReducedMotion } from '@/src/shared/a11y/useKioskReducedMotion';

interface BBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface TravelingGlowProps {
  /** Container del que se mide el bbox relativo. */
  rootRef?: React.RefObject<HTMLElement>;
  children: ReactNode;
}

/**
 * Encuentra el elemento con `data-ai-glow-target={fieldKey}` y
 * retorna su bbox relativo a `root`.
 */
function getFieldBBox(root: HTMLElement | null, fieldKey: string): BBox | null {
  if (!root) return null;
  const el = root.querySelector<HTMLElement>(
    `[data-ai-glow-target="${CSS.escape(fieldKey)}"]`,
  );
  if (!el) return null;
  const rootRect = root.getBoundingClientRect();
  const elRect = el.getBoundingClientRect();
  return {
    x: elRect.left - rootRect.left,
    y: elRect.top - rootRect.top,
    width: elRect.width,
    height: elRect.height,
  };
}

export function TravelingGlow({
  rootRef,
  children,
}: TravelingGlowProps) {
  const ai = useAiHighlight();
  const reduced = useKioskReducedMotion();
  const [bbox, setBBox] = useState<BBox | null>(null);

  // Sigue al field activo. Re-mide cuando cambia el state o el viewport.
  useEffect(() => {
    if (ai.kind !== 'filling-field') {
      setBBox(null);
      return;
    }
    const root = rootRef?.current ?? document.body;
    const measure = () => setBBox(getFieldBBox(root, ai.fieldKey));
    measure();
    window.addEventListener('resize', measure);
    return () => {
      window.removeEventListener('resize', measure);
    };
  }, [ai, rootRef]);

  return (
    <>
      {children}
      {/* Ring portal sobre el container con position:relative. */}
      {!reduced && (
        <AnimatePresence>
          {bbox && ai.kind === 'filling-field' && (
            <motion.div
              key="ai-glow"
              layoutId="ai-glow"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{
                layout: { type: 'spring', stiffness: 300, damping: 28 },
                opacity: { duration: 0.18 },
              }}
              className="pointer-events-none absolute z-popover rounded-lg"
              style={{
                left: bbox.x - 4,
                top: bbox.y - 4,
                width: bbox.width + 8,
                height: bbox.height + 8,
                boxShadow:
                  '0 0 0 4px var(--color-tertiary), 0 0 24px 4px rgba(139, 92, 246, 0.45)',
              }}
              aria-hidden
            />
          )}
        </AnimatePresence>
      )}
    </>
  );
}

/**
 * Helper para marcar un field como target del traveling glow.
 * Aplica el `data-ai-glow-target={fieldKey}` correctamente.
 */
export function aiGlowFieldProps(
  fieldKey: string,
): { 'data-ai-glow-target': string } {
  return { 'data-ai-glow-target': fieldKey };
}
