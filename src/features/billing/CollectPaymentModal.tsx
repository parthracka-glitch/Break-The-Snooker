import React, { useState, useEffect, useRef } from 'react';
import { Bill, PaymentMethod, SplitPaymentShare } from '../../types/billing.types';
import { Modal } from '../../components/ui/Modal';
import { Button } from '../../components/ui/Button';
import { useBilling } from '../../context/BillingContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { formatINR } from '../../utils/formatters';
import { Banknote, QrCode, Split, Check, AlertCircle } from 'lucide-react';

interface CollectPaymentModalProps {
  bill: Bill | null;
  isOpen: boolean;
  onClose: () => void;
  onCollected?: (updated: Bill) => void;
}

export const CollectPaymentModal: React.FC<CollectPaymentModalProps> = ({
  bill,
  isOpen,
  onClose,
  onCollected,
}) => {
  const { recordBillPayment } = useBilling();
  const { currentUser } = useAuth();
  const { success, error: toastError } = useToast();

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [amountInput, setAmountInput] = useState<string>('');
  const [cashShare, setCashShare] = useState<string>('0');
  const [upiShare, setUpiShare] = useState<string>('0');
  const [upiRef, setUpiRef] = useState<string>('');
  const [upiConfirmed, setUpiConfirmed] = useState<boolean>(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submitLockRef = useRef(false);

  const prevPaid = bill ? (bill.paidAmount ?? (bill.status === 'settled' ? bill.finalTotal : 0)) : 0;
  const remainingDue = bill ? (bill.balanceDue ?? Math.max(0, bill.finalTotal - prevPaid)) : 0;

  const isExact = bill ? bill.billingMode === 'exact_seconds' : false;
  const roundAmt = (v: number) => (isExact ? Math.round(v * 100) / 100 : Math.round(v));

  useEffect(() => {
    if (!isOpen || !bill) return;
    const paid = bill.paidAmount ?? (bill.status === 'settled' ? bill.finalTotal : 0);
    const due = bill.balanceDue ?? Math.max(0, bill.finalTotal - paid);
    const duePaise = Math.round(due * 100);
    const halfCash = bill.billingMode === 'exact_seconds' ? Math.floor(duePaise / 2) / 100 : Math.floor(due / 2);
    const halfUpi = bill.billingMode === 'exact_seconds' ? (duePaise - Math.floor(duePaise / 2)) / 100 : due - Math.floor(due / 2);
    setPaymentMethod('cash');
    setAmountInput(String(due));
    setCashShare(String(halfCash));
    setUpiShare(String(halfUpi));
    setUpiRef('');
    setUpiConfirmed(false);
    setFormError(null);
    setIsSubmitting(false);
    submitLockRef.current = false;
  }, [isOpen, bill]);

  if (!bill) return null;

  const amountNum = roundAmt(Number(amountInput) || 0);
  const cashNum = roundAmt(Number(cashShare) || 0);
  const upiNum = roundAmt(Number(upiShare) || 0);
  const splitSumPaise = Math.round(cashNum * 100) + Math.round(upiNum * 100);
  const splitSum = splitSumPaise / 100;
  const needsUpiConfirm =
    (paymentMethod === 'upi' && amountNum > 0) || (paymentMethod === 'split' && upiNum > 0);
  const splitValid =
    paymentMethod !== 'split' ||
    (cashNum >= 0 && upiNum >= 0 && splitSumPaise === Math.round(amountNum * 100));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLockRef.current || isSubmitting) return;
    setFormError(null);

    if (amountNum <= 0 || Math.round(amountNum * 100) > Math.round(remainingDue * 100)) {
      setFormError(`Enter an amount between ${isExact ? '₹0.01' : '₹1'} and ${formatINR(remainingDue, isExact)}.`);
      return;
    }

    if (!splitValid) {
      setFormError(
        `Split total (${formatINR(splitSum)}) must equal payment amount (${formatINR(amountNum)}).`
      );
      return;
    }

    if (needsUpiConfirm && !upiConfirmed) {
      setFormError('Please confirm that the UPI payment has actually been received before recording.');
      return;
    }

    const splitShares: SplitPaymentShare[] | undefined =
      paymentMethod === 'split'
        ? [
            { method: 'cash', amount: cashNum },
            {
              method: 'upi',
              amount: upiNum,
              referenceNotes: upiRef.trim() ? `UPI Ref: ${upiRef.trim()}` : undefined,
            },
          ]
        : undefined;

    submitLockRef.current = true;
    setIsSubmitting(true);
    try {
      const res = await recordBillPayment(bill.id, {
        paymentMethod,
        amount: amountNum,
        splitShares,
        upiReference: upiRef.trim() || undefined,
        staffName: currentUser?.name || 'Cashier',
      });

      if (!res.success || !res.bill) {
        const msg = res.error || 'Unable to record payment.';
        setFormError(msg);
        toastError(msg, 'Payment Blocked');
        submitLockRef.current = false;
        setIsSubmitting(false);
        return;
      }

      success(
        `Recorded ${formatINR(amountNum)} for #${res.bill.invoiceNumber} (${res.bill.status.toUpperCase()}).`,
        res.bill.status === 'settled' ? 'Invoice Paid in Full' : 'Partial Payment Recorded'
      );
      onCollected?.(res.bill);
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Network error recording payment.';
      setFormError(msg);
      toastError(msg, 'Payment Error');
      submitLockRef.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Collect Payment · #${bill.invoiceNumber}`}
      subtitle={`${bill.customerName} · ${bill.tableName || 'Counter Sale'}`}
      maxWidth="md"
      footer={
        <div className="flex items-center justify-end gap-2 w-full">
          <Button type="button" variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="collect-payment-form"
            variant="gold"
            disabled={isSubmitting || amountNum <= 0 || amountNum > remainingDue || !splitValid}
            icon={<Check className="w-4 h-4" />}
            className="font-bold"
          >
            {isSubmitting ? 'Recording...' : `Record ${formatINR(Math.max(0, amountNum), isExact)}`}
          </Button>
        </div>
      }
    >
      <form id="collect-payment-form" onSubmit={handleSubmit} className="space-y-4">
        {formError && (
          <div
            role="alert"
            className="p-3 rounded-[10px] bg-[#EF4444]/12 border border-[#EF4444]/30 text-[#FCA5A5] text-[12px] flex items-center gap-2 font-medium"
          >
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        <div className="bg-[#121615] border border-[#2C3732] rounded-[10px] p-3.5 space-y-1.5 text-[12px]">
          <div className="flex justify-between text-[#9AA8A1]">
            <span>Invoice Total</span>
            <span className="font-mono text-[#F1F5F3] font-semibold">{formatINR(bill.finalTotal, isExact)}</span>
          </div>
          <div className="flex justify-between text-[#9AA8A1]">
            <span>Already Paid</span>
            <span className="font-mono text-[#4ADE80] font-semibold">{formatINR(prevPaid, isExact)}</span>
          </div>
          <div className="flex justify-between pt-1.5 border-t border-[#26302C] text-[14px] font-bold">
            <span className="text-[#F1F5F3]">Remaining Balance</span>
            <span className="font-mono text-[#F29D5C]">{formatINR(remainingDue, isExact)}</span>
          </div>
        </div>

        <div>
          <label htmlFor="collect-amount-input" className="block text-[12px] font-semibold text-[#F1F5F3] mb-1.5">
            Amount Received Now (₹)
          </label>
          <input
            id="collect-amount-input"
            type="number"
            inputMode={isExact ? 'decimal' : 'numeric'}
            step={isExact ? '0.01' : '1'}
            min={isExact ? 0.01 : 1}
            max={remainingDue}
            value={amountInput}
            onChange={(e) => setAmountInput(e.target.value)}
            className="tcn-input font-mono text-[15px] font-bold"
          />
          {amountNum > 0 && Math.round(amountNum * 100) < Math.round(remainingDue * 100) && (
            <p className="text-[11px] text-[#F29D5C] mt-1">
              Balance after this payment: {formatINR((Math.round(remainingDue * 100) - Math.round(amountNum * 100)) / 100, isExact)} (remains Partial)
            </p>
          )}
        </div>

        <div>
          <span className="block text-[12px] font-semibold text-[#9AA8A1] uppercase tracking-wider mb-1.5">
            Payment Method
          </span>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: 'cash', label: 'Cash', icon: Banknote },
                { id: 'upi', label: 'UPI', icon: QrCode },
                { id: 'split', label: 'Split', icon: Split },
              ] as const
            ).map(({ id, label, icon: Icon }) => {
              const active = paymentMethod === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setPaymentMethod(id);
                    setUpiConfirmed(false);
                    setFormError(null);
                  }}
                  aria-pressed={active}
                  className={`py-2.5 px-3 rounded-[9px] border text-[12px] font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                    active
                      ? 'bg-[#155D43]/30 border-[#22C55E]/60 text-[#4ADE80]'
                      : 'bg-[#1D2421] border-[#26302C] text-[#F1F5F3] hover:border-[#33413B]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {paymentMethod === 'split' && (
          <div className="bg-[#1D2421] border border-[#26302C] rounded-[10px] p-3 space-y-2">
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label htmlFor="collect-cash-share" className="block text-[11px] text-[#9AA8A1] mb-1">
                  Cash Amount (₹)
                </label>
                <input
                  id="collect-cash-share"
                  type="number"
                  step={isExact ? '0.01' : '1'}
                  min={0}
                  value={cashShare}
                  onChange={(e) => setCashShare(e.target.value)}
                  className="tcn-input font-mono"
                />
              </div>
              <div>
                <label htmlFor="collect-upi-share" className="block text-[11px] text-[#9AA8A1] mb-1">
                  UPI Amount (₹)
                </label>
                <input
                  id="collect-upi-share"
                  type="number"
                  step={isExact ? '0.01' : '1'}
                  min={0}
                  value={upiShare}
                  onChange={(e) => setUpiShare(e.target.value)}
                  className="tcn-input font-mono"
                />
              </div>
            </div>
            <div className="flex justify-between text-[11px] font-medium">
              <span className="text-[#9AA8A1]">Combined:</span>
              <span className={`font-mono font-bold ${splitValid ? 'text-[#4ADE80]' : 'text-[#FCA5A5]'}`}>
                {formatINR(splitSum, isExact)} / {formatINR(Math.max(0, amountNum), isExact)}
              </span>
            </div>
          </div>
        )}

        {(paymentMethod === 'upi' || paymentMethod === 'split') && (
          <div className="space-y-2.5">
            <div>
              <label htmlFor="collect-upi-ref" className="block text-[11px] font-medium text-[#9AA8A1] mb-1">
                UPI Transaction Reference / UTR (Optional)
              </label>
              <input
                id="collect-upi-ref"
                type="text"
                value={upiRef}
                onChange={(e) => setUpiRef(e.target.value)}
                placeholder="e.g. 435198234012"
                className="tcn-input font-mono"
              />
            </div>

            {needsUpiConfirm && (
              <label className="flex items-start gap-2 text-[12px] text-[#F1F5F3] bg-[#E07A2F]/10 border border-[#E07A2F]/35 rounded-[8px] p-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={upiConfirmed}
                  onChange={(e) => setUpiConfirmed(e.target.checked)}
                  className="mt-0.5 accent-[#155D43]"
                />
                <span>I confirm the UPI payment has been received in the cafe account.</span>
              </label>
            )}
          </div>
        )}
      </form>
    </Modal>
  );
};
