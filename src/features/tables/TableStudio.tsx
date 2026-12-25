/* Brex Design System – Verified: High-contrast Fintech, Inter typography, 0px letter spacing, Deep Green & Subtle Orange */

import React, { useState } from 'react';
import { useTables } from '../../context/TableContext';
import { Table, TableArea, TableType } from '../../types/table.types';
import { formatINR } from '../../utils/formatters';
import { formatAreaRateSummary, getDefaultRateForTable, getTableArea, getTableAreaLabel } from '../../utils/tableArea';
import {
  Plus,
  Edit2,
  Trash2,
  Wrench,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';

export const TableStudio: React.FC = () => {
  const { tables, addTable, updateTable, deleteTable, activeSessionsMap } = useTables();

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingTable, setEditingTable] = useState<Table | null>(null);
  const [deletingTable, setDeletingTable] = useState<Table | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Form states
  const [tableName, setTableName] = useState('');
  const [shortCode, setShortCode] = useState('');
  const [tableType, setTableType] = useState<TableType | ''>('');
  const [tableArea, setTableArea] = useState<TableArea>('ac');
  const [tableSize, setTableSize] = useState('');
  const [clothColor, setClothColor] = useState('');
  const [ratePerHour, setRatePerHour] = useState('');
  const [ratePerMinute, setRatePerMinute] = useState('');
  const [minMinutes, setMinMinutes] = useState('');
  const [areaFilter, setAreaFilter] = useState<'all' | 'ac' | 'non_ac'>('all');

  const poolCount = tables.filter((t) => t.type === 'pool').length;
  const snookerCount = tables.filter((t) => t.type === 'snooker').length;
  const acCount = tables.filter((t) => getTableArea(t) === 'ac').length;
  const nonAcCount = tables.filter((t) => getTableArea(t) === 'non_ac').length;
  const avgRate = Math.round(
    tables.reduce((sum, t) => sum + t.ratePerHour, 0) / (tables.length || 1)
  );

  const resetForm = () => {
    setTableName('');
    setShortCode('');
    setTableType('');
    setTableArea('ac');
    setTableSize('');
    setClothColor('');
    setRatePerHour('');
    setRatePerMinute('');
    setMinMinutes('');
    setErrorMessage(null);
  };

  const handleOpenAdd = () => {
    resetForm();
    setIsAddModalOpen(true);
  };

  const handleOpenEdit = (table: Table) => {
    const resolvedArea = getTableArea(table);
    setEditingTable(table);
    setTableName(table.name);
    setShortCode(table.shortCode);
    setTableType(table.type);
    setTableArea(resolvedArea);
    setTableSize(table.size);
    setClothColor(table.clothColor);
    setRatePerHour(table.ratePerHour.toString());
    setRatePerMinute(
      table.ratePerMinute !== undefined
        ? table.ratePerMinute.toString()
        : (table.ratePerHour / 60).toFixed(2)
    );
    setMinMinutes(table.minMinutes.toString());
    setErrorMessage(null);
  };

  const handleSaveNewTable = (e: React.FormEvent) => {
    e.preventDefault();
    if (!tableName.trim() || !shortCode.trim()) {
      setErrorMessage('Please provide both a Table Name and a Short Code.');
      return;
    }

    if (!tableType) {
      setErrorMessage('Please select a game type.');
      return;
    }

    const rate = parseFloat(ratePerHour);
    const minMins = parseInt(minMinutes, 10);
    const customPerMin = parseFloat(ratePerMinute);

    if (isNaN(rate) || rate <= 0) {
      setErrorMessage('Hourly rate must be a valid positive number.');
      return;
    }

    const calculatedPerMin =
      !isNaN(customPerMin) && customPerMin > 0
        ? customPerMin
        : Number((rate / 60).toFixed(2));

    addTable({
      name: tableName.trim(),
      shortCode: shortCode.trim().toUpperCase(),
      type: tableType,
      area: tableArea,
      size: tableSize,
      clothColor,
      ratePerHour: rate,
      ratePerMinute: calculatedPerMin,
      minMinutes: isNaN(minMins) ? 0 : minMins,
      locationZone: getTableAreaLabel(tableArea),
    });

    setIsAddModalOpen(false);
    resetForm();
    setSuccessMessage(`Table "${tableName}" added to ${getTableAreaLabel(tableArea)}.`);
    setTimeout(() => setSuccessMessage(null), 3000);
  };

  const handleSaveEditTable = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTable) return;

    if (!tableType) {
      setErrorMessage('Please select a game type.');
      return;
    }

    const rate = parseFloat(ratePerHour);
    const minMins = parseInt(minMinutes, 10);
    const customPerMin = parseFloat(ratePerMinute);

    if (isNaN(rate) || rate <= 0) {
      setErrorMessage('Hourly rate must be a valid positive number.');
      return;
    }

    const calculatedPerMin =
      !isNaN(customPerMin) && customPerMin > 0
        ? customPerMin
        : Number((rate / 60).toFixed(2));

    updateTable(editingTable.id, {
      name: tableName.trim(),
      shortCode: shortCode.trim().toUpperCase(),
      type: tableType,
      area: tableArea,
      size: tableSize,
      clothColor,
      ratePerHour: rate,
      ratePerMinute: calculatedPerMin,
      minMinutes: isNaN(minMins) ? 0 : minMins,
      locationZone: getTableAreaLabel(tableArea),
    });

    setEditingTable(null);
    resetForm();
    setSuccessMessage(`Table "${tableName}" updated successfully.`);
    setTimeout(() => setSuccessMessage(null), 3000);
  };

  const handleDelete = (table: Table) => {
    setDeletingTable(table);
  };

  const confirmDeleteTable = () => {
    if (!deletingTable) return;
    const res = deleteTable(deletingTable.id);
    if (!res.success) {
      setErrorMessage(res.message || 'Failed to delete table.');
      setTimeout(() => setErrorMessage(null), 5000);
    } else {
      setSuccessMessage(`Table ${deletingTable.name} has been removed.`);
      setTimeout(() => setSuccessMessage(null), 3000);
    }
    setDeletingTable(null);
  };

  const handleToggleMaintenance = (table: Table) => {
    if (table.status === 'occupied' || table.status === 'paused') {
      setErrorMessage(`Cannot mark ${table.name} under maintenance while session is live.`);
      setTimeout(() => setErrorMessage(null), 4000);
      return;
    }
    const newStatus = table.status === 'maintenance' ? 'available' : 'maintenance';
    updateTable(table.id, { status: newStatus });
  };

  const acItems = tables.filter((t) => getTableArea(t) === 'ac');
  const nonAcItems = tables.filter((t) => getTableArea(t) === 'non_ac');
  const formatGameAreaRates = (gameType: TableType) => {
    const parts: string[] = [];
    const acRates = Array.from(new Set(acItems.filter((t) => t.type === gameType).map((t) => t.ratePerHour))).sort((a, b) => a - b);
    const nonAcRates = Array.from(new Set(nonAcItems.filter((t) => t.type === gameType).map((t) => t.ratePerHour))).sort((a, b) => a - b);
    if (acRates.length > 0) parts.push(`AC ${acRates.map((r) => formatINR(r)).join('/')}/hr`);
    if (nonAcRates.length > 0) parts.push(`Non-AC ${nonAcRates.map((r) => formatINR(r)).join('/')}/hr`);
    return parts.join(' · ') || 'No tables configured';
  };
  const visibleAreaSections: { area: TableArea; title: string; subtitle: string; items: Table[] }[] = [
    {
      area: 'ac' as TableArea,
      title: 'AC Area',
      subtitle: formatAreaRateSummary(acItems) || 'No AC tables',
      items: acItems,
    },
    {
      area: 'non_ac' as TableArea,
      title: 'Non-AC Area',
      subtitle: formatAreaRateSummary(nonAcItems) || 'No Non-AC tables',
      items: nonAcItems,
    },
  ].filter((sec) => (areaFilter === 'all' || areaFilter === sec.area) && sec.items.length > 0);

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-[20px] font-semibold text-[#F1F5F3]">
            Table Studio &amp; Configuration
          </h2>
          <p className="text-[13px] text-[#9AA8A1] mt-0.5">
            Separated into AC Area &amp; Non-AC Area. Pool tables stay grouped serially above Snooker tables.
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenAdd}
          className="min-h-[44px] px-4 rounded-[10px] bg-[#155D43] hover:bg-[#1B7354] text-[#FFFFFF] text-[13px] font-semibold transition-colors duration-150 flex items-center justify-center gap-2 shrink-0"
        >
          <Plus className="w-4 h-4 text-[#FFFFFF]" aria-hidden="true" /> Add New Table
        </button>
      </div>

      {/* Notifications */}
      {successMessage && (
        <div className="bg-[#155D43]/20 border border-[#2C3732] rounded-[10px] p-3 text-xs font-semibold text-[#4ADE80] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-[#4ADE80] shrink-0" aria-hidden="true" /> {successMessage}
        </div>
      )}
      {errorMessage && (
        <div className="bg-[#EF4444]/12 border border-[#EF4444]/30 rounded-[10px] p-3 text-xs font-semibold text-[#FCA5A5] flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-[#FCA5A5] shrink-0" aria-hidden="true" /> {errorMessage}
        </div>
      )}

      {/* Arena Inventory Statistics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#161B19] border border-[#26302C] rounded-[14px] p-5 space-y-1">
          <div className="text-xs text-[#9AA8A1] font-semibold uppercase tracking-wider">
            Total Arena Tables
          </div>
          <div className="text-2xl font-mono tabular-nums font-bold text-[#F1F5F3]">{tables.length}</div>
          <div className="text-[12px] text-[#9AA8A1]">{acCount} AC · {nonAcCount} Non-AC</div>
        </div>

        <div className="bg-[#161B19] border border-[#26302C] rounded-[14px] p-5 space-y-1">
          <div className="text-xs text-[#9AA8A1] font-semibold uppercase tracking-wider">
            Pool Tables
          </div>
          <div className="text-2xl font-mono tabular-nums font-bold text-[#4ADE80]">{poolCount}</div>
          <div className="text-[12px] text-[#9AA8A1]">{formatGameAreaRates('pool')}</div>
        </div>

        <div className="bg-[#161B19] border border-[#26302C] rounded-[14px] p-5 space-y-1">
          <div className="text-xs text-[#9AA8A1] font-semibold uppercase tracking-wider">
            Snooker Tables
          </div>
          <div className="text-2xl font-mono tabular-nums font-bold text-[#F29D5C]">{snookerCount}</div>
          <div className="text-[12px] text-[#9AA8A1]">{formatGameAreaRates('snooker')}</div>
        </div>

        <div className="bg-[#161B19] border border-[#26302C] rounded-[14px] p-5 space-y-1">
          <div className="text-xs text-[#9AA8A1] font-semibold uppercase tracking-wider">
            Average Hourly Rate
          </div>
          <div className="text-2xl font-mono tabular-nums font-bold text-[#4ADE80]">{formatINR(avgRate)}/hr</div>
          <div className="text-[12px] text-[#9AA8A1]">Across all active inventory</div>
        </div>
      </div>

      {/* Area Filter Bar */}
      <div className="inline-flex bg-[#161B19] border border-[#26302C] p-1 rounded-[10px] gap-1">
        {[
          { id: 'all', label: `All Areas (${tables.length})` },
          { id: 'ac', label: `AC Area (${acCount})` },
          { id: 'non_ac', label: `Non-AC Area (${nonAcCount})` },
        ].map((pill) => (
          <button
            key={pill.id}
            type="button"
            onClick={() => setAreaFilter(pill.id as typeof areaFilter)}
            className={`px-3.5 py-2 rounded-[8px] text-[12px] font-semibold transition-colors ${
              areaFilter === pill.id
                ? 'bg-[#155D43] text-[#F1F5F3]'
                : 'text-[#9AA8A1] hover:text-[#F1F5F3]'
            }`}
          >
            {pill.label}
          </button>
        ))}
      </div>

      {/* Area-Separated Editable Table Catalog Lists */}
      {visibleAreaSections.map((section) => (
        <div
          key={section.area}
          className="bg-[#161B19] border border-[#26302C] rounded-[14px] overflow-hidden shadow-sm"
        >
          <div
            className={`px-4 sm:px-6 py-3.5 border-b border-[#26302C] flex flex-wrap items-center justify-between gap-2 ${
              section.area === 'ac' ? 'bg-[#155D43] text-[#F1F5F3]' : 'bg-[#1D2421] text-[#F1F5F3]'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <span
                className={`w-2.5 h-2.5 rounded-full ${
                  section.area === 'ac' ? 'bg-[#E07A2F]' : 'bg-[#155D43]'
                }`}
              />
              <h3 className={`text-[15px] font-semibold ${section.area === 'ac' ? 'text-[#FFFFFF]' : 'text-[#F1F5F3]'}`}>
                {section.title} ({section.items.length})
              </h3>
            </div>
            <span className={`text-[12px] font-medium ${section.area === 'ac' ? 'text-[#FFFFFF]/90' : 'text-[#9AA8A1]'}`}>
              {section.subtitle}
            </span>
          </div>

          {/* Mobile Cards View (< md) */}
          <div className="md:hidden divide-y divide-[#232B28]">
            {section.items.map((table) => {
              const hasSession = !!activeSessionsMap[table.id];
              return (
                <div key={table.id} className="p-4 space-y-3 text-[13px]">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-[#4ADE80]">{table.shortCode}</span>
                        <span className="font-medium text-[#F1F5F3]">{table.name}</span>
                      </div>
                      <div className="text-[12px] text-[#9AA8A1] mt-0.5 capitalize">
                        {table.type} · {table.size} · {table.clothColor}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-mono tabular-nums font-medium text-[#F1F5F3]">{formatINR(table.ratePerHour)}/hr</div>
                      <div className="text-[12px] font-mono tabular-nums text-[#F29D5C]">
                        ₹{(table.ratePerMinute ?? (table.ratePerHour / 60)).toFixed(2)}/min
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <div>
                      {table.status === 'available' && <Badge variant="emerald" dot size="sm">Available</Badge>}
                      {table.status === 'occupied' && <Badge variant="rose" dot size="sm">Live Session</Badge>}
                      {table.status === 'paused' && <Badge variant="amber" dot size="sm">Paused</Badge>}
                      {table.status === 'maintenance' && <Badge variant="slate" size="sm">Maintenance</Badge>}
                    </div>
                    <span className="text-[12px] text-[#9AA8A1]">Min {table.minMinutes} mins</span>
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => handleToggleMaintenance(table)}
                      aria-label={`Toggle maintenance for ${table.name}`}
                      className="flex-1 min-h-[44px] px-2.5 rounded-[8px] border border-[#26302C] bg-[#161B19] hover:bg-[#1D2421] text-[#F1F5F3] text-[12px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <Wrench className="w-3.5 h-3.5" aria-hidden="true" /> Maint.
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenEdit(table)}
                      aria-label={`Edit ${table.name}`}
                      className="flex-1 min-h-[44px] px-2.5 rounded-[8px] bg-[#155D43]/20 hover:bg-[#155D43]/28 text-[#4ADE80] text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <Edit2 className="w-3.5 h-3.5" aria-hidden="true" /> Edit
                    </button>
                    <button
                      type="button"
                      disabled={hasSession}
                      onClick={() => handleDelete(table)}
                      aria-label={hasSession ? `Cannot delete ${table.name} while live` : `Delete ${table.name}`}
                      className={`min-w-[44px] min-h-[44px] rounded-[8px] inline-flex items-center justify-center transition-colors ${
                        hasSession
                          ? 'bg-[#1D2421] text-[#9AA8A1] cursor-not-allowed opacity-60'
                          : 'bg-[#EF4444]/12 hover:bg-[#DC2626] hover:text-white text-[#FCA5A5] border border-[#EF4444]/30'
                      }`}
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Table View (>= md) */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full min-w-[700px] text-left text-[13px]">
              <thead>
                <tr className="bg-[#1D2421]/70 border-b border-[#26302C] text-[#9AA8A1] font-semibold text-[12px]">
                  <th className="px-6 py-3">Code</th>
                  <th className="px-6 py-3">Table Name</th>
                  <th className="px-6 py-3">Type &amp; Size</th>
                  <th className="px-6 py-3">Cloth / Felt</th>
                  <th className="px-6 py-3">Hourly Rate</th>
                  <th className="px-6 py-3">Min Duration</th>
                  <th className="px-6 py-3">Status</th>
                  <th className="px-6 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#232B28]">
                {section.items.map((table) => {
                  const hasSession = !!activeSessionsMap[table.id];
                  return (
                    <tr
                      key={table.id}
                      className="hover:bg-[#1D2421]/50 transition-colors duration-150"
                    >
                      <td className="px-6 py-4 font-mono font-bold text-[#4ADE80]">
                        {table.shortCode}
                      </td>
                      <td className="px-6 py-4">
                        <div className="font-medium text-[#F1F5F3]">{table.name}</div>
                        <div className="text-[12px] text-[#9AA8A1]">{getTableAreaLabel(getTableArea(table))}</div>
                      </td>
                      <td className="px-6 py-4">
                        <span className="capitalize font-medium text-[#F1F5F3]">
                          {table.type}
                        </span>
                        <div className="text-[12px] text-[#9AA8A1]">{table.size}</div>
                      </td>
                      <td className="px-6 py-4 text-[#9AA8A1]">
                        {table.clothColor}
                      </td>
                      <td className="px-6 py-4 font-mono tabular-nums font-medium text-[#F1F5F3]">
                        <div>{formatINR(table.ratePerHour)}/hr</div>
                        <div className="text-[12px] text-[#F29D5C] font-normal">
                          ₹{(table.ratePerMinute ?? (table.ratePerHour / 60)).toFixed(2)}/min
                        </div>
                      </td>
                      <td className="px-6 py-4 text-[#9AA8A1] tabular-nums">
                        {table.minMinutes} mins
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        {table.status === 'available' && (
                          <Badge variant="emerald" dot size="sm">Available</Badge>
                        )}
                        {table.status === 'occupied' && (
                          <Badge variant="rose" dot size="sm">Live Session</Badge>
                        )}
                        {table.status === 'paused' && (
                          <Badge variant="amber" dot size="sm">Paused</Badge>
                        )}
                        {table.status === 'maintenance' && (
                          <Badge variant="slate" size="sm">Maintenance</Badge>
                        )}
                      </td>
                      <td className="px-6 py-4 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => handleToggleMaintenance(table)}
                            title="Toggle Maintenance"
                            aria-label={`Toggle maintenance for ${table.name}`}
                            className="min-w-[40px] min-h-[40px] rounded-[8px] border border-[#26302C] bg-[#161B19] hover:bg-[#1D2421] text-[#9AA8A1] hover:text-[#F1F5F3] inline-flex items-center justify-center transition-colors"
                          >
                            <Wrench className="w-4 h-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(table)}
                            title="Edit Table Details"
                            aria-label={`Edit ${table.name}`}
                            className="min-w-[40px] min-h-[40px] rounded-[8px] bg-[#155D43]/20 hover:bg-[#155D43]/28 text-[#4ADE80] inline-flex items-center justify-center transition-colors"
                          >
                            <Edit2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            disabled={hasSession}
                            onClick={() => handleDelete(table)}
                            title={hasSession ? 'Cannot delete live table' : 'Delete Table'}
                            aria-label={hasSession ? `Cannot delete ${table.name} while live` : `Delete ${table.name}`}
                            className={`min-w-[40px] min-h-[40px] rounded-[8px] inline-flex items-center justify-center transition-colors ${
                              hasSession
                                ? 'bg-[#1D2421] text-[#9AA8A1] cursor-not-allowed opacity-60'
                                : 'bg-[#EF4444]/12 hover:bg-[#DC2626] hover:text-white text-[#FCA5A5] border border-[#EF4444]/30'
                            }`}
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ))}

      {/* Modal: Add or Edit Table */}
      <Modal
        isOpen={Boolean(isAddModalOpen || editingTable)}
        onClose={() => {
          setIsAddModalOpen(false);
          setEditingTable(null);
        }}
        title={editingTable ? `Edit ${editingTable.name}` : 'Add New Table'}
        maxWidth="lg"
        footer={
          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 w-full">
            <Button
              type="button"
              variant="secondary"
              size="md"
              onClick={() => {
                setIsAddModalOpen(false);
                setEditingTable(null);
              }}
              className="w-full sm:w-auto"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="table-studio-form"
              variant="primary"
              size="md"
              className="w-full sm:w-auto"
            >
              {editingTable ? 'Save Changes' : 'Create Table'}
            </Button>
          </div>
        }
      >
        <form
          id="table-studio-form"
          onSubmit={editingTable ? handleSaveEditTable : handleSaveNewTable}
          className="space-y-4 text-xs"
        >
          {errorMessage && (
            <div className="bg-[#EF4444]/12 border border-[#EF4444]/30 text-[#FCA5A5] p-3 rounded-[6px] font-medium">
              {errorMessage}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="ts-table-name" className="block font-medium text-xs text-[#F1F5F3] mb-1">
                Table Name
              </label>
              <input
                id="ts-table-name"
                type="text"
                required
                value={tableName}
                onChange={(e) => setTableName(e.target.value)}
                placeholder="Enter table name"
                className="tcn-input"
              />
            </div>
            <div>
              <label htmlFor="ts-short-code" className="block font-medium text-xs text-[#F1F5F3] mb-1">
                Short Code (2-3 chars)
              </label>
              <input
                id="ts-short-code"
                type="text"
                required
                maxLength={4}
                value={shortCode}
                onChange={(e) => setShortCode(e.target.value)}
                placeholder="Enter short code"
                className="tcn-input font-mono tabular-nums font-medium uppercase"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="ts-game-type" className="block font-medium text-xs text-[#F1F5F3] mb-1">
                Game Type
              </label>
              <select
                id="ts-game-type"
                value={tableType}
                onChange={(e) => {
                  const nextType = e.target.value as TableType;
                  setTableType(nextType);
                  const nextArea: TableArea = nextType === 'snooker' ? 'ac' : tableArea;
                  if (nextType === 'snooker') setTableArea('ac');
                  if (!editingTable || !ratePerHour) {
                    const defaultRate = getDefaultRateForTable(nextType, nextArea);
                    setRatePerHour(String(defaultRate));
                    setRatePerMinute((defaultRate / 60).toFixed(2));
                  }
                }}
                className="tcn-input"
              >
                <option value="" disabled>Select game type</option>
                <option value="pool">Pool Table</option>
                <option value="snooker">Snooker Table</option>
              </select>
            </div>
            <div>
              <label htmlFor="ts-table-size" className="block font-medium text-xs text-[#F1F5F3] mb-1">
                Table Size
              </label>
              <input
                id="ts-table-size"
                type="text"
                value={tableSize}
                onChange={(e) => setTableSize(e.target.value)}
                placeholder="Enter table size"
                className="tcn-input"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="ts-rate-hour" className="block font-medium text-xs text-[#F1F5F3] mb-1">
                Hourly Rate (₹)
              </label>
              <input
                id="ts-rate-hour"
                type="number"
                required
                min={0}
                step="any"
                value={ratePerHour}
                onChange={(e) => {
                  setRatePerHour(e.target.value);
                  const num = Number(e.target.value);
                  if (!isNaN(num) && num > 0) {
                    setRatePerMinute((num / 60).toFixed(2));
                  }
                }}
                placeholder="e.g. 180"
                className="tcn-input font-mono tabular-nums font-medium"
              />
            </div>
            <div>
              <label htmlFor="ts-rate-min" className="block font-medium text-xs text-[#F1F5F3] mb-1">
                Rate / Minute (₹)
              </label>
              <input
                id="ts-rate-min"
                type="number"
                step="any"
                min="0"
                value={ratePerMinute}
                onChange={(e) => {
                  setRatePerMinute(e.target.value);
                  const num = Number(e.target.value);
                  if (!isNaN(num) && num > 0) {
                    setRatePerHour(Math.round(num * 60).toString());
                  }
                }}
                placeholder="e.g. 3.00"
                className="tcn-input text-[#4ADE80] font-mono tabular-nums font-semibold"
              />
            </div>
            <div>
              <label htmlFor="ts-min-duration" className="block font-medium text-xs text-[#F1F5F3] mb-1">
                Min Duration (mins)
              </label>
              <input
                id="ts-min-duration"
                type="number"
                min={0}
                step="any"
                value={minMinutes}
                onChange={(e) => setMinMinutes(e.target.value)}
                placeholder="0 = Exact Time"
                className="tcn-input font-mono tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="ts-cloth-color" className="block font-medium text-xs text-[#F1F5F3] mb-1">
                Cloth / Felt Color
              </label>
              <input
                id="ts-cloth-color"
                type="text"
                value={clothColor}
                onChange={(e) => setClothColor(e.target.value)}
                placeholder="Enter cloth color"
                className="tcn-input"
              />
            </div>
            <div>
              <label htmlFor="ts-location-zone" className="block font-medium text-xs text-[#F1F5F3] mb-1">
                Table Area
              </label>
              <select
                id="ts-location-zone"
                value={tableArea}
                onChange={(e) => {
                  const nextArea = e.target.value as TableArea;
                  setTableArea(nextArea);
                  if (tableType) {
                    const defaultRate = getDefaultRateForTable(tableType, nextArea);
                    setRatePerHour(String(defaultRate));
                    setRatePerMinute((defaultRate / 60).toFixed(2));
                  }
                }}
                className="tcn-input"
              >
                <option value="ac">
                  AC Area{formatAreaRateSummary(acItems) ? ` (${formatAreaRateSummary(acItems)})` : ''}
                </option>
                <option value="non_ac">
                  Non-AC Area{formatAreaRateSummary(nonAcItems) ? ` (${formatAreaRateSummary(nonAcItems)})` : ''}
                </option>
              </select>
            </div>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={!!deletingTable}
        onClose={() => setDeletingTable(null)}
        onConfirm={confirmDeleteTable}
        title="Delete Table"
        message={
          deletingTable
            ? `Are you sure you want to delete ${deletingTable.name} (${deletingTable.shortCode})? Historical invoices keep referencing this table name.`
            : ''
        }
        confirmLabel="Delete Table"
        variant="danger"
      />
    </div>
  );
};
