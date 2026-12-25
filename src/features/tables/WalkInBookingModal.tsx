import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Modal } from '../../components/ui/Modal';
import { Button } from '../../components/ui/Button';
import { useTables } from '../../context/TableContext';
import { useCustomers } from '../../context/CustomerContext';
import { useToast } from '../../context/ToastContext';
import { TableType } from '../../types/table.types';
import { formatINR, formatTimeOnly, getLocalDateString } from '../../utils/formatters';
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

type DurationPreset = 30 | 60 | 90 | 120 | 'custom' | 0;

const MIN_SESSION_MINUTES = 15;
const MAX_SESSION_MINUTES = 600;

const DURATION_OPTIONS: { id: DurationPreset; label: string; sub: string }[] = [
  { id: 30, label: '30 min', sub: 'Quick game' },
  { id: 60, label: '1 hour', sub: 'Standard' },
  { id: 90, label: '1.5 hours', sub: 'Extended' },
  { id: 120, label: '2 hours', sub: 'Match play' },
  { id: 'custom', label: 'Custom', sub: 'Hrs & mins' },
];

const CUSTOM_DURATION_CHIPS: { label: string; hours: string; mins: string; total: number }[] = [
  { label: '45m', hours: '0', mins: '45', total: 45 },
  { label: '1h 15m', hours: '1', mins: '15', total: 75 },
  { label: '2h 30m', hours: '2', mins: '30', total: 150 },
  { label: '3h', hours: '3', mins: '0', total: 180 },
];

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

function sanitizeIntegerInput(raw: string, maxLen: number): string {
  return raw.replace(/\D/g, '').slice(0, maxLen);
}

function formatDurationLabel(mins: number): string {
  if (mins <= 0) return 'Open Timer';
  if (mins < 60) return `${mins} minutes`;
  const h = Math.floor(mins / 60);
  const rem = mins % 60;
  if (rem === 0) return h === 1 ? '1 hour' : `${h} hours`;
  return `${h}h ${rem}m`;
}

