import i18n from '@/src/i18n/i18n';
import { loadMercadoPagoSdk } from '@/src/features/payment/mercadoPago/loadMercadoPagoSdk';

type MP = new (pk: string, opts?: { locale?: string }) => {
  yape: (o: { otp: string; phoneNumber: string }) => { create: () => Promise<unknown> };
};

function mercadoPagoLocale(): string {
  return i18n.language.startsWith('en') ? 'en-US' : 'es-PE';
}

/** Token de un solo uso para Yape (SDK v2). */
export async function createYapeToken(publicKey: string, phoneNumber: string, otp: string): Promise<string> {
  await loadMercadoPagoSdk();
  const MercadoPago = (window as unknown as { MercadoPago: MP }).MercadoPago;
  if (!MercadoPago) {
    throw new Error(i18n.t('payment.yapeSdkNotLoaded'));
  }
  const mp = new MercadoPago(publicKey, { locale: mercadoPagoLocale() });
  const yape = mp.yape({
    otp: otp.replace(/\D/g, ''),
    phoneNumber: phoneNumber.replace(/\D/g, ''),
  });
  const res = await yape.create();
  if (typeof res === 'string') {
    return res;
  }
  if (res && typeof res === 'object' && 'id' in res) {
    return String((res as { id: string }).id);
  }
  throw new Error(i18n.t('payment.yapeTokenFailed'));
}
