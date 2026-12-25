import React, { useState } from 'react';
import { Table } from '../../types/table.types';
import { Modal } from '../../components/ui/Modal';
import { Button } from '../../components/ui/Button';
import { useTables } from '../../context/TableContext';
import { useCustomers } from '../../context/CustomerContext';
import { formatINR } from '../../utils/formatters';
import { Users, Play, Clock, Plus, Minus } from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { CustomerAutoSuggestInput } from '../../components/ui/CustomerAutoSuggestInput';
import { KnownCustomerSummary } from '../../hooks/useCustomerLookup';
import {
  EXTRA_PLAYER_FEE,
  EXTRA_PLAYER_THRESHOLD,
  calculateExtraPlayerCharge,
} from '../../utils/timer';

interface StartSessionDialogProps {
  table: Table | null;
  isOpen: boolean;
  onClose: () => void;
}

export const StartSessionDialog: React.FC<StartSessionDialogProps> = ({
  table,
  isOpen,
  onClose,
}) => {
  const { startSession } = useTables();
  const { customers, addCustomer, updateCustomer } = useCustomers();
  const { warning, success } = useToast();

  const [selectedCustomer, setSelectedCustomer] = useState<KnownCustomerSummary | null>(null);
  const [guestName, setGuestName] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [playersCount, setPlayersCount] = useState(2);
  const [plannedDuration, setPlannedDuration] = useState<number>(60);
  const [notes, setNotes] = useState('');

  if (!table) return null;

  const handleStart = (e: React.FormEvent) => {
    e.preventDefault();
    if (!guestName.trim()) {
      warning('Please enter a customer or player name.', 'Missing Player Name');
      return;
    }

    const cleanName = guestName.trim();
    const cleanPhone = guestPhone.trim();
    const cleanPhoneDigits = cleanPhone.replace(/\D/g, '');
    let finalCustomerId = selectedCustomer?.id;

    const existingCrm = customers.find(
      (c) =>
        (cleanPhoneDigits.length >= 6 && c.phone.replace(/\D/g, '') === cleanPhoneDigits) ||
        c.name.toLowerCase().trim() === cleanName.toLowerCase()
    );

    if (existingCrm) {
      finalCustomerId = existingCrm.id;
      updateCustomer(existingCrm.id, {
        lastVisit: new Date().toISOString(),
        notes: notes.trim()
          ? existingCrm.notes
            ? `${existingCrm.notes}; ${notes.trim()}`
            : notes.trim()
          : existingCrm.notes,
      });
    } else if (cleanPhone) {
      const newCust = addCustomer({
        name: cleanName,
        phone: cleanPhone,
        tier: 'standard',
        preferredGame: table.type,
        notes: notes.trim() || undefined,
      });
      finalCustomerId = newCust.id;
    }

    startSession({
      tableId: table.id,
      primaryCustomerName: cleanName,
      primaryCustomerPhone: cleanPhone || undefined,
      customerId: finalCustomerId || undefined,
      playersCount,
      playerNames: [cleanName],
      plannedDurationMinutes: plannedDuration > 0 ? plannedDuration : undefined,
      notes: notes.trim() || undefined,
    });

    success(`Session started on ${table.name}.`, 'Table Active');

    setGuestName('');
    setGuestPhone('');
    setSelectedCustomer(null);
    setNotes('');
    onClose();
  };

  const formId = 'start-session-form';
  const perMinuteDisplay = (table.ratePerMinute ?? table.ratePerHour / 60).toFixed(2);
  const { extraPlayers, extraPlayerFee } = calculateExtraPlayerCharge(playersCount);
  const plannedSlotCharge =
    plannedDuration > 0 ? Math.round((plannedDuration / 60) * table.ratePerHour) : 0;
  const estimatedStartTotal = plannedSlotCharge + extraPlayerFee;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Start Session — ${table.name}`}
      subtitle={`${table.size} · ${formatINR(table.ratePerHour)}/hr (₹${perMinuteDisplay}/min)`}
      maxWidth="md"
      footer={
        <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 w-full">
          <Button variant="secondary" size="md" type="button" onClick={onClose} className="w-full sm:w-auto">
            Cancel
          </Button>
          <Button variant="primary" size="md" type="submit" form={formId} icon={<Play className="w-4 h-4" />} className="w-full sm:w-auto">
            Start Session
          </Button>
        </div>
      }
    >
      <form id={formId} onSubmit={handleStart} className="space-y-4">
        <CustomerAutoSuggestInput
          customerName={guestName}
          setCustomerName={setGuestName}
          customerPhone={guestPhone}
          setCustomerPhone={setGuestPhone}
          selectedCustomer={selectedCustomer}
          setSelectedCustomer={setSelectedCustomer}
          nameLabel="Customer / Host Name"
          phoneLabel="Phone Number"
          required={true}
          onCustomerSelected={(cust) => {
            if (cust.notes && !notes) setNotes(cust.notes);
          }}
        />

        <div>
          <label className="block text-[12px] font-semibold text-[#567C8E] uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-[#0F7B4B]" /> Expected Duration
          </label>
          <div className="grid grid-cols-5 gap-2">
            {[
              { mins: 0, label: 'Open' },
              { mins: 30, label: '30m' },
              { mins: 60, label: '1h' },
              { mins: 90, label: '1.5h' },
              { mins: 120, label: '2h' },
            ].map((opt) => (
              <button
                key={opt.mins}
                type="button"
                onClick={() => setPlannedDuration(opt.mins)}
                className={`min-h-[40px] rounded-[8px] text-[12px] font-semibold border transition-colors ${
                  plannedDuration === opt.mins
                    ? 'bg-[#1769AA] text-[#FFFFFF] border-[#16A765]/50'
                    : 'bg-[#FFFFFF] text-[#10243A] border-[#E2F0F9] hover:bg-[#EAF5FC]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <p className="text-[11px] text-[#567C8E] mt-1">
            Playing past your slot auto-calculates extra charges at ₹{perMinuteDisplay}/min.
          </p>
        </div>

        <div>
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <label className="text-[12px] font-semibold text-[#567C8E] uppercase tracking-wider flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-[#0F7B4B]" /> Players
            </label>
            <span className="text-[11px] font-medium text-[#567C8E]">
              ₹{EXTRA_PLAYER_FEE} per extra player above {EXTRA_PLAYER_THRESHOLD}
            </span>
          </div>
          <div className="grid grid-cols-6 gap-1.5">
            {[1, 2, 3, 4, 5, 6].map((count) => (
              <button
                key={count}
                type="button"
                onClick={() => setPlayersCount(count)}
                className={`min-h-[40px] rounded-[8px] text-[12px] font-semibold border transition-colors ${
                  playersCount === count
                    ? 'bg-[#1769AA] text-[#FFFFFF] border-[#16A765]/50'
                    : 'bg-[#FFFFFF] text-[#10243A] border-[#E2F0F9] hover:bg-[#EAF5FC]'
                }`}
              >
                {count === 1 ? '1 Solo' : `${count}P`}
              </button>
            ))}
          </div>
          <div className="mt-2 flex items-center justify-between gap-2 px-3 py-2 rounded-[10px] bg-[#EAF5FC] border border-[#E2F0F9]">
            <div className="flex items-center gap-2">
              <span className="text-[12px] font-medium text-[#10243A]">Total Players:</span>
              <div className="inline-flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setPlayersCount((p) => Math.max(1, p - 1))}
                  className="w-7 h-7 rounded-[6px] bg-[#FFFFFF] border border-[#E2F0F9] flex items-center justify-center text-[#10243A] hover:border-[#16A765]/50"
                  aria-label="Decrease players"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="w-7 text-center font-mono font-bold text-[13px] text-[#10243A] tabular-nums">
                  {playersCount}
                </span>
                <button
                  type="button"
                  onClick={() => setPlayersCount((p) => Math.min(12, p + 1))}
                  className="w-7 h-7 rounded-[6px] bg-[#1769AA] text-[#FFFFFF] flex items-center justify-center hover:bg-[#10243A]"
                  aria-label="Increase players"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {extraPlayers > 0 ? (
              <span className="text-[12px] font-semibold text-[#1769AA] bg-[#1769AA]/16 border border-[#1769AA]/38 px-2.5 py-0.5 rounded-[6px] tabular-nums">
                +{extraPlayers} Extra ({formatINR(extraPlayerFee)})
              </span>
            ) : (
              <span className="text-[11px] text-[#0F7B4B] font-medium">
                Up to 4 players included
              </span>
            )}
          </div>
        </div>

        {/* Auto-Calculated Rate Preview */}
        <div className="px-3.5 py-2.5 rounded-[10px] bg-[#1769AA]/18 border border-[#D4E5F0] flex items-center justify-between gap-2 text-[12px]">
          <span className="text-[#10243A] font-medium">
            {plannedDuration > 0 ? `Est. ${plannedDuration}m slot` : 'Open timer'}
            {extraPlayers > 0 ? ` + ${extraPlayers} extra player(s)` : ''}
          </span>
          <span className="font-mono font-bold text-[#0F7B4B] tabular-nums">
            {plannedDuration > 0 ? formatINR(estimatedStartTotal) : extraPlayerFee > 0 ? `+${formatINR(extraPlayerFee)} + ₹${perMinuteDisplay}/m` : `₹${perMinuteDisplay}/min`}
          </span>
        </div>

        <div>
          <label htmlFor="session-notes" className="block text-[12px] font-semibold text-[#567C8E] mb-1">
            Notes (Optional)
          </label>
          <input
            id="session-notes"
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Special requests or cue notes"
            className="tcn-input"
          />
        </div>
      </form>
    </Modal>
  );
};
