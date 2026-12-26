/* Apple UI Design System – Verified: 8pt Grid, SF Pro Typography, Material-Depth, Natural Spring Motion */

import { getSupabaseClient } from './supabaseClient';
import { getActiveBranchId, resolveBranchStorageKey } from '../utils/storage';
import { DEFAULT_BRANCH_ID } from '../config/branches';

function getBranchSupabaseClient() {
  return getSupabaseClient();
}

function getMenuConfigId(branchId = getActiveBranchId()): string {
  return branchId === DEFAULT_BRANCH_ID ? '__TCN_MENU_CONFIG__' : `__BRK_MENU_CONFIG__${branchId}__`;
}

function getInventoryTxnsConfigId(branchId = getActiveBranchId()): string {
  return branchId === DEFAULT_BRANCH_ID ? '__BRK_INVENTORY_TXNS__' : `__BRK_INVENTORY_TXNS__${branchId}__`;
}

function getSuppliersConfigId(branchId = getActiveBranchId()): string {
  return branchId === DEFAULT_BRANCH_ID ? '__BRK_SUPPLIERS__' : `__BRK_SUPPLIERS__${branchId}__`;
}
const STOCK_TRANSFERS_CONFIG_ID = '__BRK_STOCK_TRANSFERS__';

function isRowForActiveBranch(rawRow: Record<string, unknown> | undefined, allowMissingOnDelete = false): boolean {
  if (!rawRow) return false;
  const rowBranch = rawRow['branch_id'];
  if (!rowBranch || typeof rowBranch !== 'string') return allowMissingOnDelete;
  return rowBranch === getActiveBranchId();
}
import { Table, TableSession, TableBooking, TableStatus } from '../types/table.types';
import { Customer, MembershipTier } from '../types/customer.types';
import { Bill, BillLineItem, BillAuditEntry, SplitPaymentShare, PaymentMethod } from '../types/billing.types';
import { CafeOrder, MenuItem, OrderItem, OrderDestination, KitchenStatus, InventoryTransaction, Supplier, BranchStockTransfer } from '../types/cafe.types';
import { BranchId } from '../types/branch.types';
import { StaffUser } from '../types/auth.types';
import { getInitialTablesForBranch } from '../data/initialTables';
import { logger } from '../utils/logger';
import { getLocalDateString } from '../utils/formatters';

export const HEALTHY_POLL_INTERVAL_MS = 20_000;
export const FALLBACK_POLL_INTERVAL_MS = 4_000;

export function getAdaptivePollMs(): number {
  return currentSyncStatus === 'connected' ? HEALTHY_POLL_INTERVAL_MS : FALLBACK_POLL_INTERVAL_MS;
}

export type SyncAction = 'INSERT' | 'UPDATE' | 'DELETE';
export type SyncStatus = 'connected' | 'syncing' | 'offline' | 'error';

type Listener<T> = (data: T, action: SyncAction) => void;
type StatusListener = (status: SyncStatus, message?: string) => void;

// In-memory event listener registry
const tableListeners = new Set<Listener<Table>>();
const sessionListeners = new Set<Listener<TableSession>>();
const bookingListeners = new Set<Listener<TableBooking>>();
const customerListeners = new Set<Listener<Customer>>();
const billListeners = new Set<Listener<Bill>>();
const orderListeners = new Set<Listener<CafeOrder>>();
const menuListeners = new Set<(items: MenuItem[]) => void>();
const inventoryTxnListeners = new Set<(txns: InventoryTransaction[]) => void>();
const staffListeners = new Set<(staff: StaffUser[]) => void>();
const statusListeners = new Set<StatusListener>();

let currentSyncStatus: SyncStatus = 'offline';
let realtimeChannel: ReturnType<NonNullable<ReturnType<typeof getSupabaseClient>>['channel']> | null = null;
let broadcastChannel: BroadcastChannel | null = null;
let billsTableSupportsUpdatedAt: boolean | null = null;
let billsProbeCheckedAt = 0;
let tablesExtendedColumnsSupported: boolean | null = null;
let tablesProbeCheckedAt = 0;
const SCHEMA_PROBE_TTL_MS = 5 * 60_000;

function buildTableUpsertPayload(table: Table, includeExtended: boolean): Record<string, unknown> {
  const row: Record<string, unknown> = {
    id: table.id,
    branch_id: getActiveBranchId(),
    name: table.name,
    type: table.type,
    status: table.status,
    rate_per_hour: table.ratePerHour,
    size: table.size,
    cloth_color: table.clothColor,
  };
  if (includeExtended) {
    row.short_code = table.shortCode;
    row.rate_per_minute = table.ratePerMinute;
    row.min_minutes = table.minMinutes ?? 0;
    row.current_session_id = table.currentSessionId || null;
    row.location_zone = table.locationZone || null;
  }
  return row;
}

function buildSessionUpsertPayload(session: TableSession): Record<string, unknown> {
  const extraMeta = {
    notes: session.notes || null,
    playerNames: session.playerNames || [],
    linkedCafeOrderIds: session.linkedCafeOrderIds || [],
    plannedDurationMinutes: session.plannedDurationMinutes ?? null,
    expectedEndTime: session.expectedEndTime || null,
    billingMode: session.billingMode || null,
    gracePeriodSeconds: session.gracePeriodSeconds ?? null,
    elapsedSecondsBilled: session.elapsedSecondsBilled ?? null,
    tableChargePaise: session.tableChargePaise ?? null,
    isDeleted: session.isDeleted || false,
    deletedAt: session.deletedAt || null,
    deletedBy: session.deletedBy || null,
    deleteReason: session.deleteReason || null,
  };
  return {
    id: session.id,
    branch_id: getActiveBranchId(),
    table_id: session.tableId,
    table_name: session.tableName,
    table_type: session.tableType,
    rate_per_hour: session.ratePerHour,
    start_time: session.startTime,
    end_time: session.endTime || null,
    paused_at: session.pausedAt || null,
    total_paused_duration_ms: session.totalPausedDurationMs || 0,
    customer_name: session.primaryCustomerName || 'Walk-in Guest',
    customer_phone: session.primaryCustomerPhone || null,
    customer_id: session.customerId || null,
    players_count: session.playersCount || 1,
    status: session.status,
    notes: JSON.stringify(extraMeta),
  };
}

function buildOrderUpsertPayload(order: CafeOrder): Record<string, unknown> {
  const orderMeta = {
    items: order.items,
    stockDeducted: Boolean(order.stockDeducted),
    isDeleted: order.isDeleted || false,
    deletedAt: order.deletedAt || null,
    deletedBy: order.deletedBy || null,
    deleteReason: order.deleteReason || null,
    billId: order.billId || null,
    servedAt: order.servedAt || null,
  };
  return {
    id: order.id,
    branch_id: getActiveBranchId(),
    order_number: order.orderNumber,
    destination: order.destination,
    table_id: order.tableId || null,
    table_name: order.tableName || null,
    customer_name: order.customerName,
    items: JSON.stringify(orderMeta),
    subtotal: order.subtotal,
    status: order.status,
    is_billed: order.isBilled,
    created_at: order.createdAt,
  };
}

function buildBookingUpsertPayload(booking: TableBooking): Record<string, unknown> {
  const bookingMeta = {
    notes: booking.notes || null,
    bookingPin: booking.bookingPin || null,
    source: booking.source || 'walk_in',
    endTime: booking.endTime || null,
    tableType: booking.tableType || null,
  };
  return {
    id: booking.id,
    branch_id: getActiveBranchId(),
    table_id: booking.tableId,
    table_name: booking.tableName,
    customer_name: booking.customerName,
    customer_phone: booking.customerPhone,
    booking_date: booking.bookingDate,
    start_time: booking.startTime,
    duration_minutes: booking.durationMinutes,
    advance_deposit: booking.advanceDeposit,
    players_count: booking.playersCount,
    status: booking.status,
    notes: JSON.stringify(bookingMeta),
    created_at: booking.createdAt,
  };
}

function buildCustomerUpsertPayload(customer: Customer): Record<string, unknown> {
  return {
    id: customer.id,
    branch_id: getActiveBranchId(),
    name: customer.name,
    phone: customer.phone,
    email: customer.email || null,
    tier: customer.tier,
    wallet_balance: customer.walletBalance,
    total_visits: customer.totalVisits,
    total_spent: customer.totalSpent,
    preferred_game: customer.preferredGame,
    notes: customer.notes || null,
  };
}

function buildBillUpsertPayload(bill: Bill, includeUpdatedAt: boolean): Record<string, unknown> {
  // Pack extended bill metadata safely into discount_reason JSON for PostgREST schema compatibility
  const meta = {
    reason: bill.discountReason || null,
    items: bill.items || [],
    splitDetails: bill.splitDetails || null,
    sessionStartTime: bill.sessionStartTime,
    sessionEndTime: bill.sessionEndTime,
    isManualEntry: bill.isManualEntry || false,
    notes: bill.notes || null,
    auditLog: bill.auditLog || [],
    paidAmount: bill.paidAmount ?? null,
    balanceDue: bill.balanceDue ?? null,
    billingMode: bill.billingMode || null,
    elapsedSecondsBilled: bill.elapsedSecondsBilled ?? null,
    tableRatePerHour: bill.tableRatePerHour ?? null,
    operatingDate: bill.operatingDate || null,
    branchId: bill.branchId || getActiveBranchId(),
    updatedAt: bill.updatedAt || null,
    isDeleted: bill.isDeleted || false,
    deletedAt: bill.deletedAt || null,
    deletedBy: bill.deletedBy || null,
    deleteReason: bill.deleteReason || null,
  };

  const row: Record<string, unknown> = {
    id: bill.id,
    branch_id: getActiveBranchId(),
    invoice_number: bill.invoiceNumber,
    session_id: bill.sessionId || null,
    table_id: bill.tableId || null,
    table_name: bill.tableName || null,
    customer_name: bill.customerName,
    customer_phone: bill.customerPhone || null,
    table_charge: bill.tableCharge,
    cafe_charge: bill.cafeCharge,
    subtotal: bill.subtotal,
    discount_amount: bill.discountAmount,
    discount_reason: JSON.stringify(meta),
    tax_gst_amount: bill.taxGstAmount,
    final_total: bill.finalTotal,
    payment_method: bill.paymentMethod,
    status: bill.status,
    created_at: bill.createdAt,
    settled_at: bill.settledAt || null,
    settled_by: bill.settledByStaff,
  };

  if (includeUpdatedAt && bill.updatedAt) {
    row.updated_at = bill.updatedAt;
  }

  return row;
}

