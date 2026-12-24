import React, { createContext, useContext, useState, useEffect, useRef, useMemo } from 'react';
import {
  MenuItem,
  CafeOrder,
  OrderItem,
  KitchenStatus,
  InventoryTransaction,
  InventoryTransactionType,
  Supplier,
  BranchStockTransfer,
} from '../types/cafe.types';
import { BranchId } from '../types/branch.types';
import { INITIAL_MENU_ITEMS, INITIAL_ORDERS } from '../data/initialMenu';
import {
  loadFromStorage,
  saveToStorage,
  loadFromBranchStorage,
  saveToBranchStorage,
  getActiveBranchId,
} from '../utils/storage';
import { BRANCHES } from '../config/branches';
import { useTables } from './TableContext';
import { dbService, mergeRemoteWithPending, getAdaptivePollMs } from '../services/db';
import { getSupabaseClient } from '../services/supabaseClient';
import { useAuth } from './AuthContext';
import { generateEntityId } from '../utils/formatters';
import { appendAuditLog } from '../utils/auditLog';

interface CartItem extends OrderItem {
  id: string; // generated client cart entry key
}

interface StockRefMeta {
  orderId?: string;
  billId?: string;
  reason?: string;
  referenceNumber?: string;
  supplierId?: string;
  supplierName?: string;
  purchaseDate?: string;
  notes?: string;
  targetBranchId?: BranchId;
  performedBy?: string;
}

export interface StockInInput {
  menuItemId: string;
  quantity: number;
  purchasePrice?: number;
  supplierId?: string;
  supplierName?: string;
  referenceNumber?: string;
  purchaseDate?: string;
  notes?: string;
}

export interface StockOutInput {
  menuItemId: string;
  type: 'damaged' | 'expired' | 'wastage' | 'internal_use' | 'deduction' | 'adjustment';
  quantity: number;
  reason: string;
  notes?: string;
  adminPin?: string;
  adminAuthorized?: boolean;
}

export interface TransferStockInput {
  menuItemId: string;
  fromBranchId: BranchId;
  toBranchId: BranchId;
  quantity: number;
  notes?: string;
}

interface CafeContextType {
  menu: MenuItem[];
  orders: CafeOrder[];
  inventoryTransactions: InventoryTransaction[];
  suppliers: Supplier[];
  stockTransfers: BranchStockTransfer[];
  lowStockItems: MenuItem[];
  cart: CartItem[];
  cartDestination: 'table' | 'counter' | 'takeaway';
  selectedTableId: string;
  cartCustomerName: string;
  cartCustomerPhone: string;

  // Cart Actions
  addToCart: (item: MenuItem, notes?: string) => { ok: boolean; error?: string };
  removeFromCart: (cartItemId: string) => void;
  updateCartQuantity: (cartItemId: string, quantity: number) => { ok: boolean; error?: string };
  clearCart: () => void;
  setCartDestination: (dest: 'table' | 'counter' | 'takeaway') => void;
  setSelectedTableId: (tableId: string) => void;
  setCartCustomerName: (name: string) => void;
  setCartCustomerPhone: (phone: string) => void;
  submitCartOrder: () => CafeOrder | null;

  // Menu & Inventory Admin Actions
  toggleItemAvailability: (itemId: string) => void;
  addMenuItem: (item: Omit<MenuItem, 'id'>) => Promise<{ success: boolean; error?: string }>;
  updateMenuItem: (itemId: string, updates: Partial<MenuItem>) => Promise<{ success: boolean; error?: string }>;
  archiveMenuItem: (itemId: string) => { success: boolean; error?: string };
  restoreMenuItem: (itemId: string) => void;
  deleteMenuItem: (itemId: string) => { success: boolean; error?: string };
  resetMenuToDefault: () => void;
  stockIn: (input: StockInInput) => { success: boolean; error?: string };
  stockOut: (input: StockOutInput) => { success: boolean; error?: string };
  adjustStock: (
    menuItemId: string,
    type: InventoryTransactionType,
    quantity: number,
    reason: string,
    unitCost?: number
  ) => { success: boolean; error?: string };
  deductStockForItems: (
    items: { menuItemId?: string; name: string; quantity: number }[],
    ref?: StockRefMeta
  ) => void;

  // Supplier Management
  addSupplier: (input: Omit<Supplier, 'id' | 'createdAt' | 'updatedAt'>) => { success: boolean; supplier?: Supplier; error?: string };
  updateSupplier: (supplierId: string, updates: Partial<Omit<Supplier, 'id' | 'createdAt'>>) => { success: boolean; error?: string };
  deleteSupplier: (supplierId: string) => { success: boolean; error?: string };

  // Multi-Branch Inventory & Transfers
  getBranchMenuSnapshot: (branchId: BranchId) => MenuItem[];
  transferStockBetweenBranches: (input: TransferStockInput) => { success: boolean; transfer?: BranchStockTransfer; error?: string };

  // Kitchen KOT Actions
  updateOrderStatus: (orderId: string, status: KitchenStatus) => void;
  markOrdersBilled: (orderIds: string[], billId?: string) => void;
  deleteOrder: (orderId: string) => Promise<void>;
  softDeleteOrder: (
    orderId: string,
    reason: string,
    adminPin: string,
    staffName: string
  ) => Promise<{ success: boolean; error?: string }>;

  // Table Attached Orders Management
  addItemToTableOrder: (
    tableId: string,
    item: { menuItemId?: string; name: string; price: number; quantity: number; notes?: string }
  ) => CafeOrder;
  updateTableOrderItemQty: (orderId: string, itemIndex: number, delta: number) => void;
  removeTableOrderItem: (orderId: string, itemIndex: number) => void;

  activeKitchenOrders: CafeOrder[];
  isLoading: boolean;
  isSyncing: boolean;
}

const CafeContext = createContext<CafeContextType | undefined>(undefined);

function hydrateMenuDefaults(items: MenuItem[]): MenuItem[] {
  const defaultsMap = new Map(INITIAL_MENU_ITEMS.map((m) => [m.id, m]));
  return items.map((item) => {
    const def = defaultsMap.get(item.id);
    return {
      ...item,
      purchasePrice: item.purchasePrice ?? def?.purchasePrice ?? Math.round(item.price * 0.55),
      stockQuantity: item.stockQuantity ?? def?.stockQuantity ?? 20,
      minStockThreshold: item.minStockThreshold ?? def?.minStockThreshold ?? 5,
      unit: item.unit ?? def?.unit ?? 'pcs',
      trackStock: item.trackStock ?? def?.trackStock ?? true,
    };
  });
}

