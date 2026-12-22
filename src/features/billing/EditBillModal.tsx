import React, { useState, useEffect, useMemo } from 'react';
import { Bill, BillLineItem, PaymentMethod, SplitPaymentShare } from '../../types/billing.types';
import { Modal } from '../../components/ui/Modal';
import { Button } from '../../components/ui/Button';
import { formatINR, formatDateTime, getLocalDateString } from '../../utils/formatters';
import { useBilling } from '../../context/BillingContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  Plus,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Clock,
  Split,
  RotateCcw,
} from 'lucide-react';

interface EditBillModalProps {
  bill: Bill | null;
  isOpen: boolean;
  onClose: () => void;
  onSaved?: (updatedBill: Bill) => void;
}

interface DraftLineItem {
  id: string;
  type: BillLineItem['type'];
  title: string;
  subtitle: string;
  quantityStr: string;
  unitPriceStr: string;
}

interface DraftSplitShare {
  method: Exclude<PaymentMethod, 'split'>;
  amountStr: string;
}

function toLocalDateAndTime(isoString?: string): { dateStr: string; timeStr: string } {
  const d = isoString ? new Date(isoString) : new Date();
  if (Number.isNaN(d.getTime())) {
    const now = new Date();
    return {
      dateStr: getLocalDateString(now),
      timeStr: `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`,
    };
  }
  return {
    dateStr: getLocalDateString(d),
    timeStr: `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`,
  };
}

function combineLocalDateAndTime(dateStr: string, timeStr: string): string | null {
  if (!dateStr) return null;
  const safeTime = timeStr && /^\d{2}:\d{2}/.test(timeStr) ? timeStr : '12:00';
  const parsed = new Date(`${dateStr}T${safeTime}:00`);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
}

const PAYMENT_OPTIONS: { value: PaymentMethod; label: string }[] = [
  { value: 'cash', label: 'Cash' },
  { value: 'upi', label: 'UPI' },
  { value: 'card', label: 'Card' },
  { value: 'wallet', label: 'Wallet' },
  { value: 'split', label: 'Split' },
];

const STATUS_OPTIONS: { value: Bill['status']; label: string }[] = [
  { value: 'settled', label: 'Settled' },
  { value: 'pending', label: 'Pending' },
  { value: 'voided', label: 'Voided' },
];

