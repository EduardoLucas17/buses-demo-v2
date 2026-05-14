/**
 * AiFieldTarget — wrapper drop-in que marca un container como
 * target del agentic UI (TravelingGlow + BorderBeam).
 *
 * Uso:
 * ```tsx
 * <AiFieldTarget fieldKey="destination">
 *   <Input ... />
 * </AiFieldTarget>
 * ```
 *
 * - Setea `data-ai-glow-target={fieldKey}` para que TravelingGlow
 *   mida su bbox.
 * - Renderiza BorderBeam encima cuando AI está actuando ESPECÍFICAMENTE
 *   sobre este field (filling-field con matching fieldKey).
 * - Si user tiene focus dentro del wrapper, OCULTA el BorderBeam
 *   (research: nunca animar field con caret activo).
 */

import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useAiHighlight } from '@/src/application/kiosk/aiHighlightStore';
import { BorderBeam } from './BorderBeam';
import { cn } from './cn';

export interface AiFieldTargetProps {
  fieldKey: string;
  children: ReactNode;
  className?: string;
  /** Si false, NO renderiza BorderBeam local — solo target para TravelingGlow. */
  showBorderBeam?: boolean;
}

export function AiFieldTarget({
  fieldKey,
  children,
  className,
  showBorderBeam = true,
}: AiFieldTargetProps) {
  const ai = useAiHighlight();
  const ref = useRef<HTMLDivElement>(null);
  const [hasFocusWithin, setHasFocusWithin] = useState(false);

  // Detect focus dentro del wrapper. Si user mid-typing, NO mostrar
  // glow (research: distrae caret + validation).
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onFocusIn = () => setHasFocusWithin(true);
    const onFocusOut = (e: FocusEvent) => {
      if (!el.contains(e.relatedTarget as Node | null)) {
        setHasFocusWithin(false);
      }
    };
    el.addEventListener('focusin', onFocusIn);
    el.addEventListener('focusout', onFocusOut);
    return () => {
      el.removeEventListener('focusin', onFocusIn);
      el.removeEventListener('focusout', onFocusOut);
    };
  }, []);

  const isAiActiveHere =
    !hasFocusWithin &&
    ai.kind === 'filling-field' &&
    ai.fieldKey === fieldKey;

  return (
    <div
      ref={ref}
      data-ai-glow-target={fieldKey}
      className={cn('relative', className)}
    >
      {children}
      {showBorderBeam && isAiActiveHere && (
        <BorderBeam borderWidth={4} duration={3} />
      )}
    </div>
  );
}
