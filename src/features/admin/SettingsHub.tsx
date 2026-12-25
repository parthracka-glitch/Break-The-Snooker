import React, { useState, useEffect } from 'react';
import { ReceiptSettings } from './ReceiptSettings';
import { DatabaseSettings } from './DatabaseSettings';
import { SecuritySettings } from './SecuritySettings';
import { useAuth } from '../../context/AuthContext';
import { Printer, Database, KeyRound } from 'lucide-react';

interface SettingsHubProps {
  initialSection?: 'receipt' | 'database' | 'security';
}

export const SettingsHub: React.FC<SettingsHubProps> = ({ initialSection = 'receipt' }) => {
  const { isSuperAdmin, activeBranch } = useAuth();
  const safeInitial = isSuperAdmin ? initialSection : 'receipt';
  const [section, setSection] = useState<'receipt' | 'database' | 'security'>(safeInitial);

  useEffect(() => {
    setSection(isSuperAdmin ? initialSection : 'receipt');
  }, [initialSection, isSuperAdmin]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[20px] font-semibold text-[#10243A]">
            {isSuperAdmin ? 'Cafe Settings' : `${activeBranch.shortName} Branch Settings`}
          </h2>
          <p className="text-[13px] text-[#567C8E]">
            {isSuperAdmin
              ? 'Configure venue receipt branding, tax/GST rate, database sync, and terminal security'
              : `Configure receipt branding and tax/GST details for ${activeBranch.name}`}
          </p>
        </div>

        <div className="inline-flex bg-[#FFFFFF] border border-[#E2F0F9] p-1 rounded-[10px] gap-1">
          <button
            type="button"
            onClick={() => setSection('receipt')}
            className={`px-3.5 py-2 rounded-[8px] text-[13px] font-medium flex items-center gap-1.5 ${
              section === 'receipt' ? 'bg-[#1769AA] text-[#FFFFFF] font-semibold' : 'text-[#567C8E] hover:text-[#10243A]'
            }`}
          >
            <Printer className="w-4 h-4" /> Receipt &amp; Tax
          </button>
          {isSuperAdmin && (
            <>
              <button
                type="button"
                onClick={() => setSection('database')}
                className={`px-3.5 py-2 rounded-[8px] text-[13px] font-medium flex items-center gap-1.5 ${
                  section === 'database' ? 'bg-[#1769AA] text-[#FFFFFF] font-semibold' : 'text-[#567C8E] hover:text-[#10243A]'
                }`}
              >
                <Database className="w-4 h-4" /> Database
              </button>
              <button
                type="button"
                onClick={() => setSection('security')}
                className={`px-3.5 py-2 rounded-[8px] text-[13px] font-medium flex items-center gap-1.5 ${
                  section === 'security' ? 'bg-[#1769AA] text-[#FFFFFF] font-semibold' : 'text-[#567C8E] hover:text-[#10243A]'
                }`}
              >
                <KeyRound className="w-4 h-4" /> Security &amp; PINs
              </button>
            </>
          )}
        </div>
      </div>

      {section === 'receipt' && <ReceiptSettings />}
      {isSuperAdmin && section === 'database' && <DatabaseSettings />}
      {isSuperAdmin && section === 'security' && <SecuritySettings />}
    </div>
  );
};