export const CafeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { tables, linkCafeOrderToTable } = useTables();
  const { currentUser, isAdmin, isSuperAdmin } = useAuth();

  const [menu, setMenu] = useState<MenuItem[]>(() => {
    const loaded = loadFromStorage('menu', INITIAL_MENU_ITEMS);
    const hydrated = hydrateMenuDefaults(loaded);
    const existingIds = new Set(hydrated.map((m) => m.id));
    const missing = INITIAL_MENU_ITEMS.filter((item) => !existingIds.has(item.id));
    if (missing.length > 0) {
      const merged = [...hydrated, ...missing];
      saveToStorage('menu', merged);
      return merged;
    }
    return hydrated;
  });

  const menuRef = useRef<MenuItem[]>(menu);
  menuRef.current = menu;

  const [orders, setOrders] = useState<CafeOrder[]>(() =>
    loadFromStorage('orders', INITIAL_ORDERS)
  );
  const ordersRef = useRef<CafeOrder[]>(orders);
  ordersRef.current = orders;

  const [inventoryTransactions, setInventoryTransactions] = useState<InventoryTransaction[]>(() =>
    loadFromStorage<InventoryTransaction[]>('inventory_txns', [])
  );
  const inventoryTxnsRef = useRef<InventoryTransaction[]>(inventoryTransactions);
  inventoryTxnsRef.current = inventoryTransactions;

  const [suppliers, setSuppliers] = useState<Supplier[]>(() => {
    const branchSuppliers = loadFromStorage<Supplier[]>('suppliers', []);
    if (branchSuppliers.length > 0) return branchSuppliers;
    if (getActiveBranchId() === 'katraj' && typeof window !== 'undefined') {
      try {
        const legacyRaw = localStorage.getItem('brk_suppliers');
        if (legacyRaw) {
          const parsed = JSON.parse(legacyRaw);
          if (Array.isArray(parsed) && parsed.length > 0) {
            saveToStorage('suppliers', parsed);
            return parsed;
          }
        }
      } catch {
        // Ignore parse issues
      }
    }
    return [];
  });
  const suppliersRef = useRef<Supplier[]>(suppliers);
  suppliersRef.current = suppliers;

  const inFlightTransferKeysRef = useRef<Set<string>>(new Set());

  const [stockTransfers, setStockTransfers] = useState<BranchStockTransfer[]>(() =>
    loadFromStorage<BranchStockTransfer[]>('stock_transfers', [])
  );
  const stockTransfersRef = useRef<BranchStockTransfer[]>(stockTransfers);
  stockTransfersRef.current = stockTransfers;

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);

  // Active POS cart state
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartDestination, setCartDestination] = useState<'table' | 'counter' | 'takeaway'>('counter');
  const [selectedTableId, setSelectedTableId] = useState<string>('');
  const [cartCustomerName, setCartCustomerName] = useState<string>('');
  const [cartCustomerPhone, setCartCustomerPhone] = useState<string>('');

  useEffect(() => {
    if (!currentUser) {
      setIsLoading(false);
      setIsSyncing(false);
      return;
    }
    const syncFromCloud = () => {
      setIsSyncing(true);
      Promise.all([
        dbService.fetchMenu().then((remoteMenu) => {
          if (remoteMenu && remoteMenu.length > 0) {
            const hydrated = hydrateMenuDefaults(remoteMenu);
            setMenu(hydrated);
            saveToStorage('menu', hydrated);
          }
        }),
        dbService.fetchOrders().then((remoteOrders) => {
          if (remoteOrders) {
            const pending = dbService.getPendingEntityIds('order');
            setOrders((prev) => {
              const merged = mergeRemoteWithPending(remoteOrders, prev, pending);
              saveToStorage('orders', merged);
              return merged;
            });
          }
        }),
        dbService.fetchInventoryTxns().then((remoteTxns) => {
          if (remoteTxns && remoteTxns.length > 0) {
            setInventoryTransactions(remoteTxns);
            saveToStorage('inventory_txns', remoteTxns);
          }
        }),
        dbService.fetchSuppliers().then((remoteSuppliers) => {
          if (remoteSuppliers && remoteSuppliers.length > 0) {
            setSuppliers(remoteSuppliers);
            saveToStorage('suppliers', remoteSuppliers);
          }
        }),
        dbService.fetchStockTransfers().then((remoteTransfers) => {
          if (remoteTransfers && remoteTransfers.length > 0) {
            setStockTransfers(remoteTransfers);
            saveToStorage('stock_transfers', remoteTransfers);
          }
        }),
      ]).finally(() => {
        setIsLoading(false);
        setIsSyncing(false);
      });
    };

    syncFromCloud();

    let pollTimer: ReturnType<typeof setTimeout> | null = null;
    const hasCloud = Boolean(getSupabaseClient());
    const scheduleNext = () => {
      if (!hasCloud) return;
      pollTimer = setTimeout(() => {
        if (typeof document === 'undefined' || document.visibilityState === 'visible') {
          syncFromCloud();
        }
        scheduleNext();
      }, getAdaptivePollMs());
    };
    scheduleNext();

    const handleVisibility = () => {
      if (hasCloud && document.visibilityState === 'visible') syncFromCloud();
    };
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibility);
    }

    const unsubOrder = dbService.onOrderChange((order, action) => {
      if (action === 'DELETE') {
        setOrders((prev) => {
          const next = prev.filter((o) => o.id !== order.id);
          saveToStorage('orders', next);
          return next;
        });
      } else {
        setOrders((prev) => {
          const idx = prev.findIndex((o) => o.id === order.id);
          let next: CafeOrder[];
          if (idx > -1) {
            next = [...prev];
            next[idx] = order;
          } else {
            next = [order, ...prev];
          }
          saveToStorage('orders', next);
          return next;
        });
      }
    });

    const unsubMenu = dbService.onMenuChange((newMenu) => {
      if (newMenu && newMenu.length > 0) {
        const hydrated = hydrateMenuDefaults(newMenu);
        setMenu(hydrated);
        saveToStorage('menu', hydrated);
      }
    });

    const unsubInvTxns = dbService.onInventoryTxnChange((txns) => {
      if (Array.isArray(txns)) {
        setInventoryTransactions(txns);
        saveToStorage('inventory_txns', txns);
      }
    });

    return () => {
      if (pollTimer) clearTimeout(pollTimer);
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', handleVisibility);
      unsubOrder();
      unsubMenu();
      unsubInvTxns();
    };
  }, [currentUser?.id]);

  useEffect(() => {
    saveToStorage('menu', menu);
  }, [menu]);

  useEffect(() => {
    saveToStorage('orders', orders);
  }, [orders]);

  useEffect(() => {
    saveToStorage('inventory_txns', inventoryTransactions);
  }, [inventoryTransactions]);

  useEffect(() => {
    saveToStorage('suppliers', suppliers);
  }, [suppliers]);

  useEffect(() => {
    saveToStorage('stock_transfers', stockTransfers);
  }, [stockTransfers]);

  const lowStockItems = useMemo(
    () =>
      menu.filter(
        (m) => !m.isArchived && m.trackStock !== false && (m.stockQuantity ?? 0) <= (m.minStockThreshold ?? 5)
      ),
    [menu]
  );

  const applyStockDelta = (
    itemsToApply: { menuItemId?: string; name: string; delta: number }[],
    type: InventoryTransactionType,
    ref?: StockRefMeta
  ) => {
    if (!itemsToApply || itemsToApply.length === 0) return;
    const currentMenu = [...menuRef.current];
    const newTxns: InventoryTransaction[] = [];
    const actor = ref?.performedBy || currentUser?.name || 'System';
    let menuChanged = false;

    for (const entry of itemsToApply) {
      if (!entry.delta || !Number.isFinite(entry.delta)) continue;
      const idx = currentMenu.findIndex(
        (m) =>
          (entry.menuItemId && m.id === entry.menuItemId) ||
          m.name.toLowerCase().trim() === entry.name.toLowerCase().trim()
      );
      if (idx === -1) continue;
      const target = currentMenu[idx];
      if (target.trackStock === false) continue;

      const before = Number(target.stockQuantity ?? 0);
      const after = Math.max(0, before + entry.delta);
      const nextAvailable = after > 0 ? (before === 0 && entry.delta > 0 ? true : target.isAvailable) : false;

      currentMenu[idx] = {
        ...target,
        stockQuantity: after,
        isAvailable: nextAvailable,
      };
      menuChanged = true;

      newTxns.push({
        id: generateEntityId('inv'),
        menuItemId: target.id,
        itemName: target.name,
        category: target.category,
        type,
        quantityDelta: after - before,
        quantityBefore: before,
        quantityAfter: after,
        unitCost: target.purchasePrice,
        reason: ref?.reason || (entry.delta < 0 ? 'POS Order / Bill Sale' : 'Order Item Returned'),
        referenceNumber: ref?.referenceNumber,
        referenceOrderId: ref?.orderId,
        referenceBillId: ref?.billId,
        supplierId: ref?.supplierId,
        supplierName: ref?.supplierName,
        purchaseDate: ref?.purchaseDate,
        branchId: getActiveBranchId(),
        targetBranchId: ref?.targetBranchId,
        notes: ref?.notes,
        performedBy: actor,
        timestamp: new Date().toISOString(),
      });
    }

    if (menuChanged) {
      menuRef.current = currentMenu;
      setMenu(currentMenu);
      saveToStorage('menu', currentMenu);
      dbService.syncMenu(currentMenu);
    }

    if (newTxns.length > 0) {
      const mergedTxns = [...newTxns, ...inventoryTxnsRef.current].slice(0, 500);
      inventoryTxnsRef.current = mergedTxns;
      setInventoryTransactions(mergedTxns);
      saveToStorage('inventory_txns', mergedTxns);
      dbService.syncInventoryTxns(mergedTxns);
    }
  };

  const deductStockForItems = (
    items: { menuItemId?: string; name: string; quantity: number }[],
    ref?: StockRefMeta
  ) => {
    applyStockDelta(
      items.map((i) => ({
        menuItemId: i.menuItemId,
        name: i.name,
        delta: -Math.abs(i.quantity),
      })),
      'sale',
      ref
    );
  };

  const stockIn = (input: StockInInput): { success: boolean; error?: string } => {
    const qty = Number(input.quantity);
    if (!Number.isFinite(qty) || qty <= 0) {
      return { success: false, error: 'Quantity received must be greater than 0.' };
    }
    const idx = menuRef.current.findIndex((m) => m.id === input.menuItemId);
    if (idx === -1) {
      return { success: false, error: 'Product not found in catalog.' };
    }

    const target = menuRef.current[idx];
    if (target.isArchived) {
      return { success: false, error: 'Restore this archived product before receiving stock.' };
    }
    const before = Number(target.stockQuantity ?? 0);
    const after = before + Math.round(qty);
    const nextCost =
      input.purchasePrice !== undefined && Number.isFinite(input.purchasePrice) && input.purchasePrice >= 0
        ? input.purchasePrice
        : target.purchasePrice;

    const matchedSup = input.supplierId
      ? suppliersRef.current.find((s) => s.id === input.supplierId)
      : undefined;
    const resolvedSupName = matchedSup?.name || input.supplierName?.trim() || target.supplierName;

    const updatedItem: MenuItem = {
      ...target,
      stockQuantity: after,
      purchasePrice: nextCost,
      supplierId: input.supplierId || target.supplierId,
      supplierName: resolvedSupName,
      isAvailable: after > 0,
    };

    const nextMenu = [...menuRef.current];
    nextMenu[idx] = updatedItem;
    menuRef.current = nextMenu;
    setMenu(nextMenu);
    saveToStorage('menu', nextMenu);
    dbService.syncMenu(nextMenu);

    const txn: InventoryTransaction = {
      id: generateEntityId('inv'),
      menuItemId: target.id,
      itemName: target.name,
      category: target.category,
      type: 'addition',
      quantityDelta: after - before,
      quantityBefore: before,
      quantityAfter: after,
      unitCost: nextCost,
      reason: matchedSup
        ? `Stock received from ${matchedSup.name}`
        : input.supplierName?.trim()
        ? `Stock received from ${input.supplierName.trim()}`
        : 'Stock received',
      referenceNumber: input.referenceNumber?.trim() || undefined,
      supplierId: input.supplierId || undefined,
      supplierName: resolvedSupName,
      purchaseDate: input.purchaseDate || new Date().toISOString().slice(0, 10),
      branchId: getActiveBranchId(),
      notes: input.notes?.trim() || undefined,
      performedBy: currentUser?.name || 'Staff',
      timestamp: new Date().toISOString(),
    };

    const nextTxns = [txn, ...inventoryTxnsRef.current].slice(0, 500);
    inventoryTxnsRef.current = nextTxns;
    setInventoryTransactions(nextTxns);
    saveToStorage('inventory_txns', nextTxns);
    dbService.syncInventoryTxns(nextTxns);
    appendAuditLog({
      action: 'stock_in',
      actorId: currentUser?.id,
      actorName: currentUser?.name,
      actorRole: currentUser?.role,
      branchId: getActiveBranchId(),
      targetType: 'product',
      targetId: target.id,
      summary: `Stock In: +${after - before} ${target.unit || 'pcs'} ${target.name} (${before} → ${after})${txn.referenceNumber ? ` · Ref ${txn.referenceNumber}` : ''}`,
    });
    return { success: true };
  };

  const stockOut = (input: StockOutInput): { success: boolean; error?: string } => {
    const qty = Number(input.quantity);
    if (!Number.isFinite(qty) || qty < 0) {
      return { success: false, error: 'Enter a valid non-negative quantity.' };
    }
    const idx = menuRef.current.findIndex((m) => m.id === input.menuItemId);
    if (idx === -1) {
      return { success: false, error: 'Product not found in catalog.' };
    }

    const target = menuRef.current[idx];
    const before = Number(target.stockQuantity ?? 0);

    // Require Admin authorization for manual exact-count adjustments or large non-sale write-offs
    const requiresAuth =
      input.type === 'adjustment' || (qty > 5 && input.type !== 'internal_use');
    if (requiresAuth && !isAdmin && !input.adminAuthorized) {
      return {
        success: false,
        error: 'Admin authorization PIN required for sensitive stock adjustments.',
      };
    }

    let after = before;
    if (input.type === 'adjustment') {
      after = Math.round(qty);
    } else {
      if (qty === 0) return { success: false, error: 'Quantity to remove must be greater than 0.' };
      if (Math.round(qty) > before) {
        return {
          success: false,
          error: `Cannot remove ${Math.round(qty)} ${target.unit || 'pcs'} — only ${before} available (negative stock blocked).`,
        };
      }
      after = before - Math.round(qty);
    }

    const updatedItem: MenuItem = {
      ...target,
      stockQuantity: after,
      isAvailable: after > 0,
    };

    const nextMenu = [...menuRef.current];
    nextMenu[idx] = updatedItem;
    menuRef.current = nextMenu;
    setMenu(nextMenu);
    saveToStorage('menu', nextMenu);
    dbService.syncMenu(nextMenu);

    const txn: InventoryTransaction = {
      id: generateEntityId('inv'),
      menuItemId: target.id,
      itemName: target.name,
      category: target.category,
      type: input.type,
      quantityDelta: after - before,
      quantityBefore: before,
      quantityAfter: after,
      unitCost: target.purchasePrice,
      reason: input.reason.trim() || input.type.replace('_', ' '),
      branchId: getActiveBranchId(),
      notes: input.notes?.trim() || undefined,
      performedBy: currentUser?.name || (isAdmin ? 'Admin' : 'Staff'),
      timestamp: new Date().toISOString(),
    };

    const nextTxns = [txn, ...inventoryTxnsRef.current].slice(0, 500);
    inventoryTxnsRef.current = nextTxns;
    setInventoryTransactions(nextTxns);
    saveToStorage('inventory_txns', nextTxns);
    dbService.syncInventoryTxns(nextTxns);
    appendAuditLog({
      action: 'stock_out',
      actorId: currentUser?.id,
      actorName: currentUser?.name,
      actorRole: currentUser?.role,
      branchId: getActiveBranchId(),
      targetType: 'product',
      targetId: target.id,
      summary: `Stock Out (${input.type}): ${after - before} ${target.unit || 'pcs'} ${target.name} (${before} → ${after}) · ${txn.reason}`,
    });
    return { success: true };
  };

  const adjustStock = (
    menuItemId: string,
    type: InventoryTransactionType,
    quantity: number,
    reason: string,
    unitCost?: number
  ): { success: boolean; error?: string } => {
    if (type === 'addition') {
      return stockIn({ menuItemId, quantity, purchasePrice: unitCost, notes: reason });
    }
    const safeType =
      type === 'damaged' || type === 'expired' || type === 'wastage' || type === 'internal_use' || type === 'adjustment'
        ? type
        : 'deduction';
    return stockOut({ menuItemId, type: safeType, quantity, reason });
  };

  const cartRef = useRef<CartItem[]>(cart);
  cartRef.current = cart;

  const addToCart = (item: MenuItem, notes?: string): { ok: boolean; error?: string } => {
    const liveItem = menuRef.current.find((m) => m.id === item.id) || item;
    if (liveItem.isArchived) {
      return { ok: false, error: `${liveItem.name} is archived and cannot be sold.` };
    }
    if (liveItem.trackStock !== false) {
      const available = Math.max(0, Number(liveItem.stockQuantity ?? 0));
      const inCartTotal = cartRef.current
        .filter((ci) => ci.menuItemId === liveItem.id)
        .reduce((sum, ci) => sum + ci.quantity, 0);
      if (available <= 0) {
        return { ok: false, error: `${liveItem.name} is out of stock.` };
      }
      if (inCartTotal >= available) {
        return {
          ok: false,
          error: `Only ${available} ${liveItem.unit || 'pcs'} of ${liveItem.name} left in stock.`,
        };
      }
    }

    setCart((prev) => {
      const existingIndex = prev.findIndex(
        (ci) => ci.menuItemId === liveItem.id && (ci.notes || '') === (notes || '')
      );

      let next: CartItem[];
      if (existingIndex > -1) {
        next = [...prev];
        next[existingIndex] = {
          ...next[existingIndex],
          quantity: next[existingIndex].quantity + 1,
        };
      } else {
        next = [
          ...prev,
          {
            id: generateEntityId('ci'),
            menuItemId: liveItem.id,
            name: liveItem.name,
            price: liveItem.price,
            quantity: 1,
            notes,
          },
        ];
      }
      cartRef.current = next;
      return next;
    });

    return { ok: true };
  };

  const removeFromCart = (cartItemId: string) => {
    setCart((prev) => {
      const next = prev.filter((ci) => ci.id !== cartItemId);
      cartRef.current = next;
      return next;
    });
  };

  const updateCartQuantity = (cartItemId: string, quantity: number): { ok: boolean; error?: string } => {
    if (quantity <= 0) {
      removeFromCart(cartItemId);
      return { ok: true };
    }
    const targetEntry = cartRef.current.find((ci) => ci.id === cartItemId);
    if (!targetEntry) return { ok: false, error: 'Cart item not found.' };

    const liveItem = menuRef.current.find((m) => m.id === targetEntry.menuItemId);
    if (liveItem && liveItem.trackStock !== false) {
      const available = Math.max(0, Number(liveItem.stockQuantity ?? 0));
      const otherLinesQty = cartRef.current
        .filter((ci) => ci.menuItemId === liveItem.id && ci.id !== cartItemId)
        .reduce((sum, ci) => sum + ci.quantity, 0);
      if (otherLinesQty + quantity > available) {
        const clamped = Math.max(0, available - otherLinesQty);
        setCart((prev) => {
          const next = clamped <= 0
            ? prev.filter((ci) => ci.id !== cartItemId)
            : prev.map((ci) => (ci.id === cartItemId ? { ...ci, quantity: clamped } : ci));
          cartRef.current = next;
          return next;
        });
        return {
          ok: false,
          error: `Only ${available} ${liveItem.unit || 'pcs'} of ${liveItem.name} available in stock.`,
        };
      }
    }

    setCart((prev) => {
      const next = prev.map((ci) => (ci.id === cartItemId ? { ...ci, quantity } : ci));
      cartRef.current = next;
      return next;
    });
    return { ok: true };
  };

  const clearCart = () => {
    cartRef.current = [];
    setCart([]);
    setCartCustomerName('');
    setCartCustomerPhone('');
  };

  const submitCartOrder = (): CafeOrder | null => {
    if (cart.length === 0) return null;

    const subtotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
    const orderNumber = `ORD-${generateEntityId('').slice(0, 6).toUpperCase()}`;

    let tableName: string | undefined;
    if (cartDestination === 'table' && selectedTableId) {
      tableName = tables.find((t) => t.id === selectedTableId)?.name;
    }

    const newOrderId = generateEntityId('ord');
    const newOrder: CafeOrder = {
      id: newOrderId,
      orderNumber,
      destination: cartDestination,
      tableId: cartDestination === 'table' ? selectedTableId : undefined,
      tableName,
      customerName: cartCustomerName || (tableName ? `Guest @ ${tableName}` : 'Counter Guest'),
      customerPhone: cartCustomerPhone || undefined,
      items: cart.map(({ menuItemId, name, price, quantity, notes }) => ({
        menuItemId,
        name,
        price,
        quantity,
        notes,
      })),
      subtotal,
      status: 'pending',
      isBilled: false,
      stockDeducted: true,
      createdAt: new Date().toISOString(),
    };

    // Deduct stock exactly once for this order
    deductStockForItems(newOrder.items, {
      orderId: newOrder.id,
      reason: `Order ${orderNumber} (${tableName || cartDestination})`,
    });

    setOrders((prev) => [newOrder, ...prev]);

    if (cartDestination === 'table' && selectedTableId) {
      linkCafeOrderToTable(selectedTableId, newOrder.id);
    }

    dbService.syncOrder(newOrder);
    clearCart();
    return newOrder;
  };

  const toggleItemAvailability = (itemId: string) => {
    setMenu((prev) => {
      const next = prev.map((item) =>
        item.id === itemId ? { ...item, isAvailable: !item.isAvailable } : item
      );
      menuRef.current = next;
      saveToStorage('menu', next);
      dbService.syncMenu(next);
      return next;
    });
  };

  const addMenuItem = async (
    itemData: Omit<MenuItem, 'id'>
  ): Promise<{ success: boolean; error?: string }> => {
    if (!isAdmin) return { success: false, error: 'Only admins can create products.' };
    const cleanName = itemData.name.trim();
    if (!cleanName) return { success: false, error: 'Product name is required.' };
    if (!Number.isFinite(itemData.price) || itemData.price < 0) {
      return { success: false, error: 'Selling price must be 0 or higher.' };
    }
    if (itemData.purchasePrice !== undefined && (!Number.isFinite(itemData.purchasePrice) || itemData.purchasePrice < 0)) {
      return { success: false, error: 'Purchase price must be 0 or higher.' };
    }
    if (itemData.imageUrl && !/^https?:\/\//i.test(itemData.imageUrl.trim())) {
      return { success: false, error: 'Product image URL must start with http:// or https://.' };
    }
    const cleanSku = itemData.sku?.trim();
    if (cleanSku) {
      const dup = menuRef.current.find(
        (m) => m.sku && m.sku.trim().toLowerCase() === cleanSku.toLowerCase()
      );
      if (dup) {
        return {
          success: false,
          error: `SKU "${cleanSku}" is already used by "${dup.name}" in this branch.`,
        };
      }
    }

    const branchId = getActiveBranchId();
    const newItem: MenuItem = {
      ...itemData,
      name: cleanName,
      sku: cleanSku || undefined,
      imageUrl: itemData.imageUrl?.trim() || undefined,
      id: generateEntityId('m'),
      purchasePrice: itemData.purchasePrice ?? Math.round(itemData.price * 0.55),
      stockQuantity: Math.max(0, Math.round(itemData.stockQuantity ?? 20)),
      minStockThreshold: Math.max(0, Math.round(itemData.minStockThreshold ?? 5)),
      unit: itemData.unit?.trim() || 'pcs',
      trackStock: itemData.trackStock ?? true,
    };

    const next = [newItem, ...menuRef.current];
    const syncRes = await dbService.syncMenuForBranchWithStatus(branchId, next);
    if (!syncRes.success) {
      return {
        success: false,
        error: syncRes.error || 'Backend failed to save the new product.',
      };
    }

    menuRef.current = next;
    setMenu(next);
    saveToStorage('menu', next);
    appendAuditLog({
      action: 'product_created',
      actorId: currentUser?.id,
      actorName: currentUser?.name,
      actorRole: currentUser?.role,
      branchId,
      targetType: 'product',
      targetId: newItem.id,
      summary: `Created product ${newItem.name}${newItem.sku ? ` (${newItem.sku})` : ''} — ₹${newItem.price}`,
    });
    return { success: true };
  };

  const updateMenuItem = async (
    itemId: string,
    updates: Partial<MenuItem>
  ): Promise<{ success: boolean; error?: string }> => {
    if (!isAdmin) return { success: false, error: 'Only admins can edit products.' };
    const branchId = getActiveBranchId();
    const prevMenu = menuRef.current;
    const targetIdx = prevMenu.findIndex((item) => item.id === itemId);
    if (targetIdx === -1) {
      return { success: false, error: 'Product not found in the active branch.' };
    }

    const existing = prevMenu[targetIdx];
    const nextName = updates.name !== undefined ? updates.name.trim() : existing.name;
    if (!nextName) return { success: false, error: 'Product name is required.' };

    const nextPrice = updates.price !== undefined ? Number(updates.price) : existing.price;
    if (!Number.isFinite(nextPrice) || nextPrice < 0) {
      return { success: false, error: 'Selling price must be 0 or higher.' };
    }

    const nextPurchase =
      updates.purchasePrice !== undefined ? Number(updates.purchasePrice) : (existing.purchasePrice ?? 0);
    if (!Number.isFinite(nextPurchase) || nextPurchase < 0) {
      return { success: false, error: 'Purchase price must be 0 or higher.' };
    }

    const nextMinStock =
      updates.minStockThreshold !== undefined
        ? Math.round(Number(updates.minStockThreshold))
        : (existing.minStockThreshold ?? 5);
    if (!Number.isFinite(nextMinStock) || nextMinStock < 0) {
      return { success: false, error: 'Minimum stock alert must be 0 or higher.' };
    }

    const nextImg =
      updates.imageUrl !== undefined ? updates.imageUrl.trim() || undefined : existing.imageUrl;
    if (nextImg && !/^https?:\/\//i.test(nextImg)) {
      return { success: false, error: 'Product image URL must start with http:// or https://.' };
    }

    const nextSku =
      updates.sku !== undefined ? updates.sku.trim() || undefined : existing.sku;
    if (nextSku) {
      const dup = prevMenu.find(
        (m) => m.id !== itemId && m.sku && m.sku.trim().toLowerCase() === nextSku.toLowerCase()
      );
      if (dup) {
        return {
          success: false,
          error: `SKU "${nextSku}" is already used by "${dup.name}" in this branch.`,
        };
      }
    }

    const updatedItem: MenuItem = {
      ...existing,
      ...updates,
      id: existing.id,
      name: nextName,
      sku: nextSku,
      price: nextPrice,
      purchasePrice: nextPurchase,
      minStockThreshold: nextMinStock,
      imageUrl: nextImg,
      unit: (updates.unit !== undefined ? updates.unit.trim() : existing.unit) || 'pcs',
      stockQuantity: existing.stockQuantity,
    };

    const next = prevMenu.map((item, idx) => (idx === targetIdx ? updatedItem : item));
    const syncRes = await dbService.syncMenuForBranchWithStatus(branchId, next);
    if (!syncRes.success) {
      return {
        success: false,
        error: syncRes.error || 'Backend failed to save product changes.',
      };
    }

    menuRef.current = next;
    setMenu(next);
    saveToStorage('menu', next);
    appendAuditLog({
      action: 'product_edited',
      actorId: currentUser?.id,
      actorName: currentUser?.name,
      actorRole: currentUser?.role,
      branchId,
      targetType: 'product',
      targetId: updatedItem.id,
      summary: `Edited product ${updatedItem.name}${updatedItem.sku ? ` (${updatedItem.sku})` : ''} — ₹${updatedItem.price}`,
    });
    return { success: true };
  };

  const archiveMenuItem = (itemId: string): { success: boolean; error?: string } => {
    if (!isAdmin) return { success: false, error: 'Only the owner can archive products.' };
    const idx = menuRef.current.findIndex((m) => m.id === itemId);
    if (idx === -1) return { success: false, error: 'Product not found.' };
    const next = [...menuRef.current];
    next[idx] = {
      ...next[idx],
      isArchived: true,
      isAvailable: false,
      archivedAt: new Date().toISOString(),
    };
    menuRef.current = next;
    setMenu(next);
    saveToStorage('menu', next);
    dbService.syncMenu(next);
    appendAuditLog({
      action: 'product_archived',
      actorId: currentUser?.id,
      actorName: currentUser?.name,
      actorRole: currentUser?.role,
      branchId: getActiveBranchId(),
      targetType: 'product',
      targetId: next[idx].id,
      summary: `Archived product ${next[idx].name}`,
    });
    return { success: true };
  };

  const restoreMenuItem = (itemId: string) => {
    if (!isAdmin) return;
    const idx = menuRef.current.findIndex((m) => m.id === itemId);
    if (idx === -1) return;
    const next = [...menuRef.current];
    const target = next[idx];
    next[idx] = {
      ...target,
      isArchived: false,
      archivedAt: undefined,
      isAvailable: (target.stockQuantity ?? 0) > 0,
    };
    menuRef.current = next;
    setMenu(next);
    saveToStorage('menu', next);
    dbService.syncMenu(next);
    appendAuditLog({
      action: 'product_restored',
      actorId: currentUser?.id,
      actorName: currentUser?.name,
      actorRole: currentUser?.role,
      branchId: getActiveBranchId(),
      targetType: 'product',
      targetId: target.id,
      summary: `Restored product ${target.name}`,
    });
  };

  const deleteMenuItem = (itemId: string): { success: boolean; error?: string } => {
    if (!isAdmin) return { success: false, error: 'Only the owner can remove products.' };
    const hasHistory =
      inventoryTxnsRef.current.some((t) => t.menuItemId === itemId) ||
      ordersRef.current.some((o) => o.items.some((i) => i.menuItemId === itemId));
    if (hasHistory) {
      return {
        success: false,
        error: 'This product has historical sales or stock records. Archive it instead to preserve audit history.',
      };
    }
    setMenu((prev) => {
      const next = prev.filter((item) => item.id !== itemId);
      menuRef.current = next;
      saveToStorage('menu', next);
      dbService.syncMenu(next);
      return next;
    });
    return { success: true };
  };

  // --- SUPPLIER MANAGEMENT ---
  const validateSupplierFields = (
    input: {
      name?: string;
      phone?: string;
      email?: string;
      gstin?: string;
    },
    excludeId?: string
  ): {
    ok: boolean;
    normalizedPhone?: string;
    normalizedEmail?: string;
    normalizedGstin?: string;
    error?: string;
  } => {
    if (input.name !== undefined && !input.name.trim()) {
      return { ok: false, error: 'Supplier name is required.' };
    }

    let normalizedPhone: string | undefined;
    if (input.phone !== undefined) {
      const compactPhone = input.phone.replace(/[\s-]/g, '');
      const phoneMatch = compactPhone.match(/^(?:\+91|91|0)?([6-9]\d{9})$/);
      if (!phoneMatch) {
        return {
          ok: false,
          error: 'Enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.',
        };
      }
      normalizedPhone = phoneMatch[1];

      const duplicate = suppliersRef.current.find(
        (s) =>
          s.id !== excludeId &&
          s.phone.replace(/[\s-]/g, '').replace(/^(?:\+91|91|0)/, '') === normalizedPhone
      );
      if (duplicate) {
        return {
          ok: false,
          error: `A supplier with mobile number ${normalizedPhone} already exists (${duplicate.name}).`,
        };
      }
    }

    let normalizedEmail: string | undefined;
    if (input.email && input.email.trim()) {
      const cleanEmail = input.email.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
        return { ok: false, error: 'Enter a valid email address or leave it blank.' };
      }
      normalizedEmail = cleanEmail;
    }

    let normalizedGstin: string | undefined;
    if (input.gstin && input.gstin.trim()) {
      const cleanGstin = input.gstin.trim().toUpperCase().replace(/\s+/g, '');
      if (!/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/.test(cleanGstin)) {
        return {
          ok: false,
          error: 'Enter a valid 15-character GSTIN (e.g. 27AAPFU0939F1ZV) or leave it blank.',
        };
      }
      normalizedGstin = cleanGstin;
    }

    return { ok: true, normalizedPhone, normalizedEmail, normalizedGstin };
  };

  const addSupplier = (
    input: Omit<Supplier, 'id' | 'createdAt' | 'updatedAt'>
  ): { success: boolean; supplier?: Supplier; error?: string } => {
    if (!isAdmin) return { success: false, error: 'Only the owner can add suppliers.' };
    const check = validateSupplierFields({
      name: input.name,
      phone: input.phone,
      email: input.email,
      gstin: input.gstin,
    });
    if (!check.ok || !check.normalizedPhone) {
      return { success: false, error: check.error || 'Invalid supplier details.' };
    }
    const created: Supplier = {
      id: generateEntityId('sup'),
      name: input.name.trim(),
      contactPerson: input.contactPerson?.trim() || undefined,
      phone: check.normalizedPhone,
      email: check.normalizedEmail,
      gstin: check.normalizedGstin,
      businessName: input.businessName?.trim() || undefined,
      address: input.address?.trim() || undefined,
      notes: input.notes?.trim() || undefined,
      createdAt: new Date().toISOString(),
    };
    const next = [created, ...suppliersRef.current];
    suppliersRef.current = next;
    setSuppliers(next);
    saveToStorage('suppliers', next);
    dbService.syncSuppliers(next, getActiveBranchId());
    appendAuditLog({
      action: 'supplier_created',
      actorId: currentUser?.id,
      actorName: currentUser?.name,
      actorRole: currentUser?.role,
      branchId: getActiveBranchId(),
      targetType: 'supplier',
      targetId: created.id,
      summary: `Added supplier ${created.name} (${created.phone})`,
    });
    return { success: true, supplier: created };
  };

  const updateSupplier = (
    supplierId: string,
    updates: Partial<Omit<Supplier, 'id' | 'createdAt'>>
  ): { success: boolean; error?: string } => {
    if (!isAdmin) return { success: false, error: 'Only the owner can edit suppliers.' };
    const idx = suppliersRef.current.findIndex((s) => s.id === supplierId);
    if (idx === -1) return { success: false, error: 'Supplier not found.' };

    const check = validateSupplierFields(
      {
        name: updates.name !== undefined ? updates.name : suppliersRef.current[idx].name,
        phone: updates.phone !== undefined ? updates.phone : suppliersRef.current[idx].phone,
        email: updates.email !== undefined ? updates.email : suppliersRef.current[idx].email,
        gstin: updates.gstin !== undefined ? updates.gstin : suppliersRef.current[idx].gstin,
      },
      supplierId
    );
    if (!check.ok) {
      return { success: false, error: check.error || 'Invalid supplier details.' };
    }

    const next = [...suppliersRef.current];
    next[idx] = {
      ...next[idx],
      ...updates,
      name: updates.name !== undefined ? updates.name.trim() : next[idx].name,
      phone: check.normalizedPhone ?? next[idx].phone,
      email: updates.email !== undefined ? check.normalizedEmail : next[idx].email,
      gstin: updates.gstin !== undefined ? check.normalizedGstin : next[idx].gstin,
      updatedAt: new Date().toISOString(),
    };
    suppliersRef.current = next;
    setSuppliers(next);
    saveToStorage('suppliers', next);
    dbService.syncSuppliers(next, getActiveBranchId());
    appendAuditLog({
      action: 'supplier_edited',
      actorId: currentUser?.id,
      actorName: currentUser?.name,
      actorRole: currentUser?.role,
      branchId: getActiveBranchId(),
      targetType: 'supplier',
      targetId: next[idx].id,
      summary: `Edited supplier ${next[idx].name} (${next[idx].phone})`,
    });
    return { success: true };
  };

  const deleteSupplier = (supplierId: string): { success: boolean; error?: string } => {
    if (!isAdmin) return { success: false, error: 'Only the owner can delete suppliers.' };
    const linked = menuRef.current.some((m) => m.supplierId === supplierId);
    if (linked) {
      return { success: false, error: 'Reassign products linked to this supplier before deleting.' };
    }
    const removed = suppliersRef.current.find((s) => s.id === supplierId);
    const next = suppliersRef.current.filter((s) => s.id !== supplierId);
    suppliersRef.current = next;
    setSuppliers(next);
    saveToStorage('suppliers', next);
    dbService.syncSuppliers(next, getActiveBranchId());
    if (removed) {
      appendAuditLog({
        action: 'supplier_deleted',
        actorId: currentUser?.id,
        actorName: currentUser?.name,
        actorRole: currentUser?.role,
        branchId: getActiveBranchId(),
        targetType: 'supplier',
        targetId: removed.id,
        summary: `Deleted supplier ${removed.name}`,
      });
    }
    return { success: true };
  };

  // --- MULTI-BRANCH INVENTORY & ATOMIC TRANSFERS ---
  const getBranchMenuSnapshot = (branchId: BranchId): MenuItem[] => {
    if (branchId === getActiveBranchId()) return menuRef.current;
    const loaded = loadFromBranchStorage<MenuItem[]>(branchId, 'menu', INITIAL_MENU_ITEMS);
    const hydrated = hydrateMenuDefaults(loaded);
    const existingIds = new Set(hydrated.map((m) => m.id));
    const missing = INITIAL_MENU_ITEMS.filter((item) => !existingIds.has(item.id));
    return missing.length > 0 ? [...hydrated, ...missing] : hydrated;
  };

  const transferStockBetweenBranches = (
    input: TransferStockInput
  ): { success: boolean; transfer?: BranchStockTransfer; error?: string } => {
    if (!isSuperAdmin) {
      return { success: false, error: 'Only the Super Admin (Main Owner) can transfer stock between branches.' };
    }
    if (input.fromBranchId === input.toBranchId) {
      return { success: false, error: 'Source and destination branches must be different.' };
    }
    const qty = Math.round(Number(input.quantity) || 0);
    if (qty <= 0) {
      return { success: false, error: 'Transfer quantity must be greater than 0.' };
    }
    const trfKey = `${input.fromBranchId}_${input.toBranchId}_${input.menuItemId}_${qty}`;
    if (inFlightTransferKeysRef.current.has(trfKey)) {
      return { success: false, error: 'An identical transfer is already in progress. Please wait.' };
    }
    inFlightTransferKeysRef.current.add(trfKey);
    try {

    const fromMenu = [...getBranchMenuSnapshot(input.fromBranchId)];
    const toMenu = [...getBranchMenuSnapshot(input.toBranchId)];
    const srcIdx = fromMenu.findIndex((m) => m.id === input.menuItemId);
    if (srcIdx === -1) {
      return { success: false, error: 'Product not found in source branch.' };
    }

    const srcItem = fromMenu[srcIdx];
    const srcBefore = Number(srcItem.stockQuantity ?? 0);
    if (qty > srcBefore) {
      return {
        success: false,
        error: `Insufficient stock in source branch. Available: ${srcBefore} ${srcItem.unit || 'pcs'}.`,
      };
    }

    const srcAfter = srcBefore - qty;
    fromMenu[srcIdx] = {
      ...srcItem,
      stockQuantity: srcAfter,
      isAvailable: srcAfter > 0 && !srcItem.isArchived,
    };

    // Match destination by ID or name+SKU so we never duplicate an existing catalog item
    const dstIdx = toMenu.findIndex(
      (m) => m.id === srcItem.id || m.name.toLowerCase().trim() === srcItem.name.toLowerCase().trim()
    );
    let dstBefore = 0;
    let dstAfter = qty;
    if (dstIdx > -1) {
      dstBefore = Number(toMenu[dstIdx].stockQuantity ?? 0);
      dstAfter = dstBefore + qty;
      toMenu[dstIdx] = {
        ...toMenu[dstIdx],
        stockQuantity: dstAfter,
        isAvailable: dstAfter > 0 && !toMenu[dstIdx].isArchived,
      };
    } else {
      toMenu.unshift({
        ...srcItem,
        stockQuantity: qty,
        isAvailable: qty > 0,
        isArchived: false,
        archivedAt: undefined,
      });
    }

    const transferRef = `TRF-${generateEntityId('').slice(0, 6).toUpperCase()}`;
    const nowIso = new Date().toISOString();
    const actor = currentUser?.name || 'Owner';
    const fromName = BRANCHES.find((b) => b.id === input.fromBranchId)?.shortName || input.fromBranchId;
    const toName = BRANCHES.find((b) => b.id === input.toBranchId)?.shortName || input.toBranchId;

    const outTxn: InventoryTransaction = {
      id: generateEntityId('inv'),
      menuItemId: srcItem.id,
      itemName: srcItem.name,
      category: srcItem.category,
      type: 'transfer_out',
      quantityDelta: -qty,
      quantityBefore: srcBefore,
      quantityAfter: srcAfter,
      unitCost: srcItem.purchasePrice,
      reason: `Transferred to ${toName}`,
      referenceNumber: transferRef,
      branchId: input.fromBranchId,
      targetBranchId: input.toBranchId,
      notes: input.notes?.trim() || undefined,
      performedBy: actor,
      timestamp: nowIso,
    };

    const inTxn: InventoryTransaction = {
      id: generateEntityId('inv'),
      menuItemId: dstIdx > -1 ? toMenu[dstIdx].id : srcItem.id,
      itemName: srcItem.name,
      category: srcItem.category,
      type: 'transfer_in',
      quantityDelta: qty,
      quantityBefore: dstBefore,
      quantityAfter: dstAfter,
      unitCost: srcItem.purchasePrice,
      reason: `Received from ${fromName}`,
      referenceNumber: transferRef,
      branchId: input.toBranchId,
      targetBranchId: input.fromBranchId,
      notes: input.notes?.trim() || undefined,
      performedBy: actor,
      timestamp: nowIso,
    };

    const transfer: BranchStockTransfer = {
      id: generateEntityId('trf'),
      transferRef,
      menuItemId: srcItem.id,
      itemName: srcItem.name,
      sku: srcItem.sku,
      category: srcItem.category,
      unit: srcItem.unit || 'pcs',
      quantity: qty,
      unitCost: srcItem.purchasePrice || 0,
      fromBranchId: input.fromBranchId,
      toBranchId: input.toBranchId,
      status: 'completed',
      notes: input.notes?.trim() || undefined,
      performedBy: actor,
      createdAt: nowIso,
    };

    // Persist source & destination atomically (localStorage + cloud helpers)
    const activeBranch = getActiveBranchId();
    const fromTxnsPrev =
      input.fromBranchId === activeBranch
        ? inventoryTxnsRef.current
        : loadFromBranchStorage<InventoryTransaction[]>(input.fromBranchId, 'inventory_txns', []);
    const toTxnsPrev =
      input.toBranchId === activeBranch
        ? inventoryTxnsRef.current
        : loadFromBranchStorage<InventoryTransaction[]>(input.toBranchId, 'inventory_txns', []);

    const fromTxnsNext = [outTxn, ...fromTxnsPrev].slice(0, 500);
    const toTxnsNext = [inTxn, ...toTxnsPrev].slice(0, 500);

    saveToBranchStorage(input.fromBranchId, 'menu', fromMenu);
    saveToBranchStorage(input.toBranchId, 'menu', toMenu);
    saveToBranchStorage(input.fromBranchId, 'inventory_txns', fromTxnsNext);
    saveToBranchStorage(input.toBranchId, 'inventory_txns', toTxnsNext);

    if (input.fromBranchId === activeBranch) {
      menuRef.current = fromMenu;
      setMenu(fromMenu);
      inventoryTxnsRef.current = fromTxnsNext;
      setInventoryTransactions(fromTxnsNext);
    } else if (input.toBranchId === activeBranch) {
      menuRef.current = toMenu;
      setMenu(toMenu);
      inventoryTxnsRef.current = toTxnsNext;
      setInventoryTransactions(toTxnsNext);
    }

    const nextTransfers = [transfer, ...stockTransfersRef.current].slice(0, 500);
    stockTransfersRef.current = nextTransfers;
    setStockTransfers(nextTransfers);
    saveToStorage('stock_transfers', nextTransfers);

    dbService.syncMenuForBranch(input.fromBranchId, fromMenu);
    dbService.syncMenuForBranch(input.toBranchId, toMenu);
    dbService.syncInventoryTxnsForBranch(input.fromBranchId, fromTxnsNext);
    dbService.syncInventoryTxnsForBranch(input.toBranchId, toTxnsNext);
    dbService.syncStockTransfers(nextTransfers);

    appendAuditLog({
      action: 'stock_transfer',
      actorId: currentUser?.id,
      actorName: currentUser?.name,
      actorRole: currentUser?.role,
      branchId: 'all',
      targetType: 'stock_transfer',
      targetId: transfer.id,
      summary: `Transferred ${qty} ${transfer.unit} ${transfer.itemName}: ${fromName} → ${toName} (${transferRef})`,
    });

    return { success: true, transfer };
    } finally {
      setTimeout(() => inFlightTransferKeysRef.current.delete(trfKey), 1500);
    }
  };

  const resetMenuToDefault = () => {
    menuRef.current = INITIAL_MENU_ITEMS;
    setMenu(INITIAL_MENU_ITEMS);
    saveToStorage('menu', INITIAL_MENU_ITEMS);
    dbService.syncMenu(INITIAL_MENU_ITEMS);
  };

  const updateOrderStatus = (orderId: string, status: KitchenStatus) => {
    setOrders((prev) =>
      prev.map((order) => {
        if (order.id === orderId) {
          if (status === 'cancelled' && order.status !== 'cancelled' && order.stockDeducted) {
            applyStockDelta(
              order.items.map((i) => ({ menuItemId: i.menuItemId, name: i.name, delta: i.quantity })),
              'adjustment',
              { orderId: order.id, reason: `Order ${order.orderNumber} cancelled` }
            );
          }
          const updated: CafeOrder = {
            ...order,
            status,
            stockDeducted: status === 'cancelled' ? false : order.stockDeducted,
            servedAt: status === 'served' && !order.servedAt ? new Date().toISOString() : order.servedAt,
          };
          dbService.syncOrder(updated);
          return updated;
        }
        return order;
      })
    );
  };

  const markOrdersBilled = (orderIds: string[], billId?: string) => {
    if (!orderIds || orderIds.length === 0) return;
    const idSet = new Set(orderIds);
    setOrders((prev) => {
      const next = prev.map((order) => {
        if (idSet.has(order.id)) {
          // Only deduct if this order wasn't already deducted when placed
          if (!order.stockDeducted) {
            deductStockForItems(order.items, {
              orderId: order.id,
              billId,
              reason: `Billed Order ${order.orderNumber}`,
            });
          }
          const updated: CafeOrder = {
            ...order,
            status: 'served',
            isBilled: true,
            stockDeducted: true,
            billId: billId || order.billId,
            servedAt: order.servedAt || new Date().toISOString(),
          };
          dbService.syncOrder(updated);
          return updated;
        }
        return order;
      });
      saveToStorage('orders', next);
      return next;
    });
  };

  const deleteOrder = async (orderId: string) => {
    const target = ordersRef.current.find((o) => o.id === orderId);
    if (target && target.stockDeducted && !target.isDeleted && target.status !== 'cancelled') {
      applyStockDelta(
        target.items.map((i) => ({ menuItemId: i.menuItemId, name: i.name, delta: i.quantity })),
        'adjustment',
        { orderId: target.id, reason: `Order ${target.orderNumber} deleted` }
      );
    }
    setOrders((prev) => {
      const next = prev.filter((o) => o.id !== orderId);
      saveToStorage('orders', next);
      return next;
    });
    await dbService.deleteOrderRemote(orderId);
  };

  const softDeleteOrder = async (
    orderId: string,
    reason: string,
    _adminPin: string,
    staffName: string
  ): Promise<{ success: boolean; error?: string }> => {
    const target = ordersRef.current.find((o) => o.id === orderId);
    if (!target) return { success: false, error: 'Order not found' };

    if (target.stockDeducted && !target.isDeleted && target.status !== 'cancelled') {
      applyStockDelta(
        target.items.map((i) => ({ menuItemId: i.menuItemId, name: i.name, delta: i.quantity })),
        'adjustment',
        { orderId: target.id, reason: `Order ${target.orderNumber} voided: ${reason}` }
      );
    }

    const updated: CafeOrder = {
      ...target,
      isDeleted: true,
      stockDeducted: false,
      deletedAt: new Date().toISOString(),
      deletedBy: staffName,
      deleteReason: reason,
    };

    setOrders((prev) => {
      const next = prev.map((o) => (o.id === orderId ? updated : o));
      saveToStorage('orders', next);
      return next;
    });

    await dbService.syncOrder(updated);
    return { success: true };
  };

  const addItemToTableOrder = (
    tableId: string,
    item: { menuItemId?: string; name: string; price: number; quantity: number; notes?: string }
  ): CafeOrder => {
    const tableName = tables.find((t) => t.id === tableId)?.name || 'Active Table';

    const existingOrderIndex = ordersRef.current.findIndex(
      (o) => o.tableId === tableId && !o.isBilled && !o.isDeleted && o.status !== 'cancelled'
    );

    let updatedOrder: CafeOrder;

    if (existingOrderIndex > -1) {
      const existing = ordersRef.current[existingOrderIndex];
      const existingItemIndex = existing.items.findIndex(
        (i) => i.name.toLowerCase() === item.name.toLowerCase()
      );

      const nextItems = [...existing.items];
      if (existingItemIndex > -1) {
        nextItems[existingItemIndex] = {
          ...nextItems[existingItemIndex],
          quantity: nextItems[existingItemIndex].quantity + item.quantity,
        };
      } else {
        nextItems.push({
          menuItemId: item.menuItemId || generateEntityId('custom'),
          name: item.name,
          price: item.price,
          quantity: item.quantity,
          notes: item.notes,
        });
      }

      const nextSubtotal = nextItems.reduce((sum, i) => sum + i.price * i.quantity, 0);
      updatedOrder = {
        ...existing,
        items: nextItems,
        subtotal: nextSubtotal,
        stockDeducted: true,
      };

      deductStockForItems(
        [{ menuItemId: item.menuItemId, name: item.name, quantity: item.quantity }],
        { orderId: existing.id, reason: `Added to ${tableName} tab` }
      );

      setOrders((prev) => {
        const next = prev.map((o) => (o.id === existing.id ? updatedOrder : o));
        saveToStorage('orders', next);
        return next;
      });
    } else {
      const orderNumber = `ORD-${generateEntityId('').slice(0, 6).toUpperCase()}`;
      updatedOrder = {
        id: generateEntityId('ord'),
        orderNumber,
        destination: 'table',
        tableId,
        tableName,
        customerName: `Guest @ ${tableName}`,
        items: [
          {
            menuItemId: item.menuItemId || generateEntityId('custom'),
            name: item.name,
            price: item.price,
            quantity: item.quantity,
            notes: item.notes,
          },
        ],
        subtotal: item.price * item.quantity,
        status: 'pending',
        isBilled: false,
        stockDeducted: true,
        createdAt: new Date().toISOString(),
      };

      deductStockForItems(updatedOrder.items, {
        orderId: updatedOrder.id,
        reason: `Order ${orderNumber} (${tableName})`,
      });

      setOrders((prev) => {
        const next = [updatedOrder, ...prev];
        saveToStorage('orders', next);
        return next;
      });

      linkCafeOrderToTable(tableId, updatedOrder.id);
    }

    dbService.syncOrder(updatedOrder);
    return updatedOrder;
  };

  const updateTableOrderItemQty = (orderId: string, itemIndex: number, delta: number) => {
    const order = ordersRef.current.find((o) => o.id === orderId);
    if (!order || !order.items[itemIndex] || delta === 0) return;

    const targetItem = order.items[itemIndex];
    const newQty = targetItem.quantity + delta;
    if (delta > 0 && order.stockDeducted) {
      const liveItem = menuRef.current.find(
        (m) => m.id === targetItem.menuItemId || m.name.toLowerCase().trim() === targetItem.name.toLowerCase().trim()
      );
      if (liveItem && liveItem.trackStock !== false && (liveItem.stockQuantity ?? 0) < delta) {
        return;
      }
    }
    const actualDelta = newQty <= 0 ? -targetItem.quantity : delta;

    if (order.stockDeducted) {
      applyStockDelta(
        [{ menuItemId: targetItem.menuItemId, name: targetItem.name, delta: -actualDelta }],
        actualDelta > 0 ? 'sale' : 'adjustment',
        { orderId: order.id, reason: `Updated ${order.orderNumber} item qty` }
      );
    }

    setOrders((prev) => {
      const orderIdx = prev.findIndex((o) => o.id === orderId);
      if (orderIdx === -1) return prev;
      const current = prev[orderIdx];
      const nextItems = [...current.items];

      if (newQty <= 0) {
        nextItems.splice(itemIndex, 1);
      } else {
        nextItems[itemIndex] = { ...nextItems[itemIndex], quantity: newQty };
      }

      const nextSubtotal = nextItems.reduce((sum, i) => sum + i.price * i.quantity, 0);
      const updatedOrder: CafeOrder = {
        ...current,
        items: nextItems,
        subtotal: nextSubtotal,
        status: nextItems.length === 0 ? 'cancelled' : current.status,
      };

      const nextOrders = [...prev];
      nextOrders[orderIdx] = updatedOrder;
      saveToStorage('orders', nextOrders);
      dbService.syncOrder(updatedOrder);
      return nextOrders;
    });
  };

  const removeTableOrderItem = (orderId: string, itemIndex: number) => {
    const order = ordersRef.current.find((o) => o.id === orderId);
    if (!order || !order.items[itemIndex]) return;

    const removed = order.items[itemIndex];
    if (order.stockDeducted) {
      applyStockDelta(
        [{ menuItemId: removed.menuItemId, name: removed.name, delta: removed.quantity }],
        'adjustment',
        { orderId: order.id, reason: `Removed ${removed.name} from ${order.orderNumber}` }
      );
    }

    setOrders((prev) => {
      const orderIdx = prev.findIndex((o) => o.id === orderId);
      if (orderIdx === -1) return prev;
      const current = prev[orderIdx];
      const nextItems = current.items.filter((_, idx) => idx !== itemIndex);
      const nextSubtotal = nextItems.reduce((sum, i) => sum + i.price * i.quantity, 0);
      const updatedOrder: CafeOrder = {
        ...current,
        items: nextItems,
        subtotal: nextSubtotal,
        status: nextItems.length === 0 ? 'cancelled' : current.status,
      };

      const nextOrders = [...prev];
      nextOrders[orderIdx] = updatedOrder;
      saveToStorage('orders', nextOrders);
      dbService.syncOrder(updatedOrder);
      return nextOrders;
    });
  };

  const activeKitchenOrders = orders.filter(
    (o) => !o.isDeleted && (o.status === 'pending' || o.status === 'cooking' || o.status === 'ready')
  );

  return (
    <CafeContext.Provider
      value={{
        menu,
        orders,
        inventoryTransactions,
        suppliers,
        stockTransfers,
        lowStockItems,
        cart,
        cartDestination,
        selectedTableId,
        cartCustomerName,
        cartCustomerPhone,
        addToCart,
        removeFromCart,
        updateCartQuantity,
        clearCart,
        setCartDestination,
        setSelectedTableId,
        setCartCustomerName,
        setCartCustomerPhone,
        submitCartOrder,
        toggleItemAvailability,
        addMenuItem,
        updateMenuItem,
        archiveMenuItem,
        restoreMenuItem,
        deleteMenuItem,
        resetMenuToDefault,
        stockIn,
        stockOut,
        adjustStock,
        deductStockForItems,
        addSupplier,
        updateSupplier,
        deleteSupplier,
        getBranchMenuSnapshot,
        transferStockBetweenBranches,
        updateOrderStatus,
        markOrdersBilled,
        deleteOrder,
        softDeleteOrder,
        addItemToTableOrder,
        updateTableOrderItemQty,
        removeTableOrderItem,
        activeKitchenOrders,
        isLoading,
        isSyncing,
      }}
    >
      {children}
    </CafeContext.Provider>
  );
};

export const useCafe = (): CafeContextType => {
  const context = useContext(CafeContext);
  if (!context) {
    throw new Error('useCafe must be used within a CafeProvider');
  }
  return context;
};
