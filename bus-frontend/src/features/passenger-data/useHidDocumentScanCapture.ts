import { useEffect, useRef, type RefObject } from 'react';

/**
 * Captura global de lector HID (modo teclado) cuando el foco no está en el input oculto:
 * ``beforeinput`` (insertText), ``keydown`` y ``paste``. Misma estrategia que datos de pasajero.
 */
export function useHidDocumentScanCapture(params: {
  enabled: boolean;
  documentType: string;
  onFlushRaw: (raw: string) => void;
  /** Al cambiar, se vacía el buffer (p. ej. otro pasajero o salida de la pantalla). */
  bufferResetKey: string | number;
  /** No interceptar si el foco está en un botón cuyo texto incluye alguna de estas cadenas. */
  skipPrimaryButtonSubstrings?: string[];
  /** Dependencias extra para volver a enfocar el input oculto (lectores). */
  focusDeps?: unknown[];
}): { hidInputRef: RefObject<HTMLInputElement | null> } {
  const {
    enabled,
    documentType,
    onFlushRaw,
    bufferResetKey,
    skipPrimaryButtonSubstrings = ['Continuar'],
    focusDeps = [],
  } = params;

  const hidInputRef = useRef<HTMLInputElement>(null);
  const hidScanBufferRef = useRef('');
  const hidScanIdleTimerRef = useRef<number | null>(null);
  const onFlushRef = useRef(onFlushRaw);
  onFlushRef.current = onFlushRaw;
  const skipBtnRef = useRef(skipPrimaryButtonSubstrings);
  skipBtnRef.current = skipPrimaryButtonSubstrings;

  const isDni = documentType.toLowerCase() === 'dni';

  useEffect(() => {
    hidScanBufferRef.current = '';
  }, [bufferResetKey]);

  useEffect(() => {
    if (!enabled) return;
    const id = window.requestAnimationFrame(() => {
      hidInputRef.current?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(id);
  }, [enabled, ...focusDeps]);

  useEffect(() => {
    if (!enabled) return;

    const clearIdle = () => {
      if (hidScanIdleTimerRef.current != null) {
        window.clearTimeout(hidScanIdleTimerRef.current);
        hidScanIdleTimerRef.current = null;
      }
    };

    const flushBuffer = () => {
      const raw = hidScanBufferRef.current.trim();
      hidScanBufferRef.current = '';
      clearIdle();
      if (raw.length < 4) return;
      onFlushRef.current(raw);
      window.requestAnimationFrame(() => hidInputRef.current?.focus({ preventScroll: true }));
    };

    const scheduleIdleFlush = () => {
      clearIdle();
      hidScanIdleTimerRef.current = window.setTimeout(flushBuffer, 420);
    };

    const useBeforeInput = typeof document !== 'undefined' && 'onbeforeinput' in document;

    const skipButton = () => {
      const active = document.activeElement;
      const btn = active instanceof HTMLButtonElement ? active : active?.closest?.('button');
      if (!btn?.textContent) return false;
      return skipBtnRef.current.some(s => btn.textContent!.includes(s));
    };

    const onBeforeInput = (e: Event) => {
      if (document.activeElement === hidInputRef.current) return;
      if (!isDni) return;
      const ie = e as InputEvent;
      if (ie.inputType === 'insertText' && ie.data != null && ie.data.length > 0) {
        e.preventDefault();
        e.stopImmediatePropagation();
        hidScanBufferRef.current += ie.data;
        scheduleIdleFlush();
        return;
      }
      if (ie.inputType === 'insertLineBreak' || ie.inputType === 'insertParagraph') {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (hidScanBufferRef.current.length >= 4) flushBuffer();
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') return;

      /**
       * Debe ir **antes** del ``return`` por foco en el input oculto: si no, con foco ahí pasaban
       * Ctrl+T (nueva pestaña), Ctrl+N, Ctrl+B, etc.
       * Se deja pasar solo Ctrl/Cmd+V: el ``paste`` lo tratamos aparte.
       */
      if (isDni && (e.ctrlKey || e.metaKey || e.altKey)) {
        const allowPasteChord =
          (e.key === 'v' || e.key === 'V') && (e.ctrlKey || e.metaKey) && !e.altKey;
        if (!allowPasteChord) {
          e.preventDefault();
          e.stopImmediatePropagation();
          return;
        }
      }

      /**
       * Enter/Tab: sin cancelar, el navegador puede enviar, cambiar foco o disparar búsqueda. En DNI se bloquea
       * salvo cuando el foco está en un botón principal (p. ej. Buscar / Continuar) para no romper el clic con Enter.
       */
      if (isDni && (e.key === 'Enter' || e.key === 'Tab')) {
        if (!skipButton()) {
          e.preventDefault();
          e.stopImmediatePropagation();
          if (hidScanBufferRef.current.length >= 4) {
            flushBuffer();
          }
          return;
        }
      }

      if (document.activeElement === hidInputRef.current) return;

      const active = document.activeElement;
      if (active instanceof HTMLTextAreaElement) return;

      if (skipButton()) return;

      if (['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'ContextMenu'].includes(e.key)) return;

      if (e.key === 'Backspace') {
        if (hidScanBufferRef.current.length > 0) {
          e.preventDefault();
          e.stopImmediatePropagation();
          hidScanBufferRef.current = hidScanBufferRef.current.slice(0, -1);
          scheduleIdleFlush();
        }
        return;
      }

      if (e.isComposing) {
        e.preventDefault();
        e.stopImmediatePropagation();
        return;
      }
      if (e.key === 'Dead' || e.key === 'Unidentified') {
        e.preventDefault();
        e.stopImmediatePropagation();
        return;
      }
      if (/^F\d{1,2}$/.test(e.key)) {
        if (isDni && (e.key === 'F3' || e.key === 'F7')) {
          e.preventDefault();
          e.stopImmediatePropagation();
          return;
        }
        return;
      }
      if (e.key.startsWith('Arrow') || e.key === 'Home' || e.key === 'End' || e.key === 'PageDown' || e.key === 'PageUp') {
        return;
      }

      if (isDni) {
        if (e.key === '/' || e.key === "'") {
          e.preventDefault();
          e.stopImmediatePropagation();
          hidScanBufferRef.current += e.key;
          scheduleIdleFlush();
          return;
        }
        if (useBeforeInput) {
          return;
        }
        e.preventDefault();
        e.stopImmediatePropagation();
        hidScanBufferRef.current += e.key;
        scheduleIdleFlush();
        return;
      }

      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.key.length !== 1) return;
      if (!/[0-9A-Za-z\-]/.test(e.key)) return;

      e.preventDefault();
      e.stopImmediatePropagation();
      hidScanBufferRef.current += e.key;
      scheduleIdleFlush();
    };

    const onPaste = (e: ClipboardEvent) => {
      if (document.activeElement === hidInputRef.current) return;
      const text = e.clipboardData?.getData('text/plain')?.trim() ?? '';
      if (text.length < 4) return;
      e.preventDefault();
      onFlushRef.current(text);
      window.requestAnimationFrame(() => hidInputRef.current?.focus({ preventScroll: true }));
    };

    window.addEventListener('beforeinput', onBeforeInput, true);
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('paste', onPaste, true);
    return () => {
      window.removeEventListener('beforeinput', onBeforeInput, true);
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('paste', onPaste, true);
      clearIdle();
      hidScanBufferRef.current = '';
    };
  }, [enabled, isDni]);

  return { hidInputRef };
}
