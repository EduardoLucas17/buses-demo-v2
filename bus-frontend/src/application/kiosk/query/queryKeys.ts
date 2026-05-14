/** Parámetros alineados con `loadServiceSearchCached` / Odoo `service_search`. */
export type ServiceSearchQueryParams = {
  originId: number;
  destId: number;
  journeyDate: string;
  returnDate?: string;
};

export const kioskQueryKeys = {
  root: ['kiosk'] as const,
  catalog: () => [...kioskQueryKeys.root, 'catalog'] as const,
  serviceSearch: {
    all: () => [...kioskQueryKeys.root, 'serviceSearch'] as const,
    detail: (p: ServiceSearchQueryParams) => [...kioskQueryKeys.serviceSearch.all(), p] as const,
  },
};
