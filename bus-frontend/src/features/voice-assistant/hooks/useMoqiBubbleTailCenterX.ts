import { useLayoutEffect, useState, type RefObject } from 'react';

/**
 * Centra horizontalmente el triángulo bajo el globo de texto del robot,
 * apuntándolo al centro del robot. El valor se recalcula cuando el panel
 * o el globo cambian de tamaño (cambio de idioma, mensaje largo,
 * teclado virtual, etc.).
 *
 * Extraído de `VoiceRobotAssistant.tsx` (C2 del audit ruflo).
 *
 * @param tailBorderPx Coincide con `border-x-*` / `border-t-*` del globo
 *   (el ancho real del triángulo en CSS).
 * @param watchKeys Valores cuyo cambio obliga a re-medir (p. ej. el
 *   mensaje actual, status de voz, teclado). El hook re-evalúa cuando
 *   alguno cambia.
 */
export function useMoqiBubbleTailCenterX(params: {
  open: boolean;
  panelRef: RefObject<HTMLDivElement | null>;
  bubbleRef: RefObject<HTMLDivElement | null>;
  robotAnchorRef: RefObject<HTMLSpanElement | null>;
  tailBorderPx: number;
  /** Deps que invalidan la medición. */
  watchKeys: unknown[];
}): number | null {
  const { open, panelRef, bubbleRef, robotAnchorRef, tailBorderPx, watchKeys } = params;
  const [centerX, setCenterX] = useState<number | null>(null);

  useLayoutEffect(() => {
    if (!open) {
      setCenterX(null);
      return;
    }

    const measureTail = (): void => {
      const bubble = bubbleRef.current;
      const robot = robotAnchorRef.current;
      if (!bubble || !robot) return;
      const br = bubble.getBoundingClientRect();
      const rr = robot.getBoundingClientRect();
      if (br.width < 8 || rr.width < 1) return;
      const robotCenterXInBubble = rr.left + rr.width / 2 - br.left;
      const edge = tailBorderPx + 6;
      const clamped = Math.min(Math.max(edge, robotCenterXInBubble), br.width - edge);
      setCenterX(clamped);
    };

    measureTail();

    const ro = new ResizeObserver(() => {
      queueMicrotask(measureTail);
    });

    const panel = panelRef.current;
    const bubble = bubbleRef.current;
    if (panel) ro.observe(panel);
    if (bubble) ro.observe(bubble);

    window.addEventListener('resize', measureTail);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measureTail);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, tailBorderPx, ...watchKeys]);

  return centerX;
}
