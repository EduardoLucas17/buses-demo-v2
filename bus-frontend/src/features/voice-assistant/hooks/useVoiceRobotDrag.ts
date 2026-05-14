import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import type { Screen } from '@/src/domain/booking/types';

/**
 * Arrastre + reposicionamiento del robot flotante del asistente de voz.
 *
 * Esta lógica estaba incrustada en `VoiceRobotAssistant.tsx` (god-component
 * de 1.4 kLoC flaggeado por la auditoría de ruflo como violación de SRP).
 * Extrayéndola acá el componente queda más legible y la lógica de arrastre
 * es testeable sola.
 *
 * Responsabilidades del hook (una sola cosa: posicionamiento del shell):
 * - Detecta cuándo el usuario arrastra el shell vs cuándo solo hace clic.
 * - Fija una posición manual `left/top` mientras esté arrastrándose.
 * - Mantiene el shell dentro del viewport cuando cambia el tamaño (teclado
 *   virtual, resize, panel que se expande/colapsa).
 * - Expone refs + handlers listos para colgar al JSX.
 *
 * El estado *no* persiste entre recargas — si volvés a WELCOME, la posición
 * se resetea (comportamiento preservado: `useEffect` en el componente
 * llamaba a `resetManualPlacement` al cambiar a WELCOME).
 */

/** Menos que esto → clic para abrir; más → arrastrar reposicionamiento. */
const ROBOT_DRAG_THRESHOLD_PX = 12;

const VIEW_MARGIN_PX = 10;

export type ManualPlacement = { left: number; top: number };

/**
 * Mantiene el bloque flotante dentro del área visible. Usa `visualViewport`
 * cuando existe para teclado / barras / recorte real en kiosco y móvil.
 */
export function clampRobotPlacement(
  left: number,
  top: number,
  width: number,
  height: number
): ManualPlacement {
  if (typeof window === 'undefined') return { left, top };
  const vv = window.visualViewport;
  const ox = vv?.offsetLeft ?? 0;
  const oy = vv?.offsetTop ?? 0;
  const vw = vv?.width ?? window.innerWidth;
  const vh = vv?.height ?? window.innerHeight;
  const m = VIEW_MARGIN_PX;
  const minLeft = ox + m;
  const minTop = oy + m;
  const maxLeft = ox + vw - m - width;
  const maxTop = oy + vh - m - height;
  return {
    left: maxLeft <= minLeft ? minLeft : Math.min(Math.max(minLeft, left), maxLeft),
    top: maxTop <= minTop ? minTop : Math.min(Math.max(minTop, top), maxTop),
  };
}

type DragSession = {
  pointerId: number;
  pointerStartX: number;
  pointerStartY: number;
  boxLeft: number;
  boxTop: number;
};

export interface UseVoiceRobotDragParams {
  screen: Screen;
  /** Panel abierto — fuerza revalidar clamp (alto cambia y un mismo top puede caer fuera). */
  open: boolean;
  /**
   * Teclado virtual visible; cuando cambia, hay que reclampar para que el
   * shell no quede tapado por el teclado.
   */
  keyboardLift: boolean;
}

export interface UseVoiceRobotDragResult {
  /** Colgar en el elemento raíz del shell (botón flotante o panel). */
  placementRef: React.RefObject<HTMLDivElement | null>;
  /** Posición actual; `null` mientras el flujo CSS nativo manda (no se arrastró). */
  manualPlacement: ManualPlacement | null;
  /** Empieza una sesión de arrastre en `pointerdown`. */
  beginRobotDragFromPointer: (e: ReactPointerEvent) => void;
  /** Sigue el puntero durante el arrastre (colgar en el shell). */
  handleRobotPlacementPointerMove: (e: ReactPointerEvent<Element>) => void;
  /** Termina la sesión en `pointerup` / `pointercancel`. */
  endRobotDragPointer: (e: ReactPointerEvent<Element>) => void;
  /**
   * `true` justo después de un arrastre: el `onClick` del shell debe
   * ignorarse para no abrir el panel. El consumidor lo resetea a `false`
   * en su handler de clic.
   */
  suppressRobotClickRef: React.RefObject<boolean>;
  /** Resetea la posición — p. ej. al volver a WELCOME. */
  resetManualPlacement: () => void;
}

