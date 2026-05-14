/**
 * Input M3 — text field con label flotante + error state.
 *
 * Soporta variants:
 * - text     (default)
 * - search   (con leftIcon Phosphor MagnifyingGlass)
 * - numeric  (inputMode="numeric")
 * - dni      (8 dígitos, inputMode="numeric")
 *
 * Slot `aiActiveSlot`: nodo opcional que renderiza encima del input
 * cuando el AI agentic UI está activo en este field. Reservado
 * para Fase 3 (BorderBeam).
 *
 * Touch height = var(--touch-min-px) (BrandProvider runtime).
 */

import {
  forwardRef,
  useId,
  useState,
  type InputHTMLAttributes,
  type ReactNode,
} from 'react';
import { cn } from './cn';

export type InputVariant = 'text' | 'search' | 'numeric' | 'dni';

interface InputProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, 'size'> {
  variant?: InputVariant;
  label?: string;
  error?: string;
  hint?: string;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
  /** Slot para AI agentic visual (BorderBeam Fase 3). */
  aiActiveSlot?: ReactNode;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  {
    variant = 'text',
    label,
    error,
    hint,
    leftIcon,
    rightIcon,
    aiActiveSlot,
    className,
    id: providedId,
    inputMode,
    maxLength,
    pattern,
    onFocus,
    onBlur,
    ...rest
  },
  ref,
) {
  const generatedId = useId();
  const id = providedId ?? generatedId;
  const [focused, setFocused] = useState(false);

  const variantProps = (() => {
    switch (variant) {
      case 'numeric':
        return { inputMode: 'numeric' as const, pattern: '[0-9]*' };
      case 'dni':
        return {
          inputMode: 'numeric' as const,
          pattern: '[0-9]{8}',
          maxLength: 8,
        };
      case 'search':
        return { inputMode: 'search' as const };
      default:
        return {};
    }
  })();

  return (
    <div className={cn('relative w-full', className)}>
      {label && (
        <label
          htmlFor={id}
          className="mb-2 block text-label-medium font-medium text-on-surface-variant"
        >
          {label}
        </label>
      )}
      <div className="relative">
        {leftIcon && (
          <span
            aria-hidden
            className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-on-surface-variant"
          >
            {leftIcon}
          </span>
        )}
        <input
          ref={ref}
          id={id}
          inputMode={inputMode ?? variantProps.inputMode}
          pattern={pattern ?? variantProps.pattern}
          maxLength={maxLength ?? variantProps.maxLength}
          onFocus={e => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={e => {
            setFocused(false);
            onBlur?.(e);
          }}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-err` : hint ? `${id}-hint` : undefined}
          className={cn(
            'w-full rounded-lg border-2 bg-surface-container-low',
            'h-16 min-h-16 px-4 text-body-large text-on-surface',
            'transition-[border-color,box-shadow] duration-[var(--duration-short)]',
            'ease-[var(--ease-emphasized)]',
            'placeholder:text-on-surface-variant',
            'focus-visible:outline-none',
            error
              ? 'border-error focus-visible:border-error focus-visible:ring-4 focus-visible:ring-error/30'
              : 'border-outline focus-visible:border-primary focus-visible:ring-4 focus-visible:ring-primary/30',
            leftIcon && 'pl-12',
            rightIcon && 'pr-12',
          )}
          {...rest}
        />
        {rightIcon && (
          <span
            aria-hidden
            className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-on-surface-variant"
          >
            {rightIcon}
          </span>
        )}
        {/* AI agentic slot (Fase 3): superpuesto sin afectar layout. */}
        {aiActiveSlot && !focused && (
          <div className="pointer-events-none absolute inset-0">
            {aiActiveSlot}
          </div>
        )}
      </div>
      {error ? (
        <p
          id={`${id}-err`}
          role="alert"
          className="mt-1.5 text-label-small text-error"
        >
          {error}
        </p>
      ) : hint ? (
        <p
          id={`${id}-hint`}
          className="mt-1.5 text-label-small text-on-surface-variant"
        >
          {hint}
        </p>
      ) : null}
    </div>
  );
});
