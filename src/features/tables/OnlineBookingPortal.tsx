import React, { useState } from 'react';
import { useTables } from '../../context/TableContext';
import { useCustomers } from '../../context/CustomerContext';
import { TableBooking, TableType } from '../../types/table.types';
import { findAvailableTableForSlot } from '../../utils/domainEngine';
import { getLocalDateString, formatINR } from '../../utils/formatters';
import { Calendar, Clock, CheckCircle2, KeyRound, Search, ArrowLeft } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';

interface OnlineBookingPortalProps {
  onBack?: () => void;
  embedded?: boolean;
}

export const OnlineBookingPortal: React.FC<OnlineBookingPortalProps> = ({
  onBack,
  embedded = false,
}) => {
  const { tables, bookings, addBooking } = useTables();
  const { customers, addCustomer } = useCustomers();

  const [mode, setMode] = useState<'book' | 'status'>('book');
  const [tableType, setTableType] = useState<TableType>('snooker');
  const [bookingDate, setBookingDate] = useState(() => getLocalDateString());
  const [startTime, setStartTime] = useState('18:00');
  const [durationMinutes, setDurationMinutes] = useState(60);
  const [playersCount, setPlayersCount] = useState(2);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [confirmedBooking, setConfirmedBooking] = useState<TableBooking | null>(null);

  // Status lookup state
  const [lookupPin, setLookupPin] = useState('');
  const [lookupPhone, setLookupPhone] = useState('');
  const [lookupResult, setLookupResult] = useState<TableBooking | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);

  const previewAllocatedTable = findAvailableTableForSlot(
    tables,
    bookings,
    tableType,
    bookingDate,
    startTime,
    durationMinutes
  );

  const handleOnlineSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleanName = customerName.trim();
    const cleanPhone = customerPhone.trim();
    const phoneDigits = cleanPhone.replace(/\D/g, '');

    if (!cleanName) {
      setError('Please enter your name.');
      return;
    }
    if (phoneDigits.length < 10) {
      setError('Please enter a valid 10-digit mobile number.');
      return;
    }

    let customerId: string | undefined;
    const existingCust = customers.find((c) => c.phone.replace(/\D/g, '') === phoneDigits);
    if (existingCust) {
      customerId = existingCust.id;
    } else {
      const created = addCustomer({
        name: cleanName,
        phone: cleanPhone,
        preferredGame: tableType,
        notes: 'Registered via BREAK Online Booking',
      });
      customerId = created.id;
    }

    const res = addBooking({
      autoAllocate: true,
      tableType,
      customerId,
      customerName: cleanName,
      customerPhone: cleanPhone,
      bookingDate,
      startTime,
      durationMinutes,
      advanceDeposit: 0,
      playersCount,
      source: 'online',
      notes: notes.trim() || 'Online booking',
    });

    if (!res.success || !res.booking) {
      setError(res.error || 'No table available for this time slot.');
      return;
    }

    setConfirmedBooking(res.booking);
    setCustomerName('');
    setCustomerPhone('');
    setNotes('');
  };

  const handleLookup = (e: React.FormEvent) => {
    e.preventDefault();
    setLookupError(null);
    setLookupResult(null);

    const pin = lookupPin.trim();
    const digits = lookupPhone.replace(/\D/g, '');
    if (!pin || digits.length < 6) {
      setLookupError('Enter both your 6-digit Booking PIN and phone number.');
      return;
    }

    const found = bookings.find(
      (b) =>
        b.bookingPin === pin &&
        b.customerPhone.replace(/\D/g, '').endsWith(digits.slice(-10))
    );
    if (!found) {
      setLookupError('No booking matched that PIN and phone number.');
      return;
    }
    setLookupResult(found);
  };

  const containerClass = embedded
    ? 'bg-[#FFFFFF] border border-[#E3ECF2] rounded-[14px] p-5 sm:p-6'
    : 'min-h-screen bg-[#F3F6F9] text-[#001D39] flex flex-col items-center justify-center p-4 sm:p-6';

  const cardClass = embedded
    ? 'w-full'
    : 'w-full max-w-xl bg-[#FFFFFF] border border-[#E3ECF2] rounded-[16px] p-6 sm:p-8 shadow-sm';

  return (
    <div className={containerClass}>
      <div className={cardClass}>
        <div className="flex items-center justify-between gap-3 pb-4 border-b border-[#E3ECF2] mb-5">
          <div className="flex items-center gap-3">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="min-w-[40px] min-h-[40px] rounded-[10px] border border-[#E3ECF2] hover:bg-[#F3F6F9] flex items-center justify-center text-[#001D39]"
                aria-label="Back to login"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <div>
              <div className="text-[16px] font-bold text-[#15803D] tracking-tight">
                BREAK – The Snook Cafe
              </div>
              <div className="text-[12px] text-[#567C8E]">
                Online Table Reservation &amp; PIN Check
              </div>
            </div>
          </div>

          <div className="flex bg-[#F3F6F9] p-1 rounded-[10px] border border-[#E3ECF2] gap-1">
            <button
              type="button"
              onClick={() => {
                setMode('book');
                setConfirmedBooking(null);
              }}
              className={`px-3 py-1.5 rounded-[8px] text-[12px] font-medium transition-colors ${
                mode === 'book' ? 'bg-[#0A4174] text-[#FFFFFF]' : 'text-[#567C8E] hover:text-[#001D39]'
              }`}
            >
              Book Table
            </button>
            <button
              type="button"
              onClick={() => setMode('status')}
              className={`px-3 py-1.5 rounded-[8px] text-[12px] font-medium transition-colors ${
                mode === 'status' ? 'bg-[#0A4174] text-[#FFFFFF]' : 'text-[#567C8E] hover:text-[#001D39]'
              }`}
            >
              Check PIN
            </button>
          </div>
        </div>

        {mode === 'book' ? (
          confirmedBooking ? (
            <div className="bg-[#F3F6F9] border border-[#C7D9E5] rounded-[14px] p-5 sm:p-6 space-y-4 text-center">
              <div className="w-12 h-12 rounded-full bg-[#0A4174] text-[#FFFFFF] flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-[18px] font-semibold text-[#001D39]">Reservation Created</h3>
                <p className="text-[13px] text-[#567C8E] mt-1">
                  Show this Booking PIN at the BREAK counter to check in.
                </p>
              </div>
              <div className="bg-[#FFFFFF] border border-[#E3ECF2] rounded-[12px] py-4 px-5 inline-block">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#567C8E]">
                  Unique Booking PIN
                </div>
                <div className="text-3xl font-mono font-bold tracking-[0.22em] text-[#15803D] mt-1">
                  {confirmedBooking.bookingPin}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3 text-left bg-[#FFFFFF] border border-[#E3ECF2] rounded-[12px] p-4 text-[13px]">
                <div>
                  <span className="text-[#567C8E] block text-[11px]">Allocated Table</span>
                  <span className="font-semibold text-[#001D39]">{confirmedBooking.tableName}</span>
                </div>
                <div>
                  <span className="text-[#567C8E] block text-[11px]">Status</span>
                  <Badge variant="amber" size="sm">Pending PIN Verification</Badge>
                </div>
                <div>
                  <span className="text-[#567C8E] block text-[11px]">Date &amp; Time</span>
                  <span className="font-medium text-[#001D39]">
                    {confirmedBooking.bookingDate} · {confirmedBooking.startTime}–{confirmedBooking.endTime}
                  </span>
                </div>
                <div>
                  <span className="text-[#567C8E] block text-[11px]">Customer</span>
                  <span className="font-medium text-[#001D39]">{confirmedBooking.customerName}</span>
                </div>
              </div>
              <Button variant="primary" onClick={() => setConfirmedBooking(null)} className="w-full">
                Make Another Booking
              </Button>
            </div>
          ) : (
            <form onSubmit={handleOnlineSubmit} className="space-y-4">
              {error && (
                <div className="p-3 rounded-[10px] bg-[#DC2626]/12 border border-[#DC2626]/30 text-[#B91C1C] text-[13px] font-medium">
                  {error}
                </div>
              )}

              <div>
                <label className="block text-[12px] font-semibold text-[#567C8E] uppercase tracking-wider mb-1.5">
                  Game Type (Auto-Allocates Table)
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  {(['snooker', 'pool'] as const).map((type) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setTableType(type)}
                      className={`min-h-[44px] px-4 rounded-[10px] border text-[13px] font-semibold capitalize transition-colors ${
                        tableType === type
                          ? 'bg-[#0A4174] text-[#FFFFFF] border-[#16A34A]/50'
                          : 'bg-[#FFFFFF] text-[#001D39] border-[#E3ECF2] hover:bg-[#F3F6F9]'
                      }`}
                    >
                      {type} Table
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[12px] font-semibold text-[#567C8E] mb-1">Date</label>
                  <div className="relative">
                    <Calendar className="w-4 h-4 text-[#567C8E] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="date"
                      value={bookingDate}
                      min={getLocalDateString()}
                      onChange={(e) => setBookingDate(e.target.value)}
                      className="tcn-input pl-9"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[12px] font-semibold text-[#567C8E] mb-1">Start Time</label>
                  <div className="relative">
                    <Clock className="w-4 h-4 text-[#567C8E] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="time"
                      value={startTime}
                      onChange={(e) => setStartTime(e.target.value)}
                      className="tcn-input pl-9"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[12px] font-semibold text-[#567C8E] mb-1">Duration</label>
                  <select
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(Number(e.target.value))}
                    className="tcn-input"
                  >
                    <option value={30}>30 Mins</option>
                    <option value={60}>1 Hour</option>
                    <option value={90}>1.5 Hours</option>
                    <option value={120}>2 Hours</option>
                    <option value={180}>3 Hours</option>
                  </select>
                </div>
              </div>

              <div className="rounded-[10px] px-3.5 py-2.5 bg-[#F3F6F9] border border-[#E3ECF2] flex items-center justify-between text-[13px]">
                <span className="text-[#567C8E]">Auto-Allocated Slot:</span>
                {previewAllocatedTable ? (
                  <span className="font-semibold text-[#15803D]">
                    {previewAllocatedTable.name} ({formatINR(previewAllocatedTable.ratePerHour)}/hr)
                  </span>
                ) : (
                  <span className="font-semibold text-[#B91C1C]">No table free in this slot</span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[12px] font-semibold text-[#567C8E] mb-1">Your Name</label>
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="e.g. Rohan Mehta"
                    className="tcn-input"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-semibold text-[#567C8E] mb-1">Phone Number</label>
                  <input
                    type="tel"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="10-digit mobile number"
                    className="tcn-input"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[12px] font-semibold text-[#567C8E] mb-1">Players</label>
                  <select
                    value={playersCount}
                    onChange={(e) => setPlayersCount(Number(e.target.value))}
                    className="tcn-input"
                  >
                    <option value={1}>1 Player</option>
                    <option value={2}>2 Players</option>
                    <option value={3}>3 Players</option>
                    <option value={4}>4 Players</option>
                    <option value={6}>6 Players</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[12px] font-semibold text-[#567C8E] mb-1">Notes (Optional)</label>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Cue preference or request"
                    className="tcn-input"
                  />
                </div>
              </div>

              <Button
                type="submit"
                variant="primary"
                size="lg"
                disabled={!previewAllocatedTable}
                className="w-full"
              >
                Confirm Online Booking &amp; Get PIN
              </Button>
            </form>
          )
        ) : (
          <div className="space-y-4">
            <form onSubmit={handleLookup} className="space-y-3">
              <div>
                <label className="block text-[12px] font-semibold text-[#567C8E] mb-1">Booking PIN</label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-[#567C8E] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={lookupPin}
                    onChange={(e) => setLookupPin(e.target.value)}
                    placeholder="6-digit Booking PIN"
                    className="tcn-input pl-9 font-mono"
                    required
                  />
                </div>
              </div>
              <div>
                <label className="block text-[12px] font-semibold text-[#567C8E] mb-1">Phone Number</label>
                <input
                  type="tel"
                  value={lookupPhone}
                  onChange={(e) => setLookupPhone(e.target.value)}
                  placeholder="Registered phone number"
                  className="tcn-input"
                  required
                />
              </div>
              <Button type="submit" variant="primary" className="w-full" icon={<Search className="w-4 h-4" />}>
                Verify Booking Status
              </Button>
            </form>

            {lookupError && (
              <div className="p-3 rounded-[10px] bg-[#DC2626]/12 border border-[#DC2626]/30 text-[#B91C1C] text-[13px]">
                {lookupError}
              </div>
            )}

            {lookupResult && (
              <div className="p-4 rounded-[12px] bg-[#F3F6F9] border border-[#E3ECF2] space-y-2 text-[13px]">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[#001D39]">{lookupResult.customerName}</span>
                  <Badge
                    variant={
                      lookupResult.status === 'confirmed' || lookupResult.status === 'checked-in'
                        ? 'emerald'
                        : lookupResult.status === 'cancelled'
                        ? 'rose'
                        : 'amber'
                    }
                    size="sm"
                  >
                    {lookupResult.status.replace('_', ' ')}
                  </Badge>
                </div>
                <div className="text-[#567C8E]">
                  Table: <span className="text-[#001D39] font-medium">{lookupResult.tableName}</span>
                </div>
                <div className="text-[#567C8E]">
                  Slot: <span className="text-[#001D39] font-medium">{lookupResult.bookingDate} · {lookupResult.startTime} ({lookupResult.durationMinutes}m)</span>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
