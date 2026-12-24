/* Brex Design System – High Contrast, Geometric Inter, Deep Green & Subtle Orange, Solid Surfaces */

import React, { useState, useMemo } from 'react';
import { useBilling } from '../../context/BillingContext';
import { useTables } from '../../context/TableContext';
import { useCustomers } from '../../context/CustomerContext';
import { useAuth } from '../../context/AuthContext';
import { BRANCHES } from '../../config/branches';
import { loadFromBranchStorage } from '../../utils/storage';
import { TableSession } from '../../types/table.types';
import { Customer } from '../../types/customer.types';
import { calculateElapsedSeconds } from '../../utils/timer';
import {
  formatINR,
  getBillDateString,
  getOperatingDateString,
  formatFriendlyDate,
} from '../../utils/formatters';
import { CountUpNumber } from '../../components/ui/CountUpNumber';
import {
  CreditCard,
  Banknote,
  QrCode,
  Wallet,
  Printer,
  ShieldCheck,
  Calendar,
  Coffee,
  CheckCircle2,
  Clock,
  Layers,
  Search,
  Eye,
  EyeOff,
  Building2,
  AlertCircle,
  Users,
  Activity,
} from 'lucide-react';
import { useRevenueVisibility } from '../../hooks/useRevenueVisibility';
import { Button } from '../../components/ui/Button';
import { Bill } from '../../types/billing.types';

interface DailyRevenueRecord {
  dateStr: string; // YYYY-MM-DD
  isToday: boolean;
  totalGross: number;
  totalCollected: number;
  outstandingTotal: number;
  outstandingCount: number;
  tableRevenue: number;
  cafeRevenue: number;
  discounts: number;
  gst: number;
  billCount: number;
  cashTotal: number;
  upiTotal: number;
  cardTotal: number;
  walletTotal: number;
  bills: Bill[];
}

function getBillCollectedAndDue(b: Bill): { paid: number; due: number } {
  const paid =
    typeof b.paidAmount === 'number'
      ? Math.max(0, Math.min(b.finalTotal, b.paidAmount))
      : b.status === 'settled'
      ? Math.max(0, b.finalTotal)
      : 0;
  const due =
    typeof b.balanceDue === 'number'
      ? Math.max(0, b.balanceDue)
      : Math.max(0, b.finalTotal - paid);
  return { paid, due };
}

function accumulatePaymentChannels(billList: Bill[]): {
  cashTotal: number;
  upiTotal: number;
  cardTotal: number;
  walletTotal: number;
  collectedTotal: number;
  outstandingTotal: number;
  outstandingCount: number;
} {
  let cashTotal = 0;
  let upiTotal = 0;
  let cardTotal = 0;
  let walletTotal = 0;
  let collectedTotal = 0;
  let outstandingTotal = 0;
  let outstandingCount = 0;

  for (const b of billList) {
    const { paid, due } = getBillCollectedAndDue(b);
    collectedTotal += paid;
    if (due > 0) {
      outstandingTotal += due;
      outstandingCount += 1;
    }
    if (paid <= 0) continue;

    if (b.paymentMethod === 'cash') cashTotal += paid;
    else if (b.paymentMethod === 'upi') upiTotal += paid;
    else if (b.paymentMethod === 'card') cardTotal += paid;
    else if (b.paymentMethod === 'wallet') walletTotal += paid;
    else if (b.paymentMethod === 'split' && b.splitDetails && b.splitDetails.length > 0) {
      const shareSum = b.splitDetails.reduce((s, x) => s + Math.max(0, Number(x.amount) || 0), 0);
      const scale = shareSum > paid && shareSum > 0 ? paid / shareSum : 1;
      for (const s of b.splitDetails) {
        const amt = Math.round(Math.max(0, Number(s.amount) || 0) * scale * 100) / 100;
        if (s.method === 'cash') cashTotal += amt;
        else if (s.method === 'upi') upiTotal += amt;
        else if (s.method === 'card') cardTotal += amt;
        else if (s.method === 'wallet') walletTotal += amt;
      }
    }
  }
  const r2 = (v: number) => Math.round(v * 100) / 100;
  return {
    cashTotal: r2(cashTotal),
    upiTotal: r2(upiTotal),
    cardTotal: r2(cardTotal),
    walletTotal: r2(walletTotal),
    collectedTotal: r2(collectedTotal),
    outstandingTotal: r2(outstandingTotal),
    outstandingCount,
  };
}

function computeSessionUsage(
  sessionList: TableSession[],
  tableCount: number,
  dateFilter?: string,
  branchId?: string
) {
  const valid = sessionList.filter((s) => {
    if (!s || s.isDeleted) return false;
    if (!dateFilter) return true;
    return getOperatingDateString(s.startTime, branchId) === dateFilter;
  });
  let poolSessions = 0;
  let snookerSessions = 0;
  let poolMinutes = 0;
  let snookerMinutes = 0;
  for (const s of valid) {
    const secs =
      typeof s.elapsedSecondsBilled === 'number' && s.elapsedSecondsBilled >= 0
        ? s.elapsedSecondsBilled
        : calculateElapsedSeconds(s);
    const mins = Math.max(0, Math.round(secs / 60));
    if (s.tableType === 'snooker') {
      snookerSessions += 1;
      snookerMinutes += mins;
    } else {
      poolSessions += 1;
      poolMinutes += mins;
    }
  }
  const shiftHours = branchId === 'katraj' ? 16 : 12; // Katraj operates 12 PM – 4 AM (16h); Gangadham/Camp 12h
  const distinctDays = dateFilter
    ? 1
    : Math.max(1, new Set(valid.map((s) => getOperatingDateString(s.startTime, branchId))).size);
  const capacityMins = Math.max(1, tableCount) * shiftHours * 60 * distinctDays;
  const utilizationPct = Math.min(100, Math.round(((poolMinutes + snookerMinutes) / capacityMins) * 100));
  return {
    totalSessions: valid.length,
    poolSessions,
    snookerSessions,
    poolMinutes,
    snookerMinutes,
    utilizationPct,
    shiftHours,
  };
}

