/**
 * Billing and Settlement Types
 * Integrates table game play time, cafe items, split-payments, and GST tax calculations.
 */

export type PaymentMethod = 'cash' | 'upi' | 'card' | 'wallet' | 'split';

export interface SplitPaymentShare {
  method: Exclude<PaymentMethod, 'split'>;
  amount: number;
  referenceNotes?: string; // e.g. "GPay Txn Ref #8932"
}

export interface BillLineItem {
  id: string;
  type: 'table_time' | 'cafe_item' | 'surcharge' | 'discount';
  title: string;
  subtitle?: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
}

export interface BillAuditEntry {
  id: string;
  action: 'edit_amount' | 'soft_delete' | 'discount_change' | 'full_edit';
  originalAmount: number;
  newAmount: number;
  changedBy: string;
  timestamp: string;
  reason: string;
}

export interface UpdateBillInput {
  customerName: string;
  customerPhone?: string;
  tableName?: string;
  settledByStaff: string;
  createdAt: string;
  settledAt?: string;
  items: BillLineItem[];
  tableCharge: number;
  cafeCharge: number;
  subtotal: number;
  discountAmount: number;
  discountReason?: string;
  taxGstAmount: number;
  finalTotal: number;
  paymentMethod: PaymentMethod;
  splitDetails?: SplitPaymentShare[];
  status: 'pending' | 'partial' | 'settled' | 'voided';
  paidAmount?: number;
  balanceDue?: number;
  notes?: string;
}

export interface Bill {
  id: string;
  invoiceNumber: string;    // e.g., 'BRK-2026-1045'
  branchId?: 'katraj' | 'gangadham' | 'camp';
  sessionId?: string;
  tableId?: string;
  tableName?: string;
  sessionStartTime?: string;
  sessionEndTime?: string;
  billingMode?: 'exact_seconds' | 'per_minute';
  elapsedSecondsBilled?: number;
  tableRatePerHour?: number;
  operatingDate?: string;   // YYYY-MM-DD in branch operating-day timezone (e.g. Asia/Kolkata 12PM-4AM for Katraj)
  
  // Customer details
  customerId?: string;
  customerName: string;
  customerPhone?: string;
  membershipTier?: string;
  
  // Line items
  items: BillLineItem[];
  
  // Financial breakdown
  tableCharge: number;
  cafeCharge: number;
  subtotal: number;
  discountAmount: number;
  discountReason?: string;
  taxGstAmount: number;      // 5% default for cafe / sports entertainment
  finalTotal: number;
  
  // Payment settlement
  status: 'pending' | 'partial' | 'settled' | 'voided';
  paymentMethod: PaymentMethod;
  paidAmount?: number;
  balanceDue?: number;
  splitDetails?: SplitPaymentShare[];
  
  createdAt: string;
  settledAt?: string;
  updatedAt?: string;
  settledByStaff: string;

  // Manual / Notebook backdated entry
  isManualEntry?: boolean;
  notes?: string;

  // Audit trail for edits & adjustments
  auditLog?: BillAuditEntry[];

  // Soft delete support
  isDeleted?: boolean;
  deletedAt?: string;
  deletedBy?: string;
  deleteReason?: string;
}

