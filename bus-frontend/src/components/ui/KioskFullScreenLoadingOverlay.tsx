import { KioskBrandedLoading } from '@/src/components/ui/KioskBrandedLoading';

type Props = {
  title: string;
  hint: string;
  srHint?: string;
  /** Por encima del header fijo (`z-50`). Búsqueda de servicios usa `z-modal-backdrop`. */
  zIndexClass?: string;
  /** Variante compacta para mapas / bloques embebidos */
  size?: 'default' | 'compact';
};

/**
 * Una sola capa de carga a pantalla completa (cubre header y stepper), sin duplicar logo bajo el shell.
 */
export function KioskFullScreenLoadingOverlay({
  title,
  hint,
  srHint,
  zIndexClass = 'z-modal',
  size = 'default',
}: Props) {
  return (
    <div
      className={`fixed inset-0 ${zIndexClass} flex flex-col items-center justify-center overflow-hidden bg-surface px-4 sm:px-6`}
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <KioskBrandedLoading
        title={title}
        hint={hint}
        size={size}
        className="max-h-full w-full max-w-lg flex-1 py-8"
        srHint={srHint}
      />
    </div>
  );
}
