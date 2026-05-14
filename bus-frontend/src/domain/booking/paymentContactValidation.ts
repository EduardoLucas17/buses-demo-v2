/**
 * Mercado Pago valida `payer.email` (rechaza p. ej. dominios .local o formatos inválidos).
 */
export function isValidPaymentEmail(email: string): boolean {
  const t = email.trim();
  if (t.length < 5 || t.length > 254) return false;
  if (/\.local$/i.test(t)) return false;
  return /^[^\s@]+@[^\s@]+\.[a-zA-Z]{2,}$/.test(t);
}

/** RUC Perú (11 dígitos) para factura. */
export function isValidPeRuc(ruc: string): boolean {
  return /^\d{11}$/.test(ruc.trim());
}

export function isPaymentContactReady(params: {
  email: string;
  wantsInvoice: boolean;
  invoiceVat: string;
  invoiceBusinessName: string;
}): boolean {
  if (!isValidPaymentEmail(params.email)) return false;
  if (!params.wantsInvoice) return true;
  return (
    isValidPeRuc(params.invoiceVat) && params.invoiceBusinessName.trim().length >= 3
  );
}
