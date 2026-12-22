/* Brex Design System – High Contrast, Geometric Inter, Deep Green & Subtle Orange, Solid Surfaces */

import React, { useState, useMemo, useEffect } from 'react';
import { useTables } from '../../context/TableContext';
import { useBilling } from '../../context/BillingContext';
import { useAuth } from '../../context/AuthContext';
import { Table, TableClothWearLevel } from '../../types/table.types';
import { calculateElapsedSeconds } from '../../utils/timer';
import { getLocalDateString, formatTimeOnly } from '../../utils/formatters';
import {
  loadIroningLogs,
  saveIroningLog,
  deleteIroningLog,
  StoredIroningRecord,
} from '../../utils/storage';
import {
  Flame,
  CheckCircle2,
  Clock,
  Calendar,
  Sparkles,
  Printer,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  Zap,
  Info,
} from 'lucide-react';

interface ProcessedTableUsage {
  table: Table;
  usedMinutes: number;
  usedHoursDecimal: number;
  usedHoursFormatted: string;
  bookedMinutes: number;
  bookedHoursDecimal: number;
  bookedHoursFormatted: string;
  sessionCount: number;
  bookingCount: number;
  isCurrentlyPlaying: boolean;
  currentSessionMinutes: number;
  wearLevel: TableClothWearLevel;
  ironingRecord?: StoredIroningRecord;
  sessionsList: {
    id: string;
    customerName: string;
    startTime: string;
    endTime?: string;
    minutes: number;
    status: string;
    isLive: boolean;
  }[];
}

