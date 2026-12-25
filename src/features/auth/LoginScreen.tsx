import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { UserRole } from '../../types/auth.types';
import { BranchId } from '../../types/branch.types';
import { BRANCHES } from '../../config/branches';
import { ShieldAlert, Delete, Lock, CalendarPlus, Building2, ShieldCheck, Users } from 'lucide-react';
import { OnlineBookingPortal } from '../tables/OnlineBookingPortal';

type LoginTab = 'super_admin' | 'admin' | 'staff';

export const LoginScreen: React.FC = () => {
  const { loginWithPin, authError, clearError, lockoutSecondsRemaining } = useAuth();
  const [roleTab, setRoleTab] = useState<LoginTab>('super_admin');
  const [branchId, setBranchId] = useState<BranchId>('katraj');
  const [pin, setPin] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showOnlineBooking, setShowOnlineBooking] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const params = new URLSearchParams(window.location.search);
    return params.get('book') === '1' || window.location.hash === '#online-booking';
  });

  const isLocked = lockoutSecondsRemaining > 0;

  if (showOnlineBooking) {
    return <OnlineBookingPortal onBack={() => setShowOnlineBooking(false)} />;
  }

  const handleDigit = (digit: string) => {
    if (isLocked || isSubmitting) return;
    if (pin.length < 4) {
      clearError();
      const newPin = pin + digit;
      setPin(newPin);
      if (newPin.length === 4) {
        triggerLogin(newPin);
      }
    }
  };

  const handleDelete = () => {
    if (isLocked || isSubmitting) return;
    clearError();
    setPin((prev) => prev.slice(0, -1));
  };

  const handleClear = () => {
    if (isLocked || isSubmitting) return;
    clearError();
    setPin('');
  };

  const triggerLogin = async (enteredPin: string) => {
    setIsSubmitting(true);
    try {
      const expectedRole: UserRole = roleTab;
      const targetBranch = roleTab === 'super_admin' ? undefined : branchId;
      const res = await loginWithPin(enteredPin, expectedRole, targetBranch);
      if (!res.success) {
        setPin('');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen min-h-[100svh] bg-[#001D39] text-[#FFFFFF] flex flex-col items-center justify-center p-4 sm:p-6 select-none">
      <div className="w-full max-w-sm bg-[#FFFFFF] border border-[#C7D9E5] rounded-[16px] p-6 sm:p-7 shadow-tcn-overlay space-y-5">
        <div className="text-center space-y-2">
          <div className="w-12 h-12 rounded-[12px] bg-[#0A4174] border border-[#7BBDE8]/40 flex items-center justify-center mx-auto">
            <svg viewBox="0 0 24 24" className="w-7 h-7" aria-hidden="true">
              <circle cx="12" cy="12" r="9.5" fill="#001D39" stroke="#7BBDE8" strokeWidth="1.5" />
              <circle cx="12" cy="10.5" r="3.8" fill="#FFFFFF" />
              <text x="12" y="12.7" textAnchor="middle" fill="#001D39" fontSize="5.8" fontWeight="800">
                B
              </text>
            </svg>
          </div>
          <div>
            <h1 className="text-[22px] font-bold tracking-[0.12em] text-[#001D39]">BREAK</h1>
            <p className="text-[11px] font-medium text-[#567C8E] uppercase tracking-[0.1em] mt-0.5">
              Katraj · Gangadham · Camp
            </p>
          </div>
        </div>

        {/* Role Selector Tabs */}
        <div className="grid grid-cols-3 gap-1 bg-[#E3ECF2] p-1 rounded-[10px] border border-[#C7D9E5]">
          {(
            [
              { id: 'super_admin', label: 'Owner', icon: ShieldCheck },
              { id: 'admin', label: 'Branch', icon: Building2 },
              { id: 'staff', label: 'Staff', icon: Users },
            ] as const
          ).map(({ id, label, icon: Icon }) => {
            const active = roleTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setRoleTab(id);
                  setPin('');
                  clearError();
                }}
                aria-pressed={active}
                className={`py-2 px-1.5 rounded-[8px] text-[11px] font-semibold flex items-center justify-center gap-1 transition-colors ${
                  active
                    ? 'bg-[#0A4174] text-[#FFFFFF]'
                    : 'text-[#2F4157] hover:text-[#001D39] hover:bg-[#BDD8E9]/40'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {/* Branch selector when signing in as Branch Admin or Floor Staff */}
        {(roleTab === 'admin' || roleTab === 'staff') && (
          <div className="space-y-1.5">
            <label htmlFor="login-branch-select" className="block text-[11px] font-medium text-[#567C8E] text-center">
              Select Assigned Branch
            </label>
            <select
              id="login-branch-select"
              value={branchId}
              onChange={(e) => {
                setBranchId(e.target.value as BranchId);
                setPin('');
                clearError();
              }}
              className="tcn-input text-center font-semibold"
            >
              {BRANCHES.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
        )}

        {isLocked ? (
          <div role="alert" className="p-3 rounded-[10px] bg-[#DC2626]/10 border border-[#DC2626]/25 text-[#B91C1C] text-[12px] flex items-center gap-2">
            <Lock className="w-4 h-4 shrink-0" />
            <span>Too many failed attempts. Try again in {lockoutSecondsRemaining}s.</span>
          </div>
        ) : authError ? (
          <div role="alert" className="p-3 rounded-[10px] bg-[#DC2626]/10 border border-[#DC2626]/25 text-[#B91C1C] text-[12px] flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>{authError}</span>
          </div>
        ) : null}

        <div className="space-y-2">
          <div className="text-center text-[12px] font-medium text-[#567C8E]">
            {roleTab === 'super_admin'
              ? 'Enter Super Admin Master PIN'
              : roleTab === 'admin'
              ? `Enter ${BRANCHES.find((b) => b.id === branchId)?.shortName || ''} Branch Admin PIN`
              : `Enter ${BRANCHES.find((b) => b.id === branchId)?.shortName || ''} Floor Staff PIN`}
          </div>
          <div className="flex justify-center gap-3.5 py-1.5" aria-label="PIN entry">
            {[0, 1, 2, 3].map((idx) => (
              <div
                key={idx}
                className={`w-3.5 h-3.5 rounded-full border transition-all ${
                  idx < pin.length
                    ? 'bg-[#0A4174] border-[#0A4174] scale-110'
                    : 'bg-[#E3ECF2] border-[#C7D9E5]'
                }`}
              />
            ))}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
            <button
              key={digit}
              type="button"
              disabled={isLocked || isSubmitting}
              onClick={() => handleDigit(digit)}
              className="h-[52px] rounded-[12px] bg-[#F3F6F9] hover:bg-[#E3ECF2] active:bg-[#BDD8E9] border border-[#C7D9E5] text-[18px] font-semibold text-[#001D39] transition-colors disabled:opacity-40"
            >
              {digit}
            </button>
          ))}
          <button
            type="button"
            disabled={isLocked || isSubmitting}
            onClick={handleClear}
            className="h-[52px] rounded-[12px] bg-[#E3ECF2] hover:bg-[#C7D9E5] border border-[#C7D9E5] text-[12px] font-semibold text-[#2F4157] transition-colors"
          >
            Clear
          </button>
          <button
            type="button"
            disabled={isLocked || isSubmitting}
            onClick={() => handleDigit('0')}
            className="h-[52px] rounded-[12px] bg-[#F3F6F9] hover:bg-[#E3ECF2] active:bg-[#BDD8E9] border border-[#C7D9E5] text-[18px] font-semibold text-[#001D39] transition-colors disabled:opacity-40"
          >
            0
          </button>
          <button
            type="button"
            disabled={isLocked || isSubmitting}
            onClick={handleDelete}
            aria-label="Backspace"
            className="h-[52px] rounded-[12px] bg-[#E3ECF2] hover:bg-[#C7D9E5] border border-[#C7D9E5] text-[#001D39] flex items-center justify-center transition-colors"
          >
            <Delete className="w-5 h-5" />
          </button>
        </div>

        <div className="pt-3 border-t border-[#E3ECF2] space-y-2 text-center">
          <button
            type="button"
            onClick={() => setShowOnlineBooking(true)}
            className="w-full min-h-[42px] px-4 rounded-[10px] bg-[#0A4174] hover:bg-[#001D39] text-[#FFFFFF] text-[13px] font-semibold flex items-center justify-center gap-2 transition-colors"
          >
            <CalendarPlus className="w-4 h-4 text-[#7BBDE8]" />
            <span>Book a Table Online</span>
          </button>
          <p className="text-[11px] text-[#567C8E]">
            Protected by salted PIN hashing &amp; session expiration
          </p>
        </div>
      </div>
    </div>
  );
};
