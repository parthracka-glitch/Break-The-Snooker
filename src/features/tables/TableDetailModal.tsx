import React, { useMemo, useState } from 'react';
import { Table, TableSession } from '../../types/table.types';
import { Modal } from '../../components/ui/Modal';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { BilliardTable3D } from '../../components/tables/BilliardTable3D';
import { useTables } from '../../context/TableContext';
import { useCafe } from '../../context/CafeContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  calculateElapsedSeconds,
  calculateSessionCharge,
  calculateExtraPlayerCharge,
  calculateOvertimeBreakdown,
} from '../../utils/timer';
import { formatDurationHMS, formatINR, formatTimeOnly, getLocalDateString } from '../../utils/formatters';
import { getTableArea, getTableAreaLabel } from '../../utils/tableArea';
import { isExactSecondsBranch } from '../../config/branches';
import {
  Play,
  Pause,
  ArrowRightLeft,
  Utensils,
  Receipt,
  Clock,
  Users,
  Wrench,
  CalendarPlus,
  Plus,
  CheckCircle2,
  KeyRound,
} from 'lucide-react';
import { TableCafeItemsModal } from './TableCafeItemsModal';

interface TableDetailModalProps {
  table: Table | null;
  isOpen: boolean;
  onClose: () => void;
  onBookNow: (table: Table) => void;
  onTransfer: (table: Table) => void;
  onSettleBill: (table: Table, autoPausedForPreview?: boolean) => void;
}

