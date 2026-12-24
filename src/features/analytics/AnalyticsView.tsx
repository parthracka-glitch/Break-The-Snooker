import React, { useMemo, useState } from 'react';
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import {
  Users,
  Wallet,
  IndianRupee,
  Package,
  TrendingUp,
  TrendingDown,
  ChevronDown,
  Coffee,
  Clock,
  Activity,
  Eye,
  EyeOff,
} from 'lucide-react';
import { useRevenueVisibility } from '../../hooks/useRevenueVisibility';
import { useBilling } from '../../context/BillingContext';
import { useTables } from '../../context/TableContext';
import { useCafe } from '../../context/CafeContext';
import { useCustomers } from '../../context/CustomerContext';
import { useAuth } from '../../context/AuthContext';
import { formatINR, getLocalDateString, getBillDateString, getOperatingDateString } from '../../utils/formatters';
import { calculateElapsedSeconds } from '../../utils/timer';
import { AdminTableUsageTracker } from '../dashboard/AdminTableUsageTracker';

type AnalyticsPeriod = 'today' | '7days' | '30days' | 'all';
type TableMetric = 'revenue' | 'sessions' | 'minutes';

const PERIOD_LABELS: Record<AnalyticsPeriod, string> = {
  today: 'Today',
  '7days': '7 Days',
  '30days': '30 Days',
  all: 'All Time',
};

const CARD_STYLE = 'bg-[#161B19] border border-[#26302C] rounded-[14px] p-5 shadow-sm';

const CHART_TOOLTIP_STYLE: React.CSSProperties = {
  backgroundColor: '#161B19',
  border: '1px solid #26302C',
  borderRadius: '10px',
  boxShadow: '0 8px 24px rgba(23, 33, 30, 0.10)',
  fontSize: '12px',
  color: '#F1F5F3',
};

function getPeriodBounds(period: AnalyticsPeriod, todayStr: string): { startStr: string; prevStartStr: string; prevEndStr: string } {
  const base = new Date(`${todayStr}T00:00:00`);
  if (period === 'today') {
    const yesterday = new Date(base);
    yesterday.setDate(yesterday.getDate() - 1);
    const yStr = getLocalDateString(yesterday);
    return { startStr: todayStr, prevStartStr: yStr, prevEndStr: yStr };
  }
  const days = period === '7days' ? 7 : period === '30days' ? 30 : 3650;
  const start = new Date(base);
  start.setDate(start.getDate() - (days - 1));
  const prevEnd = new Date(start);
  prevEnd.setDate(prevEnd.getDate() - 1);
  const prevStart = new Date(prevEnd);
  prevStart.setDate(prevStart.getDate() - (days - 1));
  return {
    startStr: period === 'all' ? '1970-01-01' : getLocalDateString(start),
    prevStartStr: period === 'all' ? '1970-01-01' : getLocalDateString(prevStart),
    prevEndStr: period === 'all' ? '1970-01-01' : getLocalDateString(prevEnd),
  };
}

function formatCompactMetric(value: number): string {
  if (value >= 100000) return `${(value / 100000).toFixed(1)}L`;
  if (value >= 10000) return `${(value / 1000).toFixed(1)}K`;
  return value.toLocaleString('en-IN');
}

function computeDeltaPercent(current: number, previous: number): { label: string; isPositive: boolean; hasComparison: boolean } {
  if (previous <= 0 && current <= 0) {
    return { label: '0%', isPositive: true, hasComparison: false };
  }
  if (previous <= 0) {
    return { label: 'New', isPositive: true, hasComparison: true };
  }
  const pct = ((current - previous) / previous) * 100;
  const rounded = Math.abs(pct).toFixed(1).replace(/\.0$/, '');
  return {
    label: `${rounded}%`,
    isPositive: pct >= 0,
    hasComparison: true,
  };
}

