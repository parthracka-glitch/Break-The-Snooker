import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Modal } from '../../components/ui/Modal';
import { Button } from '../../components/ui/Button';
import { useTables } from '../../context/TableContext';
import { useCustomers } from '../../context/CustomerContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { isExactSecondsBranch } from '../../config/branches';
import { TableType } from '../../types/table.types';
import { formatINR, formatTimeOnly } from '../../utils/formatters';
import { getTableArea, getTableAreaLabel, groupTablesByArea } from '../../utils/tableArea';
import { TableAreaHeader } from '../../components/tables/TableAreaHeader';
import {
  EXTRA_PLAYER_FEE,
  EXTRA_PLAYER_THRESHOLD,
  calculateExtraPlayerCharge,
} from '../../utils/timer';
import { CustomerAutoSuggestInput } from '../../components/ui/CustomerAutoSuggestInput';
import { KnownCustomerSummary } from '../../hooks/useCustomerLookup';
import {
  Play,
  Clock,
  Users,
  Plus,
  Minus,
  CheckCircle2,
  AlertCircle,
  Snowflake,
  Wind,
  ArrowRightLeft,
} from 'lucide-react';

interface WalkInBookingModalProps {
  isOpen: boolean;
  preselectTableId?: string | null;
  onClose: () => void;
}

const INDIAN_MOBILE_REGEX = /^(?:\+91|91|0)?([6-9]\d{9})$/;

function sanitizeIndianPhoneInput(raw: string): string {
  const trimmed = raw.trimStart();
  if (trimmed.startsWith('+')) {
    const digits = trimmed.slice(1).replace(/\D/g, '').slice(0, 12);
    return `+${digits}`;
  }
  const digits = trimmed.replace(/\D/g, '');
  if (digits.startsWith('91') && digits.length > 10) return digits.slice(0, 12);
  if (digits.startsWith('0')) return digits.slice(0, 11);
  return digits.slice(0, 10);
}

function validateIndianMobile(raw: string): { valid: boolean; normalized: string; error: string | null } {
  const cleaned = raw.replace(/[\s-]/g, '');
  if (!cleaned) {
    return { valid: true, normalized: '', error: null };
  }
  const match = cleaned.match(INDIAN_MOBILE_REGEX);
  if (match) {
    return { valid: true, normalized: match[1], error: null };
  }
  const digitsOnly = cleaned.replace(/\D/g, '');
  let coreDigits = digitsOnly;
  if (cleaned.startsWith('+91')) coreDigits = digitsOnly.slice(2);
  else if (digitsOnly.length > 10 && digitsOnly.startsWith('91')) coreDigits = digitsOnly.slice(2);
  else if (digitsOnly.length === 11 && digitsOnly.startsWith('0')) coreDigits = digitsOnly.slice(1);

  if (coreDigits.length > 0 && coreDigits.length < 10) {
    return {
      valid: false,
      normalized: '',
      error: 'Enter a valid 10-digit Indian mobile number (e.g. 9876543210).',
    };
  }
  if (coreDigits.length >= 10 && !/^[6-9]/.test(coreDigits)) {
    return {
      valid: false,
      normalized: '',
      error: 'Indian mobile numbers must start with 6, 7, 8, or 9.',
    };
  }
  return {
    valid: false,
    normalized: '',
    error: 'Enter a valid Indian mobile number or leave it blank.',
  };
}

function formatLiveClockWithSeconds(ms: number): string {
  return new Date(ms).toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
}

