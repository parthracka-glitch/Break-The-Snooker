/* Historical bookings reside in PostgreSQL; static client bundle must not embed customer phone PII. */
/* Archive preserved in baseline tag audit-baseline prior to scrubbing git history. */
import { TableBooking } from '../types/table.types';

export const ALL_VENUE_BOOKINGS: TableBooking[] = [];
