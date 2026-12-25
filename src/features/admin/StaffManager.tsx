import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { UserRole, StaffUser } from '../../types/auth.types';
import { BranchId, BranchScope } from '../../types/branch.types';
import { BRANCHES, getBranchById, isValidBranchId } from '../../config/branches';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { useToast } from '../../context/ToastContext';
import { UserPlus, Edit2, Trash2, ShieldCheck, Lock } from 'lucide-react';

export const StaffManager: React.FC = () => {
  const {
    staffList,
    currentUser,
    isAdmin,
    isSuperAdmin,
    activeBranchId,
    activeBranch,
    addStaffMember,
    updateStaffMember,
    deleteStaffMember,
  } = useAuth();
  const { success, warning } = useToast();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingStaff, setEditingStaff] = useState<StaffUser | null>(null);
  const [branchFilter, setBranchFilter] = useState<'all' | BranchId>('all');
  const [isSaving, setIsSaving] = useState(false);

  const [name, setName] = useState('');
  const [role, setRole] = useState<UserRole>('staff');
  const [assignedBranch, setAssignedBranch] = useState<BranchId>(activeBranchId);
  const [designation, setDesignation] = useState('Floor Steward');
  const [shift, setShift] = useState('Evening Shift');
  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState('');

  if (!isAdmin) {
    return (
      <div className="bg-[#FFFFFF] border border-[#E3ECF2] rounded-[14px] p-8 text-center">
        <ShieldCheck className="w-8 h-8 text-[#15803D] mx-auto mb-2" />
        <p className="text-[14px] font-medium text-[#001D39]">Admin access required to manage staff accounts.</p>
      </div>
    );
  }

  const visibleStaff = staffList.filter((member) => {
    if (!isSuperAdmin) {
      return member.role !== 'super_admin' && member.branchId === activeBranchId;
    }
    if (branchFilter === 'all') return true;
    return member.branchId === branchFilter || member.role === 'super_admin';
  });

  const openAdd = () => {
    setEditingStaff(null);
    setName('');
    setRole('staff');
    setAssignedBranch(activeBranchId);
    setDesignation('Floor Steward');
    setShift('Evening Shift');
    setPhone('');
    setPin('');
    setIsModalOpen(true);
  };

  const openEdit = (member: StaffUser) => {
    setEditingStaff(member);
    setName(member.name);
    setRole(member.role);
    setAssignedBranch(isValidBranchId(member.branchId) ? member.branchId : activeBranchId);
    setDesignation(member.designation);
    setShift(member.shift);
    setPhone(member.phone || '');
    setPin('');
    setIsModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    setIsSaving(true);
    try {
      const targetBranch: BranchScope =
        role === 'super_admin' ? 'all' : isSuperAdmin ? assignedBranch : activeBranchId;

      if (editingStaff) {
        const res = await updateStaffMember(editingStaff.id, {
          name,
          role,
          branchId: targetBranch,
          designation,
          shift,
          phone: phone.trim() || undefined,
          newPin: pin.trim() || undefined,
        });
        if (!res.success) {
          warning(res.error || 'Could not update staff.', 'Validation Error');
          return;
        }
        success(`${name} updated.`, 'Staff Updated');
      } else {
        const res = await addStaffMember({
          name,
          role,
          branchId: targetBranch,
          designation,
          shift,
          phone,
          pin,
        });
        if (!res.success) {
          warning(res.error || 'Could not add staff.', 'Validation Error');
          return;
        }
        success(
          `${name} added to BREAK ${isSuperAdmin ? getBranchById(assignedBranch).shortName : activeBranch.shortName}.`,
          'Staff Created'
        );
      }
      setIsModalOpen(false);
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleActive = async (member: StaffUser) => {
    const res = await updateStaffMember(member.id, { active: member.active === false });
    if (!res.success) {
      warning(res.error || 'Could not update account status.', 'Action Blocked');
      return;
    }
    success(
      `${member.name} marked ${member.active === false ? 'Active' : 'Inactive'}.`,
      'Status Updated'
    );
  };

  const handleDelete = (member: StaffUser) => {
    const res = deleteStaffMember(member.id);
    if (!res.success) {
      warning(res.error || 'Could not remove staff.', 'Action Blocked');
      return;
    }
    success(`${member.name} removed.`, 'Staff Removed');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-[20px] font-semibold text-[#001D39]">
            {isSuperAdmin ? 'Branch Managers & Staff Directory' : `${activeBranch.shortName} Staff Management`}
          </h2>
          <p className="text-[13px] text-[#567C8E]">
            {isSuperAdmin
              ? 'Create branch-specific Sub-Admins and floor staff across Gangadham, Camp & Katraj'
              : `Manage floor stewards and 4-digit terminal PINs for ${activeBranch.name}`}
          </p>
        </div>
        <Button variant="primary" onClick={openAdd} icon={<UserPlus className="w-4 h-4" />}>
          {isSuperAdmin ? 'Add Manager / Staff' : 'Add Staff Member'}
        </Button>
      </div>

      {isSuperAdmin && (
        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: 'all', label: `All Branches (${staffList.length})` },
            ...BRANCHES.map((b) => ({
              id: b.id,
              label: `${b.shortName} (${staffList.filter((u) => u.branchId === b.id).length})`,
            })),
          ].map((pill) => (
            <button
              key={pill.id}
              type="button"
              onClick={() => setBranchFilter(pill.id as 'all' | BranchId)}
              className={`px-3 py-1.5 rounded-[8px] text-[12px] font-medium border transition-colors ${
                branchFilter === pill.id
                  ? 'bg-[#0A4174] text-[#FFFFFF] border-[#16A34A]/50'
                  : 'bg-[#FFFFFF] text-[#001D39] border-[#E3ECF2] hover:bg-[#F3F6F9]'
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>
      )}

      <div className="bg-[#FFFFFF] border border-[#E3ECF2] rounded-[14px] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E3ECF2] bg-[#F3F6F9] text-[12px] font-semibold text-[#001D39] uppercase tracking-wider">
                <th className="py-3 px-4">Staff Member</th>
                <th className="py-3 px-4">Branch</th>
                <th className="py-3 px-4">Role</th>
                <th className="py-3 px-4">Shift</th>
                <th className="py-3 px-4">Terminal PIN</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E3ECF2] text-[13px]">
              {visibleStaff.map((member) => {
                const isSelf = currentUser?.id === member.id;
                const memberBranchLabel =
                  member.role === 'super_admin' || member.branchId === 'all'
                    ? 'All Branches'
                    : getBranchById(member.branchId).shortName;
                const roleLabel =
                  member.role === 'super_admin'
                    ? 'Super Admin'
                    : member.role === 'admin'
                    ? 'Branch Admin'
                    : 'Staff';
                return (
                  <tr key={member.id} className="hover:bg-[#F3F6F9]/70">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-full bg-[#0A4174] border border-[#0A4174]/40 text-[#FFFFFF] text-xs font-semibold flex items-center justify-center shrink-0">
                          {member.initials}
                        </div>
                        <div>
                          <div className="font-medium text-[#001D39]">
                            {member.name} {isSelf && <span className="text-[11px] text-[#567C8E]">(You)</span>}
                          </div>
                          <div className="text-[12px] text-[#567C8E]">{member.designation}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <Badge variant={member.role === 'super_admin' ? 'gold' : 'slate'} size="sm">
                        {memberBranchLabel}
                      </Badge>
                    </td>
                    <td className="py-3 px-4">
                      <Badge
                        variant={
                          member.role === 'super_admin'
                            ? 'gold'
                            : member.role === 'admin'
                            ? 'emerald'
                            : 'slate'
                        }
                        size="sm"
                      >
                        {roleLabel}
                      </Badge>
                    </td>
                    <td className="py-3 px-4 text-[#567C8E]">{member.shift}</td>
                    <td className="py-3 px-4">
                      <div className="inline-flex items-center gap-1.5 font-mono text-[12px] text-[#567C8E]">
                        <Lock className="w-3 h-3 text-[#15803D]" aria-hidden="true" />
                        <span>•••• (Hashed)</span>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        disabled={isSelf}
                        onClick={() => handleToggleActive(member)}
                        className="disabled:opacity-60"
                      >
                        <Badge variant={member.active !== false ? 'emerald' : 'rose'} size="sm">
                          {member.active !== false ? 'Active' : 'Inactive'}
                        </Badge>
                      </button>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEdit(member)}
                          className="p-1.5 rounded-[8px] border border-[#E3ECF2] hover:bg-[#F3F6F9] text-[#567C8E] hover:text-[#001D39]"
                          aria-label={`Edit ${member.name}`}
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        {!isSelf && (
                          <button
                            type="button"
                            onClick={() => handleDelete(member)}
                            className="p-1.5 rounded-[8px] border border-[#E3ECF2] hover:bg-[#DC2626]/12 text-[#567C8E] hover:text-[#B91C1C]"
                            aria-label={`Delete ${member.name}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingStaff ? `Edit ${editingStaff.name}` : 'Add Staff Member'}
        maxWidth="md"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] font-semibold text-[#567C8E] mb-1">Full Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Aarav Joshi"
                className="tcn-input"
                required
              />
            </div>
            <div>
              <label className="block text-[12px] font-semibold text-[#567C8E] mb-1">Role</label>
              <select
                value={role}
                onChange={(e) => {
                  const nextRole = e.target.value as UserRole;
                  setRole(nextRole);
                  if (nextRole === 'admin') setDesignation('Branch Manager (Sub-Admin)');
                  else if (nextRole === 'staff') setDesignation('Floor Steward');
                }}
                disabled={!isSuperAdmin || editingStaff?.role === 'super_admin'}
                className="tcn-input disabled:opacity-60"
              >
                <option value="staff">Staff (Floor Steward)</option>
                {isSuperAdmin && <option value="admin">Branch Manager (Sub-Admin)</option>}
                {editingStaff?.role === 'super_admin' && <option value="super_admin">Main Owner (All Branches)</option>}
              </select>
            </div>
          </div>

          {isSuperAdmin && role !== 'super_admin' && (
            <div>
              <label className="block text-[12px] font-semibold text-[#567C8E] mb-1">Assigned Branch</label>
              <select
                value={assignedBranch}
                onChange={(e) => setAssignedBranch(e.target.value as BranchId)}
                className="tcn-input"
              >
                {BRANCHES.map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    {branch.name} ({branch.area})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] font-semibold text-[#567C8E] mb-1">Designation</label>
              <input
                type="text"
                value={designation}
                onChange={(e) => setDesignation(e.target.value)}
                className="tcn-input"
              />
            </div>
            <div>
              <label className="block text-[12px] font-semibold text-[#567C8E] mb-1">Shift</label>
              <input
                type="text"
                value={shift}
                onChange={(e) => setShift(e.target.value)}
                className="tcn-input"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] font-semibold text-[#567C8E] mb-1">Phone (Optional)</label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="tcn-input"
              />
            </div>
            <div>
              <label className="block text-[12px] font-semibold text-[#567C8E] mb-1">
                {editingStaff ? 'New PIN (Optional, 4–6 Digits)' : 'Login PIN (4–6 Digits)'}
              </label>
              <input
                type="password"
                inputMode="numeric"
                maxLength={6}
                pattern="\d{4,6}"
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder={editingStaff ? 'Leave blank to keep existing PIN' : 'e.g. 2468'}
                className="tcn-input font-mono"
                required={!editingStaff}
                autoComplete="new-password"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setIsModalOpen(false)} disabled={isSaving}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={isSaving}>
              {isSaving ? 'Saving...' : editingStaff ? 'Save Changes' : 'Add Staff'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
