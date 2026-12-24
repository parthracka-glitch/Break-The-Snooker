import { Table, TableSession, TableBooking } from '../types/table.types';

// Clean Real Venue Table Setup: 6 Cue Tables (3 Pool, 3 Snooker)
export const INITIAL_TABLES: Table[] = [
  {
    id: 'tbl_p1',
    name: 'Pool Table 1',
    shortCode: 'P1',
    type: 'pool',
    area: 'non_ac',
    size: '8 ft English Pool',
    clothColor: 'Tournament Green',
    ratePerHour: 150,
    ratePerMinute: 2.50,
    minMinutes: 0,
    status: 'available',
    locationZone: 'Non-AC Area',
  },
  {
    id: 'tbl_p2',
    name: 'Pool Table 2',
    shortCode: 'P2',
    type: 'pool',
    area: 'non_ac',
    size: '8 ft English Pool',
    clothColor: 'Tournament Green',
    ratePerHour: 150,
    ratePerMinute: 2.50,
    minMinutes: 0,
    status: 'available',
    locationZone: 'Non-AC Area',
  },
  {
    id: 'tbl_p3',
    name: 'Pool Table 3',
    shortCode: 'P3',
    type: 'pool',
    area: 'ac',
    size: '8 ft English Pool',
    clothColor: 'Tournament Green',
    ratePerHour: 180,
    ratePerMinute: 3.00,
    minMinutes: 0,
    status: 'available',
    locationZone: 'AC Area',
  },
  {
    id: 'tbl_s1',
    name: 'Snooker Table 1',
    shortCode: 'S1',
    type: 'snooker',
    area: 'ac',
    size: '12 ft Championship Riley',
    clothColor: 'Strachan 6811 English Green',
    ratePerHour: 250,
    ratePerMinute: 4.17,
    minMinutes: 0,
    status: 'available',
    locationZone: 'AC Area',
  },
  {
    id: 'tbl_s2',
    name: 'Snooker Table 2',
    shortCode: 'S2',
    type: 'snooker',
    area: 'ac',
    size: '12 ft Tournament Wiraka',
    clothColor: 'Strachan 6811 English Green',
    ratePerHour: 250,
    ratePerMinute: 4.17,
    minMinutes: 0,
    status: 'available',
    locationZone: 'AC Area',
  },
  {
    id: 'tbl_s3',
    name: 'Snooker Table 3',
    shortCode: 'S3',
    type: 'snooker',
    area: 'ac',
    size: '12 ft Tournament Riley',
    clothColor: 'Strachan 6811 English Green',
    ratePerHour: 250,
    ratePerMinute: 4.17,
    minMinutes: 0,
    status: 'available',
    locationZone: 'AC Area',
  },
];

// Sanitized: Zero fake active sessions. Tables start clean and ready for real walk-ins.
export const INITIAL_SESSIONS: TableSession[] = [];

import { BranchId } from '../types/branch.types';
import { ALL_VENUE_BOOKINGS } from './initialBookings';

/**
 * Returns branch-specific default 6 tables (3 Pool + 3 Snooker) reusing the exact same IDs.
 * ONLY Katraj uses finalized rates (Pool ₹200/hr, Snooker ₹300/hr, 0s grace).
 * Gangadham and Camp remain strictly unchanged at INITIAL_TABLES defaults.
 */
export function getInitialTablesForBranch(branchId: BranchId): Table[] {
  if (branchId === 'katraj') {
    return INITIAL_TABLES.map((tbl) => {
      if (tbl.type === 'pool') {
        return {
          ...tbl,
          ratePerHour: 200,
          ratePerMinute: Number((200 / 60).toFixed(2)), // 3.33 display; exact math uses 200/3600 paise
          minMinutes: 0,
        };
      }
      return {
        ...tbl,
        ratePerHour: 300,
        ratePerMinute: 5.0,
        minMinutes: 0,
      };
    });
  }
  return INITIAL_TABLES.map((tbl) => ({ ...tbl }));
}

// Real Venue Advance Bookings & Reservations (Complete Ledger from Venue Start to Till Date)
export const INITIAL_BOOKINGS: TableBooking[] = ALL_VENUE_BOOKINGS;
