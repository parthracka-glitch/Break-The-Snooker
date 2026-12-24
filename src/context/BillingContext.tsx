import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { Bill, BillLineItem, BillAuditEntry, PaymentMethod, SplitPaymentShare, UpdateBillInput } from '../types/billing.types';
import { INITIAL_BILLS } from '../data/mockBills';
import { loadFromStorage, saveToStorage, clearBillsStorage } from '../utils/storage';
import { useTables } from './TableContext';
import { useCafe } from './CafeContext';
import { useCustomers } from './CustomerContext';
import { useAuth } from './AuthContext';
import {
  calculateElapsedSeconds,
  calculateSessionCharge,
  calculateExtraPlayerCharge,
  calculateOvertimeBreakdown,
} from '../utils/timer';
import { formatTimeOnly, formatDurationHMS, getLocalDateString, getOperatingDateString, generateEntityId, computeNextInvoiceNumber } from '../utils/formatters';
import { isExactSecondsBranch } from '../config/branches';
import { computeAuthoritativeBillTotals } from '../utils/domainEngine';
import { getReceiptConfig } from '../utils/receiptStorage';
import { MEMBERSHIP_BENEFITS } from '../data/initialCustomers';
import { dbService, mergeRemoteWithPending, getAdaptivePollMs } from '../services/db';
import { getSupabaseClient } from '../services/supabaseClient';

export interface SettleSessionOptions {
  tableId: string;
  paymentMethod: PaymentMethod;
  splitShares?: SplitPaymentShare[];
  customDiscountAmount?: number;
  discountReason?: string;
  taxPercent?: number;
  paidAmount?: number;
  cashierName?: string;
  customerName?: string;
  customerPhone?: string;
  customItems?: { menuItemId?: string; name: string; quantity: number; price: number }[];
  tableChargeOverride?: number;
  finalTotalOverride?: number;
  editAuditEntry?: BillAuditEntry;
  upiReference?: string;
  notes?: string;
}

export interface SettleCafeBillOptions {
  orderId?: string; // If settling an existing CafeOrder
  customerName?: string;
  customerPhone?: string;
  customerId?: string;
  items: { menuItemId?: string; name: string; quantity: number; price: number; notes?: string }[];
  subtotal?: number;
  discountAmount?: number;
  discountReason?: string;
  taxPercent?: number;
  paidAmount?: number;
  paymentMethod: PaymentMethod;
  splitShares?: SplitPaymentShare[];
  destination?: 'counter' | 'takeaway';
  cashierName?: string;
  upiReference?: string;
  notes?: string;
}

export interface RecordBillPaymentInput {
  paymentMethod: PaymentMethod;
  amount: number;
  splitShares?: SplitPaymentShare[];
  upiReference?: string;
  staffName?: string;
}

export interface ManualBillInput {
  date: string; // YYYY-MM-DD
  startTime?: string; // HH:mm
  endTime?: string; // HH:mm
  durationMinutes?: number;
  entryType: 'table' | 'cafe' | 'both';
  tableId?: string;
  tableName?: string;
  ratePerHour?: number;
  tableCharge: number;
  cafeCharge: number;
  discountAmount?: number;
  discountReason?: string;
  finalTotal: number;
  paymentMethod: PaymentMethod;
  customerId?: string;
  customerName: string;
  customerPhone?: string;
  shouldCreateOrUpdateCustomer?: boolean;
  notes?: string;
  cashierName?: string;
}

interface BillingContextType {
  bills: Bill[];
  settleTableBill: (options: SettleSessionOptions) => Bill | null;
  settleTableBillSafe: (options: SettleSessionOptions) => Promise<{ bill: Bill | null; error?: string }>;
  settleQuickCafeBill: (orderId: string, paymentMethod: PaymentMethod) => Bill | null;
  settleStandaloneCafeBill: (options: SettleCafeBillOptions) => Bill | null;
  recordBillPayment: (
    billId: string,
    input: RecordBillPaymentInput
  ) => Promise<{ success: boolean; bill?: Bill; error?: string }>;
  addManualBill: (input: ManualBillInput) => Bill;
  editBillAmount: (
    billId: string,
    newAmount: number,
    reason: string,
    adminPin: string,
    staffName: string
  ) => Promise<{ success: boolean; error?: string }>;
  softDeleteBill: (
    billId: string,
    reason: string,
    adminPin: string,
    staffName: string
  ) => Promise<{ success: boolean; error?: string }>;
  deleteBill: (billId: string) => Promise<void>;
  clearAllBills: () => Promise<void>;
  refreshBills: () => Promise<void>;
  updateBillDetails: (
    billId: string,
    updates: { customerName?: string; customerPhone?: string; notes?: string }
  ) => Promise<void>;
  updateBill: (
    billId: string,
    updates: UpdateBillInput,
    options?: { changedBy?: string; reason?: string; adminPin?: string }
  ) => Promise<{ success: boolean; bill?: Bill; queuedOffline?: boolean; error?: string }>;
  getPendingFolioForTable: (tableId: string) => {
    tableCharge: number;
    baseTableCharge: number;
    extraPlayers: number;
    extraPlayerFee: number;
    overtimeMinutes: number;
    overtimeCharge: number;
    billedMinutes: number;
    billedHours: number;
    ratePerMinute: number;
    elapsedSeconds: number;
    billingMode: 'exact_seconds' | 'per_minute';
    cafeCharge: number;
    cafeItems: { name: string; quantity: number; price: number }[];
    subtotal: number;
    tierDiscountAmount: number;
    suggestedGst: number;
    estimatedTotal: number;
  } | null;
  activeBillModal: Bill | null;
  setActiveBillModal: (bill: Bill | null) => void;
  isLoading: boolean;
  isSyncing: boolean;
}

const BillingContext = createContext<BillingContextType | undefined>(undefined);

