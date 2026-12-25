import React, { useMemo, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { BRANCHES } from '../../config/branches';
import { BranchId } from '../../types/branch.types';
import { Table } from '../../types/table.types';
import { Bill } from '../../types/billing.types';
import { MenuItem } from '../../types/cafe.types';
import { loadFromBranchStorage } from '../../utils/storage';
import { loadAuditLogs } from '../../utils/auditLog';
import { formatDateTime, formatINR, getBillDateString, getOperatingDateString } from '../../utils/formatters';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { useToast } from '../../context/ToastContext';
import {
  Building2,
  ShieldAlert,
  UserCog,
  KeyRound,
  Power,
  ArrowRight,
  ScrollText,
  AlertCircle,
} from 'lucide-react';

interface BranchManagementProps {
  onOpenBranchDashboard: (branchId: BranchId) => void;
}

export const BranchManagement: React.FC<BranchManagementProps> = ({ onOpenBranchDashboard }) => {
  const {
    isSuperAdmin,
    staffList,
    activeBranchId,
    switchBranch,
    upsertBranchAdmin,
    resetUserPin,
    updateStaffMember,
  } = useAuth();
  const { success, error: toastError } = useToast();

  const [manageBranchId, setManageBranchId] = useState<BranchId | null>(null);
  const [adminName, setAdminName] = useState('');
  const [adminUsername, setAdminUsername] = useState('');
  const [adminPhone, setAdminPhone] = useState('');
  const [adminPin, setAdminPin] = useState('');
  const [manageError, setManageError] = useState<string | null>(null);

  const [resetTarget, setResetTarget] = useState<{ id: string; name: string; branchName: string } | null>(null);
  const [resetPinVal, setResetPinVal] = useState('');
  const [resetPinConfirm, setResetPinConfirm] = useState('');
  const [resetError, setResetError] = useState<string | null>(null);

  const [auditBranchFilter, setAuditBranchFilter] = useState<'all' | BranchId>('all');
  const [auditTick, setAuditTick] = useState(0);

  const branchCards = useMemo(() => {
    return BRANCHES.map((branch) => {
      const branchTodayStr = getOperatingDateString(new Date(), branch.id);
      const admin = staffList.find((u) => u.role === 'admin' && u.branchId === branch.id) || null;
      const bTables = loadFromBranchStorage<Table[]>(branch.id, 'tables', []);
      const bSessions = loadFromBranchStorage<Array<{ status?: string; isDeleted?: boolean }>>(branch.id, 'sessions', []);
      const bBills = loadFromBranchStorage<Bill[]>(branch.id, 'bills', []);
      const bMenu = loadFromBranchStorage<MenuItem[]>(branch.id, 'menu', []);

      const activeCount = Array.isArray(bSessions)
        ? bSessions.filter((s) => s.status !== 'completed' && !s.isDeleted).length
        : 0;
      const todayRev = Array.isArray(bBills)
        ? bBills
            .filter((b) => !b.isDeleted && b.status !== 'voided' && getBillDateString(b, branch.id) === branchTodayStr)
            .reduce((sum, b) => sum + Math.round((b.paidAmount ?? (b.status === 'settled' ? b.finalTotal : 0)) * 100), 0) / 100
        : 0;
      const lowStock = Array.isArray(bMenu)
        ? bMenu.filter(
            (m) => !m.isArchived && m.trackStock !== false && (m.stockQuantity ?? 0) <= (m.minStockThreshold ?? 5)
          ).length
        : 0;

      return {
        branch,
        admin,
        totalTables: bTables.length > 0 ? bTables.length : 6,
        activeCount,
        todayRev,
        lowStock,
      };
    });
  }, [staffList, auditTick]);

  const auditLogs = useMemo(() => {
    const all = loadAuditLogs();
    if (auditBranchFilter === 'all') return all.slice(0, 40);
    return all.filter((l) => l.branchId === auditBranchFilter || l.branchId === 'all').slice(0, 40);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auditBranchFilter, auditTick]);

  if (!isSuperAdmin) {
    return (
      <div className="bg-[#FFFFFF] border border-[#E3ECF2] rounded-[14px] p-10 text-center max-w-md mx-auto my-10 space-y-3">
        <ShieldAlert className="w-8 h-8 text-[#B91C1C] mx-auto" />
        <h3 className="text-[16px] font-semibold text-[#001D39]">Super Admin Only</h3>
        <p className="text-[13px] text-[#567C8E]">
          Branch Management and multi-branch audit logs are restricted exclusively to the Main Owner.
        </p>
      </div>
    );
  }

  const openManage = (branchId: BranchId) => {
    const existing = staffList.find((u) => u.role === 'admin' && u.branchId === branchId);
    setManageBranchId(branchId);
    setAdminName(existing?.name || '');
    setAdminUsername(existing?.username || `${branchId}_admin`);
    setAdminPhone(existing?.phone || '');
    setAdminPin('');
    setManageError(null);
  };

  const handleSaveAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manageBranchId) return;
    setManageError(null);
    const res = await upsertBranchAdmin({
      branchId: manageBranchId,
      name: adminName,
      username: adminUsername,
      phone: adminPhone,
      newPin: adminPin || undefined,
    });
    if (!res.success) {
      setManageError(res.error || 'Failed to save Branch Admin.');
      return;
    }
    success(`Saved Branch Admin for ${BRANCHES.find((b) => b.id === manageBranchId)?.name}.`, 'Admin Updated');
    setManageBranchId(null);
    setAuditTick((t) => t + 1);
  };

  const handleResetPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    setResetError(null);
    if (!/^\d{4,6}$/.test(resetPinVal.trim())) {
      setResetError('New PIN must be 4 to 6 numeric digits.');
      return;
    }
    if (resetPinVal.trim() !== resetPinConfirm.trim()) {
      setResetError('PIN confirmation does not match.');
      return;
    }
    const res = await resetUserPin(resetTarget.id, resetPinVal.trim());
    if (!res.success) {
      setResetError(res.error || 'Could not reset PIN.');
      return;
    }
    success(`Rotated PIN for ${resetTarget.name}.`, 'PIN Reset Complete');
    setResetTarget(null);
    setAuditTick((t) => t + 1);
  };

  const handleToggleActive = async (id: string, name: string, currentlyActive: boolean) => {
    const res = await updateStaffMember(id, { active: !currentlyActive });
    if (!res.success) {
      toastError(res.error || 'Failed to toggle status.', 'Action Failed');
      return;
    }
    success(`${name} is now ${!currentlyActive ? 'Active' : 'Inactive'}.`, 'Status Updated');
    setAuditTick((t) => t + 1);
  };

  const consolidatedToday = branchCards.reduce((sum, c) => sum + c.todayRev, 0);
  const consolidatedActive = branchCards.reduce((sum, c) => sum + c.activeCount, 0);
  const consolidatedLow = branchCards.reduce((sum, c) => sum + c.lowStock, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-[20px] font-semibold text-[#001D39]">Branch Management (3 Locations)</h2>
          <p className="text-[13px] text-[#567C8E]">
            Manage independent Branch Admins, rotate hashed PINs, and inspect consolidated performance
          </p>
        </div>
        <div className="flex flex-wrap gap-2 text-[12px]">
          <span className="px-3 py-1.5 rounded-[9px] bg-[#FFFFFF] border border-[#E3ECF2] text-[#001D39]">
            Combined Today: <strong className="text-[#15803D] font-mono">{formatINR(consolidatedToday)}</strong>
          </span>
          <span className="px-3 py-1.5 rounded-[9px] bg-[#FFFFFF] border border-[#E3ECF2] text-[#001D39]">
            Active Tables: <strong className="text-[#0A4174] font-mono">{consolidatedActive}</strong>
          </span>
          <span className="px-3 py-1.5 rounded-[9px] bg-[#FFFFFF] border border-[#E3ECF2] text-[#001D39]">
            Low Stock: <strong className={consolidatedLow > 0 ? 'text-[#B91C1C] font-mono' : 'text-[#15803D] font-mono'}>{consolidatedLow}</strong>
          </span>
        </div>
      </div>

      {/* 3 Branch Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {branchCards.map(({ branch, admin, totalTables, activeCount, todayRev, lowStock }) => {
          const isCurrent = activeBranchId === branch.id;
          const isActiveAdmin = admin ? admin.active !== false : false;
          return (
            <div
              key={branch.id}
              className={`bg-[#FFFFFF] border rounded-[14px] p-5 flex flex-col justify-between gap-4 ${
                isCurrent ? 'border-[#0A4174]/60 ring-1 ring-[#0A4174]/25' : 'border-[#E3ECF2]'
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-10 h-10 rounded-[10px] bg-[#E3ECF2] border border-[#C7D9E5] flex items-center justify-center shrink-0">
                      <Building2 className="w-5 h-5 text-[#0A4174]" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[15px] font-semibold text-[#001D39] truncate">{branch.name}</div>
                      <div className="text-[11px] font-mono text-[#567C8E]">{branch.code} · {branch.phone}</div>
                    </div>
                  </div>
                  <Badge variant={isActiveAdmin ? 'emerald' : 'rose'} size="sm">
                    {admin ? (isActiveAdmin ? 'Active' : 'Inactive') : 'No Admin'}
                  </Badge>
                </div>

                <div className="bg-[#E3ECF2] border border-[#E3ECF2] rounded-[10px] p-3 space-y-1 text-[12px]">
                  <div className="flex justify-between">
                    <span className="text-[#567C8E]">Branch Admin</span>
                    <span className="text-[#001D39] font-medium">{admin?.name || 'Unassigned'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#567C8E]">Username</span>
                    <span className="text-[#567C8E] font-mono">{admin?.username || '—'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#567C8E]">PIN Security</span>
                    <span className="text-[#15803D] font-mono">•••• (Hashed)</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#567C8E]">Last Login</span>
                    <span className="text-[#567C8E]">{admin?.lastLoginAt ? formatDateTime(admin.lastLoginAt) : 'Never'}</span>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center text-[11px]">
                  <div className="bg-[#F3F6F9] rounded-[8px] p-2">
                    <div className="text-[#567C8E]">Active</div>
                    <div className="font-mono font-bold text-[#001D39]">{activeCount}/{totalTables}</div>
                  </div>
                  <div className="bg-[#F3F6F9] rounded-[8px] p-2">
                    <div className="text-[#567C8E]">Today</div>
                    <div className="font-mono font-bold text-[#15803D]">{formatINR(todayRev)}</div>
                  </div>
                  <div className="bg-[#F3F6F9] rounded-[8px] p-2">
                    <div className="text-[#567C8E]">Low Stock</div>
                    <div className={`font-mono font-bold ${lowStock > 0 ? 'text-[#0A4174]' : 'text-[#15803D]'}`}>{lowStock}</div>
                  </div>
                </div>
              </div>

              <div className="space-y-2 pt-2 border-t border-[#E3ECF2]">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => openManage(branch.id)}
                    className="min-h-[38px] px-2.5 rounded-[8px] bg-[#F3F6F9] border border-[#C7D9E5] hover:border-[#49769F] text-[#001D39] text-[12px] font-medium inline-flex items-center justify-center gap-1.5"
                  >
                    <UserCog className="w-3.5 h-3.5 text-[#0A4174]" />
                    Manage Admin
                  </button>
                  <button
                    type="button"
                    disabled={!admin}
                    onClick={() => {
                      if (!admin) return;
                      setResetTarget({ id: admin.id, name: admin.name, branchName: branch.name });
                      setResetPinVal('');
                      setResetPinConfirm('');
                      setResetError(null);
                    }}
                    className="min-h-[38px] px-2.5 rounded-[8px] bg-[#F3F6F9] border border-[#C7D9E5] hover:border-[#0A4174]/40 text-[#001D39] text-[12px] font-medium inline-flex items-center justify-center gap-1.5 disabled:opacity-40"
                  >
                    <KeyRound className="w-3.5 h-3.5 text-[#0A4174]" />
                    Reset PIN
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={!admin}
                    onClick={() => admin && handleToggleActive(admin.id, admin.name, isActiveAdmin)}
                    className="min-h-[38px] px-2.5 rounded-[8px] bg-[#E3ECF2] border border-[#E3ECF2] hover:border-[#DC2626]/40 text-[#567C8E] hover:text-[#001D39] text-[12px] font-medium inline-flex items-center justify-center gap-1.5 disabled:opacity-40"
                  >
                    <Power className="w-3.5 h-3.5" />
                    {isActiveAdmin ? 'Deactivate' : 'Activate'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      switchBranch(branch.id);
                      onOpenBranchDashboard(branch.id);
                    }}
                    className="min-h-[38px] px-2.5 rounded-[8px] bg-[#0A4174] hover:bg-[#001D39] text-[#FFFFFF] text-[12px] font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    <span>{isCurrent ? 'Viewing' : 'Open'}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Audit Logs */}
      <div className="bg-[#FFFFFF] border border-[#E3ECF2] rounded-[14px] overflow-hidden">
        <div className="px-4 py-3 border-b border-[#E3ECF2] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-[14px] font-semibold text-[#001D39]">
            <ScrollText className="w-4 h-4 text-[#0A4174]" />
            <span>Audit Logs ({auditLogs.length})</span>
          </div>
          <select
            value={auditBranchFilter}
            onChange={(e) => setAuditBranchFilter(e.target.value as 'all' | BranchId)}
            aria-label="Filter audit logs by branch"
            className="tcn-input w-40 py-1.5 h-[36px]"
          >
            <option value="all">All Branches</option>
            {BRANCHES.map((b) => (
              <option key={b.id} value={b.id}>{b.shortName}</option>
            ))}
          </select>
        </div>

        {auditLogs.length === 0 ? (
          <div className="p-6 text-center text-[13px] text-[#567C8E]">
            No audit events recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto max-h-80 overflow-y-auto">
            <table className="w-full text-left border-collapse min-w-[680px]">
              <thead className="sticky top-0 bg-[#F3F6F9]">
                <tr className="border-b border-[#E3ECF2] text-[11px] font-semibold text-[#567C8E] uppercase tracking-wider">
                  <th className="py-2.5 px-4">Time</th>
                  <th className="py-2.5 px-4">Actor</th>
                  <th className="py-2.5 px-4">Branch</th>
                  <th className="py-2.5 px-4">Action</th>
                  <th className="py-2.5 px-4">Summary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E3ECF2] text-[12px]">
                {auditLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="py-2 px-4 text-[#567C8E] whitespace-nowrap">{formatDateTime(log.createdAt)}</td>
                    <td className="py-2 px-4 text-[#001D39] font-medium">{log.actorName}</td>
                    <td className="py-2 px-4 text-[#567C8E] capitalize">{log.branchId}</td>
                    <td className="py-2 px-4 font-mono text-[11px] text-[#0A4174] font-semibold">{log.action}</td>
                    <td className="py-2 px-4 text-[#001D39]">{log.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Manage Branch Admin Modal */}
      <Modal
        isOpen={Boolean(manageBranchId)}
        onClose={() => setManageBranchId(null)}
        title={`Manage Branch Admin — ${BRANCHES.find((b) => b.id === manageBranchId)?.name || ''}`}
        subtitle="Existing PINs are never displayed. Leave PIN blank to keep the current hashed PIN."
        maxWidth="md"
        footer={
          <div className="flex justify-end gap-2 w-full">
            <Button type="button" variant="secondary" onClick={() => setManageBranchId(null)}>
              Cancel
            </Button>
            <Button type="submit" form="manage-branch-admin-form" variant="gold">
              Save Branch Admin
            </Button>
          </div>
        }
      >
        <form id="manage-branch-admin-form" onSubmit={handleSaveAdmin} className="space-y-3">
          {manageError && (
            <div role="alert" className="p-2.5 rounded-[8px] bg-[#DC2626]/12 border border-[#DC2626]/30 text-[#B91C1C] text-[12px] flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{manageError}</span>
            </div>
          )}
          <div>
            <label htmlFor="ba-name" className="block text-[12px] font-semibold text-[#567C8E] mb-1">Admin Name *</label>
            <input id="ba-name" type="text" required value={adminName} onChange={(e) => setAdminName(e.target.value)} className="tcn-input" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="ba-username" className="block text-[12px] font-semibold text-[#567C8E] mb-1">Username *</label>
              <input id="ba-username" type="text" required value={adminUsername} onChange={(e) => setAdminUsername(e.target.value)} className="tcn-input font-mono" />
            </div>
            <div>
              <label htmlFor="ba-phone" className="block text-[12px] font-semibold text-[#567C8E] mb-1">Phone</label>
              <input id="ba-phone" type="tel" value={adminPhone} onChange={(e) => setAdminPhone(e.target.value)} className="tcn-input font-mono" />
            </div>
          </div>
          <div>
            <label htmlFor="ba-pin" className="block text-[12px] font-semibold text-[#567C8E] mb-1">
              New PIN (optional — 4–6 digits)
            </label>
            <input
              id="ba-pin"
              type="password"
              inputMode="numeric"
              maxLength={6}
              value={adminPin}
              onChange={(e) => setAdminPin(e.target.value.replace(/\D/g, ''))}
              placeholder="Leave blank to keep existing PIN"
              className="tcn-input font-mono tracking-widest"
            />
          </div>
        </form>
      </Modal>

      {/* Reset PIN Modal */}
      <Modal
        isOpen={Boolean(resetTarget)}
        onClose={() => setResetTarget(null)}
        title={`Reset PIN — ${resetTarget?.name || ''}`}
        subtitle={resetTarget?.branchName}
        maxWidth="sm"
        footer={
          <div className="flex justify-end gap-2 w-full">
            <Button type="button" variant="secondary" onClick={() => setResetTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" form="reset-admin-pin-form" variant="gold">
              Rotate PIN
            </Button>
          </div>
        }
      >
        <form id="reset-admin-pin-form" onSubmit={handleResetPin} className="space-y-3">
          {resetError && (
            <div role="alert" className="p-2.5 rounded-[8px] bg-[#DC2626]/12 border border-[#DC2626]/30 text-[#B91C1C] text-[12px] flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{resetError}</span>
            </div>
          )}
          <div>
            <label htmlFor="rp-new" className="block text-[12px] font-semibold text-[#567C8E] mb-1">New PIN (4–6 digits)</label>
            <input
              id="rp-new"
              type="password"
              inputMode="numeric"
              maxLength={6}
              required
              value={resetPinVal}
              onChange={(e) => setResetPinVal(e.target.value.replace(/\D/g, ''))}
              className="tcn-input font-mono tracking-widest text-center"
            />
          </div>
          <div>
            <label htmlFor="rp-confirm" className="block text-[12px] font-semibold text-[#567C8E] mb-1">Confirm New PIN</label>
            <input
              id="rp-confirm"
              type="password"
              inputMode="numeric"
              maxLength={6}
              required
              value={resetPinConfirm}
              onChange={(e) => setResetPinConfirm(e.target.value.replace(/\D/g, ''))}
              className="tcn-input font-mono tracking-widest text-center"
            />
          </div>
        </form>
      </Modal>
    </div>
  );
};