export function useVoiceRobotDrag({
  screen,
  open,
  keyboardLift,
}: UseVoiceRobotDragParams): UseVoiceRobotDragResult {
  const placementRef = useRef<HTMLDivElement>(null);
  const [manualPlacement, setManualPlacement] = useState<ManualPlacement | null>(null);
  const dragSessionRef = useRef<DragSession | null>(null);
  const didDragRobotRef = useRef(false);
  const suppressRobotClickRef = useRef(false);

  const resetManualPlacement = useCallback(() => {
    setManualPlacement(null);
  }, []);

  const manualPlacementActive = manualPlacement !== null;

  /**
   * Cuando el shell está en modo manual, vigilamos que **siempre** quede
   * dentro del viewport — especialmente al abrir el panel (el alto cambia)
   * y al aparecer/desaparecer el teclado virtual.
   */
  useLayoutEffect(() => {
    if (!manualPlacementActive) return undefined;
    const el = placementRef.current;
    if (!el) return undefined;

    let active = true;

    const tick = (): void => {
      if (!active) return;
      const { width, height } = el.getBoundingClientRect();
      if (width < 1 || height < 1) return;
      setManualPlacement(prev => {
        if (prev === null) return prev;
        const next = clampRobotPlacement(prev.left, prev.top, width, height);
        return next.left === prev.left && next.top === prev.top ? prev : next;
      });
    };

    tick();
    let raf0 = 0;
    let raf1 = 0;
    let cancelled = false;
    raf0 = requestAnimationFrame(() => {
      if (cancelled) return;
      tick();
      raf1 = requestAnimationFrame(() => {
        if (cancelled) return;
        tick();
      });
    });

    const ro = new ResizeObserver(() => {
      queueMicrotask(tick);
    });
    ro.observe(el);

    const onViewportChange = (): void => {
      queueMicrotask(tick);
    };
    window.addEventListener('resize', onViewportChange);
    const vv = window.visualViewport;
    vv?.addEventListener('resize', onViewportChange);
    vv?.addEventListener('scroll', onViewportChange);

    return () => {
      active = false;
      cancelled = true;
      cancelAnimationFrame(raf0);
      cancelAnimationFrame(raf1);
      ro.disconnect();
      window.removeEventListener('resize', onViewportChange);
      vv?.removeEventListener('resize', onViewportChange);
      vv?.removeEventListener('scroll', onViewportChange);
    };
  }, [manualPlacementActive, open, keyboardLift]);

  /** Volver a WELCOME resetea la posición; era un `useEffect` en el componente. */
  useEffect(() => {
    if (screen === 'WELCOME') {
      setManualPlacement(null);
    }
  }, [screen]);

  const endRobotDragPointer = useCallback((e: ReactPointerEvent<Element>) => {
    const s = dragSessionRef.current;
    const didDrag = didDragRobotRef.current;
    if (s && e.pointerId === s.pointerId) {
      dragSessionRef.current = null;
      try {
        placementRef.current?.releasePointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
    }
    if (didDrag) {
      suppressRobotClickRef.current = true;
      queueMicrotask(() => {
        const shell = placementRef.current;
        if (!shell) return;
        const { width, height } = shell.getBoundingClientRect();
        setManualPlacement(prev => {
          if (!prev) return prev;
          const next = clampRobotPlacement(prev.left, prev.top, width, height);
          return next.left === prev.left && next.top === prev.top ? prev : next;
        });
      });
    }
    didDragRobotRef.current = false;
  }, []);

  const handleRobotPlacementPointerMove = useCallback((e: ReactPointerEvent<Element>) => {
    const s = dragSessionRef.current;
    if (!s || e.pointerId !== s.pointerId) return;
    const dx = e.clientX - s.pointerStartX;
    const dy = e.clientY - s.pointerStartY;
    if (!didDragRobotRef.current && Math.hypot(dx, dy) < ROBOT_DRAG_THRESHOLD_PX) return;

    didDragRobotRef.current = true;
    const el = placementRef.current;
    if (!el) return;
    const { width, height } = el.getBoundingClientRect();
    const left = s.boxLeft + dx;
    const top = s.boxTop + dy;
    setManualPlacement(clampRobotPlacement(left, top, width, height));
  }, []);

  const beginRobotDragFromPointer = useCallback(
    (e: ReactPointerEvent) => {
      /** TICKET_LOOKUP usa el shell para otra cosa; sin drag. */
      if (screen === 'TICKET_LOOKUP') return;
      if (e.button !== 0) return;
      const shell = placementRef.current;
      if (!shell) return;
      const r = shell.getBoundingClientRect();
      dragSessionRef.current = {
        pointerId: e.pointerId,
        pointerStartX: e.clientX,
        pointerStartY: e.clientY,
        boxLeft: r.left,
        boxTop: r.top,
      };
      didDragRobotRef.current = false;
      try {
        shell.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
    },
    [screen]
  );

  return {
    placementRef,
    manualPlacement,
    beginRobotDragFromPointer,
    handleRobotPlacementPointerMove,
    endRobotDragPointer,
    suppressRobotClickRef,
    resetManualPlacement,
  };
}
