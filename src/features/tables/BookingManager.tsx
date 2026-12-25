import React, { useState, useMemo } from 'react';
import { useTables } from '../../context/TableContext';
import { useAuth } from '../../context/AuthContext';
import { useBilling } from '../../context/BillingContext';
import { TableBooking, TableSession, TableType } from '../../types/table.types';
import { Bill } from '../../types/billing.types';
import { isExactSecondsBranch } from '../../config/branches';
import {
  formatDurationHMS,
  formatINR,
  formatTimeOnly,
  getLocalDateString,
  getOperatingDateString,
} from '../../utils/formatters';
import { calculateElapsedSeconds, calculateSessionCharge } from '../../utils/timer';
import { findAvailableTableForSlot, isWalkInSession } from '../../utils/domainEngine';
import {
  Calendar,
  Plus,
  Play,
  X,
  Trash2,
  FileSpreadsheet,
  FileText,
  KeyRound,
  Edit2,
  Globe,
  CheckCircle2,
  Building2,
  ArrowUpRight,
  Receipt,
} from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { SearchInput } from '../../components/ui/SearchInput';
import { InvoiceReceipt } from '../billing/InvoiceReceipt';
import { useCustomers } from '../../context/CustomerContext';
import { CustomerAutoSuggestInput } from '../../components/ui/CustomerAutoSuggestInput';
import { KnownCustomerSummary } from '../../hooks/useCustomerLookup';
import { exportBookingsToCSV, exportBookingsToPDF } from '../../utils/exportBookings';
import { OnlineBookingPortal } from './OnlineBookingPortal';
import { useToast } from '../../context/ToastContext';

interface BookingManagerProps {
  onOpenTables?: () => void;
}

type BookingLedgerStatusFilter =
  | 'all'
  | 'confirmed'
  | 'pending_verification'
  | 'checked-in'
  | 'completed'
  | 'cancelled';

type BookingLedgerEntry =
  | {
      kind: 'booking';
      id: string;
      sortMs: number;
      date: string;
      booking: TableBooking;
    }
  | {
      kind: 'walk_in_session';
      id: string;
      sortMs: number;
      date: string;
      session: TableSession;
      bill?: Bill;
      elapsedSeconds: number;
      amount: number;
      statusBucket: 'checked-in' | 'completed';
    };

function toBookingSortMs(bookingDate: string, startTime: string, fallbackIso?: string): number {
  const parsed = new Date(`${bookingDate}T${startTime || '00:00'}:00`).getTime();
  if (Number.isFinite(parsed)) return parsed;
  const fallback = fallbackIso ? new Date(fallbackIso).getTime() : 0;
  return Number.isFinite(fallback) ? fallback : 0;
}

