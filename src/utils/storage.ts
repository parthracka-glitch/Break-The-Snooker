import { BranchId } from '../types/branch.types';
import { DEFAULT_BRANCH_ID, isValidBranchId } from '../config/branches';

/**
 * LocalStorage state persistence helper for BREAK – The Snook Cafe.
 * Uses isolated `brk_` keys with per-branch namespacing so Gangadham, Camp,
 * and Katraj operate independently inside one centralized platform.
 */

const STORAGE_VERSION_KEY = 'brk_schema_version';
const ACTIVE_BRANCH_STORAGE_KEY = 'brk_active_branch';
const CURRENT_STORAGE_VERSION = 'v1.0.0-break-snook-cafe';

const GLOBAL_STORAGE_KEYS = new Set([
  'brk_schema_version',
  'brk_terminal_pins',
  'brk_staff_accounts',
  'brk_current_user',
  'brk_auth_session',
  'brk_auth_lockout',
  'brk_audit_logs',
  'brk_active_branch',
  'brk_live_db_url',
  'brk_live_db_key',
  'brk_stock_transfers',
]);

let memoryActiveBranchId: BranchId = DEFAULT_BRANCH_ID;

const KEYS_TO_PURGE = [
  'brk_current_user',
];

if (typeof window !== 'undefined') {
  try {
    const currentVer = localStorage.getItem(STORAGE_VERSION_KEY);
    if (currentVer !== CURRENT_STORAGE_VERSION) {
      KEYS_TO_PURGE.forEach((key) => {
        localStorage.removeItem(key);
      });
      localStorage.setItem(STORAGE_VERSION_KEY, CURRENT_STORAGE_VERSION);
    }
    const storedBranch = localStorage.getItem(ACTIVE_BRANCH_STORAGE_KEY);
    if (storedBranch) {
      const parsed = JSON.parse(storedBranch);
      if (isValidBranchId(parsed)) {
        memoryActiveBranchId = parsed;
      }
    }
  } catch (e) {
    console.warn('[BREAK Storage] Storage version check skipped:', e);
  }
}

export function getActiveBranchId(): BranchId {
  if (typeof window !== 'undefined') {
    try {
      const raw = localStorage.getItem(ACTIVE_BRANCH_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (isValidBranchId(parsed)) {
          memoryActiveBranchId = parsed;
          return parsed;
        }
      }
    } catch {
      // Fallback to in-memory branch id
    }
  }
  return memoryActiveBranchId;
}

export function setActiveBranchId(branchId: BranchId): void {
  const safeId: BranchId = isValidBranchId(branchId) ? branchId : DEFAULT_BRANCH_ID;
  memoryActiveBranchId = safeId;
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(ACTIVE_BRANCH_STORAGE_KEY, JSON.stringify(safeId));
    } catch (e) {
      console.warn('[BREAK Storage] Error saving active branch:', e);
    }
  }
}

export function resolveBranchStorageKey(key: string, branchId?: BranchId): string {
  const normalized = key.startsWith('brk_') ? key : `brk_${key}`;
  if (GLOBAL_STORAGE_KEYS.has(normalized)) {
    return normalized;
  }
  const activeBranch = branchId ?? getActiveBranchId();
  const suffix = normalized.slice('brk_'.length);
  return `brk_${activeBranch}_${suffix}`;
}

export function loadFromBranchStorage<T>(branchId: BranchId, key: string, defaultValue: T): T {
  try {
    const resolvedKey = resolveBranchStorageKey(key, branchId);
    const raw = localStorage.getItem(resolvedKey);
    if (!raw) return defaultValue;
    return JSON.parse(raw) as T;
  } catch (err) {
    console.warn(`[BREAK Storage] Failed to load branch key "${key}", falling back to default.`, err);
    return defaultValue;
  }
}

export function saveToBranchStorage<T>(branchId: BranchId, key: string, value: T): void {
  try {
    const resolvedKey = resolveBranchStorageKey(key, branchId);
    localStorage.setItem(resolvedKey, JSON.stringify(value));
  } catch (err) {
    console.error(`[BREAK Storage] Error saving branch key "${key}":`, err);
  }
}

export function loadFromStorage<T>(key: string, defaultValue: T): T {
  try {
    const primaryKey = resolveBranchStorageKey(key);
    const raw = localStorage.getItem(primaryKey);
    if (!raw) return defaultValue;
    return JSON.parse(raw) as T;
  } catch (err) {
    console.warn(`[BREAK Storage] Failed to load key "${key}", falling back to default.`, err);
    return defaultValue;
  }
}

export function saveToStorage<T>(key: string, value: T): void {
  try {
    const primaryKey = resolveBranchStorageKey(key);
    localStorage.setItem(primaryKey, JSON.stringify(value));
  } catch (err) {
    console.error(`[BREAK Storage] Error saving "${key}":`, err);
  }
}

export function clearBookingsStorage(): void {
  try {
    localStorage.removeItem(resolveBranchStorageKey('brk_bookings'));
  } catch (e) {
    console.warn('[BREAK Storage] Error clearing bookings storage:', e);
  }
}

export function clearBillsStorage(): void {
  try {
    localStorage.removeItem(resolveBranchStorageKey('brk_bills'));
  } catch (e) {
    console.warn('[BREAK Storage] Error clearing bills storage:', e);
  }
}

export function clearCustomersStorage(): void {
  try {
    localStorage.removeItem(resolveBranchStorageKey('brk_customers'));
    localStorage.removeItem(resolveBranchStorageKey('brk_wallet_txns'));
  } catch (e) {
    console.warn('[BREAK Storage] Error clearing customers storage:', e);
  }
}

export function clearAllCustomersAndBookings(): void {
  clearBookingsStorage();
  clearCustomersStorage();
}

export function clearAllStorageData(): void {
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith('brk_')) {
        keysToRemove.push(k);
      }
    }
    keysToRemove.forEach((k) => localStorage.removeItem(k));
    localStorage.setItem(STORAGE_VERSION_KEY, CURRENT_STORAGE_VERSION);
  } catch (e) {
    console.error('[BREAK Storage] Error clearing storage data:', e);
  }
}

export interface StoredIroningRecord {
  tableId: string;
  tableName: string;
  date: string;
  ironedAt: string;
  ironedBy: string;
  notes?: string;
}

export function loadIroningLogs(): Record<string, StoredIroningRecord> {
  return loadFromStorage<Record<string, StoredIroningRecord>>('table_ironing_logs', {});
}

export function saveIroningLog(record: StoredIroningRecord): void {
  const key = `${record.date}_${record.tableId}`;
  const logs = loadIroningLogs();
  logs[key] = record;
  saveToStorage('table_ironing_logs', logs);
}

export function deleteIroningLog(date: string, tableId: string): void {
  const key = `${date}_${tableId}`;
  const logs = loadIroningLogs();
  if (logs[key]) {
    delete logs[key];
    saveToStorage('table_ironing_logs', logs);
  }
}
