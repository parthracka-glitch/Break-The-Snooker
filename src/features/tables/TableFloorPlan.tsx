import React, { useState, useMemo } from 'react';
import { Table } from '../../types/table.types';
import { TableCard } from './TableCard';
import { TableDetailModal } from './TableDetailModal';
import { TransferTableModal } from './TransferTableModal';
import { EndSessionConfirmModal } from './EndSessionConfirmModal';
import { TableStudio } from './TableStudio';
import { useTables } from '../../context/TableContext';
import { useCafe } from '../../context/CafeContext';
import { useBilling } from '../../context/BillingContext';
import { useAuth } from '../../context/AuthContext';
import { SettleBillModal } from '../billing/SettleBillModal';
import { InvoiceReceipt } from '../billing/InvoiceReceipt';
import { ManualNotebookEntryModal } from '../billing/ManualNotebookEntryModal';
import { FloorPlanSkeleton } from '../../components/ui/Skeleton';
import { getTableArea, groupTablesByArea } from '../../utils/tableArea';
import { TableAreaHeader } from '../../components/tables/TableAreaHeader';
import { Sliders, BookOpen, Grid, Plus } from 'lucide-react';

interface TableFloorPlanProps {
  onNavigateToCafePOS: (tableId?: string) => void;
  initialSubTab?: 'floor' | 'studio';
}

type TableViewFilter = 'all' | 'pool' | 'snooker' | 'ac' | 'non_ac';

