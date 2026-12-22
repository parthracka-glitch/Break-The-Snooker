import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Bell,
  Search,
  Lock,
  Menu,
  X,
  RefreshCw,
  CalendarDays,
  AlertTriangle,
  KeyRound,
  ChefHat,
  Building2,
  MapPin,
  Grid,
  Receipt,
  Users,
} from 'lucide-react';
import { useTables } from '../../context/TableContext';
import { useCafe } from '../../context/CafeContext';
import { useBilling } from '../../context/BillingContext';
import { useCustomers } from '../../context/CustomerContext';
import { useAuth } from '../../context/AuthContext';
import { dbService, SyncStatus } from '../../services/db';
import { BranchId } from '../../types/branch.types';
import { formatINR } from '../../utils/formatters';
import { ActiveNavTab } from './SidebarNav';

interface SystemHeaderProps {
  currentTab: ActiveNavTab;
  onSelectTab: (tab: ActiveNavTab) => void;
  globalSearch?: string;
  onGlobalSearchChange?: (q: string) => void;
  onToggleMobileMenu?: () => void;
  isMobileMenuOpen?: boolean;
}

const TAB_TITLES: Record<ActiveNavTab, string> = {
  dashboard: 'Overview',
  bookings: 'Bookings',
  tables: 'Table Management',
  'table-studio': 'Table Management · Setup',
  cafe: 'Billing & POS',
  'cafe-studio': 'Billing & POS · Menu',
  kitchen: 'Billing & POS · Kitchen KOT',
  billing: 'Billing & POS · Bills',
  inventory: 'Inventory',
  crm: 'Customers',
  staff: 'Staff',
  branches: 'Branch Management',
  reports: 'Reports',
  analytics: 'Analytics',
  settings: 'Settings',
  'receipt-settings': 'Settings · Receipt & Tax',
  database: 'Settings · Database',
  security: 'Settings · Security',
};

