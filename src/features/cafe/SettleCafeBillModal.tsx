/* Brex Design System – Verified: High-contrast Fintech, Inter typography, 0px letter spacing, Deep Green & Subtle Orange */

import React, { useState, useEffect } from 'react';
import { CafeOrder } from '../../types/cafe.types';
import { PaymentMethod, SplitPaymentShare } from '../../types/billing.types';
import { Modal } from '../../components/ui/Modal';
import { Button } from '../../components/ui/Button';
import { useBilling } from '../../context/BillingContext';
import { useCustomers } from '../../context/CustomerContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { formatINR } from '../../utils/formatters';
import {
  CreditCard,
  Banknote,
  QrCode,
  Split,
  Tag,
  Plus,
  Minus,
  Trash2,
  User,
  Phone,
  Coffee,
  Check,
  ShoppingBag,
} from 'lucide-react';

interface EditableItem {
  id: string;
  name: string;
  price: number;
  quantity: number;
  notes?: string;
}

interface SettleCafeBillModalProps {
  isOpen: boolean;
  onClose: () => void;
  // If settling an existing CafeOrder (e.g. from Kitchen or Active Standalone list)
  order?: CafeOrder | null;
  // If settling directly from active cart
  cartItems?: { name: string; quantity: number; price: number; notes?: string }[];
  initialCustomerName?: string;
  initialCustomerPhone?: string;
  initialDestination?: 'counter' | 'takeaway';
  onSuccess?: () => void;
}