export const EditBillModal: React.FC<EditBillModalProps> = ({
  bill,
  isOpen,
  onClose,
  onSaved,
}) => {
  const { updateBill } = useBilling();
  const { currentUser, isAdmin } = useAuth();
  const { addToast } = useToast();
  const [adminPin, setAdminPin] = useState('');

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [tableName, setTableName] = useState('');
  const [settledByStaff, setSettledByStaff] = useState('');
  const [billDate, setBillDate] = useState('');
  const [billTime, setBillTime] = useState('');
  const [items, setItems] = useState<DraftLineItem[]>([]);
  const [discountAmountStr, setDiscountAmountStr] = useState('0');
  const [discountReason, setDiscountReason] = useState('');
  const [taxGstAmountStr, setTaxGstAmountStr] = useState('0');
  const [manualFinalTotalStr, setManualFinalTotalStr] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [splitShares, setSplitShares] = useState<DraftSplitShare[]>([
    { method: 'cash', amountStr: '0' },
    { method: 'upi', amountStr: '0' },
  ]);
  const [status, setStatus] = useState<Bill['status']>('settled');
  const [notes, setNotes] = useState('');
  const [editReason, setEditReason] = useState('');

  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  // Sync draft form whenever modal opens or bill updates
  useEffect(() => {
    if (!bill || !isOpen) return;

    const { dateStr, timeStr } = toLocalDateAndTime(bill.settledAt || bill.createdAt);
    setCustomerName(bill.customerName || '');
    setCustomerPhone(bill.customerPhone || '');
    setTableName(bill.tableName || '');
    setSettledByStaff(bill.settledByStaff || 'Duty Cashier');
    setBillDate(dateStr);
    setBillTime(timeStr);

    const mappedItems: DraftLineItem[] = (bill.items || []).map((it, idx) => ({
      id: it.id || `li_draft_${idx}_${Date.now()}`,
      type: it.type || 'table_time',
      title: it.title || '',
      subtitle: it.subtitle || '',
      quantityStr: String(it.quantity ?? 1),
      unitPriceStr: String(it.unitPrice ?? 0),
    }));
    setItems(
      mappedItems.length > 0
        ? mappedItems
        : [
            {
              id: `li_draft_0_${Date.now()}`,
              type: 'table_time',
              title: bill.tableName || 'Table Session',
              subtitle: '',
              quantityStr: '1',
              unitPriceStr: String(bill.subtotal || bill.finalTotal || 0),
            },
          ]
    );

    setDiscountAmountStr(String(bill.discountAmount ?? 0));
    setDiscountReason(bill.discountReason || '');
    setTaxGstAmountStr(String(bill.taxGstAmount ?? 0));

    // Preserve any prior final total override only if it differs from computed arithmetic
    const itemsSubtotal = (bill.items || []).reduce(
      (sum, it) => sum + (Number(it.quantity) || 0) * (Number(it.unitPrice) || 0),
      0
    );
    const arithmeticTotal = Math.max(
      0,
      Math.round((itemsSubtotal - (bill.discountAmount || 0) + (bill.taxGstAmount || 0)) * 100) / 100
    );
    if (
      bill.items?.length > 0 &&
      Math.abs((bill.finalTotal || 0) - arithmeticTotal) > 0.01
    ) {
      setManualFinalTotalStr(String(bill.finalTotal));
    } else {
      setManualFinalTotalStr(null);
    }

    setPaymentMethod(bill.paymentMethod || 'cash');
    if (bill.paymentMethod === 'split' && bill.splitDetails && bill.splitDetails.length > 0) {
      setSplitShares(
        bill.splitDetails.map((s) => ({
          method: s.method,
          amountStr: String(s.amount),
        }))
      );
    } else {
      const half = Math.round(((bill.finalTotal || 0) / 2) * 100) / 100;
      const remainder = Math.round(((bill.finalTotal || 0) - half) * 100) / 100;
      setSplitShares([
        { method: 'cash', amountStr: String(half) },
        { method: 'upi', amountStr: String(remainder) },
      ]);
    }

    setStatus(bill.status || 'settled');
    setNotes(bill.notes || '');
    setEditReason('');
    setAdminPin('');
    setError(null);
  }, [bill, isOpen]);

  const liveTotals = useMemo(() => {
    let tableCharge = 0;
    let cafeCharge = 0;
    let subtotal = 0;

    for (const item of items) {
      const qty = Math.max(0, parseFloat(item.quantityStr) || 0);
      const unit = Math.max(0, parseFloat(item.unitPriceStr) || 0);
      const lineTotal = Math.round(qty * unit * 100) / 100;
      subtotal += lineTotal;
      if (item.type === 'table_time') {
        tableCharge += lineTotal;
      } else if (item.type === 'cafe_item') {
        cafeCharge += lineTotal;
      } else {
        tableCharge += lineTotal;
      }
    }

    subtotal = Math.round(subtotal * 100) / 100;
    tableCharge = Math.round(tableCharge * 100) / 100;
    cafeCharge = Math.round(cafeCharge * 100) / 100;

    const discount = Math.max(0, parseFloat(discountAmountStr) || 0);
    const taxGst = Math.max(0, parseFloat(taxGstAmountStr) || 0);
    const computedFinal = Math.max(0, Math.round((subtotal - discount + taxGst) * 100) / 100);

    const effectiveFinal =
      manualFinalTotalStr !== null && manualFinalTotalStr.trim() !== ''
        ? Math.max(0, parseFloat(manualFinalTotalStr) || 0)
        : computedFinal;

    return {
      tableCharge,
      cafeCharge,
      subtotal,
      discount,
      taxGst,
      computedFinal,
      finalTotal: Math.round(effectiveFinal * 100) / 100,
    };
  }, [items, discountAmountStr, taxGstAmountStr, manualFinalTotalStr]);

  const splitSum = useMemo(() => {
    return splitShares.reduce((sum, s) => sum + (parseFloat(s.amountStr) || 0), 0);
  }, [splitShares]);

  if (!bill) return null;

  const updateItemField = (id: string, patch: Partial<DraftLineItem>) => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));
    // Live-recalculate grand total whenever line items change
    if (patch.quantityStr !== undefined || patch.unitPriceStr !== undefined || patch.type !== undefined) {
      setManualFinalTotalStr(null);
    }
    setError(null);
  };

  const handleAddItem = () => {
    setItems((prev) => [
      ...prev,
      {
        id: `li_new_${Date.now()}_${Math.random().toString(36).substring(2, 5)}`,
        type: 'cafe_item',
        title: '',
        subtitle: '',
        quantityStr: '1',
        unitPriceStr: '0',
      },
    ]);
    setManualFinalTotalStr(null);
    setError(null);
  };

  const handleRemoveItem = (id: string) => {
    setItems((prev) => prev.filter((it) => it.id !== id));
    setManualFinalTotalStr(null);
    setError(null);
  };

  const applyTaxPercentage = (pct: number) => {
    const taxableBase = Math.max(0, liveTotals.subtotal - liveTotals.discount);
    const gstAmount = Math.round(((taxableBase * pct) / 100) * 100) / 100;
    setTaxGstAmountStr(String(gstAmount));
    setManualFinalTotalStr(null);
    setError(null);
  };

  const handleSplitEvenly = () => {
    if (splitShares.length === 0) return;
    const total = liveTotals.finalTotal;
    const baseShare = Math.floor((total / splitShares.length) * 100) / 100;
    const lastShare = Math.round((total - baseShare * (splitShares.length - 1)) * 100) / 100;
    setSplitShares((prev) =>
      prev.map((s, idx) => ({
        ...s,
        amountStr: String(idx === prev.length - 1 ? lastShare : baseShare),
      }))
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!customerName.trim()) {
      setError('Customer name is required.');
      return;
    }

    const combinedIso = combineLocalDateAndTime(billDate, billTime);
    if (!combinedIso) {
      setError('Please enter a valid invoice date and time.');
      return;
    }

    if (items.length === 0) {
      setError('At least one line item is required on the bill.');
      return;
    }

    const parsedItems: BillLineItem[] = [];
    for (let i = 0; i < items.length; i++) {
      const row = items[i];
      if (!row.title.trim()) {
        setError(`Line item #${i + 1} needs a title or description.`);
        return;
      }
      const qty = parseFloat(row.quantityStr);
      const price = parseFloat(row.unitPriceStr);
      if (!Number.isFinite(qty) || qty <= 0) {
        setError(`Quantity for "${row.title.trim()}" must be greater than 0.`);
        return;
      }
      if (!Number.isFinite(price) || price < 0) {
        setError(`Price for "${row.title.trim()}" cannot be negative.`);
        return;
      }
      parsedItems.push({
        id: row.id,
        type: row.type,
        title: row.title.trim(),
        subtitle: row.subtitle.trim() || undefined,
        quantity: Math.round(qty * 100) / 100,
        unitPrice: Math.round(price * 100) / 100,
        totalPrice: Math.round(qty * price * 100) / 100,
      });
    }

    const discountVal = parseFloat(discountAmountStr || '0');
    const taxVal = parseFloat(taxGstAmountStr || '0');
    if (!Number.isFinite(discountVal) || discountVal < 0) {
      setError('Discount cannot be negative.');
      return;
    }
    if (!Number.isFinite(taxVal) || taxVal < 0) {
      setError('Tax / GST amount cannot be negative.');
      return;
    }

    const finalTotalVal =
      manualFinalTotalStr !== null && manualFinalTotalStr.trim() !== ''
        ? parseFloat(manualFinalTotalStr)
        : liveTotals.computedFinal;

    if (!Number.isFinite(finalTotalVal) || finalTotalVal < 0) {
      setError('Grand total must be 0 or higher.');
      return;
    }

    let parsedSplitDetails: SplitPaymentShare[] | undefined = undefined;
    if (paymentMethod === 'split') {
      parsedSplitDetails = splitShares.map((s) => ({
        method: s.method,
        amount: Math.round((parseFloat(s.amountStr) || 0) * 100) / 100,
      }));
      const splitTotal = parsedSplitDetails.reduce((sum, s) => sum + s.amount, 0);
      if (Math.abs(splitTotal - finalTotalVal) > 0.5) {
        setError(
          `Split payments (${formatINR(splitTotal)}) must equal Grand Total (${formatINR(finalTotalVal)}).`
        );
        return;
      }
    }

    setIsSaving(true);
    const result = await updateBill(
      bill.id,
      {
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim() || undefined,
        tableName: tableName.trim() || undefined,
        settledByStaff: settledByStaff.trim() || bill.settledByStaff,
        createdAt: combinedIso,
        settledAt: status === 'settled' ? combinedIso : bill.settledAt,
        items: parsedItems,
        tableCharge: liveTotals.tableCharge,
        cafeCharge: liveTotals.cafeCharge,
        subtotal: liveTotals.subtotal,
        discountAmount: Math.round(discountVal * 100) / 100,
        discountReason: discountReason.trim() || undefined,
        taxGstAmount: Math.round(taxVal * 100) / 100,
        finalTotal: Math.round(finalTotalVal * 100) / 100,
        paymentMethod,
        splitDetails: parsedSplitDetails,
        status,
        notes: notes.trim() || undefined,
      },
      {
        changedBy: currentUser?.name || settledByStaff.trim() || 'Manager',
        reason: editReason.trim() || 'Invoice updated',
        adminPin: adminPin.trim() || undefined,
      }
    );
    setIsSaving(false);

    if (!result.success || !result.bill) {
      const msg = result.error || 'Could not update invoice.';
      setError(msg);
      addToast({ type: 'error', title: 'Update Failed', message: msg });
      return;
    }

    if (result.error) {
      addToast({
        type: 'info',
        title: `Invoice #${bill.invoiceNumber} saved locally`,
        message: result.error,
      });
    } else {
      addToast({
        type: 'success',
        title: `Invoice #${bill.invoiceNumber} updated`,
        message: 'Changes recalculated and saved in place.',
      });
    }

    onSaved?.(result.bill);
    onClose();
  };

  const formId = 'edit-bill-form';

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Edit Invoice #${bill.invoiceNumber}`}
      subtitle="Update any field — totals recalculate live and save in place"
      maxWidth="2xl"
      footer={
        <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 w-full">
          <Button
            type="button"
            variant="secondary"
            size="md"
            onClick={onClose}
            className="w-full sm:w-auto"
          >
            Cancel
          </Button>
          <Button
            type="submit"
            form={formId}
            variant="primary"
            size="md"
            disabled={isSaving}
            className="w-full sm:w-auto"
          >
            {isSaving ? 'Saving Changes...' : 'Save Updated Invoice'}
          </Button>
        </div>
      }
    >
      <form id={formId} onSubmit={handleSubmit} className="space-y-5 text-sm">
        {/* Timestamps Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 bg-[#1D2421] border border-[#26302C] rounded-[8px] px-3.5 py-2.5 text-[12px] text-[#9AA8A1]">
          <div className="flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-[#9AA8A1]" aria-hidden="true" />
            <span>Created: {formatDateTime(bill.createdAt)}</span>
          </div>
          {bill.updatedAt && (
            <div className="flex items-center gap-1.5 text-[#4ADE80] font-semibold">
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Updated: {formatDateTime(bill.updatedAt)}</span>
            </div>
          )}
        </div>

        {/* Validation / Server Error */}
        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 bg-[#EF4444]/12 border border-[#EF4444]/30 rounded-[8px] p-3 text-[12px] font-medium text-[#FCA5A5]"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {/* Section 1: Customer & Invoice Meta */}
        <div className="bg-[#161B19] border border-[#26302C] rounded-[8px] p-4 space-y-3">
          <h4 className="text-[13px] font-medium text-[#F1F5F3]">Customer & Invoice Details</h4>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="ebm-cust-name" className="block text-[12px] text-[#9AA8A1] mb-1">
                Customer Name *
              </label>
              <input
                id="ebm-cust-name"
                type="text"
                required
                value={customerName}
                onChange={(e) => {
                  setCustomerName(e.target.value);
                  setError(null);
                }}
                placeholder="Customer or player name"
                className="tcn-input"
              />
            </div>

            <div>
              <label htmlFor="ebm-cust-phone" className="block text-[12px] text-[#9AA8A1] mb-1">
                Phone Number
              </label>
              <input
                id="ebm-cust-phone"
                type="tel"
                inputMode="tel"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="10-digit mobile number"
                className="tcn-input font-mono tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="ebm-bill-date" className="block text-[12px] text-[#9AA8A1] mb-1">
                Invoice Date *
              </label>
              <input
                id="ebm-bill-date"
                type="date"
                required
                value={billDate}
                onChange={(e) => {
                  setBillDate(e.target.value);
                  setError(null);
                }}
                className="tcn-input font-mono tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="ebm-bill-time" className="block text-[12px] text-[#9AA8A1] mb-1">
                Invoice Time *
              </label>
              <input
                id="ebm-bill-time"
                type="time"
                required
                value={billTime}
                onChange={(e) => {
                  setBillTime(e.target.value);
                  setError(null);
                }}
                className="tcn-input font-mono tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="ebm-table-name" className="block text-[12px] text-[#9AA8A1] mb-1">
                Table / Order Label
              </label>
              <input
                id="ebm-table-name"
                type="text"
                value={tableName}
                onChange={(e) => setTableName(e.target.value)}
                placeholder="e.g., Table 1 or Café Order"
                className="tcn-input"
              />
            </div>

            <div>
              <label htmlFor="ebm-cashier-name" className="block text-[12px] text-[#9AA8A1] mb-1">
                Cashier / Staff
              </label>
              <input
                id="ebm-cashier-name"
                type="text"
                value={settledByStaff}
                onChange={(e) => setSettledByStaff(e.target.value)}
                placeholder="Staff name"
                className="tcn-input"
              />
            </div>
          </div>
        </div>

        {/* Section 2: Editable Line Items */}
        <div className="bg-[#161B19] border border-[#26302C] rounded-[8px] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-[13px] font-medium text-[#F1F5F3]">
              Line Items ({items.length})
            </h4>
            <button
              type="button"
              onClick={handleAddItem}
              className="min-h-[44px] px-3 rounded-[6px] bg-[#1D2421] hover:bg-[#EAEBF0] border border-[#26302C] text-[12px] font-medium text-[#F1F5F3] inline-flex items-center gap-1.5 transition-colors"
            >
              <Plus className="w-3.5 h-3.5 text-[#4ADE80]" />
              <span>Add Item</span>
            </button>
          </div>

          <div className="space-y-3">
            {items.map((item, idx) => {
              const qty = parseFloat(item.quantityStr) || 0;
              const unit = parseFloat(item.unitPriceStr) || 0;
              const lineTotal = Math.round(qty * unit * 100) / 100;

              return (
                <div
                  key={item.id}
                  className="bg-[#1D2421] border border-[#26302C] rounded-[8px] p-3 space-y-2.5"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-start">
                    <div className="sm:col-span-5">
                      <label htmlFor={`ebm-item-title-${item.id}`} className="block text-[12px] text-[#9AA8A1] mb-1">
                        Item #{idx + 1} Description *
                      </label>
                      <input
                        id={`ebm-item-title-${item.id}`}
                        type="text"
                        required
                        value={item.title}
                        onChange={(e) => updateItemField(item.id, { title: e.target.value })}
                        placeholder="Item or service name"
                        className="tcn-input"
                      />
                    </div>

                    <div className="sm:col-span-3">
                      <label htmlFor={`ebm-item-cat-${item.id}`} className="block text-[12px] text-[#9AA8A1] mb-1">
                        Category
                      </label>
                      <select
                        id={`ebm-item-cat-${item.id}`}
                        value={item.type}
                        onChange={(e) =>
                          updateItemField(item.id, {
                            type: e.target.value as BillLineItem['type'],
                          })
                        }
                        className="tcn-input"
                      >
                        <option value="table_time">Table Time</option>
                        <option value="cafe_item">Café Item</option>
                        <option value="surcharge">Surcharge</option>
                      </select>
                    </div>

                    <div className="grid grid-cols-2 sm:col-span-4 gap-2">
                      <div>
                        <label htmlFor={`ebm-item-qty-${item.id}`} className="block text-[12px] text-[#9AA8A1] mb-1">
                          Qty *
                        </label>
                        <input
                          id={`ebm-item-qty-${item.id}`}
                          type="number"
                          step="any"
                          min="0.01"
                          required
                          value={item.quantityStr}
                          onChange={(e) => updateItemField(item.id, { quantityStr: e.target.value })}
                          className="tcn-input font-mono tabular-nums"
                        />
                      </div>

                      <div>
                        <label htmlFor={`ebm-item-price-${item.id}`} className="block text-[12px] text-[#9AA8A1] mb-1">
                          Price (₹) *
                        </label>
                        <input
                          id={`ebm-item-price-${item.id}`}
                          type="number"
                          step="any"
                          min="0"
                          required
                          value={item.unitPriceStr}
                          onChange={(e) => updateItemField(item.id, { unitPriceStr: e.target.value })}
                          className="tcn-input font-mono tabular-nums"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
                    <input
                      id={`ebm-item-sub-${item.id}`}
                      type="text"
                      aria-label={`Item ${idx + 1} subtitle or rate details`}
                      value={item.subtitle}
                      onChange={(e) => updateItemField(item.id, { subtitle: e.target.value })}
                      placeholder="Optional subtitle (e.g., duration or rate)"
                      className="tcn-input flex-1 text-[#9AA8A1]"
                    />

                    <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                      <span className="text-[12px] text-[#9AA8A1] font-mono">
                        Total: <strong className="text-[#F1F5F3] font-medium">{formatINR(lineTotal)}</strong>
                      </span>

                      <button
                        type="button"
                        onClick={() => handleRemoveItem(item.id)}
                        disabled={items.length <= 1}
                        title="Remove line item"
                        aria-label={`Remove line item ${item.title || idx + 1}`}
                        className="min-w-[44px] min-h-[44px] rounded-[6px] border border-[#EF4444]/30 bg-[#EF4444]/12 [@media(hover:hover)]:hover:bg-[#DC2626] [@media(hover:hover)]:hover:text-white text-[#FCA5A5] disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center justify-center transition-colors"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Section 3: Discount, Tax & Live Totals */}
        <div className="bg-[#161B19] border border-[#26302C] rounded-[8px] p-4 space-y-3">
          <h4 className="text-[13px] font-medium text-[#F1F5F3]">
            Discount, Tax & Totals
          </h4>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="ebm-discount-amt" className="block text-[12px] text-[#9AA8A1] mb-1">
                Discount Amount (₹)
              </label>
              <input
                id="ebm-discount-amt"
                type="number"
                step="any"
                min="0"
                value={discountAmountStr}
                onChange={(e) => {
                  setDiscountAmountStr(e.target.value);
                  setManualFinalTotalStr(null);
                  setError(null);
                }}
                className="tcn-input font-mono tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="ebm-discount-reason" className="block text-[12px] text-[#9AA8A1] mb-1">
                Discount Reason
              </label>
              <input
                id="ebm-discount-reason"
                type="text"
                value={discountReason}
                onChange={(e) => setDiscountReason(e.target.value)}
                placeholder="e.g., VIP Member, Promo"
                className="tcn-input"
              />
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label htmlFor="ebm-gst-amt" className="text-[12px] text-[#9AA8A1] font-medium">
                  Tax / GST (₹)
                </label>
                <div className="flex items-center gap-2">
                  {[0, 5, 18].map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => applyTaxPercentage(pct)}
                      className="min-h-[44px] min-w-[44px] px-3 rounded-[6px] bg-[#1D2421] [@media(hover:hover)]:hover:bg-[#161B19] border border-[#26302C] text-[12px] font-mono tabular-nums font-medium text-[#F1F5F3] transition-colors"
                    >
                      {pct}%
                    </button>
                  ))}
                </div>
              </div>
              <input
                id="ebm-gst-amt"
                type="number"
                step="any"
                min="0"
                value={taxGstAmountStr}
                onChange={(e) => {
                  setTaxGstAmountStr(e.target.value);
                  setManualFinalTotalStr(null);
                  setError(null);
                }}
                className="tcn-input font-mono tabular-nums"
              />
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label htmlFor="ebm-grand-total" className="text-[12px] text-[#F1F5F3] font-medium">
                  Grand Total (₹)
                </label>
                {manualFinalTotalStr !== null && (
                  <button
                    type="button"
                    onClick={() => setManualFinalTotalStr(null)}
                    className="min-h-[44px] px-2 text-[12px] text-[#4ADE80] hover:underline inline-flex items-center gap-1 font-medium"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Recalculate ({formatINR(liveTotals.computedFinal)})</span>
                  </button>
                )}
              </div>
              <input
                id="ebm-grand-total"
                type="number"
                step="any"
                min="0"
                value={
                  manualFinalTotalStr !== null
                    ? manualFinalTotalStr
                    : String(liveTotals.computedFinal)
                }
                onChange={(e) => {
                  setManualFinalTotalStr(e.target.value);
                  setError(null);
                }}
                className="tcn-input bg-[#1D2421] border-[#22C55E]/50 text-[#4ADE80] font-mono tabular-nums font-semibold"
              />
            </div>
          </div>

          {/* Live Financial Summary Strip */}
          <div className="bg-[#1D2421] border border-[#26302C] rounded-[6px] p-3 grid grid-cols-2 sm:grid-cols-4 gap-3 text-[12px]">
            <div>
              <span className="text-[#9AA8A1] block">Table Charges</span>
              <span className="font-mono text-[#F1F5F3] font-medium">{formatINR(liveTotals.tableCharge)}</span>
            </div>
            <div>
              <span className="text-[#9AA8A1] block">Café Charges</span>
              <span className="font-mono text-[#F1F5F3] font-medium">{formatINR(liveTotals.cafeCharge)}</span>
            </div>
            <div>
              <span className="text-[#9AA8A1] block">Subtotal</span>
              <span className="font-mono text-[#F1F5F3] font-medium">{formatINR(liveTotals.subtotal)}</span>
            </div>
            <div>
              <span className="text-[#9AA8A1] block">Payable Total</span>
              <span className="font-mono text-[#4ADE80] font-medium">{formatINR(liveTotals.finalTotal)}</span>
            </div>
          </div>
        </div>

        {/* Section 4: Payment Method, Status & Notes */}
        <div className="bg-[#161B19] border border-[#26302C] rounded-[8px] p-4 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[12px] text-[#9AA8A1] mb-1.5">
                Payment Method
              </label>
              <div className="flex flex-wrap gap-1.5">
                {PAYMENT_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      setPaymentMethod(opt.value);
                      if (opt.value === 'split' && splitShares.length === 0) {
                        setSplitShares([
                          { method: 'cash', amountStr: String(liveTotals.finalTotal) },
                        ]);
                      }
                      setError(null);
                    }}
                    className={`min-h-[44px] px-3 rounded-[6px] text-[12px] font-medium border transition-colors ${
                      paymentMethod === opt.value
                        ? 'bg-[#0E1110] text-white border-[#18202C]'
                        : 'bg-[#1D2421] text-[#F1F5F3] border-[#26302C] hover:bg-[#EAEBF0]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-[12px] text-[#9AA8A1] mb-1.5">
                Payment Status
              </label>
              <div className="flex flex-wrap gap-2">
                {STATUS_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setStatus(opt.value)}
                    className={`min-h-[44px] px-3 rounded-[6px] text-[12px] font-medium border transition-colors ${
                      status === opt.value
                        ? 'bg-[#155D43] text-[#F1F5F3] border-[#22C55E]/50'
                        : 'bg-[#1D2421] text-[#F1F5F3] border-[#26302C] hover:bg-[#EAEBF0]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Split Payment Breakdown */}
          {paymentMethod === 'split' && (
            <div className="bg-[#1D2421] border border-[#26302C] rounded-[8px] p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[12px] font-semibold text-[#F1F5F3] flex items-center gap-1.5">
                  <Split className="w-4 h-4 text-[#4ADE80]" aria-hidden="true" />
                  Split Breakdown
                </span>
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    className={`text-[12px] font-mono tabular-nums font-semibold ${
                      Math.abs(splitSum - liveTotals.finalTotal) <= 0.5
                        ? 'text-[#4ADE80]'
                        : 'text-[#FCA5A5]'
                    }`}
                  >
                    {formatINR(splitSum)} / {formatINR(liveTotals.finalTotal)}
                  </span>
                  <button
                    type="button"
                    onClick={handleSplitEvenly}
                    className="min-h-[44px] px-3 rounded-[6px] bg-[#161B19] border border-[#26302C] text-[12px] font-semibold text-[#4ADE80] [@media(hover:hover)]:hover:bg-[#155D43]/24 whitespace-nowrap"
                  >
                    Split Evenly
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setSplitShares((prev) => [...prev, { method: 'upi', amountStr: '0' }])
                    }
                    className="min-h-[44px] px-3 rounded-[6px] bg-[#161B19] border border-[#26302C] text-[12px] font-semibold text-[#F1F5F3] [@media(hover:hover)]:hover:bg-[#1D2421] whitespace-nowrap"
                  >
                    + Share
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                {splitShares.map((share, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <select
                      aria-label={`Split payment share ${idx + 1} method`}
                      value={share.method}
                      onChange={(e) =>
                        setSplitShares((prev) =>
                          prev.map((s, i) =>
                            i === idx
                              ? { ...s, method: e.target.value as Exclude<PaymentMethod, 'split'> }
                              : s
                          )
                        )
                      }
                      className="min-h-[44px] px-2.5 rounded-[6px] bg-[#161B19] border border-[#26302C] text-[16px] md:text-[13px] text-[#F1F5F3]"
                    >
                      <option value="cash">Cash</option>
                      <option value="upi">UPI</option>
                      <option value="card">Card</option>
                      <option value="wallet">Wallet</option>
                    </select>
                    <input
                      aria-label={`Split payment share ${idx + 1} amount`}
                      type="number"
                      inputMode="decimal"
                      step="any"
                      min="0"
                      value={share.amountStr}
                      onChange={(e) =>
                        setSplitShares((prev) =>
                          prev.map((s, i) => (i === idx ? { ...s, amountStr: e.target.value } : s))
                        )
                      }
                      className="flex-1 min-h-[44px] px-3 rounded-[6px] bg-[#161B19] border border-[#26302C] text-[16px] md:text-[13px] font-mono tabular-nums text-[#F1F5F3]"
                    />
                    <button
                      type="button"
                      disabled={splitShares.length <= 1}
                      aria-label={`Remove split share ${idx + 1}`}
                      onClick={() =>
                        setSplitShares((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="min-w-[44px] min-h-[44px] rounded-[6px] border border-[#EF4444]/30 bg-[#EF4444]/12 text-[#FCA5A5] disabled:opacity-40 inline-flex items-center justify-center"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="ebm-invoice-notes" className="block text-[12px] text-[#9AA8A1] mb-1">
                Invoice Notes
              </label>
              <textarea
                id="ebm-invoice-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Customer requests, table notes, or remarks..."
                className="tcn-input py-2"
              />
            </div>

            <div>
              <label htmlFor="ebm-audit-reason" className="block text-[12px] text-[#9AA8A1] mb-1">
                Edit Audit Reason (Optional)
              </label>
              <textarea
                id="ebm-audit-reason"
                rows={2}
                value={editReason}
                onChange={(e) => setEditReason(e.target.value)}
                placeholder="e.g., Corrected beverage qty or updated payment mode"
                className="tcn-input py-2"
              />
            </div>
          </div>
        </div>

        {/* Previous Audit Trail */}
        {bill.auditLog && bill.auditLog.length > 0 && (
          <div className="bg-[#1D2421] border border-[#26302C] rounded-[8px] p-3 space-y-1.5 text-[12px] text-[#9AA8A1]">
            <div className="font-medium text-[#F1F5F3]">
              Edit History ({bill.auditLog.length})
            </div>
            {bill.auditLog.slice(0, 3).map((entry) => (
              <div key={entry.id} className="flex flex-wrap justify-between gap-2 border-t border-[#26302C]/50 pt-1">
                <span>
                  {formatINR(entry.originalAmount)} → {formatINR(entry.newAmount)} ({entry.reason})
                </span>
                <span className="font-mono">
                  {entry.changedBy} · {formatDateTime(entry.timestamp)}
                </span>
              </div>
            ))}
          </div>
        )}

        {/* Staff must provide live Admin PIN authorization to modify settled bills */}
        {!isAdmin && (
          <div className="bg-[#1D2421] border border-[#22C55E]/30 rounded-[8px] p-3.5 space-y-2">
            <label htmlFor="edit-bill-admin-pin" className="block text-xs font-semibold text-[#F1F5F3]">
              Admin Authorization PIN Required <span className="text-[#FCA5A5]">*</span>
            </label>
            <input
              id="edit-bill-admin-pin"
              type="password"
              maxLength={4}
              required
              value={adminPin}
              onChange={(e) => setAdminPin(e.target.value.replace(/\D/g, ''))}
              placeholder="Enter 4-digit Admin PIN"
              className="w-full min-h-[44px] px-3 text-center tracking-[0.4em] font-mono font-semibold text-sm bg-[#161B19] border border-[#26302C] rounded-[6px] text-[#F1F5F3]"
            />
          </div>
        )}

      </form>
    </Modal>
  );
};