export const TableFloorPlan: React.FC<TableFloorPlanProps> = ({
  onNavigateToCafePOS,
  initialSubTab = 'floor',
}) => {
  const { tables, isLoading, openWalkInModal, activeSessionsMap, pauseSession } = useTables();
  const { setSelectedTableId, setCartDestination } = useCafe();
  const { activeBillModal, setActiveBillModal } = useBilling();
  const { isAdmin } = useAuth();

  const [subTab, setSubTab] = useState<'floor' | 'studio'>(initialSubTab);
  const [filter, setFilter] = useState<TableViewFilter>('all');
  const [detailTable, setDetailTable] = useState<Table | null>(null);
  const [transferModalTable, setTransferModalTable] = useState<Table | null>(null);
  const [confirmEndTable, setConfirmEndTable] = useState<Table | null>(null);
  const [settleModalState, setSettleModalState] = useState<{ table: Table; autoPaused: boolean } | null>(null);
  const [isManualModalOpen, setIsManualModalOpen] = useState(false);

  const filteredTables = useMemo(() => {
    switch (filter) {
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
  }, [tables, filter]);

  if (isLoading && tables.length === 0) {
    return <FloorPlanSkeleton />;
  }

  if (subTab === 'studio' && isAdmin) {
    return (
      <div className="space-y-5">
        <div className="flex items-center justify-between">
          <div className="inline-flex bg-[#E2F0F9] border border-[#E2F0F9] p-1 rounded-[10px] gap-1">
            <button
              type="button"
              onClick={() => setSubTab('floor')}
              className="px-3.5 py-2 rounded-[8px] text-[13px] font-medium text-[#567C8E] hover:text-[#10243A] flex items-center gap-1.5"
            >
              <Grid className="w-4 h-4" /> All Tables
            </button>
            <button
              type="button"
              onClick={() => setSubTab('studio')}
              className="px-3.5 py-2 rounded-[8px] text-[13px] font-semibold bg-[#1769AA] text-[#FFFFFF] flex items-center gap-1.5"
            >
              <Sliders className="w-4 h-4 text-[#1769AA]" /> Table Setup &amp; Rates
            </button>
          </div>
        </div>
        <TableStudio />
      </div>
    );
  }

  const availableCount = tables.filter((t) => t.status === 'available').length;
  const occupiedCount = tables.filter((t) => t.status === 'occupied' || t.status === 'paused').length;
  const maintenanceCount = tables.filter((t) => t.status === 'maintenance').length;

  const handleAddCafeOrder = (table: Table) => {
    setSelectedTableId(table.id);
    setCartDestination('table');
    onNavigateToCafePOS(table.id);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-[20px] font-semibold text-[#10243A]">Table Management</h2>
          <p className="text-[13px] text-[#567C8E]">
            <span className="text-[#0F7B4B] font-medium">{availableCount} available</span> ·{' '}
            <span className="text-[#C53045] font-medium">{occupiedCount} active</span>
            {maintenanceCount > 0 ? ` · ${maintenanceCount} maintenance` : ''} · {tables.length} total tables
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => openWalkInModal(null)}
            className="min-h-[40px] px-4 rounded-[10px] bg-[#1769AA] hover:bg-[#10243A] text-[#FFFFFF] text-[13px] font-bold inline-flex items-center gap-1.5 transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>New Walk-in</span>
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() => setSubTab('studio')}
              className="min-h-[40px] px-3.5 rounded-[10px] bg-[#EAF5FC] border border-[#D4E5F0] hover:border-[#2685B5] text-[#10243A] text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors"
            >
              <Sliders className="w-4 h-4 text-[#0F7B4B]" />
              <span>Pricing &amp; Setup</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setIsManualModalOpen(true)}
            className="min-h-[40px] px-3.5 rounded-[10px] bg-[#EAF5FC] border border-[#D4E5F0] hover:border-[#2685B5] text-[#10243A] text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors"
          >
            <BookOpen className="w-4 h-4 text-[#1769AA]" />
            <span>Manual Entry</span>
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-nowrap overflow-x-auto max-w-full [scrollbar-width:none] [&::-webkit-scrollbar]:hidden bg-[#E2F0F9] border border-[#E2F0F9] p-1 rounded-[10px] gap-1 w-full sm:w-auto">
          {[
            { id: 'all', label: `All (${tables.length})`, desktopLabel: `All Tables (${tables.length})` },
            { id: 'pool', label: `Pool (${tables.filter((t) => t.type === 'pool').length})`, desktopLabel: `Pool (${tables.filter((t) => t.type === 'pool').length})` },
            { id: 'snooker', label: `Snooker (${tables.filter((t) => t.type === 'snooker').length})`, desktopLabel: `Snooker (${tables.filter((t) => t.type === 'snooker').length})` },
            { id: 'ac', label: `AC (${tables.filter((t) => getTableArea(t) === 'ac').length})`, desktopLabel: `AC (${tables.filter((t) => getTableArea(t) === 'ac').length})` },
            { id: 'non_ac', label: `Non-AC (${tables.filter((t) => getTableArea(t) === 'non_ac').length})`, desktopLabel: `Non-AC (${tables.filter((t) => getTableArea(t) === 'non_ac').length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id as TableViewFilter)}
              className={`min-h-[36px] px-2.5 sm:px-3.5 rounded-[8px] text-[11px] sm:text-[12px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                filter === tab.id
                  ? 'bg-[#1769AA] text-[#FFFFFF]'
                  : 'text-[#567C8E] hover:text-[#10243A] hover:bg-[#EAF5FC]'
              }`}
            >
              <span className="sm:hidden">{tab.label}</span>
              <span className="hidden sm:inline">{tab.desktopLabel}</span>
            </button>
          ))}
        </div>

        <div className="hidden sm:flex items-center gap-3 text-[11px] text-[#567C8E]">
          <span className="inline-flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-[#16A765]" />Available</span>
          <span className="inline-flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-[#E5485D]" />Occupied</span>
          <span className="inline-flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-[#2685B5]" />Reserved</span>
          <span className="inline-flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-[#718096]" />Maintenance</span>
        </div>
      </div>

      {/* Separate AC & Non-AC Sections (Clean 2-Column Desktop Grid inside each) */}
      <div className="space-y-5">
        {groupTablesByArea(filteredTables).map((section) => (
          <section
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
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              {section.items.map((table) => (
                <TableCard
                  key={table.id}
                  table={table}
                  onCardClick={(tbl) => setDetailTable(tbl)}
                  onStartSession={(tbl) => openWalkInModal(tbl.id)}
                  onTransfer={(tbl) => setTransferModalTable(tbl)}
                  onAddCafeOrder={handleAddCafeOrder}
                  onSettleBill={(tbl) => setConfirmEndTable(tbl)}
                />
              ))}
            </div>
          </section>
        ))}
      </div>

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

      <ManualNotebookEntryModal
        isOpen={isManualModalOpen}
        onClose={() => setIsManualModalOpen(false)}
      />
    </div>
  );
};
