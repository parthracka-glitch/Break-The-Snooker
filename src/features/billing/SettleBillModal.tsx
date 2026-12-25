/* Brex Design System – Verified: High-contrast Fintech, Inter typography, 0px letter spacing, Deep Green & Subtle Orange */

import React, { useState, useEffect, useRef } from 'react';
import { Table } from '../../types/table.types';
import { PaymentMethod, SplitPaymentShare } from '../../types/billing.types';
import { Modal } from '../../components/ui/Modal';
import { Button } from '../../components/ui/Button';
import { useBilling } from '../../context/BillingContext';
import { useCustomers } from '../../context/CustomerContext';
import { useTables } from '../../context/TableContext';
import { useCafe } from '../../context/CafeContext';
import { formatINR, formatTimeOnly, formatDurationHMS } from '../../utils/formatters';
import { getReceiptConfig } from '../../utils/receiptStorage';
import { getTableArea, getTableAreaLabel } from '../../utils/tableArea';
import {
  CreditCard,
  Banknote,
  QrCode,
  Wallet,
  Split,
  Tag,
  Check,
  Trash2,
  Plus,
  Minus,
  User,
  Phone,
  Clock,
  CupSoda,
  FileEdit,
  KeyRound,
  ShieldCheck,
  Utensils,
  Snowflake,
  Wind,
  Users,
  AlertCircle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { TableCafeItemsModal } from '../tables/TableCafeItemsModal';
import { AdminDeleteConfirmModal } from '../../components/ui/AdminDeleteConfirmModal';
import { useToast } from '../../context/ToastContext';

interface SettleBillModalProps {
  table: Table | null;
  isOpen: boolean;
  onClose: () => void;
  autoPausedForPreview?: boolean;
}

interface EditableBillItem {
  id: string;
  name: string;
  price: number;
  quantity: number;
  isCustom?: boolean;
}

export const SettleBillModal: React.FC<SettleBillModalProps> = ({
  table,
  isOpen,
  onClose,
  autoPausedForPreview = false,
}) => {
  const { getPendingFolioForTable, settleTableBillSafe } = useBilling();
  const { activeSessionsMap, softDeleteSession, resumeSession } = useTables();
  const { customers } = useCustomers();
  const { menu } = useCafe();
  const { verifyAdminPin, currentUser } = useAuth();
  const { warning, success, error: toastError } = useToast();

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [paymentTiming, setPaymentTiming] = useState<'full' | 'partial' | 'unpaid'>('full');
  const [partialPaidInput, setPartialPaidInput] = useState<string>('');
  const [upiRef, setUpiRef] = useState<string>('');
  const [upiConfirmed, setUpiConfirmed] = useState<boolean>(false);
  const [settleError, setSettleError] = useState<string | null>(null);
  const [customDiscount, setCustomDiscount] = useState<number>(0);
  const [discountReason, setDiscountReason] = useState<string>('');
  const [isDeletingSession, setIsDeletingSession] = useState(false);
  const [isSettling, setIsSettling] = useState(false);
  const isSettlingRef = useRef(false);
  const settledOrDeletedRef = useRef(false);

  // Café items sheet state
  const [isCafeSheetOpen, setIsCafeSheetOpen] = useState(false);

  // Live bill amount edit (Admin)
  const [isEditLiveAmountOpen, setIsEditLiveAmountOpen] = useState(false);
  const [amountOverride, setAmountOverride] = useState<number | null>(null);
  const [editAmountInput, setEditAmountInput] = useState<number | ''>('');
  const [amountOverrideReason, setAmountOverrideReason] = useState<string>('');
  const [adminPinInput, setAdminPinInput] = useState<string>('');
  const [editPinError, setEditPinError] = useState<string | null>(null);

  // Editable guest details
  const [guestName, setGuestName] = useState('');
  const [guestPhone, setGuestPhone] = useState('');

  // Interactive items list
  const [itemsList, setItemsList] = useState<EditableBillItem[]>([]);

  // Add extra item state
  const [selectedMenuItemId, setSelectedMenuItemId] = useState<string>('');
  const [addQuantity, setAddQuantity] = useState<number>(1);
  const [showCustomItemRow, setShowCustomItemRow] = useState<boolean>(false);
  const [customItemName, setCustomItemName] = useState('');
  const [customItemPrice, setCustomItemPrice] = useState<number | ''>('');

  // Split payment state
  const [cashShare, setCashShare] = useState<number>(0);
  const [upiShare, setUpiShare] = useState<number>(0);

  const session = table ? activeSessionsMap[table.id] : null;
  const folio = table ? getPendingFolioForTable(table.id) : null;

  // Initialize or re-sync form state when modal opens
  useEffect(() => {
    if (isOpen && session && folio) {
      setGuestName(session.primaryCustomerName || '');
      setGuestPhone(session.primaryCustomerPhone || '');
      setPaymentMethod('cash');
      setPaymentTiming('full');
      setPartialPaidInput('');
      setUpiRef('');
      setUpiConfirmed(false);
      setSettleError(null);
      setCustomDiscount(0);
      setDiscountReason('');
      setShowCustomItemRow(false);
      setCustomItemName('');
      setCustomItemPrice('');
      setSelectedMenuItemId('');
      setAddQuantity(1);
      setAmountOverride(null);
      setAmountOverrideReason('');
      setAdminPinInput('');
      setEditPinError(null);
      setIsSettling(false);
      isSettlingRef.current = false;
      settledOrDeletedRef.current = false;

      // Populate initial café items from table folio
      const initialItems: EditableBillItem[] = folio.cafeItems.map((item, idx) => ({
        id: `folio_${idx}_${Date.now()}`,
        name: item.name,
        price: item.price,
        quantity: item.quantity,
      }));
      setItemsList(initialItems);
    }
  }, [isOpen, table?.id]);

  if (!table || !session || !folio) return null;

  const customer = session.customerId
    ? customers.find((c) => c.id === session.customerId)
    : undefined;

  const sessionEndTime = session.endTime || session.pausedAt || new Date().toISOString();

  const isExact = folio.billingMode === 'exact_seconds';
  const toPaise = (v: number) => Math.round((Number(v) || 0) * 100);
  const roundAmt = (v: number) => (isExact ? Math.round((Number(v) || 0) * 100) / 100 : Math.round(Number(v) || 0));

  // Dynamic calculations based on modified items list (integer-paise safe on exact_seconds)
  const currentCafeTotalPaise = itemsList.reduce((sum, item) => sum + toPaise(item.price) * item.quantity, 0);
  const currentCafeTotal = currentCafeTotalPaise / 100;
  const calculatedSubtotal = isExact
    ? (toPaise(folio.tableCharge) + currentCafeTotalPaise) / 100
    : folio.tableCharge + currentCafeTotal;
  const totalDiscount = isExact
    ? (toPaise(folio.tierDiscountAmount) + toPaise(customDiscount || 0)) / 100
    : folio.tierDiscountAmount + (customDiscount || 0);
  const standardFinalTotal = isExact
    ? Math.max(0, toPaise(calculatedSubtotal) - toPaise(totalDiscount)) / 100
    : Math.max(0, calculatedSubtotal - totalDiscount);
  const finalTotal = amountOverride !== null ? amountOverride : standardFinalTotal;
  const amountPaidNow =
    paymentTiming === 'unpaid'
      ? 0
      : paymentTiming === 'partial'
      ? Math.max(0, Math.min(finalTotal, roundAmt(Number(partialPaidInput) || 0)))
      : finalTotal;
  const remainingBalance = isExact
    ? Math.max(0, toPaise(finalTotal) - toPaise(amountPaidNow)) / 100
    : Math.max(0, finalTotal - amountPaidNow);
  const splitSumPaise = toPaise(cashShare) + toPaise(upiShare);
  const splitSum = splitSumPaise / 100;
  const needsUpiConfirm =
    amountPaidNow > 0 &&
    (paymentMethod === 'upi' || (paymentMethod === 'split' && (Number(upiShare) || 0) > 0));

  // Line item handlers
  const handleRemoveItem = (id: string) => {
    setItemsList((prev) => prev.filter((item) => item.id !== id));
  };

  const handleUpdateQty = (id: string, delta: number) => {
    setItemsList((prev) =>
      prev
        .map((item) => {
          if (item.id === id) {
            const nextQty = item.quantity + delta;
            return nextQty > 0 ? { ...item, quantity: nextQty } : null;
          }
          return item;
        })
        .filter(Boolean) as EditableBillItem[]
    );
  };

  const handleAddFromMenu = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!selectedMenuItemId) return;

    const menuItem = menu.find((m) => m.id === selectedMenuItemId);
    if (!menuItem) return;

    setItemsList((prev) => {
      const existingIdx = prev.findIndex((i) => i.name.toLowerCase() === menuItem.name.toLowerCase());
      if (existingIdx > -1) {
        const next = [...prev];
        next[existingIdx] = {
          ...next[existingIdx],
          quantity: next[existingIdx].quantity + (addQuantity || 1),
        };
        return next;
      }
      return [
        ...prev,
        {
          id: `menu_${menuItem.id}_${Date.now()}`,
          name: menuItem.name,
          price: menuItem.price,
          quantity: addQuantity || 1,
        },
      ];
    });

    setSelectedMenuItemId('');
    setAddQuantity(1);
    success(`Added ${menuItem.name} to bill tab.`, 'Item Added');
  };

  const handleAddCustomItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customItemName.trim()) {
      warning('Please enter an item name (e.g. Extra Bottle, Soda).', 'Missing Name');
      return;
    }
    const priceNum = Number(customItemPrice);
    if (isNaN(priceNum) || priceNum < 0) {
      warning('Please enter a valid price.', 'Invalid Price');
      return;
    }

    setItemsList((prev) => [
      ...prev,
      {
        id: `custom_${Date.now()}`,
        name: customItemName.trim(),
        price: priceNum,
        quantity: addQuantity || 1,
        isCustom: true,
      },
    ]);

    setCustomItemName('');
    setCustomItemPrice('');
    setAddQuantity(1);
    setShowCustomItemRow(false);
    success(`Added custom item "${customItemName.trim()}" to bill.`, 'Custom Item Added');
  };

  // Final bill settlement submission (waits for backend confirmation before releasing table)
  const handleFinalDone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSettlingRef.current) return;
    setSettleError(null);

    if (paymentTiming === 'partial' && (amountPaidNow <= 0 || toPaise(amountPaidNow) >= toPaise(finalTotal))) {
      const msg = isExact
        ? `Enter a partial payment between ₹0.01 and ${formatINR(Math.max(0, (toPaise(finalTotal) - 1) / 100), true)}.`
        : `Enter a partial payment between ₹1 and ${formatINR(Math.max(0, finalTotal - 1))}.`;
      setSettleError(msg);
      warning(msg, 'Invalid Partial Amount');
      return;
    }

    let splitShares: SplitPaymentShare[] | undefined;
    if (paymentMethod === 'split' && amountPaidNow > 0) {
      if (cashShare < 0 || upiShare < 0 || splitSumPaise !== toPaise(amountPaidNow)) {
        const msg = `Split amounts (${formatINR(splitSum, isExact)}) must equal amount paid now (${formatINR(amountPaidNow, isExact)}).`;
        setSettleError(msg);
        warning(msg, 'Split Total Mismatch');
        return;
      }
      splitShares = [
        { method: 'cash', amount: roundAmt(cashShare) },
        {
          method: 'upi',
          amount: roundAmt(upiShare),
          referenceNotes: upiRef.trim() ? `UPI Ref: ${upiRef.trim()}` : undefined,
        },
      ];
    }

    if (needsUpiConfirm && !upiConfirmed) {
      const msg = 'Please confirm that the UPI payment has been received before finalizing.';
      setSettleError(msg);
      warning(msg, 'Confirm UPI Receipt');
      return;
    }

    isSettlingRef.current = true;
    setIsSettling(true);
    try {
      const receiptConfig = getReceiptConfig();
      const res = await settleTableBillSafe({
        tableId: table.id,
        paymentMethod,
        splitShares,
        customDiscountAmount: customDiscount || undefined,
        discountReason: discountReason || undefined,
        paidAmount: paymentTiming === 'full' ? undefined : amountPaidNow,
        upiReference: upiRef.trim() || undefined,
        cashierName: receiptConfig.defaultCashierName || 'Duty Cashier',
        customerName: guestName.trim() || undefined,
        customerPhone: guestPhone.trim() || undefined,
        customItems: itemsList.map((item) => ({
          name: item.name,
          quantity: item.quantity,
          price: item.price,
        })),
        tableChargeOverride: folio.tableCharge,
        finalTotalOverride: amountOverride !== null ? amountOverride : undefined,
        editAuditEntry:
          amountOverride !== null
            ? {
                id: `audit_settle_${Date.now()}`,
                action: 'edit_amount',
                originalAmount: standardFinalTotal,
                newAmount: amountOverride,
                changedBy: currentUser?.name || 'Administrator',
                timestamp: new Date().toISOString(),
                reason: amountOverrideReason || 'Final amount adjusted at settlement',
              }
            : undefined,
      });

      if (!res.bill) {
        const msg = res.error || 'Could not finalize bill. Table was kept occupied.';
        setSettleError(msg);
        toastError(msg, 'Billing Blocked');
        return;
      }

      settledOrDeletedRef.current = true;
      success(
        `Invoice #${res.bill.invoiceNumber} generated for ${table.name} (${res.bill.status.toUpperCase()}).`,
        res.bill.status === 'settled' ? 'Bill Finalized' : 'Bill Generated'
      );
      onClose();
    } finally {
      isSettlingRef.current = false;
      setIsSettling(false);
    }
  };

  const paymentOptions: { id: PaymentMethod; label: string; icon: React.ReactNode }[] = [
    { id: 'upi', label: 'UPI / QR Code', icon: <QrCode className="w-4 h-4 text-[#0F7B4B]" /> },
    { id: 'cash', label: 'Cash Drawer', icon: <Banknote className="w-4 h-4 text-[#0F7B4B]" /> },
    { id: 'card', label: 'Card POS Terminal', icon: <CreditCard className="w-4 h-4 text-[#2685B5]" /> },
    { id: 'wallet', label: 'Member Wallet', icon: <Wallet className="w-4 h-4 text-[#249C9A]" /> },
    { id: 'split', label: 'Split Payment', icon: <Split className="w-4 h-4 text-[#10243A]" /> },
  ];

  const handleDismiss = () => {
    if (!settledOrDeletedRef.current && autoPausedForPreview && table) {
      resumeSession(table.id);
    }
    onClose();
  };

  return (
    <>
    <Modal
      isOpen={isOpen}
      onClose={handleDismiss}
      title={`Bill Preview & Adjustments · ${table.name}`}
      subtitle={`Session for ${guestName || session.primaryCustomerName} · Stopped: ${formatTimeOnly(sessionEndTime)} (${folio.billedHours} hr${folio.billedHours > 1 ? 's' : ''})`}
      maxWidth="xl"
      footer={
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 w-full">
          {session ? (
            <button
              type="button"
              onClick={() => setIsDeletingSession(true)}
              className="min-h-[42px] px-2.5 text-[12px] font-medium text-[#567C8E] [@media(hover:hover)]:hover:text-[#C53045] [@media(hover:hover)]:hover:bg-[#E5485D]/12 rounded-[8px] flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors self-start sm:self-auto"
              title="Delete session without billing (Admin PIN required)"
            >
              <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Void Session</span>
            </button>
          ) : (
            <div />
          )}

          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto shrink-0">
            <Button
              variant="secondary"
              size="md"
              type="button"
              onClick={handleDismiss}
              className="w-full sm:w-auto whitespace-nowrap shrink-0"
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              size="md"
              type="submit"
              form="settle-bill-main-form"
              disabled={isSettling}
              icon={<Check className="w-4 h-4 text-white" aria-hidden="true" />}
              className="w-full sm:w-auto font-bold text-[13px] whitespace-nowrap shrink-0 bg-[#1769AA] [@media(hover:hover)]:hover:bg-[#10243A] active:bg-[#EAF5FC] border-none shadow-tcn-sm"
            >
              {isSettling
                ? 'Confirming...'
                : paymentTiming === 'unpaid'
                ? `Final Done — Unpaid (${formatINR(finalTotal, isExact)})`
                : paymentTiming === 'partial'
                ? `Final Done — Paid ${formatINR(amountPaidNow, isExact)}`
                : `Final Done — Bill (${formatINR(finalTotal, isExact)})`}
            </Button>
          </div>
        </div>
      }
    >
      <form id="settle-bill-main-form" onSubmit={handleFinalDone} className="space-y-4">
        {settleError && (
          <div
            role="alert"
            className="bg-[#E5485D]/12 border border-[#E5485D]/30 rounded-[8px] px-3 py-2 text-[12px] font-medium text-[#C53045] flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{settleError}</span>
          </div>
        )}

        {autoPausedForPreview && (
          <div className="bg-[#EAF5FC] border border-[#1769AA]/35 rounded-[8px] px-3 py-2 text-[12px] font-medium text-[#10243A] flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#0F7B4B] shrink-0" aria-hidden="true" />
            <span>Timer paused for checkout preview — cancelling resumes the live game clock.</span>
          </div>
        )}

        {/* Customer Details Header Bar (Editable in Preview) */}
        <div className="bg-[#FFFFFF] border border-[#E2F0F9] rounded-[8px] p-3.5 space-y-2">
          <div className="text-xs font-semibold text-[#10243A] flex items-center justify-between gap-2 flex-wrap">
            <span className="flex items-center gap-1.5">
              <User className="w-4 h-4 text-[#0F7B4B]" aria-hidden="true" /> Guest Contact &amp; Billing Info
            </span>
            <span className="text-[12px] text-[#567C8E] inline-flex items-center gap-2 flex-wrap font-mono">
              <span>{table.shortCode} · {table.type.toUpperCase()}</span>
              <span className="inline-flex items-center gap-1 font-sans">
                {getTableArea(table) === 'ac' ? (
                  <Snowflake className="w-3 h-3 text-[#2685B5]" />
                ) : (
                  <Wind className="w-3 h-3 text-[#567C8E]" />
                )}
                {getTableAreaLabel(getTableArea(table))}
              </span>
              <span className="inline-flex items-center gap-1 font-sans">
                <Users className="w-3 h-3 text-[#1769AA]" />
                {session.playersCount}p
              </span>
              <span className="text-[#1769AA] font-semibold">
                {formatDurationHMS(folio.elapsedSeconds)}
              </span>
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div>
              <label htmlFor="settle-bill-guest-name" className="block text-[12px] font-medium text-[#567C8E] mb-1">
                Guest / Host Name
              </label>
              <div className="relative">
                <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#567C8E]" aria-hidden="true" />
                <input
                  id="settle-bill-guest-name"
                  type="text"
                  required
                  value={guestName}
                  onChange={(e) => setGuestName(e.target.value)}
                  placeholder="Enter customer name"
                  className="tcn-input pl-9 font-medium"
                />
              </div>
            </div>

            <div>
              <label htmlFor="settle-bill-guest-phone" className="block text-[12px] font-medium text-[#567C8E] mb-1">
                Mobile / Phone Number
              </label>
              <div className="relative">
                <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#567C8E]" aria-hidden="true" />
                <input
                  id="settle-bill-guest-phone"
                  type="tel"
                  inputMode="tel"
                  value={guestPhone}
                  onChange={(e) => setGuestPhone(e.target.value)}
                  placeholder="e.g. 9876543210"
                  className="tcn-input pl-9 font-mono tabular-nums font-medium"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Itemized Folio Details (Interactive with Remove & Add) */}
        <div className="bg-[#EAF5FC] border border-[#E2F0F9] rounded-[8px] p-3.5 sm:p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs pb-2 border-b border-[#E2F0F9]">
            <span className="font-semibold text-[#10243A] flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-[#0F7B4B]" aria-hidden="true" /> Game Session &amp; Table Charge
            </span>
            <span className="text-[#567C8E] font-mono text-[12px] font-medium tabular-nums">
              {formatTimeOnly(session.startTime)} → {formatTimeOnly(sessionEndTime)}
            </span>
          </div>

          {/* Table Charge (Frozen duration + Overtime + Extra Player fee) */}
          <div className="space-y-1.5 text-xs">
            <div className="flex justify-between items-center gap-2">
              <div className="min-w-0">
                <div className="font-semibold text-[13px] text-[#10243A]">
                  {isExact
                    ? `${table.name} (${formatDurationHMS(folio.elapsedSeconds)} exact)`
                    : `${table.name} (${folio.billedMinutes} mins @ ₹${(session.ratePerMinute ?? folio.ratePerMinute ?? (session.ratePerHour / 60)).toFixed(2)}/min)`}
                </div>
                <div className="text-[12px] text-[#567C8E] font-mono tabular-nums">
                  {isExact
                    ? `${formatINR(session.ratePerHour)}/hr · ${folio.elapsedSeconds}s exact · 0s grace`
                    : `${formatINR(session.ratePerHour)}/hr · Total: ${folio.billedMinutes} mins`}
                  {folio.overtimeMinutes > 0 && (
                    <span className="ml-1.5 text-[#1769AA] font-semibold">
                      (+{folio.overtimeMinutes}m overtime · +{formatINR(folio.overtimeCharge, isExact)})
                    </span>
                  )}
                </div>
              </div>
              <span className="font-mono tabular-nums font-bold text-[#0F7B4B] text-sm shrink-0">
                {formatINR(folio.baseTableCharge, isExact)}
              </span>
            </div>

            {folio.extraPlayers > 0 && (
              <div className="flex justify-between items-center gap-2 pt-1.5 border-t border-dashed border-[#E2F0F9]">
                <div className="text-[12px] text-[#1769AA] font-medium">
                  Extra Players ({folio.extraPlayers} above 4 × ₹30)
                </div>
                <span className="font-mono tabular-nums font-semibold text-[#1769AA]">
                  +{formatINR(folio.extraPlayerFee)}
                </span>
              </div>
            )}
          </div>

          {/* Consumables & Beverages List (With 44px Remove & Quantity Adjusters) */}
          <div className="pt-2 border-t border-[#E2F0F9] space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-[12px] font-semibold text-[#567C8E] uppercase tracking-wider flex items-center gap-1.5">
                <CupSoda className="w-3.5 h-3.5 text-[#0F7B4B]" aria-hidden="true" /> Beverages &amp; Café ({itemsList.length})
              </span>
              <div className="flex items-center gap-2">
                <span className="text-[12px] text-[#567C8E] font-mono tabular-nums">
                  Tab: {formatINR(currentCafeTotal)}
                </span>
                <button
                  type="button"
                  onClick={() => setIsCafeSheetOpen(true)}
                  className="min-h-[44px] px-3 rounded-[6px] bg-[#FFFFFF] border border-[#E2F0F9] [@media(hover:hover)]:hover:bg-[#EAF5FC] text-[12px] font-semibold text-[#0F7B4B] flex items-center gap-1.5 transition-colors whitespace-nowrap"
                  title="Open full Café Items sheet to manage drinks and snacks"
                >
                  <Utensils className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Café Items</span>
                </button>
              </div>
            </div>

            {itemsList.length === 0 ? (
              <div className="text-[12px] text-[#567C8E] py-3 bg-[#FFFFFF] rounded-[6px] p-2.5 text-center border border-dashed border-[#E2F0F9]">
                No beverages or food items attached yet. You can add extra items below.
              </div>
            ) : (
              <div className="space-y-1.5 bg-[#FFFFFF] rounded-[6px] p-2.5 border border-[#E2F0F9] max-h-48 overflow-y-auto">
                {itemsList.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 text-xs text-[#10243A] p-1.5 rounded-[6px] [@media(hover:hover)]:hover:bg-[#EAF5FC] transition-colors"
                  >
                    <div className="flex items-center gap-2 flex-1 min-w-0">
                      <span className="font-semibold text-[13px] truncate">{item.name}</span>
                      <span className="text-[12px] text-[#567C8E] font-mono tabular-nums">
                        @{formatINR(item.price)}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {/* Quantity Controls (44x44px + 8px gap) */}
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleUpdateQty(item.id, -1)}
                          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-[6px] bg-[#EAF5FC] border border-[#E2F0F9] [@media(hover:hover)]:hover:bg-[#FFFFFF] text-[#10243A] transition-colors"
                          title="Decrease quantity"
                          aria-label={`Decrease ${item.name} quantity`}
                        >
                          <Minus className="w-4 h-4" aria-hidden="true" />
                        </button>
                        <span className="w-6 text-center font-mono tabular-nums font-bold text-[13px]">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleUpdateQty(item.id, 1)}
                          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-[6px] bg-[#EAF5FC] border border-[#E2F0F9] [@media(hover:hover)]:hover:bg-[#FFFFFF] text-[#10243A] transition-colors"
                          title="Increase quantity"
                          aria-label={`Increase ${item.name} quantity`}
                        >
                          <Plus className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>

                      {/* Line Total */}
                      <span className="font-mono tabular-nums font-semibold text-[#10243A] w-14 text-right text-[13px]">
                        {formatINR(item.price * item.quantity)}
                      </span>

                      {/* Remove Entry Button */}
                      <button
                        type="button"
                        onClick={() => handleRemoveItem(item.id)}
                        className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[#C53045] bg-[#E5485D]/12 border border-[#E5485D]/30 [@media(hover:hover)]:hover:bg-[#E5485D] [@media(hover:hover)]:hover:text-white rounded-[6px] transition-colors"
                        title="Remove this entry from bill"
                        aria-label={`Remove ${item.name} from bill`}
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Quick-Add Extra Item / Beverage / Bottle Section */}
          <div className="pt-2 border-t border-[#E2F0F9]">
            {!showCustomItemRow ? (
              <div className="space-y-2">
                <div className="text-[12px] font-semibold text-[#10243A] flex flex-wrap items-center justify-between gap-2">
                  <span>+ Add Extra Bottle / Beverage / Snack to Bill</span>
                  <button
                    type="button"
                    onClick={() => setShowCustomItemRow(true)}
                    className="min-h-[44px] px-2.5 text-[#0F7B4B] hover:underline font-medium text-[12px] rounded-[6px]"
                  >
                    Custom item not in menu?
                  </button>
                </div>
                <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
                  <select
                    id="settle-bill-menu-select"
                    aria-label="Add café item from menu"
                    value={selectedMenuItemId}
                    onChange={(e) => setSelectedMenuItemId(e.target.value)}
                    className="tcn-input flex-1"
                  >
                    <option value="">-- Choose item from café menu --</option>
                    {menu
                      .filter((m) => m.isAvailable)
                      .map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name} ({m.category}) — {formatINR(m.price)}
                        </option>
                      ))}
                  </select>

                  <div className="flex items-center gap-2 shrink-0">
                    <label htmlFor="settle-bill-menu-qty" className="text-[12px] text-[#567C8E] font-medium">Qty:</label>
                    <input
                      id="settle-bill-menu-qty"
                      type="number"
                      min="1"
                      max="50"
                      value={addQuantity}
                      onChange={(e) => setAddQuantity(Math.max(1, parseInt(e.target.value, 10) || 1))}
                      className="tcn-input w-16 text-center font-mono tabular-nums font-bold px-2"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => handleAddFromMenu()}
                    disabled={!selectedMenuItemId}
                    className="min-h-[44px] px-3.5 bg-[#FFFFFF] border border-[#E2F0F9] [@media(hover:hover)]:hover:bg-[#EAF5FC] disabled:opacity-40 text-[12px] font-semibold text-[#10243A] rounded-[8px] flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                  >
                    <Plus className="w-4 h-4 text-[#0F7B4B]" aria-hidden="true" /> Add Item
                  </button>
                </div>
              </div>
            ) : (
              <div className="bg-[#FFFFFF] border border-[#E2F0F9] rounded-[8px] p-3 space-y-2.5">
                <div className="flex items-center justify-between text-[12px] font-semibold text-[#10243A]">
                  <span>Add Custom Off-Menu Item (e.g. Bottle, Juice)</span>
                  <button
                    type="button"
                    onClick={() => setShowCustomItemRow(false)}
                    className="min-h-[44px] px-2.5 text-[#567C8E] hover:text-[#10243A] text-[12px] rounded-[6px]"
                  >
                    Cancel
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    id="settle-bill-custom-item-name"
                    type="text"
                    aria-label="Custom off-menu item name"
                    value={customItemName}
                    onChange={(e) => setCustomItemName(e.target.value)}
                    placeholder="Item Name (e.g. Extra Bottle)"
                    className="tcn-input"
                  />
                  <input
                    id="settle-bill-custom-item-price"
                    type="number"
                    inputMode="decimal"
                    min="0"
                    aria-label="Custom off-menu item price"
                    value={customItemPrice}
                    onChange={(e) => setCustomItemPrice(e.target.value === '' ? '' : Number(e.target.value))}
                    placeholder="Price (₹)"
                    className="tcn-input font-mono tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomItem}
                    className="min-h-[44px] bg-[#1769AA] [@media(hover:hover)]:hover:bg-[#10243A] text-white rounded-[8px] text-[12px] font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
                  >
                    <Plus className="w-4 h-4" aria-hidden="true" /> Add to Tab
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Subtotal Display */}
          <div className="pt-2 border-t border-[#E2F0F9] flex justify-between text-[13px] font-semibold text-[#10243A]">
            <span>{itemsList.length > 0 ? 'Subtotal (Table + Beverages)' : 'Subtotal (Table Time)'}</span>
            <span className="font-mono tabular-nums font-bold text-sm text-[#10243A]">
              {formatINR(calculatedSubtotal, isExact)}
            </span>
          </div>

          {/* Tier Discount Display */}
          {folio.tierDiscountAmount > 0 && (
            <div className="flex justify-between text-[12px] text-[#0F7B4B] font-semibold">
              <span className="flex items-center gap-1">
                <Tag className="w-3.5 h-3.5 text-[#0F7B4B]" aria-hidden="true" /> Member Tier Benefit ({customer?.tier?.toUpperCase()})
              </span>
              <span className="font-mono tabular-nums font-bold">- {formatINR(folio.tierDiscountAmount)}</span>
            </div>
          )}

          {/* Custom Discount Input */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
            <input
              id="settle-bill-custom-discount"
              type="number"
              inputMode="decimal"
              min="0"
              max={calculatedSubtotal}
              aria-label="Custom discount amount in rupees"
              value={customDiscount || ''}
              onChange={(e) => setCustomDiscount(Number(e.target.value))}
              placeholder="Custom discount (₹)"
              className="tcn-input w-full sm:w-1/2 font-mono tabular-nums"
            />
            <input
              id="settle-bill-discount-reason"
              type="text"
              aria-label="Discount reason"
              value={discountReason}
              onChange={(e) => setDiscountReason(e.target.value)}
              placeholder="Discount reason (e.g. Regular guest)"
              className="tcn-input flex-1"
            />
          </div>

          {/* Grand Total */}
          <div className="pt-2 border-t border-[#E2F0F9]">
            <div className="flex justify-between items-center text-sm font-semibold gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[#10243A]">Final Amount to Collect</span>
                <button
                  type="button"
                  onClick={() => {
                    setEditAmountInput(amountOverride !== null ? amountOverride : standardFinalTotal);
                    setAmountOverrideReason(amountOverrideReason || '');
                    setAdminPinInput('');
                    setEditPinError(null);
                    setIsSettling(false);
                    isSettlingRef.current = false;
                    settledOrDeletedRef.current = false;
                    setIsEditLiveAmountOpen(true);
                  }}
                  className="min-h-[44px] inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#0F7B4B] bg-[#EAF5FC] [@media(hover:hover)]:hover:bg-[#1769AA]/20 px-3 rounded-[6px] border border-[#16A765]/30 transition-colors"
                  title="Edit final settlement amount (Admin PIN required)"
                >
                  <FileEdit className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Edit Bill</span>
                </button>
                {amountOverride !== null && (
                  <button
                    type="button"
                    onClick={() => setAmountOverride(null)}
                    className="min-h-[44px] text-[12px] text-[#0F7B4B] hover:text-[#C53045] font-mono tabular-nums font-bold bg-[#16A765]/10 px-2.5 rounded-[6px] border border-[#16A765]/30"
                    title="Click to reset to standard calculated total"
                  >
                    Adjusted: {formatINR(amountOverride)} ✕
                  </button>
                )}
              </div>
              <span className="text-xl font-mono tabular-nums text-[#0F7B4B] font-bold shrink-0">
                {formatINR(finalTotal, isExact)}
              </span>
            </div>
          </div>
        </div>

        {/* Payment Methods & Collection Status */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="block text-[12px] font-semibold text-[#567C8E] uppercase tracking-wider">
              Payment Status &amp; Mode
            </label>
            <div className="inline-flex bg-[#E2F0F9] p-0.5 rounded-[8px] border border-[#E2F0F9] gap-0.5">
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
                      setPartialPaidInput(String(Math.floor(finalTotal / 2)));
                    }
                    setSettleError(null);
                  }}
                  className={`px-2.5 py-1 rounded-[6px] text-[11px] font-semibold transition-colors ${
                    paymentTiming === opt.id
                      ? opt.id === 'unpaid'
                        ? 'bg-[#1769AA]/25 text-[#1769AA]'
                        : 'bg-[#1769AA] text-[#FFFFFF]'
                      : 'text-[#567C8E] hover:text-[#10243A]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {paymentTiming === 'partial' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 bg-[#E2F0F9] border border-[#E2F0F9] rounded-[8px] p-3 text-[12px]">
              <div>
                <label htmlFor="settle-bill-partial-paid" className="block text-[11px] text-[#567C8E] mb-1">
                  Amount Paid Now (₹)
                </label>
                <input
                  id="settle-bill-partial-paid"
                  type="number"
                  step={isExact ? '0.01' : '1'}
                  min={isExact ? 0.01 : 1}
                  max={isExact ? Math.max(0, (toPaise(finalTotal) - 1) / 100) : Math.max(0, finalTotal - 1)}
                  value={partialPaidInput}
                  onChange={(e) => setPartialPaidInput(e.target.value)}
                  className="tcn-input font-mono font-bold"
                />
              </div>
              <div className="flex flex-col justify-center sm:items-end">
                <span className="text-[11px] text-[#567C8E]">Remaining Balance</span>
                <span className="font-mono font-bold text-[#1769AA] text-[16px]">
                  {formatINR(remainingBalance, isExact)}
                </span>
              </div>
            </div>
          )}

          {paymentTiming === 'unpaid' && (
            <div className="bg-[#1769AA]/10 border border-[#1769AA]/35 rounded-[8px] px-3 py-2 text-[12px] text-[#1769AA] flex items-center justify-between gap-2">
              <span>Invoice will be saved as <strong>PENDING / UNPAID</strong>.</span>
              <span className="font-mono font-bold shrink-0">Due: {formatINR(finalTotal, isExact)}</span>
            </div>
          )}

          {paymentTiming !== 'unpaid' && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {paymentOptions.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setPaymentMethod(opt.id);
                    setUpiConfirmed(false);
                    setSettleError(null);
                  }}
                  aria-pressed={paymentMethod === opt.id}
                  className={`p-3 rounded-[8px] text-left flex items-center gap-2 transition-colors duration-150 min-h-[44px] active:scale-[0.98] ${
                    paymentMethod === opt.id
                      ? 'border-2 border-[#16A765]/50 bg-[#EAF5FC] text-[#0F7B4B] font-semibold'
                      : 'border border-[#E2F0F9] bg-[#FFFFFF] text-[#10243A] [@media(hover:hover)]:hover:bg-[#10243A]/[0.04]'
                  }`}
                >
                  {opt.icon}
                  <span className="text-[12px] font-medium whitespace-nowrap">{opt.label}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Split Payment Share Inputs */}
        {paymentTiming !== 'unpaid' && paymentMethod === 'split' && (
          <div className="bg-[#EAF5FC] border border-[#E2F0F9] rounded-[8px] p-3 space-y-2">
            <div className="text-xs font-semibold text-[#10243A]">Enter Split Breakdown</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label htmlFor="settle-bill-cash-share" className="block text-[12px] text-[#567C8E] mb-1 font-medium">Cash Share (₹)</label>
                <input
                  id="settle-bill-cash-share"
                  type="number"
                  inputMode="decimal"
                  step={isExact ? '0.01' : '1'}
                  min={0}
                  value={cashShare || ''}
                  onChange={(e) => setCashShare(Number(e.target.value))}
                  placeholder="Enter cash share"
                  className="tcn-input font-mono tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="settle-bill-upi-share" className="block text-[12px] text-[#567C8E] mb-1 font-medium">UPI Share (₹)</label>
                <input
                  id="settle-bill-upi-share"
                  type="number"
                  inputMode="decimal"
                  step={isExact ? '0.01' : '1'}
                  min={0}
                  value={upiShare || ''}
                  onChange={(e) => setUpiShare(Number(e.target.value))}
                  placeholder="Enter UPI share"
                  className="tcn-input font-mono tabular-nums"
                />
              </div>
            </div>
            <div className="text-[12px] text-[#567C8E] flex justify-between pt-1 font-medium">
              <span>Remaining to allocate:</span>
              <span className={`font-mono tabular-nums font-bold ${toPaise(amountPaidNow) - splitSumPaise === 0 ? 'text-[#0F7B4B]' : 'text-[#C53045]'}`}>
                {formatINR((toPaise(amountPaidNow) - splitSumPaise) / 100, isExact)}
              </span>
            </div>
          </div>
        )}

        {/* UPI Reference & Receipt Confirmation */}
        {paymentTiming !== 'unpaid' && (paymentMethod === 'upi' || paymentMethod === 'split') && (
          <div className="space-y-2">
            <div>
              <label htmlFor="settle-bill-upi-ref" className="block text-[11px] font-medium text-[#567C8E] mb-1">
                UPI Transaction Reference / UTR (Optional)
              </label>
              <input
                id="settle-bill-upi-ref"
                type="text"
                value={upiRef}
                onChange={(e) => setUpiRef(e.target.value)}
                placeholder="e.g. 435198234012"
                className="tcn-input font-mono"
              />
            </div>
            {needsUpiConfirm && (
              <label className="flex items-start gap-2 text-[12px] text-[#10243A] bg-[#1769AA]/10 border border-[#1769AA]/35 rounded-[8px] p-2.5 cursor-pointer">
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

        {/* Member Wallet Balance Check */}
        {paymentMethod === 'wallet' && customer && (
          <div className="p-3 bg-[#1769AA]/24 border border-[#16A765]/30 rounded-[8px] flex items-center justify-between text-xs gap-2">
            <div>
              <div className="text-[#10243A] font-medium">Available Member Credit</div>
              <div className="text-[#0F7B4B] font-mono tabular-nums font-bold text-sm">
                {formatINR(customer.walletBalance)}
              </div>
            </div>
            {customer.walletBalance < finalTotal ? (
              <span className="text-[#C53045] text-[12px] font-semibold">Insufficient Balance</span>
            ) : (
              <span className="text-[#0F7B4B] text-[12px] font-semibold flex items-center gap-1">
                <Check className="w-4 h-4 text-[#0F7B4B]" aria-hidden="true" /> Sufficient Credit
              </span>
            )}
          </div>
        )}
      </form>
    </Modal>

    {/* Interactive Café Items Sheet */}
    <TableCafeItemsModal
      table={table}
      session={session}
      isOpen={isCafeSheetOpen}
      onClose={() => {
        setIsCafeSheetOpen(false);
        const updatedFolio = getPendingFolioForTable(table.id);
        if (updatedFolio) {
          setItemsList(
            updatedFolio.cafeItems.map((item, idx) => ({
              id: `folio_${idx}_${Date.now()}`,
              name: item.name,
              price: item.price,
              quantity: item.quantity,
            }))
          );
        }
      }}
    />

    {/* Live Session Bill Amount Override Modal */}
    {isEditLiveAmountOpen && (
      <Modal
        isOpen={isEditLiveAmountOpen}
        onClose={() => setIsEditLiveAmountOpen(false)}
        title="Edit Live Bill Amount"
        maxWidth="md"
        footer={
          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 w-full">
            <Button
              type="button"
              variant="secondary"
              size="md"
              onClick={() => setIsEditLiveAmountOpen(false)}
              className="w-full sm:w-auto"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="settle-bill-override-form"
              variant="primary"
              size="md"
              disabled={adminPinInput.length !== 4 || !amountOverrideReason.trim() || editAmountInput === ''}
              icon={<ShieldCheck className="w-4 h-4" aria-hidden="true" />}
              className="w-full sm:w-auto"
            >
              Apply Override
            </Button>
          </div>
        }
      >
        <form
          id="settle-bill-override-form"
          onSubmit={async (e) => {
            e.preventDefault();
            setEditPinError(null);
            setIsSettling(false);
            isSettlingRef.current = false;
            settledOrDeletedRef.current = false;
            const amt = Number(editAmountInput);
            if (isNaN(amt) || amt < 0) {
              setEditPinError('Please enter a valid positive amount.');
              return;
            }
            if (!amountOverrideReason.trim()) {
              setEditPinError('Please enter a reason for adjusting the bill amount.');
              return;
            }
            if (!(await verifyAdminPin(adminPinInput.trim()))) {
              setEditPinError('Incorrect Admin PIN. Access denied.');
              return;
            }
            setAmountOverride(amt);
            setIsEditLiveAmountOpen(false);
            success(`Final amount set to ${formatINR(amt)}.`, 'Amount Overridden');
          }}
          className="space-y-4"
        >
          <div className="bg-[#EAF5FC] border border-[#E2F0F9] rounded-[8px] p-3 text-xs space-y-1">
            <div className="flex justify-between items-center text-[#567C8E]">
              <span>Table: <strong className="text-[#10243A]">{table.name}</strong></span>
              <span>Calculated Total: <strong className="text-[#10243A] font-mono tabular-nums">{formatINR(standardFinalTotal)}</strong></span>
            </div>
            <p className="text-[12px] text-[#567C8E]">
              Only the final settlement amount will be overridden. Time and café tab items remain logged.
            </p>
          </div>

          <div>
            <label htmlFor="settle-bill-override-total" className="block text-[12px] font-semibold text-[#10243A] mb-1.5">
              New Settlement Total (₹) <span className="text-[#C53045]">*</span>
            </label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-[#567C8E] font-mono" aria-hidden="true">₹</span>
              <input
                id="settle-bill-override-total"
                type="number"
                inputMode="decimal"
                min="0"
                step="1"
                required
                value={editAmountInput}
                onChange={(e) => setEditAmountInput(e.target.value === '' ? '' : Number(e.target.value))}
                className="tcn-input pl-7 font-mono tabular-nums font-bold"
                placeholder="Enter adjusted final total"
              />
            </div>
          </div>

          <div>
            <label htmlFor="settle-bill-override-reason" className="block text-[12px] font-semibold text-[#10243A] mb-1.5">
              Reason for Adjustment <span className="text-[#C53045]">*</span>
            </label>
            <input
              id="settle-bill-override-reason"
              type="text"
              required
              value={amountOverrideReason}
              onChange={(e) => setAmountOverrideReason(e.target.value)}
              placeholder="e.g. VIP courtesy / bill dispute settled"
              className="tcn-input"
            />
          </div>

          <div>
            <label htmlFor="settle-bill-override-pin" className="block text-[12px] font-semibold text-[#10243A] mb-1.5 flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-[#0F7B4B]" aria-hidden="true" /> Admin Authorization PIN <span className="text-[#C53045]">*</span>
              </span>
              <span className="text-[12px] text-[#567C8E] font-medium">Admin Required</span>
            </label>
            <input
              id="settle-bill-override-pin"
              type="password"
              inputMode="numeric"
              maxLength={4}
              required
              value={adminPinInput}
              onChange={(e) => setAdminPinInput(e.target.value.replace(/\D/g, ''))}
              placeholder="Enter 4-digit Admin PIN"
              className="tcn-input text-center tracking-[0.5em] font-mono tabular-nums font-bold"
            />
          </div>

          {editPinError && (
            <div role="alert" className="text-[12px] text-[#C53045] font-semibold bg-[#E5485D]/12 p-2.5 rounded-[6px] border border-[#E5485D]/30">
              {editPinError}
            </div>
          )}
        </form>
      </Modal>
    )}

    {/* Soft Delete Session Modal */}
    {isDeletingSession && session && table && (
      <AdminDeleteConfirmModal
        isOpen={isDeletingSession}
        onClose={() => setIsDeletingSession(false)}
        title={`Delete Session - ${table.name}`}
        entityType="session"
        itemDetails={`${table.name} (${table.type.toUpperCase()}) · Guest: ${session.primaryCustomerName} · Started: ${formatTimeOnly(session.startTime)}`}
        onConfirm={async (reason, pin) => {
          const res = await softDeleteSession(
            session.id,
            reason,
            pin,
            currentUser?.name || 'Administrator'
          );
          if (res.success) {
            settledOrDeletedRef.current = true;
            onClose();
          }
          return res;
        }}
      />
    )}
    </>
  );
};