export const BillingProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { tables, activeSessionsMap, endSession, bookings } = useTables();
  const { orders, markOrdersBilled, deductStockForItems } = useCafe();
  const { customers, deductWallet, updateCustomer, addCustomer } = useCustomers();
  const { isAdmin, verifyAdminPin, currentUser, activeBranchId } = useAuth();
  const inFlightSettlementsRef = useRef<Set<string>>(new Set());
  const inFlightOrderIdsRef = useRef<Set<string>>(new Set());
  const inFlightPaymentsRef = useRef<Set<string>>(new Set());
  const bookingsRef = useRef(bookings);
  bookingsRef.current = bookings;
  const customersRef = useRef(customers);
  customersRef.current = customers;

  // Helper to ensure customer phone numbers from bookings & CRM are synced to bills
  const reconcileBillsWithBookings = (rawBills: Bill[]): Bill[] => {
    const currentBookings = bookingsRef.current;
    const currentCustomers = customersRef.current;
    return rawBills.map((b) => {
      if (!b.customerPhone || b.customerPhone.trim() === '') {
        const trimmedName = b.customerName.toLowerCase().trim();
        // Check matching booking
        const matchedBkg = currentBookings.find(
          (bk) => bk.customerPhone && bk.customerName.toLowerCase().trim() === trimmedName
        );
        if (matchedBkg && matchedBkg.customerPhone) {
          return { ...b, customerPhone: matchedBkg.customerPhone };
        }
        // Check CRM customer
        const matchedCust = currentCustomers.find(
          (c) =>
            (b.customerId && c.id === b.customerId && c.phone) ||
            (c.phone && c.name.toLowerCase().trim() === trimmedName)
        );
        if (matchedCust && matchedCust.phone) {
          return { ...b, customerPhone: matchedCust.phone };
        }
      }
      return b;
    });
  };

  const [bills, setBills] = useState<Bill[]>(() =>
    loadFromStorage('bills', INITIAL_BILLS)
  );
  const billsRef = useRef<Bill[]>(bills);
  billsRef.current = bills;

  const [activeBillModal, setActiveBillModal] = useState<Bill | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);

  useEffect(() => {
    if (!currentUser) {
      setIsLoading(false);
      setIsSyncing(false);
      return;
    }
    const syncBillsFromCloud = () => {
      setIsSyncing(true);
      dbService
        .fetchBills()
        .then((remoteBills) => {
          if (remoteBills !== null) {
            const pending = dbService.getPendingEntityIds('bill');
            setBills((prev) => {
              const merged = mergeRemoteWithPending(
                remoteBills,
                prev,
                pending,
                (local, rb) =>
                  Boolean(
                    local.updatedAt &&
                      (!rb.updatedAt || new Date(local.updatedAt).getTime() > new Date(rb.updatedAt).getTime())
                  )
              );
              const reconciled = reconcileBillsWithBookings(merged);
              saveToStorage('bills', reconciled);
              return reconciled;
            });
          }
        })
        .finally(() => {
          setIsLoading(false);
          setIsSyncing(false);
        });
    };

    // Initial fetch on mount
    syncBillsFromCloud();

    let pollTimer: ReturnType<typeof setTimeout> | null = null;
    const hasCloud = Boolean(getSupabaseClient());
    const scheduleNext = () => {
      if (!hasCloud) return;
      pollTimer = setTimeout(() => {
        if (typeof document === 'undefined' || document.visibilityState === 'visible') {
          syncBillsFromCloud();
        }
        scheduleNext();
      }, getAdaptivePollMs());
    };
    scheduleNext();

    const handleVisibility = () => {
      if (hasCloud && document.visibilityState === 'visible') syncBillsFromCloud();
    };
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibility);
    }

    // Listen to live bill settlements and deletions (Staff POS settlements streaming to Admin)
    const unsubBill = dbService.onBillChange((bill, action) => {
      if (action === 'DELETE') {
        if (bill.id === '__ALL__') {
          setBills([]);
          clearBillsStorage();
          saveToStorage('bills', []);
        } else {
          setBills((prev) => {
            const next = prev.filter((b) => b.id !== bill.id);
            saveToStorage('bills', next);
            return next;
          });
        }
      } else {
        setBills((prev) => {
          const idx = prev.findIndex((b) => b.id === bill.id);
          let next: Bill[];
          if (idx > -1) {
            next = [...prev];
            next[idx] = bill;
          } else {
            next = [bill, ...prev];
          }
          const reconciled = reconcileBillsWithBookings(next);
          saveToStorage('bills', reconciled);
          return reconciled;
        });
      }
    });

    return () => {
      if (pollTimer) clearTimeout(pollTimer);
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', handleVisibility);
      unsubBill();
    };
  }, [currentUser?.id]);

  useEffect(() => {
    saveToStorage('bills', bills);
  }, [bills]);

  /**
   * Previews current live table charges and attached cafe orders before committing
   */
  const getPendingFolioForTable = (tableId: string) => {
    const table = tables.find((t) => t.id === tableId);
    const session = activeSessionsMap[tableId];
    if (!table || !session) return null;

    const elapsedSeconds = calculateElapsedSeconds(session);
    const billingMode: 'exact_seconds' | 'per_minute' =
      session.billingMode ?? (isExactSecondsBranch(activeBranchId) ? 'exact_seconds' : 'per_minute');
    const preservePaise = billingMode === 'exact_seconds';
    const { billedMinutes, billedHours, ratePerMinute, amount: baseTableCharge } = calculateSessionCharge(
      elapsedSeconds,
      session.ratePerHour,
      preservePaise ? 0 : table.minMinutes,
      session.ratePerMinute,
      billingMode
    );
    const { extraPlayers, extraPlayerFee } = calculateExtraPlayerCharge(session.playersCount);
    const { overtimeMinutes, overtimeCharge } = calculateOvertimeBreakdown(
      billedMinutes,
      session.plannedDurationMinutes,
      session.ratePerHour,
      session.ratePerMinute,
      billingMode
    );
    const tableCharge = preservePaise
      ? (Math.round(baseTableCharge * 100) + Math.round(extraPlayerFee * 100)) / 100
      : baseTableCharge + extraPlayerFee;

    // Collect only active, unbilled cafe orders explicitly linked to this live session
    const linkedOrders = orders.filter(
      (o) =>
        !o.isBilled &&
        !o.isDeleted &&
        o.status !== 'cancelled' &&
        Boolean(session.linkedCafeOrderIds && session.linkedCafeOrderIds.includes(o.id))
    );
    const cafeCharge = linkedOrders.reduce((sum, o) => sum + o.subtotal, 0);

    const cafeItems = linkedOrders.flatMap((o) =>
      o.items.map((i) => ({
        name: i.name,
        quantity: i.quantity,
        price: i.price,
      }))
    );

    // Membership tier discount check
    let tierDiscountAmount = 0;
    if (session.customerId) {
      const customer = customers.find((c) => c.id === session.customerId);
      if (customer && customer.tier) {
        const benefit = MEMBERSHIP_BENEFITS[customer.tier];
        if (benefit) {
          const tableDisc = (tableCharge * benefit.tableDiscountPercent) / 100;
          const cafeDisc = (cafeCharge * benefit.cafeDiscountPercent) / 100;
          tierDiscountAmount = preservePaise
            ? Math.round((tableDisc + cafeDisc) * 100) / 100
            : Math.round(tableDisc + cafeDisc);
        }
      }
    }

    const taxPercent = getReceiptConfig().taxPercent || 0;
    const totals = computeAuthoritativeBillTotals({
      tableCharge,
      cafeItems: cafeItems.map((i) => ({ price: i.price, quantity: i.quantity })),
      discountAmount: tierDiscountAmount,
      taxPercent,
      preservePaise,
    });

    return {
      tableCharge: totals.tableCharge,
      baseTableCharge,
      extraPlayers,
      extraPlayerFee,
      overtimeMinutes,
      overtimeCharge,
      billedMinutes,
      billedHours,
      ratePerMinute,
      elapsedSeconds,
      billingMode,
      cafeCharge: totals.cafeCharge,
      cafeItems,
      subtotal: totals.subtotal,
      tierDiscountAmount,
      suggestedGst: totals.taxGstAmount,
      estimatedTotal: totals.finalTotal,
    };
  };

  const buildSettledTableBill = (options: SettleSessionOptions) => {
    const table = tables.find((t) => t.id === options.tableId);
    const session = activeSessionsMap[options.tableId];
    if (!table || !session) return null;

    // Duplicate invoice guard: never generate a second live bill for the same session
    const existingForSession = billsRef.current.find(
      (b) => !b.isDeleted && b.status !== 'voided' && b.sessionId === session.id
    );
    if (existingForSession) {
      return { error: `Invoice #${existingForSession.invoiceNumber} already exists for this session.` as const };
    }

    const folio = getPendingFolioForTable(options.tableId);
    if (!folio) return null;

    const effectiveTableCharge =
      options.tableChargeOverride !== undefined ? options.tableChargeOverride : folio.tableCharge;

    const cafeItemsToBill =
      options.customItems !== undefined
        ? options.customItems
        : folio.cafeItems;

    const totalDiscount = (options.customDiscountAmount || 0) + folio.tierDiscountAmount;
    const effectiveTaxPercent = options.taxPercent ?? (getReceiptConfig().taxPercent || 0);
    const preservePaise = folio.billingMode === 'exact_seconds';
    const roundMoney = (v: number) =>
      preservePaise ? Math.round(v * 100) / 100 : Math.round(v);
    const authTotals = computeAuthoritativeBillTotals({
      tableCharge: effectiveTableCharge,
      cafeItems: cafeItemsToBill,
      discountAmount: totalDiscount,
      taxPercent: effectiveTaxPercent,
      paidAmount: options.paidAmount,
      preservePaise,
    });

    const effectiveFinalTotal =
      options.finalTotalOverride !== undefined
        ? Math.max(0, roundMoney(options.finalTotalOverride))
        : authTotals.finalTotal;
    const effectivePaidAmount =
      options.paidAmount !== undefined
        ? Math.max(0, Math.min(effectiveFinalTotal, roundMoney(options.paidAmount)))
        : effectiveFinalTotal;
    const effectiveBalanceDue = preservePaise
      ? Math.max(0, Math.round(effectiveFinalTotal * 100) - Math.round(effectivePaidAmount * 100)) / 100
      : Math.max(0, effectiveFinalTotal - effectivePaidAmount);
    const effectiveStatus: Bill['status'] =
      effectiveBalanceDue === 0 ? 'settled' : effectivePaidAmount > 0 ? 'partial' : 'pending';

    // Validate split payment when amount is being collected now
    if (options.paymentMethod === 'split' && effectivePaidAmount > 0) {
      const shares = options.splitShares || [];
      const hasNegative = shares.some((s) => !Number.isFinite(s.amount) || s.amount < 0);
      const splitSum = shares.reduce((sum, s) => sum + (Number(s.amount) || 0), 0);
      const splitMatches = preservePaise
        ? Math.round(splitSum * 100) === Math.round(effectivePaidAmount * 100)
        : Math.round(splitSum) === effectivePaidAmount;
      if (hasNegative || !splitMatches) {
        return {
          error: `Split amounts (₹${preservePaise ? splitSum.toFixed(2) : Math.round(splitSum)}) must equal amount paid now (₹${preservePaise ? effectivePaidAmount.toFixed(2) : effectivePaidAmount}).`,
        };
      }
    }

    const sessionEndTime = session.endTime || session.pausedAt || new Date().toISOString();
    const operatingDate = getOperatingDateString(sessionEndTime, activeBranchId);
    const invoiceNumber = computeNextInvoiceNumber(billsRef.current, new Date().getFullYear());
    const newBillId = generateEntityId('bill');

    const effectiveRatePerMinute =
      session.ratePerMinute ?? folio.ratePerMinute ?? Number((session.ratePerHour / 60).toFixed(2));

    // Line items
    const baseLineCharge =
      options.tableChargeOverride !== undefined ? effectiveTableCharge : folio.baseTableCharge;
    const durationLabel = preservePaise
      ? formatDurationHMS(folio.elapsedSeconds)
      : `${folio.billedMinutes} mins`;
    const rateSubtitle = preservePaise
      ? `Time: ${formatTimeOnly(session.startTime)} – ${formatTimeOnly(sessionEndTime)} (${durationLabel} exact @ ₹${session.ratePerHour}/hr · 0s grace)`
      : `Time: ${formatTimeOnly(session.startTime)} – ${formatTimeOnly(sessionEndTime)} (${folio.billedMinutes}m @ ₹${effectiveRatePerMinute.toFixed(2)}/min · ₹${session.ratePerHour}/hr${folio.overtimeMinutes > 0 ? ` · +${folio.overtimeMinutes}m OT` : ''})`;
    const lineItems: BillLineItem[] = [
      {
        id: generateEntityId('li_tbl'),
        type: 'table_time',
        title: `${table.name} (${durationLabel})`,
        subtitle: rateSubtitle,
        quantity: 1,
        unitPrice: baseLineCharge,
        totalPrice: baseLineCharge,
      },
      ...(options.tableChargeOverride === undefined && folio.extraPlayers > 0
        ? [
            {
              id: generateEntityId('li_ep'),
              type: 'surcharge' as const,
              title: `Extra Players (${folio.extraPlayers} above 4)`,
              subtitle: `${session.playersCount} total players · ₹30 per extra player`,
              quantity: folio.extraPlayers,
              unitPrice: 30,
              totalPrice: folio.extraPlayerFee,
            },
          ]
        : []),
      ...cafeItemsToBill.map((item) => ({
        id: generateEntityId('li_cafe'),
        type: 'cafe_item' as const,
        title: item.name,
        quantity: item.quantity,
        unitPrice: item.price,
        totalPrice: item.price * item.quantity,
      })),
    ];

    const cleanedUpiRef = options.upiReference?.trim();
    const noteParts: string[] = [];
    if (options.notes?.trim()) noteParts.push(options.notes.trim());
    if (cleanedUpiRef && options.paymentMethod === 'upi' && effectivePaidAmount > 0) {
      noteParts.push(`UPI Ref: ${cleanedUpiRef}`);
    }

    const normalizedSplitShares =
      options.paymentMethod === 'split' && options.splitShares
        ? options.splitShares.map((s) =>
            s.method === 'upi' && cleanedUpiRef && !s.referenceNotes
              ? { ...s, referenceNotes: `UPI Ref: ${cleanedUpiRef}` }
              : s
          )
        : options.splitShares;

    const finalCustomerName =
      (options.customerName && options.customerName.trim()) ||
      session.primaryCustomerName ||
      'Walk-in Guest';
    const finalCustomerPhone =
      options.customerPhone !== undefined
        ? options.customerPhone.trim() || undefined
        : session.primaryCustomerPhone;

    const settledBill: Bill = {
      id: newBillId,
      invoiceNumber,
      branchId: activeBranchId,
      sessionId: session.id,
      tableId: table.id,
      tableName: table.name,
      sessionStartTime: session.startTime,
      sessionEndTime: sessionEndTime,
      billingMode: folio.billingMode,
      elapsedSecondsBilled: folio.elapsedSeconds,
      tableRatePerHour: session.ratePerHour,
      operatingDate,
      customerId: session.customerId,
      customerName: finalCustomerName,
      customerPhone: finalCustomerPhone,
      items: lineItems,
      tableCharge: authTotals.tableCharge,
      cafeCharge: authTotals.cafeCharge,
      subtotal: authTotals.subtotal,
      discountAmount: authTotals.discountAmount,
      discountReason: options.discountReason || (folio.tierDiscountAmount > 0 ? 'Member Tier Privilege' : undefined),
      taxGstAmount: authTotals.taxGstAmount,
      finalTotal: effectiveFinalTotal,
      status: effectiveStatus,
      paymentMethod: options.paymentMethod,
      paidAmount: effectivePaidAmount,
      balanceDue: effectiveBalanceDue,
      splitDetails: normalizedSplitShares,
      createdAt: session.startTime,
      settledAt: effectiveStatus === 'settled' ? new Date().toISOString() : undefined,
      settledByStaff: options.cashierName || 'Floor Manager',
      notes: noteParts.length > 0 ? noteParts.join(' · ') : undefined,
      auditLog: options.editAuditEntry ? [options.editAuditEntry] : undefined,
    };

    const linkedOrders = orders.filter(
      (o) =>
        !o.isBilled &&
        !o.isDeleted &&
        o.status !== 'cancelled' &&
        Boolean(session.linkedCafeOrderIds && session.linkedCafeOrderIds.includes(o.id))
    );

    return {
      bill: settledBill,
      session,
      table,
      linkedOrders,
      effectivePaidAmount,
      effectiveFinalTotal,
      finalCustomerPhone,
      invoiceNumber,
    };
  };

  const commitSettledTableSideEffects = (
    built: NonNullable<ReturnType<typeof buildSettledTableBill>> & { bill: Bill },
    options: SettleSessionOptions
  ) => {
    const { bill: settledBill, session, linkedOrders, effectivePaidAmount, effectiveFinalTotal, finalCustomerPhone, invoiceNumber } = built;

    // Handle wallet deduction using effectivePaidAmount (only when charging wallet > 0)
    if (options.paymentMethod === 'wallet' && session.customerId && effectivePaidAmount > 0) {
      const ok = deductWallet(session.customerId, effectivePaidAmount, invoiceNumber);
      if (!ok) {
        return false;
      }
    }

    // Update customer stats using effectiveFinalTotal
    if (session.customerId) {
      const cust = customersRef.current.find((c) => c.id === session.customerId);
      if (cust) {
        updateCustomer(cust.id, {
          totalVisits: cust.totalVisits + 1,
          totalSpent: cust.totalSpent + effectiveFinalTotal,
          lastVisit: getLocalDateString(),
          phone: finalCustomerPhone || cust.phone,
        });
      }
    }

    if (linkedOrders.length > 0) {
      markOrdersBilled(
        linkedOrders.map((o) => o.id),
        settledBill.id
      );
    }

    // Reconcile stock ONLY for extra items added directly during settlement (never double-deduct linked orders)
    if (options.customItems && options.customItems.length > 0) {
      const alreadyDeductedQty = new Map<string, number>();
      for (const ord of linkedOrders) {
        if (ord.stockDeducted) {
          for (const it of ord.items) {
            const k = it.name.toLowerCase().trim();
            alreadyDeductedQty.set(k, (alreadyDeductedQty.get(k) || 0) + it.quantity);
          }
        }
      }
      const unbilledExtras: { menuItemId?: string; name: string; quantity: number }[] = [];
      for (const ci of options.customItems) {
        const k = ci.name.toLowerCase().trim();
        const covered = alreadyDeductedQty.get(k) || 0;
        if (ci.quantity > covered) {
          unbilledExtras.push({ menuItemId: ci.menuItemId, name: ci.name, quantity: ci.quantity - covered });
          alreadyDeductedQty.set(k, ci.quantity);
        }
      }
      if (unbilledExtras.length > 0) {
        deductStockForItems(unbilledExtras, {
          billId: settledBill.id,
          referenceNumber: invoiceNumber,
          reason: `Added on Table Bill ${invoiceNumber}`,
        });
      }
    }

    // Release table & complete session AFTER commit confirmation
    endSession(options.tableId);

    // Save bill in state & ref immediately
    billsRef.current = [settledBill, ...billsRef.current];
    setBills((prev) => [settledBill, ...prev]);
    setActiveBillModal(settledBill);
    return true;
  };

  const settleTableBill = (options: SettleSessionOptions): Bill | null => {
    const session = activeSessionsMap[options.tableId];
    if (!session) return null;
    if (inFlightSettlementsRef.current.has(session.id)) return null;
    inFlightSettlementsRef.current.add(session.id);
    try {
      const built = buildSettledTableBill(options);
      if (!built || 'error' in built) return null;

      const committed = commitSettledTableSideEffects(built, options);
      if (!committed) {
        alert('Insufficient wallet credit. Please select alternate payment method or top up.');
        return null;
      }

      dbService.syncBill(built.bill);
      return built.bill;
    } finally {
      setTimeout(() => inFlightSettlementsRef.current.delete(session.id), 1500);
    }
  };

  const settleTableBillSafe = async (
    options: SettleSessionOptions
  ): Promise<{ bill: Bill | null; error?: string }> => {
    const session = activeSessionsMap[options.tableId];
    if (!session) {
      return { bill: null, error: 'No active session found for this table.' };
    }
    if (inFlightSettlementsRef.current.has(session.id)) {
      return { bill: null, error: 'Settlement is already in progress for this session.' };
    }
    inFlightSettlementsRef.current.add(session.id);
    try {
      const built = buildSettledTableBill(options);
      if (!built) return { bill: null, error: 'Unable to calculate folio for this table.' };
      if ('error' in built) return { bill: null, error: built.error };

      // Check wallet balance before calling backend
      if (options.paymentMethod === 'wallet' && built.session.customerId && built.effectivePaidAmount > 0) {
        const cust = customersRef.current.find((c) => c.id === built.session.customerId);
        if (!cust || cust.walletBalance < built.effectivePaidAmount) {
          return { bill: null, error: 'Insufficient member wallet credit. Please select another payment method.' };
        }
      }

      // Persist invoice to backend FIRST — do NOT release the table or enqueue a ghost invoice if backend rejects
      const syncRes = await dbService.syncBillWithStatus(built.bill, { skipOfflineQueue: true });
      if (!syncRes.success) {
        return {
          bill: null,
          error: syncRes.error
            ? `Backend could not confirm invoice save (${syncRes.error}). Table was kept occupied.`
            : 'Backend could not confirm invoice save. Table was kept occupied.',
        };
      }

      const committed = commitSettledTableSideEffects(built, options);
      if (!committed) {
        return { bill: null, error: 'Insufficient wallet credit. Please select alternate payment method.' };
      }

      return { bill: built.bill };
    } finally {
      setTimeout(() => inFlightSettlementsRef.current.delete(session.id), 1500);
    }
  };

  const updateBillDetails = async (
    billId: string,
    updates: { customerName?: string; customerPhone?: string; notes?: string }
  ) => {
    const existing = bills.find((b) => b.id === billId);
    if (!existing) return;

    const updatedBill: Bill = {
      ...existing,
      customerName: updates.customerName !== undefined ? updates.customerName.trim() : existing.customerName,
      customerPhone: updates.customerPhone !== undefined ? (updates.customerPhone.trim() || undefined) : existing.customerPhone,
      notes: updates.notes !== undefined ? (updates.notes.trim() || undefined) : existing.notes,
      updatedAt: new Date().toISOString(),
    };

    setBills((prev) => {
      const next = prev.map((b) => (b.id === billId ? updatedBill : b));
      saveToStorage('bills', next);
      return next;
    });
    setActiveBillModal((prev) => (prev && prev.id === billId ? updatedBill : prev));
    await dbService.syncBill(updatedBill);
  };

  const updateBill = async (
    billId: string,
    updates: UpdateBillInput,
    options?: { changedBy?: string; reason?: string; adminPin?: string }
  ): Promise<{ success: boolean; bill?: Bill; queuedOffline?: boolean; error?: string }> => {
    if (!isAdmin && !(await verifyAdminPin(options?.adminPin || ''))) {
      return { success: false, error: 'Admin authorization PIN is required to edit a settled invoice.' };
    }
    const targetBill = bills.find((b) => b.id === billId);
    if (!targetBill) {
      return { success: false, error: 'Saved bill not found in ledger.' };
    }

    const trimmedName = updates.customerName.trim();
    if (!trimmedName) {
      return { success: false, error: 'Customer name is required.' };
    }

    if (!updates.createdAt || Number.isNaN(new Date(updates.createdAt).getTime())) {
      return { success: false, error: 'Please enter a valid invoice date and time.' };
    }

    if (!Array.isArray(updates.items) || updates.items.length === 0) {
      return { success: false, error: 'Add at least one line item to the invoice.' };
    }

    for (const item of updates.items) {
      if (!item.title.trim()) {
        return { success: false, error: 'Every line item must have a name or description.' };
      }
      if (!Number.isFinite(item.quantity) || item.quantity <= 0) {
        return { success: false, error: `Quantity must be greater than 0 for "${item.title.trim()}".` };
      }
      if (!Number.isFinite(item.unitPrice) || item.unitPrice < 0) {
        return { success: false, error: `Price cannot be negative for "${item.title.trim()}".` };
      }
    }

    if (!Number.isFinite(updates.discountAmount) || updates.discountAmount < 0) {
      return { success: false, error: 'Discount cannot be negative.' };
    }
    if (!Number.isFinite(updates.taxGstAmount) || updates.taxGstAmount < 0) {
      return { success: false, error: 'Tax / GST amount cannot be negative.' };
    }
    if (!Number.isFinite(updates.finalTotal) || updates.finalTotal < 0) {
      return { success: false, error: 'Grand total cannot be negative.' };
    }

    if (updates.paymentMethod === 'split') {
      const shares = updates.splitDetails || [];
      if (shares.length === 0) {
        return { success: false, error: 'Add at least one split payment entry.' };
      }
      const hasInvalidShare = shares.some((s) => !Number.isFinite(s.amount) || s.amount < 0);
      if (hasInvalidShare) {
        return { success: false, error: 'Split payment amounts cannot be negative.' };
      }
      const splitSum = shares.reduce((acc, s) => acc + (Number(s.amount) || 0), 0);
      if (Math.abs(splitSum - updates.finalTotal) > 0.5) {
        return {
          success: false,
          error: `Split amounts (₹${splitSum.toFixed(2)}) must equal Grand Total (₹${updates.finalTotal.toFixed(2)}).`,
        };
      }
    }

    const normalizedItems: BillLineItem[] = updates.items.map((item) => {
      const qty = Math.round(item.quantity * 100) / 100;
      const price = Math.round(item.unitPrice * 100) / 100;
      return {
        id: item.id || generateEntityId('li_edit'),
        type: item.type,
        title: item.title.trim(),
        subtitle: item.subtitle?.trim() || undefined,
        quantity: qty,
        unitPrice: price,
        totalPrice: Math.round(qty * price * 100) / 100,
      };
    });

    const nowIso = new Date().toISOString();
    const auditEntry: BillAuditEntry = {
      id: generateEntityId('audit'),
      action: 'full_edit',
      originalAmount: targetBill.finalTotal,
      newAmount: Math.round(updates.finalTotal * 100) / 100,
      changedBy: options?.changedBy?.trim() || updates.settledByStaff.trim() || 'Manager',
      timestamp: nowIso,
      reason: options?.reason?.trim() || 'Invoice updated',
    };

    const updatedBill: Bill = {
      ...targetBill,
      customerName: trimmedName,
      customerPhone: updates.customerPhone?.trim() || undefined,
      tableName: updates.tableName?.trim() || undefined,
      settledByStaff: updates.settledByStaff.trim() || targetBill.settledByStaff,
      createdAt: updates.createdAt,
      settledAt: updates.settledAt || (updates.status === 'settled' ? updates.createdAt : targetBill.settledAt),
      updatedAt: nowIso,
      items: normalizedItems,
      tableCharge: Math.round(updates.tableCharge * 100) / 100,
      cafeCharge: Math.round(updates.cafeCharge * 100) / 100,
      subtotal: Math.round(updates.subtotal * 100) / 100,
      discountAmount: Math.round(updates.discountAmount * 100) / 100,
      discountReason: updates.discountReason?.trim() || undefined,
      taxGstAmount: Math.round(updates.taxGstAmount * 100) / 100,
      finalTotal: Math.round(updates.finalTotal * 100) / 100,
      paymentMethod: updates.paymentMethod,
      splitDetails: updates.paymentMethod === 'split' ? updates.splitDetails : undefined,
      paidAmount: updates.paidAmount,
      balanceDue: updates.balanceDue,
      status: updates.status,
      notes: updates.notes?.trim() || undefined,
      auditLog: [auditEntry, ...(targetBill.auditLog || [])],
    };

    setBills((prev) => {
      const next = prev.map((b) => (b.id === billId ? updatedBill : b));
      saveToStorage('bills', next);
      return next;
    });
    setActiveBillModal((prev) => (prev && prev.id === billId ? updatedBill : prev));

    const syncResult = await dbService.syncBillWithStatus(updatedBill);
    return {
      success: true,
      bill: updatedBill,
      queuedOffline: syncResult.queuedOffline,
      error: syncResult.error,
    };
  };

  /**
   * Settles standalone snacks & drinks cafe order for separate customers
   */
  const settleStandaloneCafeBill = (options: SettleCafeBillOptions): Bill | null => {
    if (!options.items || options.items.length === 0) return null;

    if (options.orderId) {
      if (inFlightOrderIdsRef.current.has(options.orderId)) return null;
      const existingOrd = orders.find((o) => o.id === options.orderId);
      if (existingOrd?.isBilled) return null;
      inFlightOrderIdsRef.current.add(options.orderId);
    }

    try {
      const invoiceNumber = computeNextInvoiceNumber(billsRef.current, new Date().getFullYear());
      const newBillId = generateEntityId('bill_cafe');
      const taxPercent = options.taxPercent ?? (getReceiptConfig().taxPercent || 0);
      const authTotals = computeAuthoritativeBillTotals({
        tableCharge: 0,
        cafeItems: options.items,
        discountAmount: options.discountAmount || 0,
        taxPercent,
        paidAmount: options.paidAmount,
      });

      if (options.paymentMethod === 'split' && authTotals.paidAmount > 0) {
        const shares = options.splitShares || [];
        const hasNegative = shares.some((s) => !Number.isFinite(s.amount) || s.amount < 0);
        const splitSum = shares.reduce((sum, s) => sum + (Number(s.amount) || 0), 0);
        if (hasNegative || Math.round(splitSum) !== authTotals.paidAmount) {
          return null;
        }
      }

      const finalTotal = authTotals.finalTotal;
      const subtotal = authTotals.subtotal;
      const discount = authTotals.discountAmount;

      const lineItems: BillLineItem[] = options.items.map((item) => ({
        id: generateEntityId('li_cafe'),
        type: 'cafe_item' as const,
        title: item.name,
        subtitle: item.notes ? `Note: ${item.notes}` : undefined,
        quantity: item.quantity,
        unitPrice: item.price,
        totalPrice: item.price * item.quantity,
      }));

      const finalCustomerName =
        (options.customerName && options.customerName.trim()) || 'Walk-in Guest';
      const finalCustomerPhone = options.customerPhone
        ? options.customerPhone.trim() || undefined
        : undefined;

      // Customer CRM management
      let customerId = options.customerId;
      if (finalCustomerPhone) {
        const cleanPhone = finalCustomerPhone.replace(/[\s-]/g, '');
        let matchedCust = customerId ? customers.find((c) => c.id === customerId) : undefined;
        if (!matchedCust) {
          matchedCust = customers.find(
            (c) => c.phone && c.phone.replace(/[\s-]/g, '') === cleanPhone
          );
        }
        if (matchedCust) {
          customerId = matchedCust.id;
          updateCustomer(matchedCust.id, {
            totalVisits: (matchedCust.totalVisits || 1) + 1,
            totalSpent: (matchedCust.totalSpent || 0) + finalTotal,
            lastVisit: getLocalDateString(),
          });
        } else {
          const newCust = addCustomer({
            name: finalCustomerName,
            phone: finalCustomerPhone,
            notes: 'Customer created from snacks & drinks order',
          });
          customerId = newCust.id;
          updateCustomer(newCust.id, {
            totalSpent: finalTotal,
            lastVisit: getLocalDateString(),
          });
        }
      }

      // Wallet deduction if customer pays with wallet
      if (options.paymentMethod === 'wallet' && customerId && authTotals.paidAmount > 0) {
        const ok = deductWallet(customerId, authTotals.paidAmount, invoiceNumber);
        if (!ok) {
          alert('Insufficient wallet credit. Please select alternate payment method or top up.');
          return null;
        }
      }

      const existingOrder = options.orderId ? orders.find((o) => o.id === options.orderId) : null;
      const cleanedUpiRef = options.upiReference?.trim();
      const noteParts: string[] = [];
      if (options.notes?.trim()) noteParts.push(options.notes.trim());
      if (cleanedUpiRef && options.paymentMethod === 'upi' && authTotals.paidAmount > 0) {
        noteParts.push(`UPI Ref: ${cleanedUpiRef}`);
      }
      const normalizedSplitShares =
        options.paymentMethod === 'split' && options.splitShares
          ? options.splitShares.map((s) =>
              s.method === 'upi' && cleanedUpiRef && !s.referenceNotes
                ? { ...s, referenceNotes: `UPI Ref: ${cleanedUpiRef}` }
                : s
            )
          : options.splitShares;

      const settledBill: Bill = {
        id: newBillId,
        invoiceNumber,
        tableName: options.destination === 'takeaway' ? 'Takeaway Counter' : 'Café Lounge / Counter',
        customerId,
        customerName: finalCustomerName,
        customerPhone: finalCustomerPhone,
        items: lineItems,
        tableCharge: 0,
        cafeCharge: subtotal,
        subtotal,
        discountAmount: discount,
        discountReason: options.discountReason || (discount > 0 ? 'Promo Discount' : undefined),
        taxGstAmount: authTotals.taxGstAmount,
        finalTotal,
        status: authTotals.status,
        paymentMethod: options.paymentMethod,
        paidAmount: authTotals.paidAmount,
        balanceDue: authTotals.balanceDue,
        splitDetails: normalizedSplitShares,
        createdAt: existingOrder ? existingOrder.createdAt : new Date().toISOString(),
        settledAt: authTotals.status === 'settled' ? new Date().toISOString() : undefined,
        settledByStaff: options.cashierName || 'Café Cashier',
        notes: noteParts.length > 0 ? noteParts.join(' · ') : undefined,
      };

      // If an existing orderId was passed, mark order as served and billed (deducts only if !stockDeducted)
      if (options.orderId) {
        markOrdersBilled([options.orderId], settledBill.id);
      } else {
        // Direct POS checkout without pre-submitted KOT order: deduct inventory once
        deductStockForItems(options.items, {
          billId: settledBill.id,
          referenceNumber: invoiceNumber,
          reason: `Direct POS Sale ${invoiceNumber}`,
        });
      }

      billsRef.current = [settledBill, ...billsRef.current];
      setBills((prev) => [settledBill, ...prev]);
      setActiveBillModal(settledBill);
      dbService.syncBill(settledBill);

      return settledBill;
    } finally {
      if (options.orderId) {
        setTimeout(() => inFlightOrderIdsRef.current.delete(options.orderId!), 1500);
      }
    }
  };

  /**
   * Records a follow-up payment on a pending or partial invoice (prevents overpayment & duplicate settlement)
   */
  const recordBillPayment = async (
    billId: string,
    input: RecordBillPaymentInput
  ): Promise<{ success: boolean; bill?: Bill; error?: string }> => {
    if (inFlightPaymentsRef.current.has(billId)) {
      return { success: false, error: 'A payment is already being recorded for this invoice.' };
    }
    const target = billsRef.current.find((b) => b.id === billId);
    if (!target || target.isDeleted) {
      return { success: false, error: 'Invoice not found.' };
    }
    if (target.status === 'voided') {
      return { success: false, error: 'Cannot collect payment on a voided invoice.' };
    }

    const prevPaid = target.paidAmount ?? (target.status === 'settled' ? target.finalTotal : 0);
    const currentDue = target.balanceDue ?? Math.max(0, target.finalTotal - prevPaid);
    if (target.status === 'settled' || currentDue <= 0) {
      return { success: false, error: 'This invoice is already fully paid.' };
    }

    const preservePaise =
      target.billingMode === 'exact_seconds' || isExactSecondsBranch(target.branchId ?? activeBranchId);
    const collectedAmount = preservePaise
      ? Math.round((Number(input.amount) || 0) * 100) / 100
      : Math.round(Number(input.amount) || 0);
    if (collectedAmount <= 0 || Math.round(collectedAmount * 100) > Math.round(currentDue * 100)) {
      return {
        success: false,
        error: `Payment amount must be between ₹${preservePaise ? '0.01' : '1'} and ₹${preservePaise ? currentDue.toFixed(2) : currentDue}.`,
      };
    }

    if (input.paymentMethod === 'split') {
      const shares = input.splitShares || [];
      const hasNegative = shares.some((s) => !Number.isFinite(s.amount) || s.amount < 0);
      const splitSum = shares.reduce((sum, s) => sum + (Number(s.amount) || 0), 0);
      const okSum = preservePaise
        ? Math.round(splitSum * 100) === Math.round(collectedAmount * 100)
        : Math.round(splitSum) === collectedAmount;
      if (hasNegative || !okSum) {
        return {
          success: false,
          error: `Split amounts (₹${preservePaise ? splitSum.toFixed(2) : Math.round(splitSum)}) must equal ₹${preservePaise ? collectedAmount.toFixed(2) : collectedAmount}.`,
        };
      }
    }

    inFlightPaymentsRef.current.add(billId);
    try {
      const nextPaid = preservePaise
        ? Math.min(Math.round(target.finalTotal * 100), Math.round(prevPaid * 100) + Math.round(collectedAmount * 100)) / 100
        : Math.min(target.finalTotal, prevPaid + collectedAmount);
      const nextBalance = preservePaise
        ? Math.max(0, Math.round(target.finalTotal * 100) - Math.round(nextPaid * 100)) / 100
        : Math.max(0, target.finalTotal - nextPaid);
      const nextStatus: Bill['status'] = nextBalance === 0 ? 'settled' : 'partial';
      const nowIso = new Date().toISOString();
      const cleanedUpiRef = input.upiReference?.trim();

      const noteSegments = [target.notes?.trim()].filter(Boolean) as string[];
      if (cleanedUpiRef) {
        noteSegments.push(`UPI Ref: ${cleanedUpiRef}`);
      }
      if (prevPaid > 0 && nextStatus === 'settled') {
        noteSegments.push(`Balance ₹${collectedAmount} via ${input.paymentMethod.toUpperCase()}`);
      }

      const nextSplitDetails: SplitPaymentShare[] | undefined =
        input.paymentMethod === 'split'
          ? [
              ...(target.splitDetails || []),
              ...(input.splitShares || []).map((s) =>
                s.method === 'upi' && cleanedUpiRef && !s.referenceNotes
                  ? { ...s, referenceNotes: `UPI Ref: ${cleanedUpiRef}` }
                  : s
              ),
            ]
          : target.splitDetails;

      const auditEntry: BillAuditEntry = {
        id: generateEntityId('audit_pay'),
        action: 'full_edit',
        originalAmount: prevPaid,
        newAmount: nextPaid,
        changedBy: input.staffName || currentUser?.name || 'Cashier',
        timestamp: nowIso,
        reason: `Payment collected: ₹${collectedAmount} via ${input.paymentMethod.toUpperCase()}${
          cleanedUpiRef ? ` (UPI Ref: ${cleanedUpiRef})` : ''
        }`,
      };

      const updatedBill: Bill = {
        ...target,
        paidAmount: nextPaid,
        balanceDue: nextBalance,
        status: nextStatus,
        paymentMethod:
          prevPaid === 0
            ? input.paymentMethod
            : target.paymentMethod === input.paymentMethod
            ? target.paymentMethod
            : 'split',
        splitDetails: nextSplitDetails,
        settledAt: nextStatus === 'settled' ? nowIso : target.settledAt,
        updatedAt: nowIso,
        notes: noteSegments.length > 0 ? noteSegments.join(' · ') : undefined,
        auditLog: [auditEntry, ...(target.auditLog || [])],
      };

      const syncRes = await dbService.syncBillWithStatus(updatedBill);
      if (!syncRes.success) {
        return {
          success: false,
          error: syncRes.error || 'Backend could not confirm payment record.',
        };
      }

      billsRef.current = billsRef.current.map((b) => (b.id === billId ? updatedBill : b));
      setBills((prev) => {
        const next = prev.map((b) => (b.id === billId ? updatedBill : b));
        saveToStorage('bills', next);
        return next;
      });
      setActiveBillModal((prev) => (prev && prev.id === billId ? updatedBill : prev));

      return { success: true, bill: updatedBill };
    } finally {
      setTimeout(() => inFlightPaymentsRef.current.delete(billId), 1000);
    }
  };

  /**
   * Settles standalone counter cafe order immediately
   */
  const settleQuickCafeBill = (orderId: string, paymentMethod: PaymentMethod): Bill | null => {
    const order = orders.find((o) => o.id === orderId);
    if (!order) return null;

    return settleStandaloneCafeBill({
      orderId,
      customerName: order.customerName,
      customerPhone: order.customerPhone,
      items: order.items,
      subtotal: order.subtotal,
      paymentMethod,
      destination: order.destination === 'takeaway' ? 'takeaway' : 'counter',
    });
  };

  /**
   * Records a manual / notebook backdated customer entry into the database & CRM
   */
  const addManualBill = (input: ManualBillInput): Bill => {
    const rawDate = input.date || getLocalDateString();
    const startTimeStr = input.startTime || '12:00';
    const endTimeStr = input.endTime || '13:00';

    let sessionStartTime: string;
    let sessionEndTime: string;
    try {
      sessionStartTime = new Date(`${rawDate}T${startTimeStr}:00`).toISOString();
    } catch {
      sessionStartTime = new Date().toISOString();
    }

    try {
      sessionEndTime = new Date(`${rawDate}T${endTimeStr}:00`).toISOString();
    } catch {
      sessionEndTime = sessionStartTime;
    }

    const year = new Date(rawDate).getFullYear() || new Date().getFullYear();
    const invoiceNumber = computeNextInvoiceNumber(bills, year, 'MAN');
    const newBillId = generateEntityId('bill_man');

    // Line items
    const lineItems: BillLineItem[] = [];

    if (input.tableCharge > 0 || input.entryType === 'table' || input.entryType === 'both') {
      const durationMins = input.durationMinutes || 60;
      const hrs = Number((durationMins / 60).toFixed(1));
      lineItems.push({
        id: generateEntityId('li_tbl'),
        type: 'table_time',
        title: `${input.tableName || 'Game Table'} (${hrs} hr${hrs > 1 ? 's' : ''})`,
        subtitle: `Notebook Record: ${startTimeStr} – ${endTimeStr} (${durationMins}m @ ₹${input.ratePerHour || 0}/hr)`,
        quantity: 1,
        unitPrice: input.tableCharge,
        totalPrice: input.tableCharge,
      });
    }

    if (input.cafeCharge > 0 || input.entryType === 'cafe' || input.entryType === 'both') {
      lineItems.push({
        id: generateEntityId('li_cafe'),
        type: 'cafe_item',
        title: 'Café & Snack Tab',
        subtitle: input.notes ? `Notebook Record: ${input.notes}` : 'Logged from paper notebook register',
        quantity: 1,
        unitPrice: input.cafeCharge,
        totalPrice: input.cafeCharge,
      });
    }

    if (lineItems.length === 0) {
      lineItems.push({
        id: generateEntityId('li_gen'),
        type: 'surcharge',
        title: 'Notebook Settlement Charge',
        subtitle: input.notes || 'Manual register backdated entry',
        quantity: 1,
        unitPrice: input.finalTotal,
        totalPrice: input.finalTotal,
      });
    }

    // Customer CRM management
    let customerId = input.customerId;
    if (input.shouldCreateOrUpdateCustomer !== false && input.customerName.trim()) {
      const cleanPhone = (input.customerPhone || '').trim();
      let matchedCust = customerId ? customers.find((c) => c.id === customerId) : undefined;
      if (!matchedCust && cleanPhone) {
        matchedCust = customers.find(
          (c) => c.phone.replace(/[\s-]/g, '') === cleanPhone.replace(/[\s-]/g, '')
        );
      }

      if (matchedCust) {
        customerId = matchedCust.id;
        updateCustomer(matchedCust.id, {
          totalVisits: (matchedCust.totalVisits || 1) + 1,
          totalSpent: (matchedCust.totalSpent || 0) + input.finalTotal,
          lastVisit: rawDate,
        });
      } else if (cleanPhone) {
        const newCust = addCustomer({
          name: input.customerName.trim(),
          phone: cleanPhone,
          notes: `Added from manual notebook backdated entry (${rawDate})`,
        });
        customerId = newCust.id;
        updateCustomer(newCust.id, {
          totalSpent: input.finalTotal,
          lastVisit: rawDate,
        });
      }
    }

    const manualBill: Bill = {
      id: newBillId,
      invoiceNumber,
      tableId: input.tableId,
      tableName: input.tableName || (input.entryType === 'cafe' ? 'Counter POS' : 'Table Session'),
      sessionStartTime,
      sessionEndTime,
      customerId,
      customerName: input.customerName.trim() || 'Walk-in Guest',
      customerPhone: input.customerPhone?.trim(),
      items: lineItems,
      tableCharge: input.tableCharge,
      cafeCharge: input.cafeCharge,
      subtotal: input.tableCharge + input.cafeCharge,
      discountAmount: input.discountAmount || 0,
      discountReason: input.discountReason || (input.notes ? `Notebook: ${input.notes}` : 'Manual Paper Register Entry'),
      taxGstAmount: 0,
      finalTotal: input.finalTotal,
      status: 'settled',
      paymentMethod: input.paymentMethod || 'cash',
      createdAt: sessionStartTime,
      settledAt: sessionEndTime,
      settledByStaff: input.cashierName || 'Staff Reconcile',
      isManualEntry: true,
      notes: input.notes,
    };

    setBills((prev) => {
      const next = [manualBill, ...prev];
      saveToStorage('bills', next);
      return next;
    });
    dbService.syncBill(manualBill);

    return manualBill;
  };

  const refreshBills = async () => {
    const remote = await dbService.fetchBills();
    if (remote !== null) {
      setBills(remote);
      saveToStorage('bills', remote);
    }
  };

  const deleteBill = async (billId: string) => {
    if (!isAdmin) return;
    setBills((prev) => {
      const next = prev.filter((b) => b.id !== billId);
      saveToStorage('bills', next);
      return next;
    });
    await dbService.deleteBillRemote(billId);
  };

  const editBillAmount = async (
    billId: string,
    newAmount: number,
    reason: string,
    adminPin: string,
    staffName: string
  ): Promise<{ success: boolean; error?: string }> => {
    if (!isAdmin && !(await verifyAdminPin(adminPin))) {
      return { success: false, error: 'Invalid Admin authorization PIN.' };
    }
    if (isNaN(newAmount) || newAmount < 0) {
      return { success: false, error: 'Amount must be a valid positive number' };
    }
    if (!reason.trim()) {
      return { success: false, error: 'Reason is required for bill adjustment' };
    }

    const targetBill = bills.find((b) => b.id === billId);
    if (!targetBill) {
      return { success: false, error: 'Invoice not found in register' };
    }

    const nowIso = new Date().toISOString();
    const auditEntry: BillAuditEntry = {
      id: generateEntityId('audit'),
      action: 'edit_amount',
      originalAmount: targetBill.finalTotal,
      newAmount,
      changedBy: staffName || 'Manager (Admin)',
      timestamp: nowIso,
      reason: reason.trim(),
    };

    const updatedBill: Bill = {
      ...targetBill,
      finalTotal: newAmount,
      updatedAt: nowIso,
      auditLog: [auditEntry, ...(targetBill.auditLog || [])],
    };

    setBills((prev) => {
      const next = prev.map((b) => (b.id === billId ? updatedBill : b));
      saveToStorage('bills', next);
      return next;
    });
    setActiveBillModal((prev) => (prev && prev.id === billId ? updatedBill : prev));

    await dbService.syncBill(updatedBill);
    return { success: true };
  };

  const softDeleteBill = async (
    billId: string,
    reason: string,
    adminPin: string,
    staffName: string
  ): Promise<{ success: boolean; error?: string }> => {
    if (!isAdmin && !(await verifyAdminPin(adminPin))) {
      return { success: false, error: 'Invalid Admin authorization PIN.' };
    }
    const targetBill = bills.find((b) => b.id === billId);
    if (!targetBill) {
      return { success: false, error: 'Invoice not found' };
    }

    const auditEntry: BillAuditEntry = {
      id: generateEntityId('audit'),
      action: 'soft_delete',
      originalAmount: targetBill.finalTotal,
      newAmount: 0,
      changedBy: staffName || 'Manager (Admin)',
      timestamp: new Date().toISOString(),
      reason: reason.trim() || 'Soft-deleted by Admin',
    };

    const updatedBill: Bill = {
      ...targetBill,
      isDeleted: true,
      deletedAt: new Date().toISOString(),
      deletedBy: staffName || 'Manager (Admin)',
      deleteReason: reason.trim(),
      auditLog: [auditEntry, ...(targetBill.auditLog || [])],
    };

    setBills((prev) => {
      const next = prev.map((b) => (b.id === billId ? updatedBill : b));
      saveToStorage('bills', next);
      return next;
    });

    await dbService.syncBill(updatedBill);
    return { success: true };
  };

  const clearAllBills = async () => {
    if (!isAdmin) return;
    setBills([]);
    clearBillsStorage();
    saveToStorage('bills', []);
    await dbService.clearAllBillsRemote();
  };

  return (
    <BillingContext.Provider
      value={{
        bills,
        settleTableBill,
        settleTableBillSafe,
        settleQuickCafeBill,
        settleStandaloneCafeBill,
        recordBillPayment,
        addManualBill,
        editBillAmount,
        softDeleteBill,
        deleteBill,
        clearAllBills,
        refreshBills,
        updateBillDetails,
        updateBill,
        getPendingFolioForTable,
        activeBillModal,
        setActiveBillModal,
        isLoading,
        isSyncing,
      }}
    >
      {children}
    </BillingContext.Provider>
  );
};

export const useBilling = (): BillingContextType => {
  const context = useContext(BillingContext);
  if (!context) {
    throw new Error('useBilling must be used within a BillingProvider');
  }
  return context;
};