export const BookingManager: React.FC<BookingManagerProps> = ({ onOpenTables }) => {
  const {
    tables,
    bookings,
    sessions,
    tickCounter,
    addBooking,
    updateBooking,
    verifyBookingByPin,
    cancelBooking,
    checkInBooking,
    clearAllBookings,
    isNewBookingModalOpen,
    openNewBookingModal,
    closeNewBookingModal,
    openWalkInModal,
  } = useTables();
  const {
    isAdmin,
    isSuperAdmin,
    activeBranch,
    activeBranchId,
    accessibleBranches,
    switchBranch,
  } = useAuth();
  const { bills, activeBillModal, setActiveBillModal } = useBilling();
  const { customers, addCustomer, updateCustomer } = useCustomers();
  const { success, warning } = useToast();

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const isModalOpen = isAddModalOpen || isNewBookingModalOpen;
  const [isOnlinePortalOpen, setIsOnlinePortalOpen] = useState(false);
  const [editingBooking, setEditingBooking] = useState<TableBooking | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [pinLookupInput, setPinLookupInput] = useState('');
  const [verifiedBooking, setVerifiedBooking] = useState<TableBooking | null>(null);

  const [autoAllocate, setAutoAllocate] = useState(true);
  const [tableType, setTableType] = useState<TableType>('pool');
  const [tableId, setTableId] = useState<string>(tables[0]?.id || '');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [selectedCustomer, setSelectedCustomer] = useState<KnownCustomerSummary | null>(null);
  const [bookingDate, setBookingDate] = useState(() => getLocalDateString());
  const [startTime, setStartTime] = useState('18:00');
  const [durationMinutes, setDurationMinutes] = useState('60');
  const [advanceDeposit, setAdvanceDeposit] = useState('');
  const [playersCount, setPlayersCount] = useState('2');
  const [source, setSource] = useState<'walk_in' | 'phone' | 'online'>('online');
  const [notes, setNotes] = useState('');

  const [editTableId, setEditTableId] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editStart, setEditStart] = useState('');
  const [editDuration, setEditDuration] = useState('60');
  const [editDeposit, setEditDeposit] = useState('0');
  const [editNotes, setEditNotes] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'online' | 'manual'>('all');
  const [statusFilter, setStatusFilter] = useState<BookingLedgerStatusFilter>('all');
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 25;
  const [cancellingBooking, setCancellingBooking] = useState<TableBooking | null>(null);
  const [isClearAllOpen, setIsClearAllOpen] = useState(false);

  const exactBranch = isExactSecondsBranch(activeBranchId);

  const previewAutoTable = useMemo(() => {
    if (!autoAllocate) return null;
    return findAvailableTableForSlot(
      tables,
      bookings,
      tableType,
      bookingDate,
      startTime,
      parseInt(durationMinutes, 10) || 60
    );
  }, [autoAllocate, tables, bookings, tableType, bookingDate, startTime, durationMinutes]);

  const billBySessionId = useMemo(() => {
    const map = new Map<string, Bill>();
    for (const bill of bills) {
      if (!bill.isDeleted && bill.status !== 'voided' && bill.sessionId && !map.has(bill.sessionId)) {
        map.set(bill.sessionId, bill);
      }
    }
    return map;
  }, [bills]);

  const walkInSessions = useMemo(
    () => sessions.filter((s) => isWalkInSession(s)),
    [sessions]
  );

  const hasLiveWalkIn = useMemo(
    () => walkInSessions.some((s) => s.status === 'active'),
    [walkInSessions]
  );
  const liveTick = hasLiveWalkIn ? tickCounter : 0;

  const unifiedEntries = useMemo<BookingLedgerEntry[]>(() => {
    const bookingEntries: BookingLedgerEntry[] = bookings.map((booking) => ({
      kind: 'booking',
      id: `bkg:${booking.id}`,
      sortMs: toBookingSortMs(booking.bookingDate, booking.startTime, booking.createdAt),
      date: booking.bookingDate,
      booking,
    }));

    const sessionEntries: BookingLedgerEntry[] = walkInSessions.map((session) => {
      const bill = billBySessionId.get(session.id);
      const billingMode = session.billingMode ?? (exactBranch ? 'exact_seconds' : 'per_minute');
      const elapsedSeconds =
        session.status === 'completed' && typeof session.elapsedSecondsBilled === 'number'
          ? session.elapsedSecondsBilled
          : calculateElapsedSeconds(session);
      const computedAmount = calculateSessionCharge(
        elapsedSeconds,
        session.ratePerHour,
        0,
        session.ratePerMinute,
        billingMode
      ).amount;
      const amount = bill
        ? bill.finalTotal
        : session.status === 'completed' && typeof session.tableChargePaise === 'number'
        ? session.tableChargePaise / 100
        : computedAmount;
      const startMs = new Date(session.startTime).getTime();

      return {
        kind: 'walk_in_session',
        id: `sess:${session.id}`,
        sortMs: Number.isFinite(startMs) ? startMs : 0,
        date: getOperatingDateString(session.startTime, activeBranchId),
        session,
        bill,
        elapsedSeconds,
        amount,
        statusBucket: session.status === 'completed' ? 'completed' : 'checked-in',
      };
    });

    return [...bookingEntries, ...sessionEntries].sort((a, b) => b.sortMs - a.sortMs);
  }, [bookings, walkInSessions, billBySessionId, exactBranch, activeBranchId, liveTick]);

  const onlineCount = useMemo(
    () => bookings.filter((b) => b.source === 'online').length,
    [bookings]
  );
  const manualCount = useMemo(
    () => bookings.filter((b) => b.source !== 'online').length + walkInSessions.length,
    [bookings, walkInSessions]
  );

  const filteredEntries = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return unifiedEntries.filter((entry) => {
      if (dateFilter && entry.date !== dateFilter) return false;

      if (entry.kind === 'booking') {
        const b = entry.booking;
        if (sourceFilter === 'online' && b.source !== 'online') return false;
        if (sourceFilter === 'manual' && b.source === 'online') return false;
        if (statusFilter !== 'all' && b.status !== statusFilter) return false;
        if (q) {
          const match =
            b.customerName?.toLowerCase().includes(q) ||
            b.customerPhone?.includes(q) ||
            b.tableName?.toLowerCase().includes(q) ||
            b.bookingPin?.toLowerCase().includes(q) ||
            b.bookingDate?.includes(q);
          if (!match) return false;
        }
        return true;
      }

      const { session, bill, statusBucket } = entry;
      if (sourceFilter === 'online') return false;
      if (statusFilter !== 'all' && statusBucket !== statusFilter) return false;
      if (q) {
        const match =
          'walk-in'.includes(q) ||
          'walkin'.includes(q) ||
          session.primaryCustomerName?.toLowerCase().includes(q) ||
          session.primaryCustomerPhone?.includes(q) ||
          session.tableName?.toLowerCase().includes(q) ||
          session.id.toLowerCase().includes(q) ||
          bill?.invoiceNumber?.toLowerCase().includes(q) ||
          entry.date.includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [unifiedEntries, sourceFilter, statusFilter, dateFilter, searchQuery]);

  const exportableRows = useMemo<TableBooking[]>(() => {
    return filteredEntries.map((entry) => {
      if (entry.kind === 'booking') return entry.booking;
      const { session, bill, elapsedSeconds, amount } = entry;
      const start24 = new Date(session.startTime).toLocaleTimeString('en-GB', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      });
      const end24 = session.endTime
        ? new Date(session.endTime).toLocaleTimeString('en-GB', {
            hour: '2-digit',
            minute: '2-digit',
            hour12: false,
          })
        : undefined;
      return {
        id: session.id,
        bookingPin: 'WALK-IN',
        tableId: session.tableId,
        tableName: session.tableName,
        tableType: session.tableType,
        customerId: session.customerId,
        customerName: session.primaryCustomerName || 'Walk-in Guest',
        customerPhone: session.primaryCustomerPhone || '',
        bookingDate: entry.date,
        startTime: start24,
        endTime: end24,
        durationMinutes: Math.max(1, Math.round(elapsedSeconds / 60)),
        advanceDeposit: bill ? bill.finalTotal : amount,
        playersCount: session.playersCount || 1,
        source: 'walk_in',
        status: 'checked-in',
        notes: [
          session.status === 'completed'
            ? bill
              ? `Walk-in session completed · Invoice ${bill.invoiceNumber} (${bill.status.toUpperCase()})`
              : 'Walk-in session completed (unbilled)'
            : session.status === 'paused'
            ? 'Walk-in session paused'
            : 'Walk-in session active',
          session.notes,
        ]
          .filter(Boolean)
          .join(' — '),
        createdAt: session.startTime,
      };
    });
  }, [filteredEntries]);

  const totalPages = Math.max(1, Math.ceil(filteredEntries.length / pageSize));
  const paginatedEntries = filteredEntries.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const resetForm = () => {
    setCustomerName('');
    setCustomerPhone('');
    setSelectedCustomer(null);
    setBookingDate(getLocalDateString());
    setStartTime('18:00');
    setDurationMinutes('60');
    setAdvanceDeposit('');
    setPlayersCount('2');
    setSource('phone');
    setNotes('');
    setErrorMessage(null);
  };

  const handleOpenModal = () => {
    resetForm();
    setIsAddModalOpen(true);
    openNewBookingModal();
  };

  const handleCloseModal = () => {
    setIsAddModalOpen(false);
    closeNewBookingModal();
  };

  const handleCreateBooking = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    if (!customerName.trim() || !customerPhone.trim()) {
      setErrorMessage('Please provide customer name and phone number.');
      return;
    }

    const cleanName = customerName.trim();
    const cleanPhone = customerPhone.trim();
    const cleanDigits = cleanPhone.replace(/\D/g, '');
    let matchedCustomerId = selectedCustomer?.id;

    const existingCrm = customers.find(
      (c) =>
        (cleanDigits.length >= 6 && c.phone.replace(/\D/g, '') === cleanDigits) ||
        c.name.toLowerCase().trim() === cleanName.toLowerCase()
    );

    if (existingCrm) {
      matchedCustomerId = existingCrm.id;
      updateCustomer(existingCrm.id, { lastVisit: getLocalDateString() });
    } else {
      const newCust = addCustomer({
        name: cleanName,
        phone: cleanPhone,
        tier: 'standard',
        preferredGame: tableType,
        notes: notes.trim() || undefined,
      });
      matchedCustomerId = newCust.id;
    }

    const res = addBooking({
      autoAllocate,
      tableType,
      tableId: autoAllocate ? undefined : tableId,
      customerId: matchedCustomerId,
      customerName: cleanName,
      customerPhone: cleanPhone,
      bookingDate,
      startTime,
      durationMinutes: parseInt(durationMinutes, 10) || 60,
      advanceDeposit: parseInt(advanceDeposit, 10) || 0,
      playersCount: parseInt(playersCount, 10) || 2,
      source,
      notes: notes.trim(),
    });

    if (!res.success || !res.booking) {
      setErrorMessage(res.error || 'Unable to create booking.');
      return;
    }

    handleCloseModal();
    resetForm();
    success(
      `${res.booking.tableName} reserved for ${cleanName}. Booking PIN: ${res.booking.bookingPin}`,
      'Booking Confirmed'
    );
  };

  const handleVerifyPin = (e: React.FormEvent) => {
    e.preventDefault();
    const res = verifyBookingByPin(pinLookupInput);
    if (!res.success || !res.booking) {
      warning(res.error || 'Booking PIN not found.', 'Verification Failed');
      setVerifiedBooking(null);
      return;
    }
    setVerifiedBooking(res.booking);
    success(`PIN ${res.booking.bookingPin} verified for ${res.booking.customerName}.`, 'PIN Verified');
  };

  const handleCheckIn = (booking: TableBooking) => {
    const ok = checkInBooking(booking.id);
    if (!ok) {
      warning(`Cannot check in: ${booking.tableName} is currently occupied or unavailable.`, 'Table Busy');
      return;
    }
    if (verifiedBooking?.id === booking.id) setVerifiedBooking(null);
    success(`Session started on ${booking.tableName} for ${booking.customerName}.`, 'Checked In');
  };

  const openEditBooking = (b: TableBooking) => {
    setEditingBooking(b);
    setEditTableId(b.tableId);
    setEditDate(b.bookingDate);
    setEditStart(b.startTime);
    setEditDuration(String(b.durationMinutes));
    setEditDeposit(String(b.advanceDeposit));
    setEditNotes(b.notes || '');
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBooking) return;
    const res = updateBooking(editingBooking.id, {
      tableId: editTableId,
      bookingDate: editDate,
      startTime: editStart,
      durationMinutes: parseInt(editDuration, 10) || 60,
      advanceDeposit: parseInt(editDeposit, 10) || 0,
      notes: editNotes.trim() || undefined,
    });
    if (!res.success) {
      warning(res.error || 'Could not update booking.', 'Overlap Conflict');
      return;
    }
    success('Booking updated.', 'Saved');
    setEditingBooking(null);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-[20px] font-semibold text-[#001D39]">Bookings &amp; Reservations</h2>
            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#F3F6F9] border border-[#C7D9E5] text-[#0A4174]">
              {activeBranch.shortName}
            </span>
          </div>
          <p className="text-[13px] text-[#567C8E]">
            Online PIN reservations &amp; live/completed walk-in sessions · {activeBranch.name}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setIsOnlinePortalOpen(true)}
            icon={<Globe className="w-4 h-4 text-[#49769F]" />}
          >
            Online Portal
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => exportBookingsToCSV(exportableRows)}
            icon={<FileSpreadsheet className="w-4 h-4" />}
          >
            CSV
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => exportBookingsToPDF(exportableRows)}
            icon={<FileText className="w-4 h-4" />}
          >
            PDF
          </Button>
          <Button
            variant="gold"
            size="sm"
            onClick={() => openWalkInModal(null)}
            icon={<Play className="w-3.5 h-3.5 fill-current" />}
          >
            Walk-in Now
          </Button>
          <Button variant="primary" size="sm" onClick={handleOpenModal} icon={<Plus className="w-4 h-4" />}>
            Advance Booking
          </Button>
        </div>
      </div>

      {/* Super Admin Branch Switcher (Main Owner ONLY — Branch Admin & Staff stay locked) */}
      {isSuperAdmin && (
        <div
          data-booking-branch-switcher
          className="bg-[#FFFFFF] border border-[#0A4174]/35 rounded-[12px] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5"
        >
          <div className="flex items-center gap-2 text-[12px] font-semibold text-[#001D39]">
            <Building2 className="w-4 h-4 text-[#0A4174] shrink-0" aria-hidden="true" />
            <span>Switch Branch Bookings:</span>
          </div>
          <div className="inline-flex flex-wrap items-center bg-[#E3ECF2] border border-[#E3ECF2] p-1 rounded-[9px] gap-1">
            {accessibleBranches.map((branch) => {
              const isSelected = branch.id === activeBranchId;
              return (
                <button
                  key={branch.id}
                  type="button"
                  onClick={() => switchBranch(branch.id)}
                  aria-pressed={isSelected}
                  className={`min-h-[32px] px-3 rounded-[7px] text-[12px] font-semibold transition-colors inline-flex items-center gap-1.5 ${
                    isSelected
                      ? 'bg-[#0A4174] text-[#FFFFFF] border border-[#16A34A]/35'
                      : 'text-[#567C8E] hover:text-[#001D39] hover:bg-[#F3F6F9] border border-transparent'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      isSelected ? 'bg-[#15803D]' : 'bg-[#567C8E]'
                    }`}
                    aria-hidden="true"
                  />
                  {branch.shortName}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Staff Booking PIN Verification Strip */}
      <div className="bg-[#FFFFFF] border border-[#E3ECF2] rounded-[14px] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <form onSubmit={handleVerifyPin} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1">
          <div className="flex items-center gap-2 text-[13px] font-semibold text-[#001D39] shrink-0">
            <KeyRound className="w-4 h-4 text-[#0A4174]" />
            <span>Verify Online PIN:</span>
          </div>
          <input
            type="text"
            value={pinLookupInput}
            onChange={(e) => setPinLookupInput(e.target.value)}
            placeholder="Enter 6-digit PIN"
            className="tcn-input sm:max-w-[230px] font-mono"
          />
          <Button type="submit" variant="primary" size="sm">
            Verify PIN
          </Button>
        </form>

        {verifiedBooking && (
          <div className="flex flex-wrap items-center gap-3 bg-[#0A4174]/20 border border-[#16A34A]/35 rounded-[10px] px-3.5 py-2 text-[13px]">
            <CheckCircle2 className="w-4 h-4 text-[#15803D]" />
            <div>
              <span className="font-semibold text-[#001D39]">{verifiedBooking.customerName}</span>
              <span className="text-[#567C8E] ml-2">
                {verifiedBooking.tableName} · {verifiedBooking.bookingDate} {verifiedBooking.startTime}
              </span>
            </div>
            {verifiedBooking.status === 'confirmed' && (
              <Button
                size="sm"
                variant="gold"
                onClick={() => handleCheckIn(verifiedBooking)}
                icon={<Play className="w-3.5 h-3.5" />}
              >
                Check In
              </Button>
            )}
          </div>
        )}
      </div>

      {/* Source Tabs + Search & Date Filter */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex bg-[#E3ECF2] border border-[#E3ECF2] p-1 rounded-[10px] gap-1">
            {[
              { id: 'all', label: `All (${unifiedEntries.length})` },
              { id: 'online', label: `Online Bookings (${onlineCount})` },
              { id: 'manual', label: `Walk-in / Phone (${manualCount})` },
            ].map((src) => (
              <button
                key={src.id}
                type="button"
                onClick={() => {
                  setSourceFilter(src.id as typeof sourceFilter);
                  setCurrentPage(1);
                }}
                className={`px-3 py-1.5 rounded-[7px] text-[12px] font-semibold transition-colors whitespace-nowrap ${
                  sourceFilter === src.id
                    ? 'bg-[#0A4174] text-[#FFFFFF]'
                    : 'text-[#567C8E] hover:text-[#001D39]'
                }`}
              >
                {src.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => {
                setDateFilter(e.target.value);
                setCurrentPage(1);
              }}
              aria-label="Filter by date"
              className="h-[40px] px-3 rounded-[10px] bg-[#F3F6F9] border border-[#E3ECF2] text-[12px] text-[#001D39] focus:outline-none focus:border-[#0A4174]"
            />
            {dateFilter && (
              <button
                type="button"
                onClick={() => setDateFilter('')}
                className="text-[12px] text-[#0A4174] hover:underline px-2"
              >
                Clear date
              </button>
            )}
            <SearchInput
              value={searchQuery}
              onChange={(val) => {
                setSearchQuery(val);
                setCurrentPage(1);
              }}
              placeholder="Search name, phone, PIN..."
              className="w-full sm:w-60"
            />
            {isAdmin && bookings.length > 0 && (
              <button
                type="button"
                onClick={() => setIsClearAllOpen(true)}
                className="min-h-[40px] px-3 rounded-[8px] border border-[#DC2626]/30 bg-[#DC2626]/10 hover:bg-[#DC2626]/20 text-[#B91C1C] text-[12px] font-medium inline-flex items-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" /> Clear
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {([
            { id: 'all', label: 'All Statuses' },
            { id: 'confirmed', label: 'Confirmed' },
            { id: 'pending_verification', label: 'Pending PIN' },
            { id: 'checked-in', label: 'Checked In / Active' },
            { id: 'completed', label: 'Completed' },
            { id: 'cancelled', label: 'Cancelled' },
          ] as const).map((st) => (
            <button
              key={st.id}
              type="button"
              onClick={() => {
                setStatusFilter(st.id);
                setCurrentPage(1);
              }}
              className={`px-3 py-1 rounded-[7px] text-[12px] font-medium border transition-colors ${
                statusFilter === st.id
                  ? 'bg-[#0A4174]/18 text-[#0A4174] border-[#0A4174]/40'
                  : 'bg-[#FFFFFF] text-[#567C8E] border-[#E3ECF2] hover:text-[#001D39]'
              }`}
            >
              {st.label}
            </button>
          ))}
        </div>
      </div>

      {/* Unified Bookings & Walk-in Sessions Table */}
      <div className="bg-[#FFFFFF] border border-[#E3ECF2] rounded-[14px] overflow-hidden">
        {paginatedEntries.length === 0 ? (
          <div className="p-10 text-center text-[13px] text-[#567C8E]">
            <Calendar className="w-8 h-8 text-[#C7D9E5] mx-auto mb-2" />
            No bookings or walk-in entries found for {activeBranch.shortName} with the selected filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E3ECF2] bg-[#E3ECF2] text-[11px] font-semibold text-[#567C8E] uppercase tracking-wider">
                  <th className="py-3 px-4 whitespace-nowrap">PIN / Ref</th>
                  <th className="py-3 px-4 whitespace-nowrap">Customer</th>
                  <th className="py-3 px-4 whitespace-nowrap">Table</th>
                  <th className="py-3 px-4 whitespace-nowrap">Date &amp; Time</th>
                  <th className="py-3 px-4 whitespace-nowrap">Amount</th>
                  <th className="py-3 px-4 whitespace-nowrap">Source</th>
                  <th className="py-3 px-4 whitespace-nowrap">Status</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E3ECF2] text-[13px]">
                {paginatedEntries.map((entry) => {
                  if (entry.kind === 'walk_in_session') {
                    const { session, bill, elapsedSeconds, amount } = entry;
                    const isLive = session.status === 'active';
                    const isPaused = session.status === 'paused';
                    return (
                      <tr
                        key={entry.id}
                        data-walkin-row={session.id}
                        className="hover:bg-[#F3F6F9]/60 transition-colors"
                      >
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className="inline-flex items-center px-2 py-0.5 rounded bg-[#0A4174]/15 border border-[#0A4174]/30 text-[#0A4174] text-[10px] font-mono font-bold tracking-wide whitespace-nowrap">
                            WALK-IN
                          </span>
                          <div className="text-[10px] text-[#567C8E] font-mono mt-0.5">
                            {bill?.invoiceNumber || `#${session.id.slice(-6).toUpperCase()}`}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-[#001D39]">
                            {session.primaryCustomerName || 'Walk-in Guest'}
                          </div>
                          <div className="text-[11px] text-[#567C8E] font-mono">
                            {session.primaryCustomerPhone || `${session.playersCount || 1} player(s)`}
                          </div>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="font-medium text-[#001D39]">{session.tableName}</div>
                          <div className="text-[11px] text-[#567C8E] capitalize">
                            {session.tableType} · {formatINR(session.ratePerHour)}/hr
                          </div>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="font-medium text-[#001D39]">{entry.date}</div>
                          <div className="text-[11px] text-[#567C8E] font-mono tabular-nums">
                            {formatTimeOnly(session.startTime)}
                            {session.endTime
                              ? ` – ${formatTimeOnly(session.endTime)}`
                              : isPaused
                              ? ' · Paused'
                              : ' · Live'}{' '}
                            ({formatDurationHMS(elapsedSeconds)})
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono text-[12px] tabular-nums">
                          <div className="font-semibold text-[#15803D]">
                            {formatINR(amount, exactBranch)}
                          </div>
                          <div className="text-[10px] text-[#567C8E]">
                            {bill
                              ? bill.status === 'settled'
                                ? `Paid · ${bill.paymentMethod.toUpperCase()}`
                                : bill.status === 'partial'
                                ? `Partial · Due ${formatINR(bill.balanceDue ?? 0, exactBranch)}`
                                : 'Pending bill'
                              : session.status === 'completed'
                              ? 'Unbilled'
                              : 'Running charge'}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <Badge variant="amber" size="sm">
                            Walk-in
                          </Badge>
                        </td>
                        <td className="py-3 px-4">
                          <Badge
                            variant={isLive ? 'emerald' : isPaused ? 'amber' : 'blue'}
                            size="sm"
                          >
                            {isLive ? 'Active' : isPaused ? 'Paused' : 'Completed'}
                          </Badge>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center justify-end gap-1.5">
                            {(isLive || isPaused) && onOpenTables && (
                              <button
                                type="button"
                                onClick={onOpenTables}
                                className="px-2.5 py-1.5 rounded-[7px] bg-[#F3F6F9] border border-[#C7D9E5] hover:border-[#0A4174]/45 text-[#001D39] text-[12px] font-semibold inline-flex items-center gap-1 whitespace-nowrap"
                              >
                                Open Table <ArrowUpRight className="w-3 h-3 text-[#0A4174] shrink-0" />
                              </button>
                            )}
                            {session.status === 'completed' && bill && (
                              <button
                                type="button"
                                onClick={() => setActiveBillModal(bill)}
                                className="px-2.5 py-1.5 rounded-[7px] bg-[#F3F6F9] border border-[#C7D9E5] hover:border-[#16A34A]/40 text-[#15803D] text-[12px] font-semibold inline-flex items-center gap-1 whitespace-nowrap"
                              >
                                <Receipt className="w-3 h-3 shrink-0" /> Invoice
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  }

                  const b = entry.booking;
                  return (
                    <tr key={entry.id} className="hover:bg-[#F3F6F9]/60 transition-colors">
                      <td className="py-3 px-4 font-mono font-bold text-[#0A4174]">
                        {b.bookingPin || b.id.slice(-6).toUpperCase()}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-[#001D39]">{b.customerName}</div>
                        <div className="text-[11px] text-[#567C8E] font-mono">{b.customerPhone}</div>
                      </td>
                      <td className="py-3 px-4 font-medium text-[#001D39] whitespace-nowrap">{b.tableName}</td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-medium text-[#001D39]">{b.bookingDate}</div>
                        <div className="text-[11px] text-[#567C8E]">
                          {b.startTime}{b.endTime ? ` – ${b.endTime}` : ''} ({b.durationMinutes}m)
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono text-[12px]">
                        {b.advanceDeposit > 0 ? (
                          <span className="text-[#15803D] font-semibold">{formatINR(b.advanceDeposit)}</span>
                        ) : (
                          <span className="text-[#567C8E]">Pay at desk</span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <Badge variant={b.source === 'online' ? 'blue' : 'slate'} size="sm">
                          {b.source === 'online' ? 'Online' : b.source === 'phone' ? 'Phone' : 'Walk-in'}
                        </Badge>
                      </td>
                      <td className="py-3 px-4">
                        <Badge
                          variant={
                            b.status === 'confirmed'
                              ? 'emerald'
                              : b.status === 'checked-in'
                              ? 'blue'
                              : b.status === 'pending_verification'
                              ? 'amber'
                              : 'rose'
                          }
                          size="sm"
                        >
                          {b.status === 'pending_verification' ? 'Pending PIN' : b.status}
                        </Badge>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-1.5">
                          {b.status === 'pending_verification' && (
                            <button
                              type="button"
                              onClick={() => {
                                const res = verifyBookingByPin(b.bookingPin || b.id.slice(-6));
                                if (res.success) success(`PIN ${b.bookingPin} verified`, 'Confirmed');
                              }}
                              className="px-2.5 py-1.5 rounded-[7px] bg-[#F3F6F9] border border-[#C7D9E5] hover:border-[#16A34A]/40 text-[#15803D] text-[12px] font-semibold whitespace-nowrap"
                            >
                              Verify
                            </button>
                          )}
                          {(b.status === 'confirmed' || b.status === 'pending_verification') && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleCheckIn(b)}
                                className="px-2.5 py-1.5 rounded-[7px] bg-[#0A4174] hover:bg-[#001D39] text-[#FFFFFF] text-[12px] font-semibold inline-flex items-center gap-1 whitespace-nowrap"
                              >
                                <Play className="w-3 h-3 shrink-0" /> Check In
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditBooking(b)}
                                className="p-1.5 rounded-[7px] border border-[#E3ECF2] hover:bg-[#F3F6F9] text-[#567C8E]"
                                title="Modify Booking"
                                aria-label="Modify booking"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setCancellingBooking(b)}
                                className="p-1.5 rounded-[7px] border border-[#E3ECF2] hover:bg-[#DC2626]/15 text-[#567C8E] hover:text-[#B91C1C]"
                                title="Cancel Booking"
                                aria-label="Cancel booking"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between text-[12px] text-[#567C8E]">
          <span>Page {currentPage} of {totalPages}</span>
          <div className="flex gap-2">
            <Button size="sm" variant="secondary" disabled={currentPage <= 1} onClick={() => setCurrentPage((p) => p - 1)}>
              Previous
            </Button>
            <Button size="sm" variant="secondary" disabled={currentPage >= totalPages} onClick={() => setCurrentPage((p) => p + 1)}>
              Next
            </Button>
          </div>
        </div>
      )}

      {/* New Advance Booking Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={handleCloseModal}
        title="New Advance Booking"
        subtitle="Schedule a future slot with overlap protection & unique PIN"
        maxWidth="lg"
      >
        <form onSubmit={handleCreateBooking} className="space-y-4">
          {errorMessage && (
            <div className="p-3 rounded-[10px] bg-[#DC2626]/12 border border-[#DC2626]/30 text-[#B91C1C] text-[13px] font-medium">
              {errorMessage}
            </div>
          )}

          <CustomerAutoSuggestInput
            customerName={customerName}
            setCustomerName={setCustomerName}
            customerPhone={customerPhone}
            setCustomerPhone={setCustomerPhone}
            selectedCustomer={selectedCustomer}
            setSelectedCustomer={setSelectedCustomer}
            nameLabel="Customer Name"
            phoneLabel="Phone Number"
            required={true}
          />

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[12px] font-semibold text-[#567C8E] mb-1">Date</label>
              <input type="date" value={bookingDate} onChange={(e) => setBookingDate(e.target.value)} className="tcn-input" required />
            </div>
            <div>
              <label className="block text-[12px] font-semibold text-[#567C8E] mb-1">Start Time</label>
              <input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} className="tcn-input" required />
            </div>
            <div>
              <label className="block text-[12px] font-semibold text-[#567C8E] mb-1">Duration</label>
              <select value={durationMinutes} onChange={(e) => setDurationMinutes(e.target.value)} className="tcn-input">
                <option value="30">30 Mins</option>
                <option value="60">1 Hour</option>
                <option value="90">1.5 Hours</option>
                <option value="120">2 Hours</option>
                <option value="180">3 Hours</option>
              </select>
            </div>
          </div>

          <div className="bg-[#F3F6F9] border border-[#E3ECF2] rounded-[10px] p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-medium text-[#001D39]">Table Allocation</span>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setAutoAllocate(true)}
                  className={`px-3 py-1 rounded-[6px] text-[12px] font-semibold ${
                    autoAllocate ? 'bg-[#0A4174] text-[#FFFFFF]' : 'bg-[#FFFFFF] text-[#567C8E] border border-[#E3ECF2]'
                  }`}
                >
                  Auto-Allocate
                </button>
                <button
                  type="button"
                  onClick={() => setAutoAllocate(false)}
                  className={`px-3 py-1 rounded-[6px] text-[12px] font-semibold ${
                    !autoAllocate ? 'bg-[#0A4174] text-[#FFFFFF]' : 'bg-[#FFFFFF] text-[#567C8E] border border-[#E3ECF2]'
                  }`}
                >
                  Pick Table
                </button>
              </div>
            </div>

            {autoAllocate ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                <select value={tableType} onChange={(e) => setTableType(e.target.value as TableType)} className="tcn-input">
                  <option value="pool">Pool Table</option>
                  <option value="snooker">Snooker Table</option>
                </select>
                <div className="text-[12px] font-medium">
                  {previewAutoTable ? (
                    <span className="text-[#15803D]">Will assign: {previewAutoTable.name}</span>
                  ) : (
                    <span className="text-[#B91C1C]">No free table in this slot</span>
                  )}
                </div>
              </div>
            ) : (
              <select value={tableId} onChange={(e) => setTableId(e.target.value)} className="tcn-input">
                {tables.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.type} · {formatINR(t.ratePerHour)}/hr)
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[12px] font-semibold text-[#567C8E] mb-1">Booking Source</label>
              <select value={source} onChange={(e) => setSource(e.target.value as typeof source)} className="tcn-input">
                <option value="phone">Phone</option>
                <option value="walk_in">Walk-in (Scheduled)</option>
                <option value="online">Online (PIN Verify)</option>
              </select>
            </div>
            <div>
              <label className="block text-[12px] font-semibold text-[#567C8E] mb-1">Players</label>
              <input type="number" min={1} max={12} value={playersCount} onChange={(e) => setPlayersCount(e.target.value)} className="tcn-input" />
            </div>
            <div>
              <label className="block text-[12px] font-semibold text-[#567C8E] mb-1">Advance Deposit (₹)</label>
              <input type="number" min={0} value={advanceDeposit} onChange={(e) => setAdvanceDeposit(e.target.value)} placeholder="0" className="tcn-input font-mono" />
            </div>
          </div>

          <div>
            <label className="block text-[12px] font-semibold text-[#567C8E] mb-1">Notes</label>
            <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional notes" className="tcn-input" />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={handleCloseModal}>Cancel</Button>
            <Button type="submit" variant="primary">Confirm Booking</Button>
          </div>
        </form>
      </Modal>

      {/* Edit Booking Modal */}
      <Modal
        isOpen={Boolean(editingBooking)}
        onClose={() => setEditingBooking(null)}
        title={editingBooking ? `Modify Booking — ${editingBooking.customerName}` : 'Modify Booking'}
        maxWidth="md"
      >
        <form onSubmit={handleSaveEdit} className="space-y-4">
          <div>
            <label className="block text-[12px] font-semibold text-[#567C8E] mb-1">Table</label>
            <select value={editTableId} onChange={(e) => setEditTableId(e.target.value)} className="tcn-input">
              {tables.map((t) => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[12px] font-semibold text-[#567C8E] mb-1">Date</label>
              <input type="date" value={editDate} onChange={(e) => setEditDate(e.target.value)} className="tcn-input" required />
            </div>
            <div>
              <label className="block text-[12px] font-semibold text-[#567C8E] mb-1">Start Time</label>
              <input type="time" value={editStart} onChange={(e) => setEditStart(e.target.value)} className="tcn-input" required />
            </div>
            <div>
              <label className="block text-[12px] font-semibold text-[#567C8E] mb-1">Duration (m)</label>
              <select value={editDuration} onChange={(e) => setEditDuration(e.target.value)} className="tcn-input">
                <option value="30">30</option>
                <option value="60">60</option>
                <option value="90">90</option>
                <option value="120">120</option>
                <option value="180">180</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] font-semibold text-[#567C8E] mb-1">Advance Deposit (₹)</label>
              <input type="number" min={0} value={editDeposit} onChange={(e) => setEditDeposit(e.target.value)} className="tcn-input font-mono" />
            </div>
            <div>
              <label className="block text-[12px] font-semibold text-[#567C8E] mb-1">Notes</label>
              <input type="text" value={editNotes} onChange={(e) => setEditNotes(e.target.value)} className="tcn-input" />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setEditingBooking(null)}>Cancel</Button>
            <Button type="submit" variant="primary">Save Changes</Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={isOnlinePortalOpen}
        onClose={() => setIsOnlinePortalOpen(false)}
        title="Online Booking Portal"
        subtitle="Customer self-service reservation & PIN generator"
        maxWidth="lg"
      >
        <OnlineBookingPortal embedded />
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(cancellingBooking)}
        onClose={() => setCancellingBooking(null)}
        onConfirm={() => {
          if (cancellingBooking) cancelBooking(cancellingBooking.id);
          setCancellingBooking(null);
        }}
        title="Cancel Booking"
        message={`Cancel reservation for ${cancellingBooking?.customerName}?`}
        confirmLabel="Cancel Booking"
        variant="danger"
      />

      <ConfirmDialog
        isOpen={isClearAllOpen}
        onClose={() => setIsClearAllOpen(false)}
        onConfirm={() => {
          clearAllBookings();
          setIsClearAllOpen(false);
        }}
        title="Clear Advance Bookings"
        message="This will permanently clear advance booking records for this branch. Live and completed walk-in sessions are preserved. Continue?"
        confirmLabel="Clear Bookings"
        variant="danger"
      />

      <InvoiceReceipt
        bill={activeBillModal}
        isOpen={Boolean(activeBillModal)}
        onClose={() => setActiveBillModal(null)}
      />
    </div>
  );
};
