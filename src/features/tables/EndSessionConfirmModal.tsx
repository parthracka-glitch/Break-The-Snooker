import React from 'react';
import { Table } from '../../types/table.types';
import { Modal } from '../../components/ui/Modal';
import { Button } from '../../components/ui/Button';
import { useTables } from '../../context/TableContext';
import { useBilling } from '../../context/BillingContext';
import { formatDurationHMS, formatINR } from '../../utils/formatters';
import { getTableArea, getTableAreaLabel } from '../../utils/tableArea';
import { Receipt, Clock, AlertCircle } from 'lucide-react';

interface EndSessionConfirmModalProps {
  table: Table | null;
  isOpen: boolean;
  onClose: () => void;
  onConfirmProceedToBilling: (table: Table) => void;
}

export const EndSessionConfirmModal: React.FC<EndSessionConfirmModalProps> = ({
  table,
  isOpen,
  onClose,
  onConfirmProceedToBilling,
}) => {
  const { activeSessionsMap, tickCounter } = useTables();
  const { getPendingFolioForTable } = useBilling();

  if (!table || !isOpen) return null;

  const session = activeSessionsMap[table.id];
  const folio = getPendingFolioForTable(table.id);
  void tickCounter; // keeps elapsed preview live while confirming

  if (!session || !folio) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`End Session · ${table.name}`}
      subtitle={`${table.type === 'snooker' ? 'Snooker' : 'Pool'} · ${getTableAreaLabel(getTableArea(table))}`}
      maxWidth="sm"
      footer={
        <div className="flex flex-col-reverse sm:flex-row gap-2 w-full">
          <Button variant="secondary" onClick={onClose} className="flex-1">
            Keep Playing
          </Button>
          <Button
            variant="gold"
            onClick={() => onConfirmProceedToBilling(table)}
            icon={<Receipt className="w-4 h-4" />}
            className="flex-1 font-bold"
          >
            Proceed to Billing
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="p-3 rounded-[10px] bg-[#0A4174]/12 border border-[#0A4174]/35 flex items-start gap-2.5 text-[12px] text-[#0A4174]">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            Confirming pauses the timer and opens the billing screen to settle payment via Cash, UPI, Card, Wallet, or Split.
          </span>
        </div>

        <div className="rounded-[12px] bg-[#F3F6F9] border border-[#E3ECF2] p-3.5 space-y-2 text-[13px]">
          <div className="flex items-center justify-between text-[#567C8E]">
            <span>Customer</span>
            <span className="font-semibold text-[#001D39] truncate max-w-[190px]">
              {session.primaryCustomerName}
            </span>
          </div>
          <div className="flex items-center justify-between text-[#567C8E]">
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-[#0A4174]" /> Elapsed Time
            </span>
            <span className="font-semibold text-[#001D39] tabular-nums">
              {formatDurationHMS(folio.elapsedSeconds)}{' '}
              {folio.billingMode === 'exact_seconds'
                ? `(${folio.elapsedSeconds}s exact)`
                : `(${folio.billedMinutes}m)`}
            </span>
          </div>
          <div className="flex items-center justify-between text-[#567C8E]">
            <span>Table Charge ({formatINR(table.ratePerHour)}/hr)</span>
            <span className="text-[#001D39] tabular-nums">
              {formatINR(folio.baseTableCharge, folio.billingMode === 'exact_seconds')}
            </span>
          </div>
          {folio.extraPlayerFee > 0 && (
            <div className="flex items-center justify-between text-[#0A4174]">
              <span>Extra Players ({folio.extraPlayers})</span>
              <span className="tabular-nums">
                +{formatINR(folio.extraPlayerFee, folio.billingMode === 'exact_seconds')}
              </span>
            </div>
          )}
          {folio.cafeCharge > 0 && (
            <div className="flex items-center justify-between text-[#567C8E]">
              <span>Café Items</span>
              <span className="text-[#001D39] tabular-nums">
                +{formatINR(folio.cafeCharge, folio.billingMode === 'exact_seconds')}
              </span>
            </div>
          )}
          {folio.tierDiscountAmount > 0 && (
            <div className="flex items-center justify-between text-[#15803D]">
              <span>Member Discount</span>
              <span className="tabular-nums">
                -{formatINR(folio.tierDiscountAmount, folio.billingMode === 'exact_seconds')}
              </span>
            </div>
          )}
          <div className="pt-2 border-t border-[#E3ECF2] flex items-center justify-between">
            <span className="font-semibold text-[#001D39]">Estimated Final Amount</span>
            <span className="text-[18px] font-bold text-[#15803D] tabular-nums">
              {formatINR(folio.estimatedTotal, folio.billingMode === 'exact_seconds')}
            </span>
          </div>
        </div>
      </div>
    </Modal>
  );
};
