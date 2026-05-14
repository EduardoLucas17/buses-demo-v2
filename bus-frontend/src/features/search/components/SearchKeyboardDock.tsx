import VirtualKeyboard from '@/src/components/ui/VirtualKeyboard';
import { useTranslation } from 'react-i18next';

type Props = {
  keyboardOpen: boolean;
  keyboardField: 'destination' | null;
  keyboardValue: string;
  onClose: () => void;
  onInput: (value: string) => void;
  onBackspace: () => void;
  onSubmit: () => void;
};

export function SearchKeyboardDock({
  keyboardOpen,
  keyboardField,
  keyboardValue,
  onClose,
  onInput,
  onBackspace,
  onSubmit,
}: Props) {
  const { t } = useTranslation();
  if (!keyboardOpen || !keyboardField) return null;

  return (
    <div className="flex shrink-0 justify-center border-t border-outline-variant/20 bg-surface-container-lowest px-3 py-1 sm:px-6">
      <div className="w-full min-w-0 max-w-[min(100%,90vw)] sm:max-w-[min(56rem,90vw)]">
        <VirtualKeyboard
          isOpen={keyboardOpen}
          onClose={onClose}
          onInput={onInput}
          onBackspace={onBackspace}
          onSubmit={onSubmit}
          title={t('search.keyboardDestinationTitle')}
          inputValue={keyboardValue}
          maxLength={64}
          type="alpha"
        />
      </div>
    </div>
  );
}
