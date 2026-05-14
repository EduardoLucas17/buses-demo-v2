/**
 * Primitivos M3 Expressive shared para todo el kiosk.
 *
 * Convenciones:
 * - Nombres `<Button variant="primary" size="lg">` estilo M3 / shadcn.
 * - Heights kiosk-grade: 56/64/80px.
 * - Touch via `var(--touch-min-px)` runtime brand contract.
 * - Focus ring AAA con `focus-visible:ring-primary/40`.
 * - Animaciones gated por `useKioskReducedMotion()`.
 *
 * Drop-in replacement para `<button>`, `<input>`, etc raw.
 */

export { Button } from './Button';
export type { ButtonVariant, ButtonSize } from './Button';

export { IconButton } from './IconButton';
export type { IconButtonVariant, IconButtonSize } from './IconButton';

export { Input } from './Input';
export type { InputVariant } from './Input';

export { Card } from './Card';
export type { CardVariant } from './Card';

export { Chip } from './Chip';
export type { ChipVariant } from './Chip';

export { Modal } from './Modal';
export type { ModalProps } from './Modal';

export { Skeleton } from './Skeleton';
export { Spinner } from './Spinner';
export type { SpinnerProps } from './Spinner';

export { TicketPrintStepper } from './TicketPrintStepper';
export type {
  TicketPrintStep,
  TicketPrintStepperProps,
} from './TicketPrintStepper';

/* ---------- Fase 3: AI agentic UI primitives ---------- */
export { BorderBeam } from './BorderBeam';
export type { BorderBeamProps } from './BorderBeam';

export { TravelingGlow, aiGlowFieldProps } from './TravelingGlow';
export type { TravelingGlowProps } from './TravelingGlow';

export { AiFieldTarget } from './AiFieldTarget';
export type { AiFieldTargetProps } from './AiFieldTarget';

export { AiStatusStrip } from './AiStatusStrip';
export type { AiStatusStripProps } from './AiStatusStrip';

export { cn } from './cn';
