/* Brex & Thermal POS Design System – Exact Match to TCN Production Thermal Bill */

import React, { useState, useEffect } from 'react';
import { Bill } from '../../types/billing.types';
import { Modal } from '../../components/ui/Modal';
import { Button } from '../../components/ui/Button';
import { formatINR, formatDateTime, formatTimeOnly } from '../../utils/formatters';
import { printThermalReceipt } from '../../utils/printReceipt';
import { getReceiptConfig, onReceiptConfigChange } from '../../utils/receiptStorage';
import { buildWhatsAppBillUrl } from '../../utils/domainEngine';
import { ReceiptConfig } from '../../types/receipt.types';
import { Printer, CheckCircle, Copy, Pencil, MessageCircle, Banknote } from 'lucide-react';
import { useBilling } from '../../context/BillingContext';
import { useToast } from '../../context/ToastContext';
import { EditBillModal } from './EditBillModal';
import { CollectPaymentModal } from './CollectPaymentModal';

interface InvoiceReceiptProps {
  bill: Bill | null;
  isOpen: boolean;
  onClose: () => void;
}

export const InvoiceReceipt: React.FC<InvoiceReceiptProps> = ({
  bill,
  isOpen,
  onClose,
}) => {
  const [config, setConfig] = useState<ReceiptConfig>(getReceiptConfig);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isCollectModalOpen, setIsCollectModalOpen] = useState(false);
  const { bills } = useBilling();
  const { addToast } = useToast();

  // Keep live bill reference in case bill was updated
  const liveBill = bill ? bills.find((b) => b.id === bill.id) || bill : null;

  useEffect(() => {
    setConfig(getReceiptConfig());
    const unsubscribe = onReceiptConfigChange((updated) => setConfig(updated));
    return unsubscribe;
  }, []);

  if (!liveBill) return null;

  const currentBill = liveBill;

  const handlePrint = () => {
    printThermalReceipt(currentBill, config);
  };

  const copyReceiptSummary = () => {
    const text = `${config.venueName}
Invoice: ${currentBill.invoiceNumber}
Date: ${formatDateTime(currentBill.settledAt || currentBill.createdAt)}
Customer: ${currentBill.customerName}${currentBill.customerPhone ? ` (${currentBill.customerPhone})` : ''}
Table: ${currentBill.tableName || 'N/A'}${
      currentBill.sessionStartTime
        ? `\nStart Time: ${formatTimeOnly(currentBill.sessionStartTime)}\nEnd Time: ${formatTimeOnly(currentBill.sessionEndTime || currentBill.settledAt)}`
        : ''
    }
Total Paid: ${formatINR(currentBill.finalTotal)} via ${currentBill.paymentMethod.toUpperCase()}
${config.footerMessage1}`;

    navigator.clipboard.writeText(text);
    addToast({ type: 'success', title: 'Copied', message: 'Invoice details copied to clipboard' });
  };

  const handleWhatsAppShare = () => {
    const waUrl = buildWhatsAppBillUrl(currentBill, config);
    window.open(waUrl, '_blank', 'noopener,noreferrer');
  };

  const startTimeStr = currentBill.sessionStartTime ? formatTimeOnly(currentBill.sessionStartTime) : null;
  const endTimeStr = currentBill.sessionEndTime
    ? formatTimeOnly(currentBill.sessionEndTime)
    : currentBill.settledAt
    ? formatTimeOnly(currentBill.settledAt)
    : null;
  const paidAmountVal =
    currentBill.paidAmount ?? (currentBill.status === 'settled' ? currentBill.finalTotal : 0);
  const balanceDueVal =
    currentBill.balanceDue ?? Math.max(0, currentBill.finalTotal - paidAmountVal);
  const canCollectBalance =
    (currentBill.status === 'pending' || currentBill.status === 'partial') && balanceDueVal > 0;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={canCollectBalance ? `Invoice #${currentBill.invoiceNumber} (${currentBill.status.toUpperCase()})` : 'Settlement Complete'}
      subtitle={
        canCollectBalance
          ? `Remaining balance: ${formatINR(balanceDueVal)}`
          : `Invoice #${currentBill.invoiceNumber} finalized successfully`
      }
      maxWidth="xl"
    >
      <div className="space-y-4">
        {/* Status Banner */}
        <div
          className={`rounded-[6px] p-3 flex flex-wrap items-center justify-between gap-2 text-xs print:hidden ${
            currentBill.status === 'voided'
              ? 'bg-[#DC2626]/12 border border-[#DC2626]/30 text-[#B91C1C]'
              : currentBill.status === 'pending' || currentBill.status === 'partial'
              ? 'bg-[#0A4174]/12 border border-[#0A4174]/35 text-[#0A4174]'
              : 'bg-[#16A34A]/10 border border-[#16A34A]/30 text-[#15803D]'
          }`}
        >
          <div className="flex items-center gap-2 font-medium">
            <CheckCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              {currentBill.status === 'voided'
                ? 'Invoice marked voided'
                : currentBill.status === 'pending'
                ? `Unpaid invoice · Due: ${formatINR(balanceDueVal)}`
                : currentBill.status === 'partial'
                ? `Partial payment · Paid: ${formatINR(paidAmountVal)} · Due: ${formatINR(balanceDueVal)}`
                : 'Settled invoice'}
            </span>
          </div>
          {canCollectBalance ? (
            <button
              type="button"
              onClick={() => setIsCollectModalOpen(true)}
              className="px-2.5 py-1 rounded-[6px] bg-[#0A4174] hover:bg-[#001D39] text-[#FFFFFF] font-bold text-[11px] inline-flex items-center gap-1 transition-colors"
            >
              <Banknote className="w-3.5 h-3.5" aria-hidden="true" />
              Collect Balance
            </button>
          ) : currentBill.updatedAt ? (
            <span className="text-[12px] font-mono tabular-nums">
              Updated: {formatDateTime(currentBill.updatedAt)}
            </span>
          ) : null}
        </div>

        {/* Thermal Receipt Paper Card */}
        <div
          id="tcn-thermal-receipt-card"
          className="bg-[#FFFFFF] text-[#18202C] border border-[#001D39] rounded-[8px] p-5 sm:p-7 font-mono text-xs shadow-[0px_4px_16px_rgba(0,0,0,0.06)] space-y-3.5 max-w-[380px] mx-auto print:border-none print:shadow-none print:p-0 print:m-0 print:w-full"
        >
          {/* Brand Header */}
          <div className="text-center space-y-1">
            <h2 className="text-base font-medium text-[#18202C] font-sans tracking-wide uppercase">
              {config.venueName}
            </h2>
            {config.tagline && (
              <div className="text-[11px] text-[#555555]">
                {config.tagline}
              </div>
            )}
            {config.addressLine && (
              <div className="text-[10px] text-[#666666]">
                {config.addressLine}
              </div>
            )}
            {config.contactPhone && (
              <div className="text-[10px] text-[#666666]">
                Tel: {config.contactPhone}
              </div>
            )}
          </div>

          {/* Dashed Divider */}
          <div className="border-b border-dashed border-[#888888]" />

          {/* Metadata Section */}
          <div className="space-y-1 text-[11px] text-[#222222]">
            <div className="flex justify-between items-baseline">
              <span className="text-[#444444]">Invoice No:</span>
              <span className="font-bold text-[#18202C]">{currentBill.invoiceNumber}</span>
            </div>
            <div className="flex justify-between items-baseline">
              <span className="text-[#444444]">Date & Time:</span>
              <span className="text-[#111111]">{formatDateTime(currentBill.settledAt || currentBill.createdAt)}</span>
            </div>
            {config.showCustomerName && currentBill.customerName && (
              <div className="flex justify-between items-baseline">
                <span className="text-[#444444]">Customer:</span>
                <span className="font-bold text-[#18202C]">{currentBill.customerName}</span>
              </div>
            )}
            {currentBill.customerPhone && (
              <div className="flex justify-between items-baseline">
                <span className="text-[#444444]">Phone:</span>
                <span className="font-bold text-[#18202C]">{currentBill.customerPhone}</span>
              </div>
            )}
            {currentBill.tableName && (
              <div className="flex justify-between items-baseline">
                <span className="text-[#444444]">Table:</span>
                <span className="text-[#111111]">{currentBill.tableName}</span>
              </div>
            )}
            {config.showStartEndTime && startTimeStr && (
              <div className="flex justify-between items-baseline">
                <span className="text-[#444444]">Start Time:</span>
                <span className="font-bold text-[#18202C]">{startTimeStr}</span>
              </div>
            )}
            {config.showStartEndTime && endTimeStr && (
              <div className="flex justify-between items-baseline">
                <span className="text-[#444444]">End Time:</span>
                <span className="font-bold text-[#18202C]">{endTimeStr}</span>
              </div>
            )}
            {config.showCashier && (
              <div className="flex justify-between items-baseline">
                <span className="text-[#444444]">Cashier:</span>
                <span className="text-[#111111]">
                  {currentBill.settledByStaff || config.defaultCashierName || 'Duty Cashier'}
                </span>
              </div>
            )}
          </div>

          {/* Dashed Divider */}
          <div className="border-b border-dashed border-[#888888]" />

          {/* Items Table */}
          <div className="space-y-2">
            <div className="flex justify-between font-bold text-[11px] text-[#18202C] pb-1">
              <span>Description</span>
              <span>Amt (₹)</span>
            </div>

            {currentBill.items.map((item, idx) => (
              <div key={idx} className="text-[11px] text-[#18202C] space-y-0.5">
                <div className="flex justify-between items-baseline">
                  <span className="pr-2 font-medium">
                    {item.quantity > 1 ? `${item.quantity}x ` : ''}
                    {item.title}
                  </span>
                  <span className="font-semibold text-[#18202C]">
                    {currentBill.billingMode === 'exact_seconds'
                      ? item.totalPrice.toFixed(2)
                      : item.totalPrice}
                  </span>
                </div>
                {item.subtitle && (
                  <div className="text-[10px] text-[#666666] pl-2 font-mono">
                    {item.subtitle}
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Dashed Divider */}
          <div className="border-b border-dashed border-[#888888]" />

          {/* Totals Section */}
          <div className="space-y-1.5 text-[11px] text-[#222222]">
            <div className="flex justify-between">
              <span className="text-[#444444]">Subtotal:</span>
              <span className="font-medium">
                {formatINR(currentBill.subtotal, currentBill.billingMode === 'exact_seconds')}
              </span>
            </div>

            {currentBill.discountAmount > 0 && (
              <div className="flex justify-between text-[#001D39] font-medium">
                <span>Discount ({currentBill.discountReason || 'Promo'}):</span>
                <span className="tabular-nums">
                  - {formatINR(currentBill.discountAmount, currentBill.billingMode === 'exact_seconds')}
                </span>
              </div>
            )}

            {currentBill.taxGstAmount > 0 && (
              <div className="flex justify-between text-[#444444]">
                <span>Tax / GST:</span>
                <span className="font-medium tabular-nums">
                  + {formatINR(currentBill.taxGstAmount, currentBill.billingMode === 'exact_seconds')}
                </span>
              </div>
            )}

            <div className="flex justify-between text-sm font-medium text-[#18202C] pt-1.5 font-sans items-baseline">
              <span>
                {currentBill.status === 'pending'
                  ? 'TOTAL DUE:'
                  : currentBill.status === 'partial'
                  ? 'TOTAL BILL:'
                  : currentBill.status === 'voided'
                  ? 'VOIDED:'
                  : 'TOTAL PAID:'}
              </span>
              <span className="font-mono tabular-nums font-bold text-[#001D39] text-base">
                {formatINR(currentBill.finalTotal, currentBill.billingMode === 'exact_seconds')}
              </span>
            </div>

            {(currentBill.status === 'partial' || currentBill.status === 'pending') && (
              <div className="space-y-0.5 text-[10px] text-[#222222] pt-0.5">
                <div className="flex justify-between">
                  <span className="text-[#444444]">Amount Paid:</span>
                  <span className="font-semibold tabular-nums">
                    {formatINR(paidAmountVal, currentBill.billingMode === 'exact_seconds')}
                  </span>
                </div>
                <div className="flex justify-between font-bold text-[#B45309]">
                  <span>Remaining Balance:</span>
                  <span className="tabular-nums">
                    {formatINR(balanceDueVal, currentBill.billingMode === 'exact_seconds')}
                  </span>
                </div>
              </div>
            )}

            {config.showPaymentMode && (
              <div className="flex justify-between text-[10px] text-[#555555] pt-0.5">
                <span>Payment Mode:</span>
                <span className="uppercase font-medium text-[#111111]">
                  {currentBill.paymentMethod} · {currentBill.status}
                </span>
              </div>
            )}
            {currentBill.paymentMethod === 'split' && currentBill.splitDetails && currentBill.splitDetails.length > 0 && (
              <div className="text-[10px] text-[#444444] pt-0.5 space-y-0.5">
                {currentBill.splitDetails.map((s, idx) => (
                  <div key={idx} className="flex justify-between">
                    <span className="uppercase">{s.method}{s.referenceNotes ? ` (${s.referenceNotes})` : ''}</span>
                    <span className="tabular-nums font-medium">
                      {formatINR(s.amount, currentBill.billingMode === 'exact_seconds')}
                    </span>
                  </div>
                ))}
              </div>
            )}
            {currentBill.notes && (
              <div className="text-[10px] text-[#555555] pt-1 border-t border-dashed border-[#001D39]">
                Note: {currentBill.notes}
              </div>
            )}
            {currentBill.updatedAt && (
              <div className="flex justify-between text-[10px] text-[#666666] pt-0.5">
                <span>Last Updated:</span>
                <span>{formatDateTime(currentBill.updatedAt)}</span>
              </div>
            )}
          </div>

          {/* Dashed Divider */}
          <div className="border-b border-dashed border-[#888888]" />

          {/* Footer Messages */}
          <div className="text-center text-[10px] text-[#555555] space-y-0.5 pt-0.5">
            {config.footerMessage1 && <div>{config.footerMessage1}</div>}
            {config.footerMessage2 && (
              <div className="text-[10px] text-[#64748B]">{config.footerMessage2}</div>
            )}
          </div>
        </div>

        {/* Modal Action Buttons (Hidden when printing) */}
        <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center justify-between gap-2 pt-3 border-t border-[#E3ECF2] print:hidden">
          <div className="grid grid-cols-3 sm:flex sm:flex-wrap items-center gap-2 w-full sm:w-auto">
            <Button
              variant="outline"
              size="md"
              onClick={copyReceiptSummary}
              className="w-full sm:w-auto min-h-[42px] px-3 whitespace-nowrap shrink-0 flex items-center justify-center gap-1.5"
            >
              <Copy className="w-4 h-4 text-[#567C8E] shrink-0" aria-hidden="true" />
              <span>Copy</span>
            </Button>
            <Button
              variant="outline"
              size="md"
              onClick={handleWhatsAppShare}
              className="w-full sm:w-auto min-h-[42px] px-3 whitespace-nowrap shrink-0 flex items-center justify-center gap-1.5 border-[#C7D9E5] bg-[#F3F6F9] text-[#15803D]"
            >
              <MessageCircle className="w-4 h-4 text-[#15803D] shrink-0" aria-hidden="true" />
              <span>WhatsApp</span>
            </Button>
            <Button
              variant="outline"
              size="md"
              onClick={() => setIsEditModalOpen(true)}
              className="w-full sm:w-auto min-h-[42px] px-3 whitespace-nowrap shrink-0 flex items-center justify-center gap-1.5"
            >
              <Pencil className="w-4 h-4 text-[#15803D] shrink-0" aria-hidden="true" />
              <span>Edit</span>
            </Button>
          </div>

          <div className="grid grid-cols-2 sm:flex items-center gap-2 w-full sm:w-auto shrink-0">
            <Button
              variant="outline"
              size="md"
              onClick={onClose}
              className="min-h-[42px] px-3.5 whitespace-nowrap shrink-0 w-full sm:w-auto"
            >
              Done
            </Button>
            <Button
              variant="primary"
              size="md"
              onClick={handlePrint}
              className="min-h-[42px] px-3.5 whitespace-nowrap shrink-0 w-full sm:w-auto flex items-center justify-center gap-1.5"
            >
              <Printer className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Print / PDF</span>
            </Button>
          </div>
        </div>
      </div>

      {/* Full Invoice Editor Modal */}
      {isEditModalOpen && (
        <EditBillModal
          bill={currentBill}
          isOpen={isEditModalOpen}
          onClose={() => setIsEditModalOpen(false)}
        />
      )}

      {/* Collect Pending / Partial Balance Modal */}
      {isCollectModalOpen && (
        <CollectPaymentModal
          bill={currentBill}
          isOpen={isCollectModalOpen}
          onClose={() => setIsCollectModalOpen(false)}
        />
      )}
    </Modal>
  );
};