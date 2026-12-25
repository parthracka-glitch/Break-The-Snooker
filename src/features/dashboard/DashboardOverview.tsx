import React, { useMemo, useState } from 'react';
import { useTables } from '../../context/TableContext';
import { useBilling } from '../../context/BillingContext';
import { useCafe } from '../../context/CafeContext';
import { useAuth } from '../../context/AuthContext';
import { BRANCHES } from '../../config/branches';
import { loadFromBranchStorage } from '../../utils/storage';
import { Bill } from '../../types/billing.types';
import { Table, TableSession } from '../../types/table.types';
import { formatINR, formatDateTime, getBillDateString, getOperatingDateString } from '../../utils/formatters';
import { isWalkInSession } from '../../utils/domainEngine';
import { getTableArea, groupTablesByArea } from '../../utils/tableArea';
import { TableAreaHeader } from '../../components/tables/TableAreaHeader';
import { ActiveNavTab } from '../../components/layout/SidebarNav';
import { TableCard } from '../tables/TableCard';
import { TableDetailModal } from '../tables/TableDetailModal';
import { TransferTableModal } from '../tables/TransferTableModal';
import { EndSessionConfirmModal } from '../tables/EndSessionConfirmModal';
import { SettleBillModal } from '../billing/SettleBillModal';
import { InvoiceReceipt } from '../billing/InvoiceReceipt';
import {
  Banknote,
  Calendar,
  Clock,
  Grid,
  ArrowRight,
  AlertTriangle,
  Receipt,
  TrendingUp,
  Eye,
  EyeOff,
  Building2,
  Plus,
} from 'lucide-react';
import { useRevenueVisibility } from '../../hooks/useRevenueVisibility';

interface DashboardOverviewProps {
  onNavigate: (tab: ActiveNavTab) => void;
}

type LiveFilter = 'all' | 'pool' | 'snooker' | 'ac' | 'non_ac';

