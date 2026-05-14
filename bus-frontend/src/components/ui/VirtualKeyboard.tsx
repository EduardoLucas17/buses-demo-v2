import { X, Delete } from 'lucide-react';
import { mergeEmailDomain } from '@/src/domain/booking/emailDomainSuggestions';

/**
 * Teclado en pantalla para quiosco: diseño **acoplado** (dock) sin overlay a pantalla completa.
 * El padre coloca este bloque entre el scroll principal y la barra fija inferior para no tapar
 * el contenido ni forzar scroll raro del documento (patrón habitual en kioscos / señalización).
 */

interface VirtualKeyboardProps {
  isOpen: boolean;
  onClose: () => void;
  onInput: (value: string) => void;
  onBackspace: () => void;
  onSubmit?: () => void;
  title: string;
  inputValue: string;
  /** Si se define, el recuadro «Ingresando» muestra este texto en lugar de `inputValue` (p. ej. variante visual). */
  previewDisplayValue?: string;
  maxLength?: number;
  type?: 'numeric' | 'alpha' | 'email';
  /**
   * Solo con `type="email"`: barra superior deslizable (como teclados móviles) con dominios sugeridos.
   */
  emailDomainSuggestions?: readonly string[];
}

const ALPHA_KEYS = [
  ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L', 'Ñ'],
  ['Z', 'X', 'C', 'V', 'B', 'N', 'M', '⌫'],
];

/** Teclado correo: minúsculas + @ . - _ (sin sombras decorativas en teclas: borde). */
const EMAIL_KEYS = [
  ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
  ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
  ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', 'ñ'],
  ['z', 'x', 'c', 'v', 'b', 'n', 'm', '@', '.'],
  ['-', '_', '+', '⌫'],
];

const NUM_ROWS = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['⌫', '0', 'OK'],
];

