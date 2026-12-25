/* Brex Design System – Verified: High-contrast Fintech, Inter typography, 0px letter spacing, Deep Green & Subtle Orange */

import React, { useState, useEffect } from 'react';
import {
  getSupabaseClient,
  testDatabaseConnection,
  setCustomDatabaseCredentials,
  SUPABASE_URL,
  SUPABASE_ANON_KEY,
} from '../../services/supabaseClient';
import { dbService } from '../../services/db';
import { useTables } from '../../context/TableContext';
import { clearAllStorageData } from '../../utils/storage';
import { logger } from '../../utils/logger';
import {
  Database,
  CheckCircle2,
  XCircle,
  RefreshCw,
  Server,
  Zap,
  Trash2,
  Save,
  FileCode,
  ExternalLink,
} from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';

export const DatabaseSettings: React.FC = () => {
  const { tables } = useTables();
  const [url, setUrl] = useState(() => localStorage.getItem('brk_live_db_url') || SUPABASE_URL || '');
  const [key, setKey] = useState(() => localStorage.getItem('brk_live_db_key') || SUPABASE_ANON_KEY || '');
  const [isTesting, setIsTesting] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string; latencyMs?: number } | null>(null);
  const [syncStatus, setSyncStatus] = useState<string | null>(null);
  const [queueDepth, setQueueDepth] = useState<number>(() => dbService.getPendingQueueCount());
  const [isWipeConfirmOpen, setIsWipeConfirmOpen] = useState(false);

  const isConnected = !!getSupabaseClient();
  const projectRef = (() => {
    try {
      const parsed = new URL(url || SUPABASE_URL || '');
      return parsed.hostname.split('.')[0] || 'unconfigured';
    } catch {
      return 'unconfigured';
    }
  })();

  useEffect(() => {
    const unsubQ = dbService.onQueueCountChange((count) => setQueueDepth(count));
    if (url && key && !url.includes('mock-tcn')) {
      void (async () => {
        setIsTesting(true);
        const res = await testDatabaseConnection(url, key);
        setTestResult(res);
        setIsTesting(false);
      })();
    }
    return () => unsubQ();
  }, [url, key]);

  const handleTestConnection = async () => {
    setIsTesting(true);
    setTestResult(null);
    const res = await testDatabaseConnection(url, key);
    setTestResult(res);
    setIsTesting(false);
  };

  const handleSaveCredentials = (e: React.FormEvent) => {
    e.preventDefault();
    setCustomDatabaseCredentials(url, key);
    handleTestConnection();
  };

  const handleSyncTablesToLiveDb = async () => {
    setIsSyncing(true);
    setSyncStatus('Synchronizing tables with live database...');
    try {
      for (const t of tables) {
        await dbService.syncTable(t);
      }
      setSyncStatus(`Successfully synchronized ${tables.length} tables to live database.`);
    } catch {
      setSyncStatus('Error synchronizing tables.');
    } finally {
      setIsSyncing(false);
      setTimeout(() => setSyncStatus(null), 4000);
    }
  };

  const handleWipeData = () => {
    setIsWipeConfirmOpen(true);
  };

  const confirmWipeData = () => {
    clearAllStorageData();
    window.location.reload();
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="text-xs uppercase font-semibold text-[#0F7B4B] tracking-wider flex items-center gap-1.5 mb-1">
            <Database className="w-3.5 h-3.5 text-[#0F7B4B]" aria-hidden="true" /> Cloud Infrastructure
          </div>
          <h2 className="text-xl font-medium text-[#10243A]">
            Database Connection & Live Status
          </h2>
          <p className="text-xs text-[#567C8E] mt-0.5">
            Configure live PostgreSQL database (Supabase), test connection latency, and manage live data sync.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {isConnected ? (
            <Badge variant="emerald" dot size="sm">
              Live Cloud Connected
            </Badge>
          ) : (
            <Badge variant="amber" dot size="sm">
              Local Offline Storage Mode
            </Badge>
          )}
        </div>
      </div>

      {/* Connection Status Card */}
      <div className="bg-[#FFFFFF] border border-[#E2F0F9] rounded-[8px] p-4 sm:p-6 space-y-4 shadow-[0px_2px_8px_rgba(0,0,0,0.08)]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-[#E2F0F9] gap-3">
          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 rounded-[6px] shrink-0 flex items-center justify-center ${
              isConnected ? 'bg-[#16A765]/10 text-[#0F7B4B]' : 'bg-[#1769AA]/14 text-[#10243A]'
            }`}>
              <Server className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <div className="text-sm font-medium text-[#10243A]">
                {isConnected ? 'PostgreSQL Cloud Database Active' : 'Operating in Sanitized Local Mode'}
              </div>
              <div className="text-xs text-[#567C8E]">
                {isConnected
                  ? 'All table sessions, orders, and settlements are synchronized with your cloud database.'
                  : 'System is running on sanitized local storage. Enter your live Supabase credentials below to connect.'}
              </div>
            </div>
          </div>

          <button
            type="button"
            disabled={isTesting}
            onClick={handleTestConnection}
            className="min-h-[44px] px-3.5 rounded-[8px] border border-[#18202C] bg-[#FFFFFF] hover:bg-[#10243A]/[0.05] text-xs font-normal text-[#10243A] transition-colors flex items-center justify-center gap-2 w-full sm:w-auto active:scale-[0.98]"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isTesting ? 'animate-spin' : ''}`} />
            <span>Test Connection</span>
          </button>
        </div>

        {/* Live Test Results Alert */}
        {testResult && (
          <div
            className={`p-4 rounded-[6px] text-xs font-medium border flex items-start gap-3 ${
              testResult.success
                ? 'bg-[#1769AA]/24 border-[#16A765]/30 text-[#0F7B4B]'
                : 'bg-[#E5485D]/10 border-[#E5485D]/30 text-[#C53045]'
            }`}
          >
            {testResult.success ? (
              <CheckCircle2 className="w-4 h-4 text-[#0F7B4B] shrink-0 mt-0.5" aria-hidden="true" />
            ) : (
              <XCircle className="w-4 h-4 text-[#C53045] shrink-0 mt-0.5" aria-hidden="true" />
            )}
            <div>
              <div className="font-semibold">{testResult.message}</div>
              {testResult.latencyMs && (
                <div className="text-[12px] text-[#0F7B4B] font-mono tabular-nums mt-0.5 flex items-center gap-1">
                  <Zap className="w-3 h-3" aria-hidden="true" /> Round-trip Latency: {testResult.latencyMs}ms
                </div>
              )}
            </div>
          </div>
        )}

        {/* Credentials Form */}
        <form onSubmit={handleSaveCredentials} className="space-y-4 pt-2 text-xs">
          <div>
            <label htmlFor="db-supabase-url" className="block font-medium text-xs text-[#10243A] mb-1">
              Supabase Project URL
            </label>
            <input
              id="db-supabase-url"
              type="url"
              required
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="Enter your website URL"
              className="tcn-input font-mono"
            />
            <p className="text-[12px] text-[#567C8E] mt-1">
              Find this in your Supabase Dashboard under Project Settings &gt; API.
            </p>
          </div>

          <div>
            <label htmlFor="db-supabase-key" className="block font-medium text-xs text-[#10243A] mb-1">
              Supabase Anon Public API Key
            </label>
            <input
              id="db-supabase-key"
              type="password"
              required
              value={key}
              onChange={(e) => setKey(e.target.value)}
              placeholder="Enter your API key"
              className="tcn-input font-mono"
            />
            <p className="text-[12px] text-[#567C8E] mt-1">
              Safe public anonymous key used for client authentication and row-level security.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2">
            <button
              type="submit"
              className="min-h-[44px] px-5 rounded-[8px] bg-[#1769AA] hover:bg-[#10243A] active:bg-[#EAF5FC] text-white font-medium transition-colors border border-[rgba(66,87,138,0.15)] flex items-center justify-center gap-2 shadow-none w-full sm:w-auto"
            >
              <Save className="w-4 h-4" aria-hidden="true" /> Save &amp; Connect Database
            </button>

            {isConnected && (
              <button
                type="button"
                disabled={isSyncing}
                onClick={handleSyncTablesToLiveDb}
                className="min-h-[44px] px-4 rounded-[8px] border border-[#18202C] bg-[#FFFFFF] hover:bg-[#10243A]/[0.05] text-[#10243A] font-medium transition-colors flex items-center justify-center gap-2 w-full sm:w-auto"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} aria-hidden="true" />
                <span>Upload Sanitized Tables to Cloud</span>
              </button>
            )}
          </div>

          {syncStatus && (
            <div className="bg-[#1769AA]/24 border border-[#16A765]/30 p-3 rounded-[6px] text-xs font-semibold text-[#0F7B4B]">
              {syncStatus}
            </div>
          )}
        </form>
      </div>

      {/* Supabase Cloud Project & Schema Card */}
      <div className="bg-[#FFFFFF] border border-[#E2F0F9] rounded-[8px] p-4 sm:p-6 space-y-4 shadow-[0px_2px_8px_rgba(0,0,0,0.08)]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-[#E2F0F9] gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-[6px] shrink-0 bg-[#16A765]/10 text-[#0F7B4B] flex items-center justify-center">
              <FileCode className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-medium text-[#10243A]">
                Connected Cloud Project: <span className="font-mono text-[#0F7B4B]">{projectRef}</span>
              </div>
              <div className="text-xs text-[#567C8E]">
                Pending Offline Queue: <span className="font-mono tabular-nums text-[#10243A]">{queueDepth}</span> · Recent Errors:{' '}
                <span className="font-mono tabular-nums text-[#10243A]">{logger.getRecentDiagnostics().filter((e) => e.level === 'error').length}</span>
              </div>
              <div className="text-xs text-[#567C8E] mt-0.5 break-words">
                PostgreSQL schema setup script is prepared in <span className="font-mono text-[#10243A]">supabase/full_schema_setup.sql</span>
              </div>
            </div>
          </div>

          {projectRef !== 'unconfigured' && !projectRef.includes('127') && (
            <a
              href={`https://supabase.com/dashboard/project/${projectRef}/sql/new`}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[44px] px-3.5 rounded-[6px] border border-[#16A765]/50 bg-[#1769AA]/24 hover:bg-[#1769AA]/28 text-xs font-medium text-[#0F7B4B] transition-colors flex items-center justify-center gap-2 w-full sm:w-auto whitespace-nowrap shrink-0"
            >
              <span>Open Supabase SQL Editor</span>
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
          )}
        </div>

        <div className="text-xs text-[#567C8E] space-y-1.5 bg-[#EAF5FC] p-3 rounded-[6px] border border-[#E2F0F9]">
          <div className="font-semibold text-[#10243A]">Quick 1-Click Sync Instructions:</div>
          <ol className="list-decimal list-inside space-y-1">
            <li>Click <strong>Open Supabase SQL Editor</strong> above.</li>
            <li>Copy and paste the contents of <span className="font-mono text-[#10243A]">supabase/full_schema_setup.sql</span>.</li>
            <li>Click <strong>Run</strong> in Supabase. All tables, RLS policies, and realtime publications will instantly be created!</li>
          </ol>
        </div>
      </div>

      {/* Data Hygiene & Sanitization Utility Card */}
      <div className="bg-[#FFFFFF] border border-[#E2F0F9] rounded-[8px] p-4 sm:p-6 space-y-4 shadow-[0px_2px_8px_rgba(0,0,0,0.08)]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-medium text-[#10243A]">
              Data Sanitization &amp; Reset
            </h3>
            <p className="text-xs text-[#567C8E] mt-0.5">
              Reset cached browser storage to guarantee 100% clean venue state without test artifacts.
            </p>
          </div>

          <button
            type="button"
            onClick={handleWipeData}
            className="min-h-[44px] px-4 rounded-[8px] bg-[#E5485D]/10 hover:bg-[#E5485D]/18 text-[#C53045] border border-[#E5485D]/30 text-xs font-medium transition-colors flex items-center justify-center gap-1.5 w-full sm:w-auto shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" /> Purge Cache &amp; Reset
          </button>
        </div>
      </div>

      <ConfirmDialog
        isOpen={isWipeConfirmOpen}
        onClose={() => setIsWipeConfirmOpen(false)}
        onConfirm={confirmWipeData}
        title="Purge Local Browser Cache"
        message="This will clear all local browser storage sessions, transactions, and bookings and reload into default sanitized local data."
        confirmLabel="Purge Cache & Reload"
        variant="danger"
        requireTypedText="RESET"
      />
    </div>
  );
};
