import React from 'react';
import {
  LayoutDashboard,
  Grid,
  Calendar,
  Receipt,
  Package,
  Users,
  UserCog,
  BarChart3,
  TrendingUp,
  Settings,
  LogOut,
  X,
  Plus,
  PanelLeftClose,
  PanelLeftOpen,
  Building2,
} from 'lucide-react';
import { clsx } from 'clsx';
import { useCafe } from '../../context/CafeContext';
import { useTables } from '../../context/TableContext';
import { useAuth } from '../../context/AuthContext';

export type ActiveNavTab =
  | 'dashboard'
  | 'tables'
  | 'table-studio'
  | 'bookings'
  | 'cafe'
  | 'cafe-studio'
  | 'kitchen'
  | 'inventory'
  | 'crm'
  | 'staff'
  | 'branches'
  | 'billing'
  | 'reports'
  | 'analytics'
  | 'settings'
  | 'receipt-settings'
  | 'database'
  | 'security';

interface SidebarNavProps {
  currentTab: ActiveNavTab;
  onSelectTab: (tab: ActiveNavTab) => void;
  isMobileOpen?: boolean;
  onCloseMobile?: () => void;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
}

export const SidebarNav: React.FC<SidebarNavProps> = ({
  currentTab,
  onSelectTab,
  isMobileOpen = false,
  onCloseMobile,
  collapsed = false,
  onToggleCollapse,
}) => {
  const { lowStockItems, activeKitchenOrders } = useCafe();
  const { activeSessionsMap, bookings, openWalkInModal } = useTables();
  const { currentUser, isAdmin, isSuperAdmin, activeBranch, logout } = useAuth();

  const handleTabClick = (tab: ActiveNavTab) => {
    onSelectTab(tab);
    onCloseMobile?.();
  };

  const activeTablesCount = Object.keys(activeSessionsMap).length;
  const activeBookingsCount = bookings.filter(
    (b) => b.status === 'confirmed' || b.status === 'pending_verification'
  ).length;

  const isTabActive = (id: ActiveNavTab) => {
    if (currentTab === id) return true;
    if (id === 'tables' && currentTab === 'table-studio') return true;
    if (id === 'cafe' && (currentTab === 'billing' || currentTab === 'kitchen' || currentTab === 'cafe-studio')) return true;
    if (id === 'settings' && (currentTab === 'receipt-settings' || currentTab === 'database' || currentTab === 'security')) return true;
    return false;
  };

  const navItems: {
    id: ActiveNavTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
    badgeTone?: 'default' | 'alert';
    adminOnly?: boolean;
    superAdminOnly?: boolean;
  }[] = [
    { id: 'dashboard', label: 'Overview', icon: LayoutDashboard },
    { id: 'branches', label: 'Branches', icon: Building2, superAdminOnly: true },
    {
      id: 'bookings',
      label: 'Bookings',
      icon: Calendar,
      badge: activeBookingsCount > 0 ? activeBookingsCount : undefined,
    },
    {
      id: 'tables',
      label: 'Table Management',
      icon: Grid,
      badge: activeTablesCount > 0 ? activeTablesCount : undefined,
    },
    {
      id: 'cafe',
      label: 'Billing & POS',
      icon: Receipt,
      badge: activeKitchenOrders.length > 0 ? activeKitchenOrders.length : undefined,
    },
    {
      id: 'inventory',
      label: 'Inventory',
      icon: Package,
      badge: lowStockItems.length > 0 ? lowStockItems.length : undefined,
      badgeTone: lowStockItems.length > 0 ? 'alert' : 'default',
    },
    { id: 'crm', label: 'Customers', icon: Users },
    { id: 'staff', label: 'Staff', icon: UserCog, adminOnly: true },
    { id: 'reports', label: 'Reports', icon: BarChart3, adminOnly: true },
    { id: 'analytics', label: 'Analytics', icon: TrendingUp, adminOnly: true },
    { id: 'settings', label: 'Settings', icon: Settings, adminOnly: true },
  ];

  const visibleItems = navItems.filter(
    (item) => (!item.superAdminOnly || isSuperAdmin) && (!item.adminOnly || isAdmin)
  );

  const renderNavContent = (isDesktopRail: boolean) => {
    const iconOnly = isDesktopRail && collapsed;
    return (
      <>
        {/* Brand Header */}
        <div
          className={clsx(
            'px-4 h-[64px] border-b border-[#B9D3E4]/14 flex items-center justify-between gap-2 shrink-0',
            isDesktopRail && (iconOnly ? 'lg:justify-center lg:px-2' : 'md:justify-center md:px-2 lg:justify-between lg:px-4')
          )}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-[10px] bg-[#1769AA] border border-[#68B8C5]/35 flex items-center justify-center shrink-0 relative">
              <svg viewBox="0 0 24 24" className="w-5 h-5" aria-hidden="true">
                <circle cx="12" cy="12" r="9" fill="#10243A" stroke="#FFFFFF" strokeWidth="1.5" />
                <circle cx="12" cy="10.5" r="3.6" fill="#FFFFFF" />
                <text x="12" y="12.6" textAnchor="middle" fill="#10243A" fontSize="5.4" fontWeight="800">
                  B
                </text>
              </svg>
            </div>
            <div
              className={clsx(
                'min-w-0',
                isDesktopRail && (iconOnly ? 'hidden' : 'md:hidden lg:block')
              )}
            >
              <div className="text-[15px] font-bold tracking-[0.08em] text-[#FFFFFF] leading-tight">
                BREAK
              </div>
              <div className="text-[11px] font-medium text-[#B9D3E4] truncate">
                The Snook Cafe · {activeBranch.shortName}
              </div>
            </div>
          </div>

          {isDesktopRail && onToggleCollapse && (
            <button
              type="button"
              onClick={onToggleCollapse}
              title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className={clsx(
                'hidden lg:flex w-7 h-7 rounded-[7px] text-[#A9C9DC] hover:text-[#FFFFFF] hover:bg-[#1C3A56] items-center justify-center shrink-0 transition-colors',
                iconOnly && 'hidden'
              )}
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Navigation Links */}
        <nav aria-label="Primary Navigation" className="p-2.5 flex-1 min-h-0 space-y-1 overflow-y-auto">
          {isDesktopRail && iconOnly && onToggleCollapse && (
            <button
              type="button"
              onClick={onToggleCollapse}
              title="Expand sidebar"
              aria-label="Expand sidebar"
              className="w-full min-h-[38px] mb-1 rounded-[9px] text-[#A9C9DC] hover:text-[#FFFFFF] hover:bg-[#1C3A56] flex items-center justify-center transition-colors"
            >
              <PanelLeftOpen className="w-4 h-4" />
            </button>
          )}

          {visibleItems.map((item) => {
            const Icon = item.icon;
            const active = isTabActive(item.id);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleTabClick(item.id)}
                title={item.label}
                aria-current={active ? 'page' : undefined}
                className={clsx(
                  'w-full min-h-[40px] flex items-center rounded-[10px] text-[13px] whitespace-nowrap transition-all duration-150 relative group',
                  isDesktopRail
                    ? iconOnly
                      ? 'justify-center px-2 py-2'
                      : 'md:justify-center md:px-2 lg:justify-between lg:px-3 py-2'
                    : 'justify-between px-3 py-2',
                  active
                    ? 'bg-[#1769AA] text-[#FFFFFF] font-semibold'
                    : 'text-[#D1E2EF] font-medium hover:bg-[#1C3A56] hover:text-[#FFFFFF]'
                )}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-[#68B8C5]"
                  />
                )}
                <div
                  className={clsx(
                    'flex items-center gap-2.5 min-w-0',
                    isDesktopRail && (iconOnly ? 'justify-center' : 'md:justify-center lg:justify-start')
                  )}
                >
                  <Icon
                    className={clsx(
                      'w-[17px] h-[17px] shrink-0 transition-colors',
                      active ? 'text-[#FFFFFF]' : 'text-[#A9C9DC] group-hover:text-[#FFFFFF]'
                    )}
                    aria-hidden="true"
                  />
                  <span
                    className={clsx(
                      'truncate',
                      isDesktopRail && (iconOnly ? 'sr-only' : 'md:sr-only lg:not-sr-only')
                    )}
                  >
                    {item.label}
                  </span>
                </div>
                {item.badge !== undefined && (
                  <span
                    className={clsx(
                      'text-[10px] px-1.5 py-0.5 rounded-[6px] font-mono tabular-nums font-bold leading-none',
                      isDesktopRail &&
                        (iconOnly
                          ? 'absolute top-1 right-1'
                          : 'md:absolute md:top-1 md:right-1 lg:static lg:top-auto lg:right-auto'),
                      item.badgeTone === 'alert'
                        ? 'bg-[#E7A23B] text-[#10243A]'
                        : active
                        ? 'bg-[#68B8C5]/30 text-[#FFFFFF]'
                        : 'bg-[#1C3A56] text-[#D1E2EF]'
                    )}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Bottom CTA, User Info & Logout */}
        <div className="p-3 border-t border-[#B9D3E4]/14 space-y-2.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              onCloseMobile?.();
              openWalkInModal(null);
            }}
            className="w-full min-h-[40px] px-3 rounded-[10px] bg-[#1769AA] hover:bg-[#2685B5] active:bg-[#0A568F] text-[#FFFFFF] text-[13px] font-semibold whitespace-nowrap flex items-center justify-center gap-1.5 transition-colors shadow-sm"
            title="New Walk-in Booking"
          >
            <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className={isDesktopRail ? (iconOnly ? 'sr-only' : 'md:sr-only lg:not-sr-only') : ''}>
              New Walk-in Booking
            </span>
          </button>

          <div
            className={clsx(
              'flex items-center pt-0.5 gap-2',
              isDesktopRail
                ? iconOnly
                  ? 'flex-col justify-center'
                  : 'md:flex-col md:justify-center lg:flex-row lg:justify-between'
                : 'justify-between'
            )}
          >
            <div
              className={clsx(
                'flex items-center gap-2.5 min-w-0',
                isDesktopRail && (iconOnly ? 'justify-center' : 'md:hidden lg:flex')
              )}
            >
              <div className="w-8 h-8 rounded-full bg-[#1769AA] border border-[#68B8C5]/40 text-[#FFFFFF] flex items-center justify-center text-[11px] font-bold shrink-0">
                {currentUser?.initials || (isAdmin ? 'AD' : 'ST')}
              </div>
              <div className={clsx('truncate', isDesktopRail && iconOnly && 'hidden')}>
                <div className="text-[12px] font-semibold text-[#FFFFFF] truncate">
                  {currentUser?.name || (isAdmin ? 'Cafe Admin' : 'Floor Steward')}
                </div>
                <div className="text-[11px] text-[#B9D3E4] truncate">
                  {isSuperAdmin ? 'Main Owner' : isAdmin ? `${activeBranch.shortName} Manager` : `${activeBranch.shortName} Staff`}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={logout}
              title="Logout / Lock Terminal"
              aria-label="Logout and lock terminal"
              className="min-w-[36px] min-h-[36px] rounded-[8px] hover:bg-[#E5485D]/22 text-[#A9C9DC] hover:text-[#FFD6DC] flex items-center justify-center transition-colors shrink-0"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </>
    );
  };

  return (
    <>
      <aside
        className={clsx(
          'hidden md:flex bg-[#10243A] border-r border-[#B9D3E4]/10 flex-col shrink-0 overflow-hidden select-none z-10 transition-[width] duration-200',
          collapsed ? 'md:w-[72px]' : 'md:w-[72px] lg:w-64'
        )}
        style={{ backgroundImage: 'linear-gradient(180deg, #001D39 0%, #10243A 55%, #0B1F33 100%)' }}
      >
        {renderNavContent(true)}
      </aside>

      {isMobileOpen && (
        <div className="md:hidden fixed inset-0 z-[40] flex">
          <div
            className="fixed inset-0 bg-[#10243A]/55 backdrop-blur-[2px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside
            className="relative w-72 max-w-[85vw] h-full bg-[#10243A] flex flex-col z-10 shadow-tcn-overlay border-r border-[#B9D3E4]/15"
            style={{ backgroundImage: 'linear-gradient(180deg, #001D39 0%, #10243A 55%, #0B1F33 100%)' }}
          >
            <div className="flex items-center justify-between px-4 py-2.5 border-b border-[#B9D3E4]/14 shrink-0">
              <span className="text-[12px] font-semibold text-[#D1E2EF] uppercase tracking-wider">Navigation</span>
              <button
                type="button"
                onClick={onCloseMobile}
                className="min-w-[38px] min-h-[38px] rounded-[8px] hover:bg-[#1C3A56] text-[#D1E2EF] hover:text-[#FFFFFF] flex items-center justify-center"
                aria-label="Close menu"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
            {renderNavContent(false)}
          </aside>
        </div>
      )}
    </>
  );
};