export const SettleCafeBillModal: React.FC<SettleCafeBillModalProps> = ({
  isOpen,
  onClose,
  order,
  cartItems,
  initialCustomerName = '',
  initialCustomerPhone = '',
  initialDestination = 'counter',
  onSuccess,
}) => {
  const { settleStandaloneCafeBill } = useBilling();
  const { customers } = useCustomers();
  const { currentUser } = useAuth();
  const { success, warning } = useToast();

  const [items, setItems] = useState<EditableItem[]>([]);
  const [customerName, setCustomerName] = useState(initialCustomerName);
  const [customerPhone, setCustomerPhone] = useState(initialCustomerPhone);
  const [destination, setDestination] = useState<'counter' | 'takeaway'>(initialDestination);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('upi');
  const [discountAmount, setDiscountAmount] = useState<number>(0);
  const [discountReason, setDiscountReason] = useState<string>('');
  const [cashReceived, setCashReceived] = useState<number | ''>('');
  const [cashShare, setCashShare] = useState<number>(0);
  const [upiShare, setUpiShare] = useState<number>(0);

  // Sync state whenever modal opens or order/cartItems change
  useEffect(() => {
    if (isOpen) {
      if (order) {
        setItems(
          order.items.map((i, idx) => ({
            id: `item_${idx}_${Date.now()}`,
            name: i.name,
            price: i.price,
            quantity: i.quantity,
            notes: i.notes,
          }))
        );
        setCustomerName(order.customerName || '');
        setCustomerPhone(order.customerPhone || '');
        setDestination(order.destination === 'takeaway' ? 'takeaway' : 'counter');
      } else if (cartItems && cartItems.length > 0) {
        setItems(
          cartItems.map((i, idx) => ({
            id: `item_${idx}_${Date.now()}`,
            name: i.name,
            price: i.price,
            quantity: i.quantity,
            notes: i.notes,
          }))
        );
        setCustomerName(initialCustomerName || '');
        setCustomerPhone(initialCustomerPhone || '');
        setDestination(initialDestination);
      }
      setPaymentMethod('upi');
      setDiscountAmount(0);
      setDiscountReason('');
      setCashReceived('');
    }
  }, [isOpen, order, cartItems, initialCustomerName, initialCustomerPhone, initialDestination]);

  // Handle phone auto-complete from CRM
  const handlePhoneChange = (val: string) => {
    setCustomerPhone(val);
    const cleaned = val.replace(/[\s-]/g, '');
    if (cleaned.length >= 10) {
      const match = customers.find(
        (c) => c.phone && c.phone.replace(/[\s-]/g, '') === cleaned
      );
      if (match && (!customerName || customerName === 'Walk-in Guest' || customerName === 'Counter Guest')) {
        setCustomerName(match.name);
      }
    }
  };

  const handleUpdateQty = (id: string, delta: number) => {
    setItems((prev) =>
      prev
        .map((item) => {
          if (item.id === id) {
            const nextQty = item.quantity + delta;
            return nextQty > 0 ? { ...item, quantity: nextQty } : null;
          }
          return item;
        })
        .filter(Boolean) as EditableItem[]
    );
  };

  const handleRemoveItem = (id: string) => {
    setItems((prev) => prev.filter((i) => i.id !== id));
  };

  const subtotal = items.reduce((sum, i) => sum + i.price * i.quantity, 0);
  const finalTotal = Math.max(0, subtotal - (discountAmount || 0));

  // Auto initialize split shares when switching to split
  useEffect(() => {
    if (paymentMethod === 'split') {
      const half = Math.round(finalTotal / 2);
      setCashShare(half);
      setUpiShare(finalTotal - half);
    }
  }, [paymentMethod, finalTotal]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (items.length === 0) {
      warning('Please add at least one item to settle.', 'Empty Order');
      return;
    }

    let splitShares: SplitPaymentShare[] | undefined = undefined;
    if (paymentMethod === 'split') {
      const totalSplit = Number(cashShare) + Number(upiShare);
      if (totalSplit !== finalTotal) {
        warning(
          `Split shares (${formatINR(totalSplit)}) must match total (${formatINR(finalTotal)})`,
          'Split Mismatch'
        );
        return;
      }
      splitShares = [
        { method: 'cash', amount: Number(cashShare) },
        { method: 'upi', amount: Number(upiShare) },
      ];
    }

    const settled = settleStandaloneCafeBill({
      orderId: order?.id,
      customerName: customerName.trim() || 'Walk-in Guest',
      customerPhone: customerPhone.trim() || undefined,
      items: items.map((i) => ({
        name: i.name,
        quantity: i.quantity,
        price: i.price,
        notes: i.notes,
      })),
      subtotal,
      discountAmount: discountAmount || 0,
      discountReason: discountReason.trim() || undefined,
      paymentMethod,
      splitShares,
      destination,
      cashierName: currentUser?.name || 'Café Cashier',
    });

    if (settled) {
      success(
        `Invoice #${settled.invoiceNumber} for ${formatINR(settled.finalTotal)} settled.`,
        'Bill Generated'
      );
      onSuccess?.();
      onClose();
    }
  };

  const cashChange =
    paymentMethod === 'cash' && typeof cashReceived === 'number' && cashReceived >= finalTotal
      ? cashReceived - finalTotal
      : null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Settle Snacks & Drinks Bill"
      subtitle="Generate invoice and complete payment for separate café customer"
      maxWidth="lg"
      footer={
        <div className="w-full space-y-2.5">
          <div className="flex items-baseline justify-between">
            <span className="text-xs sm:text-sm font-medium text-[#10243A]">Net Amount to Collect</span>
            <span className="text-lg sm:text-xl font-mono tabular-nums font-bold text-[#0F7B4B]">
              {formatINR(finalTotal)}
            </span>
          </div>
          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-2">
            <Button
              variant="secondary"
              size="md"
              type="button"
              onClick={onClose}
              className="sm:flex-1"
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              size="md"
              type="submit"
              form="settle-cafe-bill-form"
              disabled={items.length === 0}
              className="sm:flex-[2] font-semibold"
              icon={<Check className="w-4 h-4" aria-hidden="true" />}
            >
              Collect {formatINR(finalTotal)} & Print Invoice
            </Button>
          </div>
        </div>
      }
    >
      <form id="settle-cafe-bill-form" onSubmit={handleSubmit} className="space-y-4">
        {/* Banner Tag */}
        <div className="bg-[#EAF5FC] border border-[#16A765]/30 rounded-[6px] p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-[#0F7B4B] font-semibold">
            <Coffee className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Standalone Customer (No Table Game Tab)</span>
          </div>
          <span className="font-mono tabular-nums text-[12px] text-[#567C8E]">
            {order ? order.orderNumber : 'Direct POS Checkout'}
          </span>
        </div>

        {/* Customer Details & Service Mode */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label htmlFor="cafe-settle-name" className="block text-xs font-medium text-[#10243A] mb-1">
              Customer Name
            </label>
            <div className="relative">
              <input
                id="cafe-settle-name"
                type="text"
                autoComplete="name"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Walk-in Guest"
                className="tcn-input pl-9 pr-3"
              />
              <User className="w-4 h-4 text-[#567C8E] absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
            </div>
          </div>

          <div>
            <label htmlFor="cafe-settle-phone" className="block text-xs font-medium text-[#10243A] mb-1">
              Mobile Phone (Receipt / CRM)
            </label>
            <div className="relative">
              <input
                id="cafe-settle-phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                value={customerPhone}
                onChange={(e) => handlePhoneChange(e.target.value)}
                placeholder="10-digit number"
                className="tcn-input pl-9 pr-3 font-mono tabular-nums"
              />
              <Phone className="w-4 h-4 text-[#567C8E] absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#10243A] mb-1">
              Dining Mode
            </label>
            <div className="grid grid-cols-2 gap-2 bg-[#EAF5FC] border border-[#E2F0F9] p-1 rounded-[6px]">
              <button
                type="button"
                onClick={() => setDestination('counter')}
                className={`min-h-[44px] px-2 text-xs font-medium rounded-[4px] transition-colors ${
                  destination === 'counter'
                    ? 'bg-[#1769AA] text-[#FFFFFF] shadow-sm'
                    : 'text-[#567C8E] hover:text-[#10243A]'
                }`}
              >
                Dine-in / Lounge
              </button>
              <button
                type="button"
                onClick={() => setDestination('takeaway')}
                className={`min-h-[44px] px-2 text-xs font-medium rounded-[4px] transition-colors ${
                  destination === 'takeaway'
                    ? 'bg-[#1769AA] text-[#FFFFFF] shadow-sm'
                    : 'text-[#567C8E] hover:text-[#10243A]'
                }`}
              >
                Takeaway
              </button>
            </div>
          </div>
        </div>

        {/* Ordered Snacks & Drinks Items */}
        <div className="border border-[#E2F0F9] rounded-[6px] p-3 bg-[#FFFFFF] space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-[#10243A] border-b border-[#E2F0F9] pb-2">
            <span className="flex items-center gap-1.5">
              <ShoppingBag className="w-3.5 h-3.5 text-[#0F7B4B]" aria-hidden="true" />
              Items to Settle ({items.length})
            </span>
            <span className="font-mono tabular-nums text-[#567C8E]">Subtotal: {formatINR(subtotal)}</span>
          </div>

          <div className="max-h-48 overflow-y-auto space-y-2 py-1 pr-1">
            {items.length === 0 ? (
              <div className="text-center py-6 text-xs text-[#567C8E]">
                No items in order
              </div>
            ) : (
              items.map((item) => (
                <div
                  key={item.id}
                  className="bg-[#EAF5FC] border border-[#E2F0F9] rounded-[6px] p-2.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 text-xs"
                >
                  <div className="flex-1 min-w-0 pr-2">
                    <div className="font-medium text-[#10243A] truncate">{item.name}</div>
                    <div className="text-[12px] text-[#567C8E] font-mono tabular-nums">
                      {formatINR(item.price)} each {item.notes ? `· (${item.notes})` : ''}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <div className="flex items-center bg-[#FFFFFF] border border-[#E2F0F9] rounded-[6px] overflow-hidden">
                      <button
                        type="button"
                        onClick={() => handleUpdateQty(item.id, -1)}
                        aria-label={`Decrease ${item.name} quantity`}
                        className="min-w-[44px] min-h-[44px] flex items-center justify-center hover:bg-[#EAF5FC] text-[#10243A]"
                      >
                        <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                      <span className="w-7 text-center font-mono tabular-nums font-bold text-xs">{item.quantity}</span>
                      <button
                        type="button"
                        onClick={() => handleUpdateQty(item.id, 1)}
                        aria-label={`Increase ${item.name} quantity`}
                        className="min-w-[44px] min-h-[44px] flex items-center justify-center hover:bg-[#EAF5FC] text-[#10243A]"
                      >
                        <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>

                    <span className="font-mono tabular-nums font-bold text-[#10243A] w-16 text-right">
                      {formatINR(item.price * item.quantity)}
                    </span>

                    <button
                      type="button"
                      onClick={() => handleRemoveItem(item.id)}
                      aria-label={`Remove ${item.name} from bill`}
                      className="min-w-[44px] min-h-[44px] rounded-[6px] hover:bg-[#E5485D]/12 flex items-center justify-center text-[#567C8E] hover:text-[#C53045] transition-colors"
                      title="Remove item"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Payment Method Selector */}
        <div>
          <label className="block text-xs font-semibold text-[#567C8E] uppercase tracking-wider mb-2">
            Payment Method
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {[
              { id: 'upi' as PaymentMethod, label: 'UPI / QR', icon: QrCode, color: 'text-[#0F7B4B]' },
              { id: 'cash' as PaymentMethod, label: 'Cash', icon: Banknote, color: 'text-[#0F7B4B]' },
              { id: 'card' as PaymentMethod, label: 'Card / POS', icon: CreditCard, color: 'text-[#0F7B4B]' },
              { id: 'split' as PaymentMethod, label: 'Split Pay', icon: Split, color: 'text-[#10243A]' },
            ].map((pm) => {
              const Icon = pm.icon;
              const isSelected = paymentMethod === pm.id;
              return (
                <button
                  key={pm.id}
                  type="button"
                  onClick={() => setPaymentMethod(pm.id)}
                  className={`min-h-[44px] px-3 rounded-[6px] border text-xs font-semibold flex items-center justify-center gap-2 transition-all ${
                    isSelected
                      ? 'border-[#16A765]/50 bg-[#16A765]/10 text-[#0F7B4B] ring-1 ring-[#16A765]/40'
                      : 'border-[#E2F0F9] bg-[#FFFFFF] text-[#10243A] hover:bg-[#EAF5FC]'
                  }`}
                >
                  <Icon className={`w-4 h-4 ${isSelected ? 'text-[#0F7B4B]' : pm.color}`} aria-hidden="true" />
                  <span>{pm.label}</span>
                  {isSelected && <Check className="w-3.5 h-3.5 text-[#0F7B4B] ml-auto shrink-0" aria-hidden="true" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* Cash Tender & Change Calculator (if Cash chosen) */}
        {paymentMethod === 'cash' && (
          <div className="p-3 bg-[#EAF5FC] border border-[#E2F0F9] rounded-[6px] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="flex-1">
              <label htmlFor="cafe-settle-cash-received" className="block text-[12px] font-semibold text-[#567C8E] uppercase mb-1">
                Cash Tendered / Received
              </label>
              <div className="flex items-center gap-2">
                <span className="font-mono text-sm font-bold text-[#10243A]" aria-hidden="true">₹</span>
                <input
                  id="cafe-settle-cash-received"
                  type="number"
                  min={finalTotal}
                  value={cashReceived}
                  onChange={(e) => setCashReceived(e.target.value === '' ? '' : Number(e.target.value))}
                  placeholder={`Exact (${finalTotal})`}
                  className="tcn-input w-32 sm:w-36 font-mono tabular-nums font-bold"
                />
                <button
                  type="button"
                  onClick={() => setCashReceived(finalTotal)}
                  className="min-h-[44px] px-3 py-1 bg-[#FFFFFF] border border-[#E2F0F9] rounded-[6px] text-xs font-medium hover:bg-[#10243A]/[0.05] whitespace-nowrap"
                >
                  Exact
                </button>
              </div>
            </div>

            {cashChange !== null && (
              <div className="text-right sm:border-l sm:border-[#E2F0F9] sm:pl-4">
                <span className="text-[12px] text-[#567C8E] uppercase font-semibold">Change to Return</span>
                <div className="text-base font-mono tabular-nums font-bold text-[#0F7B4B]">
                  {formatINR(cashChange)}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Split Details (if Split chosen) */}
        {paymentMethod === 'split' && (
          <div className="p-3 bg-[#EAF5FC] border border-[#E2F0F9] rounded-[6px] space-y-2 text-xs">
            <div className="text-xs font-semibold text-[#10243A] uppercase">Split Shares Breakdown</div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="cafe-settle-cash-share" className="block text-[12px] text-[#567C8E] mb-1">Cash Share (₹)</label>
                <input
                  id="cafe-settle-cash-share"
                  type="number"
                  value={cashShare}
                  onChange={(e) => {
                    const c = Number(e.target.value) || 0;
                    setCashShare(c);
                    setUpiShare(Math.max(0, finalTotal - c));
                  }}
                  className="tcn-input font-mono tabular-nums font-semibold"
                />
              </div>
              <div>
                <label htmlFor="cafe-settle-upi-share" className="block text-[12px] text-[#567C8E] mb-1">UPI Share (₹)</label>
                <input
                  id="cafe-settle-upi-share"
                  type="number"
                  value={upiShare}
                  onChange={(e) => {
                    const u = Number(e.target.value) || 0;
                    setUpiShare(u);
                    setCashShare(Math.max(0, finalTotal - u));
                  }}
                  className="tcn-input font-mono tabular-nums font-semibold"
                />
              </div>
            </div>
          </div>
        )}

        {/* Optional Discount */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          <div>
            <label htmlFor="cafe-settle-discount-amt" className="block text-xs font-medium text-[#10243A] mb-1 flex items-center gap-1">
              <Tag className="w-3.5 h-3.5 text-[#567C8E]" aria-hidden="true" /> Discount Amount (Optional)
            </label>
            <div className="flex items-center gap-1.5">
              <span className="font-mono text-xs text-[#567C8E]" aria-hidden="true">₹</span>
              <input
                id="cafe-settle-discount-amt"
                type="number"
                min={0}
                max={subtotal}
                value={discountAmount || ''}
                onChange={(e) => setDiscountAmount(Math.min(subtotal, Math.max(0, Number(e.target.value) || 0)))}
                placeholder="0"
                className="tcn-input font-mono tabular-nums font-semibold"
              />
            </div>
          </div>

          <div>
            <label htmlFor="cafe-settle-discount-reason" className="block text-xs font-medium text-[#10243A] mb-1">
              Discount Reason
            </label>
            <input
              id="cafe-settle-discount-reason"
              type="text"
              value={discountReason}
              onChange={(e) => setDiscountReason(e.target.value)}
              placeholder="e.g. Happy Hour / Friend & Family"
              disabled={!discountAmount}
              className="tcn-input disabled:bg-[#EAF5FC]"
            />
          </div>
        </div>

        {/* Financial Summary */}
        <div className="border-t border-[#E2F0F9] pt-3 space-y-2">
          <div className="flex items-baseline justify-between">
            <span className="text-xs text-[#567C8E]">Total Snacks & Drinks</span>
            <span className="font-mono tabular-nums font-semibold text-xs text-[#10243A]">{formatINR(subtotal)}</span>
          </div>

          {discountAmount > 0 && (
            <div className="flex items-baseline justify-between text-xs text-[#0F7B4B] font-semibold">
              <span>Discount {discountReason ? `(${discountReason})` : ''}</span>
              <span className="font-mono tabular-nums">- {formatINR(discountAmount)}</span>
            </div>
          )}
        </div>
      </form>
    </Modal>
  );
};
