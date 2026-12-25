import React, { useState, useMemo, useRef, useEffect } from 'react';
import { useCafe } from '../../context/CafeContext';
import { useTables } from '../../context/TableContext';
import { useBilling } from '../../context/BillingContext';
import { useAuth } from '../../context/AuthContext';
import { isExactSecondsBranch } from '../../config/branches';
import { useToast } from '../../context/ToastContext';
import {
  formatINR,
  formatDurationHMS,
  formatTimeOnly,
  getBillDateString,
  getOperatingDateString,
} from '../../utils/formatters';
import { computeAuthoritativeBillTotals } from '../../utils/domainEngine';
import { getReceiptConfig } from '../../utils/receiptStorage';
import { getTableArea, getTableAreaLabel, groupTablesByArea } from '../../utils/tableArea';
import { TableAreaHeader } from '../../components/tables/TableAreaHeader';
import { PaymentMethod } from '../../types/billing.types';
import { CafeCategory } from '../../types/cafe.types';
import { SearchInput } from '../../components/ui/SearchInput';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { InvoiceReceipt } from '../billing/InvoiceReceipt';
import { KitchenOrdersView } from './KitchenOrdersView';
import { TransactionHistory } from '../billing/TransactionHistory';
import { CafeMenuStudio } from './CafeMenuStudio';
import {
  Plus,
  Minus,
  Trash2,
  Receipt,
  ChefHat,
  History,
  Coffee,
  Send,
  Clock,
  Banknote,
  QrCode,
  Split,
  CreditCard,
  Wallet,
  Snowflake,
  Wind,
  Phone,
  Users,
  AlertCircle,
  WalletCards,
  FileClock,
  TrendingUp,
  PlayCircle,
} from 'lucide-react';

interface CafePOSProps {
  initialSubTab?: 'pos' | 'kitchen' | 'history' | 'menu';
}

type PaymentModeTiming = 'full' | 'partial' | 'unpaid';
type HistoryStatusFilter = 'all' | 'pending' | 'partial' | 'settled';

const CATEGORY_TABS: { id: 'all' | CafeCategory; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'beverages', label: 'Beverages' },
  { id: 'coffee', label: 'Coffee' },
  { id: 'snacks', label: 'Snacks' },
  { id: 'sandwiches', label: 'Sandwiches' },
  { id: 'quick_bites', label: 'Quick Bites' },
];

