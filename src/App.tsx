import React, { useState, useEffect, Suspense, lazy } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { TableProvider } from './context/TableContext';
import { CafeProvider } from './context/CafeContext';
import { CustomerProvider } from './context/CustomerContext';
import { BillingProvider } from './context/BillingContext';
import { ToastProvider, useToast } from './context/ToastContext';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { MainLayout } from './components/layout/MainLayout';
import { ActiveNavTab } from './components/layout/SidebarNav';

import {
  DashboardSkeleton,
  FloorPlanSkeleton,
  CafePOSSkeleton,
  CustomerListSkeleton,
  RevenueReportsSkeleton,
  TableStudioSkeleton,
  BookingManagerSkeleton,
} from './components/ui/Skeleton';

import { LoginScreen } from './features/auth/LoginScreen';
import { ShieldAlert } from 'lucide-react';

const DashboardOverview = lazy(() =>
  import('./features/dashboard/DashboardOverview').then((m) => ({ default: m.DashboardOverview }))
);
const TableFloorPlan = lazy(() =>
  import('./features/tables/TableFloorPlan').then((m) => ({ default: m.TableFloorPlan }))
);
const BookingManager = lazy(() =>
  import('./features/tables/BookingManager').then((m) => ({ default: m.BookingManager }))
);
const CafePOS = lazy(() =>
  import('./features/cafe/CafePOS').then((m) => ({ default: m.CafePOS }))
);
const InventoryManager = lazy(() =>
  import('./features/inventory/InventoryManager').then((m) => ({ default: m.InventoryManager }))
);
const CustomerList = lazy(() =>
  import('./features/crm/CustomerList').then((m) => ({ default: m.CustomerList }))
);
const StaffManager = lazy(() =>
  import('./features/admin/StaffManager').then((m) => ({ default: m.StaffManager }))
);
const BranchManagement = lazy(() =>
  import('./features/admin/BranchManagement').then((m) => ({ default: m.BranchManagement }))
);
const RevenueReports = lazy(() =>
  import('./features/reports/RevenueReports').then((m) => ({ default: m.RevenueReports }))
);
const AnalyticsView = lazy(() =>
  import('./features/analytics/AnalyticsView').then((m) => ({ default: m.AnalyticsView }))
);
const SettingsHub = lazy(() =>
  import('./features/admin/SettingsHub').then((m) => ({ default: m.SettingsHub }))
);

const VALID_TABS = new Set<ActiveNavTab>([
  'dashboard',
  'tables',
  'table-studio',
  'bookings',
  'cafe',
  'cafe-studio',
  'kitchen',
  'inventory',
  'crm',
  'staff',
  'branches',
  'billing',
  'reports',
  'analytics',
  'settings',
  'receipt-settings',
  'database',
  'security',
]);

