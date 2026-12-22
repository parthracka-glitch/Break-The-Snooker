/* Brex Design System – Fintech Modern, High-Contrast, Inter Typography */

import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import {
  ShieldCheck,
  KeyRound,
  Eye,
  EyeOff,
  RotateCcw,
  CheckCircle2,
  AlertTriangle,
  Lock,
  UserCheck,
  ShieldAlert,
} from 'lucide-react';

export const SecuritySettings: React.FC = () => {
  const { updatePins, resetPinsToDefault, verifyAdminPin, isSuperAdmin } = useAuth();
  const { addToast } = useToast();

  // Form states
  const [currentAdminPin, setCurrentAdminPin] = useState('');
  const [newAdminPin, setNewAdminPin] = useState('');
  const [confirmAdminPin, setConfirmAdminPin] = useState('');
  const [newStaffPin, setNewStaffPin] = useState('');
  const [confirmStaffPin, setConfirmStaffPin] = useState('');

  // Password visibility for form fields only (stored PINs are never revealed)
  const [showNewAdminPin, setShowNewAdminPin] = useState(false);
  const [showNewStaffPin, setShowNewStaffPin] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isResetConfirmOpen, setIsResetConfirmOpen] = useState(false);

  if (!isSuperAdmin) {
    return (
      <div className="bg-[#161B19] border border-[#26302C] rounded-[10px] p-8 sm:p-12 text-center max-w-md mx-auto my-12 space-y-4 shadow-[0px_8px_24px_rgba(0,0,0,0.15)]">
        <div className="w-12 h-12 rounded-[6px] bg-[#EF4444]/12 text-[#FCA5A5] flex items-center justify-center mx-auto border border-[#EF4444]/30">
          <ShieldAlert className="w-6 h-6" aria-hidden="true" />
        </div>
        <h3 className="text-[16px] font-medium text-[#F1F5F3]">Super Admin Clearance Required</h3>
        <p className="text-[13px] text-[#9AA8A1]">
          Only the Super Admin (Main Owner) can rotate master passcodes or restore terminal defaults.
        </p>
      </div>
    );
  }

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setIsSubmitting(true);

    try {
      // 1. Verify current Super Admin PIN against salted PBKDF2 hash
      const validCurrent = await verifyAdminPin(currentAdminPin.trim());
      if (!validCurrent) {
        addToast({
          type: 'error',
          title: 'Authorization Failed',
          message: 'The current Super Admin PIN entered is incorrect.',
        });
        return;
      }

      const willChangeAdmin = newAdminPin.trim().length > 0;
      const willChangeStaff = newStaffPin.trim().length > 0;

      if (!willChangeAdmin && !willChangeStaff) {
        addToast({
          type: 'warning',
          title: 'No Changes Specified',
          message: 'Enter a new Super Admin PIN or default Staff PIN to update.',
        });
        return;
      }

      if (willChangeAdmin) {
        if (!/^\d{4,6}$/.test(newAdminPin.trim())) {
          addToast({
            type: 'error',
            title: 'Invalid Super Admin PIN',
            message: 'PIN must be 4 to 6 numeric digits (0-9).',
          });
          return;
        }
        if (newAdminPin.trim() !== confirmAdminPin.trim()) {
          addToast({
            type: 'error',
            title: 'Super Admin PIN Mismatch',
            message: 'The new Super Admin PIN and confirmation do not match.',
          });
          return;
        }
      }

      if (willChangeStaff) {
        if (!/^\d{4,6}$/.test(newStaffPin.trim())) {
          addToast({
            type: 'error',
            title: 'Invalid Staff PIN',
            message: 'PIN must be 4 to 6 numeric digits (0-9).',
          });
          return;
        }
        if (newStaffPin.trim() !== confirmStaffPin.trim()) {
          addToast({
            type: 'error',
            title: 'Staff PIN Mismatch',
            message: 'The new Staff PIN and confirmation do not match.',
          });
          return;
        }
      }

      if (willChangeAdmin && willChangeStaff && newAdminPin.trim() === newStaffPin.trim()) {
        addToast({
          type: 'error',
          title: 'Security Conflict',
          message: 'Super Admin PIN and Staff PIN cannot be identical.',
        });
        return;
      }

      const result = await updatePins({
        admin: willChangeAdmin ? newAdminPin.trim() : undefined,
        staff: willChangeStaff ? newStaffPin.trim() : undefined,
      });

      if (result.success) {
        addToast({
          type: 'success',
          title: 'Passcodes Updated',
          message: 'Updated salted PIN hashes saved successfully.',
        });
        setCurrentAdminPin('');
        setNewAdminPin('');
        setConfirmAdminPin('');
        setNewStaffPin('');
        setConfirmStaffPin('');
      } else {
        addToast({
          type: 'error',
          title: 'Update Error',
          message: result.error || 'Failed to update passcodes.',
        });
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResetDefaults = () => {
    setIsResetConfirmOpen(true);
  };

  const confirmResetDefaults = async () => {
    await resetPinsToDefault();
    addToast({
      type: 'info',
      title: 'Initial Defaults Restored',
      message: 'All accounts restored to initial setup hashes. Rotate PINs immediately.',
    });
    setCurrentAdminPin('');
    setNewAdminPin('');
    setConfirmAdminPin('');
    setNewStaffPin('');
    setConfirmStaffPin('');
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-12">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#26302C] pb-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-[8px] bg-[#155D43]/22 flex items-center justify-center text-[#4ADE80] border border-[#22C55E]/25 shrink-0">
            <KeyRound className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-[20px] font-medium text-[#F1F5F3]">
              Terminal Access &amp; Master PIN Security
            </h1>
            <p className="text-[13px] text-[#9AA8A1]">
              PINs are stored strictly as salted PBKDF2-SHA256 hashes and can never be revealed in plaintext. Manage individual branch admin PINs under Branch Management.
            </p>
          </div>
        </div>
      </div>

      {/* Active Hash Status Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-[#161B19] border border-[#26302C] rounded-[10px] p-4 sm:p-5 shadow-[0px_2px_8px_rgba(0,0,0,0.06)] relative overflow-hidden">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-full bg-[#0E1110] text-[#FFFFFF] font-medium text-[14px] flex items-center justify-center shrink-0 border border-[#E07A2F]/40">
                MO
              </div>
              <div className="min-w-0">
                <h3 className="text-[15px] font-medium text-[#F1F5F3]">Super Admin (Main Owner)</h3>
                <p className="text-[12px] text-[#9AA8A1]">All 3 Branches · Katraj, Gangadham &amp; Camp</p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 text-[12px] font-medium text-[#4ADE80] bg-[#155D43]/24 px-2.5 py-0.5 rounded-full border border-[#22C55E]/25 shrink-0">
              <CheckCircle2 className="w-3 h-3" aria-hidden="true" /> Active
            </span>
          </div>

          <div className="mt-5 pt-4 border-t border-[#26302C]/60 flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-[12px] text-[#9AA8A1] font-medium block">
                Credential Protection
              </span>
              <span className="text-[14px] font-mono tabular-nums font-medium text-[#F1F5F3] inline-flex items-center gap-1.5 mt-0.5">
                <Lock className="w-3.5 h-3.5 text-[#4ADE80]" aria-hidden="true" />
                Configured · Salted Hash
              </span>
            </div>
            <span className="text-[11px] font-medium text-[#9AA8A1] bg-[#1D2421] px-2.5 py-1 rounded-[6px] border border-[#26302C]">
              Non-revealable
            </span>
          </div>
        </div>

        <div className="bg-[#161B19] border border-[#26302C] rounded-[10px] p-4 sm:p-5 shadow-[0px_2px_8px_rgba(0,0,0,0.06)] relative overflow-hidden">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-full bg-[#155D43] text-[#F1F5F3] font-medium text-[14px] flex items-center justify-center shrink-0">
                ST
              </div>
              <div className="min-w-0">
                <h3 className="text-[15px] font-medium text-[#F1F5F3]">Default Floor Steward</h3>
                <p className="text-[12px] text-[#9AA8A1]">Katraj Floor Account (usr-staff-01)</p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 text-[12px] font-medium text-[#4ADE80] bg-[#155D43]/24 px-2.5 py-0.5 rounded-full border border-[#22C55E]/25 shrink-0">
              <CheckCircle2 className="w-3 h-3" aria-hidden="true" /> Active
            </span>
          </div>

          <div className="mt-5 pt-4 border-t border-[#26302C]/60 flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-[12px] text-[#9AA8A1] font-medium block">
                Credential Protection
              </span>
              <span className="text-[14px] font-mono tabular-nums font-medium text-[#F1F5F3] inline-flex items-center gap-1.5 mt-0.5">
                <Lock className="w-3.5 h-3.5 text-[#4ADE80]" aria-hidden="true" />
                Configured · Salted Hash
              </span>
            </div>
            <span className="text-[11px] font-medium text-[#9AA8A1] bg-[#1D2421] px-2.5 py-1 rounded-[6px] border border-[#26302C]">
              Non-revealable
            </span>
          </div>
        </div>
      </div>

      {/* PIN Change Form */}
      <form onSubmit={handleUpdate} className="bg-[#161B19] border border-[#26302C] rounded-[10px] p-4 sm:p-6 shadow-[0px_2px_8px_rgba(0,0,0,0.06)] space-y-6">
        <div>
          <h2 className="text-[16px] font-medium text-[#F1F5F3]">Rotate Master Passcodes</h2>
          <p className="text-[13px] text-[#9AA8A1]">
            Passcodes must contain 4 to 6 numeric digits. Super Admin and Floor Staff PINs must be distinct.
          </p>
        </div>

        {/* Current Admin Verification */}
        <div className="bg-[#1D2421] border border-[#26302C] rounded-[8px] p-4">
          <label htmlFor="sec-current-admin-pin" className="block text-[12px] font-medium text-[#F1F5F3] mb-1 flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-[#4ADE80]" aria-hidden="true" />
            Current Super Admin PIN (Required) <span className="text-[#FCA5A5]">*</span>
          </label>
          <p className="text-[12px] text-[#9AA8A1] mb-2">
            Enter your existing Super Admin passcode to authorize updates.
          </p>
          <input
            id="sec-current-admin-pin"
            type="password"
            maxLength={6}
            inputMode="numeric"
            value={currentAdminPin}
            onChange={(e) => setCurrentAdminPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
            placeholder="••••"
            required
            className="tcn-input sm:w-64 font-mono tabular-nums font-medium tracking-widest text-[#F1F5F3]"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6 pt-2">
          {/* Admin PIN Block */}
          <div className="space-y-4 border border-[#26302C] rounded-[8px] p-4 bg-[#161B19]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[14px] font-semibold text-[#F1F5F3] flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#4ADE80]" aria-hidden="true" />
                New Super Admin PIN
              </h3>
              <span className="text-[12px] text-[#9AA8A1]">Optional if unchanged</span>
            </div>

            <div className="space-y-3">
              <div>
                <label htmlFor="sec-new-admin-pin" className="block text-[12px] font-medium text-[#F1F5F3] mb-1">
                  New 4–6 Digit Passcode
                </label>
                <div className="relative">
                  <input
                    id="sec-new-admin-pin"
                    type={showNewAdminPin ? 'text' : 'password'}
                    maxLength={6}
                    inputMode="numeric"
                    value={newAdminPin}
                    onChange={(e) => setNewAdminPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="Enter 4–6 digits"
                    className="tcn-input pr-12 font-mono tabular-nums font-medium tracking-widest text-[#F1F5F3]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewAdminPin(!showNewAdminPin)}
                    className="min-w-[44px] min-h-[44px] absolute right-0 top-1/2 -translate-y-1/2 flex items-center justify-center text-[#9AA8A1] hover:text-[#F1F5F3]"
                    aria-label="Toggle new Super Admin PIN visibility"
                  >
                    {showNewAdminPin ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" aria-hidden="true" />}
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="sec-confirm-admin-pin" className="block text-[12px] font-medium text-[#F1F5F3] mb-1">
                  Confirm Super Admin PIN
                </label>
                <input
                  id="sec-confirm-admin-pin"
                  type="password"
                  maxLength={6}
                  inputMode="numeric"
                  value={confirmAdminPin}
                  onChange={(e) => setConfirmAdminPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="Re-enter digits"
                  disabled={newAdminPin.length === 0}
                  className="tcn-input font-mono tabular-nums font-medium tracking-widest text-[#F1F5F3] disabled:bg-[#1D2421] disabled:cursor-not-allowed"
                />
              </div>
            </div>
          </div>

          {/* Staff PIN Block */}
          <div className="space-y-4 border border-[#26302C] rounded-[8px] p-4 bg-[#161B19]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[14px] font-medium text-[#F1F5F3] flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-[#4ADE80]" aria-hidden="true" />
                New Default Staff PIN
              </h3>
              <span className="text-[12px] text-[#9AA8A1]">Optional if unchanged</span>
            </div>

            <div className="space-y-3">
              <div>
                <label htmlFor="sec-new-staff-pin" className="block text-[12px] font-medium text-[#F1F5F3] mb-1">
                  New 4–6 Digit Passcode
                </label>
                <div className="relative">
                  <input
                    id="sec-new-staff-pin"
                    type={showNewStaffPin ? 'text' : 'password'}
                    maxLength={6}
                    inputMode="numeric"
                    value={newStaffPin}
                    onChange={(e) => setNewStaffPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="Enter 4–6 digits"
                    className="tcn-input pr-12 font-mono tabular-nums font-medium tracking-widest text-[#F1F5F3]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewStaffPin(!showNewStaffPin)}
                    className="min-w-[44px] min-h-[44px] absolute right-0 top-1/2 -translate-y-1/2 flex items-center justify-center text-[#9AA8A1] hover:text-[#F1F5F3]"
                    aria-label="Toggle new Staff PIN visibility"
                  >
                    {showNewStaffPin ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" aria-hidden="true" />}
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="sec-confirm-staff-pin" className="block text-[12px] font-medium text-[#F1F5F3] mb-1">
                  Confirm Default Staff PIN
                </label>
                <input
                  id="sec-confirm-staff-pin"
                  type="password"
                  maxLength={6}
                  inputMode="numeric"
                  value={confirmStaffPin}
                  onChange={(e) => setConfirmStaffPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="Re-enter digits"
                  disabled={newStaffPin.length === 0}
                  className="tcn-input font-mono tabular-nums font-medium tracking-widest text-[#F1F5F3] disabled:bg-[#1D2421] disabled:cursor-not-allowed"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Submit Actions */}
        <div className="pt-4 border-t border-[#26302C]/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-[12px] text-[#9AA8A1]">
            Updates re-salt and re-hash passcodes immediately.
          </p>
          <Button
            type="submit"
            variant="primary"
            disabled={isSubmitting || currentAdminPin.length < 4}
            className="w-full sm:w-auto"
          >
            <KeyRound className="w-4 h-4 mr-2" aria-hidden="true" />
            {isSubmitting ? 'Saving Passcodes...' : 'Save Updated Passcodes'}
          </Button>
        </div>
      </form>

      {/* Danger Zone: Factory Reset */}
      <div className="bg-[#161B19] border border-[#EF4444]/30 rounded-[10px] p-4 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4">
          <div className="w-9 h-9 rounded-[6px] bg-[#EF4444]/12 text-[#FCA5A5] flex items-center justify-center shrink-0 border border-[#EF4444]/30">
            <AlertTriangle className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="flex-1 min-w-0">
            <h3 className="text-[15px] font-semibold text-[#F1F5F3]">Emergency Reset to Factory Defaults</h3>
            <p className="text-[13px] text-[#9AA8A1] mt-0.5">
              Restores initial setup hashes across all accounts. Rotate all custom PINs immediately after reset.
            </p>
          </div>
          <Button
            type="button"
            variant="danger"
            onClick={handleResetDefaults}
            className="w-full sm:w-auto shrink-0 text-[13px]"
          >
            <RotateCcw className="w-4 h-4 mr-1.5" aria-hidden="true" />
            Restore Defaults
          </Button>
        </div>
      </div>

      <ConfirmDialog
        isOpen={isResetConfirmOpen}
        onClose={() => setIsResetConfirmOpen(false)}
        onConfirm={confirmResetDefaults}
        title="Restore Factory Default Passcodes"
        message="Restore initial default passcodes across all accounts? Update all PINs immediately afterward."
        confirmLabel="Restore Defaults"
        variant="danger"
      />
    </div>
  );
};