export const AnalyticsView: React.FC = () => {
  const { bills } = useBilling();
  const { tables, sessions, bookings, tickCounter } = useTables();
  const { menu, inventoryTransactions, lowStockItems } = useCafe();
  const { customers } = useCustomers();
  const { activeBranchId } = useAuth();
  const { isRevenueHidden, toggleRevenueVisibility } = useRevenueVisibility();

  const [period, setPeriod] = useState<AnalyticsPeriod>('30days');
  const [tableMetric, setTableMetric] = useState<TableMetric>('revenue');
  const [analyticsSubView, setAnalyticsSubView] = useState<'overview' | 'table-usage'>('overview');

  const todayStr = getOperatingDateString(new Date(), activeBranchId);
  const { startStr, prevStartStr, prevEndStr } = useMemo(
    () => getPeriodBounds(period, todayStr),
    [period, todayStr]
  );

  // Active non-voided, non-deleted bills
  const validBills = useMemo(
    () => bills.filter((b) => !b.isDeleted && b.status !== 'voided'),
    [bills]
  );

  const periodBills = useMemo(() => {
    return validBills.filter((b) => {
      const ds = getBillDateString(b, b.branchId ?? activeBranchId);
      if (!ds) return false;
      return ds >= startStr && ds <= todayStr;
    });
  }, [validBills, startStr, todayStr, activeBranchId]);

  const previousPeriodBills = useMemo(() => {
    if (period === 'all') return [];
    return validBills.filter((b) => {
      const ds = getBillDateString(b, b.branchId ?? activeBranchId);
      if (!ds) return false;
      return ds >= prevStartStr && ds <= prevEndStr;
    });
  }, [validBills, period, prevStartStr, prevEndStr, activeBranchId]);

  // Period sessions (active/completed, not deleted)
  const periodSessions = useMemo(() => {
    return sessions.filter((s) => {
      if (s.isDeleted) return false;
      const ds = getOperatingDateString(s.startTime, activeBranchId);
      return ds >= startStr && ds <= todayStr;
    });
  }, [sessions, startStr, todayStr, activeBranchId]);

  // KPI Metrics (all live computed)
  const periodRevenue = useMemo(
    () =>
      periodBills.reduce(
        (sum, b) => sum + (b.status === 'partial' ? b.paidAmount || 0 : b.finalTotal || 0),
        0
      ),
    [periodBills]
  );

  const previousRevenue = useMemo(
    () =>
      previousPeriodBills.reduce(
        (sum, b) => sum + (b.status === 'partial' ? b.paidAmount || 0 : b.finalTotal || 0),
        0
      ),
    [previousPeriodBills]
  );

  const stockCostValue = useMemo(
    () => menu.reduce((sum, item) => sum + (item.purchasePrice || 0) * (item.stockQuantity || 0), 0),
    [menu]
  );

  const activeCustomersCount = useMemo(() => {
    const uniqueNames = new Set(
      periodBills.map((b) => b.customerName?.trim().toLowerCase()).filter(Boolean)
    );
    return uniqueNames.size;
  }, [periodBills]);

  const prevCustomersCount = useMemo(() => {
    const uniqueNames = new Set(
      previousPeriodBills.map((b) => b.customerName?.trim().toLowerCase()).filter(Boolean)
    );
    return uniqueNames.size;
  }, [previousPeriodBills]);

  const unitsSoldInPeriod = useMemo(() => {
    return inventoryTransactions
      .filter((txn) => {
        if (txn.type !== 'sale') return false;
        const ds = getLocalDateString(txn.timestamp);
        return ds >= startStr && ds <= todayStr;
      })
      .reduce((sum, txn) => sum + Math.abs(txn.quantityDelta), 0);
  }, [inventoryTransactions, startStr, todayStr]);

  const revenueDelta = computeDeltaPercent(periodRevenue, previousRevenue);
  const customerDelta = computeDeltaPercent(activeCustomersCount, prevCustomersCount);

  // 1. Revenue Trend & Table vs Cafe Multi-Series Area Data
  const dailySeriesData = useMemo(() => {
    const dayMap = new Map<
      string,
      { date: string; label: string; revenue: number; tableRev: number; cafeRev: number; discount: number }
    >();

    if (period === 'today') {
      for (let hour = 9; hour <= 23; hour++) {
        const label = hour === 12 ? '12p' : hour > 12 ? `${hour - 12}p` : `${hour}a`;
        dayMap.set(String(hour), {
          date: String(hour),
          label,
          revenue: 0,
          tableRev: 0,
          cafeRev: 0,
          discount: 0,
        });
      }
      periodBills.forEach((b) => {
        const d = new Date(b.settledAt || b.createdAt);
        const h = Math.min(23, Math.max(9, d.getHours()));
        const entry = dayMap.get(String(h));
        if (!entry) return;
        const net = b.status === 'partial' ? b.paidAmount || 0 : b.finalTotal || 0;
        entry.revenue += net;
        entry.tableRev += b.tableCharge || 0;
        entry.cafeRev += b.cafeCharge || 0;
        entry.discount += b.discountAmount || 0;
      });
      return Array.from(dayMap.values());
    }

    const base = new Date(`${todayStr}T00:00:00`);
    const daysSpan = period === '7days' ? 7 : 30;

    if (period === '7days' || period === '30days') {
      for (let i = daysSpan - 1; i >= 0; i--) {
        const d = new Date(base);
        d.setDate(d.getDate() - i);
        const ds = getLocalDateString(d);
        dayMap.set(ds, {
          date: ds,
          label: d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }),
          revenue: 0,
          tableRev: 0,
          cafeRev: 0,
          discount: 0,
        });
      }
      periodBills.forEach((b) => {
        const ds = getBillDateString(b, b.branchId ?? activeBranchId);
        const entry = dayMap.get(ds);
        if (!entry) return;
        const net = b.status === 'partial' ? b.paidAmount || 0 : b.finalTotal || 0;
        entry.revenue += net;
        entry.tableRev += b.tableCharge || 0;
        entry.cafeRev += b.cafeCharge || 0;
        entry.discount += b.discountAmount || 0;
      });
      return Array.from(dayMap.values());
    }

    const monthMap = new Map<
      string,
      { date: string; label: string; revenue: number; tableRev: number; cafeRev: number; discount: number }
    >();
    periodBills.forEach((b) => {
      const ds = getBillDateString(b, b.branchId ?? activeBranchId);
      if (!ds) return;
      const monthKey = ds.slice(0, 7);
      const d = new Date(`${monthKey}-01T00:00:00`);
      const existing = monthMap.get(monthKey) || {
        date: monthKey,
        label: d.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' }),
        revenue: 0,
        tableRev: 0,
        cafeRev: 0,
        discount: 0,
      };
      const net = b.status === 'partial' ? b.paidAmount || 0 : b.finalTotal || 0;
      existing.revenue += net;
      existing.tableRev += b.tableCharge || 0;
      existing.cafeRev += b.cafeCharge || 0;
      existing.discount += b.discountAmount || 0;
      monthMap.set(monthKey, existing);
    });
    const sorted = Array.from(monthMap.values()).sort((a, b) => a.date.localeCompare(b.date));
    return sorted.length > 0
      ? sorted
      : [{ date: todayStr, label: 'Now', revenue: 0, tableRev: 0, cafeRev: 0, discount: 0 }];
  }, [periodBills, period, todayStr]);

  // 2. Income Sources Breakdown (Snooker vs Pool vs Cafe vs Manual)
  const incomeBreakdownData = useMemo(() => {
    let snooker = 0;
    let pool = 0;
    let cafe = 0;
    let manual = 0;

    periodBills.forEach((b) => {
      const tableInfo = tables.find(
        (t) => t.id === b.tableId || t.name.toLowerCase() === (b.tableName || '').toLowerCase()
      );
      if (b.isManualEntry) {
        manual += b.finalTotal || 0;
        return;
      }
      cafe += b.cafeCharge || 0;
      if (tableInfo?.type === 'snooker' || (b.tableName || '').toLowerCase().includes('snooker')) {
        snooker += b.tableCharge || 0;
      } else if (tableInfo?.type === 'pool' || (b.tableName || '').toLowerCase().includes('pool')) {
        pool += b.tableCharge || 0;
      } else {
        manual += b.tableCharge || 0;
      }
    });

    return [
      { name: 'Snooker', value: snooker, color: '#22C55E' },
      { name: 'Pool', value: pool, color: '#F1F5F3' },
      { name: 'Cafe & POS', value: cafe, color: '#D97736' },
      { name: 'Manual / Other', value: manual, color: '#CBD5E1' },
    ];
  }, [periodBills, tables]);

  const totalIncomeBreakdown = useMemo(
    () => incomeBreakdownData.reduce((s, d) => s + d.value, 0),
    [incomeBreakdownData]
  );

  // 3. Payment Channels Donut Data
  const paymentChannelsData = useMemo(() => {
    const sums = { upi: 0, cash: 0, cardOrWallet: 0, split: 0 };
    periodBills.forEach((b) => {
      const net = b.status === 'partial' ? b.paidAmount || 0 : b.finalTotal || 0;
      if (b.paymentMethod === 'split' && Array.isArray(b.splitDetails) && b.splitDetails.length > 0) {
        b.splitDetails.forEach((share) => {
          if (share.method === 'upi') sums.upi += share.amount || 0;
          else if (share.method === 'cash') sums.cash += share.amount || 0;
          else sums.cardOrWallet += share.amount || 0;
        });
      } else if (b.paymentMethod === 'upi') {
        sums.upi += net;
      } else if (b.paymentMethod === 'cash') {
        sums.cash += net;
      } else if (b.paymentMethod === 'card' || b.paymentMethod === 'wallet') {
        sums.cardOrWallet += net;
      } else {
        sums.split += net;
      }
    });

    return [
      { name: 'UPI', value: sums.upi, color: '#22C55E' },
      { name: 'Cash', value: sums.cash, color: '#F1F5F3' },
      { name: 'Card / Wallet', value: sums.cardOrWallet, color: '#D97736' },
      { name: 'Other / Split', value: sums.split, color: '#CBD5E1' },
    ];
  }, [periodBills]);

  const totalPaymentChannels = useMemo(
    () => paymentChannelsData.reduce((s, d) => s + d.value, 0),
    [paymentChannelsData]
  );

  // 4. Table Utilization & Revenue across all 6 tables (P1-P3, S1-S3)
  const sixTablesChartData = useMemo(() => {
    return tables.map((table) => {
      const tblBills = periodBills.filter(
        (b) => b.tableId === table.id || b.tableName?.toLowerCase() === table.name.toLowerCase()
      );
      const revenue = tblBills.reduce(
        (s, b) => s + (b.status === 'partial' ? b.paidAmount || 0 : b.finalTotal || 0),
        0
      );
      const tblSessions = periodSessions.filter(
        (s) => s.tableId === table.id || s.tableName?.toLowerCase() === table.name.toLowerCase()
      );
      const minutes = tblSessions.reduce(
        (s, sess) => s + Math.round(calculateElapsedSeconds(sess) / 60),
        0
      );

      return {
        code: table.shortCode,
        name: table.name,
        revenue,
        sessions: tblSessions.length,
        minutes,
        value: tableMetric === 'revenue' ? revenue : tableMetric === 'sessions' ? tblSessions.length : minutes,
      };
    });
  }, [tables, periodBills, periodSessions, tableMetric, tickCounter]);

  // 5. Daily Stock Consumption & Top Selling Cafe Items (consolidated from InventoryManager)
  const consumptionRows = useMemo(() => {
    const map = new Map<
      string,
      { id: string; name: string; category: string; todaySold: number; periodSold: number; totalSold: number; currentStock: number; unit: string }
    >();
    for (const item of menu) {
      map.set(item.id, {
        id: item.id,
        name: item.name,
        category: item.category,
        todaySold: 0,
        periodSold: 0,
        totalSold: 0,
        currentStock: item.stockQuantity ?? 0,
        unit: item.unit || 'pcs',
      });
    }
    for (const txn of inventoryTransactions) {
      if (txn.type !== 'sale') continue;
      const sold = Math.abs(txn.quantityDelta);
      const entry = map.get(txn.menuItemId) || {
        id: txn.menuItemId,
        name: txn.itemName,
        category: txn.category,
        todaySold: 0,
        periodSold: 0,
        totalSold: 0,
        currentStock: 0,
        unit: 'pcs',
      };
      const ds = getLocalDateString(txn.timestamp);
      entry.totalSold += sold;
      if (ds === todayStr) entry.todaySold += sold;
      if (ds >= startStr && ds <= todayStr) entry.periodSold += sold;
      map.set(txn.menuItemId, entry);
    }
    return Array.from(map.values()).sort(
      (a, b) => b.periodSold - a.periodSold || b.todaySold - a.todaySold || b.totalSold - a.totalSold
    );
  }, [menu, inventoryTransactions, todayStr, startStr]);

  const topConsumedChartData = useMemo(
    () =>
      consumptionRows
        .filter((r) => r.periodSold > 0 || r.totalSold > 0)
        .slice(0, 6)
        .map((r) => ({
          name: r.name.length > 12 ? `${r.name.slice(0, 11)}…` : r.name,
          fullName: r.name,
          sold: r.periodSold || r.totalSold,
        })),
    [consumptionRows]
  );

  // 6. Peak Hours Activity (Bookings + Sessions distribution across operating hours)
  const peakHoursData = useMemo(() => {
    const slots = [
      { label: '10-12p', start: 10, end: 12, count: 0 },
      { label: '12-2p', start: 12, end: 14, count: 0 },
      { label: '2-4p', start: 14, end: 16, count: 0 },
      { label: '4-6p', start: 16, end: 18, count: 0 },
      { label: '6-8p', start: 18, end: 20, count: 0 },
      { label: '8-10p', start: 20, end: 22, count: 0 },
      { label: '10p+', start: 22, end: 24, count: 0 },
    ];

    periodSessions.forEach((s) => {
      const h = new Date(s.startTime).getHours();
      const slot = slots.find((sl) => h >= sl.start && h < sl.end);
      if (slot) slot.count += 1;
    });

    bookings.forEach((b) => {
      if (b.status === 'cancelled') return;
      if (b.bookingDate < startStr || b.bookingDate > todayStr) return;
      const h = parseInt((b.startTime || '0').split(':')[0], 10);
      const slot = slots.find((sl) => h >= sl.start && h < sl.end);
      if (slot) slot.count += 1;
    });

    return slots;
  }, [periodSessions, bookings, startStr, todayStr]);

  return (
    <div className="space-y-5">
      {/* Branded Analytics Header Card */}
      <div className="bg-[#161B19] border border-[#26302C] rounded-[14px] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
        <div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#155D43]/20 border border-[#2C3732] text-[#F1F5F3] text-[11px] font-semibold uppercase tracking-wider mb-1.5">
            Live Cafe Intelligence
          </span>
          <h2 className="text-[20px] sm:text-[22px] font-bold text-[#F1F5F3] tracking-[-0.02em]">
            Performance &amp; Cafe Analytics
          </h2>
          <p className="text-[13px] text-[#9AA8A1] mt-0.5">
            Consolidated revenue trends, table utilization, payment mix, and stock consumption
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Sub-view switcher */}
          <div className="inline-flex bg-[#1D2421] border border-[#26302C] rounded-[10px] p-1">
            <button
              type="button"
              onClick={() => setAnalyticsSubView('overview')}
              className={`px-3 py-1.5 rounded-[7px] text-[12px] font-semibold transition-colors ${
                analyticsSubView === 'overview'
                  ? 'bg-[#155D43] text-[#F1F5F3]'
                  : 'text-[#F1F5F3] hover:bg-[#155D43]/18'
              }`}
            >
              Analytics Overview
            </button>
            <button
              type="button"
              onClick={() => setAnalyticsSubView('table-usage')}
              className={`px-3 py-1.5 rounded-[7px] text-[12px] font-semibold transition-colors ${
                analyticsSubView === 'table-usage'
                  ? 'bg-[#155D43] text-[#F1F5F3]'
                  : 'text-[#F1F5F3] hover:bg-[#155D43]/18'
              }`}
            >
              Table Usage &amp; Cloth Care
            </button>
          </div>

          {/* Period Selector */}
          <div className="relative">
            <select
              aria-label="Analytics Period"
              value={period}
              onChange={(e) => setPeriod(e.target.value as AnalyticsPeriod)}
              className="appearance-none h-[38px] pl-3.5 pr-8 rounded-[10px] bg-[#155D43] hover:bg-[#1B7354] border border-[#22C55E]/50 text-[#FFFFFF] text-[12px] font-semibold cursor-pointer focus:outline-none transition-colors"
            >
              {(Object.keys(PERIOD_LABELS) as AnalyticsPeriod[]).map((key) => (
                <option key={key} value={key} className="bg-[#161B19] text-[#F1F5F3]">
                  {PERIOD_LABELS[key]}
                </option>
              ))}
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-[#FFFFFF] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>
        </div>
      </div>

      {analyticsSubView === 'table-usage' ? (
        <AdminTableUsageTracker />
      ) : (
        <>
          {/* Row 1: 4 Branded KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* KPI 1: Customers */}
            <div className={CARD_STYLE}>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[12px] font-semibold text-[#9AA8A1]">
                  <span className="w-7 h-7 rounded-[8px] bg-[#155D43]/22 text-[#4ADE80] flex items-center justify-center">
                    <Users className="w-3.5 h-3.5" />
                  </span>
                  <span>Customers</span>
                </div>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-[6px] bg-[#1D2421] text-[#4ADE80]">
                  CRM
                </span>
              </div>
              <div className="mt-3 flex items-baseline justify-between gap-2 flex-wrap">
                <span className="text-[26px] font-bold text-[#F1F5F3] tabular-nums tracking-[-0.02em]">
                  {customers.length}
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#9AA8A1]">
                  {customerDelta.hasComparison ? (
                    <>
                      {customerDelta.isPositive ? (
                        <TrendingUp className="w-3 h-3 text-[#4ADE80]" />
                      ) : (
                        <TrendingDown className="w-3 h-3 text-[#E07A2F]" />
                      )}
                      <span className="text-[#4ADE80] font-semibold">{customerDelta.label}</span>
                      <span>{activeCustomersCount} active</span>
                    </>
                  ) : (
                    <span className="text-[#4ADE80] font-medium">{activeCustomersCount} billed</span>
                  )}
                </span>
              </div>
            </div>

            {/* KPI 2: Inventory Stock Value */}
            <div className={CARD_STYLE}>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[12px] font-semibold text-[#9AA8A1]">
                  <span className="w-7 h-7 rounded-[8px] bg-[#E07A2F]/16 text-[#F29D5C] flex items-center justify-center">
                    <Wallet className="w-3.5 h-3.5" />
                  </span>
                  <span>Stock Cost Value</span>
                </div>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-[6px] bg-[#1D2421] text-[#F29D5C]">
                  Cost
                </span>
              </div>
              <div className="mt-3 flex items-baseline justify-between gap-2 flex-wrap">
                <span className="text-[26px] font-bold text-[#F1F5F3] tabular-nums tracking-[-0.02em]">
                  {formatINR(stockCostValue)}
                </span>
                <span
                  className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-[6px] ${
                    lowStockItems.length > 0
                      ? 'bg-[#EF4444]/12 text-[#FCA5A5]'
                      : 'bg-[#155D43]/20 text-[#4ADE80]'
                  }`}
                >
                  {lowStockItems.length > 0 ? `${lowStockItems.length} low stock` : 'Stock healthy'}
                </span>
              </div>
            </div>

            {/* KPI 3: Revenue (Featured Sage Green Card) */}
            <div className="bg-[#155D43] border border-[#2B3B58] rounded-[14px] p-5 shadow-sm text-[#FFFFFF]">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[12px] font-semibold text-[#FFFFFF]/90">
                  <span className="w-7 h-7 rounded-[8px] bg-[#161B19] text-[#F1F5F3] flex items-center justify-center">
                    <IndianRupee className="w-3.5 h-3.5" />
                  </span>
                  <span>Revenue ({PERIOD_LABELS[period]})</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={toggleRevenueVisibility}
                    title={isRevenueHidden ? 'Show total revenue' : 'Hide total revenue'}
                    aria-label={isRevenueHidden ? 'Show total revenue' : 'Hide total revenue'}
                    className="w-7 h-7 rounded-[7px] bg-[#161B19]/20 hover:bg-[#161B19]/30 border border-[#FFFFFF]/35 text-[#FFFFFF] flex items-center justify-center transition-colors"
                  >
                    {isRevenueHidden ? <EyeOff className="w-3.5 h-3.5 text-[#FFFFFF]" /> : <Eye className="w-3.5 h-3.5 text-[#FFFFFF]" />}
                  </button>
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded-[6px] bg-[#E07A2F] text-[#FFFFFF]">
                    Live
                  </span>
                </div>
              </div>
              <div className="mt-3 flex items-baseline justify-between gap-2 flex-wrap">
                <span className="text-[26px] font-bold text-[#FFFFFF] tabular-nums tracking-[-0.02em]">
                  {isRevenueHidden ? '₹ ••••••' : formatINR(periodRevenue)}
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#FFFFFF]/90">
                  {revenueDelta.hasComparison ? (
                    <>
                      {revenueDelta.isPositive ? (
                        <TrendingUp className="w-3 h-3 text-[#FFFFFF]" />
                      ) : (
                        <TrendingDown className="w-3 h-3 text-[#FFFFFF]" />
                      )}
                      <span className="font-semibold">{revenueDelta.label}</span>
                      <span>vs prior</span>
                    </>
                  ) : (
                    <span className="font-semibold">{periodBills.length} bills</span>
                  )}
                </span>
              </div>
            </div>

            {/* KPI 4: Cafe Products & Units Sold */}
            <div className={CARD_STYLE}>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[12px] font-semibold text-[#9AA8A1]">
                  <span className="w-7 h-7 rounded-[8px] bg-[#1D2421] border border-[#26302C] text-[#4ADE80] flex items-center justify-center">
                    <Package className="w-3.5 h-3.5" />
                  </span>
                  <span>Products &amp; Units Sold</span>
                </div>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-[6px] bg-[#1D2421] text-[#4ADE80]">
                  POS
                </span>
              </div>
              <div className="mt-3 flex items-baseline justify-between gap-2 flex-wrap">
                <span className="text-[26px] font-bold text-[#F1F5F3] tabular-nums tracking-[-0.02em]">
                  {menu.length}
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#9AA8A1]">
                  <span className="text-[#4ADE80] font-semibold">{unitsSoldInPeriod} sold</span>
                  <span>in period</span>
                </span>
              </div>
            </div>
          </div>

          {/* Row 2: 3-Chart Bento Row */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Revenue Trend AreaChart */}
            <div className={`${CARD_STYLE} lg:col-span-6 flex flex-col`}>
              <div className="flex items-center justify-between gap-2 mb-4 pb-2.5 border-b border-[#26302C]">
                <h3 className="text-[15px] font-semibold text-[#F1F5F3]">
                  Revenue Trend
                </h3>
                <span className="px-2.5 py-1 rounded-[8px] border border-[#26302C] bg-[#1D2421] text-[11px] font-semibold text-[#4ADE80]">
                  {PERIOD_LABELS[period]}
                </span>
              </div>
              <div className="h-[220px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={dailySeriesData} margin={{ top: 6, right: 8, left: -14, bottom: 0 }}>
                    <defs>
                      <linearGradient id="brkRevenueGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#22C55E" stopOpacity={0.28} />
                        <stop offset="95%" stopColor="#CBD5E1" stopOpacity={0.04} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#26302C" />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 11, fill: '#64748B' }}
                      axisLine={false}
                      tickLine={false}
                      interval="preserveStartEnd"
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: '#64748B' }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => (v >= 1000 ? `${Math.round(v / 1000)}K` : String(v))}
                    />
                    <Tooltip
                      contentStyle={CHART_TOOLTIP_STYLE}
                      itemStyle={{ color: '#F4F6FA' }}
                      formatter={(value) => [formatINR(Number(value ?? 0)), 'Revenue']}
                    />
                    <Area
                      type="monotone"
                      dataKey="revenue"
                      stroke="#22C55E"
                      strokeWidth={2.25}
                      fill="url(#brkRevenueGrad)"
                      activeDot={{ r: 5, fill: '#D97736', stroke: '#18202C', strokeWidth: 2 }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Income Sources Solid PieChart */}
            <div className={`${CARD_STYLE} lg:col-span-3 flex flex-col justify-between`}>
              <div className="flex items-center justify-between gap-2 mb-2 pb-2.5 border-b border-[#26302C]">
                <h3 className="text-[15px] font-semibold text-[#F1F5F3]">Income Mix</h3>
                <span className="px-2 py-0.5 rounded-[7px] border border-[#26302C] bg-[#1D2421] text-[11px] font-semibold text-[#4ADE80]">
                  {PERIOD_LABELS[period]}
                </span>
              </div>

              <div className="h-[160px] w-full flex items-center justify-center">
                {totalIncomeBreakdown === 0 ? (
                  <div className="text-[12px] text-[#9AA8A1] bg-[#1D2421] px-3 py-2 rounded-[8px]">
                    No income recorded yet
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={incomeBreakdownData.filter((d) => d.value > 0)}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        outerRadius={66}
                        stroke="#FFFFFF"
                        strokeWidth={1.5}
                      >
                        {incomeBreakdownData
                          .filter((d) => d.value > 0)
                          .map((entry) => (
                            <Cell key={entry.name} fill={entry.color} />
                          ))}
                      </Pie>
                      <Tooltip
                        contentStyle={CHART_TOOLTIP_STYLE}
                        itemStyle={{ color: '#F4F6FA' }}
                        formatter={(val) => formatINR(Number(val ?? 0))}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </div>

              <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 pt-2 border-t border-[#26302C]">
                {incomeBreakdownData.map((item) => (
                  <div key={item.name} className="flex items-center gap-1.5 text-[11px] font-medium text-[#9AA8A1] min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: item.color }}
                    />
                    <span className="truncate">{item.name}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Payment Channels Donut PieChart */}
            <div className={`${CARD_STYLE} lg:col-span-3 flex flex-col justify-between`}>
              <div className="flex items-center justify-between gap-2 mb-2 pb-2.5 border-b border-[#26302C]">
                <h3 className="text-[15px] font-semibold text-[#F1F5F3]">Payments</h3>
                <span className="px-2 py-0.5 rounded-[7px] border border-[#26302C] bg-[#1D2421] text-[11px] font-semibold text-[#4ADE80]">
                  {PERIOD_LABELS[period]}
                </span>
              </div>

              <div className="h-[160px] w-full relative flex items-center justify-center">
                {totalPaymentChannels === 0 ? (
                  <div className="text-[12px] text-[#9AA8A1] bg-[#1D2421] px-3 py-2 rounded-[8px]">
                    No payments recorded
                  </div>
                ) : (
                  <>
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={paymentChannelsData.filter((d) => d.value > 0)}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          innerRadius={44}
                          outerRadius={66}
                          paddingAngle={2}
                          stroke="none"
                        >
                          {paymentChannelsData
                            .filter((d) => d.value > 0)
                            .map((entry) => (
                              <Cell key={entry.name} fill={entry.color} />
                            ))}
                        </Pie>
                        <Tooltip
                          contentStyle={CHART_TOOLTIP_STYLE}
                          itemStyle={{ color: '#F4F6FA' }}
                          formatter={(val) => formatINR(Number(val ?? 0))}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                      <span className="text-[10px] font-medium text-[#9AA8A1]">Total</span>
                      <span className="text-[13px] font-bold text-[#F1F5F3] tabular-nums">
                        ₹{formatCompactMetric(totalPaymentChannels)}
                      </span>
                    </div>
                  </>
                )}
              </div>

              <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 pt-2 border-t border-[#26302C]">
                {paymentChannelsData.map((item) => (
                  <div key={item.name} className="flex items-center gap-1.5 text-[11px] font-medium text-[#9AA8A1] min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: item.color }}
                    />
                    <span className="truncate">{item.name}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Row 3: 2-Chart Row */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* 6-Table Performance BarChart */}
            <div className={`${CARD_STYLE} lg:col-span-6`}>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4 pb-2.5 border-b border-[#26302C]">
                <div>
                  <h3 className="text-[15px] font-semibold text-[#F1F5F3]">
                    Table Performance (6 Tables)
                  </h3>
                  <p className="text-[11px] text-[#9AA8A1]">
                    Pool Tables P1–P3 &amp; Snooker Tables S1–S3
                  </p>
                </div>
                <div className="inline-flex rounded-[8px] border border-[#26302C] p-0.5 bg-[#1D2421]">
                  {(['revenue', 'sessions', 'minutes'] as TableMetric[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setTableMetric(m)}
                      className={`px-2.5 py-1 rounded-[6px] text-[11px] font-semibold capitalize transition-colors ${
                        tableMetric === m
                          ? 'bg-[#155D43] text-[#F1F5F3]'
                          : 'text-[#9AA8A1] hover:text-[#F1F5F3]'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              <div className="h-[220px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={sixTablesChartData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#26302C" />
                    <XAxis
                      dataKey="code"
                      tick={{ fontSize: 12, fill: '#18202C', fontWeight: 600 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: '#64748B' }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) =>
                        tableMetric === 'revenue' && v >= 1000 ? `${Math.round(v / 1000)}K` : String(v)
                      }
                    />
                    <Tooltip
                      contentStyle={CHART_TOOLTIP_STYLE}
                      itemStyle={{ color: '#F4F6FA' }}
                      formatter={(val, _name, item) => {
                        const n = Number(val ?? 0);
                        const label =
                          tableMetric === 'revenue'
                            ? formatINR(n)
                            : tableMetric === 'sessions'
                            ? `${n} sessions`
                            : `${n} mins`;
                        return [label, item?.payload?.name || 'Table'];
                      }}
                    />
                    <Bar dataKey="value" fill="#22C55E" radius={[8, 8, 4, 4]} maxBarSize={42} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Table vs Cafe vs Discounts Multi-Series Area Chart */}
            <div className={`${CARD_STYLE} lg:col-span-6`}>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4 pb-2.5 border-b border-[#26302C]">
                <div>
                  <h3 className="text-[15px] font-semibold text-[#F1F5F3]">
                    Table vs Cafe Revenue
                  </h3>
                  <p className="text-[11px] text-[#9AA8A1]">
                    Compare game time income against cafe sales and discounts
                  </p>
                </div>
                <div className="flex items-center gap-3 text-[11px] font-medium text-[#9AA8A1]">
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#155D43]" /> Table
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#E07A2F]" /> Cafe
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#155D43]/24" /> Discount
                  </span>
                </div>
              </div>

              <div className="h-[220px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={dailySeriesData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                    <defs>
                      <linearGradient id="brkTableGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#22C55E" stopOpacity={0.25} />
                        <stop offset="95%" stopColor="#22C55E" stopOpacity={0.02} />
                      </linearGradient>
                      <linearGradient id="brkCafeGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#D97736" stopOpacity={0.28} />
                        <stop offset="95%" stopColor="#D97736" stopOpacity={0.02} />
                      </linearGradient>
                      <linearGradient id="brkDiscGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#CBD5E1" stopOpacity={0.25} />
                        <stop offset="95%" stopColor="#CBD5E1" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#26302C" />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 11, fill: '#64748B' }}
                      axisLine={false}
                      tickLine={false}
                      interval="preserveStartEnd"
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: '#64748B' }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => (v >= 1000 ? `${Math.round(v / 1000)}K` : String(v))}
                    />
                    <Tooltip
                      contentStyle={CHART_TOOLTIP_STYLE}
                      itemStyle={{ color: '#F4F6FA' }}
                      formatter={(val, name) => [
                        formatINR(Number(val ?? 0)),
                        name === 'tableRev' ? 'Table Revenue' : name === 'cafeRev' ? 'Cafe Sales' : 'Discounts',
                      ]}
                    />
                    <Area type="monotone" dataKey="tableRev" stroke="#22C55E" strokeWidth={2.2} fill="url(#brkTableGrad)" />
                    <Area type="monotone" dataKey="cafeRev" stroke="#D97736" strokeWidth={2.2} fill="url(#brkCafeGrad)" />
                    <Area type="monotone" dataKey="discount" stroke="#9AA8A1" strokeWidth={1.75} fill="url(#brkDiscGrad)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Row 4: Consolidated Stock Consumption Analytics + Peak Hours Activity */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Cafe Stock Consumption & Top Sellers */}
            <div className={`${CARD_STYLE} lg:col-span-7 space-y-4`}>
              <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#26302C]">
                <div className="flex items-center gap-2.5">
                  <span className="w-8 h-8 rounded-[8px] bg-[#155D43] text-[#E07A2F] flex items-center justify-center">
                    <Coffee className="w-4 h-4" />
                  </span>
                  <div>
                    <h3 className="text-[15px] font-semibold text-[#F1F5F3]">
                      Stock Consumption &amp; Top Sellers
                    </h3>
                    <p className="text-[11px] text-[#9AA8A1]">
                      Daily and period-wide cafe product movement
                    </p>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-[7px] bg-[#1D2421] border border-[#26302C] text-[11px] font-semibold text-[#4ADE80]">
                  {consumptionRows.length} tracked items
                </span>
              </div>

              {topConsumedChartData.length > 0 && (
                <div className="h-[150px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={topConsumedChartData} margin={{ top: 4, right: 8, left: -18, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#26302C" />
                      <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} allowDecimals={false} />
                      <Tooltip
                        contentStyle={CHART_TOOLTIP_STYLE}
                        itemStyle={{ color: '#F4F6FA' }}
                        formatter={(val, _n, item) => [`${val ?? 0} units`, item?.payload?.fullName || 'Sold']}
                      />
                      <Bar dataKey="sold" fill="#D97736" radius={[6, 6, 3, 3]} maxBarSize={36} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}

              <div className="overflow-x-auto border border-[#26302C] rounded-[10px]">
                <table className="w-full text-left border-collapse text-[12px]">
                  <thead>
                    <tr className="bg-[#1D2421] border-b border-[#26302C] text-[11px] uppercase tracking-wider text-[#F1F5F3]">
                      <th className="py-2.5 px-3 font-semibold">Item</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Today Sold</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Period Sold</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Stock Left</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#232B28]">
                    {consumptionRows.slice(0, 6).map((row) => (
                      <tr key={row.id} className="hover:bg-[#1D2421]/70">
                        <td className="py-2 px-3">
                          <span className="font-medium text-[#F1F5F3]">{row.name}</span>
                          <span className="ml-1.5 text-[11px] text-[#9AA8A1] capitalize">({row.category})</span>
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold text-[#4ADE80]">
                          {row.todaySold}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-[#F1F5F3]">
                          {row.periodSold}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-[#9AA8A1]">
                          {row.currentStock} {row.unit}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Peak Hours Activity + Quick Table Tracker Jump */}
            <div className={`${CARD_STYLE} lg:col-span-5 flex flex-col justify-between gap-4`}>
              <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#26302C]">
                <div className="flex items-center gap-2.5">
                  <span className="w-8 h-8 rounded-[8px] bg-[#155D43] text-[#E07A2F] flex items-center justify-center">
                    <Clock className="w-4 h-4" />
                  </span>
                  <div>
                    <h3 className="text-[15px] font-semibold text-[#F1F5F3]">Peak Hours</h3>
                    <p className="text-[11px] text-[#9AA8A1]">Sessions &amp; bookings by time slot</p>
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded-[7px] border border-[#26302C] bg-[#1D2421] text-[11px] font-semibold text-[#4ADE80]">
                  {PERIOD_LABELS[period]}
                </span>
              </div>

              <div className="h-[220px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={peakHoursData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#26302C" />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} allowDecimals={false} />
                    <Tooltip
                      contentStyle={CHART_TOOLTIP_STYLE}
                      itemStyle={{ color: '#F4F6FA' }}
                      formatter={(val) => [`${val ?? 0} bookings/sessions`, 'Activity']}
                    />
                    <Bar dataKey="count" fill="#CBD5E1" radius={[7, 7, 3, 3]} maxBarSize={32} />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="p-3.5 rounded-[10px] bg-[#1D2421] border border-[#26302C] flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Activity className="w-4 h-4 text-[#4ADE80] shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[12px] font-semibold text-[#F1F5F3]">Detailed Cloth Wear &amp; Usage Logs</div>
                    <div className="text-[11px] text-[#9AA8A1] truncate">
                      Inspect daily table minutes, ironing schedules, and wear levels
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setAnalyticsSubView('table-usage')}
                  className="px-3.5 py-2 rounded-[8px] bg-[#155D43] hover:bg-[#1B7354] text-[#F1F5F3] text-[12px] font-semibold shrink-0 transition-colors"
                >
                  Open Tracker
                </button>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
