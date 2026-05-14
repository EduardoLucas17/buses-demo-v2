import type { DateInfo } from '@/src/domain/booking/types';

const MONTH_ORDER = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'] as const;

export function dateInfoToDate(d: DateInfo, year = 2026): Date {
  const m = MONTH_ORDER.indexOf(d.month as (typeof MONTH_ORDER)[number]);
  const day = parseInt(d.day, 10) || 1;
  if (m < 0) return new Date(year, 0, 1);
  const x = new Date(year, m, day);
  x.setHours(0, 0, 0, 0);
  return x;
}

export function formatDateInfoLabel(day: number, monthIndex: number): DateInfo {
  const monthNames = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'];
  return {
    label: `${day.toString().padStart(2, '0')} ${monthNames[monthIndex]}`,
    day: day.toString().padStart(2, '0'),
    month: monthNames[monthIndex],
  };
}
