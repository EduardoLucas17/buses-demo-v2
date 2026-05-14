import type { Seat, SeatMapFloorPlan } from '@/src/domain/booking/types';

/**
 * IDs de asiento que en realidad son hueco físico (escaleras). Por defecto el caso típico 11+12;
 * más adelante puede venir por bus / API.
 */
export const DEFAULT_STAIR_SEAT_IDS = new Set(['11', '12']);

export function isStairSeatId(id: string): boolean {
  return DEFAULT_STAIR_SEAT_IDS.has(id.trim());
}

export function countStairSeatIdsInFloorPlanRow(leftIds: string[], rightIds: string[]): number {
  return [...leftIds, ...rightIds].filter(id => isStairSeatId(id)).length;
}

/** Cuántas “plazas” del plano de un piso son escalera (para restar del total mostrado). */
export function stairSlotCountInFloorPlan(plan: SeatMapFloorPlan): number {
  return plan.rows.reduce(
    (a, r) => a + countStairSeatIdsInFloorPlanRow(r.leftIds, r.rightIds),
    0
  );
}

export function countStairSeatIdsInSeatsForFloor(seats: Seat[], floor: number): number {
  return seats.filter(s => s.floor === floor && isStairSeatId(s.id)).length;
}
