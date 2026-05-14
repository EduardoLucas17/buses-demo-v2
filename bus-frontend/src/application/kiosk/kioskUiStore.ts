import { create } from 'zustand';

type KioskUiState = {
  /** Teclado virtual del quiosco visible (dock inferior). */
  virtualKeyboardOpen: boolean;
  setVirtualKeyboardOpen: (open: boolean) => void;
};

export const useKioskUiStore = create<KioskUiState>(set => ({
  virtualKeyboardOpen: false,
  setVirtualKeyboardOpen: open => set({ virtualKeyboardOpen: open }),
}));
