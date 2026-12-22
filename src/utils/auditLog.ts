import { BranchId, BranchScope } from '../types/branch.types';
import { generateEntityId } from './formatters';

export type AuditActionType =
  | 'product_created'
  | 'product_edited'
  | 'product_archived'
  | 'product_restored'
  | 'stock_in'
  | 'stock_out'
  | 'stock_transfer'
  | 'supplier_created'
  | 'supplier_edited'
  | 'supplier_deleted'
  | 'booking_changed'
  | 'bill_modified'
  | 'admin_account_changed'
  | 'pin_reset'
  | 'auth_login'
  | 'auth_login_failed'
  | 'auth_logout';

export interface AuditLogEntry {
  id: string;
  action: AuditActionType;
  actorId: string;
  actorName: string;
  actorRole: string;
  branchId: BranchScope;
  targetType: string;
  targetId?: string;
  summary: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

const AUDIT_STORAGE_KEY = 'brk_audit_logs';
const MAX_LOCAL_LOGS = 500;

export function loadAuditLogs(): AuditLogEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(AUDIT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function appendAuditLog(input: {
  action: AuditActionType;
  actorId?: string;
  actorName?: string;
  actorRole?: string;
  branchId: BranchId | BranchScope;
  targetType: string;
  targetId?: string;
  summary: string;
  metadata?: Record<string, unknown>;
}): AuditLogEntry {
  const entry: AuditLogEntry = {
    id: generateEntityId('aud'),
    action: input.action,
    actorId: input.actorId || 'system',
    actorName: input.actorName || 'System',
    actorRole: input.actorRole || 'system',
    branchId: input.branchId,
    targetType: input.targetType,
    targetId: input.targetId,
    summary: input.summary,
    metadata: input.metadata,
    createdAt: new Date().toISOString(),
  };

  if (typeof window !== 'undefined') {
    try {
      const next = [entry, ...loadAuditLogs()].slice(0, MAX_LOCAL_LOGS);
      localStorage.setItem(AUDIT_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }

  return entry;
}
