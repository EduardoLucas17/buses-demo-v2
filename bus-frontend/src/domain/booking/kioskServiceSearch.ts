import type { Bus } from '@/src/domain/booking/types';

/** `/rapitech/kiosk/service_search` */
export interface KioskServiceSearchResult {
  outbound: Bus[];
  return_trips: Bus[];
}

/** `/rapitech/kiosk/hold_create` */
export interface KioskHoldCreateResult {
  hold_id: number;
  ttl_seconds: number;
  expiration?: string;
  expiration_iso?: string;
  total_amount?: number;
  currency?: string;
}