export const WalkInBookingModal: React.FC<WalkInBookingModalProps> = ({
  isOpen,
  preselectTableId,
  onClose,
}) => {
  const { tables, startSession, verifyTableAvailability } = useTables();
  const { customers, addCustomer, updateCustomer } = useCustomers();
  const { activeBranchId } = useAuth();
  const { success, warning, error: toastError } = useToast();

  const [gameType, setGameType] = useState<TableType>('pool');
  const [selectedTableId, setSelectedTableId] = useState<string>('');
  const [showTablePicker, setShowTablePicker] = useState<boolean>(true);
  const [playersCount, setPlayersCount] = useState<number>(2);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [selectedCustomer, setSelectedCustomer] = useState<KnownCustomerSummary | null>(null);
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitPhase, setSubmitPhase] = useState<'idle' | 'checking' | 'starting'>('idle');
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const submitLockRef = useRef(false);
  const guardReadyRef = useRef(false);
  const lastPreselectRef = useRef<string | null | undefined>(preselectTableId);
  const isSubmitting = submitPhase !== 'idle';
  const exactBranch = isExactSecondsBranch(activeBranchId);

  // Only truly available tables for the chosen game type
  const availableTablesForType = useMemo(
    () => tables.filter((t) => t.type === gameType && t.status === 'available'),
    [tables, gameType]
  );

  const availablePoolCount = useMemo(
    () => tables.filter((t) => t.type === 'pool' && t.status === 'available').length,
    [tables]
  );
  const availableSnookerCount = useMemo(
    () => tables.filter((t) => t.type === 'snooker' && t.status === 'available').length,
    [tables]
  );

  // Live wall clock preview so staff sees the exact start time that will be recorded
  useEffect(() => {
    if (!isOpen) return;
    setNowMs(Date.now());
    const id = setInterval(() => setNowMs(Date.now()), 1_000);
    return () => clearInterval(id);
  }, [isOpen]);

  // Initialize cleanly ONLY when modal opens
  useEffect(() => {
    if (!isOpen) return;

    setPlayersCount(2);
    setCustomerName('');
    setCustomerPhone('');
    setSelectedCustomer(null);
    setNotes('');
    setFormError(null);
    setSubmitPhase('idle');
    setNowMs(Date.now());
    submitLockRef.current = false;

    if (preselectTableId) {
      const target = tables.find((t) => t.id === preselectTableId && t.status === 'available');
      if (target) {
        setGameType(target.type);
        setSelectedTableId(target.id);
        setShowTablePicker(false);
        return;
      }
    }

    setShowTablePicker(true);
    const firstPool = tables.find((t) => t.type === 'pool' && t.status === 'available');
    const firstSnooker = tables.find((t) => t.type === 'snooker' && t.status === 'available');
    if (firstPool) {
      setGameType('pool');
      setSelectedTableId(firstPool.id);
    } else if (firstSnooker) {
      setGameType('snooker');
      setSelectedTableId(firstSnooker.id);
    } else {
      setGameType('pool');
      setSelectedTableId('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, preselectTableId]);

  // Keep selected table valid if availability changes while modal is open
  useEffect(() => {
    if (!isOpen) {
      guardReadyRef.current = false;
      lastPreselectRef.current = preselectTableId;
      return;
    }
    if (!guardReadyRef.current || lastPreselectRef.current !== preselectTableId) {
      guardReadyRef.current = true;
      lastPreselectRef.current = preselectTableId;
      return;
    }
    if (!availableTablesForType.some((t) => t.id === selectedTableId)) {
      setSelectedTableId(availableTablesForType[0]?.id || '');
      if (selectedTableId && !showTablePicker) {
        setShowTablePicker(true);
        setFormError('That table was just booked by another staff member. Please pick another available table.');
      }
    }
  }, [gameType, availableTablesForType, selectedTableId, isOpen, showTablePicker, preselectTableId]);

  const selectedTable = availableTablesForType.find((t) => t.id === selectedTableId) || null;
  const phoneValidation = useMemo(() => validateIndianMobile(customerPhone), [customerPhone]);
  const liveStartClock = formatLiveClockWithSeconds(nowMs);

  const { extraPlayers, extraPlayerFee } = calculateExtraPlayerCharge(playersCount);
  const perMinute = selectedTable
    ? Number((selectedTable.ratePerMinute ?? selectedTable.ratePerHour / 60).toFixed(2))
    : 0;

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLockRef.current || isSubmitting) return;
    setFormError(null);

    if (!selectedTable) {
      const msg = `No ${gameType} tables are currently available.`;
      setFormError(msg);
      warning(msg, 'Select Available Table');
      return;
    }

    if (!phoneValidation.valid) {
      const msg = phoneValidation.error || 'Enter a valid 10-digit Indian mobile number.';
      setFormError(msg);
      warning(msg, 'Invalid Mobile Number');
      return;
    }

    submitLockRef.current = true;
    setSubmitPhase('checking');

    try {
      const availability = await verifyTableAvailability(selectedTable.id);
      if (!availability.available) {
        const msg =
          availability.error ||
          `${selectedTable.name} was already booked by another staff member. Please select another table.`;
        setFormError(msg);
        toastError(msg, 'Table Unavailable');
        submitLockRef.current = false;
        setSubmitPhase('idle');
        return;
      }

      setSubmitPhase('starting');

      const cleanName = customerName.trim() || 'Walk-in Guest';
      const cleanPhone = customerPhone.trim();
      const normalizedDigits = phoneValidation.normalized;
      let finalCustomerId = selectedCustomer?.id;

      // Sync customer CRM profile only if staff entered real contact details
      if (normalizedDigits || (customerName.trim() && customerName.trim().toLowerCase() !== 'walk-in guest')) {
        const existingCrm = customers.find(
          (c) =>
            (normalizedDigits.length === 10 &&
              c.phone.replace(/\D/g, '').slice(-10) === normalizedDigits) ||
            (customerName.trim() && c.name.toLowerCase().trim() === cleanName.toLowerCase())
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
        } else if (normalizedDigits) {
          const created = addCustomer({
            name: cleanName,
            phone: normalizedDigits,
            tier: 'standard',
            preferredGame: selectedTable.type,
            notes: notes.trim() || undefined,
          });
          finalCustomerId = created.id;
        }
      }

      // Open-ended walk-in session: exact startTime is stamped automatically inside startSession()
      // Total elapsed time and charges are calculated automatically when the session ends.
      const result = startSession({
        tableId: selectedTable.id,
        primaryCustomerName: cleanName,
        primaryCustomerPhone: normalizedDigits || (cleanPhone || undefined),
        customerId: finalCustomerId,
        playersCount,
        playerNames: [cleanName],
        plannedDurationMinutes: undefined,
        notes: notes.trim() || undefined,
      });

      if (!result.success) {
        const msg = result.error || 'Could not start session on this table.';
        setFormError(msg);
        toastError(msg, 'Booking Blocked');
        submitLockRef.current = false;
        setSubmitPhase('idle');
        return;
      }

      const stampedTime = result.session?.startTime
        ? formatTimeOnly(result.session.startTime)
        : formatTimeOnly(new Date().toISOString());

      success(
        `${selectedTable.name} started for ${cleanName} at ${stampedTime}. Bill calculates automatically on end.`,
        'Session Started'
      );
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to start session.';
      setFormError(msg);
      toastError(msg, 'Start Session Error');
      submitLockRef.current = false;
      setSubmitPhase('idle');
    }
  };

  const formId = 'walk-in-booking-form';
  const canSubmit = Boolean(selectedTable) && !isSubmitting && phoneValidation.valid;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={selectedTable && !showTablePicker ? `Start ${selectedTable.name}` : 'New Walk-in Session'}
      subtitle="Start time is recorded automatically — duration & bill calculate when you end the session"
      maxWidth="xl"
      footer={
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 w-full">
          <div className="text-[12px] text-[#567C8E] hidden sm:block min-w-0 truncate">
            {selectedTable ? (
              <>
                <span className="text-[#001D39] font-semibold">{selectedTable.name}</span> ·{' '}
                <span className="text-[#15803D] font-semibold tabular-nums">
                  {formatINR(selectedTable.ratePerHour)}/hr
                  {extraPlayerFee > 0 ? ` + ${formatINR(extraPlayerFee)}` : ''}
                </span>
                <span className="text-[#567C8E]"> · Auto-billed on end</span>
              </>
            ) : (
              'Select an available table to continue'
            )}
          </div>
          <div className="grid grid-cols-[auto_1fr] sm:flex items-center gap-2 w-full sm:w-auto shrink-0">
            <Button
              type="button"
              variant="secondary"
              onClick={onClose}
              disabled={isSubmitting}
              className="w-full sm:w-auto whitespace-nowrap px-4"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form={formId}
              variant="gold"
              size="md"
              disabled={!canSubmit}
              icon={<Play className="w-4 h-4 fill-current" />}
              className="w-full sm:w-auto px-5 sm:px-6 font-bold tracking-wide whitespace-nowrap"
            >
              {submitPhase === 'checking'
                ? 'CHECKING...'
                : submitPhase === 'starting'
                ? 'STARTING...'
                : 'START SESSION'}
            </Button>
          </div>
        </div>
      }
    >
      <form id={formId} noValidate onSubmit={handleConfirm} className="space-y-4 pb-1">
        {formError && (
          <div
            role="alert"
            className="p-3 rounded-[10px] bg-[#DC2626]/12 border border-[#DC2626]/30 text-[#B91C1C] text-[12px] flex items-center gap-2 font-medium"
          >
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        {/* Selected Table Summary Card (when preselected) OR Game Type + Table Picker */}
        {selectedTable && !showTablePicker ? (
          <div className="rounded-[12px] bg-[#0A4174]/20 border border-[#16A34A]/35 p-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span className="px-2 py-1 rounded-[7px] bg-[#F3F6F9] border border-[#C7D9E5] text-[#001D39] text-[12px] font-bold shrink-0">
                {selectedTable.shortCode}
              </span>
              <div className="min-w-0">
                <div className="text-[14px] font-semibold text-[#001D39] truncate flex items-center gap-2">
                  <span>{selectedTable.name}</span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#16A34A]/15 text-[#15803D] font-semibold">
                    Available
                  </span>
                </div>
                <div className="text-[11px] text-[#567C8E] mt-0.5 flex items-center gap-2 flex-wrap">
                  <span className="capitalize">{selectedTable.type}</span>
                  <span>·</span>
                  <span className="inline-flex items-center gap-1">
                    {getTableArea(selectedTable) === 'ac' ? (
                      <Snowflake className="w-3 h-3 text-[#49769F]" />
                    ) : (
                      <Wind className="w-3 h-3 text-[#567C8E]" />
                    )}
                    {getTableAreaLabel(getTableArea(selectedTable))}
                  </span>
                  <span>·</span>
                  <span className="text-[#15803D] font-semibold tabular-nums">
                    {formatINR(selectedTable.ratePerHour)}/hr
                  </span>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowTablePicker(true)}
              className="px-3 py-1.5 rounded-[8px] bg-[#F3F6F9] border border-[#C7D9E5] hover:border-[#0A4174] text-[#001D39] text-[11px] font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors"
            >
              <ArrowRightLeft className="w-3 h-3 text-[#0A4174]" />
              Change table
            </button>
          </div>
        ) : (
          <div className="space-y-3.5">
            {/* Step 1: Game Type */}
            <div className="space-y-2">
              <span className="text-[12px] font-semibold text-[#001D39] flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-[#0A4174] text-[#FFFFFF] text-[11px] font-bold flex items-center justify-center">
                  1
                </span>
                Select Game Type
              </span>
              <div className="grid grid-cols-2 gap-2.5">
                {(
                  [
                    { id: 'pool', label: 'Pool', sub: '8 ft English Pool', count: availablePoolCount },
                    { id: 'snooker', label: 'Snooker', sub: '12 ft Match Table', count: availableSnookerCount },
                  ] as const
                ).map((opt) => {
                  const active = gameType === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setGameType(opt.id)}
                      className={`p-3 rounded-[10px] border text-left transition-all ${
                        active
                          ? 'bg-[#0A4174]/25 border-[#16A34A]/55'
                          : 'bg-[#F3F6F9] border-[#E3ECF2] hover:border-[#C7D9E5]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[13px] font-semibold text-[#001D39]">{opt.label}</span>
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded-full font-semibold tabular-nums ${
                            opt.count > 0
                              ? 'bg-[#16A34A]/15 text-[#15803D]'
                              : 'bg-[#DC2626]/15 text-[#B91C1C]'
                          }`}
                        >
                          {opt.count} free
                        </span>
                      </div>
                      <div className="text-[11px] text-[#567C8E] mt-0.5">{opt.sub}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Step 2: Available Tables Only */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[12px] font-semibold text-[#001D39] flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-[#0A4174] text-[#FFFFFF] text-[11px] font-bold flex items-center justify-center">
                    2
                  </span>
                  Select Available Table
                </span>
                <span className="text-[11px] text-[#567C8E]">Only free {gameType} tables</span>
              </div>

              {availableTablesForType.length === 0 ? (
                <div className="p-3.5 rounded-[10px] bg-[#DC2626]/10 border border-[#DC2626]/25 flex items-center gap-2 text-[12px] text-[#B91C1C]">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>All {gameType} tables are currently occupied or under maintenance.</span>
                </div>
              ) : (
                <div className="space-y-3">
                  {groupTablesByArea(availableTablesForType).map((section) => (
                    <div key={section.area} className="space-y-2">
                      <TableAreaHeader
                        area={section.area}
                        title={section.title}
                        count={section.items.length}
                        availableCount={section.availableCount}
                        compact
                      />
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {section.items.map((tbl) => {
                          const area = getTableArea(tbl);
                          const selected = tbl.id === selectedTableId;
                          return (
                            <button
                              key={tbl.id}
                              type="button"
                              onClick={() => setSelectedTableId(tbl.id)}
                              className={`p-2.5 rounded-[10px] border text-left transition-all ${
                                selected
                                  ? 'bg-[#0A4174]/25 border-[#0A4174] ring-1 ring-[#0A4174]/50'
                                  : 'bg-[#F3F6F9] border-[#E3ECF2] hover:border-[#C7D9E5]'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className="px-1.5 py-0.5 rounded-[5px] bg-[#F3F6F9] border border-[#C7D9E5] text-[#001D39] text-[10px] font-bold">
                                  {tbl.shortCode}
                                </span>
                                {selected && <CheckCircle2 className="w-3.5 h-3.5 text-[#0A4174] shrink-0" />}
                              </div>
                              <div className="text-[12px] font-semibold text-[#001D39] mt-1.5 truncate">{tbl.name}</div>
                              <div className="flex items-center justify-between mt-1 text-[10px]">
                                <span className="text-[#567C8E] inline-flex items-center gap-0.5">
                                  {area === 'ac' ? (
                                    <Snowflake className="w-2.5 h-2.5 text-[#49769F]" />
                                  ) : (
                                    <Wind className="w-2.5 h-2.5 text-[#567C8E]" />
                                  )}
                                  {getTableAreaLabel(area).replace(' Area', '')}
                                </span>
                                <span className="font-semibold text-[#15803D] tabular-nums">
                                  {formatINR(tbl.ratePerHour)}/hr
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Customer Details */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-semibold text-[#001D39]">Customer Details</span>
            <span className="text-[11px] text-[#567C8E]">Optional for walk-ins</span>
          </div>

          <CustomerAutoSuggestInput
            customerName={customerName}
            setCustomerName={setCustomerName}
            customerPhone={customerPhone}
            setCustomerPhone={setCustomerPhone}
            selectedCustomer={selectedCustomer}
            setSelectedCustomer={setSelectedCustomer}
            nameLabel="Customer Name"
            phoneLabel="Mobile Number"
            required={false}
            phoneMaxLength={18}
            sanitizePhoneInput={sanitizeIndianPhoneInput}
            phoneError={customerPhone.trim() ? phoneValidation.error : null}
            phoneHint="Optional · 10-digit Indian mobile (+91 accepted)"
            onCustomerSelected={(cust) => {
              if (cust.notes && !notes) setNotes(cust.notes);
            }}
          />

          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional notes (e.g. house cue, split later)"
            aria-label="Session notes"
            className="tcn-input"
          />
        </div>

        {/* Players */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-[10px] bg-[#F3F6F9] border border-[#E3ECF2]">
          <div className="flex items-center gap-2 text-[12px] font-medium text-[#001D39]">
            <Users className="w-3.5 h-3.5 text-[#0A4174]" />
            <span>Number of Players</span>
            <span className="text-[11px] text-[#567C8E]">
              (₹{EXTRA_PLAYER_FEE}/extra above {EXTRA_PLAYER_THRESHOLD})
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPlayersCount((p) => Math.max(1, p - 1))}
              aria-label="Decrease players"
              className="w-7 h-7 rounded-[6px] bg-[#FFFFFF] border border-[#C7D9E5] hover:border-[#0A4174] flex items-center justify-center text-[#001D39]"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <span className="w-7 text-center font-bold text-[13px] text-[#001D39] tabular-nums">
              {playersCount}
            </span>
            <button
              type="button"
              onClick={() => setPlayersCount((p) => Math.min(12, p + 1))}
              aria-label="Increase players"
              className="w-7 h-7 rounded-[6px] bg-[#0A4174] hover:bg-[#001D39] flex items-center justify-center text-[#FFFFFF]"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Automatic Start Time & Billing Info */}
        <div className="rounded-[12px] bg-[#E3ECF2] border border-[#C7D9E5] p-3.5 space-y-2 text-[12px]">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#E3ECF2]">
            <div className="flex items-center gap-2 text-[#001D39] font-semibold">
              <Clock className="w-3.5 h-3.5 text-[#0A4174]" />
              <span>Automatic Start Time</span>
            </div>
            <span className="font-mono font-bold text-[13px] text-[#15803D] tabular-nums">
              {liveStartClock}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2 text-[#567C8E]">
            <span>Selected Table</span>
            <span className="text-[#001D39] font-medium text-right">
              {selectedTable ? `${selectedTable.shortCode} · ${selectedTable.name}` : 'None selected'}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 text-[#567C8E]">
            <span>Area</span>
            <span className="text-[#001D39] font-medium inline-flex items-center gap-1">
              {selectedTable ? (
                <>
                  {getTableArea(selectedTable) === 'ac' ? (
                    <Snowflake className="w-3 h-3 text-[#49769F]" />
                  ) : (
                    <Wind className="w-3 h-3 text-[#567C8E]" />
                  )}
                  {getTableAreaLabel(getTableArea(selectedTable))}
                </>
              ) : (
                '—'
              )}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 text-[#567C8E]">
            <span>Rate</span>
            <span className="text-[#001D39] font-medium tabular-nums">
              {selectedTable ? `${formatINR(selectedTable.ratePerHour)}/hr (₹${perMinute.toFixed(2)}/min)` : '—'}
            </span>
          </div>
          {extraPlayers > 0 && (
            <div className="flex items-center justify-between gap-2 text-[#0A4174]">
              <span>
                Additional Players ({extraPlayers} above {EXTRA_PLAYER_THRESHOLD} × ₹{EXTRA_PLAYER_FEE})
              </span>
              <span className="font-semibold tabular-nums">+{formatINR(extraPlayerFee)}</span>
            </div>
          )}
          <div className="flex items-center justify-between gap-2 text-[#567C8E] pt-1 border-t border-[#E3ECF2]">
            <span>Duration &amp; Charges</span>
            <span className="text-[#15803D] font-semibold">Auto-calculated on End</span>
          </div>
          <p className="text-[11px] text-[#567C8E]">
            {exactBranch
              ? 'No timer selection needed — start time is stamped automatically on Start Session and billed to the exact second (0s grace) when ended.'
              : 'No timer selection needed — start time is stamped automatically on Start Session and total duration & charges are calculated when ended.'}
          </p>
        </div>
      </form>
    </Modal>
  );
};