export const DashboardOverview: React.FC<DashboardOverviewProps> = ({ onNavigate }) => {
  const { tables, bookings, sessions, activeSessionsMap, openWalkInModal, pauseSession } = useTables();
  const { bills, activeBillModal, setActiveBillModal } = useBilling();
  const { lowStockItems, setSelectedTableId, setCartDestination } = useCafe();
  const { isAdmin, isSuperAdmin, activeBranchId, switchBranch } = useAuth();
  const { isRevenueHidden, toggleRevenueVisibility } = useRevenueVisibility();

  const [liveFilter, setLiveFilter] = useState<LiveFilter>('all');
  const [detailTable, setDetailTable] = useState<Table | null>(null);
  const [transferModalTable, setTransferModalTable] = useState<Table | null>(null);
  const [confirmEndTable, setConfirmEndTable] = useState<Table | null>(null);
  const [settleModalState, setSettleModalState] = useState<{ table: Table; autoPaused: boolean } | null>(null);

  const todayStr = getOperatingDateString(new Date(), activeBranchId);
  const currentMonthPrefix = todayStr.slice(0, 7);

  const validBills = useMemo(
    () => bills.filter((b) => !b.isDeleted && b.status !== 'voided'),
    [bills]
  );

  const todayRevenue = useMemo(
    () =>
      validBills
        .filter((b) => getBillDateString(b, activeBranchId) === todayStr)
        .reduce((sum, b) => sum + (b.paidAmount ?? (b.status === 'settled' ? b.finalTotal : 0)), 0),
    [validBills, todayStr, activeBranchId]
  );

  const monthlyRevenue = useMemo(
    () =>
      validBills
        .filter((b) => getBillDateString(b, activeBranchId).startsWith(currentMonthPrefix))
        .reduce((sum, b) => sum + (b.paidAmount ?? (b.status === 'settled' ? b.finalTotal : 0)), 0),
    [validBills, currentMonthPrefix, activeBranchId]
  );

  const todaysBookings = useMemo(
    () => bookings.filter((b) => b.bookingDate === todayStr && b.status !== 'cancelled'),
    [bookings, todayStr]
  );

  const todaysWalkInCount = useMemo(
    () =>
      sessions.filter(
        (s) => isWalkInSession(s) && getOperatingDateString(s.startTime, activeBranchId) === todayStr
      ).length,
    [sessions, todayStr, activeBranchId]
  );

  const activeSessionsCount = Object.keys(activeSessionsMap).length;
  const availableTablesCount = tables.filter((t) => t.status === 'available').length;
  const poolFree = tables.filter((t) => t.type === 'pool' && t.status === 'available').length;
  const snookerFree = tables.filter((t) => t.type === 'snooker' && t.status === 'available').length;

  const filteredTables = useMemo(() => {
    switch (liveFilter) {
      case 'pool':
        return tables.filter((t) => t.type === 'pool');
      case 'snooker':
        return tables.filter((t) => t.type === 'snooker');
      case 'ac':
        return tables.filter((t) => getTableArea(t) === 'ac');
      case 'non_ac':
        return tables.filter((t) => getTableArea(t) === 'non_ac');
      default:
        return tables;
    }
  }, [tables, liveFilter]);

  const recentTransactions = useMemo(() => validBills.slice(0, 5), [validBills]);

  const branchSummaries = useMemo(() => {
    if (!isSuperAdmin) return [];
    const currentActiveCount = Object.keys(activeSessionsMap).length;
    return BRANCHES.map((branch) => {
      if (branch.id === activeBranchId) {
        return {
          branch,
          totalTables: tables.length,
          activeTables: currentActiveCount,
          todayRev: todayRevenue,
        };
      }
      const bTables = loadFromBranchStorage<Table[]>(branch.id, 'brk_tables', []);
      const bSessions = loadFromBranchStorage<TableSession[] | Record<string, TableSession>>(
        branch.id,
        'brk_sessions',
        []
      );
      const sessionArr = Array.isArray(bSessions)
        ? bSessions
        : bSessions && typeof bSessions === 'object'
        ? Object.values(bSessions)
        : [];
      const bActiveCount = sessionArr.filter(
        (s) => s && s.status !== 'completed' && !(s as TableSession & { isDeleted?: boolean }).isDeleted
      ).length;
      const bTodayStr = getOperatingDateString(new Date(), branch.id);
      const bBills = loadFromBranchStorage<Bill[]>(branch.id, 'brk_bills', []);
      const bTodayRev = bBills
        .filter((b) => !b.isDeleted && b.status !== 'voided' && getBillDateString(b, branch.id) === bTodayStr)
        .reduce((sum, b) => sum + (b.paidAmount ?? (b.status === 'settled' ? b.finalTotal : 0)), 0);
      return {
        branch,
        totalTables: bTables.length > 0 ? bTables.length : 6,
        activeTables: bActiveCount,
        todayRev: bTodayRev,
      };
    });
  }, [isSuperAdmin, activeBranchId, tables.length, activeSessionsMap, todayRevenue, todayStr]);

  const consolidatedTotals = useMemo(() => {
    if (!isSuperAdmin) return { revenue: 0, activeTables: 0, totalTables: 0 };
    return branchSummaries.reduce(
      (acc, item) => ({
        revenue: acc.revenue + item.todayRev,
        activeTables: acc.activeTables + item.activeTables,
        totalTables: acc.totalTables + item.totalTables,
      }),
      { revenue: 0, activeTables: 0, totalTables: 0 }
    );
  }, [isSuperAdmin, branchSummaries]);

  const filterChips: { id: LiveFilter; label: string; count: number }[] = [
    { id: 'all', label: 'All Tables', count: tables.length },
    { id: 'pool', label: 'Pool', count: tables.filter((t) => t.type === 'pool').length },
    { id: 'snooker', label: 'Snooker', count: tables.filter((t) => t.type === 'snooker').length },
    { id: 'ac', label: 'AC', count: tables.filter((t) => getTableArea(t) === 'ac').length },
    { id: 'non_ac', label: 'Non-AC', count: tables.filter((t) => getTableArea(t) === 'non_ac').length },
  ];

  return (
    <div className="space-y-6">
      {/* Compact 4-Stat Strip */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-[#FFFFFF] border border-[#D4E5F0] border-l-[3px] border-l-[#1769AA] rounded-[14px] p-3.5 sm:p-4 flex flex-col justify-between shadow-brk-card min-w-0">
          <div className="flex items-start justify-between gap-1.5 text-[#567C8E] text-[11px] sm:text-[12px] font-medium">
            <span className="leading-tight">Today&apos;s Revenue</span>
            <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
              {isAdmin && (
                <button
                  type="button"
                  onClick={toggleRevenueVisibility}
                  title={isRevenueHidden ? 'Show revenue' : 'Hide revenue'}
                  aria-label={isRevenueHidden ? 'Show revenue' : 'Hide revenue'}
                  className="w-6 h-6 sm:w-7 sm:h-7 rounded-[7px] border border-[#D4E5F0] bg-[#EAF5FC] hover:bg-[#DCEFFA] text-[#567C8E] hover:text-[#10243A] flex items-center justify-center transition-colors shrink-0"
                >
                  {isRevenueHidden ? <EyeOff className="w-3 h-3 sm:w-3.5 sm:h-3.5" /> : <Eye className="w-3 h-3 sm:w-3.5 sm:h-3.5" />}
                </button>
              )}
              <span className="w-6 h-6 sm:w-7 sm:h-7 rounded-[7px] bg-[#DCEFFA] text-[#1769AA] border border-[#C4DFEF] flex items-center justify-center shrink-0">
                <Banknote className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </span>
            </div>
          </div>
          <div className="text-[20px] sm:text-[24px] font-bold text-[#10243A] mt-2 tabular-nums tracking-tight leading-tight">
            {isRevenueHidden ? '₹ ••••••' : formatINR(todayRevenue)}
          </div>
          <div className="text-[10px] sm:text-[11px] text-[#71869A] mt-1 flex items-center justify-between gap-1 flex-wrap">
            <span>Settled today</span>
            <span className="font-mono text-[#567C8E]">
              Mo: {isRevenueHidden ? '••••' : formatINR(monthlyRevenue)}
            </span>
          </div>
        </div>

        <div className="bg-[#FFFFFF] border border-[#D4E5F0] border-l-[3px] border-l-[#249C9A] rounded-[14px] p-3.5 sm:p-4 flex flex-col justify-between shadow-brk-card min-w-0">
          <div className="flex items-start justify-between gap-1.5 text-[#567C8E] text-[11px] sm:text-[12px] font-medium">
            <span className="leading-tight">Available Tables</span>
            <span className="w-6 h-6 sm:w-7 sm:h-7 rounded-[7px] bg-[#D9F1EF] text-[#249C9A] border border-[#B9E5F2] flex items-center justify-center shrink-0">
              <Grid className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </span>
          </div>
          <div className="text-[20px] sm:text-[24px] font-bold text-[#10243A] mt-2 tabular-nums tracking-tight leading-tight">
            {availableTablesCount} <span className="text-[14px] sm:text-[15px] font-medium text-[#71869A]">/ {tables.length}</span>
          </div>
          <div className="text-[10px] sm:text-[11px] text-[#71869A] mt-1">
            {poolFree} Pool · {snookerFree} Snooker free
          </div>
        </div>

        <div className="bg-[#FFFFFF] border border-[#D4E5F0] border-l-[3px] border-l-[#2685B5] rounded-[14px] p-3.5 sm:p-4 flex flex-col justify-between shadow-brk-card min-w-0">
          <div className="flex items-start justify-between gap-1.5 text-[#567C8E] text-[11px] sm:text-[12px] font-medium">
            <span className="leading-tight">Active Sessions</span>
            <span className="w-6 h-6 sm:w-7 sm:h-7 rounded-[7px] bg-[#E3F5F8] text-[#2685B5] border border-[#C4DFEF] flex items-center justify-center shrink-0">
              <Clock className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </span>
          </div>
          <div className="text-[20px] sm:text-[24px] font-bold text-[#10243A] mt-2 tabular-nums tracking-tight leading-tight">
            {activeSessionsCount}
          </div>
          <div className="text-[10px] sm:text-[11px] text-[#71869A] mt-1">
            {activeSessionsCount === 0 ? 'All tables idle' : 'Live timers running'}
          </div>
        </div>

        <div className="bg-[#FFFFFF] border border-[#D4E5F0] border-l-[3px] border-l-[#49769F] rounded-[14px] p-3.5 sm:p-4 flex flex-col justify-between shadow-brk-card min-w-0">
          <div className="flex items-start justify-between gap-1.5 text-[#567C8E] text-[11px] sm:text-[12px] font-medium">
            <span className="leading-tight">Today&apos;s Bookings</span>
            <span className="w-6 h-6 sm:w-7 sm:h-7 rounded-[7px] bg-[#DCEFFA] text-[#49769F] border border-[#C4DFEF] flex items-center justify-center shrink-0">
              <Calendar className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </span>
          </div>
          <div className="text-[20px] sm:text-[24px] font-bold text-[#10243A] mt-2 tabular-nums tracking-tight leading-tight">
            {todaysBookings.length + todaysWalkInCount}
          </div>
          <div className="text-[10px] sm:text-[11px] text-[#71869A] mt-1">
            {bookings.filter((b) => b.status === 'pending_verification').length} pending PIN · {todaysWalkInCount} walk-in
          </div>
        </div>
      </div>

      {/* Low Stock Alert Strip */}
      {lowStockItems.length > 0 && (
        <div className="bg-[#1769AA]/10 border border-[#1769AA]/35 rounded-[12px] px-4 py-2.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-[13px] text-[#10243A]">
            <AlertTriangle className="w-4 h-4 text-[#1769AA] shrink-0" />
            <span>
              <strong className="font-semibold text-[#1769AA]">{lowStockItems.length} item(s)</strong> running low in stock.
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('inventory')}
            className="text-[12px] font-semibold text-[#1769AA] hover:underline shrink-0"
          >
            Restock →
          </button>
        </div>
      )}

      {/* LIVE TABLES — Hero Focal Point */}
      <section className="space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-3 flex-wrap">
            <div>
              <h2 className="text-[18px] font-semibold text-[#10243A] flex items-center gap-2">
                <span className="w-[3px] h-5 rounded-full bg-[#2685B5]" aria-hidden="true" />
                Live Tables
                <span className="text-[11px] font-mono font-semibold px-2 py-0.5 rounded-full bg-[#DCEFFA] border border-[#C4DFEF] text-[#1769AA]">
                  {tables.length} total
                </span>
              </h2>
              <p className="text-[12px] text-[#567C8E]">
                3 Pool · 3 Snooker · Click any table for details and quick actions
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2">
            <div className="flex flex-nowrap overflow-x-auto max-w-full [scrollbar-width:none] [&::-webkit-scrollbar]:hidden gap-1 sm:gap-1.5 bg-[#E2F0F9] border border-[#E2F0F9] p-1 rounded-[10px]">
              {filterChips.map((chip) => {
                const active = liveFilter === chip.id;
                return (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => setLiveFilter(chip.id)}
                    className={`px-2.5 sm:px-3 py-1.5 rounded-[7px] text-[11px] sm:text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[#1769AA] text-[#FFFFFF] font-semibold'
                        : 'text-[#567C8E] hover:text-[#10243A] hover:bg-[#EAF5FC]'
                    }`}
                  >
                    {chip.label} <span className="text-[10px] sm:text-[11px] opacity-75 font-mono">{chip.count}</span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => openWalkInModal(null)}
              className="w-full sm:w-auto justify-center min-h-[40px] sm:min-h-[38px] px-3.5 rounded-[10px] bg-[#1769AA] hover:bg-[#10243A] text-[#FFFFFF] text-[12px] font-bold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <Plus className="w-3.5 h-3.5" /> Walk-in Session
            </button>
          </div>
        </div>

        {/* Status Legend */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#567C8E]">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#16A765]" /> Available
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#E5485D]" /> Occupied
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#2685B5]" /> Reserved
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#718096]" /> Maintenance
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('tables')}
            className="text-[12px] font-semibold text-[#2685B5] hover:text-[#1769AA] inline-flex items-center gap-1"
          >
            Manage All Tables <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Separate AC & Non-AC Sections (2-Column Desktop Grid inside each) */}
        <div className="space-y-5">
          {groupTablesByArea(filteredTables).map((section) => (
            <div
              key={section.area}
              data-area-section={section.area}
              className={`rounded-[14px] p-3.5 sm:p-4 border space-y-3.5 ${
                section.area === 'ac'
                  ? 'bg-[#F7FBFE]/85 border-[#D4E5F0]'
                  : 'bg-[#F7FBFE]/70 border-[#D4E5F0]'
              }`}
            >
              <TableAreaHeader
                area={section.area}
                title={section.title}
                count={section.items.length}
                availableCount={section.availableCount}
                subtitle={section.subtitle}
              />
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                {section.items.map((table) => (
                  <TableCard
                    key={table.id}
                    table={table}
                    compact
                    onCardClick={(tbl) => setDetailTable(tbl)}
                    onStartSession={(tbl) => openWalkInModal(tbl.id)}
                    onTransfer={(tbl) => setTransferModalTable(tbl)}
                    onAddCafeOrder={(tbl) => {
                      setSelectedTableId(tbl.id);
                      setCartDestination('table');
                      onNavigate('cafe');
                    }}
                    onSettleBill={(tbl) => setConfirmEndTable(tbl)}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Bottom: Recent Transactions + Owner Branch Switcher */}
      <div className={`grid grid-cols-1 ${isSuperAdmin ? 'xl:grid-cols-3' : ''} gap-4`}>
        <div
          className={`${isSuperAdmin ? 'xl:col-span-2' : ''} bg-[#FFFFFF] border border-[#E2F0F9] rounded-[14px] overflow-hidden flex flex-col`}
        >
          <div className="px-5 py-4 border-b border-[#E2F0F9] flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-[15px] font-semibold text-[#10243A]">Recent Transactions</h3>
              <p className="text-[12px] text-[#567C8E]">Latest settled bills</p>
            </div>
            <div className="flex items-center gap-4">
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => onNavigate('analytics')}
                  className="text-[12px] font-semibold text-[#567C8E] hover:text-[#10243A] inline-flex items-center gap-1"
                >
                  <TrendingUp className="w-3.5 h-3.5 text-[#1769AA]" />
                  <span>Analytics</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigate('billing')}
                className="text-[12px] font-semibold text-[#0F7B4B] hover:underline inline-flex items-center gap-1"
              >
                <span>All Bills</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {recentTransactions.length === 0 ? (
            <div className="p-8 text-center text-[13px] text-[#567C8E] flex flex-col items-center justify-center flex-1">
              <Receipt className="w-6 h-6 text-[#D4E5F0] mb-2" />
              No bills recorded yet.
            </div>
          ) : (
            <div className="divide-y divide-[#E2F0F9] text-[13px]">
              {recentTransactions.map((bill) => (
                <button
                  key={bill.id}
                  type="button"
                  onClick={() => setActiveBillModal(bill)}
                  className="w-full px-5 py-3 flex items-center justify-between gap-3 hover:bg-[#EAF5FC] text-left transition-colors"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-[#10243A] truncate">
                      {bill.customerName}{' '}
                      <span className="text-[11px] font-mono text-[#567C8E]">· {bill.invoiceNumber}</span>
                    </div>
                    <div className="text-[11px] text-[#567C8E]">
                      {bill.tableName || 'Café POS'} · {formatDateTime(bill.settledAt || bill.createdAt)}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono font-semibold text-[#0F7B4B]">{formatINR(bill.finalTotal)}</div>
                    <div className="text-[10px] uppercase text-[#567C8E]">{bill.paymentMethod}</div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Owner Multi-Branch Consolidated Summary & Switcher */}
        {isSuperAdmin && (
          <div className="bg-[#FFFFFF] border border-[#E2F0F9] rounded-[14px] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="w-7 h-7 rounded-[7px] bg-[#EAF5FC] border border-[#D4E5F0] text-[#1769AA] flex items-center justify-center shrink-0">
                  <Building2 className="w-4 h-4" />
                </span>
                <div>
                  <h3 className="text-[14px] font-semibold text-[#10243A]">All 3 Branches</h3>
                  <p className="text-[11px] text-[#567C8E]">Consolidated totals &amp; switcher</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('branches')}
                className="text-[11px] font-semibold text-[#0F7B4B] hover:underline whitespace-nowrap"
              >
                Manage →
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2 rounded-[10px] bg-[#E2F0F9] border border-[#E2F0F9] p-2.5 text-[11px]">
              <div>
                <div className="text-[#567C8E]">Network Today</div>
                <div className="text-[14px] font-mono font-bold text-[#0F7B4B] tabular-nums">
                  {isRevenueHidden ? '₹ ••••' : formatINR(consolidatedTotals.revenue)}
                </div>
              </div>
              <div>
                <div className="text-[#567C8E]">Active Tables</div>
                <div className="text-[14px] font-mono font-bold text-[#10243A] tabular-nums">
                  {consolidatedTotals.activeTables}/{consolidatedTotals.totalTables}
                </div>
              </div>
            </div>
            <div className="space-y-2">
              {branchSummaries.map(({ branch, totalTables, activeTables, todayRev }) => {
                const isCurrent = branch.id === activeBranchId;
                return (
                  <button
                    key={branch.id}
                    type="button"
                    onClick={() => switchBranch(branch.id)}
                    className={`w-full text-left p-3 rounded-[10px] border transition-colors ${
                      isCurrent
                        ? 'bg-[#1769AA]/25 border-[#16A765]/40 text-[#10243A]'
                        : 'bg-[#EAF5FC] border-[#E2F0F9] hover:border-[#D4E5F0] text-[#10243A]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13px] font-semibold">{branch.name}</span>
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${
                          isCurrent ? 'bg-[#1769AA] text-[#FFFFFF]' : 'bg-[#E2F0F9] text-[#567C8E] border border-[#E2F0F9]'
                        }`}
                      >
                        {isCurrent ? 'Active' : 'Switch'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between mt-1.5 text-[11px] text-[#567C8E]">
                      <span>{activeTables}/{totalTables} active</span>
                      <span className="font-mono font-semibold text-[#0F7B4B]">
                        {isRevenueHidden ? '₹ ••••' : formatINR(todayRev)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Interactive Table Detail Modal (click any card on Overview) */}
      <TableDetailModal
        table={detailTable}
        isOpen={Boolean(detailTable)}
        onClose={() => setDetailTable(null)}
        onBookNow={(tbl) => openWalkInModal(tbl.id)}
        onTransfer={(tbl) => setTransferModalTable(tbl)}
        onSettleBill={(tbl) => setConfirmEndTable(tbl)}
      />

      <EndSessionConfirmModal
        table={confirmEndTable}
        isOpen={Boolean(confirmEndTable)}
        onClose={() => setConfirmEndTable(null)}
        onConfirmProceedToBilling={(tbl) => {
          const sess = activeSessionsMap[tbl.id];
          const wasActive = sess?.status === 'active';
          if (wasActive) pauseSession(tbl.id);
          setConfirmEndTable(null);
          setSettleModalState({ table: tbl, autoPaused: Boolean(wasActive) });
        }}
      />

      <TransferTableModal
        sourceTable={transferModalTable}
        isOpen={Boolean(transferModalTable)}
        onClose={() => setTransferModalTable(null)}
      />

      <SettleBillModal
        table={settleModalState?.table || null}
        isOpen={Boolean(settleModalState)}
        autoPausedForPreview={Boolean(settleModalState?.autoPaused)}
        onClose={() => setSettleModalState(null)}
      />

      <InvoiceReceipt
        bill={activeBillModal}
        isOpen={Boolean(activeBillModal)}
        onClose={() => setActiveBillModal(null)}
      />
    </div>
  );
};
