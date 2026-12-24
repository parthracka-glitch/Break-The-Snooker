/**
 * Utility functions for currency, time display, and formatting.
 */

// Formats number into Indian Rupee format.
// Automatically displays 2 decimal places when fractional paise exist (e.g. ₹103.89)
// or when `forceDecimals` is true (e.g. Katraj exact-seconds bills: ₹50.00).
// Whole-rupee amounts without `forceDecimals` keep compact `₹1,450` formatting.
export function formatINR(amount: number, forceDecimals = false): string {
  const safe = Number(amount);
  if (!Number.isFinite(safe)) return forceDecimals ? '₹0.00' : '₹ 0';
  const hasPaise = Math.abs(Math.round(safe * 100) % 100) !== 0;
  const decimals = forceDecimals || hasPaise ? 2 : 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(safe);
}

export function formatINRExact(amount: number): string {
  return formatINR(amount, true);
}

// Converts elapsed milliseconds into human-readable HH:MM:SS
export function formatDurationHMS(totalSeconds: number): string {
  if (totalSeconds < 0) totalSeconds = 0;
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = Math.floor(totalSeconds % 60);

  const pad = (n: number) => n.toString().padStart(2, '0');

  if (hours > 0) {
    return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${pad(minutes)}:${pad(seconds)}`;
}

// Formats short date and time (e.g., 25 Oct, 03:15 PM)
export function formatDateTime(isoString: string): string {
  if (!isoString) return '-';
  try {
    const d = new Date(isoString);
    return d.toLocaleString('en-IN', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return isoString;
  }
}

// Formats time only in 12-hour format with AM/PM (e.g., 03:15 PM)
export function formatTimeOnly(isoString?: string | null): string {
  if (!isoString) return '--:--';
  try {
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return isoString;
    return d.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return isoString;
  }
}

// Returns YYYY-MM-DD string in local device time without timezone drift
export function getLocalDateString(dateInput: Date | string | number = new Date()): string {
  try {
    if (typeof dateInput === 'string') {
      const trimmed = dateInput.trim();
      // If already YYYY-MM-DD format (like manual entry dates)
      if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
        return trimmed;
      }
      const d = new Date(trimmed);
      if (isNaN(d.getTime())) return '';
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    }
    const d = typeof dateInput === 'number' ? new Date(dateInput) : dateInput;
    if (isNaN(d.getTime())) return '';
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  } catch {
    return '';
  }
}

/**
 * Returns the branch operating-day YYYY-MM-DD string.
 * For Katraj (`Asia/Kolkata`, operating window 12:00 PM – 04:00 AM next calendar day):
 *   - Midnight (00:00:00) through 04:00:00 AM IST belong to the PREVIOUS calendar date.
 *   - 04:00:01 AM onward (normal opening 12:00 PM) belong to the current calendar date.
 * For Gangadham & Camp (or unspecified branch): returns standard local calendar YYYY-MM-DD.
 */
export function getOperatingDateString(
  dateInput: Date | string | number = new Date(),
  branchId?: string | null
): string {
  if (branchId !== 'katraj') {
    return getLocalDateString(dateInput);
  }
  try {
    if (typeof dateInput === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateInput.trim())) {
      return dateInput.trim();
    }
    const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
    if (isNaN(d.getTime())) return '';

    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(d);
    const get = (t: string) => Number(parts.find((p) => p.type === t)?.value || '0');
    const year = get('year');
    const month = get('month');
    const day = get('day');
    const hour = get('hour');
    const minute = get('minute');
    const second = get('second');

    const dateObj = new Date(Date.UTC(year, month - 1, day));
    if (hour < 4 || (hour === 4 && minute === 0 && second === 0)) {
      dateObj.setUTCDate(dateObj.getUTCDate() - 1);
    }
    const y = dateObj.getUTCFullYear();
    const m = String(dateObj.getUTCMonth() + 1).padStart(2, '0');
    const dy = String(dateObj.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${dy}`;
  } catch {
    return getLocalDateString(dateInput);
  }
}

// Extracts the local or branch operating-day YYYY-MM-DD date string from a bill
export function getBillDateString(
  bill: { settledAt?: string; createdAt?: string; operatingDate?: string; branchId?: string },
  branchId?: string | null
): string {
  const effectiveBranch = branchId ?? bill.branchId;
  if (bill.operatingDate && /^\d{4}-\d{2}-\d{2}$/.test(bill.operatingDate)) {
    return bill.operatingDate;
  }
  const raw = bill.settledAt || bill.createdAt;
  if (!raw) return '';
  if (effectiveBranch === 'katraj') {
    return getOperatingDateString(raw, 'katraj');
  }
  return getLocalDateString(raw);
}

// Formats a YYYY-MM-DD or ISO string into a clean Indian/British formatted date (e.g., 28 Oct 2026)
export function formatFriendlyDate(dateStr: string): string {
  if (!dateStr) return '-';
  try {
    const trimmed = dateStr.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      const [year, month, day] = trimmed.split('-').map(Number);
      const d = new Date(year, month - 1, day);
      return d.toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });
    }
    const d = new Date(trimmed);
    if (isNaN(d.getTime())) return trimmed;
    return d.toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return dateStr;
  }
}

let fallbackCounter = 0;

/**
 * Generates collision-resistant entity IDs using Web Crypto UUID when available.
 */
export function generateEntityId(prefix: string): string {
  const uuid =
    typeof globalThis !== 'undefined' && typeof globalThis.crypto?.randomUUID === 'function'
      ? globalThis.crypto.randomUUID().replace(/-/g, '').slice(0, 12)
      : `${Date.now().toString(36)}${(fallbackCounter = (fallbackCounter + 1) % 1679616).toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  return prefix ? `${prefix}_${uuid}` : uuid;
}

/**
 * Computes the next sequential invoice number from existing max numeric suffix (resilient to deletions).
 */
export function computeNextInvoiceNumber(
  existingBills: { invoiceNumber?: string }[],
  year = new Date().getFullYear(),
  middleTag?: string
): string {
  let maxSeq = 1044;
  for (const b of existingBills) {
    const inv = b?.invoiceNumber;
    if (!inv) continue;
    const match = inv.match(/(\d+)$/);
    if (match) {
      const n = parseInt(match[1], 10);
      if (Number.isFinite(n) && n > maxSeq && n < 10_000_000) {
        maxSeq = n;
      }
    }
  }
  const next = maxSeq + 1;
  return middleTag ? `BRK-${year}-${middleTag}-${next}` : `BRK-${year}-${next}`;
}
