/**
 * Cafe, POS & Inventory Domain Types
 * Covers menu catalog, inventory stock tracking, adjustment ledger, and kitchen order tickets (KOT).
 */

import { BranchId } from './branch.types';

export type CafeCategory =
  | 'coffee'
  | 'beverages'
  | 'shakes'
  | 'snacks'
  | 'sandwiches'
  | 'quick_bites'
  | 'desserts';

export interface Supplier {
  id: string;
  name: string;
  contactPerson?: string;
  phone: string;
  email?: string;
  gstin?: string;
  businessName?: string;
  address?: string;
  notes?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface MenuItem {
  id: string;
  name: string;
  sku?: string; // Optional product code / SKU
  category: CafeCategory;
  price: number; // Selling price
  purchasePrice?: number; // Cost / purchase price
  stockQuantity?: number; // Current available units
  minStockThreshold?: number; // Low-stock warning threshold
  unit?: string; // e.g., 'pcs', 'can', 'bottle', 'packet', 'cup', 'plate'
  trackStock?: boolean;
  supplierId?: string;
  supplierName?: string;
  isArchived?: boolean;
  archivedAt?: string;
  description?: string;
  isVegetarian: boolean;
  isAvailable: boolean;
  prepTimeMinutes: number;
  imageUrl?: string;
}

export type InventoryTransactionType =
  | 'addition'
  | 'deduction'
  | 'adjustment'
  | 'sale'
  | 'damaged'
  | 'expired'
  | 'wastage'
  | 'internal_use'
  | 'transfer_in'
  | 'transfer_out';

export interface InventoryTransaction {
  id: string;
  menuItemId: string;
  itemName: string;
  category: CafeCategory;
  type: InventoryTransactionType;
  quantityDelta: number; // + for additions/transfer_in, - for deductions/sales/transfer_out
  quantityBefore: number;
  quantityAfter: number;
  unitCost?: number;
  reason: string;
  referenceNumber?: string; // Supplier invoice # or Transfer Ref #
  referenceOrderId?: string;
  referenceBillId?: string;
  supplierId?: string;
  supplierName?: string;
  purchaseDate?: string;
  branchId?: BranchId;
  targetBranchId?: BranchId;
  notes?: string;
  performedBy: string;
  timestamp: string;
}

export type StockTransferStatus = 'completed' | 'pending' | 'cancelled';

export interface BranchStockTransfer {
  id: string;
  transferRef: string;
  menuItemId: string;
  itemName: string;
  sku?: string;
  category: CafeCategory;
  unit: string;
  quantity: number;
  unitCost: number;
  fromBranchId: BranchId;
  toBranchId: BranchId;
  status: StockTransferStatus;
  notes?: string;
  performedBy: string;
  createdAt: string;
}

export interface OrderItem {
  menuItemId: string;
  name: string;
  price: number;
  quantity: number;
  notes?: string; // Special instructions like "no sugar", "extra spicy"
}

export type OrderDestination = 'table' | 'counter' | 'takeaway';

export type KitchenStatus = 'pending' | 'cooking' | 'ready' | 'served' | 'cancelled';

export interface CafeOrder {
  id: string;
  orderNumber: string; // e.g. "ORD-1042"
  destination: OrderDestination;
  tableId?: string; // Present if charged to an active billiard/snooker table
  tableName?: string;
  customerId?: string;
  customerName?: string;
  customerPhone?: string;
  items: OrderItem[];
  subtotal: number;
  status: KitchenStatus;
  isBilled: boolean; // True once absorbed into a settled folio
  billId?: string;
  stockDeducted?: boolean; // Prevents duplicate inventory deductions on edits/retries
  createdAt: string; // ISO string
  servedAt?: string;

  // Soft delete support
  isDeleted?: boolean;
  deletedAt?: string;
  deletedBy?: string;
  deleteReason?: string;
}
