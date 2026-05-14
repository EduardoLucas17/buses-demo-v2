import type { ReactNode } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { ReactQueryDevtools } from '@tanstack/react-query-devtools';
import { kioskQueryClient } from '@/src/application/kiosk/query/createQueryClient';

type Props = { children: ReactNode };

export function KioskQueryProvider({ children }: Props) {
  return (
    <QueryClientProvider client={kioskQueryClient}>
      {children}
      {import.meta.env.DEV ? (
        <ReactQueryDevtools initialIsOpen={false} buttonPosition="bottom-left" />
      ) : null}
    </QueryClientProvider>
  );
}
