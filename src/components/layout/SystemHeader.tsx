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

const MOBILE_TAB_TITLES: Record<ActiveNavTab, string> = {
  dashboard: 'Overview',
  bookings: 'Bookings',
  tables: 'Tables',
  'table-studio': 'Table Setup',
  cafe: 'Billing & POS',
  'cafe-studio': 'Menu Setup',
  kitchen: 'Kitchen KOT',
  billing: 'Bills',
  inventory: 'Inventory',
  crm: 'Customers',
  staff: 'Staff',
  branches: 'Branches',
  reports: 'Reports',
  analytics: 'Analytics',
  settings: 'Settings',
  'receipt-settings': 'Receipts',
  database: 'Database',
  security: 'Security',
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
    <header className="sticky top-0 z-[30] h-[64px] bg-[#FFFFFF] border-b border-[#D4E5F0] px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-3 shrink-0 select-none tcn-landscape-compact-header shadow-[0_1px_6px_rgba(16,36,58,0.04)]">
      {/* Left: Mobile Trigger + Title + Date */}
      <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1 md:flex-initial">
        {onToggleMobileMenu && (
          <button
            type="button"
            onClick={onToggleMobileMenu}
            className="md:hidden min-w-[38px] min-h-[38px] rounded-[10px] bg-[#EAF5FC] text-[#1769AA] hover:bg-[#DCEFFA] border border-[#D4E5F0] inline-flex items-center justify-center shrink-0"
            aria-label={isMobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          >
            {isMobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        )}
        <div className="min-w-0">
          <h1 className="text-[15px] sm:text-[18px] font-semibold text-[#10243A] truncate leading-tight">
            <span className="sm:hidden">{MOBILE_TAB_TITLES[currentTab] || 'BREAK'}</span>
            <span className="hidden sm:inline">{TAB_TITLES[currentTab] || 'BREAK'}</span>
          </h1>
          <div className="hidden sm:flex items-center gap-1.5 text-[11px] sm:text-[12px] text-[#567C8E] mt-0.5">
            <CalendarDays className="w-3.5 h-3.5 shrink-0 text-[#1769AA]" aria-hidden="true" />
            <span className="truncate">{dateString}</span>
          </div>
          <div className="sm:hidden text-[10px] text-[#567C8E] truncate leading-tight mt-0.5">
            {dateString}
          </div>
        </div>
      </div>

      {/* Center: Global Search with live results dropdown (lg+) */}
      {onGlobalSearchChange && (
        <div className="hidden lg:flex items-center flex-1 max-w-sm mx-2 relative" ref={searchRef}>
          <div className="relative w-full">
            <Search className="w-4 h-4 text-[#567C8E] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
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
              className="w-full h-[38px] pl-9 pr-3 rounded-[10px] bg-[#F4FAFE] border border-[#D4E5F0] hover:border-[#8FC8E4] focus:border-[#2685B5] focus:bg-[#FFFFFF] text-[13px] text-[#243B53] placeholder:text-[#71869A] focus:outline-none focus:ring-2 focus:ring-[#2685B5]/20 transition-colors"
            />
          </div>

          {searchOpen && searchResults && (
            <div className="absolute top-full mt-2 left-0 right-0 bg-[#FFFFFF] border border-[#D4E5F0] rounded-[12px] shadow-tcn-overlay overflow-hidden z-50">
              {totalSearchHits === 0 ? (
                <div className="p-4 text-center text-[12px] text-[#71869A]">
                  No matches for &ldquo;{globalSearch}&rdquo;
                </div>
              ) : (
                <div className="max-h-80 overflow-y-auto divide-y divide-[#E3EDF4]">
                  {searchResults.tables.map((t) => (
                    <button
                      key={`st-${t.id}`}
                      type="button"
                      onClick={() => {
                        setSearchOpen(false);
                        onSelectTab('tables');
                      }}
                      className="w-full px-3.5 py-2.5 text-left hover:bg-[#F4FAFE] flex items-center justify-between gap-2 text-[12px]"
                    >
                      <span className="flex items-center gap-2 text-[#10243A]">
                        <Grid className="w-3.5 h-3.5 text-[#249C9A]" /> {t.name}
                      </span>
                      <span className="capitalize text-[#567C8E]">{t.status}</span>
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
                      className="w-full px-3.5 py-2.5 text-left hover:bg-[#F4FAFE] flex items-center justify-between gap-2 text-[12px]"
                    >
                      <span className="flex items-center gap-2 text-[#10243A] truncate">
                        <KeyRound className="w-3.5 h-3.5 text-[#2685B5] shrink-0" />
                        <span className="truncate">{b.customerName} · {b.bookingPin || b.tableName}</span>
                      </span>
                      <span className="text-[#567C8E] shrink-0">{b.bookingDate}</span>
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
                      className="w-full px-3.5 py-2.5 text-left hover:bg-[#F4FAFE] flex items-center justify-between gap-2 text-[12px]"
                    >
                      <span className="flex items-center gap-2 text-[#10243A] truncate">
                        <Receipt className="w-3.5 h-3.5 text-[#1769AA] shrink-0" />
                        <span className="truncate">{bill.invoiceNumber} · {bill.customerName}</span>
                      </span>
                      <span className="font-mono text-[#1769AA] font-semibold shrink-0">{formatINR(bill.finalTotal)}</span>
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
                      className="w-full px-3.5 py-2.5 text-left hover:bg-[#F4FAFE] flex items-center justify-between gap-2 text-[12px]"
                    >
                      <span className="flex items-center gap-2 text-[#10243A] truncate">
                        <Users className="w-3.5 h-3.5 text-[#49769F] shrink-0" />
                        <span className="truncate">{c.name}</span>
                      </span>
                      <span className="font-mono text-[#567C8E] shrink-0">{c.phone}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Right Controls */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        {isSuperAdmin ? (
          <div className="inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 h-[36px] rounded-[8px] bg-[#FFFFFF] border border-[#D4E5F0] hover:border-[#8FC8E4] text-[11px] sm:text-[12px] font-semibold text-[#10243A] shrink-0">
            <Building2 className="w-3.5 h-3.5 text-[#1769AA] shrink-0" aria-hidden="true" />
            <select
              value={activeBranchId}
              onChange={(e) => switchBranch(e.target.value as BranchId)}
              aria-label="Active Branch"
              title="Switch Active Branch"
              className="bg-transparent text-[#10243A] text-[11px] sm:text-[12px] font-semibold focus:outline-none cursor-pointer pr-0.5 max-w-[82px] sm:max-w-none"
            >
              {accessibleBranches.map((branch) => (
                <option key={branch.id} value={branch.id} className="bg-[#FFFFFF] text-[#10243A]">
                  {branch.shortName}
                </option>
              ))}
            </select>
          </div>
        ) : (
          <div
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 h-[36px] rounded-[8px] bg-[#FFFFFF] border border-[#D4E5F0] text-[12px] font-medium text-[#10243A]"
            title={`Locked to ${activeBranch.name}`}
          >
            <MapPin className="w-3.5 h-3.5 text-[#1769AA] shrink-0" aria-hidden="true" />
            <span>{activeBranch.shortName}</span>
          </div>
        )}

        <button
          type="button"
          onClick={handleManualSync}
          title={syncStatus === 'connected' ? 'Cloud Sync Active' : 'Local Offline Mode (Click to Sync)'}
          className="hidden sm:inline-flex items-center gap-1.5 px-2.5 h-[36px] rounded-[8px] bg-[#EAF5FC] border border-[#D4E5F0] hover:bg-[#DCEFFA] text-[12px] font-medium text-[#243B53] hover:text-[#10243A] transition-colors"
        >
          <span
            className={`w-2 h-2 rounded-full ${
              syncStatus === 'connected'
                ? 'bg-[#16A765]'
                : syncStatus === 'syncing'
                ? 'bg-[#E7A23B]'
                : 'bg-[#567C8E]'
            }`}
          />
          <span>{syncStatus === 'connected' ? 'Live' : syncStatus === 'syncing' ? 'Syncing' : 'Local'}</span>
          <RefreshCw className={`w-3 h-3 text-[#1769AA] ${isRefreshing ? 'animate-spin' : ''}`} />
        </button>

        {/* Notifications */}
        <div className="relative" ref={notifRef}>
          <button
            type="button"
            onClick={() => setNotifOpen((prev) => !prev)}
            className="relative min-w-[38px] min-h-[38px] rounded-[10px] bg-[#EAF5FC] border border-[#D4E5F0] hover:bg-[#DCEFFA] flex items-center justify-center text-[#1769AA] transition-colors"
            aria-label="Notifications"
          >
            <Bell className="w-4 h-4" />
            {totalNotifications > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-[#1769AA] text-[#FFFFFF] text-[10px] font-bold flex items-center justify-center">
                {totalNotifications}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-2 w-80 max-w-[90vw] bg-[#FFFFFF] border border-[#D4E5F0] rounded-[12px] shadow-tcn-overlay z-50 overflow-hidden">
              <div className="px-4 py-3 border-b border-[#E3EDF4] bg-[#F7FBFE] flex items-center justify-between">
                <span className="text-[13px] font-semibold text-[#10243A]">Notifications</span>
                <span className="text-[11px] font-medium text-[#567C8E]">{totalNotifications} active</span>
              </div>
              <div className="max-h-72 overflow-y-auto divide-y divide-[#E3EDF4]">
                {totalNotifications === 0 ? (
                  <div className="p-5 text-center text-[13px] text-[#71869A]">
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
                        className="w-full px-4 py-3 text-left hover:bg-[#F4FAFE] flex items-start gap-2.5"
                      >
                        <AlertTriangle className="w-4 h-4 text-[#E7A23B] shrink-0 mt-0.5" />
                        <div>
                          <div className="text-[12px] font-semibold text-[#10243A]">Low Stock: {item.name}</div>
                          <div className="text-[11px] text-[#567C8E]">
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
                        className="w-full px-4 py-3 text-left hover:bg-[#F4FAFE] flex items-start gap-2.5"
                      >
                        <KeyRound className="w-4 h-4 text-[#2685B5] shrink-0 mt-0.5" />
                        <div>
                          <div className="text-[12px] font-semibold text-[#10243A]">
                            Pending PIN: {bkg.customerName}
                          </div>
                          <div className="text-[11px] text-[#567C8E]">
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
                        className="w-full px-4 py-3 text-left hover:bg-[#F4FAFE] flex items-start gap-2.5"
                      >
                        <ChefHat className="w-4 h-4 text-[#16A765] shrink-0 mt-0.5" />
                        <div>
                          <div className="text-[12px] font-semibold text-[#10243A]">
                            {activeKitchenOrders.length} Active Kitchen Order(s)
                          </div>
                          <div className="text-[11px] text-[#567C8E]">Tap to view KOT queue</div>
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
        <div className="hidden lg:flex items-center gap-2 px-2.5 h-[38px] rounded-[10px] bg-[#FFFFFF] border border-[#D4E5F0]">
          <div className="w-6 h-6 rounded-full bg-[#1769AA] text-[#FFFFFF] text-[10px] font-bold flex items-center justify-center">
            {currentUser?.initials || (isAdmin ? 'AD' : 'ST')}
          </div>
          <span className="text-[12px] font-medium text-[#10243A] max-w-[110px] truncate">
            {currentUser?.name || (isAdmin ? 'Admin' : 'Staff')}
          </span>
        </div>

        <button
          type="button"
          onClick={logout}
          className="min-w-[38px] min-h-[38px] px-2.5 rounded-[10px] bg-[#EAF5FC] border border-[#D4E5F0] hover:border-[#E5485D]/40 hover:bg-[#E5485D]/10 hover:text-[#C53045] text-[#1769AA] flex items-center justify-center gap-1.5 text-[12px] font-medium transition-colors"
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
