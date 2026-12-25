import React, { useState, useRef, useEffect } from 'react';
import { SystemHeader } from './SystemHeader';
import { SidebarNav, ActiveNavTab } from './SidebarNav';
import { PWAInstallPrompt } from '../ui/PWAInstallPrompt';
import { WalkInBookingModal } from '../../features/tables/WalkInBookingModal';
import { LayoutDashboard, Grid, Receipt, Package, Menu, AlertTriangle, RefreshCw } from 'lucide-react';
import { useCafe } from '../../context/CafeContext';
import { useTables } from '../../context/TableContext';
import { getReceiptConfig } from '../../utils/receiptStorage';
import { dbService, SyncStatus } from '../../services/db';

interface MainLayoutProps {
  currentTab: ActiveNavTab;
  onSelectTab: (tab: ActiveNavTab) => void;
  globalSearch?: string;
  onGlobalSearchChange?: (q: string) => void;
  children: React.ReactNode;
}

export const MainLayout: React.FC<MainLayoutProps> = ({
  currentTab,
  onSelectTab,
  globalSearch,
  onGlobalSearchChange,
  children,
}) => {
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [syncErrorMsg, setSyncErrorMsg] = useState<string | null>(null);
  const [isRetryingSync, setIsRetryingSync] = useState(false);
  const mainScrollRef = useRef<HTMLElement | null>(null);
  const { lowStockItems } = useCafe();
  const {
    activeSessionsMap,
    isWalkInModalOpen,
    walkInPreselectTableId,
    closeWalkInModal,
  } = useTables();
  const activeTablesCount = Object.keys(activeSessionsMap).length;
  const venueConfig = getReceiptConfig();

  useEffect(() => {
    if (mainScrollRef.current) mainScrollRef.current.scrollTop = 0;
  }, [currentTab]);

  useEffect(() => {
    return dbService.onStatusChange((status: SyncStatus, message?: string) => {
      if (status === 'error') {
        setSyncErrorMsg(message || 'Cloud database sync failed. Check your connection.');
      } else if (status === 'connected') {
        setSyncErrorMsg(null);
      }
    });
  }, []);

  const handleRetryCloudSync = async () => {
    setIsRetryingSync(true);
    try {
      await dbService.flushOfflineQueue();
    } finally {
      setIsRetryingSync(false);
    }
  };

  return (
    <div className="flex h-screen h-[100dvh] w-full max-w-full overflow-x-clip bg-[#EAF5FC] text-[#243B53]">
      <SidebarNav
        currentTab={currentTab}
        onSelectTab={onSelectTab}
        isMobileOpen={isMobileNavOpen}
        onCloseMobile={() => setIsMobileNavOpen(false)}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
      />

      <div className="flex flex-col flex-1 min-w-0 overflow-hidden bg-[#EAF5FC]">
        <SystemHeader
          currentTab={currentTab}
          onSelectTab={onSelectTab}
          globalSearch={globalSearch}
          onGlobalSearchChange={onGlobalSearchChange}
          onToggleMobileMenu={() => setIsMobileNavOpen(!isMobileNavOpen)}
          isMobileMenuOpen={isMobileNavOpen}
        />

        <PWAInstallPrompt />

        {syncErrorMsg && (
          <div
            role="alert"
            className="mx-4 mt-3 sm:mx-6 px-3.5 py-2.5 rounded-[10px] bg-[#E5485D]/10 border border-[#E5485D]/30 text-[#C53045] text-[12px] flex flex-wrap items-center justify-between gap-2"
          >
            <div className="flex items-center gap-2 min-w-0">
              <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="font-medium">{syncErrorMsg}</span>
            </div>
            <button
              type="button"
              onClick={handleRetryCloudSync}
              disabled={isRetryingSync}
              className="px-2.5 py-1 rounded-[7px] bg-[#E5485D] hover:bg-[#C53045] text-[#FFFFFF] text-[11px] font-semibold inline-flex items-center gap-1.5 shrink-0 disabled:opacity-50"
            >
              <RefreshCw className={`w-3 h-3 ${isRetryingSync ? 'animate-spin' : ''}`} aria-hidden="true" />
              {isRetryingSync ? 'Retrying...' : 'Retry Sync'}
            </button>
          </div>
        )}

        <main
          ref={mainScrollRef}
          className="flex-1 min-w-0 overflow-y-auto overflow-x-clip bg-[#EAF5FC] p-4 sm:p-6 pb-[calc(5.25rem+env(safe-area-inset-bottom,0px))] md:pb-8 flex flex-col"
        >
          <div className="max-w-[1440px] mx-auto w-full flex-1 scroll-mt-20">
            {children}
          </div>

          <footer className="max-w-[1440px] mx-auto w-full mt-10 pt-4 pb-2 border-t border-[#D4E5F0] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-[#567C8E]">
            <span className="font-medium text-[#243B53]">{venueConfig.venueName}</span>
            <span>&copy; {new Date().getFullYear()} BREAK – The Snook Cafe</span>
          </footer>
        </main>
      </div>

      {/* Global Walk-in Session Modal (triggered from Sidebar CTA or any Table Card) */}
      <WalkInBookingModal
        isOpen={isWalkInModalOpen}
        preselectTableId={walkInPreselectTableId}
        onClose={closeWalkInModal}
      />

      {/* Mobile Bottom Navigation (<768px) */}
      <nav
        aria-label="Mobile Bottom Navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 min-h-[60px] px-2 pb-[max(env(safe-area-inset-bottom),6px)] pt-1 bg-[#FFFFFF]/95 backdrop-blur-md border-t border-[#D4E5F0] grid grid-cols-5 gap-1 items-center z-[35] select-none tcn-landscape-compact-nav"
      >
        <button
          type="button"
          onClick={() => onSelectTab('dashboard')}
          className={`flex flex-col items-center justify-center min-h-[48px] rounded-[8px] transition-colors ${
            currentTab === 'dashboard' ? 'text-[#1769AA] bg-[#DCEFFA] font-semibold' : 'text-[#567C8E] hover:text-[#10243A]'
          }`}
        >
          <LayoutDashboard className="w-5 h-5" />
          <span className="text-[10px] mt-0.5 font-medium leading-none">Overview</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('tables')}
          className={`flex flex-col items-center justify-center min-h-[48px] rounded-[8px] relative transition-colors ${
            currentTab === 'tables' ? 'text-[#1769AA] bg-[#DCEFFA] font-semibold' : 'text-[#567C8E] hover:text-[#10243A]'
          }`}
        >
          <Grid className="w-5 h-5" />
          <span className="text-[10px] mt-0.5 font-medium leading-none">Tables</span>
          {activeTablesCount > 0 && (
            <span className="absolute top-1.5 right-3 w-2 h-2 rounded-full bg-[#249C9A]" />
          )}
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('cafe')}
          className={`flex flex-col items-center justify-center min-h-[48px] rounded-[8px] transition-colors ${
            currentTab === 'cafe' || currentTab === 'billing' ? 'text-[#1769AA] bg-[#DCEFFA] font-semibold' : 'text-[#567C8E] hover:text-[#10243A]'
          }`}
        >
          <Receipt className="w-5 h-5" />
          <span className="text-[10px] mt-0.5 font-medium leading-none">POS</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('inventory')}
          className={`flex flex-col items-center justify-center min-h-[48px] rounded-[8px] relative transition-colors ${
            currentTab === 'inventory' ? 'text-[#1769AA] bg-[#DCEFFA] font-semibold' : 'text-[#567C8E] hover:text-[#10243A]'
          }`}
        >
          <Package className="w-5 h-5" />
          <span className="text-[10px] mt-0.5 font-medium leading-none">Stock</span>
          {lowStockItems.length > 0 && (
            <span className="absolute top-1 right-2 min-w-[16px] h-[16px] px-1 text-[10px] font-bold text-[#10243A] bg-[#E7A23B] rounded-full flex items-center justify-center">
              {lowStockItems.length}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setIsMobileNavOpen(true)}
          className={`flex flex-col items-center justify-center min-h-[48px] rounded-[8px] transition-colors ${
            isMobileNavOpen ? 'text-[#1769AA] bg-[#DCEFFA] font-semibold' : 'text-[#567C8E] hover:text-[#10243A]'
          }`}
        >
          <Menu className="w-5 h-5" />
          <span className="text-[10px] mt-0.5 font-medium leading-none">More</span>
        </button>
      </nav>
    </div>
  );
};