export default function VirtualKeyboard({
  isOpen,
  onClose,
  onInput,
  onBackspace,
  onSubmit,
  title,
  inputValue,
  previewDisplayValue,
  maxLength = 25,
  type = 'numeric',
  emailDomainSuggestions,
}: VirtualKeyboardProps) {
  if (!isOpen) return null;

  const previewText = previewDisplayValue !== undefined ? previewDisplayValue : inputValue;
  const canPickEmailDomain = inputValue.trim().length > 0;
  const showEmailSuggestionBar =
    type === 'email' && emailDomainSuggestions != null && emailDomainSuggestions.length > 0;

  const handleAlphaKey = (key: string) => {
    if (key === '⌫') {
      onBackspace();
      return;
    }
    if (inputValue.length < maxLength) {
      onInput(inputValue + key);
    }
  };

  const handleNumKey = (key: string) => {
    if (key === '⌫') {
      onBackspace();
      return;
    }
    if (key === 'OK') {
      onSubmit?.();
      return;
    }
    if (inputValue.length < maxLength) {
      onInput(inputValue + key);
    }
  };

  const preview = (
    <div className="rounded-2xl border border-outline-variant/25 bg-surface-container px-3 py-3 sm:px-5 sm:py-4">
      <p className="mb-1 text-[11px] font-bold uppercase tracking-wider text-on-surface-variant sm:text-xs">
        Ingresando
      </p>
      <p className="min-h-[2.75rem] truncate font-headline text-2xl font-black tabular-nums text-primary sm:min-h-[3rem] sm:text-3xl md:text-4xl">
        {previewText ? (
          <span className="tracking-wider">{previewText}</span>
        ) : (
          <span className="text-outline">…</span>
        )}
      </p>
    </div>
  );

  const header = (
    <div className="flex items-center justify-between gap-3">
      <h3 className="min-w-0 font-headline text-lg font-bold text-primary sm:text-xl md:text-2xl">{title}</h3>
      <div className="flex shrink-0 items-center gap-2">
        <button
          type="button"
          onMouseDown={e => e.preventDefault()}
          onClick={() => onInput('')}
          className="flex items-center gap-1.5 rounded-full bg-surface-container px-4 py-2.5 font-headline text-sm font-bold text-outline transition-colors hover:bg-surface-container-highest sm:gap-2 sm:px-5 sm:text-base"
        >
          <Delete size={18} className="sm:h-5 sm:w-5" />
          Borrar
        </button>
        <button
          type="button"
          onMouseDown={e => e.preventDefault()}
          onClick={onClose}
          className="flex h-11 w-11 items-center justify-center rounded-full bg-surface-container transition-colors hover:bg-surface-container-highest sm:h-12 sm:w-12"
          aria-label="Cerrar teclado"
        >
          <X size={20} className="text-on-surface-variant" />
        </button>
      </div>
    </div>
  );

  if (type === 'numeric') {
    return (
      <div
        className="flex w-full flex-col gap-3.5 pt-2 sm:gap-4 sm:pt-3"
        role="dialog"
        aria-label={title}
      >
        {header}
        {preview}
        <div className="grid grid-cols-3 gap-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:gap-3.5">
          {NUM_ROWS.flat().map(k => (
            <button
              key={k}
              type="button"
              onMouseDown={e => e.preventDefault()}
              onClick={() => handleNumKey(k)}
              className={`
                flex min-h-[4rem] items-center justify-center rounded-2xl font-headline text-2xl font-bold transition-all active:scale-[0.97] sm:min-h-[4.5rem] sm:rounded-lg sm:text-3xl
                ${
                  k === '⌫'
                    ? 'border border-outline-variant/40 bg-surface-container-highest text-on-surface-variant hover:bg-surface-container'
                    : k === 'OK'
                      ? 'bg-secondary text-on-secondary ring-2 ring-secondary/45 hover:brightness-110'
                      : 'border border-outline-variant/45 bg-surface-container-lowest text-on-surface shadow-sm hover:bg-primary-fixed active:bg-primary active:text-on-primary'
                }
              `}
            >
              {k === '⌫' ? <span className="text-xl sm:text-2xl">⌫</span> : k === 'OK' ? 'Listo' : k}
            </button>
          ))}
        </div>
      </div>
    );
  }

  const keys = type === 'email' ? EMAIL_KEYS : ALPHA_KEYS;

  const emailSuggestionBar = showEmailSuggestionBar ? (
    <div
      className="-mx-1 border-b border-outline-variant/15 pb-3 sm:-mx-0"
      role="group"
      aria-label="Dominios de correo sugeridos"
    >
      <p className="mb-2 px-0.5 text-[10px] font-bold uppercase tracking-wider text-on-surface-variant sm:text-xs">
        Dominios (desliza con el dedo)
      </p>
      <div
        className="no-scrollbar flex max-w-full snap-x snap-mandatory touch-pan-x gap-2 overflow-x-auto overscroll-x-contain pb-1"
        style={{ WebkitOverflowScrolling: 'touch' as const }}
      >
        {emailDomainSuggestions!.map(domain => (
          <button
            key={domain}
            type="button"
            disabled={!canPickEmailDomain}
            title={canPickEmailDomain ? undefined : 'Escribe primero la parte local del correo'}
            onMouseDown={e => e.preventDefault()}
            onClick={() => {
              if (!canPickEmailDomain) return;
              const merged = mergeEmailDomain(inputValue, domain).slice(0, maxLength);
              onInput(merged);
            }}
            className="shrink-0 snap-start rounded-full border-2 border-outline-variant/25 bg-surface-container px-4 py-2.5 font-headline text-sm font-semibold text-primary transition-colors hover:border-primary/40 hover:bg-surface-container-highest active:bg-surface-container-highest disabled:cursor-not-allowed disabled:opacity-40 sm:px-5 sm:text-base"
          >
            {domain}
          </button>
        ))}
      </div>
    </div>
  ) : null;

  return (
    <div
      className="flex w-full flex-col gap-3.5 overflow-x-hidden pt-2 sm:gap-4 sm:pt-3"
      role="dialog"
      aria-label={title}
    >
      {emailSuggestionBar}
      {header}
      {preview}
      <div className="pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="w-full">
          {keys.map((row, rowIndex) => (
            <div
              key={rowIndex}
              className={`mb-2.5 flex justify-center gap-2 sm:mb-3 sm:gap-2.5 ${type === 'email' && rowIndex === keys.length - 1 ? 'gap-3' : ''}`}
            >
              {row.map(key => (
                <button
                  key={`${rowIndex}-${key}`}
                  type="button"
                  onMouseDown={e => e.preventDefault()}
                  onClick={() => handleAlphaKey(key)}
                  className={`
                    flex min-h-[3.25rem] min-w-0 flex-1 items-center justify-center rounded-2xl font-headline text-xl font-bold transition-all active:scale-95 sm:min-h-[3.75rem] sm:rounded-lg sm:text-2xl
                    ${
                      key === '⌫'
                        ? 'max-w-[5.5rem] border border-outline-variant/40 bg-surface-container-highest text-on-surface-variant hover:bg-surface-container sm:max-w-[6.5rem]'
                        : 'border border-outline-variant/45 bg-surface-container-lowest text-on-surface shadow-sm hover:bg-primary-fixed active:bg-primary active:text-on-primary'
                    }
                  `}
                >
                  {key === '⌫' ? <span className="text-lg sm:text-xl">⌫</span> : key}
                </button>
              ))}
            </div>
          ))}

          <div className="mb-2.5 flex justify-center sm:mb-3">
            <button
              type="button"
              onMouseDown={e => e.preventDefault()}
              onClick={() => {
                if (inputValue.length < maxLength) onInput(`${inputValue} `);
              }}
              className="flex min-h-[3.25rem] w-full max-w-xl items-center justify-center rounded-2xl border border-outline-variant/40 bg-surface-container-highest font-headline text-base font-bold text-on-surface shadow-sm transition-all hover:bg-primary-fixed active:scale-95 active:bg-primary active:text-on-primary sm:min-h-[3.75rem] sm:rounded-lg sm:text-lg"
            >
              Espacio
            </button>
          </div>

          {onSubmit && (
            <div className="flex justify-center pb-0.5">
              <button
                type="button"
                onMouseDown={e => e.preventDefault()}
                onClick={onSubmit}
                className="flex min-h-[3.5rem] min-w-[12rem] items-center justify-center rounded-2xl border-2 border-secondary/80 bg-secondary px-14 font-headline text-lg font-extrabold text-on-secondary transition-all hover:brightness-110 active:scale-[0.99] sm:min-h-16 sm:px-20 sm:text-xl"
              >
                Aceptar
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