function resolveInitialTab(): ActiveNavTab {
  if (typeof window === 'undefined') return 'dashboard';
  const param =
    new URLSearchParams(window.location.search).get('tab') ||
    window.location.hash.replace(/^#/, '');
  return VALID_TABS.has(param as ActiveNavTab) ? (param as ActiveNavTab) : 'dashboard';
}

export const AppContent: React.FC<{
  currentTab?: ActiveNavTab;
  onTabChange?: (tab: ActiveNavTab) => void;
}> = ({ currentTab: controlledTab, onTabChange }) => {
  const [internalTab, setInternalTab] = useState<ActiveNavTab>(resolveInitialTab);
  const currentTab = controlledTab ?? internalTab;
  const setCurrentTab = onTabChange ?? setInternalTab;
  const [globalSearch, setGlobalSearch] = useState('');
  const { isAuthenticated, isAdmin, isSuperAdmin, currentUser, logout } = useAuth();
  const { info } = useToast();
  const prevUserIdRef = React.useRef<string | null>(null);

  useEffect(() => {
    const uid = currentUser?.id ?? null;
    if (prevUserIdRef.current && prevUserIdRef.current !== uid) {
      // Clear previous user's active tab on logout or account switch so the next
      // Branch Admin / Staff always starts cleanly on their own Overview dashboard.
      setCurrentTab('dashboard');
    }
    prevUserIdRef.current = uid;
  }, [currentUser?.id, setCurrentTab]);

  useEffect(() => {
    const handleGlobalShortcuts = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }

      if (e.altKey) {
        switch (e.key) {
          case '1':
            e.preventDefault();
            setCurrentTab('dashboard');
            break;
          case '2':
            e.preventDefault();
            setCurrentTab('bookings');
            break;
          case '3':
            e.preventDefault();
            setCurrentTab('tables');
            break;
          case '4':
            e.preventDefault();
            setCurrentTab('cafe');
            break;
          case '5':
            e.preventDefault();
            setCurrentTab('inventory');
            break;
          case 'l':
          case 'L':
            e.preventDefault();
            logout();
            info('Terminal session locked', 'Security Lock');
            break;
          default:
            break;
        }
      }
    };

    window.addEventListener('keydown', handleGlobalShortcuts);
    return () => window.removeEventListener('keydown', handleGlobalShortcuts);
  }, [logout, info]);

  if (!isAuthenticated) {
    return <LoginScreen />;
  }

  return (
    <MainLayout
      currentTab={currentTab}
      onSelectTab={setCurrentTab}
      globalSearch={globalSearch}
      onGlobalSearchChange={(q) => setGlobalSearch(q)}
    >
      <ErrorBoundary key={currentTab} fallbackTitle={`Error in ${currentTab.toUpperCase()} Panel`}>
        {currentTab === 'dashboard' && (
          <Suspense fallback={<DashboardSkeleton />}>
            <DashboardOverview onNavigate={(tab) => setCurrentTab(tab)} />
          </Suspense>
        )}

        {currentTab === 'bookings' && (
          <Suspense fallback={<BookingManagerSkeleton />}>
            <BookingManager onOpenTables={() => setCurrentTab('tables')} />
          </Suspense>
        )}

        {(currentTab === 'tables' || currentTab === 'table-studio') && (
          <Suspense fallback={<FloorPlanSkeleton />}>
            <TableFloorPlan
              key={currentTab}
              initialSubTab={currentTab === 'table-studio' ? 'studio' : 'floor'}
              onNavigateToCafePOS={() => setCurrentTab('cafe')}
            />
          </Suspense>
        )}

        {(currentTab === 'cafe' ||
          currentTab === 'kitchen' ||
          currentTab === 'billing' ||
          currentTab === 'cafe-studio') && (
          <Suspense fallback={<CafePOSSkeleton />}>
            <CafePOS
              key={currentTab}
              initialSubTab={
                currentTab === 'kitchen'
                  ? 'kitchen'
                  : currentTab === 'billing'
                  ? 'history'
                  : currentTab === 'cafe-studio'
                  ? 'menu'
                  : 'pos'
              }
            />
          </Suspense>
        )}

        {currentTab === 'inventory' && (
          <Suspense fallback={<TableStudioSkeleton />}>
            <InventoryManager />
          </Suspense>
        )}

        {currentTab === 'crm' && (
          <Suspense fallback={<CustomerListSkeleton />}>
            <CustomerList />
          </Suspense>
        )}

        {currentTab === 'branches' &&
          (isSuperAdmin ? (
            <Suspense fallback={<TableStudioSkeleton />}>
              <BranchManagement onOpenBranchDashboard={() => setCurrentTab('dashboard')} />
            </Suspense>
          ) : (
            <AccessDeniedNotice
              title="Super Admin Access Required"
              description="Branch Management and consolidated 3-branch controls are restricted exclusively to the Main Owner."
              onGoBack={() => setCurrentTab('dashboard')}
            />
          ))}

        {currentTab === 'staff' &&
          (isAdmin ? (
            <Suspense fallback={<TableStudioSkeleton />}>
              <StaffManager />
            </Suspense>
          ) : (
            <AccessDeniedNotice onGoBack={() => setCurrentTab('dashboard')} />
          ))}

        {currentTab === 'reports' &&
          (isAdmin ? (
            <Suspense fallback={<RevenueReportsSkeleton />}>
              <RevenueReports />
            </Suspense>
          ) : (
            <AccessDeniedNotice onGoBack={() => setCurrentTab('dashboard')} />
          ))}

        {currentTab === 'analytics' &&
          (isAdmin ? (
            <Suspense fallback={<RevenueReportsSkeleton />}>
              <AnalyticsView />
            </Suspense>
          ) : (
            <AccessDeniedNotice onGoBack={() => setCurrentTab('dashboard')} />
          ))}

        {(currentTab === 'settings' ||
          currentTab === 'receipt-settings' ||
          currentTab === 'database' ||
          currentTab === 'security') &&
          (isAdmin ? (
            (currentTab === 'database' || currentTab === 'security') && !isSuperAdmin ? (
              <AccessDeniedNotice
                title="Super Admin Access Required"
                description="Database configuration and master PIN security are restricted exclusively to the Main Owner."
                onGoBack={() => setCurrentTab('settings')}
              />
            ) : (
              <Suspense fallback={<TableStudioSkeleton />}>
                <SettingsHub
                  key={currentTab}
                  initialSection={
                    isSuperAdmin && currentTab === 'database'
                      ? 'database'
                      : isSuperAdmin && currentTab === 'security'
                      ? 'security'
                      : 'receipt'
                  }
                />
              </Suspense>
            )
          ) : (
            <AccessDeniedNotice onGoBack={() => setCurrentTab('dashboard')} />
          ))}
      </ErrorBoundary>
    </MainLayout>
  );
};