export const CafePOS: React.FC<CafePOSProps> = ({ initialSubTab = 'pos' }) => {
  const {
    menu,
    cart,
    cartDestination,
    selectedTableId,
    cartCustomerName,
    cartCustomerPhone,
    addToCart,
    updateCartQuantity,
    removeFromCart,
    clearCart,
    setCartDestination,
    setSelectedTableId,
    setCartCustomerName,
    setCartCustomerPhone,
    submitCartOrder,
    activeKitchenOrders,
  } = useCafe();
  const { tables, activeSessionsMap, tickCounter } = useTables();
  const {
    bills,
    getPendingFolioForTable,
    settleTableBillSafe,
    settleStandaloneCafeBill,
    activeBillModal,
    setActiveBillModal,
  } = useBilling();
  const { isAdmin, currentUser, activeBranchId } = useAuth();
  const { success, warning, error: toastError } = useToast();

  const [subTab, setSubTab] = useState<'pos' | 'kitchen' | 'history' | 'menu'>(initialSubTab);
  const [historyFilter, setHistoryFilter] = useState<HistoryStatusFilter>('all');
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<'all' | CafeCategory>('all');
  const [discountAmount, setDiscountAmount] = useState<string>('0');
  const [discountReason, setDiscountReason] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [paymentTiming, setPaymentTiming] = useState<PaymentModeTiming>('full');
  const [partialPaidInput, setPartialPaidInput] = useState('');
  const [upiShare, setUpiShare] = useState('0');
  const [cashShare, setCashShare] = useState('0');
  const [upiRef, setUpiRef] = useState('');
  const [upiConfirmed, setUpiConfirmed] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submitLockRef = useRef(false);
  const billingPanelRef = useRef<HTMLDivElement | null>(null);
  const [isBillingPanelVisible, setIsBillingPanelVisible] = useState(false);

  const receiptConfig = getReceiptConfig();
  const taxPercent = receiptConfig.taxPercent || 0;

  // Keep subTab synced when parent route changes between Cafe POS and Billing & History
  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  // Track whether the stacked Billing & Checkout card is visible on mobile/tablet
  useEffect(() => {
    if (subTab !== 'pos') return;
    const node = billingPanelRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => setIsBillingPanelVisible(Boolean(entries[0]?.isIntersecting)),
      { threshold: 0.12 }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [subTab]);

  // Real-data Billing Dashboard KPIs
  const billingStats = useMemo(() => {
    const todayStr = getOperatingDateString(new Date(), activeBranchId);
    const liveBills = bills.filter((b) => !b.isDeleted && b.status !== 'voided');

    const pendingOrPartialBills = liveBills.filter((b) => {
      const paid = b.paidAmount ?? (b.status === 'settled' ? b.finalTotal : 0);
      const due = b.balanceDue ?? Math.max(0, b.finalTotal - paid);
      return (b.status === 'pending' || b.status === 'partial') && due > 0;
    });

    const unpaidAmountTotal = pendingOrPartialBills.reduce((sum, b) => {
      const paid = b.paidAmount ?? (b.status === 'settled' ? b.finalTotal : 0);
      return sum + Math.round((b.balanceDue ?? Math.max(0, b.finalTotal - paid)) * 100);
    }, 0) / 100;

    const todayCollectedRevenue = liveBills
      .filter((b) => getBillDateString(b, b.branchId ?? activeBranchId) === todayStr)
      .reduce((sum, b) => {
        const paid = b.paidAmount ?? (b.status === 'settled' ? b.finalTotal : 0);
        return sum + Math.round(Math.max(0, paid) * 100);
      }, 0) / 100;

    const activeTablesList = tables.filter((t) => Boolean(activeSessionsMap[t.id]));
    const activeRunningTotal = activeTablesList.reduce((sum, t) => {
      const f = getPendingFolioForTable(t.id);
      return sum + Math.round((f ? f.estimatedTotal : 0) * 100);
    }, 0) / 100;

    return {
      activeCount: activeTablesList.length,
      activeRunningTotal,
      pendingCount: pendingOrPartialBills.length,
      todayCollectedRevenue,
      unpaidAmountTotal,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bills, tables, activeSessionsMap, tickCounter, activeBranchId]);

  const activeTables = tables.filter((t) => Boolean(activeSessionsMap[t.id]));
  const selectedTable =
    cartDestination === 'table' && selectedTableId
      ? tables.find((t) => t.id === selectedTableId) || null
      : null;
  const selectedSession =
    selectedTable && activeSessionsMap[selectedTable.id] ? activeSessionsMap[selectedTable.id] : null;
  const selectedTableFolio =
    cartDestination === 'table' && selectedTableId ? getPendingFolioForTable(selectedTableId) : null;

  const filteredMenu = useMemo(() => {
    const q = search.toLowerCase().trim();
    return menu.filter((item) => {
      if (item.isArchived) return false;
      const catOk = selectedCategory === 'all' || item.category === selectedCategory;
      const searchOk = !q || item.name.toLowerCase().includes(q) || (item.sku && item.sku.toLowerCase().includes(q));
      return catOk && searchOk;
    });
  }, [menu, search, selectedCategory]);

  // Combine session charge + existing linked cafe items + new cart items when table is selected
  const combinedItems = useMemo(() => {
    const existing = selectedTableFolio ? selectedTableFolio.cafeItems : [];
    const merged = existing.map((i) => ({ ...i }));
    for (const c of cart) {
      const idx = merged.findIndex(
        (m) => m.name.toLowerCase() === c.name.toLowerCase() && m.price === c.price
      );
      if (idx > -1) {
        merged[idx] = { ...merged[idx], quantity: merged[idx].quantity + c.quantity };
      } else {
        merged.push({ name: c.name, quantity: c.quantity, price: c.price });
      }
    }
    return merged;
  }, [selectedTableFolio, cart]);

  const sessionBaseCharge = selectedTableFolio ? selectedTableFolio.baseTableCharge : 0;
  const extraPlayersCount = selectedTableFolio ? selectedTableFolio.extraPlayers : 0;
  const extraPlayerCharge = selectedTableFolio ? selectedTableFolio.extraPlayerFee : 0;
  const sessionCharge = selectedTableFolio ? selectedTableFolio.tableCharge : 0;
  const additionalItemsCharge = combinedItems.reduce((s, i) => s + i.price * i.quantity, 0);

  const manualDiscount = Math.max(0, Number(discountAmount) || 0);
  const tierDiscount = selectedTableFolio?.tierDiscountAmount || 0;
  const parsedDiscount = manualDiscount + tierDiscount;

  const preservePaise =
    selectedTableFolio?.billingMode === 'exact_seconds' || isExactSecondsBranch(activeBranchId);
  const roundAmt = (v: number) => (preservePaise ? Math.round(v * 100) / 100 : Math.round(v));

  const baseTotals = computeAuthoritativeBillTotals({
    tableCharge: sessionCharge,
    cafeItems: combinedItems,
    discountAmount: parsedDiscount,
    taxPercent,
    preservePaise,
  });

  const amountPaidNow =
    paymentTiming === 'unpaid'
      ? 0
      : paymentTiming === 'partial'
      ? Math.max(0, Math.min(baseTotals.finalTotal, roundAmt(Number(partialPaidInput) || 0)))
      : baseTotals.finalTotal;

  const totals = computeAuthoritativeBillTotals({
    tableCharge: sessionCharge,
    cafeItems: combinedItems,
    discountAmount: parsedDiscount,
    taxPercent,
    paidAmount: amountPaidNow,
    preservePaise,
  });

  const cashShareNum = roundAmt(Number(cashShare) || 0);
  const upiShareNum = roundAmt(Number(upiShare) || 0);
  const splitSumPaise = Math.round(cashShareNum * 100) + Math.round(upiShareNum * 100);
  const splitSum = splitSumPaise / 100;
  const needsSplitValidation =
    paymentMethod === 'split' && (totals.paidAmount > 0 || cashShareNum !== 0 || upiShareNum !== 0);
  const splitIsValid =
    !needsSplitValidation ||
    (cashShareNum >= 0 && upiShareNum >= 0 && splitSumPaise === Math.round(totals.paidAmount * 100));
  const needsUpiConfirm =
    totals.paidAmount > 0 &&
    ((paymentMethod === 'upi') || (paymentMethod === 'split' && upiShareNum > 0));

  const resetPaymentInputs = () => {
    setDiscountAmount('0');
    setDiscountReason('');
    setPaymentTiming('full');
    setPartialPaidInput('');
    setCashShare('0');
    setUpiShare('0');
    setUpiRef('');
    setUpiConfirmed(false);
    setCheckoutError(null);
  };

  const validateCartStock = (): string | null => {
    const qtyByMenuId = new Map<string, { name: string; qty: number }>();
    for (const c of cart) {
      const prev = qtyByMenuId.get(c.menuItemId);
      qtyByMenuId.set(c.menuItemId, { name: c.name, qty: (prev?.qty || 0) + c.quantity });
    }
    for (const [menuItemId, { name, qty }] of qtyByMenuId.entries()) {
      const liveItem = menu.find((m) => m.id === menuItemId);
      if (liveItem && liveItem.trackStock !== false) {
        const avail = Math.max(0, Number(liveItem.stockQuantity ?? 0));
        if (qty > avail) {
          return `Insufficient stock for ${name}. Available: ${avail}, in cart: ${qty}.`;
        }
      }
    }
    return null;
  };

  const handleAddToCart = (item: (typeof menu)[number]) => {
    const res = addToCart(item);
    if (!res.ok && res.error) {
      warning(res.error, 'Stock Limit');
    }
  };

  const handleUpdateCartQty = (cartItemId: string, nextQty: number) => {
    const res = updateCartQuantity(cartItemId, nextQty);
    if (!res.ok && res.error) {
      warning(res.error, 'Stock Limit');
    }
  };

  const handleSendToTableKitchen = () => {
    if (cart.length === 0) {
      warning('Add items to the order first.', 'Empty Order');
      return;
    }
    if (cartDestination === 'table' && !selectedTableId) {
      warning('Select an active table to attach this order.', 'Select Table');
      return;
    }
    const stockErr = validateCartStock();
    if (stockErr) {
      setCheckoutError(stockErr);
      warning(stockErr, 'Stock Limit');
      return;
    }
    const order = submitCartOrder();
    if (order) {
      success(`Order ${order.orderNumber} sent to Kitchen KOT.`, 'Order Placed');
    }
  };

  const handleGenerateBill = async () => {
    if (submitLockRef.current || isSubmitting) return;
    setCheckoutError(null);

    if (cartDestination === 'table') {
      if (!selectedTableId || !selectedTableFolio) {
        const msg = 'Select an active table session to generate a bill.';
        setCheckoutError(msg);
        warning(msg, 'No Active Session');
        return;
      }
    } else if (cart.length === 0) {
      const msg = 'Add at least one product to generate a bill.';
      setCheckoutError(msg);
      warning(msg, 'Empty Order');
      return;
    }

    if (cart.length > 0) {
      const stockErr = validateCartStock();
      if (stockErr) {
        setCheckoutError(stockErr);
        warning(stockErr, 'Insufficient Stock');
        return;
      }
    }

    if (paymentTiming === 'partial' && (totals.paidAmount <= 0 || totals.paidAmount >= totals.finalTotal)) {
      const minVal = preservePaise ? '₹0.01' : '₹1';
      const maxVal = preservePaise
        ? formatINR(Math.max(0, (Math.round(totals.finalTotal * 100) - 1) / 100), true)
        : formatINR(Math.max(0, totals.finalTotal - 1));
      const msg = `For partial payment, enter an amount between ${minVal} and ${maxVal}.`;
      setCheckoutError(msg);
      warning(msg, 'Invalid Partial Amount');
      return;
    }

    if (!splitIsValid) {
      const msg = `Split payment (${formatINR(splitSum)}) must equal amount paid now (${formatINR(totals.paidAmount)}).`;
      setCheckoutError(msg);
      warning(msg, 'Split Total Mismatch');
      return;
    }

    if (needsUpiConfirm && !upiConfirmed) {
      const msg = 'Confirm that the UPI payment has actually been received before finalizing.';
      setCheckoutError(msg);
      warning(msg, 'Confirm UPI Receipt');
      return;
    }

    const splitShares =
      paymentMethod === 'split' && totals.paidAmount > 0
        ? [
            { method: 'cash' as const, amount: cashShareNum },
            {
              method: 'upi' as const,
              amount: upiShareNum,
              referenceNotes: upiRef.trim() ? `UPI Ref: ${upiRef.trim()}` : undefined,
            },
          ]
        : undefined;

    submitLockRef.current = true;
    setIsSubmitting(true);

    try {
      if (cartDestination === 'table') {
        const res = await settleTableBillSafe({
          tableId: selectedTableId,
          paymentMethod,
          splitShares,
          customDiscountAmount: manualDiscount,
          discountReason: discountReason.trim() || undefined,
          taxPercent,
          paidAmount: paymentTiming === 'full' ? undefined : totals.paidAmount,
          upiReference: upiRef.trim() || undefined,
          customItems: combinedItems.map((i) => ({
            name: i.name,
            quantity: i.quantity,
            price: i.price,
          })),
          cashierName: currentUser?.name || 'Steward',
        });

        if (!res.bill) {
          const msg = res.error || 'Could not generate bill. Table was kept occupied.';
          setCheckoutError(msg);
          toastError(msg, 'Billing Blocked');
          return;
        }

        clearCart();
        setSelectedTableId('');
        resetPaymentInputs();
        success(
          `Invoice #${res.bill.invoiceNumber} created (${res.bill.status.toUpperCase()} · ${formatINR(res.bill.finalTotal, res.bill.billingMode === 'exact_seconds')}).`,
          res.bill.status === 'settled' ? 'Bill Settled' : 'Bill Generated'
        );
        return;
      }

      // Standalone Counter / Takeaway POS bill
      const bill = settleStandaloneCafeBill({
        customerName: cartCustomerName.trim() || 'Walk-in Guest',
        customerPhone: cartCustomerPhone.trim() || undefined,
        items: cart.map((c) => ({
          menuItemId: c.menuItemId,
          name: c.name,
          quantity: c.quantity,
          price: c.price,
          notes: c.notes,
        })),
        discountAmount: manualDiscount,
        discountReason: discountReason.trim() || undefined,
        taxPercent,
        paidAmount: paymentTiming === 'full' ? undefined : totals.paidAmount,
        paymentMethod,
        splitShares,
        upiReference: upiRef.trim() || undefined,
        destination: cartDestination === 'takeaway' ? 'takeaway' : 'counter',
        cashierName: currentUser?.name || 'Cashier',
      });

      if (!bill) {
        const msg = 'Could not generate counter bill. Please verify payment amounts.';
        setCheckoutError(msg);
        toastError(msg, 'Billing Error');
        return;
      }

      clearCart();
      resetPaymentInputs();
      success(
        `Invoice #${bill.invoiceNumber} created (${bill.status.toUpperCase()} · ${formatINR(bill.finalTotal)}).`,
        bill.status === 'settled' ? 'Bill Settled' : 'Bill Generated'
      );
    } finally {
      submitLockRef.current = false;
      setIsSubmitting(false);
    }
  };

  const openPendingHistory = () => {
    setHistoryFilter('pending');
    setSubTab('history');
  };

  return (
    <div className="space-y-5">
      {/* Phase 4 Billing Dashboard KPI Strip (Real Backend Data Only) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-[#FFFFFF] border border-[#E2F0F9] rounded-[12px] p-3.5 sm:p-4 flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[11px] font-medium text-[#567C8E] uppercase tracking-wider">
              Active Sessions
            </div>
            <div className="text-[22px] font-bold text-[#10243A] tabular-nums mt-0.5 leading-tight">
              {billingStats.activeCount}
            </div>
            <div className="text-[11px] text-[#0F7B4B] tabular-nums mt-0.5">
              Running: {formatINR(billingStats.activeRunningTotal)}
            </div>
          </div>
          <div className="w-9 h-9 rounded-[9px] bg-[#1769AA]/25 border border-[#16A765]/30 flex items-center justify-center shrink-0">
            <PlayCircle className="w-4 h-4 text-[#0F7B4B]" />
          </div>
        </div>

        <button
          type="button"
          onClick={openPendingHistory}
          className="text-left bg-[#FFFFFF] border border-[#E2F0F9] hover:border-[#1769AA]/50 rounded-[12px] p-3.5 sm:p-4 flex items-start justify-between gap-2 transition-colors"
        >
          <div className="min-w-0">
            <div className="text-[11px] font-medium text-[#567C8E] uppercase tracking-wider">
              Pending Bills
            </div>
            <div className="text-[22px] font-bold text-[#10243A] tabular-nums mt-0.5 leading-tight">
              {billingStats.pendingCount}
            </div>
            <div className="text-[11px] text-[#1769AA] mt-0.5">
              {billingStats.pendingCount > 0 ? 'Click to collect' : 'All settled'}
            </div>
          </div>
          <div className="w-9 h-9 rounded-[9px] bg-[#1769AA]/15 border border-[#1769AA]/35 flex items-center justify-center shrink-0">
            <FileClock className="w-4 h-4 text-[#1769AA]" />
          </div>
        </button>

        <div className="bg-[#FFFFFF] border border-[#E2F0F9] rounded-[12px] p-3.5 sm:p-4 flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[11px] font-medium text-[#567C8E] uppercase tracking-wider">
              Today&apos;s Collected
            </div>
            <div className="text-[22px] font-bold text-[#0F7B4B] tabular-nums mt-0.5 leading-tight font-mono">
              {formatINR(billingStats.todayCollectedRevenue)}
            </div>
            <div className="text-[11px] text-[#567C8E] mt-0.5">Actual payments received</div>
          </div>
          <div className="w-9 h-9 rounded-[9px] bg-[#1769AA]/25 border border-[#16A765]/30 flex items-center justify-center shrink-0">
            <TrendingUp className="w-4 h-4 text-[#0F7B4B]" />
          </div>
        </div>

        <button
          type="button"
          onClick={openPendingHistory}
          className="text-left bg-[#FFFFFF] border border-[#E2F0F9] hover:border-[#1769AA]/50 rounded-[12px] p-3.5 sm:p-4 flex items-start justify-between gap-2 transition-colors"
        >
          <div className="min-w-0">
            <div className="text-[11px] font-medium text-[#567C8E] uppercase tracking-wider">
              Unpaid Amounts
            </div>
            <div className="text-[22px] font-bold text-[#1769AA] tabular-nums mt-0.5 leading-tight font-mono">
              {formatINR(billingStats.unpaidAmountTotal)}
            </div>
            <div className="text-[11px] text-[#567C8E] mt-0.5">Pending &amp; partial dues</div>
          </div>
          <div className="w-9 h-9 rounded-[9px] bg-[#E5485D]/12 border border-[#E5485D]/30 flex items-center justify-center shrink-0">
            <WalletCards className="w-4 h-4 text-[#C53045]" />
          </div>
        </button>
      </div>

      {/* Sub-navigation bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap bg-[#FFFFFF] border border-[#E2F0F9] p-1 rounded-[10px] gap-1">
          <button
            type="button"
            onClick={() => setSubTab('pos')}
            className={`px-3.5 py-2 rounded-[8px] text-[13px] font-medium flex items-center gap-1.5 ${
              subTab === 'pos' ? 'bg-[#1769AA] text-[#FFFFFF] font-semibold' : 'text-[#567C8E] hover:text-[#10243A]'
            }`}
          >
            <Receipt className="w-4 h-4" /> POS Terminal
          </button>
          <button
            type="button"
            onClick={() => setSubTab('kitchen')}
            className={`px-3.5 py-2 rounded-[8px] text-[13px] font-medium flex items-center gap-1.5 ${
              subTab === 'kitchen' ? 'bg-[#1769AA] text-[#FFFFFF] font-semibold' : 'text-[#567C8E] hover:text-[#10243A]'
            }`}
          >
            <ChefHat className="w-4 h-4" /> Kitchen KOT
            {activeKitchenOrders.length > 0 && (
              <span className="px-1.5 py-0.5 rounded-full text-[11px] bg-[#1769AA] text-[#FFFFFF] font-bold">
                {activeKitchenOrders.length}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              setHistoryFilter('all');
              setSubTab('history');
            }}
            className={`px-3.5 py-2 rounded-[8px] text-[13px] font-medium flex items-center gap-1.5 ${
              subTab === 'history' ? 'bg-[#1769AA] text-[#FFFFFF] font-semibold' : 'text-[#567C8E] hover:text-[#10243A]'
            }`}
          >
            <History className="w-4 h-4" /> Bill History
            {billingStats.pendingCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full text-[11px] bg-[#1769AA] text-[#FFFFFF] font-bold">
                {billingStats.pendingCount}
              </span>
            )}
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() => setSubTab('menu')}
              className={`px-3.5 py-2 rounded-[8px] text-[13px] font-medium flex items-center gap-1.5 ${
                subTab === 'menu' ? 'bg-[#1769AA] text-[#FFFFFF] font-semibold' : 'text-[#567C8E] hover:text-[#10243A]'
              }`}
            >
              <Coffee className="w-4 h-4" /> Menu Setup
            </button>
          )}
        </div>
      </div>

      {subTab === 'kitchen' ? (
        <KitchenOrdersView />
      ) : subTab === 'history' ? (
        <TransactionHistory key={historyFilter} initialStatusFilter={historyFilter} />
      ) : subTab === 'menu' && isAdmin ? (
        <CafeMenuStudio />
      ) : (
        /* Phase 4 POS 2-Column Layout */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* LEFT SECTION: Active Sessions Strip, Search, Categories, Real Menu Product Cards */}
          <div className="lg:col-span-7 xl:col-span-8 space-y-4">
            {/* Active Table Sessions Quick-Bill Strip */}
            <div className="bg-[#FFFFFF] border border-[#E2F0F9] rounded-[14px] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-[#1769AA]" />
                  <h3 className="text-[13px] font-semibold text-[#10243A]">
                    Active Table Sessions ({activeTables.length})
                  </h3>
                </div>
                <span className="text-[11px] text-[#567C8E]">
                  {activeTables.length > 0
                    ? 'Click a session to load live billing'
                    : 'No occupied tables right now'}
                </span>
              </div>

              {activeTables.length > 0 && (
                <div className="space-y-3">
                  {groupTablesByArea(activeTables).map((section) => (
                    <div key={section.area} className="space-y-2">
                      <TableAreaHeader
                        area={section.area}
                        title={section.title}
                        count={section.items.length}
                        showAvailabilityBadge={false}
                        compact
                      />
                      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2.5">
                        {section.items.map((t) => {
                          const sess = activeSessionsMap[t.id];
                          const folio = getPendingFolioForTable(t.id);
                          const area = getTableArea(t);
                          const isSelected = cartDestination === 'table' && selectedTableId === t.id;
                          return (
                            <button
                              key={t.id}
                              type="button"
                              onClick={() => {
                                setCartDestination('table');
                                setSelectedTableId(t.id);
                                setCheckoutError(null);
                              }}
                              className={`text-left p-3 rounded-[10px] border transition-all ${
                                isSelected
                                  ? 'bg-[#1769AA]/25 border-[#1769AA] ring-1 ring-[#1769AA]/40'
                                  : 'bg-[#EAF5FC] border-[#E2F0F9] hover:border-[#D4E5F0]'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-mono text-[11px] font-bold px-1.5 py-0.5 rounded bg-[#EAF5FC] border border-[#D4E5F0] text-[#10243A]">
                                  {t.shortCode} · {t.type === 'snooker' ? 'Snooker' : 'Pool'}
                                </span>
                                <span className="font-mono text-[13px] font-bold text-[#0F7B4B]">
                                  {folio ? formatINR(folio.estimatedTotal, folio.billingMode === 'exact_seconds') : '₹0'}
                                </span>
                              </div>
                              <div className="text-[13px] font-semibold text-[#10243A] truncate mt-1.5">
                                {sess?.primaryCustomerName || 'Walk-in Guest'}
                              </div>
                              <div className="flex items-center justify-between text-[11px] text-[#567C8E] mt-1 gap-2">
                                <span className="font-mono tabular-nums text-[#1769AA] font-semibold">
                                  {folio ? formatDurationHMS(folio.elapsedSeconds) : '00:00'}
                                </span>
                                <span className="font-mono tabular-nums text-[#567C8E]">
                                  {formatINR(t.ratePerHour)}/hr
                                </span>
                                <span className="inline-flex items-center gap-1 shrink-0">
                                  {area === 'ac' ? (
                                    <Snowflake className="w-3 h-3 text-[#2685B5]" />
                                  ) : (
                                    <Wind className="w-3 h-3 text-[#567C8E]" />
                                  )}
                                  {area === 'ac' ? 'AC' : 'Non-AC'}
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-[#FFFFFF] border border-[#E2F0F9] rounded-[14px] p-4 space-y-3">
              <SearchInput
                value={search}
                onChange={setSearch}
                placeholder="Search menu items..."
              />
              <div className="flex flex-nowrap overflow-x-auto max-w-full [scrollbar-width:none] [&::-webkit-scrollbar]:hidden gap-1.5 pb-0.5">
                {CATEGORY_TABS.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategory(cat.id)}
                    className={`px-3 py-1.5 rounded-[8px] text-[12px] font-medium border transition-colors whitespace-nowrap shrink-0 ${
                      selectedCategory === cat.id
                        ? 'bg-[#1769AA] text-[#FFFFFF] border-[#1769AA]'
                        : 'bg-[#EAF5FC] text-[#10243A] border-[#E2F0F9] hover:border-[#16A765]/50'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredMenu.length === 0 ? (
              <div className="bg-[#FFFFFF] border border-[#E2F0F9] rounded-[14px] p-8 text-center text-[13px] text-[#567C8E]">
                No menu products match your current filter.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                {filteredMenu.map((item) => {
                  const cartEntry = cart.find((c) => c.menuItemId === item.id);
                  const qtyInCart = cartEntry?.quantity || 0;
                  const stockLeft = item.stockQuantity ?? 0;
                  const outOfStock = item.trackStock !== false && stockLeft <= 0;

                  return (
                    <div
                      key={item.id}
                      className="bg-[#FFFFFF] border border-[#E2F0F9] rounded-[14px] p-4 flex flex-col justify-between gap-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="text-[14px] font-semibold text-[#10243A]">{item.name}</h3>
                          <div className="text-[12px] text-[#567C8E] capitalize mt-0.5">
                            {item.category.replace('_', ' ')}
                          </div>
                        </div>
                        <span className="font-mono font-semibold text-[14px] text-[#0F7B4B]">
                          {formatINR(item.price)}
                        </span>
                      </div>

                      <div className="flex items-center justify-between pt-2 border-t border-[#E2F0F9]">
                        <Badge
                          variant={outOfStock ? 'rose' : stockLeft <= (item.minStockThreshold ?? 5) ? 'amber' : 'emerald'}
                          size="sm"
                        >
                          {outOfStock ? 'Out of Stock' : `Stock: ${stockLeft}`}
                        </Badge>

                        {qtyInCart > 0 && cartEntry ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleUpdateCartQty(cartEntry.id, qtyInCart - 1)}
                              className="w-8 h-8 rounded-[8px] border border-[#E2F0F9] bg-[#EAF5FC] flex items-center justify-center text-[#10243A]"
                              aria-label={`Decrease ${item.name}`}
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="w-6 text-center font-mono font-semibold text-[13px]">{qtyInCart}</span>
                            <button
                              type="button"
                              disabled={item.trackStock !== false && qtyInCart >= stockLeft}
                              onClick={() => handleAddToCart(item)}
                              className="w-8 h-8 rounded-[8px] bg-[#1769AA] text-[#FFFFFF] flex items-center justify-center disabled:opacity-40"
                              aria-label={`Increase ${item.name}`}
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={outOfStock || !item.isAvailable}
                            onClick={() => handleAddToCart(item)}
                            className="px-3 py-1.5 rounded-[8px] bg-[#1769AA]/20 hover:bg-[#16A765]/10 text-[#0F7B4B] text-[12px] font-semibold disabled:opacity-40 inline-flex items-center gap-1"
                          >
                            <Plus className="w-3.5 h-3.5" /> Add
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* RIGHT SECTION: Live Session Billing, Additional Items, Breakdown, Payment, Generate Bill */}
          <div
            ref={billingPanelRef}
            id="pos-billing-panel"
            className="lg:col-span-5 xl:col-span-4 bg-[#FFFFFF] border border-[#E2F0F9] rounded-[14px] p-4 sm:p-5 space-y-4 lg:sticky lg:top-20 scroll-mt-20"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#E2F0F9]">
              <h3 className="text-[16px] font-semibold text-[#10243A]">Billing &amp; Checkout</h3>
              {cart.length > 0 && (
                <button
                  type="button"
                  onClick={clearCart}
                  className="text-[12px] text-[#C53045] hover:underline font-medium"
                >
                  Clear Cart
                </button>
              )}
            </div>

            {checkoutError && (
              <div
                role="alert"
                className="p-3 rounded-[10px] bg-[#E5485D]/12 border border-[#E5485D]/30 text-[#C53045] text-[12px] flex items-start gap-2 font-medium"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{checkoutError}</span>
              </div>
            )}

            {/* Destination */}
            <div className="grid grid-cols-3 gap-1.5 bg-[#EAF5FC] p-1 rounded-[10px] border border-[#E2F0F9]">
              {([
                { id: 'counter', label: 'Counter' },
                { id: 'table', label: 'Table' },
                { id: 'takeaway', label: 'Takeaway' },
              ] as const).map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => {
                    setCartDestination(d.id);
                    setCheckoutError(null);
                  }}
                  className={`py-2 rounded-[8px] text-[12px] font-semibold transition-colors ${
                    cartDestination === d.id
                      ? 'bg-[#1769AA] text-[#FFFFFF]'
                      : 'text-[#567C8E] hover:text-[#10243A]'
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>

            {cartDestination === 'table' ? (
              <div>
                <label htmlFor="pos-active-table" className="block text-[12px] font-medium text-[#567C8E] mb-1">
                  Active Table
                </label>
                <select
                  id="pos-active-table"
                  value={selectedTableId}
                  onChange={(e) => {
                    setSelectedTableId(e.target.value);
                    setCheckoutError(null);
                  }}
                  className="tcn-input"
                >
                  <option value="">Select active table...</option>
                  {groupTablesByArea(activeTables).map((section) => (
                    <optgroup key={section.area} label={section.title}>
                      {section.items.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.shortCode} · {t.name} ({activeSessionsMap[t.id]?.primaryCustomerName})
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={cartCustomerName}
                  onChange={(e) => setCartCustomerName(e.target.value)}
                  placeholder="Customer name"
                  className="tcn-input"
                />
                <input
                  type="tel"
                  value={cartCustomerPhone}
                  onChange={(e) => setCartCustomerPhone(e.target.value)}
                  placeholder="Phone (WhatsApp)"
                  className="tcn-input font-mono"
                />
              </div>
            )}

            {/* Full Live Session Billing Card (Req #2) */}
            {selectedTable && selectedSession && selectedTableFolio && (
              <div className="p-3.5 rounded-[12px] bg-[#1769AA]/16 border border-[#16A765]/30 space-y-2 text-[12px]">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-[#10243A] flex items-center gap-1.5 flex-wrap">
                      <span className="px-1.5 py-0.5 rounded bg-[#EAF5FC] border border-[#D4E5F0] font-mono text-[10px]">
                        {selectedTable.shortCode}
                      </span>
                      <span>{selectedTable.name}</span>
                      <span className="capitalize text-[#0F7B4B] text-[11px] font-medium">
                        {selectedTable.type}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#567C8E] mt-1 flex items-center gap-2 flex-wrap">
                      <span className="inline-flex items-center gap-1">
                        {getTableArea(selectedTable) === 'ac' ? (
                          <Snowflake className="w-3 h-3 text-[#2685B5]" />
                        ) : (
                          <Wind className="w-3 h-3 text-[#567C8E]" />
                        )}
                        {getTableAreaLabel(getTableArea(selectedTable))}
                      </span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1">
                        <Users className="w-3 h-3 text-[#1769AA]" />
                        {selectedSession.playersCount} players
                      </span>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono font-bold text-[#0F7B4B] text-[15px] tabular-nums">
                      {formatINR(
                        selectedTableFolio.tableCharge,
                        selectedTableFolio.billingMode === 'exact_seconds'
                      )}
                    </div>
                    <div className="font-mono text-[11px] text-[#1769AA] font-semibold tabular-nums">
                      {formatDurationHMS(selectedTableFolio.elapsedSeconds)}
                    </div>
                  </div>
                </div>

                <div className="pt-2 border-t border-[#16A765]/20 grid grid-cols-2 gap-1.5 text-[11px]">
                  <div className="text-[#567C8E] truncate">
                    Guest: <span className="text-[#10243A] font-medium">{selectedSession.primaryCustomerName}</span>
                  </div>
                  <div className="text-right text-[#567C8E] font-mono truncate">
                    {selectedSession.primaryCustomerPhone ? (
                      <span className="inline-flex items-center gap-1 text-[#0F7B4B]">
                        <Phone className="w-2.5 h-2.5" />
                        {selectedSession.primaryCustomerPhone}
                      </span>
                    ) : (
                      'No phone'
                    )}
                  </div>
                  <div className="text-[#567C8E]">
                    Start: <span className="text-[#10243A] font-mono">{formatTimeOnly(selectedSession.startTime)}</span>
                  </div>
                  <div className="text-right text-[#567C8E] font-mono">
                    {formatINR(selectedTable.ratePerHour)}/hr (
                    {selectedTableFolio.billingMode === 'exact_seconds'
                      ? `${selectedTableFolio.elapsedSeconds}s exact`
                      : `${selectedTableFolio.billedMinutes}m`}
                    )
                  </div>
                </div>

                {extraPlayerCharge > 0 && (
                  <div className="flex items-center justify-between text-[#1769AA] text-[11px] font-medium pt-1 border-t border-dashed border-[#16A765]/20">
                    <span>Additional players ({extraPlayersCount} above 4)</span>
                    <span className="font-mono">+{formatINR(extraPlayerCharge)}</span>
                  </div>
                )}
              </div>
            )}

            {/* Additional Items List (Product name, qty, unit price, subtotal) */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[#567C8E]">
                <span>Additional Items ({combinedItems.length})</span>
                <span className="font-mono">{formatINR(additionalItemsCharge)}</span>
              </div>
              <div className="max-h-52 overflow-y-auto divide-y divide-[#E2F0F9] border border-[#E2F0F9] rounded-[10px]">
                {cart.length === 0 && (!selectedTableFolio || selectedTableFolio.cafeItems.length === 0) ? (
                  <div className="p-4 text-center text-[12px] text-[#567C8E]">
                    No additional items added. Pick products on the left if needed.
                  </div>
                ) : (
                  <>
                    {selectedTableFolio?.cafeItems.map((item, idx) => (
                      <div key={`linked_${idx}`} className="px-3 py-2 flex items-center justify-between text-[12px] bg-[#EAF5FC]/60 gap-2">
                        <div className="min-w-0">
                          <div className="font-medium text-[#10243A] truncate">{item.name}</div>
                          <div className="text-[#567C8E] font-mono text-[11px]">
                            {formatINR(item.price)} × {item.quantity} · On tab
                          </div>
                        </div>
                        <span className="font-mono font-semibold text-[#10243A] shrink-0">
                          {formatINR(item.price * item.quantity)}
                        </span>
                      </div>
                    ))}
                    {cart.map((item) => {
                      const liveMenuItem = menu.find((m) => m.id === item.menuItemId);
                      const maxAvail = liveMenuItem?.trackStock !== false ? Math.max(0, liveMenuItem?.stockQuantity ?? 0) : Infinity;
                      const totalForItem = cart
                        .filter((c) => c.menuItemId === item.menuItemId)
                        .reduce((s, c) => s + c.quantity, 0);
                      return (
                      <div key={item.id} className="px-3 py-2 flex items-center justify-between gap-2 text-[12px]">
                        <div className="min-w-0 flex-1">
                          <div className="font-medium text-[#10243A] truncate">{item.name}</div>
                          <div className="text-[#567C8E] font-mono text-[11px]">
                            {formatINR(item.price)} each
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleUpdateCartQty(item.id, item.quantity - 1)}
                            className="w-6 h-6 rounded bg-[#EAF5FC] border border-[#E2F0F9] flex items-center justify-center text-[#10243A]"
                            aria-label={`Decrease cart ${item.name}`}
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="w-5 text-center font-mono font-semibold text-[12px]">{item.quantity}</span>
                          <button
                            type="button"
                            disabled={totalForItem >= maxAvail}
                            onClick={() => handleUpdateCartQty(item.id, item.quantity + 1)}
                            className="w-6 h-6 rounded bg-[#1769AA] flex items-center justify-center text-[#FFFFFF] disabled:opacity-40"
                            aria-label={`Increase cart ${item.name}`}
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                          <span className="font-mono font-semibold text-[#10243A] w-14 text-right">
                            {formatINR(item.price * item.quantity)}
                          </span>
                          <button
                            type="button"
                            onClick={() => removeFromCart(item.id)}
                            className="p-1 text-[#567C8E] hover:text-[#C53045]"
                            aria-label={`Remove ${item.name}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      );
                    })}
                  </>
                )}
              </div>
            </div>

            {/* Discount & Tax */}
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="pos-discount-amt" className="block text-[11px] font-semibold text-[#567C8E] mb-1">
                  Discount (₹)
                </label>
                <input
                  id="pos-discount-amt"
                  type="number"
                  min={0}
                  value={discountAmount}
                  onChange={(e) => setDiscountAmount(e.target.value)}
                  className="tcn-input font-mono"
                />
              </div>
              <div>
                <label htmlFor="pos-discount-reason" className="block text-[11px] font-semibold text-[#567C8E] mb-1">
                  Reason (if any)
                </label>
                <input
                  id="pos-discount-reason"
                  type="text"
                  value={discountReason}
                  onChange={(e) => setDiscountReason(e.target.value)}
                  placeholder="Authorized reason"
                  className="tcn-input"
                />
              </div>
            </div>

            {/* Clear Bill Summary Breakdown (Req #5) */}
            <div className="p-3.5 rounded-[10px] bg-[#EAF5FC] border border-[#E2F0F9] space-y-1.5 text-[12px]">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#567C8E] mb-1">
                Bill Summary
              </div>
              {selectedTableFolio && (
                <>
                  <div className="flex justify-between text-[#567C8E]">
                    <span>Session Charges</span>
                    <span className="font-mono text-[#10243A]">{formatINR(sessionBaseCharge, preservePaise)}</span>
                  </div>
                  {extraPlayerCharge > 0 && (
                    <div className="flex justify-between text-[#1769AA]">
                      <span>Extra-Player Charges ({extraPlayersCount})</span>
                      <span className="font-mono">+{formatINR(extraPlayerCharge, preservePaise)}</span>
                    </div>
                  )}
                </>
              )}
              <div className="flex justify-between text-[#567C8E]">
                <span>Additional Items</span>
                <span className="font-mono text-[#10243A]">{formatINR(additionalItemsCharge, preservePaise)}</span>
              </div>
              {totals.discountAmount > 0 && (
                <div className="flex justify-between text-[#0F7B4B]">
                  <span>Discount{tierDiscount > 0 ? ' (incl. Member)' : ''}</span>
                  <span className="font-mono">-{formatINR(totals.discountAmount, preservePaise)}</span>
                </div>
              )}
              {taxPercent > 0 && (
                <div className="flex justify-between text-[#567C8E]">
                  <span>Tax / GST ({taxPercent}%)</span>
                  <span className="font-mono">+{formatINR(totals.taxGstAmount, preservePaise)}</span>
                </div>
              )}
              <div className="flex justify-between pt-1.5 border-t border-[#E2F0F9] text-[15px] font-bold text-[#10243A]">
                <span>Final Payable</span>
                <span className="font-mono text-[#0F7B4B]">{formatINR(totals.finalTotal, preservePaise)}</span>
              </div>
              <div className="flex justify-between text-[12px] text-[#567C8E]">
                <span>Amount Paid</span>
                <span className="font-mono font-semibold text-[#10243A]">{formatINR(totals.paidAmount, preservePaise)}</span>
              </div>
              <div className="flex justify-between text-[12px]">
                <span className="text-[#567C8E]">Remaining Balance</span>
                <span className={`font-mono font-bold ${totals.balanceDue > 0 ? 'text-[#1769AA]' : 'text-[#0F7B4B]'}`}>
                  {formatINR(totals.balanceDue, preservePaise)}
                </span>
              </div>
            </div>

            {/* Payment Collection (Req #4) */}
            <div className="space-y-2.5">
              {/* Payment Timing: Full / Partial / Unpaid */}
              <div className="grid grid-cols-3 gap-1 bg-[#E2F0F9] p-1 rounded-[9px] border border-[#E2F0F9]">
                {([
                  { id: 'full', label: 'Paid Full' },
                  { id: 'partial', label: 'Partial' },
                  { id: 'unpaid', label: 'Unpaid' },
                ] as const).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setPaymentTiming(opt.id);
                      if (opt.id === 'partial' && !partialPaidInput) {
                        setPartialPaidInput(String(Math.floor(totals.finalTotal / 2)));
                      }
                      setCheckoutError(null);
                    }}
                    className={`py-1.5 rounded-[7px] text-[11px] font-semibold transition-colors ${
                      paymentTiming === opt.id
                        ? opt.id === 'unpaid'
                          ? 'bg-[#1769AA]/25 text-[#1769AA] border border-[#1769AA]/40'
                          : 'bg-[#1769AA] text-[#FFFFFF]'
                        : 'text-[#567C8E] hover:text-[#10243A]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {paymentTiming === 'partial' && (
                <div>
                  <label htmlFor="pos-partial-paid" className="block text-[11px] text-[#567C8E] mb-1">
                    Amount Paid Now (₹)
                  </label>
                  <input
                    id="pos-partial-paid"
                    type="number"
                    step={preservePaise ? '0.01' : '1'}
                    min={preservePaise ? 0.01 : 1}
                    max={preservePaise ? Math.max(0, (Math.round(totals.finalTotal * 100) - 1) / 100) : Math.max(0, totals.finalTotal - 1)}
                    value={partialPaidInput}
                    onChange={(e) => setPartialPaidInput(e.target.value)}
                    placeholder="Enter amount received"
                    className="tcn-input font-mono font-semibold"
                  />
                </div>
              )}

              {paymentTiming !== 'unpaid' && (
                <>
                  <div className="grid grid-cols-3 gap-1.5">
                    {([
                      { id: 'cash', label: 'Cash', icon: Banknote },
                      { id: 'upi', label: 'UPI', icon: QrCode },
                      { id: 'split', label: 'Split', icon: Split },
                    ] as const).map(({ id, label, icon: Icon }) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => {
                          setPaymentMethod(id);
                          setUpiConfirmed(false);
                          setCheckoutError(null);
                        }}
                        aria-pressed={paymentMethod === id}
                        className={`py-2.5 rounded-[8px] border text-[12px] font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                          paymentMethod === id
                            ? 'bg-[#1769AA] text-[#FFFFFF] border-[#16A765]/55'
                            : 'bg-[#EAF5FC] text-[#10243A] border-[#E2F0F9] hover:border-[#D4E5F0]'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {([
                      { id: 'card', label: 'Card POS', icon: CreditCard },
                      { id: 'wallet', label: 'Wallet', icon: Wallet },
                    ] as const).map(({ id, label, icon: Icon }) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => {
                          setPaymentMethod(id);
                          setUpiConfirmed(false);
                          setCheckoutError(null);
                        }}
                        aria-pressed={paymentMethod === id}
                        className={`py-1.5 rounded-[8px] border text-[11px] font-medium flex items-center justify-center gap-1.5 transition-colors ${
                          paymentMethod === id
                            ? 'bg-[#1769AA]/40 text-[#0F7B4B] border-[#16A765]/50'
                            : 'bg-[#FFFFFF] text-[#567C8E] border-[#E2F0F9] hover:text-[#10243A]'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>
                </>
              )}

              {paymentTiming !== 'unpaid' && paymentMethod === 'split' && (
                <div className="p-2.5 rounded-[9px] bg-[#E2F0F9] border border-[#E2F0F9] space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label htmlFor="pos-split-cash" className="block text-[10px] text-[#567C8E] mb-1">
                        Cash ₹
                      </label>
                      <input
                        id="pos-split-cash"
                        type="number"
                        step={preservePaise ? '0.01' : '1'}
                        min={0}
                        value={cashShare}
                        onChange={(e) => setCashShare(e.target.value)}
                        className="tcn-input font-mono"
                      />
                    </div>
                    <div>
                      <label htmlFor="pos-split-upi" className="block text-[10px] text-[#567C8E] mb-1">
                        UPI ₹
                      </label>
                      <input
                        id="pos-split-upi"
                        type="number"
                        step={preservePaise ? '0.01' : '1'}
                        min={0}
                        value={upiShare}
                        onChange={(e) => setUpiShare(e.target.value)}
                        className="tcn-input font-mono"
                      />
                    </div>
                  </div>
                  <div className="flex justify-between text-[11px] font-medium">
                    <span className="text-[#567C8E]">Combined Split</span>
                    <span className={`font-mono font-bold ${splitIsValid ? 'text-[#0F7B4B]' : 'text-[#C53045]'}`}>
                      {formatINR(splitSum)} / {formatINR(totals.paidAmount)}
                    </span>
                  </div>
                </div>
              )}

              {paymentTiming !== 'unpaid' && (paymentMethod === 'upi' || paymentMethod === 'split') && (
                <div className="space-y-2">
                  <input
                    id="pos-upi-ref"
                    type="text"
                    value={upiRef}
                    onChange={(e) => setUpiRef(e.target.value)}
                    placeholder="UPI Txn Ref / UTR (optional)"
                    aria-label="UPI transaction reference"
                    className="tcn-input font-mono text-[12px]"
                  />
                  {needsUpiConfirm && (
                    <label className="flex items-start gap-2 text-[11px] text-[#10243A] bg-[#1769AA]/10 border border-[#1769AA]/35 rounded-[8px] p-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={upiConfirmed}
                        onChange={(e) => setUpiConfirmed(e.target.checked)}
                        className="mt-0.5 accent-[#1769AA]"
                      />
                      <span>I confirm the UPI payment has been received in the cafe account.</span>
                    </label>
                  )}
                </div>
              )}
            </div>

            {/* Action Buttons */}
            <div className="space-y-2 pt-1">
              {cart.length > 0 && cartDestination === 'table' && selectedTableId && (
                <Button
                  type="button"
                  variant="secondary"
                  className="w-full"
                  icon={<Send className="w-4 h-4" />}
                  onClick={handleSendToTableKitchen}
                >
                  Send Items to Table &amp; Kitchen
                </Button>
              )}
              <Button
                type="button"
                variant="gold"
                size="lg"
                disabled={isSubmitting || (cartDestination === 'table' && !selectedTableFolio)}
                className="w-full font-bold"
                icon={<Receipt className="w-4 h-4" />}
                onClick={handleGenerateBill}
              >
                {isSubmitting
                  ? 'Confirming...'
                  : paymentTiming === 'unpaid'
                  ? `Generate Unpaid Bill (${formatINR(totals.finalTotal)})`
                  : paymentTiming === 'partial'
                  ? `Record Partial Bill (${formatINR(totals.paidAmount)} paid)`
                  : `Complete & Generate Bill (${formatINR(totals.finalTotal)})`}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Quick-Jump to Billing & Checkout */}
      {subTab === 'pos' &&
        !isBillingPanelVisible &&
        (cart.length > 0 || (cartDestination === 'table' && Boolean(selectedTableFolio))) && (
          <div className="lg:hidden fixed bottom-[calc(64px+max(env(safe-area-inset-bottom),6px)+8px)] left-3 right-3 z-[25] flex justify-center pointer-events-none">
            <button
              type="button"
              onClick={() => billingPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
              className="pointer-events-auto w-full max-w-sm min-h-[44px] px-4 rounded-[12px] bg-[#10243A] hover:bg-[#1769AA] text-[#FFFFFF] shadow-[0_8px_24px_rgba(16,36,58,0.28)] border border-[#68B8C5]/40 flex items-center justify-between gap-3 text-[13px] font-semibold transition-colors"
            >
              <span className="inline-flex items-center gap-2 truncate">
                <Receipt className="w-4 h-4 text-[#68B8C5] shrink-0" />
                <span className="truncate">
                  {cartDestination === 'table' && selectedTableFolio
                    ? `${selectedTable?.name || 'Table'} Bill`
                    : `${cart.reduce((s, c) => s + c.quantity, 0)} item(s) in cart`}
                </span>
              </span>
              <span className="font-mono tabular-nums text-[#68B8C5] shrink-0">
                {formatINR(totals.finalTotal)} ↓
              </span>
            </button>
          </div>
        )}

      <InvoiceReceipt
        bill={activeBillModal}
        isOpen={Boolean(activeBillModal)}
        onClose={() => setActiveBillModal(null)}
      />
    </div>
  );
};
