/* Brex Design System – High Contrast, Geometric Inter, Deep Green & Subtle Orange, Solid Surfaces */

import React, { useState, useEffect } from 'react';
import { Modal } from '../../components/ui/Modal';
import { Button } from '../../components/ui/Button';
import { useTables } from '../../context/TableContext';
import { useCustomers } from '../../context/CustomerContext';
import { useBilling, ManualBillInput } from '../../context/BillingContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { formatINR, getLocalDateString } from '../../utils/formatters';
import { PaymentMethod } from '../../types/billing.types';
import { Customer } from '../../types/customer.types';
import {
  BookOpen,
  Calendar,
  User,
  DollarSign,
  Coffee,
  CheckCircle2,
  CreditCard,
  Banknote,
  QrCode,
  Wallet,
  Grid,
  Layers,
} from 'lucide-react';

interface ManualNotebookEntryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (billId: string) => void;
  preselectedCustomerId?: string;
}

export const ManualNotebookEntryModal: React.FC<ManualNotebookEntryModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  preselectedCustomerId,
}) => {
  const { tables } = useTables();
  const { customers } = useCustomers();
  const { addManualBill, setActiveBillModal } = useBilling();
  const { currentUser } = useAuth();
  const { success, warning } = useToast();

  // Date and Time State (Defaults to today and 1 hour ago)
  const todayStr = getLocalDateString();
  const [entryDate, setEntryDate] = useState<string>(todayStr);
  const [startTime, setStartTime] = useState<string>('16:00');
  const [endTime, setEndTime] = useState<string>('17:30');
  const [durationMinutes, setDurationMinutes] = useState<number>(90);

  // Entry Category
  const [entryType, setEntryType] = useState<'table' | 'cafe' | 'both'>('table');

  // Customer State
  const [customerSearch, setCustomerSearch] = useState('');
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [saveToCrm, setSaveToCrm] = useState(true);
  const [showCustomerDropdown, setShowCustomerDropdown] = useState(false);

  // Table State
  const [selectedTableId, setSelectedTableId] = useState<string>('');
  const [customTableCharge, setCustomTableCharge] = useState<number | ''>('');
  const [isCustomRate, setIsCustomRate] = useState(false);

  // Cafe State
  const [cafeCharge, setCafeCharge] = useState<number | ''>('');
  const [cafeNotes, setCafeNotes] = useState('');

  // Discount & Settlement
  const [discountAmount, setDiscountAmount] = useState<number | ''>('');
  const [discountReason, setDiscountReason] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [notebookRef, setNotebookRef] = useState('');
  const [cashierName, setCashierName] = useState('');

  // Auto-fill operator
  useEffect(() => {
    if (currentUser?.name) {
      setCashierName(currentUser.name);
    }
  }, [currentUser]);

  // Set default table on open
  useEffect(() => {
    if (tables.length > 0 && !selectedTableId) {
      setSelectedTableId(tables[0].id);
    }
  }, [tables, selectedTableId]);

  // Handle preselected customer
  useEffect(() => {
    if (preselectedCustomerId) {
      const found = customers.find((c) => c.id === preselectedCustomerId);
      if (found) {
        setSelectedCustomer(found);
        setCustomerName(found.name);
        setCustomerPhone(found.phone);
        setCustomerSearch(`${found.name} (${found.phone})`);
      }
    }
  }, [preselectedCustomerId, customers]);

  // Recalculate duration when start or end time changes
  useEffect(() => {
    if (!startTime || !endTime) return;
    try {
      const [sh, sm] = startTime.split(':').map(Number);
      const [eh, em] = endTime.split(':').map(Number);
      let diffMins = eh * 60 + em - (sh * 60 + sm);
      if (diffMins < 0) diffMins += 24 * 60; // Overnight shift crossover
      setDurationMinutes(diffMins);
    } catch {
      // keep existing
    }
  }, [startTime, endTime]);

  // Selected table helper
  const currentTable = tables.find((t) => t.id === selectedTableId) || tables[0];
  const ratePerHour = currentTable ? currentTable.ratePerHour : 240;
  const ratePerMinute = currentTable?.ratePerMinute ?? Number((ratePerHour / 60).toFixed(2));

  // Calculate table charge based on total time multiplied by price per minute
  const calculatedTableCharge = currentTable
    ? Math.round(durationMinutes * ratePerMinute)
    : 0;

  const effectiveTableCharge =
    isCustomRate && typeof customTableCharge === 'number'
      ? customTableCharge
      : calculatedTableCharge;

  const effectiveCafeCharge = typeof cafeCharge === 'number' ? cafeCharge : 0;
  const effectiveDiscount = typeof discountAmount === 'number' ? discountAmount : 0;

  const subtotal =
    entryType === 'table'
      ? effectiveTableCharge
      : entryType === 'cafe'
      ? effectiveCafeCharge
      : effectiveTableCharge + effectiveCafeCharge;

  const finalTotal = Math.max(0, subtotal - effectiveDiscount);

  // Customer search filtering
  const matchingCustomers = customers.filter((c) => {
    if (!customerSearch.trim()) return false;
    const q = customerSearch.toLowerCase().trim();
    return c.name.toLowerCase().includes(q) || c.phone.includes(q);
  });

  const handleSelectCustomer = (c: Customer) => {
    setSelectedCustomer(c);
    setCustomerName(c.name);
    setCustomerPhone(c.phone);
    setCustomerSearch(`${c.name} (${c.phone})`);
    setShowCustomerDropdown(false);
  };

  const handleClearCustomer = () => {
    setSelectedCustomer(null);
    setCustomerName('');
    setCustomerPhone('');
    setCustomerSearch('');
  };

  const handleQuickDuration = (mins: number) => {
    setDurationMinutes(mins);
    if (!startTime) return;
    try {
      const [sh, sm] = startTime.split(':').map(Number);
      const totalStart = sh * 60 + sm;
      const totalEnd = (totalStart + mins) % (24 * 60);
      const endH = String(Math.floor(totalEnd / 60)).padStart(2, '0');
      const endM = String(totalEnd % 60).padStart(2, '0');
      setEndTime(`${endH}:${endM}`);
    } catch {
      // ignore
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (!customerName.trim()) {
      warning('Please provide a customer name or guest identifier.', 'Missing Name');
      return;
    }

    if (finalTotal <= 0 && subtotal <= 0) {
      warning('Bill amount must be greater than zero.', 'Invalid Total');
      return;
    }

    const payload: ManualBillInput = {
      date: entryDate,
      startTime,
      endTime,
      durationMinutes,
      entryType,
      tableId: entryType !== 'cafe' ? currentTable?.id : undefined,
      tableName: entryType !== 'cafe' ? currentTable?.name : 'Cafe Counter',
      ratePerHour: entryType !== 'cafe' ? ratePerHour : undefined,
      tableCharge: entryType !== 'cafe' ? effectiveTableCharge : 0,
      cafeCharge: entryType !== 'table' ? effectiveCafeCharge : 0,
      discountAmount: effectiveDiscount > 0 ? effectiveDiscount : undefined,
      discountReason: discountReason.trim() || undefined,
      finalTotal,
      paymentMethod,
      customerId: selectedCustomer?.id,
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim() || undefined,
      shouldCreateOrUpdateCustomer: saveToCrm,
      notes: notebookRef.trim() ? `Ref: ${notebookRef.trim()}` : (cafeNotes.trim() || undefined),
      cashierName: cashierName.trim() || 'Floor Manager',
    };

    const newBill = addManualBill(payload);

    success(
      `Notebook entry logged for ${customerName} (${formatINR(finalTotal)}) on ${entryDate}. Synced with database.`,
      'Notebook Entry Saved'
    );

    onClose();
    if (onSuccess) {
      onSuccess(newBill.id);
    } else {
      setActiveBillModal(newBill);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Log Past / Notebook Customer Entry"
      maxWidth="2xl"
      footer={
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 w-full">
          <div className="flex items-center justify-between sm:justify-start gap-2">
            <span className="text-[12px] text-[#567C8E] font-medium">Net Total:</span>
            <span className="text-lg font-mono tabular-nums font-bold text-[#15803D]">
              {formatINR(finalTotal)}
            </span>
          </div>
          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-2">
            <Button type="button" variant="secondary" size="md" onClick={onClose} className="w-full sm:w-auto">
              Cancel
            </Button>
            <Button
              type="submit"
              form="manual-notebook-form"
              variant="primary"
              size="md"
              icon={<CheckCircle2 className="w-4 h-4" aria-hidden="true" />}
              className="w-full sm:w-auto"
            >
              Log Entry &amp; Update Database
            </Button>
          </div>
        </div>
      }
    >
      <form id="manual-notebook-form" onSubmit={handleSubmit} className="space-y-4 text-xs text-[#001D39]">
        {/* Banner note explaining notebook reconciliation */}
        <div className="bg-[#F3F6F9] border border-[#16A34A]/30 rounded-[8px] p-3 flex items-start gap-2.5">
          <BookOpen className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" aria-hidden="true" />
          <div className="text-[12px] text-[#001D39] leading-relaxed">
            <span className="font-semibold text-[#001D39]">Backdated Register Reconciliation: </span>
            Record customer sessions written in a notebook during rush hours or offline periods. Immediately updates CRM visits, spend, and revenue reports.
          </div>
        </div>

        {/* 1. Category Switcher (Clean single-line icons + >= 44px height) */}
        <div>
          <label className="block text-[12px] font-semibold text-[#567C8E] uppercase tracking-wider mb-1.5">
            Entry Type
          </label>
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => setEntryType('table')}
              aria-pressed={entryType === 'table'}
              className={`min-h-[44px] px-2.5 rounded-[8px] border text-[12px] font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
                entryType === 'table'
                  ? 'bg-[#0A4174] border-[#16A34A]/50 text-white shadow-tcn-sm'
                  : 'bg-[#FFFFFF] border-[#E3ECF2] text-[#001D39] [@media(hover:hover)]:hover:bg-[#F3F6F9]'
              }`}
            >
              <Grid className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Table</span>
            </button>
            <button
              type="button"
              onClick={() => setEntryType('cafe')}
              aria-pressed={entryType === 'cafe'}
              className={`min-h-[44px] px-2.5 rounded-[8px] border text-[12px] font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
                entryType === 'cafe'
                  ? 'bg-[#0A4174] border-[#16A34A]/50 text-white shadow-tcn-sm'
                  : 'bg-[#FFFFFF] border-[#E3ECF2] text-[#001D39] [@media(hover:hover)]:hover:bg-[#F3F6F9]'
              }`}
            >
              <Coffee className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Café Only</span>
            </button>
            <button
              type="button"
              onClick={() => setEntryType('both')}
              aria-pressed={entryType === 'both'}
              className={`min-h-[44px] px-2.5 rounded-[8px] border text-[12px] font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
                entryType === 'both'
                  ? 'bg-[#0A4174] border-[#16A34A]/50 text-white shadow-tcn-sm'
                  : 'bg-[#FFFFFF] border-[#E3ECF2] text-[#001D39] [@media(hover:hover)]:hover:bg-[#F3F6F9]'
              }`}
            >
              <Layers className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Combined</span>
            </button>
          </div>
        </div>

        {/* 2. Customer Selection / CRM Link */}
        <div className="bg-[#FFFFFF] border border-[#E3ECF2] rounded-[8px] p-3.5 space-y-3 shadow-tcn-sm">
          <div className="flex items-center justify-between gap-2">
            <label className="text-[12px] font-semibold text-[#001D39] flex items-center gap-1.5">
              <User className="w-4 h-4 text-[#15803D]" aria-hidden="true" /> Customer &amp; Player Details
            </label>
            {selectedCustomer && (
              <button
                type="button"
                onClick={handleClearCustomer}
                className="min-h-[44px] -my-2 px-2 text-[12px] font-medium text-[#15803D] hover:underline"
              >
                Change / Clear
              </button>
            )}
          </div>

          <div className="relative">
            <input
              id="manual-entry-cust-search"
              type="text"
              placeholder="Search existing member by phone or name..."
              aria-label="Search existing member by phone or name"
              value={customerSearch}
              onChange={(e) => {
                setCustomerSearch(e.target.value);
                setShowCustomerDropdown(true);
              }}
              onFocus={() => setShowCustomerDropdown(true)}
              className="tcn-input"
            />

            {showCustomerDropdown && matchingCustomers.length > 0 && (
              <div className="absolute top-full left-0 right-0 mt-1 bg-[#FFFFFF] border border-[#E3ECF2] rounded-[8px] shadow-tcn-overlay max-h-44 overflow-y-auto z-[60] divide-y divide-[#F4F6FA]">
                {matchingCustomers.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => handleSelectCustomer(c)}
                    className="w-full min-h-[44px] px-3 py-2 text-left [@media(hover:hover)]:hover:bg-[#F3F6F9] flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-semibold text-[#001D39]">{c.name}</span>
                      <span className="text-[12px] text-[#567C8E] ml-2 font-mono tabular-nums">{c.phone}</span>
                    </div>
                    <span className="text-[12px] bg-[#F3F6F9] border border-[#E3ECF2] text-[#001D39] px-2 py-0.5 rounded font-mono tabular-nums font-semibold uppercase shrink-0">
                      {c.tier} · {c.totalVisits} visits
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="manual-entry-cust-name" className="block text-[12px] text-[#567C8E] mb-1 font-medium">Customer Full Name *</label>
              <input
                id="manual-entry-cust-name"
                type="text"
                required
                placeholder="e.g. Rahul Sharma or Guest 3"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                className="tcn-input"
              />
            </div>
            <div>
              <label htmlFor="manual-entry-cust-phone" className="block text-[12px] text-[#567C8E] mb-1 font-medium">Phone Number (Optional)</label>
              <input
                id="manual-entry-cust-phone"
                type="tel"
                inputMode="tel"
                placeholder="e.g. 9876543210"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                className="tcn-input font-mono tabular-nums"
              />
            </div>
          </div>

          <label
            htmlFor="saveCrm"
            className="relative flex items-center gap-2.5 min-h-[46px] px-3 py-2 rounded-[8px] border border-[#E3ECF2]/70 bg-[#F3F6F9]/70 cursor-pointer focus-within:ring-2 focus-within:ring-[#0A4174]/45"
          >
            <input
              type="checkbox"
              id="saveCrm"
              checked={saveToCrm}
              onChange={(e) => setSaveToCrm(e.target.checked)}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer m-0"
            />
            <span
              aria-hidden="true"
              className={`w-5 h-5 rounded border flex items-center justify-center shrink-0 transition-colors ${
                saveToCrm
                  ? 'bg-[#0A4174] border-[#16A34A]/50 text-white'
                  : 'bg-[#FFFFFF] border-[#64748B]'
              }`}
            >
              {saveToCrm && (
                <svg viewBox="0 0 12 10" className="w-3 h-3 fill-none stroke-current stroke-[2.2]">
                  <polyline points="1.5 5.5 4.5 8.5 10.5 1.5" />
                </svg>
              )}
            </span>
            <span className="text-[12px] text-[#001D39] leading-snug">
              Record this visit in CRM profile &amp; increment visit history
            </span>
          </label>
        </div>

        {/* 3. Session Date and Timing */}
        <div className="bg-[#FFFFFF] border border-[#E3ECF2] rounded-[8px] p-3.5 space-y-3 shadow-tcn-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[12px] font-semibold text-[#001D39] flex items-center gap-1.5">
              <Calendar className="w-4 h-4 text-[#15803D]" aria-hidden="true" /> Past Session Date &amp; Timing
            </span>
            <span className="text-[12px] font-mono tabular-nums font-semibold text-[#15803D]">
              {Math.floor(durationMinutes / 60)}h {durationMinutes % 60}m billed
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="manual-entry-date" className="block text-[12px] text-[#567C8E] mb-1 font-medium">Date Played / Visited</label>
              <input
                id="manual-entry-date"
                type="date"
                required
                max={todayStr}
                value={entryDate}
                onChange={(e) => setEntryDate(e.target.value)}
                className="tcn-input font-mono tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="manual-entry-start" className="block text-[12px] text-[#567C8E] mb-1 font-medium">Start Time</label>
              <input
                id="manual-entry-start"
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="tcn-input font-mono tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="manual-entry-end" className="block text-[12px] text-[#567C8E] mb-1 font-medium">End Time</label>
              <input
                id="manual-entry-end"
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="tcn-input font-mono tabular-nums"
              />
            </div>
          </div>

          {/* Quick Duration Buttons (>= 44x44px + 8px gap) */}
          <div className="space-y-1.5 pt-1">
            <span className="text-[12px] text-[#567C8E] font-medium block">Quick Durations:</span>
            <div className="flex items-center gap-2 flex-wrap">
              {[30, 45, 60, 90, 120, 150, 180].map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => handleQuickDuration(mins)}
                  aria-pressed={durationMinutes === mins}
                  className={`min-h-[44px] min-w-[48px] px-3 rounded-[6px] text-[12px] font-mono tabular-nums border transition-colors ${
                    durationMinutes === mins
                      ? 'bg-[#0A4174] text-[#FFFFFF] border-[#16A34A]/50 font-bold'
                      : 'bg-[#F3F6F9] border-[#E3ECF2] text-[#001D39] [@media(hover:hover)]:hover:bg-[#FFFFFF]'
                  }`}
                >
                  {mins < 60 ? `${mins}m` : `${mins / 60}h`}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* 4. Table Details (Shown for 'table' or 'both') */}
        {entryType !== 'cafe' && (
          <div className="bg-[#FFFFFF] border border-[#E3ECF2] rounded-[8px] p-3.5 space-y-3 shadow-tcn-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[12px] font-semibold text-[#001D39] flex items-center gap-1.5">
                <Grid className="w-4 h-4 text-[#15803D]" aria-hidden="true" /> Table &amp; Play Charges
              </span>
              <label htmlFor="customRate" className="relative flex items-center gap-2 min-h-[46px] px-2.5 rounded-[6px] bg-[#F3F6F9] border border-[#E3ECF2] cursor-pointer focus-within:ring-2 focus-within:ring-[#0A4174]/45">
                <input
                  type="checkbox"
                  id="customRate"
                  checked={isCustomRate}
                  onChange={(e) => setIsCustomRate(e.target.checked)}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer m-0"
                />
                <span
                  aria-hidden="true"
                  className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                    isCustomRate
                      ? 'bg-[#0A4174] border-[#16A34A]/50 text-white'
                      : 'bg-[#FFFFFF] border-[#64748B]'
                  }`}
                >
                  {isCustomRate && (
                    <svg viewBox="0 0 12 10" className="w-2.5 h-2.5 fill-none stroke-current stroke-[2.2]">
                      <polyline points="1.5 5.5 4.5 8.5 10.5 1.5" />
                    </svg>
                  )}
                </span>
                <span className="text-[12px] text-[#001D39] font-medium">Custom / Flat Amount</span>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="manual-entry-table-select" className="block text-[12px] text-[#567C8E] mb-1 font-medium">Select Arena Table</label>
                <select
                  id="manual-entry-table-select"
                  value={selectedTableId}
                  onChange={(e) => setSelectedTableId(e.target.value)}
                  className="tcn-input"
                >
                  {tables.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.type === 'pool' ? 'Pool' : 'Snooker'} @ ₹{t.ratePerHour}/hr)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="manual-entry-custom-table-fee" className="block text-[12px] text-[#567C8E] mb-1 font-medium">
                  {isCustomRate ? 'Custom Table Charge (₹) *' : 'Computed Table Charge (₹)'}
                </label>
                {isCustomRate ? (
                  <input
                    id="manual-entry-custom-table-fee"
                    type="number"
                    inputMode="decimal"
                    min="0"
                    placeholder="Enter agreed flat table fee"
                    value={customTableCharge}
                    onChange={(e) => setCustomTableCharge(e.target.value ? Number(e.target.value) : '')}
                    className="tcn-input font-mono tabular-nums font-bold"
                  />
                ) : (
                  <div className="w-full min-h-[44px] bg-[#F3F6F9] border border-[#E3ECF2] rounded-[8px] px-3 py-2 text-[12px] font-mono tabular-nums font-bold text-[#001D39] flex items-center justify-between">
                    <span>{formatINR(calculatedTableCharge)}</span>
                    <span className="text-[12px] text-[#567C8E] font-normal">
                      {durationMinutes}m @ ₹{ratePerMinute.toFixed(2)}/m
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* 5. Café Details (Shown for 'cafe' or 'both') */}
        {entryType !== 'table' && (
          <div className="bg-[#FFFFFF] border border-[#E3ECF2] rounded-[8px] p-3.5 space-y-3 shadow-tcn-sm">
            <span className="text-[12px] font-semibold text-[#001D39] flex items-center gap-1.5">
              <Coffee className="w-4 h-4 text-[#15803D]" aria-hidden="true" /> Café &amp; Refreshment Charges
            </span>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="manual-entry-cafe-amount" className="block text-[12px] text-[#567C8E] mb-1 font-medium">Café Amount (₹) *</label>
                <input
                  id="manual-entry-cafe-amount"
                  type="number"
                  inputMode="decimal"
                  min="0"
                  placeholder="Total food/drinks charge"
                  value={cafeCharge}
                  onChange={(e) => setCafeCharge(e.target.value ? Number(e.target.value) : '')}
                  className="tcn-input font-mono tabular-nums font-bold"
                />
              </div>

              <div>
                <label htmlFor="manual-entry-cafe-notes" className="block text-[12px] text-[#567C8E] mb-1 font-medium">Items / Note (Optional)</label>
                <input
                  id="manual-entry-cafe-notes"
                  type="text"
                  placeholder="e.g. 2x Cold Coffee, 1x Sandwich"
                  value={cafeNotes}
                  onChange={(e) => setCafeNotes(e.target.value)}
                  className="tcn-input"
                />
              </div>
            </div>
          </div>
        )}

        {/* 6. Settlement, Discount & Staff Audit */}
        <div className="bg-[#FFFFFF] border border-[#E3ECF2] rounded-[8px] p-3.5 space-y-3 shadow-tcn-sm">
          <span className="text-[12px] font-semibold text-[#001D39] flex items-center gap-1.5">
            <DollarSign className="w-4 h-4 text-[#15803D]" aria-hidden="true" /> Settlement &amp; Payment Mode
          </span>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {(['cash', 'upi', 'card', 'wallet'] as PaymentMethod[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setPaymentMethod(mode)}
                aria-pressed={paymentMethod === mode}
                className={`min-h-[44px] py-2 px-3 rounded-[8px] border text-[12px] font-semibold capitalize flex items-center justify-center gap-1.5 transition-colors ${
                  paymentMethod === mode
                    ? 'bg-[#F3F6F9] border-[#18202C] text-white shadow-tcn-sm'
                    : 'bg-[#FFFFFF] border-[#E3ECF2] text-[#001D39] [@media(hover:hover)]:hover:bg-[#F3F6F9]'
                }`}
              >
                {mode === 'cash' && <Banknote className="w-4 h-4 text-[#15803D]" aria-hidden="true" />}
                {mode === 'upi' && <QrCode className="w-4 h-4 text-[#15803D]" aria-hidden="true" />}
                {mode === 'card' && <CreditCard className="w-4 h-4 text-[#15803D]" aria-hidden="true" />}
                {mode === 'wallet' && <Wallet className="w-4 h-4 text-[#49769F]" aria-hidden="true" />}
                <span>{mode}</span>
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div className="sm:col-span-2">
              <label htmlFor="manual-entry-discount-amt" className="block text-[12px] text-[#567C8E] mb-1 font-medium">Discount (₹ &amp; Reason)</label>
              <div className="grid grid-cols-[96px_1fr] gap-2">
                <input
                  id="manual-entry-discount-amt"
                  type="number"
                  inputMode="decimal"
                  min="0"
                  placeholder="₹ 0"
                  value={discountAmount}
                  onChange={(e) => setDiscountAmount(e.target.value ? Number(e.target.value) : '')}
                  className="tcn-input font-mono tabular-nums px-2.5"
                />
                <input
                  id="manual-entry-discount-reason"
                  type="text"
                  aria-label="Discount Reason"
                  placeholder="Reason (Optional)"
                  value={discountReason}
                  onChange={(e) => setDiscountReason(e.target.value)}
                  className="tcn-input min-w-0"
                />
              </div>
            </div>

            <div>
              <label htmlFor="manual-entry-ref" className="block text-[12px] text-[#567C8E] mb-1 font-medium">Notebook Reference / Ref #</label>
              <input
                id="manual-entry-ref"
                type="text"
                placeholder="e.g. Notebook Pg #14, Shift 2"
                value={notebookRef}
                onChange={(e) => setNotebookRef(e.target.value)}
                className="tcn-input"
              />
            </div>

            <div>
              <label htmlFor="manual-entry-cashier" className="block text-[12px] text-[#567C8E] mb-1 font-medium">Cashier / Staff Name</label>
              <input
                id="manual-entry-cashier"
                type="text"
                placeholder="Operator name"
                value={cashierName}
                onChange={(e) => setCashierName(e.target.value)}
                className="tcn-input"
              />
            </div>
          </div>
        </div>

        {/* 7. Total Summary Banner */}
        <div className="bg-[#F3F6F9] text-white rounded-[8px] p-4 flex items-center justify-between gap-3">
          <div>
            <div className="text-[12px] text-[#001D39]">Net Settlement Total</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-[#15803D] tracking-tight">
              {formatINR(finalTotal)}
            </div>
          </div>
          <div className="text-right text-[12px] text-[#001D39] space-y-0.5 tabular-nums">
            <div>
              Subtotal: <span className="font-mono text-white">{formatINR(subtotal)}</span>
            </div>
            {effectiveDiscount > 0 && (
              <div className="text-[#567C8E]">
                Discount: -<span className="font-mono">{formatINR(effectiveDiscount)}</span>
              </div>
            )}
            <div className="capitalize text-white font-medium">
              Mode: <span className="text-[#15803D]">{paymentMethod}</span>
            </div>
          </div>
        </div>
      </form>
    </Modal>
  );
};