const AccessDeniedNotice: React.FC<{
  onGoBack: () => void;
  title?: string;
  description?: string;
}> = ({
  onGoBack,
  title = 'Admin Access Required',
  description = 'This section is restricted to BREAK Administrators. Please sign in with an Admin PIN.',
}) => {
  return (
    <div className="bg-[#FFFFFF] border border-[#E3ECF2] rounded-[14px] p-8 sm:p-12 text-center max-w-md mx-auto my-12 space-y-4">
      <div className="w-12 h-12 rounded-[10px] bg-[#DC2626]/15 text-[#B91C1C] flex items-center justify-center mx-auto border border-[#DC2626]/30">
        <ShieldAlert className="w-6 h-6" aria-hidden="true" />
      </div>
      <h3 className="text-[16px] font-semibold text-[#001D39]">{title}</h3>
      <p className="text-[13px] text-[#567C8E] leading-relaxed">{description}</p>
      <button
        type="button"
        onClick={onGoBack}
        className="min-h-[42px] px-6 rounded-[10px] bg-[#0A4174] hover:bg-[#001D39] text-[#FFFFFF] text-[13px] font-semibold transition-colors"
      >
        Return to Overview
      </button>
    </div>
  );
};

const BranchScopedProviders: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { activeBranchId } = useAuth();
  return (
    <TableProvider key={`tbl-${activeBranchId}`}>
      <CafeProvider key={`cafe-${activeBranchId}`}>
        <CustomerProvider key={`crm-${activeBranchId}`}>
          <BillingProvider key={`bill-${activeBranchId}`}>
            {children}
          </BillingProvider>
        </CustomerProvider>
      </CafeProvider>
    </TableProvider>
  );
};

export const App: React.FC = () => {
  const [currentTab, setCurrentTab] = useState<ActiveNavTab>(resolveInitialTab);
  return (
    <ErrorBoundary>
      <ToastProvider>
        <AuthProvider>
          <BranchScopedProviders>
            <AppContent currentTab={currentTab} onTabChange={setCurrentTab} />
          </BranchScopedProviders>
        </AuthProvider>
      </ToastProvider>
    </ErrorBoundary>
  );
};

export default App;