export const SystemHeader: React.FC<SystemHeaderProps> = ({
  currentTab,
  onSelectTab,
  globalSearch = '',
  onGlobalSearchChange,
  onToggleMobileMenu,
  isMobileMenuOpen = false,
}) => {
  const { tables, bookings } = useTables();
  const { lowStockItems, activeKitchenOrders } = useCafe();
  const { bills, setActiveBillModal } = useBilling();
  const { customers } = useCustomers();
  const {
    currentUser,
    isAdmin,
    isSuperAdmin,
    activeBranch,
    activeBranchId,
    accessibleBranches,
    switchBranch,
    logout,
  } = useAuth();

  const [dateString, setDateString] = useState('');
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(() => dbService.getSyncStatus());
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement | null>(null);
  const searchRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const unsub = dbService.onStatusChange((status) => setSyncStatus(status));
    return () => unsub();
  }, []);

  useEffect(() => {
    const updateDate = () => {
      setDateString(
        new Date().toLocaleDateString('en-IN', {
          weekday: 'short',
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        })
      );
    };
    updateDate();
    const interval = setInterval(updateDate, 60_000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) setNotifOpen(false);
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) setSearchOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const searchResults = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    if (!q) return null;
    return {
      tables: tables
        .filter((t) => t.name.toLowerCase().includes(q) || t.shortCode.toLowerCase().includes(q))
        .slice(0, 3),
      bookings: bookings
        .filter(
          (b) =>
            b.customerName?.toLowerCase().includes(q) ||
            b.customerPhone?.includes(q) ||
            b.bookingPin?.toLowerCase().includes(q)
        )
        .slice(0, 3),
      bills: bills
        .filter(
          (b) =>
            !b.isDeleted &&
            (b.invoiceNumber?.toLowerCase().includes(q) || b.customerName?.toLowerCase().includes(q))
        )
        .slice(0, 3),
      customers: customers
        .filter((c) => c.name.toLowerCase().includes(q) || c.phone.includes(q))
        .slice(0, 3),
    };
  }, [globalSearch, tables, bookings, bills, customers]);

  const totalSearchHits = searchResults
    ? searchResults.tables.length +
      searchResults.bookings.length +
      searchResults.bills.length +
      searchResults.customers.length
    : 0;

  const pendingOnlineBookings = bookings.filter((b) => b.status === 'pending_verification');
  const totalNotifications =
    lowStockItems.length + pendingOnlineBookings.length + activeKitchenOrders.length;

  const handleManualSync = async () => {
    setIsRefreshing(true);
    try {
      await Promise.all([
        dbService.fetchTables(),
        dbService.fetchSessions(),
        dbService.fetchBookings(),
        dbService.fetchCustomers(),
        dbService.fetchOrders(),
        dbService.fetchBills(),
      ]);
    } catch {
      // handled internally by dbService
    } finally {
      setTimeout(() => setIsRefreshing(false), 450);
    }
  };

  return (
    <header className="sticky top-0 z-[30] h-[64px] bg-[#121615]/95 backdrop-blur-md border-b border-[#232B28] px-3 sm:px-6 flex items-center justify-between gap-3 shrink-0 select-none tcn-landscape-compact-header">
      {/* Left: Mobile Trigger + Title + Date */}
      <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1 md:flex-initial">
        {onToggleMobileMenu && (
          <button
            type="button"
            onClick={onToggleMobileMenu}
            className="md:hidden min-w-[38px] min-h-[38px] rounded-[10px] text-[#F1F5F3] hover:bg-[#1D2421] border border-[#26302C] inline-flex items-center justify-center shrink-0"
            aria-label={isMobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          >
            {isMobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        )}
        <div className="min-w-0">
          <h1 className="text-[15px] sm:text-[18px] font-semibold text-[#F1F5F3] truncate leading-tight">
            {TAB_TITLES[currentTab] || 'BREAK'}
          </h1>
          <div className="hidden sm:flex items-center gap-1.5 text-[11px] sm:text-[12px] text-[#819189] mt-0.5">
            <CalendarDays className="w-3.5 h-3.5 shrink-0 text-[#E07A2F]" aria-hidden="true" />
            <span className="truncate">{dateString}</span>
          </div>
          <div className="sm:hidden text-[10px] text-[#819189] truncate leading-tight mt-0.5">
            {dateString}
          </div>
        </div>
      </div>

      {/* Center: Global Search with live results dropdown (lg+) */}
      {onGlobalSearchChange && (
        <div className="hidden lg:flex items-center flex-1 max-w-sm mx-2 relative" ref={searchRef}>
          <div className="relative w-full">
            <Search className="w-4 h-4 text-[#819189] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
            <input
              type="search"
              value={globalSearch}
              onFocus={() => setSearchOpen(true)}
              onChange={(e) => {
                onGlobalSearchChange(e.target.value);
                setSearchOpen(true);
              }}
              placeholder="Search tables, bookings, bills, players..."
              aria-label="Global search"
              className="w-full h-[38px] pl-9 pr-3 rounded-[10px] bg-[#1A201E] border border-[#26302C] hover:border-[#33413B] focus:border-[#E07A2F] text-[13px] text-[#F1F5F3] placeholder:text-[#819189] focus:outline-none transition-colors"
            />
          </div>

          {searchOpen && searchResults && (
            <div className="absolute top-full mt-2 left-0 right-0 bg-[#161B19] border border-[#2C3732] rounded-[12px] shadow-tcn-overlay overflow-hidden z-50">
              {totalSearchHits === 0 ? (
                <div className="p-4 text-center text-[12px] text-[#819189]">
                  No matches for &ldquo;{globalSearch}&rdquo;
                </div>
              ) : (
                <div className="max-h-80 overflow-y-auto divide-y divide-[#232B28]">
                  {searchResults.tables.map((t) => (
                    <button
                      key={`st-${t.id}`}
                      type="button"
                      onClick={() => {
                        setSearchOpen(false);
                        onSelectTab('tables');
                      }}
                      className="w-full px-3.5 py-2.5 text-left hover:bg-[#1D2421] flex items-center justify-between gap-2 text-[12px]"
                    >
                      <span className="flex items-center gap-2 text-[#F1F5F3]">
                        <Grid className="w-3.5 h-3.5 text-[#4ADE80]" /> {t.name}
                      </span>
                      <span className="capitalize text-[#819189]">{t.status}</span>
                    </button>
                  ))}
                  {searchResults.bookings.map((b) => (
                    <button
                      key={`sb-${b.id}`}
                      type="button"
                      onClick={() => {
                        setSearchOpen(false);
                        onSelectTab('bookings');
                      }}
                      className="w-full px-3.5 py-2.5 text-left hover:bg-[#1D2421] flex items-center justify-between gap-2 text-[12px]"
                    >
                      <span className="flex items-center gap-2 text-[#F1F5F3] truncate">
                        <KeyRound className="w-3.5 h-3.5 text-[#60A5FA] shrink-0" />
                        <span className="truncate">{b.customerName} · {b.bookingPin || b.tableName}</span>
                      </span>
                      <span className="text-[#819189] shrink-0">{b.bookingDate}</span>
                    </button>
                  ))}
                  {searchResults.bills.map((bill) => (
                    <button
                      key={`sbi-${bill.id}`}
                      type="button"
                      onClick={() => {
                        setSearchOpen(false);
                        setActiveBillModal(bill);
                      }}
                      className="w-full px-3.5 py-2.5 text-left hover:bg-[#1D2421] flex items-center justify-between gap-2 text-[12px]"
                    >
                      <span className="flex items-center gap-2 text-[#F1F5F3] truncate">
                        <Receipt className="w-3.5 h-3.5 text-[#E07A2F] shrink-0" />
                        <span className="truncate">{bill.invoiceNumber} · {bill.customerName}</span>
                      </span>
                      <span className="font-mono text-[#4ADE80] shrink-0">{formatINR(bill.finalTotal)}</span>
                    </button>
                  ))}
                  {searchResults.customers.map((c) => (
                    <button
                      key={`sc-${c.id}`}
                      type="button"
                      onClick={() => {
                        setSearchOpen(false);
                        onSelectTab('crm');
                      }}
                      className="w-full px-3.5 py-2.5 text-left hover:bg-[#1D2421] flex items-center justify-between gap-2 text-[12px]"
                    >
                      <span className="flex items-center gap-2 text-[#F1F5F3] truncate">
                        <Users className="w-3.5 h-3.5 text-[#9AA8A1] shrink-0" />
                        <span className="truncate">{c.name}</span>
                      </span>
                      <span className="font-mono text-[#819189] shrink-0">{c.phone}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Right Controls */}
      <div className="flex items-center gap-2 shrink-0">
        {isSuperAdmin ? (
          <div className="inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 h-[36px] rounded-[8px] bg-[#1A201E] border border-[#E07A2F]/45 text-[11px] sm:text-[12px] font-semibold text-[#F1F5F3] shrink-0">
            <Building2 className="w-3.5 h-3.5 text-[#E07A2F] shrink-0" aria-hidden="true" />
            <select
              value={activeBranchId}
              onChange={(e) => switchBranch(e.target.value as BranchId)}
              aria-label="Active Branch"
              title="Switch Active Branch"
              className="bg-transparent text-[#F1F5F3] text-[11px] sm:text-[12px] font-semibold focus:outline-none cursor-pointer pr-0.5 max-w-[82px] sm:max-w-none"
            >
              {accessibleBranches.map((branch) => (
                <option key={branch.id} value={branch.id} className="bg-[#161B19] text-[#F1F5F3]">
                  {branch.shortName}
                </option>
              ))}
            </select>
          </div>
        ) : (
          <div
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 h-[36px] rounded-[8px] bg-[#1A201E] border border-[#26302C] text-[12px] font-medium text-[#F1F5F3]"
            title={`Locked to ${activeBranch.name}`}
          >
            <MapPin className="w-3.5 h-3.5 text-[#E07A2F] shrink-0" aria-hidden="true" />
            <span>{activeBranch.shortName}</span>
          </div>
        )}

        <button
          type="button"
          onClick={handleManualSync}
          title={syncStatus === 'connected' ? 'Cloud Sync Active' : 'Local Offline Mode (Click to Sync)'}
          className="hidden sm:inline-flex items-center gap-1.5 px-2.5 h-[36px] rounded-[8px] bg-[#1A201E] border border-[#26302C] hover:border-[#33413B] text-[12px] font-medium text-[#9AA8A1] hover:text-[#F1F5F3] transition-colors"
        >
          <span
            className={`w-2 h-2 rounded-full ${
              syncStatus === 'connected'
                ? 'bg-[#22C55E]'
                : syncStatus === 'syncing'
                ? 'bg-[#E07A2F]'
                : 'bg-[#819189]'
            }`}
          />
          <span>{syncStatus === 'connected' ? 'Live' : syncStatus === 'syncing' ? 'Syncing' : 'Local'}</span>
          <RefreshCw className={`w-3 h-3 ${isRefreshing ? 'animate-spin text-[#E07A2F]' : ''}`} />
        </button>

        {/* Notifications */}
        <div className="relative" ref={notifRef}>
          <button
            type="button"
            onClick={() => setNotifOpen((prev) => !prev)}
            className="relative min-w-[38px] min-h-[38px] rounded-[10px] bg-[#1A201E] border border-[#26302C] hover:border-[#33413B] flex items-center justify-center text-[#9AA8A1] hover:text-[#F1F5F3] transition-colors"
            aria-label="Notifications"
          >
            <Bell className="w-4 h-4" />
            {totalNotifications > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-[#E07A2F] text-[#0E1110] text-[10px] font-bold flex items-center justify-center">
                {totalNotifications}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-2 w-80 max-w-[90vw] bg-[#161B19] border border-[#2C3732] rounded-[12px] shadow-tcn-overlay z-50 overflow-hidden">
              <div className="px-4 py-3 border-b border-[#26302C] bg-[#121615] flex items-center justify-between">
                <span className="text-[13px] font-semibold text-[#F1F5F3]">Notifications</span>
                <span className="text-[11px] font-medium text-[#819189]">{totalNotifications} active</span>
              </div>
              <div className="max-h-72 overflow-y-auto divide-y divide-[#232B28]">
                {totalNotifications === 0 ? (
                  <div className="p-5 text-center text-[13px] text-[#819189]">
                    All systems clear. No alerts.
                  </div>
                ) : (
                  <>
                    {lowStockItems.map((item) => (
                      <button
                        key={`low_${item.id}`}
                        type="button"
                        onClick={() => {
                          setNotifOpen(false);
                          onSelectTab('inventory');
                        }}
                        className="w-full px-4 py-3 text-left hover:bg-[#1D2421] flex items-start gap-2.5"
                      >
                        <AlertTriangle className="w-4 h-4 text-[#E07A2F] shrink-0 mt-0.5" />
                        <div>
                          <div className="text-[12px] font-semibold text-[#F1F5F3]">Low Stock: {item.name}</div>
                          <div className="text-[11px] text-[#819189]">
                            {item.stockQuantity ?? 0} {item.unit || 'pcs'} left (min {item.minStockThreshold ?? 5})
                          </div>
                        </div>
                      </button>
                    ))}
                    {pendingOnlineBookings.map((bkg) => (
                      <button
                        key={`pin_${bkg.id}`}
                        type="button"
                        onClick={() => {
                          setNotifOpen(false);
                          onSelectTab('bookings');
                        }}
                        className="w-full px-4 py-3 text-left hover:bg-[#1D2421] flex items-start gap-2.5"
                      >
                        <KeyRound className="w-4 h-4 text-[#60A5FA] shrink-0 mt-0.5" />
                        <div>
                          <div className="text-[12px] font-semibold text-[#F1F5F3]">
                            Pending PIN: {bkg.customerName}
                          </div>
                          <div className="text-[11px] text-[#819189]">
                            {bkg.tableName} · {bkg.bookingDate} {bkg.startTime}
                          </div>
                        </div>
                      </button>
                    ))}
                    {activeKitchenOrders.length > 0 && (
                      <button
                        key="kot-alert"
                        type="button"
                        onClick={() => {
                          setNotifOpen(false);
                          onSelectTab('kitchen');
                        }}
                        className="w-full px-4 py-3 text-left hover:bg-[#1D2421] flex items-start gap-2.5"
                      >
                        <ChefHat className="w-4 h-4 text-[#4ADE80] shrink-0 mt-0.5" />
                        <div>
                          <div className="text-[12px] font-semibold text-[#F1F5F3]">
                            {activeKitchenOrders.length} Active Kitchen Order(s)
                          </div>
                          <div className="text-[11px] text-[#819189]">Tap to view KOT queue</div>
                        </div>
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          )}
        </div>

        {/* User Profile */}
        <div className="hidden lg:flex items-center gap-2 px-2.5 h-[38px] rounded-[10px] bg-[#1A201E] border border-[#26302C]">
          <div className="w-6 h-6 rounded-full bg-[#155D43] text-[#F1F5F3] text-[10px] font-bold flex items-center justify-center">
            {currentUser?.initials || (isAdmin ? 'AD' : 'ST')}
          </div>
          <span className="text-[12px] font-medium text-[#F1F5F3] max-w-[110px] truncate">
            {currentUser?.name || (isAdmin ? 'Admin' : 'Staff')}
          </span>
        </div>

        <button
          type="button"
          onClick={logout}
          className="min-w-[38px] min-h-[38px] px-2.5 rounded-[10px] bg-[#1A201E] border border-[#26302C] hover:border-[#EF4444]/40 hover:text-[#FCA5A5] text-[#9AA8A1] flex items-center justify-center gap-1.5 text-[12px] font-medium transition-colors"
          title="Lock Terminal"
          aria-label="Lock Terminal"
        >
          <Lock className="w-4 h-4" />
          <span className="hidden xl:inline">Lock</span>
        </button>
      </div>
    </header>
  );
};