// Initialize local cross-tab BroadcastChannel
if (typeof window !== 'undefined' && typeof BroadcastChannel !== 'undefined') {
  try {
    broadcastChannel = new BroadcastChannel('brk_live_channel');
    broadcastChannel.onmessage = (event) => {
      const { type, data, action, branchId } = event.data || {};
      if (!type || !data) return;
      if (type !== 'staff_list' && branchId && branchId !== getActiveBranchId()) return;

      if (type === 'table') tableListeners.forEach((l) => l(data, action));
      if (type === 'session') sessionListeners.forEach((l) => l(data, action));
      if (type === 'booking') bookingListeners.forEach((l) => l(data, action));
      if (type === 'customer') customerListeners.forEach((l) => l(data, action));
      if (type === 'bill') billListeners.forEach((l) => l(data, action));
      if (type === 'order') orderListeners.forEach((l) => l(data, action));
      if (type === 'menu') menuListeners.forEach((l) => l(data));
      if (type === 'inventory_txns') inventoryTxnListeners.forEach((l) => l(data));
      if (type === 'staff_list') staffListeners.forEach((l) => l(data));
    };
  } catch (e) {
    console.warn('[BREAK Realtime] Local broadcast channel not available:', e);
  }
}

function broadcastLocally(type: string, data: unknown, action: SyncAction) {
  try {
    if (broadcastChannel) {
      broadcastChannel.postMessage({
        type,
        data,
        action,
        branchId: type === 'staff_list' ? 'all' : getActiveBranchId(),
      });
    }
  } catch (e) {
    console.warn('[BTS Realtime] Broadcast failed:', e);
  }
}

function notifyStatus(status: SyncStatus, message?: string) {
  currentSyncStatus = status;
  statusListeners.forEach((l) => l(status, message));
}

function reportCloudWriteError(entityLabel: string, err: unknown) {
  const msg =
    err instanceof Error
      ? err.message
      : typeof err === 'object' && err !== null && 'message' in err
      ? String((err as { message?: unknown }).message)
      : String(err || 'Unknown database error');
  notifyStatus(
    'error',
    `Cloud save failed for ${entityLabel}: ${msg}. Retry when Supabase is reachable.`
  );
}

// --- ENTERPRISE OFFLINE MUTATIONS QUEUE ---
export type QueuedMutationPayload =
  | Table
  | TableSession
  | TableBooking
  | Bill
  | Customer
  | CafeOrder
  | { id: string; items?: MenuItem[] };

export interface QueuedMutation {
  id: string;
  type: 'table' | 'session' | 'booking' | 'bill' | 'customer' | 'order' | 'menu';
  action: 'UPSERT' | 'DELETE';
  payload: QueuedMutationPayload;
  timestamp: number;
}

type QueueListener = (count: number) => void;
const queueListeners = new Set<QueueListener>();
const OFFLINE_QUEUE_KEY = 'brk_offline_mutations_queue';

function getOfflineQueueKey(): string {
  return getActiveBranchId() === DEFAULT_BRANCH_ID
    ? OFFLINE_QUEUE_KEY
    : resolveBranchStorageKey(OFFLINE_QUEUE_KEY);
}

function getOfflineQueue(): QueuedMutation[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(getOfflineQueueKey());
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveOfflineQueue(queue: QueuedMutation[]) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(getOfflineQueueKey(), JSON.stringify(queue));
    queueListeners.forEach((l) => l(queue.length));
  } catch (e) {
    console.warn('[Offline Queue] Save error:', e);
  }
}

