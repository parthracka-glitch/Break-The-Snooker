import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Modal } from './Modal';
import { Button } from './Button';
import { AlertTriangle, ShieldAlert, KeyRound } from 'lucide-react';

interface AdminDeleteConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  entityType: 'bill' | 'session' | 'order';
  itemDetails: string;
  onConfirm: (reason: string, adminPin: string) => Promise<{ success: boolean; error?: string }>;
}

export const AdminDeleteConfirmModal: React.FC<AdminDeleteConfirmModalProps> = ({
  isOpen,
  onClose,
  title,
  entityType,
  itemDetails,
  onConfirm,
}) => {
  const { verifyAdminPin } = useAuth();
  const { success, error: toastError } = useToast();

  const [adminPin, setAdminPin] = useState('');
  const [deleteReason, setDeleteReason] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleClose = () => {
    setAdminPin('');
    setDeleteReason('');
    setErrorMessage(null);
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const enteredPin = adminPin.trim();
    if (enteredPin.length !== 4) {
      setErrorMessage('Admin PIN must be exactly 4 digits.');
      return;
    }

    if (!(await verifyAdminPin(enteredPin))) {
      setErrorMessage('Incorrect Admin PIN. Access denied.');
      return;
    }

    if (!deleteReason.trim()) {
      setErrorMessage('Please state a reason for archiving/deleting this record.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await onConfirm(deleteReason.trim(), enteredPin);
      if (res.success) {
        success(`Successfully deleted and archived ${entityType} record.`, 'Record Archived');
        handleClose();
      } else {
        setErrorMessage(res.error || 'Failed to delete record.');
        toastError(res.error || 'Deletion failed', 'Action Rejected');
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'An unexpected error occurred.';
      setErrorMessage(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const getEntityLabel = () => {
    switch (entityType) {
      case 'bill':
        return 'Tax Invoice & Bill Record';
      case 'session':
        return 'Table Game Session';
      case 'order':
        return 'Café Order Ticket';
      default:
        return 'Record';
    }
  };

  const formId = 'admin-delete-confirm-form';

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title={title}
      maxWidth="md"
      footer={
        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 w-full">
          <Button type="button" variant="secondary" size="md" onClick={handleClose} disabled={isSubmitting} className="w-full sm:w-auto">
            Cancel
          </Button>
          <Button
            type="submit"
            form={formId}
            variant="danger"
            size="md"
            disabled={isSubmitting || adminPin.length !== 4 || !deleteReason.trim()}
            icon={<ShieldAlert className="w-4 h-4" aria-hidden="true" />}
            className="w-full sm:w-auto"
          >
            {isSubmitting ? 'Archiving...' : 'Confirm Soft Delete'}
          </Button>
        </div>
      }
    >
      <form id={formId} onSubmit={handleSubmit} className="space-y-4">
        <div className="bg-[#DC2626]/10 border border-[#DC2626]/30 rounded-[10px] p-3.5 flex items-start gap-3 text-left">
          <AlertTriangle className="w-5 h-5 text-[#DC2626] shrink-0 mt-0.5" aria-hidden="true" />
          <div className="text-[12px] text-[#B91C1C] space-y-1">
            <div className="font-bold text-[13px] text-[#DC2626]">Permanent Soft-Delete &amp; Audit Archive</div>
            <p className="text-[12px] leading-relaxed">
              This will exclude this {getEntityLabel().toLowerCase()} from all revenue totals, register reports, and graphs. An audit entry with your admin signature will be retained.
            </p>
          </div>
        </div>

        <div className="bg-[#F3F6F9] border border-[#E3ECF2] rounded-[10px] p-3 text-xs space-y-1">
          <span className="text-[11px] uppercase font-semibold text-[#567C8E] tracking-wider">
            Target Item
          </span>
          <div className="font-semibold text-[#001D39] text-[13px]">{itemDetails}</div>
        </div>

        <div>
          <label htmlFor="admin-delete-reason" className="block text-[12px] font-semibold text-[#001D39] mb-1.5">
            Reason for Deletion <span className="text-[#DC2626]">*</span>
          </label>
          <textarea
            id="admin-delete-reason"
            required
            rows={2}
            value={deleteReason}
            onChange={(e) => setDeleteReason(e.target.value)}
            placeholder="e.g. Customer cancelled order / Test transaction / Billing dispute"
            className="tcn-input resize-none"
          />
        </div>

        <div>
          <label htmlFor="admin-delete-pin" className="block text-[12px] font-semibold text-[#001D39] mb-1.5 flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5 text-[#DC2626]" aria-hidden="true" /> Admin Authorization PIN <span className="text-[#DC2626]">*</span>
            </span>
            <span className="text-[11px] text-[#567C8E] font-medium">Admin Required</span>
          </label>
          <input
            id="admin-delete-pin"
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

        {errorMessage && (
          <div role="alert" className="text-[12px] text-[#B91C1C] font-semibold bg-[#DC2626]/12 p-2.5 rounded-[8px] border border-[#DC2626]/30">
            {errorMessage}
          </div>
        )}
      </form>
    </Modal>
  );
};
