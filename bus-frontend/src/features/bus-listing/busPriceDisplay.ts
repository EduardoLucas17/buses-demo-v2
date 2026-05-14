/** Dos tarifas numéricamente iguales → un solo precio en UI. */
export function busPricesAreSingleTier(standard: number, premium: number): boolean {
  return Math.abs(standard - premium) < 0.005;
}

export function formatBusMoney(amount: number, currency?: string): string {
  const n = Math.round(amount * 100) / 100;
  if (currency === 'USD') {
    return `US$ ${n.toFixed(2)}`;
  }
  return `S/ ${n.toFixed(2)}`;
}

export function busFloorLabel(floorCount?: number): string | null {
  if (floorCount == null || floorCount < 1) {
    return null;
  }
  if (floorCount >= 2) {
    return 'Vehículo de 2 pisos';
  }
  return 'Vehículo de 1 piso';
}
