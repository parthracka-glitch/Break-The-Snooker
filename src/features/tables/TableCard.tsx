import React, { useMemo, useState } from 'react';
import { Table, TableSession } from '../../types/table.types';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { BilliardTable3D, TableVisualStatus } from '../../components/tables/BilliardTable3D';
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
  Trash2,
  Clock,
  CalendarPlus,
  Plus,
  Wrench,
  Snowflake,
  Wind,
  User,
  Eye,
  CalendarClock,
} from 'lucide-react';
import { TableCafeItemsModal } from './TableCafeItemsModal';
import { AdminDeleteConfirmModal } from '../../components/ui/AdminDeleteConfirmModal';

interface TableCardProps {
  table: Table;
  onStartSession: (table: Table) => void;
  onTransfer: (table: Table) => void;
  onAddCafeOrder?: (table: Table) => void;
  onSettleBill: (table: Table, autoPausedForPreview?: boolean) => void;
  onCardClick?: (table: Table) => void;
  compact?: boolean;
}

export const TableCard: React.FC<TableCardProps> = ({
  table,
  onStartSession,
  onTransfer,
  onSettleBill,
  onCardClick,
  compact = false,
}) => {
  const {
    activeSessionsMap,
    pauseSession,
    resumeSession,
    extendSession,
    setTableStatus,
    tickCounter,
    sessions,
    bookings,
    softDeleteSession,
  } = useTables();
  const { orders } = useCafe();
  const { currentUser, isAdmin, activeBranchId } = useAuth();
  const { success } = useToast();

  const [isDeletingSession, setIsDeletingSession] = useState(false);
  const [isCafeModalOpen, setIsCafeModalOpen] = useState(false);
  const [showExtendMenu, setShowExtendMenu] = useState(false);

  let session: TableSession | undefined = activeSessionsMap[table.id];
  if (!session && (table.status === 'occupied' || table.status === 'paused')) {
    session = sessions.find((s) => s.tableId === table.id && s.status !== 'completed');
  }

  const todayStr = getLocalDateString();
  const upcomingBooking = bookings.find(
    (b) =>
      b.tableId === table.id &&
      (b.status === 'confirmed' || b.status === 'pending_verification') &&
      b.bookingDate === todayStr
  );

  const {
    elapsedSeconds,
    liveCharge,
    extraPlayers,
    extraPlayerFee,
    overtimeMinutes,
    remainingLabel,
  } = useMemo(() => {
    if (!session) {
      return {
        elapsedSeconds: 0,
        liveCharge: 0,
        extraPlayers: 0,
        extraPlayerFee: 0,
        overtimeMinutes: 0,
        remainingLabel: null,
      };
    }
    const secs = calculateElapsedSeconds(session);
    const billingMode = session.billingMode ?? (isExactSecondsBranch(activeBranchId) ? 'exact_seconds' : 'per_minute');
    const { billedMinutes, amount } = calculateSessionCharge(
      secs,
      session.ratePerHour ?? table.ratePerHour,
      billingMode === 'exact_seconds' ? 0 : table.minMinutes,
      session.ratePerMinute,
      billingMode
    );
    const { extraPlayers: ep, extraPlayerFee: epFee } = calculateExtraPlayerCharge(session.playersCount);
    const { overtimeMinutes: otMins } = calculateOvertimeBreakdown(
      billedMinutes,
      session.plannedDurationMinutes,
      session.ratePerHour ?? table.ratePerHour,
      session.ratePerMinute,
      billingMode
    );

    let rem: string | null = null;
    if (session.plannedDurationMinutes && session.plannedDurationMinutes > 0) {
      const plannedSecs = session.plannedDurationMinutes * 60;
      const remSecs = Math.max(0, plannedSecs - secs);
      rem = remSecs > 0 ? `${Math.ceil(remSecs / 60)}m left` : `+${otMins}m OT`;
    }

    return {
      elapsedSeconds: secs,
      liveCharge: amount,
      extraPlayers: ep,
      extraPlayerFee: epFee,
      overtimeMinutes: otMins,
      remainingLabel: rem,
    };
  }, [session, tickCounter, table.minMinutes, table.ratePerHour, activeBranchId]);

  const linkedCafeOrders = orders.filter(
    (o) =>
      !o.isBilled &&
      !o.isDeleted &&
      o.status !== 'cancelled' &&
      Boolean(session?.linkedCafeOrderIds?.includes(o.id))
  );
  const cafeTotal = linkedCafeOrders.reduce((sum, o) => sum + o.subtotal, 0);
  const cafeCount = linkedCafeOrders.reduce(
    (sum, o) => sum + o.items.reduce((s, i) => s + i.quantity, 0),
    0
  );

  const isOccupied = Boolean(session);
  const isPaused = session?.status === 'paused';
  const isMaintenance = table.status === 'maintenance';
  const area = getTableArea(table);
  const totalRunning = liveCharge + extraPlayerFee + cafeTotal;
  const perMinDisplay = (table.ratePerMinute ?? table.ratePerHour / 60).toFixed(2);

  const visualStatus: TableVisualStatus = isOccupied
    ? isPaused
      ? 'paused'
      : 'occupied'
    : isMaintenance
    ? 'maintenance'
    : upcomingBooking
    ? 'reserved'
    : 'available';

  const statusBadge =
    visualStatus === 'occupied' ? (
      <Badge variant="rose" size="sm" dot>Occupied</Badge>
    ) : visualStatus === 'paused' ? (
      <Badge variant="amber" size="sm" dot>Paused</Badge>
    ) : visualStatus === 'maintenance' ? (
      <Badge variant="slate" size="sm" dot>Maintenance</Badge>
    ) : visualStatus === 'reserved' ? (
      <Badge variant="blue" size="sm" dot>Reserved</Badge>
    ) : (
      <Badge variant="emerald" size="sm" dot>Available</Badge>
    );

  const borderAccent =
    visualStatus === 'occupied'
      ? 'border-[#EF4444]/40 hover:border-[#EF4444]/65'
      : visualStatus === 'paused'
      ? 'border-[#F59E0B]/40 hover:border-[#F59E0B]/65'
      : visualStatus === 'reserved'
      ? 'border-[#3B82F6]/40 hover:border-[#3B82F6]/65'
      : visualStatus === 'maintenance'
      ? 'border-[#26302C] hover:border-[#4B5563]'
      : 'border-[#26302C] hover:border-[#22C55E]/45';

  const handleExtend = (mins: number) => {
    if (extendSession(table.id, mins)) {
      success(`Extended ${table.name} by ${mins} min.`, 'Session Extended');
      setShowExtendMenu(false);
    }
  };

  return (
    <article
      className={`group h-full bg-[#161B19] border rounded-[14px] overflow-hidden flex flex-col sm:flex-row transition-all duration-200 shadow-brk-card ${borderAccent} ${
        onCardClick ? 'hover:bg-[#191F1D]' : ''
      }`}
    >
      {/* Left: Crisp Full Unclipped 3D Billiard Table Visual (click opens details) */}
      <button
        type="button"
        onClick={onCardClick ? () => onCardClick(table) : undefined}
        aria-label={`Inspect ${table.name} (${visualStatus})`}
        className={`relative w-full sm:w-[46%] lg:w-[45%] h-[156px] sm:h-auto sm:min-h-[188px] shrink-0 border-b sm:border-b-0 sm:border-r border-[#232B28] text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#E07A2F] ${
          onCardClick ? 'cursor-pointer' : 'cursor-default'
        }`}
      >
        <BilliardTable3D
          type={table.type}
          status={visualStatus}
          shortCode={table.shortCode}
        />
      </button>

      {/* Right: Compact, Uniform Table Metadata, State & Actions */}
      <div className="flex-1 min-w-0 p-3.5 flex flex-col justify-between gap-2.5">
        {/* Row 1: Name, Game Type, AC/Non-AC & Status (click opens details) */}
        <div
          className={`space-y-1.5 ${onCardClick ? 'cursor-pointer' : ''}`}
          onClick={onCardClick ? () => onCardClick(table) : undefined}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h3 className="text-[14px] font-semibold text-[#F1F5F3] truncate leading-tight">
                  {table.name}
                </h3>
              </div>
              <div className="flex items-center gap-1.5 mt-1 flex-wrap text-[11px] text-[#819189]">
                <span className="font-medium text-[#9AA8A1]">
                  {table.type === 'snooker' ? 'Snooker' : 'Pool'}
                </span>
                <span>·</span>
                <span className="inline-flex items-center gap-1 px-1.5 py-[1px] rounded-[4px] bg-[#1D2421] border border-[#26302C] text-[#CBD5E1] text-[10px] font-semibold">
                  {area === 'ac' ? (
                    <Snowflake className="w-2.5 h-2.5 text-[#60A5FA]" aria-hidden="true" />
                  ) : (
                    <Wind className="w-2.5 h-2.5 text-[#9AA8A1]" aria-hidden="true" />
                  )}
                  {getTableAreaLabel(area).replace(' Area', '')}
                </span>
              </div>
            </div>
            <div className="shrink-0">{statusBadge}</div>
          </div>

          {/* Row 2: State-specific middle body (fixed min-height for uniform alignment) */}
          <div className="min-h-[62px] flex flex-col justify-center">
            {isOccupied && session ? (
              <div className="bg-[#1D2421] border border-[#26302C] rounded-[9px] px-2.5 py-2 space-y-1 text-[11px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#F1F5F3] truncate inline-flex items-center gap-1 min-w-0">
                    <User className="w-3 h-3 text-[#E07A2F] shrink-0" aria-hidden="true" />
                    <span className="truncate">{session.primaryCustomerName}</span>
                    {extraPlayers > 0 && (
                      <span className="text-[10px] px-1 rounded bg-[#E07A2F]/20 text-[#F29D5C] shrink-0">
                        {session.playersCount}P
                      </span>
                    )}
                  </span>
                  <span className="font-bold text-[13px] text-[#4ADE80] tabular-nums shrink-0">
                    {formatINR(
                      totalRunning,
                      (session.billingMode ?? (isExactSecondsBranch(activeBranchId) ? 'exact_seconds' : 'per_minute')) === 'exact_seconds'
                    )}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 text-[#9AA8A1]">
                  <span className="inline-flex items-center gap-1 tabular-nums font-semibold text-[#F1F5F3]">
                    <Clock className="w-3 h-3 text-[#E07A2F]" aria-hidden="true" />
                    {formatDurationHMS(elapsedSeconds)}
                  </span>
                  <span
                    className={`tabular-nums truncate ${
                      overtimeMinutes > 0 ? 'text-[#F29D5C] font-semibold' : 'text-[#819189]'
                    }`}
                  >
                    {remainingLabel || `Started ${formatTimeOnly(session.startTime)}`}
                    {cafeTotal > 0 ? ` · +₹${cafeTotal} café` : ''}
                  </span>
                </div>
              </div>
            ) : visualStatus === 'reserved' && upcomingBooking ? (
              <div className="bg-[#3B82F6]/12 border border-[#3B82F6]/30 rounded-[9px] px-2.5 py-2 space-y-0.5 text-[11px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#F1F5F3] truncate inline-flex items-center gap-1">
                    <CalendarClock className="w-3 h-3 text-[#60A5FA] shrink-0" aria-hidden="true" />
                    <span className="truncate">{upcomingBooking.customerName}</span>
                  </span>
                  <span className="font-semibold text-[#93C5FD] tabular-nums shrink-0">
                    {upcomingBooking.startTime}
                  </span>
                </div>
                <div className="text-[#93C5FD]/85 flex items-center justify-between">
                  <span>{upcomingBooking.durationMinutes} min booking</span>
                  <span className="tabular-nums">{formatINR(table.ratePerHour)}/hr</span>
                </div>
              </div>
            ) : isMaintenance ? (
              <div className="bg-[#6B7280]/12 border border-[#6B7280]/28 rounded-[9px] px-2.5 py-2 flex items-center justify-between gap-2 text-[11px] text-[#D1D5DB]">
                <span className="inline-flex items-center gap-1.5 min-w-0">
                  <Wrench className="w-3.5 h-3.5 text-[#9CA3AF] shrink-0" aria-hidden="true" />
                  <span className="truncate">Offline · Maintenance</span>
                </span>
                <span className="text-[#9CA3AF] tabular-nums shrink-0">{formatINR(table.ratePerHour)}/hr</span>
              </div>
            ) : (
              <div className="bg-[#121615] border border-[#232B28] rounded-[9px] px-2.5 py-2 flex items-center justify-between gap-2 text-[11px]">
                <div>
                  <div className="text-[#4ADE80] font-semibold leading-tight">Ready for play</div>
                  <div className="text-[#819189] tabular-nums mt-0.5">
                    ₹{perMinDisplay}/min · Up to 4P
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-[14px] font-bold text-[#F1F5F3] tabular-nums leading-tight">
                    {formatINR(table.ratePerHour)}
                    <span className="text-[10px] font-medium text-[#819189]">/hr</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Row 3: Action Controls (Consistent bottom edge!) */}
        <div className="space-y-1.5 pt-0.5">
          {/* Secondary quick toolbar shown only in full Table Management mode when occupied */}
          {!compact && isOccupied && session && (
            <>
              <div className="grid grid-cols-4 gap-1">
                <button
                  type="button"
                  onClick={() => (isPaused ? resumeSession(table.id) : pauseSession(table.id))}
                  className="h-[30px] rounded-[7px] border border-[#2C3732] bg-[#1D2421] hover:bg-[#252E2A] text-[#F1F5F3] text-[10px] font-medium flex items-center justify-center gap-1"
                >
                  {isPaused ? <Play className="w-3 h-3 text-[#4ADE80]" /> : <Pause className="w-3 h-3 text-[#FBBF24]" />}
                  <span>{isPaused ? 'Resume' : 'Pause'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowExtendMenu((v) => !v)}
                  className="h-[30px] rounded-[7px] border border-[#2C3732] bg-[#1D2421] hover:bg-[#252E2A] text-[#F1F5F3] text-[10px] font-medium flex items-center justify-center gap-0.5"
                >
                  <Plus className="w-3 h-3 text-[#E07A2F]" />
                  <span>Extend</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsCafeModalOpen(true)}
                  className="h-[30px] rounded-[7px] border border-[#2C3732] bg-[#1D2421] hover:bg-[#252E2A] text-[#F1F5F3] text-[10px] font-medium flex items-center justify-center gap-1"
                >
                  <Utensils className="w-3 h-3 text-[#4ADE80]" />
                  <span>{cafeCount > 0 ? cafeCount : 'Café'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onTransfer(table)}
                  className="h-[30px] rounded-[7px] border border-[#2C3732] bg-[#1D2421] hover:bg-[#252E2A] text-[#F1F5F3] text-[10px] font-medium flex items-center justify-center gap-1"
                >
                  <ArrowRightLeft className="w-3 h-3 text-[#9AA8A1]" />
                  <span>Move</span>
                </button>
              </div>
              {showExtendMenu && (
                <div className="px-2 py-1.5 rounded-[7px] bg-[#121615] border border-[#2C3732] flex items-center justify-between gap-1">
                  <span className="text-[10px] text-[#9AA8A1]">Extend:</span>
                  <div className="flex gap-1">
                    {[30, 60, 90].map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => handleExtend(m)}
                        className="px-2 py-0.5 rounded-[5px] bg-[#155D43] hover:bg-[#1B7354] text-[#F1F5F3] text-[10px] font-semibold tabular-nums"
                      >
                        +{m}m
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}

          {/* Primary Action Bar per state */}
          {isOccupied && session ? (
            <div className="flex items-center gap-1.5">
              <Button
                variant="secondary"
                size="sm"
                className="flex-1 h-[36px] min-h-[36px] text-[12px] px-2.5"
                icon={<Eye className="w-3.5 h-3.5" />}
                onClick={() => onCardClick?.(table)}
              >
                View Session
              </Button>
              <Button
                variant="gold"
                size="sm"
                className="flex-1 h-[36px] min-h-[36px] text-[12px] px-2.5 font-bold"
                icon={<Receipt className="w-3.5 h-3.5" />}
                onClick={() => onSettleBill(table)}
              >
                End Session
              </Button>
              {!compact && isAdmin && (
                <button
                  type="button"
                  onClick={() => setIsDeletingSession(true)}
                  className="w-[36px] h-[36px] rounded-[8px] border border-[#2C3732] bg-[#1D2421] hover:bg-[#EF4444]/15 text-[#819189] hover:text-[#FCA5A5] flex items-center justify-center shrink-0 transition-colors"
                  title="Void Session"
                  aria-label="Void session"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ) : visualStatus === 'reserved' ? (
            <div className="flex items-center gap-1.5">
              <Button
                variant="secondary"
                size="sm"
                className="flex-1 h-[36px] min-h-[36px] text-[12px] border-[#3B82F6]/35 text-[#93C5FD] hover:bg-[#3B82F6]/15"
                icon={<CalendarClock className="w-3.5 h-3.5" />}
                onClick={() => onCardClick?.(table)}
              >
                View Booking
              </Button>
            </div>
          ) : isMaintenance ? (
            <div className="flex items-center gap-1.5">
              {isAdmin ? (
                <Button
                  variant="secondary"
                  size="sm"
                  className="flex-1 h-[36px] min-h-[36px] text-[12px]"
                  onClick={() => {
                    setTableStatus(table.id, 'available');
                    success(`${table.name} restored to service.`, 'Available');
                  }}
                >
                  Mark Available
                </Button>
              ) : (
                <Button
                  variant="secondary"
                  size="sm"
                  className="flex-1 h-[36px] min-h-[36px] text-[12px]"
                  onClick={() => onCardClick?.(table)}
                >
                  View Details
                </Button>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-1.5">
              <Button
                variant="primary"
                size="sm"
                onClick={() => onStartSession(table)}
                icon={<CalendarPlus className="w-3.5 h-3.5 text-[#F29D5C]" />}
                className="flex-1 h-[36px] min-h-[36px] text-[12px] font-semibold"
              >
                Book Now
              </Button>
              {!compact && isAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    setTableStatus(table.id, 'maintenance');
                    success(`${table.name} marked under maintenance.`, 'Maintenance Mode');
                  }}
                  title="Set Maintenance"
                  aria-label="Set table maintenance"
                  className="w-[36px] h-[36px] rounded-[8px] border border-[#2C3732] bg-[#1D2421] hover:bg-[#252E2A] text-[#819189] hover:text-[#F1F5F3] flex items-center justify-center shrink-0 transition-colors"
                >
                  <Wrench className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {session && (
        <TableCafeItemsModal
          table={table}
          session={session}
          isOpen={isCafeModalOpen}
          onClose={() => setIsCafeModalOpen(false)}
        />
      )}

      {session && (
        <AdminDeleteConfirmModal
          isOpen={isDeletingSession}
          onClose={() => setIsDeletingSession(false)}
          title="Void Active Table Session"
          entityType="session"
          itemDetails={`${table.name} (${session.primaryCustomerName})`}
          onConfirm={async (reason, adminPin) =>
            softDeleteSession(session!.id, reason, adminPin, currentUser?.name || 'Admin')
          }
        />
      )}
    </article>
  );
};