export const TableDetailModal: React.FC<TableDetailModalProps> = ({
  table,
  isOpen,
  onClose,
  onBookNow,
  onTransfer,
  onSettleBill,
}) => {
  const {
    activeSessionsMap,
    sessions,
    bookings,
    pauseSession,
    resumeSession,
    extendSession,
    checkInBooking,
    setTableStatus,
    tickCounter,
  } = useTables();
  const { orders } = useCafe();
  const { isAdmin, activeBranchId } = useAuth();
  const { success, warning } = useToast();
  const [isCafeOpen, setIsCafeOpen] = useState(false);

  const liveSession: TableSession | undefined = table
    ? activeSessionsMap[table.id] ||
      ((table.status === 'occupied' || table.status === 'paused')
        ? sessions.find((s) => s.tableId === table.id && s.status !== 'completed')
        : undefined)
    : undefined;

  const todayStr = getLocalDateString();
  const upcomingBooking = table
    ? bookings.find(
        (b) =>
          b.tableId === table.id &&
          (b.status === 'confirmed' || b.status === 'pending_verification') &&
          b.bookingDate === todayStr
      )
    : undefined;

  const metrics = useMemo(() => {
    if (!table || !liveSession) {
      return { elapsed: 0, tableCharge: 0, extraPlayers: 0, extraFee: 0, otMinutes: 0 };
    }
    const elapsed = calculateElapsedSeconds(liveSession);
    const billingMode = liveSession.billingMode ?? (isExactSecondsBranch(activeBranchId) ? 'exact_seconds' : 'per_minute');
    const { billedMinutes, amount } = calculateSessionCharge(
      elapsed,
      liveSession.ratePerHour ?? table.ratePerHour,
      billingMode === 'exact_seconds' ? 0 : table.minMinutes,
      liveSession.ratePerMinute,
      billingMode
    );
    const { extraPlayers, extraPlayerFee } = calculateExtraPlayerCharge(liveSession.playersCount);
    const { overtimeMinutes } = calculateOvertimeBreakdown(
      billedMinutes,
      liveSession.plannedDurationMinutes,
      liveSession.ratePerHour ?? table.ratePerHour,
      liveSession.ratePerMinute,
      billingMode
    );
    return {
      elapsed,
      tableCharge: amount,
      extraPlayers,
      extraFee: extraPlayerFee,
      otMinutes: overtimeMinutes,
    };
  }, [table, liveSession, tickCounter, activeBranchId]);

  if (!table) return null;

  const linkedOrders = liveSession
    ? orders.filter(
        (o) =>
          !o.isBilled &&
          !o.isDeleted &&
          o.status !== 'cancelled' &&
          Boolean(liveSession.linkedCafeOrderIds?.includes(o.id))
      )
    : [];
  const cafeTotal = linkedOrders.reduce((sum, o) => sum + o.subtotal, 0);
  const cafeCount = linkedOrders.reduce((sum, o) => sum + o.items.reduce((s, i) => s + i.quantity, 0), 0);

  const isOccupied = Boolean(liveSession);
  const isPaused = liveSession?.status === 'paused';
  const isMaintenance = table.status === 'maintenance';
  const visualStatus = isOccupied
    ? isPaused
      ? 'paused'
      : 'occupied'
    : isMaintenance
    ? 'maintenance'
    : upcomingBooking
    ? 'reserved'
    : 'available';

  const handleExtend = (mins: number) => {
    if (extendSession(table.id, mins)) {
      success(`Extended ${table.name} by ${mins} minutes.`, 'Session Extended');
    }
  };

  const handleCheckIn = () => {
    if (!upcomingBooking) return;
    const ok = checkInBooking(upcomingBooking.id);
    if (!ok) {
      warning(`Unable to check in ${upcomingBooking.customerName} on ${table.name}.`, 'Table Busy');
      return;
    }
    success(`Checked in ${upcomingBooking.customerName} on ${table.name}.`, 'Session Started');
    onClose();
  };

  return (
    <>
      <Modal
        isOpen={isOpen}
        onClose={onClose}
        title={table.name}
        subtitle={`${table.type === 'snooker' ? 'Snooker' : 'Pool'} · ${table.size} · ${getTableAreaLabel(getTableArea(table))}`}
        maxWidth="md"
        footer={
          isOccupied && liveSession ? (
            <div className="flex flex-col sm:flex-row gap-2 w-full">
              <Button
                variant="secondary"
                onClick={() => {
                  onClose();
                  onTransfer(table);
                }}
                icon={<ArrowRightLeft className="w-4 h-4" />}
                className="flex-1"
              >
                Move Table
              </Button>
              <Button
                variant="gold"
                onClick={() => {
                  onClose();
                  onSettleBill(table);
                }}
                icon={<Receipt className="w-4 h-4" />}
                className="flex-1 font-bold"
              >
                End Session &amp; Bill
              </Button>
            </div>
          ) : visualStatus === 'reserved' && upcomingBooking ? (
            <div className="flex flex-col-reverse sm:flex-row gap-2 w-full">
              <Button
                variant="secondary"
                onClick={() => {
                  onClose();
                  onBookNow(table);
                }}
                className="sm:w-auto"
              >
                Walk-in Instead
              </Button>
              <Button
                variant="primary"
                onClick={handleCheckIn}
                icon={<CheckCircle2 className="w-4 h-4 text-[#0F7B4B]" />}
                className="flex-1 font-semibold"
              >
                Check In Reservation
              </Button>
            </div>
          ) : isMaintenance ? (
            <div className="flex justify-end gap-2 w-full">
              {isAdmin && (
                <Button
                  variant="primary"
                  onClick={() => {
                    setTableStatus(table.id, 'available');
                    success(`${table.name} marked available.`, 'Table Restored');
                    onClose();
                  }}
                >
                  Mark Available
                </Button>
              )}
              <Button variant="secondary" onClick={onClose}>
                Close
              </Button>
            </div>
          ) : (
            <div className="flex flex-col-reverse sm:flex-row gap-2 w-full">
              {isAdmin && (
                <Button
                  variant="secondary"
                  onClick={() => {
                    setTableStatus(table.id, 'maintenance');
                    success(`${table.name} set to maintenance.`, 'Maintenance Mode');
                    onClose();
                  }}
                  icon={<Wrench className="w-4 h-4" />}
                >
                  Maintenance
                </Button>
              )}
              <Button
                variant="gold"
                onClick={() => {
                  onClose();
                  onBookNow(table);
                }}
                icon={<CalendarPlus className="w-4 h-4" />}
                className="flex-1 font-bold"
              >
                Book Now
              </Button>
            </div>
          )
        }
      >
        <div className="space-y-4">
          <div className="rounded-[12px] overflow-hidden border border-[#E2F0F9] h-[185px]">
            <BilliardTable3D type={table.type} status={visualStatus} shortCode={table.shortCode} />
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 flex-wrap">
              <Badge
                variant={
                  visualStatus === 'available'
                    ? 'emerald'
                    : visualStatus === 'occupied'
                    ? 'rose'
                    : visualStatus === 'paused'
                    ? 'amber'
                    : visualStatus === 'reserved'
                    ? 'blue'
                    : 'slate'
                }
                dot
              >
                {visualStatus === 'available'
                  ? 'Available'
                  : visualStatus === 'occupied'
                  ? 'Occupied'
                  : visualStatus === 'paused'
                  ? 'Paused'
                  : visualStatus === 'reserved'
                  ? 'Reserved'
                  : 'Maintenance'}
              </Badge>
              <span className="text-[11px] px-2 py-0.5 rounded-[6px] bg-[#EAF5FC] border border-[#E2F0F9] text-[#567C8E]">
                {getTableAreaLabel(getTableArea(table))}
              </span>
              <span className="text-[11px] px-2 py-0.5 rounded-[6px] bg-[#EAF5FC] border border-[#E2F0F9] text-[#567C8E]">
                {table.shortCode}
              </span>
            </div>
            <span className="text-[14px] font-bold text-[#10243A] tabular-nums">
              {formatINR(table.ratePerHour)}/hr
            </span>
          </div>

          {isOccupied && liveSession ? (
            <div className="space-y-3">
              <div className="rounded-[12px] bg-[#EAF5FC] border border-[#E2F0F9] p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-[#567C8E] font-semibold">Customer</div>
                    <div className="text-[15px] font-semibold text-[#10243A] mt-0.5">{liveSession.primaryCustomerName}</div>
                    {liveSession.primaryCustomerPhone && (
                      <div className="text-[12px] text-[#567C8E] tabular-nums">{liveSession.primaryCustomerPhone}</div>
                    )}
                  </div>
                  <div className="text-right">
                    <div className="text-[10px] uppercase tracking-wider text-[#567C8E] font-semibold">Current Bill</div>
                    <div className="text-[20px] font-bold text-[#0F7B4B] tabular-nums">
                      {formatINR(
                        metrics.tableCharge + metrics.extraFee + cafeTotal,
                        (liveSession.billingMode ?? (isExactSecondsBranch(activeBranchId) ? 'exact_seconds' : 'per_minute')) === 'exact_seconds'
                      )}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-3 border-t border-[#E2F0F9] text-[12px]">
                  <div>
                    <div className="text-[#567C8E]">Started</div>
                    <div className="text-[#10243A] font-medium mt-0.5 tabular-nums">{formatTimeOnly(liveSession.startTime)}</div>
                  </div>
                  <div>
                    <div className="text-[#567C8E] flex items-center gap-1">
                      <Clock className="w-3 h-3 text-[#1769AA]" /> Timer
                    </div>
                    <div className={`font-semibold mt-0.5 tabular-nums ${metrics.otMinutes > 0 ? 'text-[#1769AA]' : 'text-[#10243A]'}`}>
                      {formatDurationHMS(metrics.elapsed)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#567C8E] flex items-center gap-1">
                      <Users className="w-3 h-3 text-[#1769AA]" /> Players
                    </div>
                    <div className="text-[#10243A] font-medium mt-0.5 tabular-nums">
                      {liveSession.playersCount}
                      {metrics.extraFee > 0 ? ` (+₹${metrics.extraFee})` : ''}
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <button
                  type="button"
                  onClick={() => (isPaused ? resumeSession(table.id) : pauseSession(table.id))}
                  className="min-h-[38px] rounded-[8px] border border-[#D4E5F0] bg-[#EAF5FC] hover:bg-[#E2F0F9] text-[#10243A] text-[12px] font-medium flex items-center justify-center gap-1.5"
                >
                  {isPaused ? <Play className="w-3.5 h-3.5 text-[#0F7B4B]" /> : <Pause className="w-3.5 h-3.5 text-[#9A6311]" />}
                  {isPaused ? 'Resume' : 'Pause'}
                </button>
                <button
                  type="button"
                  onClick={() => handleExtend(30)}
                  className="min-h-[38px] rounded-[8px] border border-[#D4E5F0] bg-[#EAF5FC] hover:bg-[#E2F0F9] text-[#10243A] text-[12px] font-medium flex items-center justify-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5 text-[#1769AA]" /> +30m
                </button>
                <button
                  type="button"
                  onClick={() => handleExtend(60)}
                  className="min-h-[38px] rounded-[8px] border border-[#D4E5F0] bg-[#EAF5FC] hover:bg-[#E2F0F9] text-[#10243A] text-[12px] font-medium flex items-center justify-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5 text-[#1769AA]" /> +1h
                </button>
                <button
                  type="button"
                  onClick={() => setIsCafeOpen(true)}
                  className="min-h-[38px] rounded-[8px] border border-[#D4E5F0] bg-[#EAF5FC] hover:bg-[#E2F0F9] text-[#10243A] text-[12px] font-medium flex items-center justify-center gap-1.5"
                >
                  <Utensils className="w-3.5 h-3.5 text-[#0F7B4B]" />
                  Café{cafeCount > 0 ? ` (${cafeCount})` : ''}
                </button>
              </div>
            </div>
          ) : upcomingBooking ? (
            <div className="rounded-[12px] bg-[#2685B5]/12 border border-[#2685B5]/30 p-3.5 space-y-2 text-[13px]">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-[#2685B5]">Reservation Details</span>
                {upcomingBooking.bookingPin && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded bg-[#EAF5FC]/70 border border-[#2685B5]/35 text-[#10243A] tabular-nums">
                    <KeyRound className="w-3 h-3 text-[#2685B5]" /> PIN {upcomingBooking.bookingPin}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2 text-[12px]">
                <div>
                  <span className="text-[#249C9A]/75 block">Customer</span>
                  <span className="font-semibold text-[#10243A]">{upcomingBooking.customerName}</span>
                </div>
                <div>
                  <span className="text-[#249C9A]/75 block">Time &amp; Duration</span>
                  <span className="font-semibold text-[#10243A] tabular-nums">
                    {upcomingBooking.startTime} · {upcomingBooking.durationMinutes}m
                  </span>
                </div>
                <div>
                  <span className="text-[#249C9A]/75 block">Phone</span>
                  <span className="text-[#10243A] tabular-nums">{upcomingBooking.customerPhone || '—'}</span>
                </div>
                <div>
                  <span className="text-[#249C9A]/75 block">Advance Deposit</span>
                  <span className="text-[#0F7B4B] font-semibold tabular-nums">
                    {upcomingBooking.advanceDeposit > 0 ? formatINR(upcomingBooking.advanceDeposit) : 'Pay at desk'}
                  </span>
                </div>
              </div>
            </div>
          ) : isMaintenance ? (
            <div className="rounded-[10px] bg-[#718096]/15 border border-[#718096]/30 p-3.5 text-[13px] text-[#D4E5F0]">
              <div className="font-semibold text-[#10243A]">Under Maintenance</div>
              <p className="text-[12px] text-[#567C8E] mt-1">
                This table is temporarily unavailable for walk-ins while cloth, rails, or lighting are serviced.
              </p>
            </div>
          ) : (
            <div className="rounded-[10px] bg-[#1769AA]/15 border border-[#16A765]/25 p-3.5 flex items-center justify-between gap-2 text-[12px]">
              <div className="text-[#567C8E]">
                <div className="font-semibold text-[#0F7B4B]">Available Now</div>
                <div>Cloth: {table.clothColor}</div>
              </div>
              <div className="text-right tabular-nums">
                <div className="font-semibold text-[#10243A]">{formatINR(table.ratePerHour)}/hr</div>
                <div className="text-[#567C8E]">₹{(table.ratePerMinute ?? table.ratePerHour / 60).toFixed(2)}/min</div>
              </div>
            </div>
          )}
        </div>
      </Modal>

      {liveSession && (
        <TableCafeItemsModal
          table={table}
          session={liveSession}
          isOpen={isCafeOpen}
          onClose={() => setIsCafeOpen(false)}
        />
      )}
    </>
  );
};