function enqueueOfflineMutation(mutation: Omit<QueuedMutation, 'id' | 'timestamp'>) {
  const queue = getOfflineQueue();
  const entityId = mutation.payload?.id;
  const filtered = entityId
    ? queue.filter((q) => !(q.type === mutation.type && q.payload?.id === entityId))
    : queue;

  filtered.push({
    ...mutation,
    id: `mut_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
    timestamp: Date.now(),
  });
  saveOfflineQueue(filtered);
}

export function mergeRemoteWithPending<T extends { id: string }>(
  remote: T[],
  local: T[],
  pending: { upserts: Set<string>; deletes: Set<string> },
  preferLocal?: (localItem: T, remoteItem: T) => boolean
): T[] {
  const localById = new Map(local.map((item) => [item.id, item]));
  const result: T[] = [];
  const seen = new Set<string>();

  for (const r of remote) {
    if (pending.deletes.has(r.id)) continue;
    const l = localById.get(r.id);
    if (l && (pending.upserts.has(r.id) || (preferLocal && preferLocal(l, r)))) {
      result.push(l);
    } else {
      result.push(r);
    }
    seen.add(r.id);
  }

  for (const l of local) {
    if (!seen.has(l.id) && pending.upserts.has(l.id) && !pending.deletes.has(l.id)) {
      result.unshift(l);
    }
  }

  return result;
}

// Data Mappers from Supabase snake_case rows to TypeScript models
function mapRowToTable(row: Record<string, unknown>): Table {
  const nameStr = String(row.name || '');
  return {
    id: String(row.id),
    name: nameStr,
    shortCode: String(row.short_code || nameStr.slice(0, 2) || 'T1'),
    type: (row.type as 'pool' | 'snooker') || 'pool',
    status: (row.status as TableStatus) || 'available',
    ratePerHour: Number(row.rate_per_hour) || 240,
    ratePerMinute: row.rate_per_minute !== undefined ? Number(row.rate_per_minute) : Number(((Number(row.rate_per_hour) || 240) / 60).toFixed(2)),
    minMinutes: Number(row.min_minutes) || 0,
    size: String(row.size || '8 ft English'),
    clothColor: String(row.cloth_color || 'Tournament Green'),
    currentSessionId: row.current_session_id ? String(row.current_session_id) : undefined,
    locationZone: row.location_zone ? String(row.location_zone) : undefined,
  };
}

function mapRowToSession(row: Record<string, unknown>): TableSession {
  let playerNames: string[] = [String(row.customer_name || 'Player 1')];
  let linkedCafeOrderIds: string[] = [];
  let userNotes: string | undefined = row.notes ? String(row.notes) : undefined;
  let plannedDurationMinutes: number | undefined = undefined;
  let expectedEndTime: string | undefined = undefined;
  let billingMode: TableSession['billingMode'] = undefined;
  let gracePeriodSeconds: number | undefined = undefined;
  let elapsedSecondsBilled: number | undefined = undefined;
  let tableChargePaise: number | undefined = undefined;
  let isDeleted = false;
  let deletedAt: string | undefined = undefined;
  let deletedBy: string | undefined = undefined;
  let deleteReason: string | undefined = undefined;

  if (row.notes && typeof row.notes === 'string' && row.notes.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(row.notes) as Record<string, unknown>;
      if (parsed && typeof parsed === 'object') {
        if (Array.isArray(parsed.playerNames) && parsed.playerNames.length > 0) {
          playerNames = parsed.playerNames.map(String);
        }
        if (Array.isArray(parsed.linkedCafeOrderIds)) {
          linkedCafeOrderIds = parsed.linkedCafeOrderIds.map(String);
        }
        if (typeof parsed.plannedDurationMinutes === 'number') {
          plannedDurationMinutes = parsed.plannedDurationMinutes;
        }
        if (parsed.expectedEndTime) expectedEndTime = String(parsed.expectedEndTime);
        if (parsed.billingMode === 'exact_seconds' || parsed.billingMode === 'per_minute') {
          billingMode = parsed.billingMode;
        }
        if (typeof parsed.gracePeriodSeconds === 'number') {
          gracePeriodSeconds = parsed.gracePeriodSeconds;
        }
        if (typeof parsed.elapsedSecondsBilled === 'number') {
          elapsedSecondsBilled = parsed.elapsedSecondsBilled;
        }
        if (typeof parsed.tableChargePaise === 'number') {
          tableChargePaise = parsed.tableChargePaise;
        }
        if (parsed.isDeleted) isDeleted = true;
        if (parsed.deletedAt) deletedAt = String(parsed.deletedAt);
        if (parsed.deletedBy) deletedBy = String(parsed.deletedBy);
        if (parsed.deleteReason) deleteReason = String(parsed.deleteReason);
        userNotes = parsed.notes ? String(parsed.notes) : undefined;
      }
    } catch {
      // plain text note
    }
  } else if (Array.isArray(row.player_names)) {
    playerNames = row.player_names.map(String);
  }

  return {
    id: String(row.id),
    tableId: String(row.table_id || ''),
    tableName: String(row.table_name || ''),
    tableType: (row.table_type as 'pool' | 'snooker') || 'pool',
    ratePerHour: Number(row.rate_per_hour) || 240,
    ratePerMinute: row.rate_per_minute !== undefined ? Number(row.rate_per_minute) : Number(((Number(row.rate_per_hour) || 240) / 60).toFixed(2)),
    startTime: String(row.start_time || new Date().toISOString()),
    endTime: row.end_time ? String(row.end_time) : undefined,
    pausedAt: row.paused_at ? String(row.paused_at) : undefined,
    totalPausedDurationMs: Number(row.total_paused_duration_ms) || 0,
    plannedDurationMinutes,
    expectedEndTime,
    billingMode,
    gracePeriodSeconds,
    elapsedSecondsBilled,
    tableChargePaise,
    primaryCustomerName: String(row.customer_name || 'Walk-in Guest'),
    primaryCustomerPhone: row.customer_phone ? String(row.customer_phone) : undefined,
    customerId: row.customer_id ? String(row.customer_id) : undefined,
    playersCount: Number(row.players_count) || 1,
    playerNames,
    status: (row.status as 'active' | 'paused' | 'completed') || 'active',
    notes: userNotes,
    linkedCafeOrderIds,
    isDeleted,
    deletedAt,
    deletedBy,
    deleteReason,
  };
}

function mapRowToBooking(row: Record<string, unknown>): TableBooking {
  let userNotes: string | undefined = row.notes ? String(row.notes) : undefined;
  let bookingPin: string | undefined = row.booking_pin ? String(row.booking_pin) : undefined;
  let source: TableBooking['source'] = (row.source as TableBooking['source']) || 'walk_in';
  let endTime: string | undefined = row.end_time ? String(row.end_time) : undefined;
  let tableType: TableBooking['tableType'] = row.table_type ? (row.table_type as TableBooking['tableType']) : undefined;

  if (row.notes && typeof row.notes === 'string' && row.notes.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(row.notes) as Record<string, unknown>;
      if (parsed && typeof parsed === 'object') {
        userNotes = parsed.notes ? String(parsed.notes) : undefined;
        if (parsed.bookingPin) bookingPin = String(parsed.bookingPin);
        if (parsed.source) source = parsed.source as TableBooking['source'];
        if (parsed.endTime) endTime = String(parsed.endTime);
        if (parsed.tableType) tableType = parsed.tableType as TableBooking['tableType'];
      }
    } catch {
      // plain text notes
    }
  }

  return {
    id: String(row.id),
    bookingPin,
    tableId: String(row.table_id || ''),
    tableName: String(row.table_name || ''),
    tableType,
    customerName: String(row.customer_name || ''),
    customerPhone: String(row.customer_phone || ''),
    bookingDate: String(row.booking_date || getLocalDateString()),
    startTime: String(row.start_time || '18:00'),
    endTime,
    durationMinutes: Number(row.duration_minutes) || 60,
    advanceDeposit: Number(row.advance_deposit) || 0,
    playersCount: Number(row.players_count) || 2,
    source,
    status: (row.status as TableBooking['status']) || 'confirmed',
    notes: userNotes,
    createdAt: String(row.created_at || new Date().toISOString()),
  };
}

function mapRowToCustomer(row: Record<string, unknown>): Customer {
  return {
    id: String(row.id),
    name: String(row.name || ''),
    phone: String(row.phone || ''),
    email: row.email ? String(row.email) : undefined,
    tier: (row.tier as MembershipTier) || 'standard',
    walletBalance: Number(row.wallet_balance) || 0,
    totalVisits: Number(row.total_visits) || 1,
    totalSpent: Number(row.total_spent) || 0,
    preferredGame: (row.preferred_game as Customer['preferredGame']) || 'both',
    memberSince: row.created_at ? getLocalDateString(String(row.created_at)) : getLocalDateString(),
    lastVisit: row.created_at ? getLocalDateString(String(row.created_at)) : getLocalDateString(),
    notes: row.notes ? String(row.notes) : undefined,
  };
}

function mapRowToBill(row: Record<string, unknown>): Bill {
  let items: BillLineItem[] = [];
  let discountReason: string | undefined = row.discount_reason ? String(row.discount_reason) : undefined;
  let splitDetails: SplitPaymentShare[] | undefined = undefined;
  let sessionStartTime = String(row.created_at || new Date().toISOString());
  let sessionEndTime = row.settled_at ? String(row.settled_at) : undefined;
  let isManualEntry = false;
  let notes: string | undefined = undefined;
  let auditLog: BillAuditEntry[] = [];
  let paidAmount: number | undefined = undefined;
  let balanceDue: number | undefined = undefined;
  let billingMode: Bill['billingMode'] = undefined;
  let elapsedSecondsBilled: number | undefined = undefined;
  let tableRatePerHour: number | undefined = undefined;
  let operatingDate: string | undefined = undefined;
  let branchId: Bill['branchId'] = row.branch_id ? (String(row.branch_id) as Bill['branchId']) : undefined;
  let updatedAt: string | undefined = row.updated_at ? String(row.updated_at) : undefined;
  let isDeleted = false;
  let deletedAt: string | undefined = undefined;
  let deletedBy: string | undefined = undefined;
  let deleteReason: string | undefined = undefined;

  if (row.discount_reason && typeof row.discount_reason === 'string' && row.discount_reason.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(row.discount_reason) as Record<string, unknown>;
      if (parsed && typeof parsed === 'object') {
        if (Array.isArray(parsed.items) && parsed.items.length > 0) items = parsed.items as BillLineItem[];
        if (Array.isArray(parsed.splitDetails)) splitDetails = parsed.splitDetails as SplitPaymentShare[];
        if (parsed.sessionStartTime) sessionStartTime = String(parsed.sessionStartTime);
        if (parsed.sessionEndTime) sessionEndTime = String(parsed.sessionEndTime);
        if (parsed.isManualEntry) isManualEntry = true;
        if (parsed.notes) notes = String(parsed.notes);
        if (Array.isArray(parsed.auditLog)) auditLog = parsed.auditLog as BillAuditEntry[];
        if (typeof parsed.paidAmount === 'number') paidAmount = parsed.paidAmount;
        if (typeof parsed.balanceDue === 'number') balanceDue = parsed.balanceDue;
        if (parsed.billingMode === 'exact_seconds' || parsed.billingMode === 'per_minute') {
          billingMode = parsed.billingMode;
        }
        if (typeof parsed.elapsedSecondsBilled === 'number') elapsedSecondsBilled = parsed.elapsedSecondsBilled;
        if (typeof parsed.tableRatePerHour === 'number') tableRatePerHour = parsed.tableRatePerHour;
        if (typeof parsed.operatingDate === 'string') operatingDate = parsed.operatingDate;
        if (typeof parsed.branchId === 'string') branchId = parsed.branchId as Bill['branchId'];
        if (parsed.updatedAt && !updatedAt) updatedAt = String(parsed.updatedAt);
        if (parsed.isDeleted) isDeleted = true;
        if (parsed.deletedAt) deletedAt = String(parsed.deletedAt);
        if (parsed.deletedBy) deletedBy = String(parsed.deletedBy);
        if (parsed.deleteReason) deleteReason = String(parsed.deleteReason);
        discountReason = parsed.reason ? String(parsed.reason) : undefined;
      }
    } catch {
      // plain text discount reason
    }
  } else if (typeof row.items === 'string') {
    try {
      items = JSON.parse(row.items) as BillLineItem[];
    } catch {
      items = [];
    }
  } else if (Array.isArray(row.items)) {
    items = row.items as BillLineItem[];
  }

  // Fallback if no items saved
  if (items.length === 0) {
    items = [
      {
        id: `li_${String(row.id)}_table`,
        type: 'table_time',
        title: String(row.table_name || 'Table Session'),
        subtitle: `Table Charge (${String(row.table_name || 'Session')})`,
        quantity: 1,
        unitPrice: Number(row.table_charge) || 0,
        totalPrice: Number(row.table_charge) || 0,
      },
    ];
    if (Number(row.cafe_charge) > 0) {
      items.push({
        id: `li_${String(row.id)}_cafe`,
        type: 'cafe_item',
        title: 'Café & Drinks',
        subtitle: 'Food and beverages tab',
        quantity: 1,
        unitPrice: Number(row.cafe_charge) || 0,
        totalPrice: Number(row.cafe_charge) || 0,
      });
    }
  }

  return {
    id: String(row.id),
    invoiceNumber: String(row.invoice_number || ''),
    branchId,
    sessionId: row.session_id ? String(row.session_id) : undefined,
    tableId: row.table_id ? String(row.table_id) : undefined,
    tableName: row.table_name ? String(row.table_name) : undefined,
    sessionStartTime,
    sessionEndTime,
    billingMode,
    elapsedSecondsBilled,
    tableRatePerHour,
    operatingDate,
    customerName: String(row.customer_name || 'Walk-in Guest'),
    customerPhone: row.customer_phone ? String(row.customer_phone) : undefined,
    items,
    tableCharge: Number(row.table_charge) || 0,
    cafeCharge: Number(row.cafe_charge) || 0,
    subtotal: Number(row.subtotal) || 0,
    discountAmount: Number(row.discount_amount) || 0,
    discountReason,
    taxGstAmount: Number(row.tax_gst_amount) || 0,
    finalTotal: Number(row.final_total) || 0,
    status: (row.status as Bill['status']) || 'settled',
    paymentMethod: (row.payment_method as PaymentMethod) || 'cash',
    paidAmount,
    balanceDue,
    splitDetails,
    createdAt: String(row.created_at || new Date().toISOString()),
    settledAt: row.settled_at ? String(row.settled_at) : new Date().toISOString(),
    updatedAt,
    settledByStaff: String(row.settled_by || 'Floor Manager'),
    isManualEntry: isManualEntry || undefined,
    notes: notes || undefined,
    auditLog: auditLog.length > 0 ? auditLog : undefined,
    isDeleted,
    deletedAt,
    deletedBy,
    deleteReason,
  };
}

function mapRowToOrder(row: Record<string, unknown>): CafeOrder {
  let items: OrderItem[] = [];
  let stockDeducted = false;
  let isDeleted = false;
  let deletedAt: string | undefined = undefined;
  let deletedBy: string | undefined = undefined;
  let deleteReason: string | undefined = undefined;
  let billId: string | undefined = row.bill_id ? String(row.bill_id) : undefined;
  let servedAt: string | undefined = row.served_at ? String(row.served_at) : undefined;

  // Supabase jsonb columns return already-parsed objects (or arrays), while older text/string mocks return JSON strings
  let rawParsed: unknown = row.items;
  if (typeof rawParsed === 'string') {
    try {
      rawParsed = JSON.parse(rawParsed);
    } catch {
      rawParsed = [];
    }
  }
  if (Array.isArray(rawParsed)) {
    items = rawParsed as OrderItem[];
  } else if (rawParsed && typeof rawParsed === 'object') {
    const parsed = rawParsed as Record<string, unknown>;
    if (Array.isArray(parsed.items)) items = parsed.items as OrderItem[];
    if (parsed.stockDeducted) stockDeducted = true;
    if (parsed.isDeleted) isDeleted = true;
    if (parsed.deletedAt) deletedAt = String(parsed.deletedAt);
    if (parsed.deletedBy) deletedBy = String(parsed.deletedBy);
    if (parsed.deleteReason) deleteReason = String(parsed.deleteReason);
    if (parsed.billId) billId = String(parsed.billId);
    if (parsed.servedAt) servedAt = String(parsed.servedAt);
  }

  return {
    id: String(row.id),
    orderNumber: String(row.order_number || ''),
    destination: (row.destination as OrderDestination) || 'table',
    tableId: row.table_id ? String(row.table_id) : undefined,
    tableName: row.table_name ? String(row.table_name) : undefined,
    customerName: String(row.customer_name || 'Guest'),
    items,
    subtotal: Number(row.subtotal) || 0,
    status: (row.status as KitchenStatus) || 'pending',
    isBilled: Boolean(row.is_billed),
    billId,
    stockDeducted,
    servedAt,
    createdAt: String(row.created_at || new Date().toISOString()),
    isDeleted,
    deletedAt,
    deletedBy,
    deleteReason,
  };
}

/**
 * High-performance, real-time two-way database synchronization service.
 * Supports multi-device Staff <-> Admin live syncing over Supabase Realtime WebSockets
 * and instant cross-tab local BroadcastChannel messaging.
 */
export const dbService = {
  getSyncStatus(): SyncStatus {
    return currentSyncStatus;
  },

  // --- INITIAL DATA FETCHING (Cloud to Client) ---
  async fetchTables(): Promise<Table[] | null> {
    const supabase = getBranchSupabaseClient();
    if (!supabase) return null;
    const branchId = getActiveBranchId();
    try {
      notifyStatus('syncing', 'Syncing tables from cloud...');
      const { data, error } = await supabase
        .from('game_tables')
        .select('*')
        .eq('branch_id', branchId)
        .order('name', { ascending: true });

      if (error) {
        logger.warn('DB Sync', 'Fetch tables failed', error.message);
        notifyStatus('error', `Could not load tables from Supabase: ${error.message}`);
        return null;
      }

      if (!data || data.length === 0) {
        // Auto-seed cloud database with branch's default 6 cue tables
        logger.info('DB Sync', `Empty cloud tables detected for ${branchId}, seeding default 6 tables.`);
        const seededTables = getInitialTablesForBranch(branchId).map((tbl) => ({
          ...tbl,
          id: branchId === DEFAULT_BRANCH_ID ? tbl.id : `${branchId}_${tbl.id}`,
        }));
        for (const tbl of seededTables) {
          await this.syncTable(tbl);
        }
        notifyStatus('connected', `All 6 default tables seeded for ${branchId}`);
        return seededTables;
      }

      const fetchedTables = data.map(mapRowToTable);

      // Sort tables in canonical venue order: Pool 1-3, Snooker 1-3
      const orderMap: Record<string, number> = {
        tbl_p1: 1,
        tbl_p2: 2,
        tbl_p3: 3,
        tbl_s1: 4,
        tbl_s2: 5,
        tbl_s3: 6,
      };
      fetchedTables.sort((a, b) => {
        const keyA = a.id.replace(`${branchId}_`, '');
        const keyB = b.id.replace(`${branchId}_`, '');
        return (orderMap[keyA] || 99) - (orderMap[keyB] || 99);
      });

      notifyStatus('connected', `${fetchedTables.length} tables synced with cloud`);
      return fetchedTables;
    } catch (e) {
      console.warn('[DB Sync] Tables fetch exception:', e);
      notifyStatus('connected', 'Using cached tables');
      return null;
    }
  },

  async fetchSessions(): Promise<TableSession[] | null> {
    const supabase = getBranchSupabaseClient();
    if (!supabase) return null;
    const branchId = getActiveBranchId();
    try {
      const { data, error } = await supabase
        .from('game_sessions')
        .select('*')
        .eq('branch_id', branchId)
        .order('start_time', { ascending: false });

      if (error) return null;
      return (data || []).map(mapRowToSession);
    } catch {
      return null;
    }
  },

  async fetchBookings(): Promise<TableBooking[] | null> {
    const supabase = getBranchSupabaseClient();
    if (!supabase) return null;
    const branchId = getActiveBranchId();
    try {
      const { data, error } = await supabase
        .from('bookings')
        .select('*')
        .eq('branch_id', branchId)
        .order('booking_date', { ascending: true });

      if (error) return null;
      return (data || []).map(mapRowToBooking);
    } catch {
      return null;
    }
  },

  async fetchCustomers(): Promise<Customer[] | null> {
    const supabase = getBranchSupabaseClient();
    if (!supabase) return null;
    const branchId = getActiveBranchId();
    try {
      const { data, error } = await supabase
        .from('customers')
        .select('*')
        .eq('branch_id', branchId)
        .order('name', { ascending: true });

      if (error) return null;
      return (data || []).map(mapRowToCustomer);
    } catch {
      return null;
    }
  },

  async fetchBills(): Promise<Bill[] | null> {
    const supabase = getBranchSupabaseClient();
    if (!supabase) return null;
    const branchId = getActiveBranchId();
    try {
      const { data, error } = await supabase
        .from('bills')
        .select('*')
        .eq('branch_id', branchId)
        .order('created_at', { ascending: false });

      if (error) return null;
      return (data || []).map(mapRowToBill);
    } catch {
      return null;
    }
  },

  async fetchOrders(): Promise<CafeOrder[] | null> {
    const supabase = getBranchSupabaseClient();
    if (!supabase) return null;
    const branchId = getActiveBranchId();
    try {
      const { data, error } = await supabase
        .from('orders')
        .select('*')
        .eq('branch_id', branchId)
        .neq('destination', 'system_config')
        .neq('id', getMenuConfigId(branchId))
        .order('created_at', { ascending: false });

      if (error) return null;
      return (data || [])
        .filter((r) => !String(r.id || '').startsWith('__'))
        .map(mapRowToOrder);
    } catch {
      return null;
    }
  },

  async fetchInventoryTxnsForBranch(branchId: BranchId): Promise<InventoryTransaction[] | null> {
    const supabase = getBranchSupabaseClient();
    if (!supabase) return null;
    try {
      const { data, error } = await supabase
        .from('orders')
        .select('items')
        .eq('id', getInventoryTxnsConfigId(branchId))
        .maybeSingle();

      if (error || !data || !data.items) return null;
      const parsed = typeof data.items === 'string' ? JSON.parse(data.items) : data.items;
      return Array.isArray(parsed) ? parsed : null;
    } catch {
      return null;
    }
  },

  async syncInventoryTxnsForBranch(branchId: BranchId, txns: InventoryTransaction[]): Promise<void> {
    if (branchId === getActiveBranchId()) {
      inventoryTxnListeners.forEach((l) => l(txns));
      broadcastLocally('inventory_txns', txns, 'UPDATE');
    }
    const supabase = getBranchSupabaseClient();
    if (!supabase) return;
    try {
      const row = {
        id: getInventoryTxnsConfigId(branchId),
        branch_id: branchId,
        order_number: 'INV_LOG',
        destination: 'system_config',
        customer_name: 'SYSTEM_INVENTORY_TXNS',
        items: JSON.stringify(txns.slice(0, 500)),
        subtotal: 0,
        status: 'served',
        is_billed: true,
        created_at: new Date().toISOString(),
      };
      await supabase.from('orders').upsert(row);
    } catch (e) {
      logger.warn('DB Sync', 'Inventory txn branch sync deferred', e);
    }
  },

  async fetchMenuForBranch(branchId: BranchId): Promise<MenuItem[] | null> {
    const supabase = getBranchSupabaseClient();
    if (!supabase) return null;
    try {
      const { data, error } = await supabase
        .from('orders')
        .select('items')
        .eq('id', getMenuConfigId(branchId))
        .maybeSingle();

      if (error || !data || !data.items) return null;
      const parsed = typeof data.items === 'string' ? JSON.parse(data.items) : data.items;
      return Array.isArray(parsed) ? parsed : null;
    } catch {
      return null;
    }
  },

  async syncMenuForBranchWithStatus(
    branchId: BranchId,
    items: MenuItem[]
  ): Promise<{ success: boolean; queuedOffline?: boolean; error?: string }> {
    if (branchId === getActiveBranchId()) {
      menuListeners.forEach((l) => l(items));
      broadcastLocally('menu', items, 'UPDATE');
    }
    const supabase = getBranchSupabaseClient();
    if (!supabase) {
      return { success: true, queuedOffline: true };
    }
    try {
      const menuRow = {
        id: getMenuConfigId(branchId),
        branch_id: branchId,
        order_number: 'MENU_CFG',
        destination: 'system_config',
        customer_name: 'SYSTEM_MENU_CONFIG',
        items: JSON.stringify(items),
        subtotal: 0,
        status: 'served',
        is_billed: true,
        created_at: new Date().toISOString(),
      };
      const { error } = await supabase.from('orders').upsert(menuRow);
      if (error) {
        logger.warn('DB Sync', 'Menu branch upsert rejected', error.message);
        return { success: false, error: error.message };
      }
      return { success: true };
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Network error saving product.';
      logger.warn('DB Sync', 'Menu branch sync error', msg);
      return { success: false, error: msg };
    }
  },

  async syncMenuForBranch(branchId: BranchId, items: MenuItem[]): Promise<void> {
    await this.syncMenuForBranchWithStatus(branchId, items);
  },

  async fetchSuppliers(branchId = getActiveBranchId()): Promise<Supplier[] | null> {
    const supabase = getBranchSupabaseClient();
    if (!supabase) return null;
    try {
      const { data, error } = await supabase
        .from('orders')
        .select('items')
        .eq('id', getSuppliersConfigId(branchId))
        .maybeSingle();
      if (error || !data || !data.items) return null;
      const parsed = typeof data.items === 'string' ? JSON.parse(data.items) : data.items;
      return Array.isArray(parsed) ? parsed : null;
    } catch {
      return null;
    }
  },

  async syncSuppliers(
    suppliers: Supplier[],
    branchId = getActiveBranchId()
  ): Promise<{ success: boolean; error?: string }> {
    const supabase = getBranchSupabaseClient();
    if (!supabase) return { success: true };
    try {
      const { error } = await supabase.from('orders').upsert({
        id: getSuppliersConfigId(branchId),
        branch_id: branchId,
        order_number: 'SUPPLIERS',
        destination: 'system_config',
        customer_name: 'SYSTEM_SUPPLIERS',
        items: JSON.stringify(suppliers),
        subtotal: 0,
        status: 'served',
        is_billed: true,
        created_at: new Date().toISOString(),
      });
      if (error) return { success: false, error: error.message };
      return { success: true };
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Network error syncing suppliers.';
      logger.warn('DB Sync', 'Suppliers sync deferred', msg);
      return { success: false, error: msg };
    }
  },

  async fetchStockTransfers(): Promise<BranchStockTransfer[] | null> {
    const supabase = getBranchSupabaseClient();
    if (!supabase) return null;
    try {
      const { data, error } = await supabase
        .from('orders')
        .select('items')
        .eq('id', STOCK_TRANSFERS_CONFIG_ID)
        .maybeSingle();
      if (error || !data || !data.items) return null;
      const parsed = typeof data.items === 'string' ? JSON.parse(data.items) : data.items;
      return Array.isArray(parsed) ? parsed : null;
    } catch {
      return null;
    }
  },

  async syncStockTransfers(transfers: BranchStockTransfer[]): Promise<void> {
    const supabase = getBranchSupabaseClient();
    if (!supabase) return;
    try {
      await supabase.from('orders').upsert({
        id: STOCK_TRANSFERS_CONFIG_ID,
        branch_id: DEFAULT_BRANCH_ID,
        order_number: 'TRANSFERS',
        destination: 'system_config',
        customer_name: 'SYSTEM_STOCK_TRANSFERS',
        items: JSON.stringify(transfers.slice(0, 500)),
        subtotal: 0,
        status: 'served',
        is_billed: true,
        created_at: new Date().toISOString(),
      });
    } catch (e) {
      logger.warn('DB Sync', 'Stock transfers sync deferred', e);
    }
  },

  async fetchInventoryTxns(): Promise<InventoryTransaction[] | null> {
    const supabase = getBranchSupabaseClient();
    if (!supabase) return null;
    const branchId = getActiveBranchId();
    try {
      const { data, error } = await supabase
        .from('orders')
        .select('*')
        .eq('id', getInventoryTxnsConfigId(branchId))
        .maybeSingle();

      if (!error && data && data.items) {
        const parsed = typeof data.items === 'string' ? JSON.parse(data.items) : data.items;
        if (Array.isArray(parsed)) return parsed as InventoryTransaction[];
      }
      return null;
    } catch {
      return null;
    }
  },

  async syncInventoryTxns(txns: InventoryTransaction[]): Promise<void> {
    broadcastLocally('inventory_txns', txns, 'UPDATE');
    const supabase = getBranchSupabaseClient();
    if (!supabase) return;
    const branchId = getActiveBranchId();
    try {
      const { error } = await supabase.from('orders').upsert({
        id: getInventoryTxnsConfigId(branchId),
        branch_id: branchId,
        order_number: 'CONFIG-INVENTORY',
        destination: 'system_config',
        customer_name: 'Inventory Adjustment Ledger',
        items: JSON.stringify(txns.slice(0, 500)),
        subtotal: 0,
        status: 'system',
        is_billed: true,
      });
      if (error) {
        logger.warn('DB Sync', 'Inventory txns sync deferred', error.message);
      }
    } catch (e) {
      logger.warn('DB Sync', 'Inventory txns sync error', e);
    }
  },

  async fetchStaffAccounts(): Promise<StaffUser[] | null> {
    const supabase = getSupabaseClient();
    if (!supabase) return null;
    try {
      const { data, error } = await supabase
        .from('orders')
        .select('*')
        .eq('id', '__BRK_STAFF_CONFIG__')
        .maybeSingle();

      if (!error && data && data.items) {
        const parsed = typeof data.items === 'string' ? JSON.parse(data.items) : data.items;
        if (Array.isArray(parsed) && parsed.length > 0) return parsed as StaffUser[];
      }
      return null;
    } catch {
      return null;
    }
  },

  async syncStaffAccounts(staffList: StaffUser[]): Promise<void> {
    broadcastLocally('staff_list', staffList, 'UPDATE');
    const supabase = getSupabaseClient();
    if (!supabase) return;
    try {
      const { error } = await supabase.from('orders').upsert({
        id: '__BRK_STAFF_CONFIG__',
        order_number: 'CONFIG-STAFF',
        destination: 'system_config',
        customer_name: 'Staff Roster Configuration',
        items: JSON.stringify(staffList),
        subtotal: 0,
        status: 'system',
        is_billed: true,
      });
      if (error) {
        logger.warn('DB Sync', 'Staff config sync deferred', error.message);
      }
    } catch (e) {
      logger.warn('DB Sync', 'Staff config sync error', e);
    }
  },

  async fetchMenu(): Promise<MenuItem[] | null> {
    const supabase = getBranchSupabaseClient();
    if (!supabase) return null;
    const branchId = getActiveBranchId();
    try {
      const { data: cfgData, error: cfgError } = await supabase
        .from('orders')
        .select('*')
        .eq('id', getMenuConfigId(branchId))
        .maybeSingle();

      if (!cfgError && cfgData && cfgData.items) {
        const parsed = typeof cfgData.items === 'string' ? JSON.parse(cfgData.items) : cfgData.items;
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
      return null;
    } catch {
      return null;
    }
  },

  async syncMenu(items: MenuItem[]): Promise<void> {
    broadcastLocally('menu', items, 'UPDATE');
    const supabase = getBranchSupabaseClient();
    const branchId = getActiveBranchId();
    const menuId = getMenuConfigId(branchId);
    if (!supabase) {
      enqueueOfflineMutation({ type: 'menu', action: 'UPSERT', payload: { id: menuId, items } });
      return;
    }
    try {
      const { error } = await supabase.from('orders').upsert({
        id: menuId,
        branch_id: branchId,
        order_number: 'CONFIG-MENU',
        destination: 'system_config',
        customer_name: 'System Menu Configuration',
        items: JSON.stringify(items),
        subtotal: 0,
        status: 'system',
        is_billed: true,
      });

      if (error) {
        console.warn('[DB Sync] Menu sync error, queued offline:', error.message);
        reportCloudWriteError('menu', error);
        enqueueOfflineMutation({ type: 'menu', action: 'UPSERT', payload: { id: menuId, items } });
      }
    } catch (e) {
      console.warn('[DB Sync] Menu sync deferred, queued offline:', e);
      reportCloudWriteError('menu', e);
      enqueueOfflineMutation({ type: 'menu', action: 'UPSERT', payload: { id: menuId, items } });
    }
  },

  // --- TABLE AVAILABILITY PRE-CHECK (Prevents Concurrent Cross-Device Double Booking) ---
  async checkTableAvailabilityRemote(tableId: string): Promise<{
    available: boolean;
    checkedRemote: boolean;
    status?: TableStatus;
    occupiedBy?: string;
    error?: string;
  }> {
    const supabase = getBranchSupabaseClient();
    if (!supabase) {
      return { available: true, checkedRemote: false };
    }
    const branchId = getActiveBranchId();
    try {
      const [tableRes, sessRes] = await Promise.all([
        supabase
          .from('game_tables')
          .select('id, name, status, current_session_id')
          .eq('id', tableId)
          .eq('branch_id', branchId)
          .maybeSingle(),
        supabase
          .from('game_sessions')
          .select('id, status, customer_name, notes')
          .eq('table_id', tableId)
          .eq('branch_id', branchId)
          .neq('status', 'completed')
          .limit(5),
      ]);

      if (tableRes.error || sessRes.error) {
        console.warn('[DB Sync] Availability pre-check skipped:', tableRes.error?.message || sessRes.error?.message);
        return { available: true, checkedRemote: false };
      }

      const remoteTable = tableRes.data as {
        id?: string;
        name?: string;
        status?: TableStatus;
        current_session_id?: string | null;
      } | null;

      const activeRemoteSession = (
        (sessRes.data || []) as Array<{
          id?: string;
          status?: string;
          customer_name?: string;
          notes?: string | null;
        }>
      ).find((row) => {
        if (!row || row.status === 'completed') return false;
        if (!row.notes) return true;
        try {
          const meta = JSON.parse(row.notes);
          return !meta?.isDeleted;
        } catch {
          return true;
        }
      });

      if (remoteTable && remoteTable.status && remoteTable.status !== 'available') {
        const who = activeRemoteSession?.customer_name;
        return {
          available: false,
          checkedRemote: true,
          status: remoteTable.status,
          occupiedBy: who,
          error: who
            ? `${remoteTable.name || 'This table'} was already booked by another staff member for ${who} (${remoteTable.status}).`
            : `${remoteTable.name || 'This table'} is no longer available (${remoteTable.status}).`,
        };
      }

      if (activeRemoteSession) {
        const who = activeRemoteSession.customer_name || 'another guest';
        return {
          available: false,
          checkedRemote: true,
          status: 'occupied',
          occupiedBy: who,
          error: `${remoteTable?.name || 'This table'} was already booked by another staff member for ${who}.`,
        };
      }

      return { available: true, checkedRemote: true, status: remoteTable?.status || 'available' };
    } catch (e) {
      console.warn('[DB Sync] Availability pre-check deferred:', e);
      return { available: true, checkedRemote: false };
    }
  },

  // --- TABLES WRITE & SYNC ---
  async syncTable(table: Table): Promise<void> {
    broadcastLocally('table', table, 'UPDATE');
    const supabase = getBranchSupabaseClient();
    if (!supabase) {
      enqueueOfflineMutation({ type: 'table', action: 'UPSERT', payload: table });
      return;
    }
    try {
      const probeExpired = Date.now() - tablesProbeCheckedAt > SCHEMA_PROBE_TTL_MS;
      const includeExtended = tablesExtendedColumnsSupported !== false || probeExpired;
      let { error } = await supabase
        .from('game_tables')
        .upsert(buildTableUpsertPayload(table, includeExtended));

      if (
        error &&
        includeExtended &&
        (error.code === 'PGRST204' || error.message?.includes('schema cache') || error.message?.includes('column'))
      ) {
        tablesExtendedColumnsSupported = false;
        tablesProbeCheckedAt = Date.now();
        const retry = await supabase
          .from('game_tables')
          .upsert(buildTableUpsertPayload(table, false));
        error = retry.error;
      } else if (!error && includeExtended) {
        tablesExtendedColumnsSupported = true;
        tablesProbeCheckedAt = Date.now();
      }

      if (error) {
        console.warn('[DB Sync] Table upsert error, queued offline:', error.message);
        reportCloudWriteError('table', error);
        enqueueOfflineMutation({ type: 'table', action: 'UPSERT', payload: table });
      }
    } catch (e) {
      console.warn('[DB Sync] Table upsert deferred, queued offline:', e);
      reportCloudWriteError('table', e);
      enqueueOfflineMutation({ type: 'table', action: 'UPSERT', payload: table });
    }
  },

  async deleteTableRemote(tableId: string): Promise<void> {
    broadcastLocally('table', { id: tableId } as Table, 'DELETE');
    const supabase = getBranchSupabaseClient();
    if (!supabase) {
      enqueueOfflineMutation({ type: 'table', action: 'DELETE', payload: { id: tableId } });
      return;
    }
    try {
      const { error } = await supabase
        .from('game_tables')
        .delete()
        .eq('id', tableId)
        .eq('branch_id', getActiveBranchId());
      if (error) {
        logger.warn('DB Sync', 'Table delete error, queued offline', error.message);
        reportCloudWriteError('table delete', error);
        enqueueOfflineMutation({ type: 'table', action: 'DELETE', payload: { id: tableId } });
      }
    } catch (e) {
      logger.warn('DB Sync', 'Table delete deferred, queued offline', e);
      reportCloudWriteError('table delete', e);
      enqueueOfflineMutation({ type: 'table', action: 'DELETE', payload: { id: tableId } });
    }
  },

  // --- SESSIONS WRITE & SYNC ---
  async syncSession(session: TableSession): Promise<void> {
    broadcastLocally('session', session, 'UPDATE');
    const supabase = getBranchSupabaseClient();
    if (!supabase) {
      enqueueOfflineMutation({ type: 'session', action: 'UPSERT', payload: session });
      return;
    }
    try {
      const { error } = await supabase
        .from('game_sessions')
        .upsert(buildSessionUpsertPayload(session));

      if (error) {
        console.warn('[DB Sync] Session upsert error, queued offline:', error.message);
        reportCloudWriteError('session', error);
        enqueueOfflineMutation({ type: 'session', action: 'UPSERT', payload: session });
      }
    } catch (e) {
      console.warn('[DB Sync] Session sync deferred, queued offline:', e);
      reportCloudWriteError('session', e);
      enqueueOfflineMutation({ type: 'session', action: 'UPSERT', payload: session });
    }
  },

  async deleteSessionRemote(sessionId: string): Promise<void> {
    broadcastLocally('session', { id: sessionId } as TableSession, 'DELETE');
    const supabase = getBranchSupabaseClient();
    if (!supabase) {
      enqueueOfflineMutation({ type: 'session', action: 'DELETE', payload: { id: sessionId } });
      return;
    }
    try {
      const { error } = await supabase
        .from('game_sessions')
        .delete()
        .eq('id', sessionId)
        .eq('branch_id', getActiveBranchId());
      if (error) {
        logger.warn('DB Sync', 'Session delete error, queued offline', error.message);
        reportCloudWriteError('session delete', error);
        enqueueOfflineMutation({ type: 'session', action: 'DELETE', payload: { id: sessionId } });
      }
    } catch (e) {
      logger.warn('DB Sync', 'Session delete deferred, queued offline', e);
      reportCloudWriteError('session delete', e);
      enqueueOfflineMutation({ type: 'session', action: 'DELETE', payload: { id: sessionId } });
    }
  },

  // --- BOOKINGS WRITE & SYNC ---
  async syncBooking(booking: TableBooking): Promise<void> {
    broadcastLocally('booking', booking, 'UPDATE');
    const supabase = getBranchSupabaseClient();
    if (!supabase) {
      enqueueOfflineMutation({ type: 'booking', action: 'UPSERT', payload: booking });
      return;
    }
    try {
      const { error } = await supabase
        .from('bookings')
        .upsert(buildBookingUpsertPayload(booking));
      if (error) {
        console.warn('[DB Sync] Booking sync error, queued offline:', error);
        reportCloudWriteError('booking', error);
        enqueueOfflineMutation({ type: 'booking', action: 'UPSERT', payload: booking });
      }
    } catch (e) {
      console.warn('[DB Sync] Booking sync deferred, queued offline:', e);
      reportCloudWriteError('booking', e);
      enqueueOfflineMutation({ type: 'booking', action: 'UPSERT', payload: booking });
    }
  },

  async deleteBookingRemote(bookingId: string): Promise<void> {
    broadcastLocally('booking', { id: bookingId } as TableBooking, 'DELETE');
    const supabase = getBranchSupabaseClient();
    if (!supabase) {
      enqueueOfflineMutation({ type: 'booking', action: 'DELETE', payload: { id: bookingId } });
      return;
    }
    try {
      const { error } = await supabase
        .from('bookings')
        .delete()
        .eq('id', bookingId)
        .eq('branch_id', getActiveBranchId());
      if (error) {
        logger.warn('DB Sync', 'Booking delete error, queued offline', error.message);
        reportCloudWriteError('booking delete', error);
        enqueueOfflineMutation({ type: 'booking', action: 'DELETE', payload: { id: bookingId } });
      }
    } catch (e) {
      logger.warn('DB Sync', 'Booking delete deferred, queued offline', e);
      reportCloudWriteError('booking delete', e);
      enqueueOfflineMutation({ type: 'booking', action: 'DELETE', payload: { id: bookingId } });
    }
  },

  async clearAllBookingsRemote(): Promise<void> {
    const supabase = getBranchSupabaseClient();
    if (!supabase) return;
    try {
      const { error } = await supabase.from('bookings').delete().eq('branch_id', getActiveBranchId());
      if (error) {
        logger.warn('DB Sync', 'Clear bookings remote error', error.message);
      }
    } catch (e) {
      logger.warn('DB Sync', 'Clear bookings deferred', e);
    }
  },

  // --- BILLS WRITE & SYNC ---
  async syncBillWithStatus(
    bill: Bill,
    options?: { skipOfflineQueue?: boolean }
  ): Promise<{ success: boolean; queuedOffline?: boolean; error?: string }> {
    const supabase = getBranchSupabaseClient();
    if (!supabase) {
      if (!options?.skipOfflineQueue) {
        broadcastLocally('bill', bill, 'INSERT');
        enqueueOfflineMutation({ type: 'bill', action: 'UPSERT', payload: bill });
      }
      return { success: true, queuedOffline: true };
    }
    try {
      const billProbeExpired = Date.now() - billsProbeCheckedAt > SCHEMA_PROBE_TTL_MS;
      const includeUpdatedAtCol = billsTableSupportsUpdatedAt !== false || billProbeExpired;
      let { error } = await supabase
        .from('bills')
        .upsert(buildBillUpsertPayload(bill, includeUpdatedAtCol));

      // Fallback cleanly if live PostgREST schema does not yet expose `updated_at`
      if (
        error &&
        includeUpdatedAtCol &&
        (error.message?.includes('updated_at') || error.code === 'PGRST204')
      ) {
        billsTableSupportsUpdatedAt = false;
        billsProbeCheckedAt = Date.now();
        const retry = await supabase
          .from('bills')
          .upsert(buildBillUpsertPayload(bill, false));
        error = retry.error;
      } else if (!error && includeUpdatedAtCol && bill.updatedAt) {
        billsTableSupportsUpdatedAt = true;
        billsProbeCheckedAt = Date.now();
      }

      if (error) {
        if (!options?.skipOfflineQueue) {
          console.warn('[DB Sync] Bill upsert error, queued offline:', error.message);
          reportCloudWriteError('bill', error);
          enqueueOfflineMutation({ type: 'bill', action: 'UPSERT', payload: bill });
          return { success: false, queuedOffline: true, error: error.message };
        }
        logger.warn('DB Sync', 'Bill upsert rejected (not queued for safe settlement)', error.message);
        reportCloudWriteError('bill', error);
        return { success: false, queuedOffline: false, error: error.message };
      }

      broadcastLocally('bill', bill, 'INSERT');
      return { success: true };
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Network error syncing bill';
      if (!options?.skipOfflineQueue) {
        console.warn('[DB Sync] Bill sync deferred, queued offline:', e);
        enqueueOfflineMutation({ type: 'bill', action: 'UPSERT', payload: bill });
        return { success: false, queuedOffline: true, error: message };
      }
      logger.warn('DB Sync', 'Bill sync failed (not queued for safe settlement)', message);
      reportCloudWriteError('bill', message);
      return { success: false, queuedOffline: false, error: message };
    }
  },

  async syncBill(bill: Bill): Promise<void> {
    await this.syncBillWithStatus(bill);
  },

  async deleteBillRemote(billId: string): Promise<void> {
    broadcastLocally('bill', { id: billId } as Bill, 'DELETE');
    const supabase = getBranchSupabaseClient();
    if (!supabase) {
      enqueueOfflineMutation({ type: 'bill', action: 'DELETE', payload: { id: billId } });
      return;
    }
    try {
      const { error } = await supabase
        .from('bills')
        .delete()
        .eq('id', billId)
        .eq('branch_id', getActiveBranchId());
      if (error) {
        logger.warn('DB Sync', 'Bill delete error, queued offline', error.message);
        reportCloudWriteError('bill delete', error);
        enqueueOfflineMutation({ type: 'bill', action: 'DELETE', payload: { id: billId } });
      }
    } catch (e) {
      logger.warn('DB Sync', 'Bill delete deferred, queued offline', e);
      reportCloudWriteError('bill delete', e);
      enqueueOfflineMutation({ type: 'bill', action: 'DELETE', payload: { id: billId } });
    }
  },

  async clearAllBillsRemote(): Promise<void> {
    broadcastLocally('bill', { id: '__ALL__' } as Bill, 'DELETE');
    const supabase = getBranchSupabaseClient();
    if (!supabase) return;
    try {
      const { error } = await supabase.from('bills').delete().eq('branch_id', getActiveBranchId());
      if (error) {
        logger.warn('DB Sync', 'Clear bills remote error', error.message);
      }
    } catch (e) {
      logger.warn('DB Sync', 'Clear bills deferred', e);
    }
  },

  // --- CUSTOMERS WRITE & SYNC ---
  async syncCustomer(customer: Customer): Promise<void> {
    broadcastLocally('customer', customer, 'UPDATE');
    const supabase = getBranchSupabaseClient();
    if (!supabase) {
      enqueueOfflineMutation({ type: 'customer', action: 'UPSERT', payload: customer });
      return;
    }
    try {
      const { error } = await supabase
        .from('customers')
        .upsert(buildCustomerUpsertPayload(customer));
      if (error) {
        logger.warn('DB Sync', 'Customer sync error, queued offline', error.message);
        reportCloudWriteError('customer', error);
        enqueueOfflineMutation({ type: 'customer', action: 'UPSERT', payload: customer });
      }
    } catch (e) {
      logger.warn('DB Sync', 'Customer sync deferred, queued offline', e);
      reportCloudWriteError('customer', e);
      enqueueOfflineMutation({ type: 'customer', action: 'UPSERT', payload: customer });
    }
  },

  async deleteCustomerRemote(customerId: string): Promise<void> {
    broadcastLocally('customer', { id: customerId } as Customer, 'DELETE');
    const supabase = getBranchSupabaseClient();
    if (!supabase) {
      enqueueOfflineMutation({ type: 'customer', action: 'DELETE', payload: { id: customerId } });
      return;
    }
    try {
      const { error } = await supabase
        .from('customers')
        .delete()
        .eq('id', customerId)
        .eq('branch_id', getActiveBranchId());
      if (error) {
        logger.warn('DB Sync', 'Customer delete error, queued offline', error.message);
        reportCloudWriteError('customer delete', error);
        enqueueOfflineMutation({ type: 'customer', action: 'DELETE', payload: { id: customerId } });
      }
    } catch (e) {
      logger.warn('DB Sync', 'Customer delete deferred, queued offline', e);
      reportCloudWriteError('customer delete', e);
      enqueueOfflineMutation({ type: 'customer', action: 'DELETE', payload: { id: customerId } });
    }
  },

  async clearAllCustomersRemote(): Promise<void> {
    const supabase = getBranchSupabaseClient();
    if (!supabase) return;
    try {
      const { error } = await supabase.from('customers').delete().eq('branch_id', getActiveBranchId());
      if (error) {
        logger.warn('DB Sync', 'Clear customers remote error', error.message);
      }
    } catch (e) {
      logger.warn('DB Sync', 'Clear customers deferred', e);
    }
  },

  // --- ORDERS WRITE & SYNC ---
  async syncOrder(order: CafeOrder): Promise<void> {
    broadcastLocally('order', order, 'UPDATE');
    const supabase = getBranchSupabaseClient();
    if (!supabase) {
      enqueueOfflineMutation({ type: 'order', action: 'UPSERT', payload: order });
      return;
    }
    try {
      const { error } = await supabase
        .from('orders')
        .upsert(buildOrderUpsertPayload(order));
      if (error) {
        logger.warn('DB Sync', 'Order sync error, queued offline', error.message);
        reportCloudWriteError('order', error);
        enqueueOfflineMutation({ type: 'order', action: 'UPSERT', payload: order });
      }
    } catch (e) {
      logger.warn('DB Sync', 'Order sync deferred, queued offline', e);
      reportCloudWriteError('order', e);
      enqueueOfflineMutation({ type: 'order', action: 'UPSERT', payload: order });
    }
  },

  async deleteOrderRemote(orderId: string): Promise<void> {
    broadcastLocally('order', { id: orderId } as CafeOrder, 'DELETE');
    const supabase = getBranchSupabaseClient();
    if (!supabase) {
      enqueueOfflineMutation({ type: 'order', action: 'DELETE', payload: { id: orderId } });
      return;
    }
    try {
      const { error } = await supabase
        .from('orders')
        .delete()
        .eq('id', orderId)
        .eq('branch_id', getActiveBranchId());
      if (error) {
        logger.warn('DB Sync', 'Order delete error, queued offline', error.message);
        reportCloudWriteError('order delete', error);
        enqueueOfflineMutation({ type: 'order', action: 'DELETE', payload: { id: orderId } });
      }
    } catch (e) {
      logger.warn('DB Sync', 'Order delete deferred, queued offline', e);
      reportCloudWriteError('order delete', e);
      enqueueOfflineMutation({ type: 'order', action: 'DELETE', payload: { id: orderId } });
    }
  },

  // --- REALTIME SUBSCRIPTIONS (Cross-Device WebSockets) ---
  initRealtimeSubscription(): () => void {
    const supabase = getBranchSupabaseClient();
    if (!supabase) {
      notifyStatus('offline', 'Local offline storage mode');
      return () => {};
    }

    if (realtimeChannel) {
      return () => {};
    }

    notifyStatus('syncing', 'Connecting realtime sync...');

    try {
      realtimeChannel = supabase
        .channel('brk-live-cloud-sync')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'game_tables' },
          (payload) => {
            const action = payload.eventType as SyncAction;
            const rawRow = (action === 'DELETE' ? payload.old : payload.new) as Record<string, unknown> | undefined;
            if (!rawRow || !rawRow['id'] || !isRowForActiveBranch(rawRow, action === 'DELETE')) return;
            const table = mapRowToTable(rawRow);
            tableListeners.forEach((l) => l(table, action));
          }
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'game_sessions' },
          (payload) => {
            const action = payload.eventType as SyncAction;
            const rawRow = (action === 'DELETE' ? payload.old : payload.new) as Record<string, unknown> | undefined;
            if (!rawRow || !rawRow['id'] || !isRowForActiveBranch(rawRow, action === 'DELETE')) return;
            const session = mapRowToSession(rawRow);
            sessionListeners.forEach((l) => l(session, action));
          }
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'bookings' },
          (payload) => {
            const action = payload.eventType as SyncAction;
            const rawRow = (action === 'DELETE' ? payload.old : payload.new) as Record<string, unknown> | undefined;
            if (!rawRow || !rawRow['id'] || !isRowForActiveBranch(rawRow, action === 'DELETE')) return;
            const booking = mapRowToBooking(rawRow);
            bookingListeners.forEach((l) => l(booking, action));
          }
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'customers' },
          (payload) => {
            const action = payload.eventType as SyncAction;
            const rawRow = (action === 'DELETE' ? payload.old : payload.new) as Record<string, unknown> | undefined;
            if (!rawRow || !rawRow['id'] || !isRowForActiveBranch(rawRow, action === 'DELETE')) return;
            const customer = mapRowToCustomer(rawRow);
            customerListeners.forEach((l) => l(customer, action));
          }
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'bills' },
          (payload) => {
            const action = payload.eventType as SyncAction;
            const rawRow = (action === 'DELETE' ? payload.old : payload.new) as Record<string, unknown> | undefined;
            if (!rawRow || !rawRow['id'] || !isRowForActiveBranch(rawRow, action === 'DELETE')) return;
            const bill = mapRowToBill(rawRow);
            billListeners.forEach((l) => l(bill, action));
          }
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'orders' },
          (payload) => {
            const action = payload.eventType as SyncAction;
            const raw = (action === 'DELETE' ? payload.old : payload.new) as Record<string, unknown> | undefined;
            if (!raw || !raw['id']) return;
            if (raw['id'] === '__BRK_STAFF_CONFIG__' && action !== 'DELETE') {
              try {
                const itemsRaw = raw['items'];
                const staff = typeof itemsRaw === 'string' ? JSON.parse(itemsRaw) : itemsRaw;
                if (Array.isArray(staff)) staffListeners.forEach((l) => l(staff));
              } catch (e) {
                console.warn('[DB Sync] Realtime staff parse error:', e);
              }
              return;
            }
            if (raw['id'] === getMenuConfigId() && action !== 'DELETE') {
              try {
                const itemsRaw = raw['items'];
                const items = typeof itemsRaw === 'string' ? JSON.parse(itemsRaw) : itemsRaw;
                if (Array.isArray(items)) menuListeners.forEach((l) => l(items));
              } catch (e) {
                console.warn('[DB Sync] Realtime menu parse error:', e);
              }
              return;
            }
            if (raw['id'] === getInventoryTxnsConfigId() && action !== 'DELETE') {
              try {
                const itemsRaw = raw['items'];
                const txns = typeof itemsRaw === 'string' ? JSON.parse(itemsRaw) : itemsRaw;
                if (Array.isArray(txns)) inventoryTxnListeners.forEach((l) => l(txns));
              } catch (e) {
                console.warn('[DB Sync] Realtime inventory txns parse error:', e);
              }
              return;
            }
            if (String(raw['id']).startsWith('__') || raw['destination'] === 'system_config') {
              return;
            }
            if (!isRowForActiveBranch(raw, action === 'DELETE')) return;
            const order = mapRowToOrder(raw);
            orderListeners.forEach((l) => l(order, action));
          }
        )
        .subscribe((status) => {
          if (status === 'SUBSCRIBED') {
            notifyStatus('connected', 'Live cloud connected');
          } else if (status === 'CLOSED' || status === 'CHANNEL_ERROR') {
            notifyStatus('offline', 'Cloud sync channel closed');
          }
        });
    } catch (e) {
      console.warn('[DB Sync] Realtime subscription failed:', e);
      notifyStatus('offline', 'Operating in local offline mode');
    }

    return () => {
      if (realtimeChannel && supabase) {
        supabase.removeChannel(realtimeChannel);
        realtimeChannel = null;
      }
    };
  },

  // --- LISTENER REGISTRATIONS ---
  onTableChange(cb: Listener<Table>): () => void {
    tableListeners.add(cb);
    return () => tableListeners.delete(cb);
  },

  onSessionChange(cb: Listener<TableSession>): () => void {
    sessionListeners.add(cb);
    return () => sessionListeners.delete(cb);
  },

  onBookingChange(cb: Listener<TableBooking>): () => void {
    bookingListeners.add(cb);
    return () => bookingListeners.delete(cb);
  },

  onCustomerChange(cb: Listener<Customer>): () => void {
    customerListeners.add(cb);
    return () => customerListeners.delete(cb);
  },

  onBillChange(cb: Listener<Bill>): () => void {
    billListeners.add(cb);
    return () => billListeners.delete(cb);
  },

  onOrderChange(cb: Listener<CafeOrder>): () => void {
    orderListeners.add(cb);
    return () => orderListeners.delete(cb);
  },

  onMenuChange(cb: (menu: MenuItem[]) => void): () => void {
    menuListeners.add(cb);
    return () => menuListeners.delete(cb);
  },

  onInventoryTxnChange(cb: (txns: InventoryTransaction[]) => void): () => void {
    inventoryTxnListeners.add(cb);
    return () => inventoryTxnListeners.delete(cb);
  },

  onStaffChange(cb: (staff: StaffUser[]) => void): () => void {
    staffListeners.add(cb);
    return () => staffListeners.delete(cb);
  },

  onStatusChange(cb: StatusListener): () => void {
    statusListeners.add(cb);
    cb(currentSyncStatus);
    return () => statusListeners.delete(cb);
  },

  // --- OFFLINE QUEUE CONTROLS ---
  getPendingQueueCount(): number {
    return getOfflineQueue().length;
  },

  getPendingEntityIds(type: QueuedMutation['type']): { upserts: Set<string>; deletes: Set<string> } {
    const upserts = new Set<string>();
    const deletes = new Set<string>();
    for (const q of getOfflineQueue()) {
      if (q.type === type && q.payload?.id) {
        if (q.action === 'DELETE') deletes.add(String(q.payload.id));
        else upserts.add(String(q.payload.id));
      }
    }
    return { upserts, deletes };
  },

  onQueueCountChange(cb: (count: number) => void): () => void {
    queueListeners.add(cb);
    cb(getOfflineQueue().length);
    return () => queueListeners.delete(cb);
  },

  async flushOfflineQueue(): Promise<{ success: boolean; syncedCount: number }> {
    const queue = getOfflineQueue();
    if (queue.length === 0) return { success: true, syncedCount: 0 };
    const supabase = getBranchSupabaseClient();
    if (!supabase) return { success: false, syncedCount: 0 };

    notifyStatus('syncing', `Flushing ${queue.length} offline operations...`);
    const remaining: QueuedMutation[] = [];
    let syncedCount = 0;

    const activeBranch = getActiveBranchId();
    for (const item of queue) {
      try {
        if (item.type === 'session') {
          if (item.action === 'DELETE') {
            const { error } = await supabase
              .from('game_sessions')
              .delete()
              .eq('id', item.payload.id)
              .eq('branch_id', activeBranch);
            if (error) throw error;
          } else {
            const { error } = await supabase
              .from('game_sessions')
              .upsert(buildSessionUpsertPayload(item.payload as TableSession));
            if (error) throw error;
          }
        } else if (item.type === 'bill') {
          if (item.action === 'DELETE') {
            const { error } = await supabase
              .from('bills')
              .delete()
              .eq('id', item.payload.id)
              .eq('branch_id', activeBranch);
            if (error) throw error;
          } else {
            const b = item.payload as Bill;
            const probeExpired = Date.now() - billsProbeCheckedAt > SCHEMA_PROBE_TTL_MS;
            const includeUpdatedAtCol = billsTableSupportsUpdatedAt !== false || probeExpired;
            let { error } = await supabase
              .from('bills')
              .upsert(buildBillUpsertPayload(b, includeUpdatedAtCol));
            if (
              error &&
              includeUpdatedAtCol &&
              (error.message?.includes('updated_at') || error.code === 'PGRST204')
            ) {
              billsTableSupportsUpdatedAt = false;
              billsProbeCheckedAt = Date.now();
              const retry = await supabase
                .from('bills')
                .upsert(buildBillUpsertPayload(b, false));
              error = retry.error;
            } else if (!error && includeUpdatedAtCol && b.updatedAt) {
              billsTableSupportsUpdatedAt = true;
              billsProbeCheckedAt = Date.now();
            }
            if (error) throw error;
          }
        } else if (item.type === 'order') {
          if (item.action === 'DELETE') {
            const { error } = await supabase
              .from('orders')
              .delete()
              .eq('id', item.payload.id)
              .eq('branch_id', activeBranch);
            if (error) throw error;
          } else {
            const { error } = await supabase
              .from('orders')
              .upsert(buildOrderUpsertPayload(item.payload as CafeOrder));
            if (error) throw error;
          }
        } else if (item.type === 'menu') {
          const payloadObj = item.payload as { id: string; items?: MenuItem[] };
          const menuItems = Array.isArray(payloadObj?.items) ? payloadObj.items : [];
          const cfgId = payloadObj?.id || getMenuConfigId(activeBranch);
          const match = cfgId.match(/^__BRK_MENU_CONFIG__(katraj|gangadham|camp)__$/);
          const menuBranch = (match ? match[1] : activeBranch) as BranchId;
          const { error } = await supabase.from('orders').upsert({
            id: getMenuConfigId(menuBranch),
            branch_id: menuBranch,
            order_number: 'CONFIG-MENU',
            destination: 'system_config',
            customer_name: 'System Menu Configuration',
            items: JSON.stringify(menuItems),
            subtotal: 0,
            status: 'system',
            is_billed: true,
          });
          if (error) throw error;
        } else if (item.type === 'table') {
          if (item.action === 'DELETE') {
            const { error } = await supabase
              .from('game_tables')
              .delete()
              .eq('id', item.payload.id)
              .eq('branch_id', activeBranch);
            if (error) throw error;
          } else {
            const t = item.payload as Table;
            const probeExpired = Date.now() - tablesProbeCheckedAt > SCHEMA_PROBE_TTL_MS;
            const includeExtended = tablesExtendedColumnsSupported !== false || probeExpired;
            let { error } = await supabase
              .from('game_tables')
              .upsert(buildTableUpsertPayload(t, includeExtended));
            if (
              error &&
              includeExtended &&
              (error.code === 'PGRST204' || error.message?.includes('schema cache') || error.message?.includes('column'))
            ) {
              tablesExtendedColumnsSupported = false;
              tablesProbeCheckedAt = Date.now();
              const retry = await supabase
                .from('game_tables')
                .upsert(buildTableUpsertPayload(t, false));
              error = retry.error;
            }
            if (error) throw error;
          }
        } else if (item.type === 'booking') {
          if (item.action === 'DELETE') {
            const { error } = await supabase
              .from('bookings')
              .delete()
              .eq('id', item.payload.id)
              .eq('branch_id', activeBranch);
            if (error) throw error;
          } else {
            const { error } = await supabase
              .from('bookings')
              .upsert(buildBookingUpsertPayload(item.payload as TableBooking));
            if (error) throw error;
          }
        } else if (item.type === 'customer') {
          if (item.action === 'DELETE') {
            const { error } = await supabase
              .from('customers')
              .delete()
              .eq('id', item.payload.id)
              .eq('branch_id', activeBranch);
            if (error) throw error;
          } else {
            const { error } = await supabase
              .from('customers')
              .upsert(buildCustomerUpsertPayload(item.payload as Customer));
            if (error) throw error;
          }
        }
        syncedCount++;
      } catch (e) {
        logger.warn('Offline Queue', `Retry failed for mutation ${item.id}`, e);
        remaining.push(item);
      }
    }

    saveOfflineQueue(remaining);
    notifyStatus(
      remaining.length === 0 ? 'connected' : 'error',
      remaining.length === 0
        ? 'All pending cloud changes synced'
        : `${remaining.length} cloud save(s) still pending — retry when Supabase is reachable.`
    );
    return { success: remaining.length === 0, syncedCount };
  },

  async checkHealth(): Promise<{
    configured: boolean;
    reachable: boolean;
    offlineQueueDepth: number;
    latencyMs?: number;
    lastError?: string;
  }> {
    const queueDepth = getOfflineQueue().length;
    const supabase = getBranchSupabaseClient();
    if (!supabase) {
      return { configured: false, reachable: false, offlineQueueDepth: queueDepth, lastError: 'Supabase not configured' };
    }
    const started = Date.now();
    try {
      const { error } = await supabase.from('game_tables').select('id').limit(1);
      const latencyMs = Date.now() - started;
      if (error && error.code !== 'PGRST116') {
        return { configured: true, reachable: false, offlineQueueDepth: queueDepth, latencyMs, lastError: error.message };
      }
      return { configured: true, reachable: true, offlineQueueDepth: queueDepth, latencyMs };
    } catch (err) {
      return {
        configured: true,
        reachable: false,
        offlineQueueDepth: queueDepth,
        lastError: err instanceof Error ? err.message : String(err),
      };
    }
  },
};

// Automatic online auto-flush trigger
if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    logger.info('Network', 'Internet connection detected; flushing offline queue.');
    dbService.flushOfflineQueue();
  });
}
