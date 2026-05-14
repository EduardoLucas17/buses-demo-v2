/** Validación básica de formulario Yape (celular Perú + código de 6 dígitos). Incluye Yape Pro (puede empezar en 1). */
export function isYapePaymentFormValid(phone: string, securityCode: string): boolean {
  return /^[19]\d{8}$/.test(phone) && /^\d{6}$/.test(securityCode);
}
