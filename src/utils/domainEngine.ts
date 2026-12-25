import { Table, TableBooking, TableSession, TableType } from '../types/table.types';
import { Bill } from '../types/billing.types';
import { ReceiptConfig } from '../types/receipt.types';
import { formatDateTime, formatINR, formatTimeOnly, getLocalDateString } from './formatters';

export function parseTimeToMinutes(hhmm: string): number {
  const match = String(hhmm || '').trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return 0;
  const h = Math.min(23, Math.max(0, parseInt(match[1], 10)));
  const m = Math.min(59, Math.max(0, parseInt(match[2], 10)));
  return h * 60 + m;
}

export function minutesToTimeStr(totalMinutes: number): string {
  const normalized = ((totalMinutes % 1440) + 1440) % 1440;
  const h = Math.floor(normalized / 60);
  const m = normalized % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function computeBookingEndTime(startTime: string, durationMinutes: number): string {
  const startMins = parseTimeToMinutes(startTime);
  return minutesToTimeStr(startMins + Math.max(15, durationMinutes));
}

/**
 * Checks whether a candidate booking slot [startMin, endMin) on `bookingDate` overlaps
 * any active (non-cancelled) booking on `tableId`.
 */
export function hasBookingOverlap(
  bookings: TableBooking[],
  tableId: string,
  bookingDate: string,
  startTime: string,
  durationMinutes: number,
  excludeBookingId?: string
): TableBooking | null {
  const candStart = parseTimeToMinutes(startTime);
  const candEnd = candStart + Math.max(15, durationMinutes);

  for (const b of bookings) {
    if (excludeBookingId && b.id === excludeBookingId) continue;
    if (b.tableId !== tableId) continue;
    if (b.status === 'cancelled') continue;
    if (b.bookingDate !== bookingDate) continue;

    const bStart = parseTimeToMinutes(b.startTime);
    const bEnd = bStart + Math.max(15, b.durationMinutes || 60);

    // Half-open interval overlap: [candStart, candEnd) && [bStart, bEnd)
    if (candStart < bEnd && candEnd > bStart) {
      return b;
    }
  }
  return null;
}

/**
 * Checks if a table is currently occupied/paused right now and the booking slot covers "now".
 */
export function isTableBusyForImmediateSlot(
  table: Table,
  bookingDate: string,
  startTime: string,
  durationMinutes: number,
  nowDate: Date = new Date()
): boolean {
  if (table.status === 'maintenance') return true;
  if (table.status !== 'occupied' && table.status !== 'paused') return false;

  const todayStr = getLocalDateString(nowDate);
  if (bookingDate !== todayStr) return false;

  const nowMins = nowDate.getHours() * 60 + nowDate.getMinutes();
  const slotStart = parseTimeToMinutes(startTime);
  const slotEnd = slotStart + Math.max(15, durationMinutes);

  // If the table is currently occupied and the booking starts within the active window (<= now + 30 min) or overlaps now
  return slotStart <= nowMins + 30 && slotEnd > nowMins;
}

/**
 * Automatically allocates the first non-maintenance table of `tableType` that has
 * no overlapping bookings and is not currently busy for the requested slot.
 */
export function findAvailableTableForSlot(
  tables: Table[],
  bookings: TableBooking[],
  tableType: TableType,
  bookingDate: string,
  startTime: string,
  durationMinutes: number,
  excludeBookingId?: string,
  nowDate: Date = new Date()
): Table | null {
  const candidates = tables.filter((t) => t.type === tableType && t.status !== 'maintenance');
  for (const tbl of candidates) {
    if (isTableBusyForImmediateSlot(tbl, bookingDate, startTime, durationMinutes, nowDate)) {
      continue;
    }
    const conflict = hasBookingOverlap(
      bookings,
      tbl.id,
      bookingDate,
      startTime,
      durationMinutes,
      excludeBookingId
    );
    if (!conflict) {
      return tbl;
    }
  }
  return null;
}

/**
 * Generates a unique 6-digit numeric PIN for booking verification.
 */
export function generateUniqueBookingPin(existingBookings: TableBooking[]): string {
  const activePins = new Set(
    existingBookings
      .filter((b) => b.status !== 'cancelled' && b.bookingPin)
      .map((b) => String(b.bookingPin))
  );

  for (let i = 0; i < 100; i++) {
    let raw = 0;
    if (typeof globalThis !== 'undefined' && globalThis.crypto?.getRandomValues) {
      const buf = new Uint32Array(1);
      globalThis.crypto.getRandomValues(buf);
      raw = 100000 + (buf[0] % 900000);
    } else {
      raw = Math.floor(100000 + Math.random() * 900000);
    }
    const pin = String(raw);
    if (!activePins.has(pin)) return pin;
  }
  return String(Date.now()).slice(-6);
}

export interface AuthoritativeBillInput {
  tableCharge: number;
  cafeItems: { price: number; quantity: number }[];
  discountAmount?: number;
  taxPercent?: number;
  paidAmount?: number;
  preservePaise?: boolean;
}

export interface AuthoritativeBillTotals {
  tableCharge: number;
  cafeCharge: number;
  subtotal: number;
  discountAmount: number;
  taxableAmount: number;
  taxGstAmount: number;
  finalTotal: number;
  paidAmount: number;
  balanceDue: number;
  status: 'settled' | 'partial' | 'pending';
}

/**
 * Authoritative billing calculation helper.
 * Derives subtotal, clamped discount, configurable GST/tax, and partial payment balance
 * deterministically from line-item quantities and unit prices.
 * When `preservePaise` is true (Katraj exact-seconds billing), all arithmetic executes in
 * integer paise (₹0.01) to eliminate floating-point rounding drift.
 */
export function computeAuthoritativeBillTotals(input: AuthoritativeBillInput): AuthoritativeBillTotals {
  if (input.preservePaise) {
    const tablePaise = Math.max(0, Math.round((Number(input.tableCharge) || 0) * 100));
    const cafePaise = Math.max(
      0,
      (input.cafeItems || []).reduce((sum, item) => {
        const qty = Math.max(0, Number(item.quantity) || 0);
        const unitPaise = Math.round(Math.max(0, Number(item.price) || 0) * 100);
        return sum + Math.round(unitPaise * qty);
      }, 0)
    );
    const subtotalPaise = tablePaise + cafePaise;
    const rawDiscountPaise = Math.max(0, Math.round((Number(input.discountAmount) || 0) * 100));
    const discountPaise = Math.min(subtotalPaise, rawDiscountPaise);
    const taxablePaise = Math.max(0, subtotalPaise - discountPaise);

    const safeTaxPercent = Math.max(0, Math.min(50, Number(input.taxPercent) || 0));
    const taxPaise = Math.round((taxablePaise * safeTaxPercent) / 100);
    const finalPaise = Math.max(0, taxablePaise + taxPaise);

    const paidPaise =
      input.paidAmount !== undefined
        ? Math.max(0, Math.min(finalPaise, Math.round((Number(input.paidAmount) || 0) * 100)))
        : finalPaise;
    const balancePaise = Math.max(0, finalPaise - paidPaise);

    const status: 'settled' | 'partial' | 'pending' =
      balancePaise === 0 ? 'settled' : paidPaise > 0 ? 'partial' : 'pending';

    return {
      tableCharge: tablePaise / 100,
      cafeCharge: cafePaise / 100,
      subtotal: subtotalPaise / 100,
      discountAmount: discountPaise / 100,
      taxableAmount: taxablePaise / 100,
      taxGstAmount: taxPaise / 100,
      finalTotal: finalPaise / 100,
      paidAmount: paidPaise / 100,
      balanceDue: balancePaise / 100,
      status,
    };
  }

  const safeTableCharge = Math.max(0, Math.round(Number(input.tableCharge) || 0));
  const safeCafeCharge = Math.max(
    0,
    Math.round(
      (input.cafeItems || []).reduce((sum, item) => {
        const qty = Math.max(0, Number(item.quantity) || 0);
        const price = Math.max(0, Number(item.price) || 0);
        return sum + price * qty;
      }, 0)
    )
  );

  const subtotal = safeTableCharge + safeCafeCharge;
  const rawDiscount = Math.max(0, Math.round(Number(input.discountAmount) || 0));
  const discountAmount = Math.min(subtotal, rawDiscount);
  const taxableAmount = Math.max(0, subtotal - discountAmount);

  const safeTaxPercent = Math.max(0, Math.min(50, Number(input.taxPercent) || 0));
  const taxGstAmount = Math.round((taxableAmount * safeTaxPercent) / 100);
  const finalTotal = Math.max(0, taxableAmount + taxGstAmount);

  const paid =
    input.paidAmount !== undefined
      ? Math.max(0, Math.min(finalTotal, Math.round(Number(input.paidAmount) || 0)))
      : finalTotal;
  const balanceDue = Math.max(0, finalTotal - paid);

  const status: 'settled' | 'partial' | 'pending' =
    balanceDue === 0 ? 'settled' : paid > 0 ? 'partial' : 'pending';

  return {
    tableCharge: safeTableCharge,
    cafeCharge: safeCafeCharge,
    subtotal,
    discountAmount,
    taxableAmount,
    taxGstAmount,
    finalTotal,
    paidAmount: paid,
    balanceDue,
    status,
  };
}

/**
 * Builds a clean WhatsApp invoice share URL (`https://wa.me/...`).
 */
export function buildWhatsAppBillUrl(bill: Bill, config: ReceiptConfig): string {
  const lines: string[] = [
    `*${config.venueName}*`,
    `Invoice: *${bill.invoiceNumber}*`,
    `Date: ${formatDateTime(bill.settledAt || bill.createdAt)}`,
    `Customer: ${bill.customerName}`,
  ];

  if (bill.tableName) {
    lines.push(`Table: ${bill.tableName}`);
  }
  if (bill.sessionStartTime) {
    const end = bill.sessionEndTime || bill.settledAt;
    lines.push(`Session: ${formatTimeOnly(bill.sessionStartTime)} – ${formatTimeOnly(end)}`);
  }

  lines.push('', '*Bill Items:*');
  for (const item of bill.items) {
    lines.push(`• ${item.title} x${item.quantity} — ${formatINR(item.totalPrice)}`);
  }

  lines.push('');
  lines.push(`Subtotal: ${formatINR(bill.subtotal)}`);
  if (bill.discountAmount > 0) {
    lines.push(`Discount: -${formatINR(bill.discountAmount)}`);
  }
  if (bill.taxGstAmount > 0) {
    lines.push(`Tax / GST: ${formatINR(bill.taxGstAmount)}`);
  }
  lines.push(`*Total Payable: ${formatINR(bill.finalTotal)}*`);
  lines.push(`Payment: ${bill.paymentMethod.toUpperCase()} (${bill.status.toUpperCase()})`);
  if (bill.balanceDue && bill.balanceDue > 0) {
    lines.push(`Balance Due: ${formatINR(bill.balanceDue)}`);
  }
  lines.push('', config.footerMessage1 || 'Thank you for visiting!');

  const text = encodeURIComponent(lines.join('\n'));
  const digits = (bill.customerPhone || '').replace(/\D/g, '');
  if (digits.length >= 10) {
    const normalizedPhone = digits.length === 10 ? `91${digits}` : digits;
    return `https://wa.me/${normalizedPhone}?text=${text}`;
  }
  return `https://wa.me/?text=${text}`;
}

/**
 * Returns true when a TableSession originated from checking in an advance/online
 * booking via PIN, so walk-in ledger views never duplicate checked-in bookings.
 */
export function isBookingCheckInSession(session: Pick<TableSession, 'notes'>): boolean {
  return /^Checked in via Booking PIN #/i.test((session.notes || '').trim());
}

/**
 * Returns true for non-deleted walk-in table sessions (active, paused, or completed).
 */
export function isWalkInSession(session: TableSession): boolean {
  return !session.isDeleted && !isBookingCheckInSession(session);
}