export const RevenueReports: React.FC = () => {
  const { bills } = useBilling();
  const { sessions, tables } = useTables();
  const { customers } = useCustomers();
  const { currentUser, isAdmin, isSuperAdmin, activeBranchId, activeBranch } = useAuth();
  const { isRevenueHidden, toggleRevenueVisibility } = useRevenueVisibility();

  // Top-level View Option: 'per_day' | 'overall'
  const [reportView, setReportView] = useState<'per_day' | 'overall'>('per_day');
  // Super Admin only: separate active branch report vs consolidated 3-branch report
  const [branchScope, setBranchScope] = useState<'active' | 'consolidated'>('active');
  const isConsolidated = isSuperAdmin && branchScope === 'consolidated';

  // Selected date in Daily Breakdown (uses branch operating day: 12 PM – 4 AM IST for Katraj)
  const todayStr = getOperatingDateString(new Date(), activeBranchId);
  const [selectedLedgerDate, setSelectedLedgerDate] = useState<string>(todayStr);
  const [ledgerSearch, setLedgerSearch] = useState<string>('');

  const scopedData = useMemo(() => {
    if (!isConsolidated) {
      return {
        bills,
        sessions,
        customers,
        tableCount: Math.max(6, tables.length),
      };
    }
    const allBills: Bill[] = [];
    const allSessions: TableSession[] = [];
    const allCustomers: Customer[] = [];
    let totalTables = 0;
    for (const br of BRANCHES) {
      if (br.id === activeBranchId) {
        allBills.push(...bills);
        allSessions.push(...sessions);
        allCustomers.push(...customers);
        totalTables += Math.max(6, tables.length);
      } else {
        const bBills = loadFromBranchStorage<Bill[]>(br.id, 'bills', []);
        const bSessions = loadFromBranchStorage<TableSession[]>(br.id, 'sessions', []);
        const bCusts = loadFromBranchStorage<Customer[]>(br.id, 'customers', []);
        const bTables = loadFromBranchStorage<unknown[]>(br.id, 'tables', []);
        if (Array.isArray(bBills)) allBills.push(...bBills);
        if (Array.isArray(bSessions)) allSessions.push(...bSessions);
        if (Array.isArray(bCusts)) allCustomers.push(...bCusts);
        totalTables += Array.isArray(bTables) && bTables.length > 0 ? bTables.length : 6;
      }
    }
    return {
      bills: allBills,
      sessions: allSessions,
      customers: allCustomers,
      tableCount: Math.max(6, totalTables),
    };
  }, [isConsolidated, bills, sessions, customers, tables.length, activeBranchId]);

  const branchBreakdown = useMemo(() => {
    if (!isConsolidated) return [];
    const dateFilter = reportView === 'per_day' ? selectedLedgerDate : undefined;
    return BRANCHES.map((br) => {
      const bBills = (
        br.id === activeBranchId
          ? bills
          : loadFromBranchStorage<Bill[]>(br.id, 'bills', [])
      ).filter(
        (b) =>
          !b.isDeleted &&
          b.status !== 'voided' &&
          (!dateFilter || getBillDateString(b, br.id) === dateFilter)
      );
      const bSessions =
        br.id === activeBranchId
          ? sessions
          : loadFromBranchStorage<TableSession[]>(br.id, 'sessions', []);
      const ch = accumulatePaymentChannels(bBills);
      const usage = computeSessionUsage(Array.isArray(bSessions) ? bSessions : [], 6, dateFilter, br.id);
      const cafeSales = bBills.reduce((s, b) => s + b.cafeCharge, 0);
      return {
        branch: br,
        billCount: bBills.length,
        sessions: usage.totalSessions,
        cashTotal: ch.cashTotal,
        upiTotal: ch.upiTotal,
        cafeSales,
        outstandingTotal: ch.outstandingTotal,
        collectedTotal: ch.collectedTotal,
      };
    });
  }, [isConsolidated, reportView, selectedLedgerDate, activeBranchId, bills, sessions]);

  // --- Aggregate Statistics (All-Time / Overall) ---
  const validBills = useMemo(
    () => scopedData.bills.filter((b) => !b.isDeleted && b.status !== 'voided'),
    [scopedData.bills]
  );

  const totalGrossRevenue = useMemo(
    () => validBills.reduce((sum, b) => sum + b.finalTotal, 0),
    [validBills]
  );
  const totalTableRevenue = useMemo(
    () => validBills.reduce((sum, b) => sum + b.tableCharge, 0),
    [validBills]
  );
  const totalCafeRevenue = useMemo(
    () => validBills.reduce((sum, b) => sum + b.cafeCharge, 0),
    [validBills]
  );
  const totalGstCollected = useMemo(
    () => validBills.reduce((sum, b) => sum + b.taxGstAmount, 0),
    [validBills]
  );
  const totalDiscountsGiven = useMemo(
    () => validBills.reduce((sum, b) => sum + b.discountAmount, 0),
    [validBills]
  );

  // All-time payment method totals (ACTUAL collected amounts, never unpaid totals!)
  const {
    cashTotal: overallCashTotal,
    upiTotal: overallUpiTotal,
    cardTotal: overallCardTotal,
    walletTotal: overallWalletTotal,
    collectedTotal: overallCollectedTotal,
    outstandingTotal: overallOutstandingTotal,
    outstandingCount: overallOutstandingCount,
  } = useMemo(() => accumulatePaymentChannels(validBills), [validBills]);

  const activeUsageMetrics = useMemo(
    () =>
      computeSessionUsage(
        scopedData.sessions,
        scopedData.tableCount,
        reportView === 'per_day' ? selectedLedgerDate : undefined,
        isConsolidated ? undefined : activeBranchId
      ),
    [scopedData.sessions, scopedData.tableCount, reportView, selectedLedgerDate, isConsolidated, activeBranchId]
  );

  const activeCustomerCount = useMemo(() => {
    if (reportView === 'overall') return scopedData.customers.length;
    const phones = new Set<string>();
    const names = new Set<string>();
    for (const b of validBills) {
      if (getBillDateString(b, b.branchId ?? activeBranchId) !== selectedLedgerDate) continue;
      if (b.customerPhone) phones.add(b.customerPhone.replace(/\D/g, ''));
      else if (b.customerName) names.add(b.customerName.toLowerCase().trim());
    }
    return phones.size + names.size;
  }, [reportView, scopedData.customers.length, validBills, selectedLedgerDate]);

  // --- Reactive Per-Day Grouping (Live Dynamic Updates) ---
  const dailyRecords: DailyRevenueRecord[] = useMemo(() => {
    const map = new Map<string, DailyRevenueRecord>();

    // Ensure today's entry always exists even if 0 bills yet
    map.set(todayStr, {
      dateStr: todayStr,
      isToday: true,
      totalGross: 0,
      totalCollected: 0,
      outstandingTotal: 0,
      outstandingCount: 0,
      tableRevenue: 0,
      cafeRevenue: 0,
      discounts: 0,
      gst: 0,
      billCount: 0,
      cashTotal: 0,
      upiTotal: 0,
      cardTotal: 0,
      walletTotal: 0,
      bills: [],
    });

    validBills.forEach((b) => {
      const d = getBillDateString(b, isConsolidated ? b.branchId : activeBranchId) || todayStr;
      let rec = map.get(d);
      if (!rec) {
        rec = {
          dateStr: d,
          isToday: d === todayStr,
          totalGross: 0,
          totalCollected: 0,
          outstandingTotal: 0,
          outstandingCount: 0,
          tableRevenue: 0,
          cafeRevenue: 0,
          discounts: 0,
          gst: 0,
          billCount: 0,
          cashTotal: 0,
          upiTotal: 0,
          cardTotal: 0,
          walletTotal: 0,
          bills: [],
        };
        map.set(d, rec);
      }
      rec.totalGross += b.finalTotal;
      rec.tableRevenue += b.tableCharge;
      rec.cafeRevenue += b.cafeCharge;
      rec.discounts += b.discountAmount;
      rec.gst += b.taxGstAmount;
      rec.billCount += 1;
      rec.bills.push(b);

      const ch = accumulatePaymentChannels([b]);
      rec.totalCollected += ch.collectedTotal;
      rec.outstandingTotal += ch.outstandingTotal;
      rec.outstandingCount += ch.outstandingCount;
      rec.cashTotal += ch.cashTotal;
      rec.upiTotal += ch.upiTotal;
      rec.cardTotal += ch.cardTotal;
      rec.walletTotal += ch.walletTotal;
    });

    // Sort descending by date
    return Array.from(map.values()).sort((a, b) => b.dateStr.localeCompare(a.dateStr));
  }, [validBills, todayStr]);

  // Today's live record
  const todayRecord = useMemo(
    () => dailyRecords.find((r) => r.isToday) || dailyRecords[0],
    [dailyRecords]
  );

  // Active ledger record being inspected in Per-Day view (defaults to today)
  const activeInspectRecord = useMemo(
    () => dailyRecords.find((r) => r.dateStr === selectedLedgerDate) || todayRecord,
    [dailyRecords, selectedLedgerDate, todayRecord]
  );

  // Filtered daily records for table
  const filteredDailyRecords = useMemo(() => {
    if (!ledgerSearch.trim()) return dailyRecords;
    const term = ledgerSearch.toLowerCase().trim();
    return dailyRecords.filter(
      (r) =>
        r.dateStr.includes(term) ||
        formatFriendlyDate(r.dateStr).toLowerCase().includes(term)
    );
  }, [dailyRecords, ledgerSearch]);

  const handlePrintReport = () => {
    window.print();
  };

  // Staff Security Guard: Never expose total revenue to staff
  if (!isAdmin) {
    return (
      <div className="bg-[#161B19] border border-[#26302C] rounded-[14px] p-8 text-center max-w-lg mx-auto my-12 shadow-sm">
        <div className="w-12 h-12 rounded-full bg-[#EF4444]/12 text-[#FCA5A5] flex items-center justify-center mx-auto mb-4 border border-[#EF4444]/30">
          <ShieldCheck className="w-6 h-6" aria-hidden="true" />
        </div>
        <h3 className="text-lg font-medium text-[#F1F5F3]">Executive Access Required</h3>
        <p className="text-xs text-[#9AA8A1] mt-2 leading-relaxed">
          Total revenue analytics and shift financial audits are restricted to Administrative Executives. Floor staff cannot view cumulative revenue totals.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Executive Header with View Option Switcher */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-[20px] sm:text-[22px] font-semibold text-[#F1F5F3]">
            {isConsolidated
              ? 'Consolidated Revenue & Reconciliation (All 3 Branches)'
              : `${activeBranch.shortName} · Revenue & Shift Reconciliation`}
          </h2>
          <p className="text-[13px] text-[#9AA8A1] mt-0.5">
            Actual cash/UPI collections, outstanding dues, Pool &amp; Snooker utilization, and shift audits
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          {isSuperAdmin && (
            <div className="inline-flex gap-1 p-1 bg-[#161B19] border border-[#26302C] rounded-[10px] text-[12px]">
              <button
                type="button"
                onClick={() => setBranchScope('active')}
                className={`min-h-[40px] px-3 py-1.5 rounded-[8px] transition-colors ${
                  branchScope === 'active'
                    ? 'bg-[#1D2421] text-[#F1F5F3] font-semibold border border-[#E07A2F]/45'
                    : 'text-[#9AA8A1] hover:text-[#F1F5F3]'
                }`}
              >
                {activeBranch.shortName}
              </button>
              <button
                type="button"
                onClick={() => setBranchScope('consolidated')}
                className={`min-h-[40px] px-3 py-1.5 rounded-[8px] flex items-center gap-1.5 transition-colors ${
                  branchScope === 'consolidated'
                    ? 'bg-[#E07A2F] text-[#0E1110] font-semibold'
                    : 'text-[#9AA8A1] hover:text-[#F1F5F3]'
                }`}
              >
                <Building2 className="w-3.5 h-3.5" aria-hidden="true" />
                All 3 Branches
              </button>
            </div>
          )}

          {/* Revenue View Switcher */}
          <div className="inline-flex gap-1 p-1 bg-[#161B19] border border-[#26302C] rounded-[10px] text-[12px]">
            <button
              type="button"
              onClick={() => {
                setReportView('per_day');
                setSelectedLedgerDate(todayStr);
              }}
              className={`min-h-[40px] px-3.5 py-1.5 rounded-[8px] flex items-center gap-1.5 transition-colors ${reportView === 'per_day'
                  ? 'bg-[#155D43] text-[#F1F5F3] font-semibold'
                  : 'text-[#9AA8A1] hover:text-[#F1F5F3]'
                }`}
            >
              Per-Day
            </button>
            <button
              type="button"
              onClick={() => setReportView('overall')}
              className={`min-h-[40px] px-3.5 py-1.5 rounded-[8px] flex items-center gap-1.5 transition-colors ${reportView === 'overall'
                  ? 'bg-[#155D43] text-[#F1F5F3] font-semibold'
                  : 'text-[#9AA8A1] hover:text-[#F1F5F3]'
                }`}
            >
              <Layers className="w-3.5 h-3.5" aria-hidden="true" />
              Overall
            </button>
          </div>

          <Button variant="secondary" size="md" onClick={handlePrintReport} icon={<Printer className="w-4 h-4" aria-hidden="true" />}>
            Print Audit
          </Button>
        </div>
      </div>

      {/* OPTION 1: PER-DAY REVENUE */}
      {reportView === 'per_day' && (
        <div className="space-y-6">
          {/* Date Status Banner */}
          <div className="bg-[#161B19] border border-[#26302C] rounded-[14px] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="text-[14px] font-medium text-[#F1F5F3]">
                {formatFriendlyDate(activeInspectRecord.dateStr)} {activeInspectRecord.isToday ? '(Today)' : ''}
              </div>
              <p className="text-[12px] text-[#9AA8A1] mt-0.5">
                {activeInspectRecord.isToday
                  ? 'Updating automatically as tables and food bills are settled.'
                  : `Inspecting historical ledger for ${formatFriendlyDate(activeInspectRecord.dateStr)}.`}
              </p>
            </div>

            {!activeInspectRecord.isToday && (
              <button
                type="button"
                onClick={() => setSelectedLedgerDate(todayStr)}
                className="min-h-[40px] px-3.5 bg-[#155D43] text-[#F1F5F3] hover:bg-[#1B7354] rounded-[8px] text-[12px] font-semibold flex items-center gap-1.5 transition-colors self-start sm:self-center"
              >
                <Clock className="w-3.5 h-3.5 text-[#E07A2F]" aria-hidden="true" /> Back to Today
              </button>
            )}
          </div>

          {/* 4 Primary Daily KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5 tcn-stagger">
            {/* Daily Card 1: Gross Revenue */}
            <div className="bg-[#161B19] border border-[#26302C] rounded-[14px] p-5 space-y-2">
              <div className="flex items-center justify-between text-[#9AA8A1]">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#9AA8A1]">
                  {activeInspectRecord.isToday ? "Today's Live Revenue" : "Day's Net Revenue"}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={toggleRevenueVisibility}
                    title={isRevenueHidden ? 'Show total revenue' : 'Hide total revenue'}
                    aria-label={isRevenueHidden ? 'Show total revenue' : 'Hide total revenue'}
                    className="w-8 h-8 rounded-[8px] border border-[#26302C] bg-[#1D2421] hover:border-[#22C55E]/50 text-[#F1F5F3] flex items-center justify-center transition-colors"
                  >
                    {isRevenueHidden ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                  <div className="w-8 h-8 rounded-[8px] bg-[#155D43] text-[#E07A2F] flex items-center justify-center">
                    <Banknote className="w-4 h-4" aria-hidden="true" />
                  </div>
                </div>
              </div>
              <div className="text-2xl sm:text-3xl font-mono tabular-nums slashed-zero font-bold text-[#F1F5F3]">
                {isRevenueHidden ? '₹ ••••••' : <CountUpNumber value={activeInspectRecord.totalCollected} formatter={formatINR} />}
              </div>
              <div className="text-[12px] text-[#4ADE80] font-semibold flex items-center gap-1 tabular-nums">
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                Collected across {activeInspectRecord.billCount} bills
                {activeInspectRecord.outstandingTotal > 0 ? ` · Gross ${formatINR(activeInspectRecord.totalGross)}` : ''}
              </div>
            </div>

            {/* Daily Card 2: Billiards & Snooker Play */}
            <div className="bg-[#161B19] border border-[#26302C] rounded-[14px] p-5 space-y-2">
              <div className="flex items-center justify-between text-[#9AA8A1]">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#9AA8A1]">
                  Table Game Play
                </span>
                <div className="w-8 h-8 rounded-[8px] bg-[#155D43]/22 text-[#4ADE80] flex items-center justify-center">
                  <Clock className="w-4 h-4" aria-hidden="true" />
                </div>
              </div>
              <div className="text-2xl sm:text-3xl font-mono tabular-nums slashed-zero font-bold text-[#4ADE80]">
                <CountUpNumber value={activeInspectRecord.tableRevenue} formatter={formatINR} />
              </div>
              <div className="text-[12px] text-[#9AA8A1] tabular-nums">
                {Math.round((activeInspectRecord.tableRevenue / (activeInspectRecord.totalGross || 1)) * 100)}% of day's intake
              </div>
            </div>

            {/* Daily Card 3: Snacks & Drinks */}
            <div className="bg-[#161B19] border border-[#26302C] rounded-[14px] p-5 space-y-2">
              <div className="flex items-center justify-between text-[#9AA8A1]">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#9AA8A1]">
                  Café &amp; Drinks Sales
                </span>
                <div className="w-8 h-8 rounded-[8px] bg-[#E07A2F]/16 text-[#F29D5C] flex items-center justify-center">
                  <Coffee className="w-4 h-4" aria-hidden="true" />
                </div>
              </div>
              <div className="text-2xl sm:text-3xl font-mono tabular-nums slashed-zero font-bold text-[#F1F5F3]">
                <CountUpNumber value={activeInspectRecord.cafeRevenue} formatter={formatINR} />
              </div>
              <div className="text-[12px] text-[#9AA8A1] tabular-nums">
                {Math.round((activeInspectRecord.cafeRevenue / (activeInspectRecord.totalGross || 1)) * 100)}% of day's intake
              </div>
            </div>

            {/* Daily Card 4: Discounts & Taxes */}
            <div className="bg-[#161B19] border border-[#26302C] rounded-[14px] p-5 space-y-2">
              <div className="flex items-center justify-between text-[#9AA8A1]">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#9AA8A1]">
                  Discounts &amp; GST
                </span>
                <div className="w-8 h-8 rounded-[8px] bg-[#1D2421] text-[#4ADE80] flex items-center justify-center border border-[#26302C]">
                  <CreditCard className="w-4 h-4" aria-hidden="true" />
                </div>
              </div>
              <div className="text-2xl sm:text-3xl font-mono tabular-nums slashed-zero font-bold text-[#F1F5F3]">
                <CountUpNumber value={activeInspectRecord.gst} formatter={formatINR} />
              </div>
              <div className="text-[12px] text-[#9AA8A1] tabular-nums">
                Discounts given: {formatINR(activeInspectRecord.discounts)}
              </div>
            </div>
          </div>

          {/* Daily Payment Channels Breakdown */}
          <div className="bg-[#161B19] border border-[#26302C] rounded-[8px] p-4 sm:p-6 shadow-[0px_2px_8px_rgba(0,0,0,0.06)] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[14px] font-medium text-[#F1F5F3] flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-[#4ADE80]" aria-hidden="true" /> Payment Channels ({formatFriendlyDate(activeInspectRecord.dateStr)})
              </h3>
              <span className="text-[12px] font-mono tabular-nums font-semibold text-[#4ADE80]">
                Collected: {formatINR(activeInspectRecord.totalCollected)}
                {activeInspectRecord.outstandingTotal > 0 && (
                  <span className="text-[#F29D5C] ml-2">
                    · Due: {formatINR(activeInspectRecord.outstandingTotal)}
                  </span>
                )}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="flex items-center justify-between p-3 bg-[#1D2421] rounded-[6px] border border-[#26302C]">
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-[4px] bg-[#155D43]/24 text-[#4ADE80] flex items-center justify-center">
                    <QrCode className="w-3.5 h-3.5" aria-hidden="true" />
                  </div>
                  <div>
                    <div className="text-[12px] font-semibold text-[#F1F5F3]">UPI &amp; QR</div>
                    <div className="text-[12px] text-[#9AA8A1]">Instant Bank</div>
                  </div>
                </div>
                <span className="font-mono tabular-nums font-bold text-xs text-[#F1F5F3]">
                  {formatINR(activeInspectRecord.upiTotal)}
                </span>
              </div>

              <div className="flex items-center justify-between p-3 bg-[#1D2421] rounded-[6px] border border-[#26302C]">
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-[4px] bg-[#1D2421] text-[#4ADE80] flex items-center justify-center">
                    <Banknote className="w-3.5 h-3.5" aria-hidden="true" />
                  </div>
                  <div>
                    <div className="text-[12px] font-semibold text-[#F1F5F3]">Cash Drawer</div>
                    <div className="text-[12px] text-[#9AA8A1]">Physical Cash</div>
                  </div>
                </div>
                <span className="font-mono tabular-nums font-bold text-xs text-[#F1F5F3]">
                  {formatINR(activeInspectRecord.cashTotal)}
                </span>
              </div>

              <div className="flex items-center justify-between p-3 bg-[#1D2421] rounded-[6px] border border-[#26302C]">
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-[4px] bg-[#155D43]/24 text-[#4ADE80] flex items-center justify-center">
                    <CreditCard className="w-3.5 h-3.5" aria-hidden="true" />
                  </div>
                  <div>
                    <div className="text-[12px] font-semibold text-[#F1F5F3]">POS Card</div>
                    <div className="text-[12px] text-[#9AA8A1]">Credit/Debit</div>
                  </div>
                </div>
                <span className="font-mono tabular-nums font-bold text-xs text-[#F1F5F3]">
                  {formatINR(activeInspectRecord.cardTotal)}
                </span>
              </div>

              <div className="flex items-center justify-between p-3 bg-[#1D2421] rounded-[6px] border border-[#26302C]">
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-[4px] bg-[#1D2421] text-[#3C16D5] flex items-center justify-center">
                    <Wallet className="w-3.5 h-3.5" aria-hidden="true" />
                  </div>
                  <div>
                    <div className="text-[12px] font-semibold text-[#F1F5F3]">Member Credit</div>
                    <div className="text-[12px] text-[#9AA8A1]">Prepaid Debit</div>
                  </div>
                </div>
                <span className="font-mono tabular-nums font-bold text-xs text-[#F1F5F3]">
                  {formatINR(activeInspectRecord.walletTotal)}
                </span>
              </div>
            </div>
          </div>

          {/* Operational Pilot Metrics: Sessions, Customers, Pool vs Snooker, Utilization & Outstanding */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="bg-[#161B19] border border-[#26302C] rounded-[12px] p-4 space-y-1">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#9AA8A1] flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5 text-[#4ADE80]" /> Sessions &amp; Usage
              </div>
              <div className="text-[20px] font-mono font-bold text-[#F1F5F3] tabular-nums">
                {activeUsageMetrics.totalSessions}
              </div>
              <div className="text-[11px] text-[#819189] tabular-nums">
                Pool: {activeUsageMetrics.poolSessions} ({activeUsageMetrics.poolMinutes}m) · Snooker: {activeUsageMetrics.snookerSessions} ({activeUsageMetrics.snookerMinutes}m)
              </div>
            </div>

            <div className="bg-[#161B19] border border-[#26302C] rounded-[12px] p-4 space-y-1">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#9AA8A1] flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-[#60A5FA]" /> Customers
              </div>
              <div className="text-[20px] font-mono font-bold text-[#F1F5F3] tabular-nums">
                {activeCustomerCount}
              </div>
              <div className="text-[11px] text-[#819189]">
                Unique billed guests ({formatFriendlyDate(activeInspectRecord.dateStr)})
              </div>
            </div>

            <div className="bg-[#161B19] border border-[#26302C] rounded-[12px] p-4 space-y-1">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#9AA8A1] flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-[#E07A2F]" /> Table Utilization
              </div>
              <div className="text-[20px] font-mono font-bold text-[#F1F5F3] tabular-nums">
                {activeUsageMetrics.utilizationPct}%
              </div>
              <div className="text-[11px] text-[#819189]">
                Across {scopedData.tableCount} tables ({activeUsageMetrics.shiftHours}h shift basis)
              </div>
            </div>

            <div className="bg-[#161B19] border border-[#26302C] rounded-[12px] p-4 space-y-1">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#9AA8A1] flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 text-[#F29D5C]" /> Outstanding Dues
              </div>
              <div className={`text-[20px] font-mono font-bold tabular-nums ${activeInspectRecord.outstandingTotal > 0 ? 'text-[#F29D5C]' : 'text-[#4ADE80]'}`}>
                {formatINR(activeInspectRecord.outstandingTotal)}
              </div>
              <div className="text-[11px] text-[#819189]">
                {activeInspectRecord.outstandingCount} pending / partial bill(s)
              </div>
            </div>
          </div>

          {isConsolidated && (
            <div className="bg-[#161B19] border border-[#26302C] rounded-[12px] overflow-hidden">
              <div className="px-4 py-3 border-b border-[#26302C] flex items-center justify-between gap-2">
                <h3 className="text-[13px] font-semibold text-[#F1F5F3] flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-[#E07A2F]" /> 3-Branch Reconciliation Breakdown
                </h3>
                <span className="text-[11px] text-[#819189]">{formatFriendlyDate(activeInspectRecord.dateStr)}</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[12px] min-w-[640px]">
                  <thead className="bg-[#1D2421] text-[#9AA8A1] border-b border-[#26302C]">
                    <tr>
                      <th className="py-2.5 px-4">Branch</th>
                      <th className="py-2.5 px-3 text-right">Sessions</th>
                      <th className="py-2.5 px-3 text-right">Bills</th>
                      <th className="py-2.5 px-3 text-right">Cash</th>
                      <th className="py-2.5 px-3 text-right">UPI</th>
                      <th className="py-2.5 px-3 text-right">F&amp;B Sales</th>
                      <th className="py-2.5 px-3 text-right">Outstanding</th>
                      <th className="py-2.5 px-4 text-right">Collected</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#232B28]">
                    {branchBreakdown.map((row) => (
                      <tr key={row.branch.id} className="hover:bg-[#1D2421]/60">
                        <td className="py-2.5 px-4 font-semibold text-[#F1F5F3]">{row.branch.name}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">{row.sessions}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">{row.billCount}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">{formatINR(row.cashTotal)}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">{formatINR(row.upiTotal)}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">{formatINR(row.cafeSales)}</td>
                        <td className={`py-2.5 px-3 text-right font-mono tabular-nums ${row.outstandingTotal > 0 ? 'text-[#F29D5C]' : 'text-[#819189]'}`}>
                          {formatINR(row.outstandingTotal)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-[#4ADE80]">
                          {formatINR(row.collectedTotal)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Historical Daily Ledger Table */}
          <div className="bg-[#161B19] border border-[#26302C] rounded-[8px] p-4 sm:p-6 shadow-[0px_2px_8px_rgba(0,0,0,0.08)] space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-[#F1F5F3] flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-[#4ADE80]" aria-hidden="true" /> Day-by-Day Historical Revenue Ledger
                </h3>
                <p className="text-xs text-[#9AA8A1] mt-0.5">
                  Select any date to inspect historical shift breakdowns and compare daily trends
                </p>
              </div>

              <div className="w-full sm:w-64">
                <div className="relative">
                  <Search className="w-4 h-4 text-[#9AA8A1] absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
                  <input
                    id="ledger-date-search"
                    type="search"
                    value={ledgerSearch}
                    onChange={(e) => setLedgerSearch(e.target.value)}
                    placeholder="Search date (YYYY-MM-DD)..."
                    aria-label="Search historical revenue ledger by date"
                    className="tcn-input pl-9 pr-3"
                  />
                </div>
              </div>
            </div>

            {/* Mobile Historical Ledger Cards (< md) */}
            <div className="md:hidden divide-y divide-[#232B28] border border-[#26302C] rounded-[6px]">
              {filteredDailyRecords.map((record) => {
                const isSelected = record.dateStr === activeInspectRecord.dateStr;
                return (
                  <div
                    key={record.dateStr}
                    className={`p-3.5 space-y-2 text-[13px] ${isSelected ? 'bg-[#1D2421]' : ''}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-medium text-[#F1F5F3]">{formatFriendlyDate(record.dateStr)}</div>
                        <div className="text-[12px] text-[#9AA8A1] font-mono tabular-nums">
                          {record.dateStr} · {record.billCount} bills
                        </div>
                      </div>
                      <div className="text-right font-mono tabular-nums font-semibold text-[#4ADE80]">
                        {formatINR(record.totalGross)}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#9AA8A1] tabular-nums">
                      <span>Table: {formatINR(record.tableRevenue)} · Café: {formatINR(record.cafeRevenue)}</span>
                      <button
                        type="button"
                        onClick={() => setSelectedLedgerDate(record.dateStr)}
                        className={`min-h-[44px] px-3.5 rounded-[4px] text-[12px] font-medium transition-colors ${
                          isSelected
                            ? 'bg-[#155D43] text-[#F1F5F3]'
                            : 'bg-[#161B19] border border-[#26302C] text-[#F1F5F3]'
                        }`}
                      >
                        {isSelected ? 'Viewing' : 'Inspect'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Historical Ledger Table (>= md) */}
            <div className="hidden md:block overflow-x-auto border border-[#26302C] rounded-[6px]">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#1D2421] text-[#9AA8A1] font-medium text-[12px] border-b border-[#26302C]">
                  <tr>
                    <th className="py-2.5 px-3">Date</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3 text-center">Invoices</th>
                    <th className="py-2.5 px-3 text-right">Table Play</th>
                    <th className="py-2.5 px-3 text-right">Café / Drinks</th>
                    <th className="py-2.5 px-3 text-right">Discounts</th>
                    <th className="py-2.5 px-3 text-right">Day Gross</th>
                    <th className="py-2.5 px-3 text-center">Audit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#232B28]">
                  {filteredDailyRecords.map((record) => {
                    const isSelected = record.dateStr === activeInspectRecord.dateStr;
                    return (
                      <tr
                        key={record.dateStr}
                        onClick={() => setSelectedLedgerDate(record.dateStr)}
                        className={`cursor-pointer transition-colors ${isSelected
                            ? 'bg-[#1D2421] font-medium'
                            : 'hover:bg-[#1D2421]'
                          }`}
                      >
                        <td className="py-2.5 px-3 text-[#F1F5F3]">
                          <div className="font-medium">{formatFriendlyDate(record.dateStr)}</div>
                          <div className="text-[12px] text-[#9AA8A1] font-mono tabular-nums">{record.dateStr}</div>
                        </td>
                        <td className="py-2.5 px-3">
                          {record.isToday ? (
                            <span className="inline-flex items-center gap-1 text-[12px] font-medium bg-[#155D43]/24 text-[#4ADE80] px-2.5 py-0.5 rounded-full">
                              Today
                            </span>
                          ) : (
                            <span className="inline-flex items-center text-[12px] font-normal bg-[#1D2421] text-[#9AA8A1] px-2.5 py-0.5 rounded-full border border-[#26302C]">
                              Closed
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-center font-mono tabular-nums">
                          {record.billCount}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#4ADE80]">
                          {formatINR(record.tableRevenue)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#4ADE80]">
                          {formatINR(record.cafeRevenue)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#FCA5A5]">
                          {record.discounts > 0 ? `- ${formatINR(record.discounts)}` : '₹ 0'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-[#4ADE80] text-sm">
                          {formatINR(record.totalGross)}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedLedgerDate(record.dateStr);
                            }}
                            className={`min-h-[44px] px-3.5 py-1 rounded-[4px] text-[12px] font-medium transition-colors whitespace-nowrap ${isSelected
                                ? 'bg-[#155D43] text-[#F1F5F3]'
                                : 'bg-[#161B19] border border-[#26302C] text-[#F1F5F3] hover:bg-[#1D2421]'
                              }`}
                          >
                            {isSelected ? 'Viewing' : 'Inspect'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* OPTION 2: OVERALL REVENUE (ALL-TIME MACRO FINANCIAL AUDIT)                */}
      {/* ========================================================================= */}
      {reportView === 'overall' && (
        <div className="space-y-6">
          {/* Top 3 Department Breakdown Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-6 tcn-stagger">
            <div className="bg-[#161B19] border border-[#26302C] rounded-[14px] p-4 sm:p-6 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="text-[12px] font-semibold text-[#9AA8A1] uppercase">
                  Overall Revenue Collected
                </div>
                <button
                  type="button"
                  onClick={toggleRevenueVisibility}
                  title={isRevenueHidden ? 'Show total revenue' : 'Hide total revenue'}
                  aria-label={isRevenueHidden ? 'Show total revenue' : 'Hide total revenue'}
                  className="w-8 h-8 rounded-[8px] border border-[#26302C] bg-[#1D2421] hover:border-[#22C55E]/50 text-[#F1F5F3] flex items-center justify-center transition-colors"
                >
                  {isRevenueHidden ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <div className="text-[24px] sm:text-[28px] font-mono tabular-nums slashed-zero font-bold text-[#4ADE80]">
                {isRevenueHidden ? '₹ ••••••' : <CountUpNumber value={overallCollectedTotal} formatter={formatINR} />}
              </div>
              <div className="text-[12px] text-[#9AA8A1] tabular-nums">
                Across {validBills.length} bills
                {overallOutstandingTotal > 0 ? ` · ${overallOutstandingCount} unpaid (${formatINR(overallOutstandingTotal)} due)` : ''}
              </div>
            </div>

            <div className="bg-[#161B19] border border-[#26302C] rounded-[12px] p-4 sm:p-6 space-y-2 shadow-[0px_2px_10px_rgba(21,25,30,0.07)]">
              <div className="text-[12px] font-semibold text-[#9AA8A1] uppercase">
                All-Time Billiards &amp; Snooker Play
              </div>
              <div className="text-[24px] sm:text-[28px] font-mono tabular-nums slashed-zero font-bold text-[#4ADE80]">
                <CountUpNumber value={totalTableRevenue} formatter={formatINR} />
              </div>
              <div className="text-[12px] text-[#9AA8A1] tabular-nums">
                {Math.round((totalTableRevenue / (totalGrossRevenue || 1)) * 100)}% of total business
              </div>
            </div>

            <div className="bg-[#161B19] border border-[#26302C] rounded-[12px] p-4 sm:p-6 space-y-2 shadow-[0px_2px_10px_rgba(21,25,30,0.07)]">
              <div className="text-[12px] font-semibold text-[#9AA8A1] uppercase">
                All-Time Café &amp; Beverage Sales
              </div>
              <div className="text-[24px] sm:text-[28px] font-mono tabular-nums slashed-zero font-bold text-[#4ADE80]">
                <CountUpNumber value={totalCafeRevenue} formatter={formatINR} />
              </div>
              <div className="text-[12px] text-[#9AA8A1] tabular-nums">
                {Math.round((totalCafeRevenue / (totalGrossRevenue || 1)) * 100)}% of total business
              </div>
            </div>
          </div>

          {/* Payment Channels and Drawer Reconciliation */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
            {/* Payment Channels Grid */}
            <div className="bg-[#161B19] border border-[#26302C] rounded-[8px] p-4 sm:p-6 space-y-4 shadow-[0px_2px_8px_rgba(0,0,0,0.08)]">
              <h3 className="text-[14px] font-medium text-[#F1F5F3] flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-[#4ADE80]" aria-hidden="true" /> All-Time Payment Channels Settlement
              </h3>

              <div className="space-y-3">
                <div className="flex items-center justify-between p-3.5 bg-[#1D2421] rounded-[6px] border border-[#26302C]">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-[6px] bg-[#155D43]/24 text-[#4ADE80] flex items-center justify-center border border-[#22C55E]/25">
                      <QrCode className="w-4 h-4" aria-hidden="true" />
                    </div>
                    <div>
                      <div className="text-[12px] font-semibold text-[#F1F5F3]">UPI &amp; QR Collections</div>
                      <div className="text-[12px] text-[#9AA8A1]">Instant digital bank settlements</div>
                    </div>
                  </div>
                  <span className="font-mono tabular-nums font-bold text-[#F1F5F3] text-[14px]">
                    {formatINR(overallUpiTotal)}
                  </span>
                </div>

                <div className="flex items-center justify-between p-3.5 bg-[#1D2421] rounded-[6px] border border-[#26302C]">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-[6px] bg-[#1D2421] text-[#4ADE80] flex items-center justify-center border border-[#22C55E]/25">
                      <Banknote className="w-4 h-4" aria-hidden="true" />
                    </div>
                    <div>
                      <div className="text-[12px] font-semibold text-[#F1F5F3]">Cash in Register Drawers</div>
                      <div className="text-[12px] text-[#9AA8A1]">Physical cash collections</div>
                    </div>
                  </div>
                  <span className="font-mono tabular-nums font-bold text-[#F1F5F3] text-[14px]">
                    {formatINR(overallCashTotal)}
                  </span>
                </div>

                <div className="flex items-center justify-between p-3.5 bg-[#1D2421] rounded-[6px] border border-[#26302C]">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-[6px] bg-[#155D43]/24 text-[#4ADE80] flex items-center justify-center border border-[#22C55E]/25">
                      <CreditCard className="w-4 h-4" aria-hidden="true" />
                    </div>
                    <div>
                      <div className="text-[12px] font-semibold text-[#F1F5F3]">Card Swipes (POS Terminal)</div>
                      <div className="text-[12px] text-[#9AA8A1]">Credit &amp; Debit cards</div>
                    </div>
                  </div>
                  <span className="font-mono tabular-nums font-bold text-[#F1F5F3] text-[14px]">
                    {formatINR(overallCardTotal)}
                  </span>
                </div>

                <div className="flex items-center justify-between p-3.5 bg-[#1D2421] rounded-[6px] border border-[#26302C]">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-[6px] bg-[#1D2421] text-[#3C16D5] flex items-center justify-center border border-[#3C16D5]/20">
                      <Wallet className="w-4 h-4" aria-hidden="true" />
                    </div>
                    <div>
                      <div className="text-[12px] font-semibold text-[#F1F5F3]">Member Prepaid Credits</div>
                      <div className="text-[12px] text-[#9AA8A1]">Debited from member balances</div>
                    </div>
                  </div>
                  <span className="font-mono tabular-nums font-bold text-[#F1F5F3] text-[14px]">
                    {formatINR(overallWalletTotal)}
                  </span>
                </div>
              </div>
            </div>

            {/* Tax and Audit Breakdown */}
            <div className="bg-[#161B19] border border-[#26302C] rounded-[8px] p-6 space-y-4 shadow-[0px_2px_8px_rgba(0,0,0,0.08)]">
              <h3 className="text-[14px] font-medium text-[#F1F5F3] flex items-center gap-2">
                All-Time Tax &amp; Audit Summary
              </h3>

              <div className="bg-[#1D2421] border border-[#26302C] rounded-[6px] p-4 space-y-3 text-[12px]">
                <div className="flex justify-between text-[#9AA8A1]">
                  <span>Gross Table Billing:</span>
                  <span className="font-mono tabular-nums font-bold text-[#F1F5F3]">{formatINR(totalTableRevenue)}</span>
                </div>
                <div className="flex justify-between text-[#9AA8A1]">
                  <span>Gross Café &amp; F&amp;B Billing:</span>
                  <span className="font-mono tabular-nums font-bold text-[#F1F5F3]">{formatINR(totalCafeRevenue)}</span>
                </div>
                <div className="flex justify-between text-[#4ADE80] font-semibold">
                  <span>Total Loyalty Discounts Applied:</span>
                  <span className="font-mono tabular-nums font-bold">- {formatINR(totalDiscountsGiven)}</span>
                </div>
                {totalGstCollected > 0 && (
                  <>
                    <div className="pt-2 border-t border-[#26302C] flex justify-between text-[#F1F5F3] font-medium">
                      <span>Net Taxable Base:</span>
                      <span className="font-mono tabular-nums font-bold text-[#F1F5F3]">
                        {formatINR(totalGrossRevenue - totalGstCollected)}
                      </span>
                    </div>
                    <div className="flex justify-between text-[#9AA8A1]">
                      <span>Output GST Collected (5%):</span>
                      <span className="font-mono tabular-nums font-bold text-[#F1F5F3]">
                        {formatINR(totalGstCollected)}
                      </span>
                    </div>
                  </>
                )}
                <div className="pt-2 border-t border-[#26302C] flex justify-between text-[14px] font-semibold text-[#F1F5F3]">
                  <span>Audited Overall Net Deposit:</span>
                  <span className="font-mono tabular-nums text-[20px] text-[#4ADE80] font-bold">
                    {formatINR(totalGrossRevenue)}
                  </span>
                </div>
              </div>

              <div className="p-3.5 bg-[#161B19] border border-[#26302C] rounded-[6px] text-[12px] text-[#9AA8A1] flex flex-wrap items-center justify-between gap-2">
                <span>Executive Auditor:</span>
                <span className="font-semibold text-[#F1F5F3]">
                  {currentUser?.name || 'Administrator'} ({currentUser?.role?.toUpperCase() || 'ADMIN'})
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