export const WalkInBookingModal: React.FC<WalkInBookingModalProps> = ({
  isOpen,
  preselectTableId,
  onClose,
}) => {
  const { tables, startSession, verifyTableAvailability } = useTables();
  const { customers, addCustomer, updateCustomer } = useCustomers();
  const { success, warning, error: toastError } = useToast();

  const [gameType, setGameType] = useState<TableType>('pool');
  const [selectedTableId, setSelectedTableId] = useState<string>('');
  const [showTablePicker, setShowTablePicker] = useState<boolean>(true);
  const [durationPreset, setDurationPreset] = useState<DurationPreset>(60);
  const [customHours, setCustomHours] = useState<string>('0');
  const [customMinutes, setCustomMinutes] = useState<string>('45');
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

  // Keep Start Time & Estimated End Time current while modal stays open
  useEffect(() => {
    if (!isOpen) return;
    setNowMs(Date.now());
    const id = setInterval(() => setNowMs(Date.now()), 15_000);
    return () => clearInterval(id);
  }, [isOpen]);

  // Initialize cleanly ONLY when modal opens (prevents resetting form mid-entry on ticker updates)
  useEffect(() => {
    if (!isOpen) return;

    setDurationPreset(60);
    setCustomHours('0');
    setCustomMinutes('45');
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
        setShowTablePicker(false); // Preselected! Staff only expands if they explicitly want to change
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
  // Skip on the opening commit (or preselect change) so stale state from a previous session cannot clobber the new preselection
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
  const parsedCustomHours = Math.max(0, parseInt(customHours || '0', 10) || 0);
  const parsedCustomMinsOnly = Math.max(0, parseInt(customMinutes || '0', 10) || 0);
  const customTotalMinutes = parsedCustomHours * 60 + parsedCustomMinsOnly;

  const isCustomDurationValid =
    durationPreset !== 'custom' ||
    (customTotalMinutes >= MIN_SESSION_MINUTES && customTotalMinutes <= MAX_SESSION_MINUTES);

  const customDurationError =
    durationPreset !== 'custom'
      ? null
      : customTotalMinutes < MIN_SESSION_MINUTES
      ? `Minimum duration is ${MIN_SESSION_MINUTES} minutes.`
      : customTotalMinutes > MAX_SESSION_MINUTES
      ? `Maximum duration is ${MAX_SESSION_MINUTES / 60} hours (${MAX_SESSION_MINUTES} minutes).`
      : null;

  const effectiveDurationMinutes =
    durationPreset === 'custom'
      ? customTotalMinutes
      : durationPreset;

  const isOpenTimer = durationPreset === 0;
  const hasValidDuration = isOpenTimer || (effectiveDurationMinutes >= MIN_SESSION_MINUTES && isCustomDurationValid);

  const phoneValidation = useMemo(() => validateIndianMobile(customerPhone), [customerPhone]);

  const startDateObj = new Date(nowMs);
  const startTimeLabel = formatTimeOnly(startDateObj.toISOString());
  const estimatedEndDateObj =
    !isOpenTimer && hasValidDuration
      ? new Date(nowMs + effectiveDurationMinutes * 60_000)
      : null;
  const endTimeLabel = estimatedEndDateObj
    ? `${formatTimeOnly(estimatedEndDateObj.toISOString())}${
        getLocalDateString(estimatedEndDateObj) !== getLocalDateString(startDateObj) ? ' (+1 day)' : ''
      }`
    : null;

  const { extraPlayers, extraPlayerFee } = calculateExtraPlayerCharge(playersCount);
  const perMinute = selectedTable
    ? Number((selectedTable.ratePerMinute ?? selectedTable.ratePerHour / 60).toFixed(2))
    : 0;
  const baseSessionCharge =
    selectedTable && !isOpenTimer && hasValidDuration
      ? Math.round((effectiveDurationMinutes / 60) * selectedTable.ratePerHour)
      : 0;
  const estimatedTotal = baseSessionCharge + extraPlayerFee;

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

    if (durationPreset === 'custom' && customDurationError) {
      setFormError(customDurationError);
      warning(customDurationError, 'Invalid Duration');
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
      // Backend & local concurrency check before creating session or touching CRM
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

      const result = startSession({
        tableId: selectedTable.id,
        primaryCustomerName: cleanName,
        primaryCustomerPhone: normalizedDigits || (cleanPhone || undefined),
        customerId: finalCustomerId,
        playersCount,
        playerNames: [cleanName],
        plannedDurationMinutes: isOpenTimer ? undefined : effectiveDurationMinutes,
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

      success(
        `${selectedTable.name} started for ${cleanName} (${formatDurationLabel(
          isOpenTimer ? 0 : effectiveDurationMinutes
        )}).`,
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
  const canSubmit = Boolean(selectedTable) && !isSubmitting && isCustomDurationValid && phoneValidation.valid;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={selectedTable && !showTablePicker ? `Book ${selectedTable.name}` : 'New Walk-in Session'}
      subtitle="Starts a live session timer immediately — no advance booking created"
      maxWidth="xl"
      footer={
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 w-full">
          <div className="text-[12px] text-[#9AA8A1] hidden sm:block min-w-0 truncate">
            {selectedTable ? (
              <>
                <span className="text-[#F1F5F3] font-semibold">{selectedTable.name}</span> ·{' '}
                <span className="text-[#4ADE80] font-semibold tabular-nums">
                  {isOpenTimer
                    ? `₹${perMinute.toFixed(2)}/min${extraPlayerFee > 0 ? ` + ${formatINR(extraPlayerFee)}` : ''}`
                    : hasValidDuration
                    ? formatINR(estimatedTotal)
                    : 'Invalid duration'}
                </span>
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
            className="p-3 rounded-[10px] bg-[#EF4444]/12 border border-[#EF4444]/30 text-[#FCA5A5] text-[12px] flex items-center gap-2 font-medium"
          >
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        {/* Selected Table Summary Card (when preselected) OR Game Type + Table Picker */}
        {selectedTable && !showTablePicker ? (
          <div className="rounded-[12px] bg-[#155D43]/20 border border-[#22C55E]/35 p-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span className="px-2 py-1 rounded-[7px] bg-[#0E1110] border border-[#2C3732] text-[#F1F5F3] text-[12px] font-bold shrink-0">
                {selectedTable.shortCode}
              </span>
              <div className="min-w-0">
                <div className="text-[14px] font-semibold text-[#F1F5F3] truncate flex items-center gap-2">
                  <span>{selectedTable.name}</span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#22C55E]/15 text-[#4ADE80] font-semibold">
                    Available
                  </span>
                </div>
                <div className="text-[11px] text-[#9AA8A1] mt-0.5 flex items-center gap-2 flex-wrap">
                  <span className="capitalize">{selectedTable.type}</span>
                  <span>·</span>
                  <span className="inline-flex items-center gap-1">
                    {getTableArea(selectedTable) === 'ac' ? (
                      <Snowflake className="w-3 h-3 text-[#60A5FA]" />
                    ) : (
                      <Wind className="w-3 h-3 text-[#9AA8A1]" />
                    )}
                    {getTableAreaLabel(getTableArea(selectedTable))}
                  </span>
                  <span>·</span>
                  <span className="text-[#4ADE80] font-semibold tabular-nums">
                    {formatINR(selectedTable.ratePerHour)}/hr
                  </span>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowTablePicker(true)}
              className="px-3 py-1.5 rounded-[8px] bg-[#1D2421] border border-[#2C3732] hover:border-[#E07A2F] text-[#F1F5F3] text-[11px] font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors"
            >
              <ArrowRightLeft className="w-3 h-3 text-[#E07A2F]" />
              Change table
            </button>
          </div>
        ) : (
          <div className="space-y-3.5">
            {/* Step 1: Game Type */}
            <div className="space-y-2">
              <span className="text-[12px] font-semibold text-[#F1F5F3] flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-[#155D43] text-[#F1F5F3] text-[11px] font-bold flex items-center justify-center">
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
                          ? 'bg-[#155D43]/25 border-[#22C55E]/55'
                          : 'bg-[#1D2421] border-[#26302C] hover:border-[#33413B]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[13px] font-semibold text-[#F1F5F3]">{opt.label}</span>
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded-full font-semibold tabular-nums ${
                            opt.count > 0
                              ? 'bg-[#22C55E]/15 text-[#4ADE80]'
                              : 'bg-[#EF4444]/15 text-[#FCA5A5]'
                          }`}
                        >
                          {opt.count} free
                        </span>
                      </div>
                      <div className="text-[11px] text-[#9AA8A1] mt-0.5">{opt.sub}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Step 2: Available Tables Only */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[12px] font-semibold text-[#F1F5F3] flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-[#155D43] text-[#F1F5F3] text-[11px] font-bold flex items-center justify-center">
                    2
                  </span>
                  Select Available Table
                </span>
                <span className="text-[11px] text-[#819189]">Only free {gameType} tables</span>
              </div>

              {availableTablesForType.length === 0 ? (
                <div className="p-3.5 rounded-[10px] bg-[#EF4444]/10 border border-[#EF4444]/25 flex items-center gap-2 text-[12px] text-[#FCA5A5]">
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
                                  ? 'bg-[#155D43]/25 border-[#E07A2F] ring-1 ring-[#E07A2F]/50'
                                  : 'bg-[#1D2421] border-[#26302C] hover:border-[#33413B]'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className="px-1.5 py-0.5 rounded-[5px] bg-[#0E1110] border border-[#2C3732] text-[#F1F5F3] text-[10px] font-bold">
                                  {tbl.shortCode}
                                </span>
                                {selected && <CheckCircle2 className="w-3.5 h-3.5 text-[#F29D5C] shrink-0" />}
                              </div>
                              <div className="text-[12px] font-semibold text-[#F1F5F3] mt-1.5 truncate">{tbl.name}</div>
                              <div className="flex items-center justify-between mt-1 text-[10px]">
                                <span className="text-[#9AA8A1] inline-flex items-center gap-0.5">
                                  {area === 'ac' ? (
                                    <Snowflake className="w-2.5 h-2.5 text-[#60A5FA]" />
                                  ) : (
                                    <Wind className="w-2.5 h-2.5 text-[#9AA8A1]" />
                                  )}
                                  {getTableAreaLabel(area).replace(' Area', '')}
                                </span>
                                <span className="font-semibold text-[#4ADE80] tabular-nums">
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

        {/* Session Duration */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-semibold text-[#F1F5F3] flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-[#E07A2F]" />
              Session Duration
            </span>
            <button
              type="button"
              onClick={() => setDurationPreset(0)}
              className={`text-[11px] font-medium px-2 py-0.5 rounded-[6px] border transition-colors ${
                durationPreset === 0
                  ? 'bg-[#E07A2F]/20 text-[#F29D5C] border-[#E07A2F]/45'
                  : 'text-[#819189] border-[#26302C] hover:text-[#F1F5F3]'
              }`}
            >
              {durationPreset === 0 ? 'Open Timer Active' : 'Open Timer'}
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {DURATION_OPTIONS.map((opt) => {
              const active = durationPreset === opt.id;
              return (
                <button
                  key={String(opt.id)}
                  type="button"
                  onClick={() => setDurationPreset(opt.id)}
                  className={`py-2 px-2.5 rounded-[9px] border text-center transition-all ${
                    active
                      ? 'bg-[#155D43] border-[#22C55E]/50 text-[#F1F5F3]'
                      : 'bg-[#1D2421] border-[#26302C] text-[#F1F5F3] hover:border-[#33413B]'
                  }`}
                >
                  <div className="text-[12px] font-semibold">{opt.label}</div>
                  <div className={`text-[10px] mt-0.5 ${active ? 'text-[#D1FAE5]' : 'text-[#819189]'}`}>
                    {opt.sub}
                  </div>
                </button>
              );
            })}
          </div>

          {durationPreset === 'custom' && (
            <div className="p-3 rounded-[10px] bg-[#1D2421] border border-[#2C3732] space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-3 flex-wrap">
                  <div className="flex items-center gap-1.5">
                    <label htmlFor="walkin-custom-hours" className="text-[12px] font-medium text-[#9AA8A1]">
                      Hours
                    </label>
                    <input
                      id="walkin-custom-hours"
                      type="text"
                      inputMode="numeric"
                      aria-invalid={Boolean(customDurationError)}
                      value={customHours}
                      onChange={(e) => setCustomHours(sanitizeIntegerInput(e.target.value, 2))}
                      placeholder="0"
                      className={`w-16 h-[38px] px-2.5 rounded-[8px] bg-[#161B19] border text-center text-[13px] font-semibold text-[#F1F5F3] tabular-nums focus:outline-none ${
                        customDurationError
                          ? 'border-[#EF4444]/65 focus:border-[#EF4444]'
                          : 'border-[#26302C] focus:border-[#E07A2F]'
                      }`}
                    />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <label htmlFor="walkin-custom-mins" className="text-[12px] font-medium text-[#9AA8A1]">
                      Minutes
                    </label>
                    <input
                      id="walkin-custom-mins"
                      type="text"
                      inputMode="numeric"
                      aria-invalid={Boolean(customDurationError)}
                      value={customMinutes}
                      onChange={(e) => setCustomMinutes(sanitizeIntegerInput(e.target.value, 3))}
                      placeholder="45"
                      className={`w-16 h-[38px] px-2.5 rounded-[8px] bg-[#161B19] border text-center text-[13px] font-semibold text-[#F1F5F3] tabular-nums focus:outline-none ${
                        customDurationError
                          ? 'border-[#EF4444]/65 focus:border-[#EF4444]'
                          : 'border-[#26302C] focus:border-[#E07A2F]'
                      }`}
                    />
                  </div>
                  <span className="text-[11px] text-[#819189] tabular-nums">
                    {customTotalMinutes > 0
                      ? `= ${formatDurationLabel(customTotalMinutes)} (${customTotalMinutes} min)`
                      : 'Enter duration'}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {CUSTOM_DURATION_CHIPS.map((chip) => (
                    <button
                      key={chip.total}
                      type="button"
                      onClick={() => {
                        setCustomHours(chip.hours);
                        setCustomMinutes(chip.mins);
                      }}
                      className={`px-2 py-1 rounded-[6px] text-[11px] font-semibold tabular-nums border transition-colors ${
                        customTotalMinutes === chip.total
                          ? 'bg-[#E07A2F]/20 text-[#F29D5C] border-[#E07A2F]/45'
                          : 'bg-[#161B19] text-[#9AA8A1] border-[#26302C] hover:text-[#F1F5F3]'
                      }`}
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>
              </div>
              {customDurationError ? (
                <p role="alert" className="text-[11px] text-[#FCA5A5]">
                  {customDurationError} Allowed range: {MIN_SESSION_MINUTES} min – {MAX_SESSION_MINUTES / 60} hours.
                </p>
              ) : (
                <p className="text-[10px] text-[#819189]">
                  Allowed range: {MIN_SESSION_MINUTES} min to {MAX_SESSION_MINUTES / 60} hours ({MAX_SESSION_MINUTES} min).
                </p>
              )}
            </div>
          )}

          {/* Session Start Time & Estimated End Time */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 px-3.5 py-2.5 rounded-[10px] bg-[#121615] border border-[#26302C] text-[12px]">
            <div className="flex items-center justify-between sm:justify-start sm:gap-2">
              <span className="text-[#819189]">Start Time</span>
              <span className="font-semibold text-[#F1F5F3] tabular-nums">{startTimeLabel}</span>
            </div>
            <div className="flex items-center justify-between sm:justify-end sm:gap-2">
              <span className="text-[#819189]">Estimated End</span>
              {isOpenTimer ? (
                <span className="font-semibold text-[#F29D5C]">No fixed end time</span>
              ) : endTimeLabel ? (
                <span className="font-semibold text-[#4ADE80] tabular-nums">{endTimeLabel}</span>
              ) : (
                <span className="font-medium text-[#FCA5A5]">Enter valid duration</span>
              )}
            </div>
          </div>

          {/* Players */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-[10px] bg-[#1D2421] border border-[#26302C]">
            <div className="flex items-center gap-2 text-[12px] font-medium text-[#F1F5F3]">
              <Users className="w-3.5 h-3.5 text-[#E07A2F]" />
              <span>Number of Players</span>
              <span className="text-[11px] text-[#819189]">
                (₹{EXTRA_PLAYER_FEE}/extra above {EXTRA_PLAYER_THRESHOLD})
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPlayersCount((p) => Math.max(1, p - 1))}
                aria-label="Decrease players"
                className="w-7 h-7 rounded-[6px] bg-[#161B19] border border-[#2C3732] hover:border-[#E07A2F] flex items-center justify-center text-[#F1F5F3]"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <span className="w-7 text-center font-bold text-[13px] text-[#F1F5F3] tabular-nums">
                {playersCount}
              </span>
              <button
                type="button"
                onClick={() => setPlayersCount((p) => Math.min(12, p + 1))}
                aria-label="Increase players"
                className="w-7 h-7 rounded-[6px] bg-[#155D43] hover:bg-[#1B7354] flex items-center justify-center text-[#F1F5F3]"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Customer Details (Optional) */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-semibold text-[#F1F5F3]">Customer Details</span>
            <span className="text-[11px] text-[#819189]">Optional for walk-ins</span>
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

        {/* Pricing Summary (Live Backend Rates) */}
        <div className="rounded-[12px] bg-[#121615] border border-[#2C3732] p-3.5 space-y-1.5 text-[12px]">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#819189] mb-1">
            Pricing Summary
          </div>
          <div className="flex items-center justify-between gap-2 text-[#9AA8A1]">
            <span>Selected Table</span>
            <span className="text-[#F1F5F3] font-medium text-right">
              {selectedTable ? `${selectedTable.shortCode} · ${selectedTable.name}` : 'None selected'}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 text-[#9AA8A1]">
            <span>Game Type</span>
            <span className="text-[#F1F5F3] font-medium capitalize">
              {selectedTable ? selectedTable.type : gameType}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 text-[#9AA8A1]">
            <span>Area</span>
            <span className="text-[#F1F5F3] font-medium inline-flex items-center gap-1">
              {selectedTable ? (
                <>
                  {getTableArea(selectedTable) === 'ac' ? (
                    <Snowflake className="w-3 h-3 text-[#60A5FA]" />
                  ) : (
                    <Wind className="w-3 h-3 text-[#9AA8A1]" />
                  )}
                  {getTableAreaLabel(getTableArea(selectedTable))}
                </>
              ) : (
                '—'
              )}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 text-[#9AA8A1]">
            <span>Hourly Rate</span>
            <span className="text-[#F1F5F3] tabular-nums">
              {selectedTable ? `${formatINR(selectedTable.ratePerHour)}/hr (₹${perMinute.toFixed(2)}/min)` : '—'}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 text-[#9AA8A1]">
            <span>Session Duration</span>
            <span className="text-[#F1F5F3] tabular-nums">
              {isOpenTimer
                ? 'Open Timer (no fixed duration)'
                : hasValidDuration
                ? formatDurationLabel(effectiveDurationMinutes)
                : 'Invalid duration'}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 text-[#9AA8A1]">
            <span>Base Amount</span>
            <span className="text-[#F1F5F3] font-medium tabular-nums">
              {!selectedTable
                ? '—'
                : isOpenTimer
                ? `₹${perMinute.toFixed(2)}/min`
                : hasValidDuration
                ? formatINR(baseSessionCharge)
                : '—'}
            </span>
          </div>
          {extraPlayers > 0 && (
            <div className="flex items-center justify-between gap-2 text-[#F29D5C]">
              <span>
                Additional Players ({extraPlayers} above {EXTRA_PLAYER_THRESHOLD} × ₹{EXTRA_PLAYER_FEE})
              </span>
              <span className="font-semibold tabular-nums">+{formatINR(extraPlayerFee)}</span>
            </div>
          )}
          <div className="pt-2 mt-1 border-t border-[#26302C] flex items-center justify-between gap-2">
            <span className="font-semibold text-[#F1F5F3] text-[13px]">Final Estimated Total</span>
            <span className="text-[17px] font-bold text-[#4ADE80] tabular-nums text-right">
              {!selectedTable
                ? '—'
                : isOpenTimer
                ? `₹${perMinute.toFixed(2)}/min${extraPlayerFee > 0 ? ` + ${formatINR(extraPlayerFee)}` : ''}`
                : hasValidDuration
                ? formatINR(estimatedTotal)
                : '—'}
            </span>
          </div>
          {selectedTable && (
            <p className="text-[11px] text-[#819189] pt-0.5">
              {isOpenTimer
                ? `Open Timer has no fixed end time — final bill uses live elapsed time (₹${perMinute.toFixed(2)}/min).`
                : `Actual billing uses live elapsed time & backend pricing rules (₹${perMinute.toFixed(2)}/min).`}
            </p>
          )}
        </div>
      </form>
    </Modal>
  );
};
