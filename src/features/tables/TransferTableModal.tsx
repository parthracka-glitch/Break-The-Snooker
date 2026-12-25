import React, { useState } from 'react';
import { Table } from '../../types/table.types';
import { Modal } from '../../components/ui/Modal';
import { Button } from '../../components/ui/Button';
import { useTables } from '../../context/TableContext';
import { formatINR } from '../../utils/formatters';
import { groupTablesByArea } from '../../utils/tableArea';
import { TableAreaHeader } from '../../components/tables/TableAreaHeader';
import { ArrowRightLeft } from 'lucide-react';
import { useToast } from '../../context/ToastContext';

interface TransferTableModalProps {
  sourceTable: Table | null;
  isOpen: boolean;
  onClose: () => void;
}

export const TransferTableModal: React.FC<TransferTableModalProps> = ({
  sourceTable,
  isOpen,
  onClose,
}) => {
  const { tables, transferSession } = useTables();
  const { warning, error: toastError, success: toastSuccess } = useToast();
  const [targetTableId, setTargetTableId] = useState('');
  const [reason, setReason] = useState('');

  if (!sourceTable) return null;

  const availableTables = tables.filter(
    (t) => t.status === 'available' && t.id !== sourceTable.id
  );

  const handleTransfer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetTableId) {
      warning('Please select an available destination table.', 'Target Required');
      return;
    }

    const ok = transferSession(sourceTable.id, targetTableId, reason);
    if (ok) {
      toastSuccess('Session transferred successfully.', 'Table Transferred');
      onClose();
    } else {
      toastError('Could not transfer table. Destination table might no longer be available.', 'Transfer Failed');
    }
  };

  const formId = 'transfer-table-form';

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Transfer Table Session"
      subtitle={`Move active session from ${sourceTable.name} to another free table`}
      maxWidth="md"
      footer={
        <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 w-full">
          <Button variant="secondary" size="md" type="button" onClick={onClose} className="w-full sm:w-auto">
            Cancel
          </Button>
          <Button
            variant="gold"
            size="md"
            type="submit"
            form={formId}
            disabled={!targetTableId || availableTables.length === 0}
            icon={<ArrowRightLeft className="w-4 h-4" aria-hidden="true" />}
            className="w-full sm:w-auto"
          >
            Confirm Move
          </Button>
        </div>
      }
    >
      <form id={formId} onSubmit={handleTransfer} className="space-y-4">
        {availableTables.length === 0 ? (
          <div className="p-4 bg-[#EF4444]/12 border border-[#EF4444]/30 rounded-[10px] text-center">
            <p className="text-[13px] text-[#FCA5A5] font-semibold">
              No other tables are currently available for transfer.
            </p>
          </div>
        ) : (
          <div>
            <label className="block text-[12px] font-semibold text-[#819189] uppercase tracking-wider mb-2.5">
              Select Destination Table
            </label>
            <div className="space-y-3.5">
              {groupTablesByArea(availableTables).map((section) => (
                <div key={section.area} className="space-y-2">
                  <TableAreaHeader
                    area={section.area}
                    title={section.title}
                    count={section.items.length}
                    availableCount={section.availableCount}
                    compact
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {section.items.map((t) => (
                      <button
                        type="button"
                        key={t.id}
                        onClick={() => setTargetTableId(t.id)}
                        aria-pressed={targetTableId === t.id}
                        className={`min-h-[58px] p-3 rounded-[10px] text-left transition-all ${
                          targetTableId === t.id
                            ? 'border-2 border-[#E07A2F] bg-[#155D43]/22 text-[#F1F5F3]'
                            : 'border border-[#26302C] bg-[#1D2421] text-[#F1F5F3] hover:border-[#33413B]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[13px] text-[#F1F5F3] truncate">{t.name}</span>
                          <span className="text-[12px] font-mono tabular-nums font-semibold text-[#4ADE80] shrink-0">
                            {formatINR(t.ratePerHour)}/hr
                          </span>
                        </div>
                        <div className="text-[11px] text-[#9AA8A1] mt-1 font-mono tabular-nums">
                          {t.size} · ₹{(t.ratePerMinute ?? t.ratePerHour / 60).toFixed(2)}/m
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div>
          <label htmlFor="transfer-table-reason" className="block text-[12px] font-medium text-[#F1F5F3] mb-1.5">
            Reason for Transfer (Optional)
          </label>
          <input
            id="transfer-table-reason"
            type="text"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Guest switched to Snooker table"
            className="tcn-input"
          />
        </div>
      </form>
    </Modal>
  );
};