export const AdminTableUsageTracker: React.FC = () => {
  const { tables, sessions, bookings, activeSessionsMap, tickCounter } = useTables();
  const { bills } = useBilling();
  const { currentUser, isAdmin } = useAuth();

  const todayStr = useMemo(() => getLocalDateString(), []);
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const [tableFilter, setTableFilter] = useState<'all' | 'pool' | 'snooker'>('all');
  const [ironingLogs, setIroningLogs] = useState<Record<string, StoredIroningRecord>>(() =>
    loadIroningLogs()
  );
  const [expandedTableId, setExpandedTableId] = useState<string | null>(null);

  // Sync ironing logs from storage on mount
  useEffect(() => {
    setIroningLogs(loadIroningLogs());
  }, [selectedDate]);

  const isToday = selectedDate === todayStr;

  // Calculate usage data for each of the 6 tables for selectedDate
  const tablesUsageData: ProcessedTableUsage[] = useMemo(() => {
    return tables.map((table) => {
      let totalUsedMinutes = 0;
      let sessionCount = 0;
      const sessionsList: ProcessedTableUsage['sessionsList'] = [];

      // 1. Check all live & completed sessions
      sessions.forEach((s) => {
        if (s.isDeleted) return;
        if (s.tableId !== table.id && s.tableName?.toLowerCase() !== table.name.toLowerCase()) return;

        const sessionStartDate = getLocalDateString(s.startTime);
        const sessionEndDate = s.endTime ? getLocalDateString(s.endTime) : '';

        // Matches selected date if started on selectedDate or ended on selectedDate
        const isMatch = sessionStartDate === selectedDate || sessionEndDate === selectedDate;

        if (isMatch) {
          const isLive = s.status === 'active' || s.status === 'paused';
          // If viewing today and session is live, calculate live duration
          let durationMinutes = 0;
          if (isLive && isToday) {
            const elapsedSecs = calculateElapsedSeconds(s);
            durationMinutes = Math.max(1, Math.round(elapsedSecs / 60));
          } else {
            const elapsedSecs = calculateElapsedSeconds(s);
            durationMinutes = Math.max(1, Math.round(elapsedSecs / 60));
          }

          totalUsedMinutes += durationMinutes;
          sessionCount += 1;

          sessionsList.push({
            id: s.id,
            customerName: s.primaryCustomerName || 'Walk-in Guest',
            startTime: s.startTime,
            endTime: s.endTime,
            minutes: durationMinutes,
            status: s.status,
            isLive,
          });
        }
      });

      // 2. Check manual notebook bills (to ensure manual games count towards cloth wear)
      bills.forEach((b) => {
        if (b.isDeleted || b.status === 'voided' || !b.isManualEntry) return;
        if (b.tableId !== table.id && b.tableName !== table.name) return;

        const billDate = getLocalDateString(b.createdAt) || getLocalDateString(b.settledAt);
        if (billDate === selectedDate) {
          // If bill was already counted as a session, skip
          if (b.sessionId && sessionsList.some((s) => s.id === b.sessionId)) return;

          // Extract table duration from line items or table charge
          let manualMinutes = 60; // default 1 hour fallback
          const tableItem = b.items?.find((i) => i.type === 'table_time');
          if (tableItem) {
            const match = tableItem.title.match(/(\d+)\s*mins?/i);
            if (match) {
              manualMinutes = parseInt(match[1], 10);
            } else if (table.ratePerHour > 0) {
              manualMinutes = Math.round((tableItem.totalPrice / table.ratePerHour) * 60);
            }
          }

          totalUsedMinutes += manualMinutes;
          sessionCount += 1;
          sessionsList.push({
            id: b.id,
            customerName: b.customerName || 'Manual Entry',
            startTime: b.createdAt,
            endTime: b.settledAt,
            minutes: manualMinutes,
            status: 'completed',
            isLive: false,
          });
        }
      });

      // 3. Check Advance Bookings for this table on this date
      let totalBookedMinutes = 0;
      let bookingCount = 0;
      bookings.forEach((b) => {
        if (b.status === 'cancelled') return;
        if (b.tableId !== table.id && b.tableName !== table.name) return;

        if (b.bookingDate === selectedDate) {
          totalBookedMinutes += b.durationMinutes || 60;
          bookingCount += 1;
        }
      });

      // 4. Live session details if active right now
      const activeSession = isToday ? activeSessionsMap[table.id] : null;
      const isCurrentlyPlaying = Boolean(activeSession && activeSession.status !== 'completed');
      const currentSessionMinutes = isCurrentlyPlaying
        ? Math.round(calculateElapsedSeconds(activeSession!) / 60)
        : 0;

      // 5. Wear Level Assessment
      // Heavy Wear: >= 4.5 hours (270 mins) -> High friction, nap flattened -> Mandatory Hot Iron
      // Moderate Wear: 2.0 to 4.5 hours (120 to 269 mins) -> Standard Press Recommended
      // Light Wear: 1 to 119 mins -> Quick Brush
      // Idle: 0 mins -> No Ironing
      let wearLevel: TableClothWearLevel = 'idle';
      if (totalUsedMinutes >= 270) {
        wearLevel = 'heavy';
      } else if (totalUsedMinutes >= 120) {
        wearLevel = 'moderate';
      } else if (totalUsedMinutes > 0) {
        wearLevel = 'light';
      }

      // Format hours
      const usedHrs = Math.floor(totalUsedMinutes / 60);
      const usedMinsRemainder = totalUsedMinutes % 60;
      const usedHoursFormatted =
        usedHrs > 0 ? `${usedHrs}h ${usedMinsRemainder}m` : `${usedMinsRemainder}m`;
      const usedHoursDecimal = Number((totalUsedMinutes / 60).toFixed(1));

      const bookedHrs = Math.floor(totalBookedMinutes / 60);
      const bookedMinsRemainder = totalBookedMinutes % 60;
      const bookedHoursFormatted =
        bookedHrs > 0 ? `${bookedHrs}h ${bookedMinsRemainder}m` : `${bookedMinsRemainder}m`;
      const bookedHoursDecimal = Number((totalBookedMinutes / 60).toFixed(1));

      // 6. Ironing record from logs
      const logKey = `${selectedDate}_${table.id}`;
      const ironingRecord = ironingLogs[logKey];

      return {
        table,
        usedMinutes: totalUsedMinutes,
        usedHoursDecimal,
        usedHoursFormatted,
        bookedMinutes: totalBookedMinutes,
        bookedHoursDecimal,
        bookedHoursFormatted,
        sessionCount,
        bookingCount,
        isCurrentlyPlaying,
        currentSessionMinutes,
        wearLevel,
        ironingRecord,
        sessionsList,
      };
    });
    // tickCounter drives real-time re-computation when live games are running
  }, [tables, sessions, bills, bookings, activeSessionsMap, selectedDate, todayStr, isToday, ironingLogs, tickCounter]);

  // Filtered tables based on Pool vs Snooker switcher
  const filteredData = useMemo(() => {
    if (tableFilter === 'all') return tablesUsageData;
    return tablesUsageData.filter((d) => d.table.type === tableFilter);
  }, [tablesUsageData, tableFilter]);

  // Aggregate Arena Totals
  const totalArenaUsedMinutes = useMemo(
    () => tablesUsageData.reduce((sum, d) => sum + d.usedMinutes, 0),
    [tablesUsageData]
  );
  const totalArenaUsedHours = Number((totalArenaUsedMinutes / 60).toFixed(1));

  const totalArenaBookedMinutes = useMemo(
    () => tablesUsageData.reduce((sum, d) => sum + d.bookedMinutes, 0),
    [tablesUsageData]
  );
  const totalArenaBookedHours = Number((totalArenaBookedMinutes / 60).toFixed(1));

  const tablesNeedingIroning = useMemo(
    () => tablesUsageData.filter((d) => d.wearLevel === 'heavy' || d.wearLevel === 'moderate'),
    [tablesUsageData]
  );

  const ironedTablesCount = useMemo(
    () => tablesUsageData.filter((d) => Boolean(d.ironingRecord)).length,
    [tablesUsageData]
  );

  // Toggle Table Ironed status
  const handleToggleIroned = (table: Table) => {
    const logKey = `${selectedDate}_${table.id}`;
    const existing = ironingLogs[logKey];

    if (existing) {
      deleteIroningLog(selectedDate, table.id);
      setIroningLogs((prev) => {
        const next = { ...prev };
        delete next[logKey];
        return next;
      });
    } else {
      const newRecord: StoredIroningRecord = {
        tableId: table.id,
        tableName: table.name,
        date: selectedDate,
        ironedAt: new Date().toISOString(),
        ironedBy: currentUser?.name || 'Administrator',
      };
      saveIroningLog(newRecord);
      setIroningLogs((prev) => ({
        ...prev,
        [logKey]: newRecord,
      }));
    }
  };

  const handlePrintDailySheet = () => {
    window.print();
  };

  // Staff Security Guard: Never render for non-admin accounts
  if (!isAdmin) {
    return null;
  }

  return (
    <div
      id="admin-table-ironing-tracker"
      className="bg-[#161B19] border border-[#26302C] rounded-[8px] p-4 sm:p-6 shadow-[0px_2px_8px_rgba(0,0,0,0.08)] space-y-6"
    >
      {/* Executive Cloth Care Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-[#26302C]">
        <div>
          <h3 className="text-[16px] sm:text-[18px] font-medium text-[#F1F5F3]">
            Daily Table Usage & Ironing Tracker
          </h3>
          <p className="text-[13px] text-[#9AA8A1] mt-0.5">
            Monitor play hours per table to schedule daily cloth ironing and bed maintenance.
          </p>
        </div>

        {/* Controls: Date Picker + Quick Day Switchers + Print */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Quick Day Switchers */}
          <div className="inline-flex gap-2 p-1 bg-[#1D2421] border border-[#26302C] rounded-[8px] text-[12px]">
            <button
              type="button"
              onClick={() => setSelectedDate(todayStr)}
              className={`min-h-[44px] px-3 py-1.5 rounded-[6px] transition-colors flex items-center gap-1.5 ${
                selectedDate === todayStr
                  ? 'bg-[#161B19] text-[#4ADE80] font-medium'
                  : 'text-[#9AA8A1] hover:text-[#F1F5F3]'
              }`}
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => {
                const y = new Date();
                y.setDate(y.getDate() - 1);
                setSelectedDate(getLocalDateString(y));
              }}
              className={`min-h-[44px] px-3 py-1.5 rounded-[6px] transition-colors ${
                selectedDate !== todayStr &&
                selectedDate ===
                  getLocalDateString(new Date(Date.now() - 86400000))
                  ? 'bg-[#161B19] text-[#4ADE80] font-medium'
                  : 'text-[#9AA8A1] hover:text-[#F1F5F3]'
              }`}
            >
              Yesterday
            </button>
          </div>

          {/* Native Date Picker */}
          <div className="flex items-center gap-1.5 bg-[#161B19] border border-[#26302C] rounded-[8px] px-3 min-h-[44px] text-[13px]">
            <Calendar className="w-3.5 h-3.5 text-[#4ADE80]" aria-hidden="true" />
            <input
              id="usage-tracker-date"
              type="date"
              value={selectedDate}
              aria-label="Select usage tracking date"
              onChange={(e) => {
                if (e.target.value) setSelectedDate(e.target.value);
              }}
              className="bg-transparent text-[16px] md:text-[13px] text-[#F1F5F3] font-mono tabular-nums font-normal outline-none cursor-pointer"
            />
          </div>

          {/* Print Maintenance Sheet */}
          <button
            type="button"
            onClick={handlePrintDailySheet}
            className="min-h-[44px] px-3.5 rounded-[6px] bg-[#161B19] hover:bg-[#1D2421] text-[#F1F5F3] border border-[#26302C] text-[12px] font-medium transition-colors flex items-center gap-1.5 shrink-0"
            title="Print A4 Daily Ironing & Maintenance Checklist"
          >
            <Printer className="w-3.5 h-3.5 text-[#9AA8A1]" aria-hidden="true" />
            <span>Print</span>
          </button>
        </div>
      </div>

      {/* Aggregate KPI Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
        {/* Total Play Hours */}
        <div className="bg-[#1D2421] border border-[#26302C] rounded-[8px] p-3.5 sm:p-4 shadow-sm">
          <div className="text-[12px] font-semibold text-[#9AA8A1] uppercase tracking-wider flex items-center gap-1.5 mb-1">
            <Clock className="w-3.5 h-3.5 text-[#4ADE80]" aria-hidden="true" /> Total Play Hours
          </div>
          <div className="text-xl sm:text-2xl font-mono tabular-nums font-bold text-[#F1F5F3]">
            {totalArenaUsedHours} <span className="text-xs font-normal text-[#9AA8A1]">hrs</span>
          </div>
          <div className="text-[12px] text-[#9AA8A1] mt-1">
            Across all {tables.length} tables on {selectedDate === todayStr ? 'Today' : selectedDate}
          </div>
        </div>

        {/* Total Booked Hours */}
        <div className="bg-[#1D2421] border border-[#26302C] rounded-[8px] p-3.5 sm:p-4 shadow-sm">
          <div className="text-[12px] font-semibold text-[#9AA8A1] uppercase tracking-wider flex items-center gap-1.5 mb-1">
            <Calendar className="w-3.5 h-3.5 text-[#4ADE80]" aria-hidden="true" /> Advance Booked
          </div>
          <div className="text-xl sm:text-2xl font-mono tabular-nums font-bold text-[#4ADE80]">
            {totalArenaBookedHours} <span className="text-xs font-normal text-[#9AA8A1]">hrs</span>
          </div>
          <div className="text-[12px] text-[#9AA8A1] mt-1">
            Scheduled reservations
          </div>
        </div>

        {/* Ironing Advisory Needs */}
        <div className="bg-[#1D2421] border border-[#26302C] rounded-[8px] p-3.5 sm:p-4 shadow-sm">
          <div className="text-[12px] font-semibold text-[#9AA8A1] uppercase tracking-wider flex items-center gap-1.5 mb-1">
            <Flame className="w-3.5 h-3.5 text-[#FCA5A5]" aria-hidden="true" /> Ironing Required
          </div>
          <div className="text-xl sm:text-2xl font-mono tabular-nums font-bold text-[#FCA5A5]">
            {tablesNeedingIroning.length} <span className="text-xs font-normal text-[#9AA8A1]">of {tables.length}</span>
          </div>
          <div className="text-[12px] text-[#4ADE80] font-medium mt-1">
            {tablesNeedingIroning.length === 0
              ? 'All cloths within light threshold'
              : `${tablesNeedingIroning.length} board(s) need pressing`}
          </div>
        </div>

        {/* Ironing Checklist Completion */}
        <div className="bg-[#1D2421] border border-[#26302C] rounded-[8px] p-3.5 sm:p-4 shadow-sm">
          <div className="text-[12px] font-semibold text-[#9AA8A1] uppercase tracking-wider flex items-center gap-1.5 mb-1">
            <CheckCircle2 className="w-3.5 h-3.5 text-[#4ADE80]" aria-hidden="true" /> Daily Ironed
          </div>
          <div className="text-xl sm:text-2xl font-mono tabular-nums font-bold text-[#4ADE80]">
            {ironedTablesCount} / {tables.length}
          </div>
          <div className="text-[12px] text-[#4ADE80] font-medium mt-1">
            {ironedTablesCount === tables.length ? 'All tables ironed today' : `${tables.length - ironedTablesCount} pending`}
          </div>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2 text-[12px]">
          <button
            type="button"
            onClick={() => setTableFilter('all')}
            className={`min-h-[44px] px-3 py-1.5 rounded-[6px] border transition-colors ${
              tableFilter === 'all'
                ? 'bg-[#155D43] text-[#F1F5F3] border-[#22C55E]/50 font-medium'
                : 'bg-[#1D2421] text-[#9AA8A1] border-[#26302C] hover:text-[#F1F5F3]'
            }`}
          >
            All ({tablesUsageData.length})
          </button>
          <button
            type="button"
            onClick={() => setTableFilter('pool')}
            className={`min-h-[44px] px-3 py-1.5 rounded-[6px] border transition-colors ${
              tableFilter === 'pool'
                ? 'bg-[#155D43] text-[#F1F5F3] border-[#22C55E]/50 font-medium'
                : 'bg-[#1D2421] text-[#9AA8A1] border-[#26302C] hover:text-[#F1F5F3]'
            }`}
          >
            Pool
          </button>
          <button
            type="button"
            onClick={() => setTableFilter('snooker')}
            className={`min-h-[44px] px-3 py-1.5 rounded-[6px] border transition-colors ${
              tableFilter === 'snooker'
                ? 'bg-[#155D43] text-[#F1F5F3] border-[#22C55E]/50 font-medium'
                : 'bg-[#1D2421] text-[#9AA8A1] border-[#26302C] hover:text-[#F1F5F3]'
            }`}
          >
            Snooker
          </button>
        </div>

        <div className="text-xs text-[#9AA8A1] hidden sm:flex items-center gap-2">
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-[#FF3D00]" /> Heavy (&gt;4.5h)
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-[#E07A2F]" /> Moderate (2-4.5h)
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-[#0D9926]" /> Light (&lt;2h)
          </span>
        </div>
      </div>

      {/* 6 Individual Table Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
        {filteredData.map((item) => {
          const {
            table,
            usedHoursFormatted,
            usedHoursDecimal,
            usedMinutes,
            bookedHoursFormatted,
            bookedHoursDecimal,
            sessionCount,
            bookingCount,
            isCurrentlyPlaying,
            currentSessionMinutes,
            wearLevel,
            ironingRecord,
            sessionsList,
          } = item;

          const isSnooker = table.type === 'snooker';
          const isIroned = Boolean(ironingRecord);
          const isExpanded = expandedTableId === table.id;

          // Progress percentage towards 6 hours threshold (capped at 100%)
          const progressPercent = Math.min(100, Math.round((usedMinutes / 360) * 100));

          return (
            <div
              key={table.id}
              className={`bg-[#161B19] border rounded-[8px] p-4 sm:p-5 flex flex-col justify-between transition-all shadow-[0px_2px_8px_rgba(0,0,0,0.06)] ${
                isIroned
                  ? 'border-[#22C55E]/35 bg-[#155D43]/15'
                  : wearLevel === 'heavy'
                  ? 'border-[#CF1322]/60 ring-1 ring-[#CF1322]/20'
                  : 'border-[#26302C] hover:border-[#22C55E]/50'
              }`}
            >
              <div>
                {/* Header: Shortcode, Name & Cloth spec */}
                <div className="flex items-start justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2.5">
                    <div
                      className={`w-9 h-9 rounded-[8px] font-mono font-bold text-sm flex items-center justify-center shrink-0 border ${
                        isSnooker
                          ? 'bg-[#155D43]/24 text-[#4ADE80] border-[#22C55E]/30'
                          : 'bg-[#1D2421] text-[#4ADE80] border-[#22C55E]/30'
                      }`}
                    >
                      {table.shortCode}
                    </div>
                    <div>
                      <h4 className="text-sm font-semibold text-[#F1F5F3] flex items-center gap-1.5">
                        {table.name}
                        {isCurrentlyPlaying && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[12px] font-semibold uppercase bg-[#155D43]/24 text-[#4ADE80] border border-[#22C55E]/25">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#155D43] animate-pulse" aria-hidden="true" />
                            Live
                          </span>
                        )}
                      </h4>
                      <p className="text-[12px] text-[#9AA8A1]">
                        {table.size} · {table.clothColor}
                      </p>
                    </div>
                  </div>

                  {/* Wear Level Badge */}
                  <div>
                    {wearLevel === 'heavy' && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] text-[12px] font-bold uppercase tracking-wider bg-[#EF4444]/12 text-[#FCA5A5] border border-[#EF4444]/30">
                        <Flame className="w-3 h-3 text-[#FCA5A5]" aria-hidden="true" /> Heavy Wear
                      </span>
                    )}
                    {wearLevel === 'moderate' && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] text-[12px] font-bold uppercase tracking-wider bg-[#1D2421] text-[#F1F5F3] border border-[#E07A2F]/35">
                        <Zap className="w-3 h-3 text-[#F1F5F3]" aria-hidden="true" /> Moderate Wear
                      </span>
                    )}
                    {wearLevel === 'light' && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] text-[12px] font-bold uppercase tracking-wider bg-[#155D43]/24 text-[#4ADE80] border border-[#22C55E]/30">
                        <Sparkles className="w-3 h-3 text-[#4ADE80]" aria-hidden="true" /> Light Wear
                      </span>
                    )}
                    {wearLevel === 'idle' && (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-[4px] text-[12px] font-semibold uppercase tracking-wider bg-[#1D2421] text-[#9AA8A1] border border-[#26302C]">
                        Idle Board
                      </span>
                    )}
                  </div>
                </div>

                {/* Primary Metric: Total Play Hours */}
                <div className="bg-[#1D2421] border border-[#26302C]/70 rounded-[6px] p-3 mb-3">
                  <div className="flex items-center justify-between text-[12px] text-[#9AA8A1] mb-1">
                    <span className="font-semibold uppercase tracking-wider flex items-center gap-1">
                      <Clock className="w-3 h-3 text-[#4ADE80]" aria-hidden="true" /> Total Hours Played
                    </span>
                    <span className="font-mono tabular-nums text-[#F1F5F3]">
                      {sessionCount} {sessionCount === 1 ? 'session' : 'sessions'}
                    </span>
                  </div>
                  <div className="flex items-baseline gap-2">
                    <div className="text-2xl font-mono tabular-nums font-bold text-[#F1F5F3]">
                      {usedHoursFormatted}
                    </div>
                    <div className="text-xs font-mono tabular-nums text-[#9AA8A1]">
                      ({usedHoursDecimal} hrs)
                    </div>
                    {isCurrentlyPlaying && (
                      <span className="text-[12px] font-medium text-[#4ADE80] ml-auto font-mono tabular-nums">
                        +{currentSessionMinutes}m live
                      </span>
                    )}
                  </div>

                  {/* Progress bar towards daily wear threshold */}
                  <div className="w-full bg-[#E2E8E0]/40 h-1.5 rounded-full overflow-hidden mt-2">
                    <div
                      className={`h-full transition-all duration-300 ${
                        wearLevel === 'heavy'
                          ? 'bg-[#CF1322]'
                          : wearLevel === 'moderate'
                          ? 'bg-[#E07A2F]'
                          : 'bg-[#155D43]'
                      }`}
                      style={{ width: `${progressPercent}%` }}
                    />
                  </div>
                </div>

                {/* Secondary Metrics: Booked Hours & Sessions */}
                <div className="grid grid-cols-2 gap-2 text-xs mb-3">
                  <div className="p-2 rounded-[6px] bg-[#161B19] border border-[#26302C]/60">
                    <div className="text-[12px] text-[#9AA8A1] font-semibold uppercase">
                      Advance Booked
                    </div>
                    <div className="font-mono tabular-nums font-bold text-[#4ADE80] mt-0.5">
                      {bookedHoursFormatted} <span className="text-[12px] font-normal text-[#9AA8A1]">({bookedHoursDecimal}h)</span>
                    </div>
                    <div className="text-[12px] text-[#9AA8A1]">
                      {bookingCount} {bookingCount === 1 ? 'slot' : 'slots'}
                    </div>
                  </div>

                  <div className="p-2 rounded-[6px] bg-[#161B19] border border-[#26302C]/60">
                    <div className="text-[12px] text-[#9AA8A1] font-semibold uppercase">
                      Cloth Friction
                    </div>
                    <div
                      className={`font-semibold mt-0.5 ${
                        wearLevel === 'heavy'
                          ? 'text-[#FCA5A5]'
                          : wearLevel === 'moderate'
                          ? 'text-[#F1F5F3]'
                          : 'text-[#4ADE80]'
                      }`}
                    >
                      {wearLevel === 'heavy'
                        ? 'Flattened Nap'
                        : wearLevel === 'moderate'
                        ? 'Standard Wear'
                        : 'Clean / Fresh'}
                    </div>
                    <div className="text-[12px] text-[#9AA8A1]">
                      {wearLevel === 'heavy'
                        ? 'Iron Mandatory'
                        : wearLevel === 'moderate'
                        ? 'Press Advised'
                        : 'Nap Brush'}
                    </div>
                  </div>
                </div>

                {/* Maintenance Recommendation Guideline */}
                <div className="text-[12px] leading-relaxed text-[#9AA8A1] mb-4 bg-[#1D2421] p-2.5 rounded-[6px] border border-[#26302C]/50 flex items-start gap-1.5">
                  <Info className="w-3.5 h-3.5 text-[#4ADE80] shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    {isSnooker ? (
                      wearLevel === 'heavy' ? (
                        <span>
                          <strong className="text-[#FCA5A5]">Action:</strong> Brush vigorously with the nap (baulk to black), block, and iron with thermostatic iron at 100°C–110°C.
                        </span>
                      ) : wearLevel === 'moderate' ? (
                        <span>
                          <strong className="text-[#F1F5F3]">Action:</strong> Standard directional brushing with the nap followed by light thermostatic iron press.
                        </span>
                      ) : (
                        <span>
                          <strong className="text-[#4ADE80]">Action:</strong> Quick hand-brush with the nap and dust cover. Ironing optional.
                        </span>
                      )
                    ) : wearLevel === 'heavy' ? (
                      <span>
                        <strong className="text-[#FCA5A5]">Action:</strong> Directional brush and warm iron press to restore ball speed and prevent cloth nap tracks.
                      </span>
                    ) : (
                      <span>
                        <strong className="text-[#4ADE80]">Action:</strong> Light brush and wipe rails. Clean table surface.
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Bottom Actions: Mark as Ironed Toggle & Session Inspector */}
              <div className="space-y-2 pt-3 border-t border-[#26302C]/50">
                {isIroned ? (
                  <div className="flex items-center justify-between p-2.5 rounded-[6px] bg-[#155D43]/28 border border-[#22C55E]/30">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[#4ADE80]">
                      <CheckCircle2 className="w-4 h-4 text-[#4ADE80] shrink-0" aria-hidden="true" />
                      <div>
                        <div>Table Ironed Today</div>
                        <div className="text-[12px] font-normal text-[#9AA8A1]">
                          {formatTimeOnly(ironingRecord?.ironedAt)} by {ironingRecord?.ironedBy}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleToggleIroned(table)}
                      className="min-h-[44px] px-2.5 text-[12px] font-medium text-[#FCA5A5] hover:underline flex items-center gap-1 shrink-0"
                      title="Undo ironed checkmark"
                    >
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" /> Undo
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleToggleIroned(table)}
                    className="w-full min-h-[44px] rounded-[6px] bg-[#155D43] hover:bg-[#1B7354] active:bg-[#0E1110] text-white text-[12px] font-medium transition-colors flex items-center justify-center gap-1.5 border border-[#42578A]/15"
                  >
                    <Flame className="w-3.5 h-3.5" aria-hidden="true" />
                    Mark Table as Ironed
                  </button>
                )}

                {/* Expand Session List Toggle */}
                {sessionsList.length > 0 && (
                  <div>
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedTableId(isExpanded ? null : table.id)
                      }
                      className="w-full min-h-[44px] py-1 text-[12px] font-medium text-[#4ADE80] hover:underline flex items-center justify-center gap-1 transition-colors"
                    >
                      {isExpanded ? (
                        <>
                          Hide Session List <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                        </>
                      ) : (
                        <>
                          Inspect {sessionsList.length} Sessions <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                        </>
                      )}
                    </button>

                    {/* Expandable Session Breakdown */}
                    {isExpanded && (
                      <div className="mt-2 p-2 bg-[#1D2421] rounded-[6px] border border-[#26302C]/60 max-h-48 overflow-y-auto space-y-1.5 text-xs">
                        <div className="text-[12px] font-semibold uppercase text-[#9AA8A1] tracking-wider mb-1">
                          Sessions on {selectedDate}:
                        </div>
                        {sessionsList.map((s, idx) => (
                          <div
                            key={s.id || idx}
                            className="p-2 bg-[#161B19] rounded border border-[#26302C]/50 flex items-center justify-between text-[12px]"
                          >
                            <div>
                              <div className="font-semibold text-[#F1F5F3]">
                                {s.customerName}
                              </div>
                              <div className="text-[12px] text-[#9AA8A1]">
                                {formatTimeOnly(s.startTime)}
                                {s.endTime ? ` – ${formatTimeOnly(s.endTime)}` : ' (In Progress)'}
                              </div>
                            </div>
                            <div className="font-mono tabular-nums font-bold text-[#4ADE80]">
                              {s.minutes} mins
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Hidden Printable Section for Maintenance Staff */}
      <div className="hidden print:block text-black p-4 space-y-4">
        <div className="text-center pb-2 border-b">
          <h2 className="text-xl font-bold">The Q Nation – Daily Table Ironing & Maintenance Sheet</h2>
          <p className="text-xs">Date: {selectedDate} · Generated for Floor Staff & Table Stewards</p>
        </div>
        <table className="w-full text-left text-xs border border-collapse">
          <thead>
            <tr className="border-b bg-gray-100">
              <th className="p-2 border">Code</th>
              <th className="p-2 border">Table Name</th>
              <th className="p-2 border">Cloth Spec</th>
              <th className="p-2 border">Hours Played</th>
              <th className="p-2 border">Hours Booked</th>
              <th className="p-2 border">Wear Status</th>
              <th className="p-2 border">Ironing Done</th>
              <th className="p-2 border">Staff Signature</th>
            </tr>
          </thead>
          <tbody>
            {tablesUsageData.map((d) => (
              <tr key={d.table.id} className="border-b">
                <td className="p-2 border font-bold">{d.table.shortCode}</td>
                <td className="p-2 border">{d.table.name}</td>
                <td className="p-2 border">{d.table.clothColor}</td>
                <td className="p-2 border font-bold">{d.usedHoursFormatted} ({d.usedHoursDecimal} hrs)</td>
                <td className="p-2 border">{d.bookedHoursFormatted}</td>
                <td className="p-2 border font-bold uppercase">{d.wearLevel}</td>
                <td className="p-2 border">{d.ironingRecord ? `YES (${formatTimeOnly(d.ironingRecord.ironedAt)})` : 'PENDING'}</td>
                <td className="p-2 border">____________________</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
