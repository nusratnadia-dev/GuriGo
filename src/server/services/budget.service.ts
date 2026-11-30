import type { BudgetBreakdown, TripType } from '../../shared/types.ts';

export interface BudgetInput {
  ticketPrice: number;
  tripType: TripType;
  travelers: number;
  roomPricePerNight: number;
  numRooms: number;
  nights: number;
}

export function roundMoney(val: number): number {
  return Math.round(val * 100) / 100;
}

export function computeNights(
  departureDate: string,
  returnDate: string | null | undefined,
  tripType: TripType,
  explicitNights?: number
): number {
  if (tripType === 'ROUND_TRIP' && returnDate) {
    const dep = new Date(`${departureDate}T00:00:00Z`);
    const ret = new Date(`${returnDate}T00:00:00Z`);
    if (Number.isNaN(dep.getTime()) || Number.isNaN(ret.getTime())) {
      throw new Error('Invalid travel dates provided.');
    }
    const diffDays = Math.round((ret.getTime() - dep.getTime()) / (1000 * 60 * 60 * 24));
    if (diffDays <= 0) {
      throw new Error('Return date must be after departure date.');
    }
    return diffDays;
  }

  const nights = explicitNights ?? 1;
  if (!Number.isInteger(nights) || nights < 0 || nights > 60) {
    throw new Error('Number of nights must be an integer between 0 and 60.');
  }
  return nights;
}

/**
 * GhuriGo Server-Authoritative Budget Calculation Engine.
 *
 * Rules:
 * - One-way transport = ticketPrice * travelers
 * - Round-trip transport = ticketPrice * travelers * 2
 * - Hotel cost = roomPricePerNight * numRooms * nights (strictly per room, NEVER per bed)
 * - Food and restaurant expenses are strictly excluded
 * - Total estimated budget = transportCost + hotelCost
 * - Cost per person = totalBudget / travelers
 */
export function calculateTripBudget(input: BudgetInput): BudgetBreakdown {
  const { ticketPrice, tripType, travelers, roomPricePerNight, numRooms, nights } = input;

  if (!Number.isFinite(ticketPrice) || ticketPrice < 0) {
    throw new Error('Ticket price must be a non-negative number.');
  }
  if (!Number.isInteger(travelers) || travelers < 1 || travelers > 100) {
    throw new Error('Number of travelers must be an integer between 1 and 100.');
  }
  if (!Number.isFinite(roomPricePerNight) || roomPricePerNight < 0) {
    throw new Error('Room price per night must be a non-negative number.');
  }
  if (!Number.isInteger(numRooms) || numRooms < 0 || numRooms > 50) {
    throw new Error('Number of rooms must be an integer between 0 and 50.');
  }
  if (!Number.isInteger(nights) || nights < 0 || nights > 60) {
    throw new Error('Number of nights must be an integer between 0 and 60.');
  }
  if (tripType !== 'ONE_WAY' && tripType !== 'ROUND_TRIP') {
    throw new Error('Trip type must be ONE_WAY or ROUND_TRIP.');
  }

  const multiplier = tripType === 'ROUND_TRIP' ? 2 : 1;
  const transportCost = roundMoney(ticketPrice * travelers * multiplier);
  const hotelCost = roundMoney(roomPricePerNight * numRooms * nights);
  const totalBudget = roundMoney(transportCost + hotelCost);
  const costPerPerson = roundMoney(totalBudget / travelers);

  return {
    ticketPrice: roundMoney(ticketPrice),
    tripType,
    travelers,
    roomPricePerNight: roundMoney(roomPricePerNight),
    numRooms,
    nights,
    transportCost,
    hotelCost,
    totalBudget,
    costPerPerson,
  };
}

export function formatBDT(amount: number): string {
  return `৳${Number(amount || 0).toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}
