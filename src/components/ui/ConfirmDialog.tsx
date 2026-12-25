import React, { useState, useEffect } from 'react';
import { AlertTriangle, ShieldAlert } from 'lucide-react';
import { Modal } from './Modal';
import { Button } from './Button';

export interface ConfirmDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'warning' | 'danger';
  requireTypedText?: string;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  isOpen,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'warning',
  requireTypedText,
}) => {
  const [typedValue, setTypedValue] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setTypedValue('');
      setIsSubmitting(false);
    }
  }, [isOpen]);

  const isConfirmedMatch =
    !requireTypedText || typedValue.trim().toUpperCase() === requireTypedText.toUpperCase();

  const handleConfirm = async () => {
    if (!isConfirmedMatch || isSubmitting) return;
    setIsSubmitting(true);
    try {
      await onConfirm();
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  const isDanger = variant === 'danger';

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      maxWidth="sm"
      footer={
        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 w-full">
          <Button
            type="button"
            variant="secondary"
            size="md"
            onClick={onClose}
            disabled={isSubmitting}
            className="w-full sm:w-auto"
          >
            {cancelLabel}
          </Button>
          <Button
            type="button"
            variant={isDanger ? 'danger' : 'primary'}
            size="md"
            onClick={handleConfirm}
            disabled={!isConfirmedMatch || isSubmitting}
            className="w-full sm:w-auto"
          >
            {isSubmitting ? 'Processing...' : confirmLabel}
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <div
          className={`rounded-[10px] p-3.5 border flex items-start gap-3 ${
            isDanger
              ? 'bg-[#E5485D]/10 border-[#E5485D]/30 text-[#C53045]'
              : 'bg-[#1769AA]/10 border-[#1769AA]/35 text-[#1769AA]'
          }`}
        >
          {isDanger ? (
            <ShieldAlert className="w-5 h-5 text-[#E5485D] shrink-0 mt-0.5" aria-hidden="true" />
          ) : (
            <AlertTriangle className="w-5 h-5 text-[#1769AA] shrink-0 mt-0.5" aria-hidden="true" />
          )}
          <p className="text-[13px] leading-relaxed font-medium prose-measure">{message}</p>
        </div>

        {requireTypedText && (
          <div>
            <label
              htmlFor="confirm-typed-input"
              className="block text-[12px] font-semibold text-[#10243A] mb-1.5"
            >
              Type <span className="font-mono text-[#C53045]">{requireTypedText}</span> to enable
            </label>
            <input
              id="confirm-typed-input"
              type="text"
              value={typedValue}
              onChange={(e) => setTypedValue(e.target.value)}
              placeholder={requireTypedText}
              autoComplete="off"
              className="tcn-input font-mono uppercase tracking-wider"
            />
          </div>
        )}
      </div>
    </Modal>
  );
};
