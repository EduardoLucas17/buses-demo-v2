import type { DateInfo } from '@/src/domain/booking/types';

export function dateInfosEqual(a: DateInfo, b: DateInfo): boolean {
  return a.day === b.day && a.month === b.month;
}
