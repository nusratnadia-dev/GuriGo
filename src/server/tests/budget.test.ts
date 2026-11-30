import assert from 'node:assert/strict';
import { calculateTripBudget, computeNights } from '../services/budget.service.ts';

console.log('Running GhuriGo Budget Calculation Engine unit tests...');

// Test 1: MasterPrompt worked example
// Travelers: 4, Ticket: 1000 BDT, Round trip: Yes, Room: 2000 BDT, Rooms: 2, Nights: 3
const worked = calculateTripBudget({
  ticketPrice: 1000,
  tripType: 'ROUND_TRIP',
  travelers: 4,
  roomPricePerNight: 2000,
  numRooms: 2,
  nights: 3,
});
assert.equal(worked.transportCost, 8000, 'Round-trip transport should be 8,000 BDT');
assert.equal(worked.hotelCost, 12000, 'Hotel cost should be 12,000 BDT');
assert.equal(worked.totalBudget, 20000, 'Total budget should be 20,000 BDT');
assert.equal(worked.costPerPerson, 5000, 'Cost per person should be 5,000 BDT');

// Test 2: One-way trip with 1 traveler, 1 room, 2 nights
const oneWay = calculateTripBudget({
  ticketPrice: 1500,
  tripType: 'ONE_WAY',
  travelers: 1,
  roomPricePerNight: 2500,
  numRooms: 1,
  nights: 2,
});
assert.equal(oneWay.transportCost, 1500);
assert.equal(oneWay.hotelCost, 5000);
assert.equal(oneWay.totalBudget, 6500);
assert.equal(oneWay.costPerPerson, 6500);

// Test 3: Multiple rooms & odd traveler split
const group = calculateTripBudget({
  ticketPrice: 1200,
  tripType: 'ROUND_TRIP',
  travelers: 3,
  roomPricePerNight: 3000,
  numRooms: 2,
  nights: 2,
});
assert.equal(group.transportCost, 7200);
assert.equal(group.hotelCost, 12000);
assert.equal(group.totalBudget, 19200);
assert.equal(group.costPerPerson, 6400);

// Test 4: Date night calculation
assert.equal(computeNights('2026-12-10', '2026-12-13', 'ROUND_TRIP'), 3);
assert.throws(() => computeNights('2026-12-10', '2026-12-10', 'ROUND_TRIP'));
assert.throws(() => computeNights('2026-12-10', '2026-12-08', 'ROUND_TRIP'));

// Test 5: Invalid inputs rejected
assert.throws(() =>
  calculateTripBudget({
    ticketPrice: -500,
    tripType: 'ONE_WAY',
    travelers: 2,
    roomPricePerNight: 2000,
    numRooms: 1,
    nights: 1,
  })
);
assert.throws(() =>
  calculateTripBudget({
    ticketPrice: 500,
    tripType: 'ONE_WAY',
    travelers: 0,
    roomPricePerNight: 2000,
    numRooms: 1,
    nights: 1,
  })
);

console.log('All GhuriGo Budget Calculation Engine tests passed!');
