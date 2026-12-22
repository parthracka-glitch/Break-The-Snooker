/* Brex Design System – Fintech Modern, High-Contrast, Inter Typography */

import React, { useState } from 'react';
import { Bill } from '../../types/billing.types';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Modal } from '../../components/ui/Modal';
import { Button } from '../../components/ui/Button';
import { formatINR, formatDateTime } from '../../utils/formatters';
import { KeyRound, History, ArrowRight, ShieldCheck } from 'lucide-react';

interface EditBillAmountModalProps {
  bill: Bill;
  isOpen: boolean;
  onClose: () => void;
  onSave: (newAmount: number, reason: string, adminPin: string) => Promise<{ success: boolean; error?: string }>;
}

export const EditBillAmountModal: React.FC<EditBillAmountModalProps> = ({
  bill,
  isOpen,
  onClose,
  onSave,
}) => {
  const { verifyAdminPin } = useAuth();
  const { success, error: toastError } = useToast();

  const [newAmount, setNewAmount] = useState<number | ''>(bill.finalTotal);
  const [reason, setReason] = useState<string>('');
  const [adminPin, setAdminPin] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleClose = () => {
    setNewAmount(bill.finalTotal);
    setReason('');
    setAdminPin('');
    setErrorMessage(null);
    onClose();
  };

  const numNew = Number(newAmount);
  const diff = !isNaN(numNew) ? numNew - bill.finalTotal : 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (isNaN(numNew) || numNew < 0) {
      setErrorMessage('Please enter a valid positive bill total in INR.');
      return;
    }

    if (!reason.trim()) {
      setErrorMessage('Please provide a mandatory reason for adjusting this bill.');
      return;
    }

    const enteredPin = adminPin.trim();
    if (enteredPin.length !== 4) {
      setErrorMessage('Admin PIN must be exactly 4 digits.');
      return;
    }

    if (!(await verifyAdminPin(enteredPin))) {
      setErrorMessage('Incorrect Admin PIN. Access denied.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await onSave(numNew, reason.trim(), enteredPin);
      if (res.success) {
        success(
          `Invoice #${bill.invoiceNumber} updated to ${formatINR(numNew)}.`,
          'Bill Amount Adjusted'
        );
        handleClose();
      } else {
        setErrorMessage(res.error || 'Failed to update bill amount.');
        toastError(res.error || 'Update failed', 'Action Rejected');
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'An unexpected error occurred.';
      setErrorMessage(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title={`Edit Final Bill Amount: #${bill.invoiceNumber}`}
      maxWidth="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Notice Header */}
        <div className="bg-[#1D2421] border border-[#26302C] rounded-[8px] p-3 text-xs space-y-1">
          <div className="flex justify-between items-center text-[#9AA8A1]">
            <span>Customer: <strong className="text-[#F1F5F3]">{bill.customerName}</strong></span>
            <span>Date: {formatDateTime(bill.settledAt || bill.createdAt)}</span>
          </div>
          <div className="text-[12px] text-[#9AA8A1]">
            Table Time, Café Items, and hourly rates are locked to preserve audit integrity. Only the final settlement figure is editable.
          </div>
        </div>

        {/* Amount Adjustment Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 bg-[#161B19] border border-[#26302C] rounded-[8px]">
          <div>
            <label className="block text-[12px] font-semibold text-[#9AA8A1] uppercase tracking-wider mb-1">
              Current Final Amount
            </label>
            <div className="text-lg font-mono tabular-nums font-bold text-[#F1F5F3]">
              {formatINR(bill.finalTotal)}
            </div>
          </div>

          <div>
            <label htmlFor="edit-bill-amount-new" className="block text-[12px] font-semibold text-[#4ADE80] uppercase tracking-wider mb-1">
              New Final Amount (₹) <span className="text-[#4ADE80]">*</span>
            </label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-mono text-[#9AA8A1]" aria-hidden="true">₹</span>
              <input
                id="edit-bill-amount-new"
                type="number"
                min="0"
                step="1"
                required
                value={newAmount}
                onChange={(e) => setNewAmount(e.target.value === '' ? '' : Number(e.target.value))}
                placeholder="0"
                className="tcn-input pl-7 pr-3 font-mono tabular-nums font-bold border-[#22C55E]/50"
              />
            </div>
          </div>
        </div>

        {/* Live Variance Calculation */}
        {diff !== 0 && (
          <div
            className={`p-3 rounded-[6px] border text-[12px] flex items-center justify-between font-mono tabular-nums ${
              diff < 0
                ? 'bg-[#155D43]/24 border-[#0D9926]/30 text-[#4ADE80]'
                : 'bg-[#1D2421] border-[#22C55E]/30 text-[#4ADE80]'
            }`}
          >
            <span>Adjustment Variance:</span>
            <span className="font-bold">
              {diff > 0 ? `+ ${formatINR(diff)} (Addition)` : `- ${formatINR(Math.abs(diff))} (Reduction)`}
            </span>
          </div>
        )}

        {/* Reason for Edit */}
        <div>
          <label htmlFor="edit-bill-amount-reason" className="block text-[12px] font-semibold text-[#F1F5F3] mb-1.5">
            Reason for Adjustment <span className="text-[#FCA5A5]">*</span>
          </label>
          <input
            id="edit-bill-amount-reason"
            type="text"
            required
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. VIP discount approved, waived round-off"
            className="tcn-input"
          />
        </div>

        {/* Admin PIN */}
        <div>
          <label htmlFor="edit-bill-amount-pin" className="block text-[12px] font-semibold text-[#F1F5F3] mb-1.5 flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5 text-[#4ADE80]" aria-hidden="true" /> Admin Authorization PIN <span className="text-[#FCA5A5]">*</span>
            </span>
            <span className="text-[12px] text-[#9AA8A1] font-medium">Admin Required</span>
          </label>
          <input
            id="edit-bill-amount-pin"
            type="password"
            inputMode="numeric"
            maxLength={4}
            required
            value={adminPin}
            onChange={(e) => setAdminPin(e.target.value.replace(/\D/g, ''))}
            placeholder="Enter 4-digit Admin PIN"
            className="tcn-input text-center tracking-[0.5em] font-mono tabular-nums font-bold"
          />
        </div>

        {/* Error Notification */}
        {errorMessage && (
          <div role="alert" className="text-[12px] text-[#FCA5A5] font-semibold bg-[#EF4444]/12 p-2.5 rounded-[6px] border border-[#EF4444]/30">
            {errorMessage}
          </div>
        )}

        {/* Past Audit Log entries if this bill was previously edited */}
        {bill.auditLog && bill.auditLog.length > 0 && (
          <div className="pt-2 border-t border-[#26302C] space-y-1.5">
            <span className="text-[12px] uppercase font-bold text-[#9AA8A1] tracking-wider flex items-center gap-1">
              <History className="w-3.5 h-3.5" aria-hidden="true" /> Audit Log ({bill.auditLog.length} previous)
            </span>
            <div className="max-h-28 overflow-y-auto space-y-1.5 text-[12px] bg-[#1D2421] p-2.5 rounded-[6px] border border-[#26302C]/70">
              {bill.auditLog.map((log) => (
                <div key={log.id} className="text-[#9AA8A1] font-mono flex flex-col gap-0.5 tabular-nums">
                  <div className="flex items-center justify-between text-[#F1F5F3]">
                    <span>
                      {formatINR(log.originalAmount)} <ArrowRight className="inline w-3 h-3 mx-1" aria-hidden="true" /> {formatINR(log.newAmount)}
                    </span>
                    <span className="text-[12px] text-[#9AA8A1]">{log.changedBy}</span>
                  </div>
                  <div className="text-[12px]">{log.reason} · {formatDateTime(log.timestamp)}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Actions */}
        <div className="pt-3 border-t border-[#26302C] flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2">
          <Button type="button" variant="secondary" size="md" onClick={handleClose} disabled={isSubmitting} className="w-full sm:w-auto">
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            size="md"
            disabled={isSubmitting || adminPin.length !== 4 || !reason.trim() || newAmount === ''}
            icon={<ShieldCheck className="w-4 h-4" aria-hidden="true" />}
            className="w-full sm:w-auto"
          >
            {isSubmitting ? 'Saving...' : 'Save Amount & Log Audit'}
          </Button>
        </div>
      </form>
    </Modal>
  );
};
