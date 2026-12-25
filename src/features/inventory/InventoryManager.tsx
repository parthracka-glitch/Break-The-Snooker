import React, { useState, useMemo } from 'react';
import { useCafe } from '../../context/CafeContext';
import { useAuth } from '../../context/AuthContext';
import {
  CafeCategory,
  MenuItem,
  InventoryTransactionType,
  Supplier,
} from '../../types/cafe.types';
import { BranchId } from '../../types/branch.types';
import { BRANCHES } from '../../config/branches';
import { getActiveBranchId } from '../../utils/storage';
import { formatINR, formatDateTime, getLocalDateString } from '../../utils/formatters';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { SearchInput } from '../../components/ui/SearchInput';
import { useToast } from '../../context/ToastContext';
import {
  Package,
  Plus,
  Minus,
  Edit2,
  AlertTriangle,
  History,
  Truck,
  ArrowLeftRight,
  Archive,
  RotateCcw,
  Trash2,
  KeyRound,
  AlertCircle,
} from 'lucide-react';

const CATEGORIES: { id: CafeCategory; label: string }[] = [
  { id: 'beverages', label: 'Beverages' },
  { id: 'coffee', label: 'Coffee' },
  { id: 'shakes', label: 'Shakes' },
  { id: 'snacks', label: 'Snacks' },
  { id: 'sandwiches', label: 'Sandwiches' },
  { id: 'quick_bites', label: 'Quick Bites' },
  { id: 'desserts', label: 'Desserts' },
];

const STOCK_UNITS = ['pcs', 'can', 'bottle', 'packet', 'cup', 'plate', 'box', 'kg', 'litre'];

type StockStatusFilter = 'all' | 'in_stock' | 'low_stock' | 'out_of_stock' | 'archived';
type StockOutReason = 'damaged' | 'expired' | 'wastage' | 'internal_use' | 'adjustment';

const STOCK_OUT_OPTIONS: { id: StockOutReason; label: string; desc: string }[] = [
  { id: 'damaged', label: 'Damaged Goods', desc: 'Broken / spilled' },
  { id: 'expired', label: 'Expired', desc: 'Past expiry date' },
  { id: 'wastage', label: 'Wastage', desc: 'Prep / kitchen waste' },
  { id: 'internal_use', label: 'Internal Use', desc: 'Staff / tasting' },
  { id: 'adjustment', label: 'Exact Count', desc: 'Audit override (Admin)' },
];

function getSuggestedReorderQty(item: MenuItem): number {
  const qty = item.stockQuantity ?? 0;
  const min = item.minStockThreshold ?? 5;
  return Math.max(min * 2 - qty, min, 1);
}

function getTxnBadgeVariant(
  type: InventoryTransactionType,
  delta: number
): 'emerald' | 'amber' | 'rose' | 'blue' {
  if (type === 'addition' || type === 'transfer_in') return 'emerald';
  if (type === 'sale') return 'blue';
  if (type === 'damaged' || type === 'expired') return 'rose';
  if (type === 'transfer_out') return 'amber';
  return delta >= 0 ? 'emerald' : 'amber';
}

function formatTxnLabel(type: InventoryTransactionType): string {
  switch (type) {
    case 'addition':
      return 'Stock In';
    case 'transfer_in':
      return 'Transfer In';
    case 'transfer_out':
      return 'Transfer Out';
    case 'internal_use':
      return 'Internal Use';
    default:
      return type.charAt(0).toUpperCase() + type.slice(1);
  }
}

export const InventoryManager: React.FC = () => {
  const {
    menu,
    inventoryTransactions,
    suppliers,
    stockTransfers,
    lowStockItems,
    addMenuItem,
    updateMenuItem,
    archiveMenuItem,
    restoreMenuItem,
    stockIn,
    stockOut,
    addSupplier,
    updateSupplier,
    deleteSupplier,
    getBranchMenuSnapshot,
    transferStockBetweenBranches,
  } = useCafe();
  const { isAdmin, isSuperAdmin, verifyAdminPin } = useAuth();
  const { success, warning, error: toastError } = useToast();
  const activeBranchId = getActiveBranchId();

  const [activeSubTab, setActiveSubTab] = useState<'stock' | 'suppliers' | 'transfers' | 'history'>('stock');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<StockStatusFilter>('all');

  // Movement history filters
  const [histSearch, setHistSearch] = useState('');
  const [histType, setHistType] = useState<string>('all');
  const [histDate, setHistDate] = useState<string>('');

  // Multi-branch transfer view state
  const [branchView, setBranchView] = useState<'all' | BranchId>('all');
  const [transferModalOpen, setTransferModalOpen] = useState(false);
  const [trfFrom, setTrfFrom] = useState<BranchId>(activeBranchId);
  const [trfTo, setTrfTo] = useState<BranchId>(
    BRANCHES.find((b) => b.id !== activeBranchId)?.id || 'gangadham'
  );
  const [trfItemId, setTrfItemId] = useState<string>('');
  const [trfQty, setTrfQty] = useState<string>('1');
  const [trfNotes, setTrfNotes] = useState<string>('');
  const [trfError, setTrfError] = useState<string | null>(null);

  // Stock In Modal
  const [stockInTarget, setStockInTarget] = useState<MenuItem | null>(null);
  const [inQty, setInQty] = useState('10');
  const [inCost, setInCost] = useState('');
  const [inSupplierId, setInSupplierId] = useState('');
  const [inRef, setInRef] = useState('');
  const [inDate, setInDate] = useState(() => getLocalDateString());
  const [inNotes, setInNotes] = useState('');
  const [inError, setInError] = useState<string | null>(null);

  // Stock Out Modal
  const [stockOutTarget, setStockOutTarget] = useState<MenuItem | null>(null);
  const [outType, setOutType] = useState<StockOutReason>('damaged');
  const [outQty, setOutQty] = useState('1');
  const [outReason, setOutReason] = useState('');
  const [outNotes, setOutNotes] = useState('');
  const [outPin, setOutPin] = useState('');
  const [outError, setOutError] = useState<string | null>(null);

  // Product Create / Edit Modal
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<MenuItem | null>(null);
  const [pName, setPName] = useState('');
  const [pSku, setPSku] = useState('');
  const [pImageUrl, setPImageUrl] = useState('');
  const [pCategory, setPCategory] = useState<CafeCategory>('beverages');
  const [pPurchasePrice, setPPurchasePrice] = useState('');
  const [pSellingPrice, setPSellingPrice] = useState('');
  const [pStock, setPStock] = useState('20');
  const [pMinStock, setPMinStock] = useState('5');
  const [pUnit, setPUnit] = useState('pcs');
  const [pSupplierId, setPSupplierId] = useState('');
  const [pError, setPError] = useState<string | null>(null);
  const [isSavingProduct, setIsSavingProduct] = useState(false);

  // Supplier Modal
  const [supplierModalOpen, setSupplierModalOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null);
  const [sName, setSName] = useState('');
  const [sContact, setSContact] = useState('');
  const [sPhone, setSPhone] = useState('');
  const [sEmail, setSEmail] = useState('');
  const [sGstin, setSGstin] = useState('');
  const [sBusiness, setSBusiness] = useState('');
  const [sAddress, setSAddress] = useState('');
  const [sNotes, setSNotes] = useState('');
  const [sError, setSError] = useState<string | null>(null);

  // Derived KPI metrics from real state
  const activeProducts = useMemo(() => menu.filter((m) => !m.isArchived), [menu]);
  const outOfStockItems = useMemo(
    () => activeProducts.filter((m) => m.trackStock !== false && (m.stockQuantity ?? 0) <= 0),
    [activeProducts]
  );
  const lowOnlyItems = useMemo(
    () =>
      activeProducts.filter(
        (m) =>
          m.trackStock !== false &&
          (m.stockQuantity ?? 0) > 0 &&
          (m.stockQuantity ?? 0) <= (m.minStockThreshold ?? 5)
      ),
    [activeProducts]
  );
  const totalInventoryValue = useMemo(
    () =>
      activeProducts.reduce(
        (sum, item) => sum + (item.purchasePrice || 0) * Math.max(0, item.stockQuantity || 0),
        0
      ),
    [activeProducts]
  );
  const movementsToday = useMemo(() => {
    const today = getLocalDateString();
    return inventoryTransactions.filter((t) => getLocalDateString(t.timestamp) === today).length;
  }, [inventoryTransactions]);

  const filteredProducts = useMemo(() => {
    const q = search.toLowerCase().trim();
    return menu.filter((item) => {
      if (statusFilter === 'archived') {
        if (!item.isArchived) return false;
      } else {
        if (item.isArchived) return false;
        const qty = item.stockQuantity ?? 0;
        const min = item.minStockThreshold ?? 5;
        if (statusFilter === 'in_stock' && qty <= min) return false;
        if (statusFilter === 'low_stock' && !(qty > 0 && qty <= min)) return false;
        if (statusFilter === 'out_of_stock' && qty > 0) return false;
      }

      const catOk = categoryFilter === 'all' || item.category === categoryFilter;
      const searchOk =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        (item.sku && item.sku.toLowerCase().includes(q)) ||
        (item.supplierName && item.supplierName.toLowerCase().includes(q));
      return catOk && searchOk;
    });
  }, [menu, search, categoryFilter, statusFilter]);

  const filteredHistory = useMemo(() => {
    const q = histSearch.toLowerCase().trim();
    return inventoryTransactions.filter((txn) => {
      if (histType !== 'all' && txn.type !== histType) return false;
      if (histDate && getLocalDateString(txn.timestamp) !== histDate) return false;
      if (!q) return true;
      return (
        txn.itemName.toLowerCase().includes(q) ||
        txn.reason.toLowerCase().includes(q) ||
        txn.performedBy.toLowerCase().includes(q) ||
        (txn.referenceNumber && txn.referenceNumber.toLowerCase().includes(q)) ||
        (txn.supplierName && txn.supplierName.toLowerCase().includes(q))
      );
    });
  }, [inventoryTransactions, histSearch, histType, histDate]);

  // Consolidated multi-branch matrix
  const consolidatedRows = useMemo(() => {
    const snapshots: Record<BranchId, MenuItem[]> = {
      katraj: getBranchMenuSnapshot('katraj'),
      gangadham: getBranchMenuSnapshot('gangadham'),
      camp: getBranchMenuSnapshot('camp'),
    };
    const rowMap = new Map<
      string,
      {
        id: string;
        name: string;
        category: CafeCategory;
        unit: string;
        katraj: number;
        gangadham: number;
        camp: number;
        total: number;
      }
    >();
    for (const bId of ['katraj', 'gangadham', 'camp'] as BranchId[]) {
      for (const item of snapshots[bId]) {
        if (item.isArchived) continue;
        const key = item.name.toLowerCase().trim();
        const existing = rowMap.get(key) || {
          id: item.id,
          name: item.name,
          category: item.category,
          unit: item.unit || 'pcs',
          katraj: 0,
          gangadham: 0,
          camp: 0,
          total: 0,
        };
        const q = Math.max(0, Number(item.stockQuantity ?? 0));
        existing[bId] = q;
        existing.total = existing.katraj + existing.gangadham + existing.camp;
        rowMap.set(key, existing);
      }
    }
    return {
      snapshots,
      rows: Array.from(rowMap.values()).sort((a, b) => a.name.localeCompare(b.name)),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [menu, stockTransfers]);

  // Modal openers & handlers
  const openStockIn = (item: MenuItem, suggestedQty?: number) => {
    setStockInTarget(item);
    setInQty(String(suggestedQty ?? 10));
    setInCost(String(item.purchasePrice ?? 0));
    setInSupplierId(item.supplierId || '');
    setInRef('');
    setInDate(getLocalDateString());
    setInNotes('');
    setInError(null);
  };

  const handleStockInSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!stockInTarget) return;
    setInError(null);
    const res = stockIn({
      menuItemId: stockInTarget.id,
      quantity: Number(inQty),
      purchasePrice: inCost !== '' ? Number(inCost) : undefined,
      supplierId: inSupplierId || undefined,
      referenceNumber: inRef.trim() || undefined,
      purchaseDate: inDate,
      notes: inNotes.trim() || undefined,
    });
    if (!res.success) {
      setInError(res.error || 'Could not record stock in.');
      return;
    }
    success(`Received ${Math.round(Number(inQty))} ${stockInTarget.unit || 'pcs'} of ${stockInTarget.name}.`, 'Stock In Recorded');
    setStockInTarget(null);
  };

  const openStockOut = (item: MenuItem) => {
    setStockOutTarget(item);
    setOutType('damaged');
    setOutQty('1');
    setOutReason('Damaged / broken package');
    setOutNotes('');
    setOutPin('');
    setOutError(null);
  };

  const outRequiresAdminPin =
    !isAdmin && (outType === 'adjustment' || (Number(outQty) > 5 && outType !== 'internal_use'));

  const handleStockOutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stockOutTarget) return;
    setOutError(null);
    let adminAuthorized = isAdmin;
    if (outRequiresAdminPin) {
      const ok = await verifyAdminPin(outPin.trim());
      if (!ok) {
        setOutError('Invalid Admin PIN. Access denied.');
        return;
      }
      adminAuthorized = true;
    }
    const res = stockOut({
      menuItemId: stockOutTarget.id,
      type: outType,
      quantity: Number(outQty),
      reason: outReason.trim() || formatTxnLabel(outType),
      notes: outNotes.trim() || undefined,
      adminPin: outPin.trim() || undefined,
      adminAuthorized,
    });
    if (!res.success) {
      setOutError(res.error || 'Could not remove stock.');
      return;
    }
    success(`Updated stock for ${stockOutTarget.name} (${formatTxnLabel(outType)}).`, 'Stock Out Recorded');
    setStockOutTarget(null);
  };

  const openAddProduct = () => {
    setEditingProduct(null);
    setPName('');
    setPSku('');
    setPImageUrl('');
    setPCategory('beverages');
    setPPurchasePrice('');
    setPSellingPrice('');
    setPStock('20');
    setPMinStock('5');
    setPUnit('pcs');
    setPSupplierId('');
    setPError(null);
    setIsSavingProduct(false);
    setProductModalOpen(true);
  };

  const openEditProduct = (item: MenuItem) => {
    setEditingProduct(item);
    setPName(item.name);
    setPSku(item.sku || '');
    setPImageUrl(item.imageUrl || '');
    setPCategory(item.category);
    setPPurchasePrice(String(item.purchasePrice ?? 0));
    setPSellingPrice(String(item.price));
    setPStock(String(item.stockQuantity ?? 0));
    setPMinStock(String(item.minStockThreshold ?? 5));
    setPUnit(item.unit || 'pcs');
    setPSupplierId(item.supplierId || '');
    setPError(null);
    setIsSavingProduct(false);
    setProductModalOpen(true);
  };

  const handleProductSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSavingProduct) return;
    setPError(null);

    const cleanName = pName.trim();
    const sell = Number(pSellingPrice);
    const buy = pPurchasePrice === '' ? 0 : Number(pPurchasePrice);
    const minStock = Number(pMinStock);
    const linkedSup = pSupplierId ? suppliers.find((s) => s.id === pSupplierId) : undefined;

    if (!cleanName) {
      setPError('Product name is required.');
      return;
    }
    if (!Number.isFinite(sell) || sell < 0 || pSellingPrice === '') {
      setPError('Enter a valid selling price (0 or higher).');
      return;
    }
    if (!Number.isFinite(buy) || buy < 0) {
      setPError('Purchase price must be 0 or higher.');
      return;
    }
    if (!Number.isFinite(minStock) || minStock < 0) {
      setPError('Minimum stock alert must be 0 or higher.');
      return;
    }
    if (pImageUrl.trim() && !/^https?:\/\//i.test(pImageUrl.trim())) {
      setPError('Image URL must start with http:// or https://.');
      return;
    }

    setIsSavingProduct(true);
    try {
      if (editingProduct) {
        const res = await updateMenuItem(editingProduct.id, {
          name: cleanName,
          sku: pSku.trim() || undefined,
          imageUrl: pImageUrl.trim() || undefined,
          category: pCategory,
          purchasePrice: buy,
          price: sell,
          minStockThreshold: Math.round(minStock),
          unit: pUnit.trim() || 'pcs',
          supplierId: pSupplierId || undefined,
          supplierName: linkedSup?.name || undefined,
        });
        if (!res.success) {
          const msg = res.error || 'Failed to save product changes.';
          setPError(msg);
          toastError(msg, 'Update Failed');
          return;
        }
        success(`${cleanName} updated successfully.`, 'Product Saved');
      } else {
        const initStock = Math.max(0, Math.round(Number(pStock) || 0));
        const res = await addMenuItem({
          name: cleanName,
          sku: pSku.trim() || undefined,
          imageUrl: pImageUrl.trim() || undefined,
          category: pCategory,
          purchasePrice: buy,
          price: sell,
          stockQuantity: initStock,
          minStockThreshold: Math.round(minStock),
          unit: pUnit.trim() || 'pcs',
          supplierId: pSupplierId || undefined,
          supplierName: linkedSup?.name || undefined,
          trackStock: true,
          isVegetarian: true,
          isAvailable: initStock > 0,
          prepTimeMinutes: 2,
        });
        if (!res.success) {
          const msg = res.error || 'Failed to create product.';
          setPError(msg);
          toastError(msg, 'Create Failed');
          return;
        }
        success(`${cleanName} added to inventory.`, 'Product Created');
      }
      setProductModalOpen(false);
    } finally {
      setIsSavingProduct(false);
    }
  };

  const handleArchiveToggle = (item: MenuItem) => {
    if (item.isArchived) {
      restoreMenuItem(item.id);
      success(`${item.name} restored to active catalog.`, 'Product Restored');
    } else {
      const res = archiveMenuItem(item.id);
      if (!res.success) {
        toastError(res.error || 'Could not archive product.', 'Permission Denied');
        return;
      }
      success(`${item.name} archived (history preserved).`, 'Product Archived');
    }
  };

  const openAddSupplier = () => {
    setEditingSupplier(null);
    setSName('');
    setSContact('');
    setSPhone('');
    setSEmail('');
    setSGstin('');
    setSBusiness('');
    setSAddress('');
    setSNotes('');
    setSError(null);
    setSupplierModalOpen(true);
  };

  const openEditSupplier = (sup: Supplier) => {
    setEditingSupplier(sup);
    setSName(sup.name);
    setSContact(sup.contactPerson || '');
    setSPhone(sup.phone);
    setSEmail(sup.email || '');
    setSGstin(sup.gstin || '');
    setSBusiness(sup.businessName || '');
    setSAddress(sup.address || '');
    setSNotes(sup.notes || '');
    setSError(null);
    setSupplierModalOpen(true);
  };

  const sanitizeSupplierPhone = (raw: string): string => {
    const trimmed = raw.trimStart();
    if (trimmed.startsWith('+')) {
      return `+${trimmed.slice(1).replace(/\D/g, '').slice(0, 12)}`;
    }
    const digits = trimmed.replace(/\D/g, '');
    if (digits.startsWith('91') && digits.length > 10) return digits.slice(0, 12);
    if (digits.startsWith('0')) return digits.slice(0, 11);
    return digits.slice(0, 10);
  };

  const handleSupplierSave = (e: React.FormEvent) => {
    e.preventDefault();
    setSError(null);
    if (editingSupplier) {
      const res = updateSupplier(editingSupplier.id, {
        name: sName.trim(),
        contactPerson: sContact.trim() || undefined,
        phone: sPhone.trim(),
        email: sEmail.trim() || undefined,
        gstin: sGstin.trim().toUpperCase() || undefined,
        businessName: sBusiness.trim() || undefined,
        address: sAddress.trim() || undefined,
        notes: sNotes.trim() || undefined,
      });
      if (!res.success) {
        setSError(res.error || 'Unable to update supplier.');
        return;
      }
      success(`Updated supplier ${sName.trim()}.`, 'Supplier Saved');
    } else {
      const res = addSupplier({
        name: sName.trim(),
        contactPerson: sContact.trim() || undefined,
        phone: sPhone.trim(),
        email: sEmail.trim() || undefined,
        gstin: sGstin.trim().toUpperCase() || undefined,
        businessName: sBusiness.trim() || undefined,
        address: sAddress.trim() || undefined,
        notes: sNotes.trim() || undefined,
      });
      if (!res.success) {
        setSError(res.error || 'Unable to add supplier.');
        return;
      }
      success(`Added supplier ${sName.trim()}.`, 'Supplier Created');
    }
    setSupplierModalOpen(false);
  };

  const handleDeleteSupplier = (sup: Supplier) => {
    const res = deleteSupplier(sup.id);
    if (!res.success) {
      warning(res.error || 'Cannot delete supplier.', 'Supplier Linked');
      return;
    }
    success(`Removed supplier ${sup.name}.`, 'Supplier Deleted');
  };

  const openTransferModal = () => {
    const src = activeBranchId;
    const dst = BRANCHES.find((b) => b.id !== src)?.id || 'gangadham';
    const srcItems = getBranchMenuSnapshot(src).filter((m) => !m.isArchived);
    setTrfFrom(src);
    setTrfTo(dst);
    setTrfItemId(srcItems[0]?.id || '');
    setTrfQty('1');
    setTrfNotes('');
    setTrfError(null);
    setTransferModalOpen(true);
  };

  const transferSourceItems = consolidatedRows.snapshots[trfFrom].filter((m) => !m.isArchived);
  const selectedTransferItem = transferSourceItems.find((m) => m.id === trfItemId) || null;

  const handleTransferSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setTrfError(null);
    const res = transferStockBetweenBranches({
      menuItemId: trfItemId,
      fromBranchId: trfFrom,
      toBranchId: trfTo,
      quantity: Number(trfQty),
      notes: trfNotes.trim() || undefined,
    });
    if (!res.success || !res.transfer) {
      setTrfError(res.error || 'Could not transfer stock.');
      return;
    }
    success(
      `Transferred ${res.transfer.quantity} ${res.transfer.unit} of ${res.transfer.itemName} (${res.transfer.transferRef}).`,
      'Branch Transfer Complete'
    );
    setTransferModalOpen(false);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-[20px] font-semibold text-[#10243A]">Cafe Stock &amp; Inventory</h2>
          <p className="text-[13px] text-[#567C8E]">
            Stock levels, receiving, write-offs, suppliers, movement history, and multi-branch transfers
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isSuperAdmin && activeSubTab === 'transfers' && (
            <Button variant="gold" onClick={openTransferModal} icon={<ArrowLeftRight className="w-4 h-4" />}>
              Transfer Stock
            </Button>
          )}
          {isAdmin && activeSubTab === 'suppliers' && (
            <Button variant="gold" onClick={openAddSupplier} icon={<Plus className="w-4 h-4" />}>
              Add Supplier
            </Button>
          )}
          {isAdmin && activeSubTab === 'stock' && (
            <Button variant="gold" onClick={openAddProduct} icon={<Plus className="w-4 h-4" />}>
              Add Product
            </Button>
          )}
        </div>
      </div>

      {/* 5 KPI Cards (Real Data Only) */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="bg-[#FFFFFF] border border-[#E2F0F9] rounded-[14px] p-4">
          <div className="text-[12px] text-[#567C8E]">Total Products</div>
          <div className="text-xl font-bold text-[#10243A] mt-1 tabular-nums">{activeProducts.length}</div>
        </div>
        <button
          type="button"
          onClick={() => {
            setActiveSubTab('stock');
            setStatusFilter('low_stock');
          }}
          className="text-left bg-[#FFFFFF] border border-[#E2F0F9] hover:border-[#1769AA]/50 rounded-[14px] p-4 transition-colors"
        >
          <div className="text-[12px] text-[#567C8E]">Low Stock</div>
          <div className={`text-xl font-bold mt-1 tabular-nums ${lowOnlyItems.length > 0 ? 'text-[#1769AA]' : 'text-[#0F7B4B]'}`}>
            {lowOnlyItems.length}
          </div>
        </button>
        <button
          type="button"
          onClick={() => {
            setActiveSubTab('stock');
            setStatusFilter('out_of_stock');
          }}
          className="text-left bg-[#FFFFFF] border border-[#E2F0F9] hover:border-[#E5485D]/50 rounded-[14px] p-4 transition-colors"
        >
          <div className="text-[12px] text-[#567C8E]">Out of Stock</div>
          <div className={`text-xl font-bold mt-1 tabular-nums ${outOfStockItems.length > 0 ? 'text-[#C53045]' : 'text-[#0F7B4B]'}`}>
            {outOfStockItems.length}
          </div>
        </button>
        <div className="bg-[#FFFFFF] border border-[#E2F0F9] rounded-[14px] p-4">
          <div className="text-[12px] text-[#567C8E]">Stock Cost Value</div>
          <div className="text-xl font-bold text-[#0F7B4B] mt-1 tabular-nums font-mono">
            {formatINR(totalInventoryValue)}
          </div>
        </div>
        <button
          type="button"
          onClick={() => setActiveSubTab('history')}
          className="text-left bg-[#FFFFFF] border border-[#E2F0F9] hover:border-[#16A765]/40 rounded-[14px] p-4 transition-colors col-span-2 md:col-span-1"
        >
          <div className="text-[12px] text-[#567C8E]">Movements Today</div>
          <div className="text-xl font-bold text-[#10243A] mt-1 tabular-nums">{movementsToday}</div>
        </button>
      </div>

      {/* Low Stock Alerts Strip with Suggested Reorder */}
      {lowStockItems.length > 0 && activeSubTab === 'stock' && (
        <div className="bg-[#1769AA]/12 border border-[#1769AA]/35 rounded-[12px] p-3.5 space-y-2">
          <div className="flex items-center gap-2 text-[13px] font-semibold text-[#1769AA]">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>Low &amp; Out-of-Stock Alerts ({lowStockItems.length})</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {lowStockItems.map((i) => {
              const suggested = getSuggestedReorderQty(i);
              return (
                <div
                  key={i.id}
                  className="inline-flex items-center gap-2 bg-[#FFFFFF] border border-[#D4E5F0] rounded-[8px] px-2.5 py-1.5 text-[12px]"
                >
                  <span className="font-medium text-[#10243A]">{i.name}</span>
                  <span className={`font-mono font-semibold ${(i.stockQuantity ?? 0) <= 0 ? 'text-[#C53045]' : 'text-[#1769AA]'}`}>
                    {i.stockQuantity ?? 0} left
                  </span>
                  <span className="text-[#567C8E] text-[11px]">· Reorder +{suggested}</span>
                  <button
                    type="button"
                    onClick={() => openStockIn(i, suggested)}
                    className="px-2 py-0.5 rounded bg-[#1769AA] hover:bg-[#10243A] text-[#FFFFFF] text-[11px] font-semibold"
                  >
                    Restock
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Sub-navigation tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap bg-[#FFFFFF] border border-[#E2F0F9] p-1 rounded-[10px] gap-1">
          {([
            { id: 'stock', label: 'Stock Table', icon: Package },
            { id: 'suppliers', label: 'Suppliers', icon: Truck },
            ...(isSuperAdmin ? [{ id: 'transfers' as const, label: 'Branch Stock', icon: ArrowLeftRight }] : []),
            { id: 'history', label: 'Movement History', icon: History },
          ] as const).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveSubTab(id)}
              className={`px-3.5 py-2 rounded-[8px] text-[13px] font-medium flex items-center gap-1.5 transition-colors ${
                activeSubTab === id
                  ? 'bg-[#1769AA] text-[#FFFFFF] font-semibold'
                  : 'text-[#567C8E] hover:text-[#10243A]'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {activeSubTab === 'stock' && (
          <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Search name, SKU, supplier..."
              className="w-full sm:w-52"
            />
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filter by category"
              className="tcn-input w-full sm:w-36"
            >
              <option value="all">All Categories</option>
              {CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as StockStatusFilter)}
              aria-label="Filter by stock status"
              className="tcn-input w-full sm:w-36"
            >
              <option value="all">Active Stock</option>
              <option value="in_stock">In Stock</option>
              <option value="low_stock">Low Stock</option>
              <option value="out_of_stock">Out of Stock</option>
              <option value="archived">Archived</option>
            </select>
          </div>
        )}
      </div>

      {/* TAB 1: Stock Table */}
      {activeSubTab === 'stock' && (
        <div className="bg-[#FFFFFF] border border-[#E2F0F9] rounded-[14px] overflow-hidden">
          {filteredProducts.length === 0 ? (
            <div className="p-8 text-center text-[13px] text-[#567C8E]">
              No products match your current filter.
            </div>
          ) : (
            <>
              {/* Mobile Product Cards (< md) */}
              <div className="md:hidden divide-y divide-[#E2F0F9]">
                {filteredProducts.map((item) => {
                  const qty = item.stockQuantity ?? 0;
                  const min = item.minStockThreshold ?? 5;
                  const statusBadge = item.isArchived ? (
                    <Badge variant="slate" size="sm">Archived</Badge>
                  ) : qty <= 0 ? (
                    <Badge variant="rose" size="sm">Out of Stock</Badge>
                  ) : qty <= min ? (
                    <Badge variant="amber" size="sm">Low Stock</Badge>
                  ) : (
                    <Badge variant="emerald" size="sm">In Stock</Badge>
                  );
                  return (
                    <div key={`mob-${item.id}`} className="p-3.5 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          {item.imageUrl ? (
                            <img
                              src={item.imageUrl}
                              alt=""
                              className="w-10 h-10 rounded-[8px] object-cover border border-[#D4E5F0] shrink-0"
                            />
                          ) : null}
                          <div className="min-w-0">
                            <div className="text-[14px] font-semibold text-[#10243A] leading-snug">{item.name}</div>
                            <div className="text-[11px] text-[#567C8E] font-mono">
                              {item.sku || item.id.slice(0, 8)} · Alert ≤ {min}
                            </div>
                            <div className="text-[11px] text-[#71869A] capitalize mt-0.5">
                              {item.category.replace('_', ' ')}
                              {item.supplierName ? ` · ${item.supplierName}` : ''}
                            </div>
                          </div>
                        </div>
                        <div className="shrink-0">{statusBadge}</div>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-[12px] bg-[#F4FAFE] border border-[#E3EDF4] rounded-[10px] p-2.5">
                        <div>
                          <div className="text-[10px] text-[#71869A] uppercase">Stock Available</div>
                          <div className="font-mono font-bold text-[#10243A] text-[14px]">
                            {qty}{' '}
                            <span className="text-[11px] font-normal text-[#567C8E]">{item.unit || 'pcs'}</span>
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-[10px] text-[#71869A] uppercase">Cost / Sell</div>
                          <div className="font-mono text-[13px]">
                            <span className="text-[#567C8E]">{formatINR(item.purchasePrice || 0)}</span>
                            <span className="text-[#567C8E] mx-1">/</span>
                            <span className="font-bold text-[#0F7B4B]">{formatINR(item.price)}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 pt-0.5">
                        {!item.isArchived && (
                          <>
                            <button
                              type="button"
                              onClick={() => openStockIn(item)}
                              className="flex-1 min-h-[38px] px-3 rounded-[8px] bg-[#1769AA] hover:bg-[#10243A] text-[#FFFFFF] text-[12px] font-semibold inline-flex items-center justify-center gap-1"
                            >
                              <Plus className="w-3.5 h-3.5" /> Stock In
                            </button>
                            <button
                              type="button"
                              onClick={() => openStockOut(item)}
                              className="flex-1 min-h-[38px] px-3 rounded-[8px] bg-[#EAF5FC] border border-[#D4E5F0] text-[#10243A] text-[12px] font-semibold inline-flex items-center justify-center gap-1"
                            >
                              <Minus className="w-3.5 h-3.5" /> Stock Out
                            </button>
                          </>
                        )}
                        {isAdmin && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEditProduct(item)}
                              className="min-w-[38px] min-h-[38px] rounded-[8px] border border-[#D4E5F0] bg-[#FFFFFF] text-[#567C8E] hover:text-[#10243A] inline-flex items-center justify-center"
                              title="Edit Product"
                              aria-label={`Edit ${item.name}`}
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleArchiveToggle(item)}
                              className="min-w-[38px] min-h-[38px] rounded-[8px] border border-[#D4E5F0] bg-[#FFFFFF] text-[#567C8E] hover:text-[#1769AA] inline-flex items-center justify-center"
                              title={item.isArchived ? 'Restore Product' : 'Archive Product'}
                              aria-label={item.isArchived ? `Restore ${item.name}` : `Archive ${item.name}`}
                            >
                              {item.isArchived ? <RotateCcw className="w-4 h-4" /> : <Archive className="w-4 h-4" />}
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Table (>= md) */}
              <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[780px]">
                <thead>
                  <tr className="border-b border-[#E2F0F9] bg-[#EAF5FC] text-[12px] font-semibold text-[#10243A] uppercase tracking-wider">
                    <th className="py-3 px-4">Product / SKU</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4">Supplier</th>
                    <th className="py-3 px-4">Stock Available</th>
                    <th className="py-3 px-4">Cost / Sell</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2F0F9] text-[13px]">
                  {filteredProducts.map((item) => {
                    const qty = item.stockQuantity ?? 0;
                    const min = item.minStockThreshold ?? 5;
                    const statusBadge = item.isArchived ? (
                      <Badge variant="slate" size="sm">Archived</Badge>
                    ) : qty <= 0 ? (
                      <Badge variant="rose" size="sm">Out of Stock</Badge>
                    ) : qty <= min ? (
                      <Badge variant="amber" size="sm">Low Stock</Badge>
                    ) : (
                      <Badge variant="emerald" size="sm">In Stock</Badge>
                    );

                    return (
                      <tr key={item.id} className="hover:bg-[#EAF5FC]/70 transition-colors">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2.5">
                            {item.imageUrl ? (
                              <img
                                src={item.imageUrl}
                                alt=""
                                className="w-8 h-8 rounded-[6px] object-cover border border-[#D4E5F0] shrink-0"
                              />
                            ) : null}
                            <div>
                              <div className="font-medium text-[#10243A]">{item.name}</div>
                              <div className="text-[11px] text-[#567C8E] font-mono">
                                {item.sku || item.id.slice(0, 8)} · Alert ≤ {min}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4 capitalize text-[#567C8E]">
                          {item.category.replace('_', ' ')}
                        </td>
                        <td className="py-3 px-4 text-[#567C8E] text-[12px]">
                          {item.supplierName || '—'}
                        </td>
                        <td className="py-3 px-4 font-mono font-semibold text-[#10243A]">
                          {qty}{' '}
                          <span className="text-[11px] font-normal text-[#567C8E]">
                            {item.unit || 'pcs'}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-mono text-[12px]">
                          <span className="text-[#567C8E]">{formatINR(item.purchasePrice || 0)}</span>
                          <span className="text-[#567C8E] mx-1">/</span>
                          <span className="font-semibold text-[#0F7B4B]">{formatINR(item.price)}</span>
                        </td>
                        <td className="py-3 px-4">{statusBadge}</td>
                        <td className="py-3 px-4">
                          <div className="flex items-center justify-end gap-1.5">
                            {!item.isArchived && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openStockIn(item)}
                                  className="px-2.5 py-1.5 rounded-[8px] bg-[#1769AA]/25 hover:bg-[#1769AA]/40 text-[#0F7B4B] text-[12px] font-semibold inline-flex items-center gap-1"
                                  title="Receive Stock (Stock In)"
                                >
                                  <Plus className="w-3.5 h-3.5" /> In
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openStockOut(item)}
                                  className="px-2.5 py-1.5 rounded-[8px] bg-[#EAF5FC] border border-[#D4E5F0] hover:border-[#1769AA]/50 text-[#10243A] text-[12px] font-medium inline-flex items-center gap-1"
                                  title="Remove Stock (Damaged / Expired / Adjust)"
                                >
                                  <Minus className="w-3.5 h-3.5" /> Out
                                </button>
                              </>
                            )}
                            {isAdmin && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openEditProduct(item)}
                                  className="p-1.5 rounded-[8px] border border-[#E2F0F9] hover:bg-[#EAF5FC] text-[#567C8E] hover:text-[#10243A]"
                                  title="Edit Product"
                                  aria-label={`Edit ${item.name}`}
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleArchiveToggle(item)}
                                  className="p-1.5 rounded-[8px] border border-[#E2F0F9] hover:bg-[#EAF5FC] text-[#567C8E] hover:text-[#1769AA]"
                                  title={item.isArchived ? 'Restore Product' : 'Archive Product'}
                                  aria-label={item.isArchived ? `Restore ${item.name}` : `Archive ${item.name}`}
                                >
                                  {item.isArchived ? (
                                    <RotateCcw className="w-3.5 h-3.5" />
                                  ) : (
                                    <Archive className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 2: Suppliers */}
      {activeSubTab === 'suppliers' && (
        <div className="space-y-4">
          {suppliers.length === 0 ? (
            <div className="bg-[#FFFFFF] border border-[#E2F0F9] rounded-[14px] p-10 text-center space-y-3">
              <Truck className="w-8 h-8 text-[#567C8E] mx-auto" />
              <div className="text-[14px] font-semibold text-[#10243A]">No suppliers added yet</div>
              <p className="text-[12px] text-[#567C8E]">
                {isAdmin
                  ? 'Add beverage, snack, and cafe suppliers to link with products and stock deliveries.'
                  : 'Ask the owner to add supplier contacts.'}
              </p>
              {isAdmin && (
                <Button variant="primary" size="sm" onClick={openAddSupplier} icon={<Plus className="w-4 h-4" />}>
                  Add First Supplier
                </Button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
              {suppliers.map((sup) => {
                const linkedCount = menu.filter((m) => m.supplierId === sup.id).length;
                return (
                  <div
                    key={sup.id}
                    className="bg-[#FFFFFF] border border-[#E2F0F9] rounded-[14px] p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-[15px] font-semibold text-[#10243A]">{sup.name}</div>
                          {sup.businessName && (
                            <div className="text-[12px] text-[#0F7B4B] font-medium">{sup.businessName}</div>
                          )}
                        </div>
                        <Badge variant="slate" size="sm">{linkedCount} items</Badge>
                      </div>
                      <div className="text-[12px] text-[#567C8E] space-y-0.5 pt-1">
                        {sup.contactPerson && <div>Contact: <span className="text-[#10243A]">{sup.contactPerson}</span></div>}
                        <div className="font-mono text-[#10243A]">{sup.phone}</div>
                        {sup.email && <div className="text-[#567C8E] break-all">{sup.email}</div>}
                        {sup.gstin && (
                          <div className="font-mono text-[11px] text-[#0F7B4B]">
                            GSTIN: {sup.gstin}
                          </div>
                        )}
                        {sup.address && <div>{sup.address}</div>}
                        {sup.notes && <div className="text-[#567C8E] italic">{sup.notes}</div>}
                      </div>
                    </div>
                    {isAdmin && (
                      <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E2F0F9]">
                        <button
                          type="button"
                          onClick={() => openEditSupplier(sup)}
                          className="px-2.5 py-1.5 rounded-[7px] bg-[#EAF5FC] border border-[#D4E5F0] hover:border-[#16A765]/40 text-[#10243A] text-[12px] inline-flex items-center gap-1"
                        >
                          <Edit2 className="w-3.5 h-3.5" /> Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteSupplier(sup)}
                          className="p-1.5 rounded-[7px] bg-[#E5485D]/12 border border-[#E5485D]/30 text-[#C53045] hover:bg-[#E5485D] hover:text-white"
                          aria-label={`Delete supplier ${sup.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: Multi-Branch Stock & Transfers (Super Admin ONLY) */}
      {isSuperAdmin && activeSubTab === 'transfers' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex flex-wrap bg-[#FFFFFF] border border-[#E2F0F9] p-1 rounded-[10px] gap-1">
              <button
                type="button"
                onClick={() => setBranchView('all')}
                className={`px-3 py-1.5 rounded-[7px] text-[12px] font-medium ${
                  branchView === 'all' ? 'bg-[#1769AA] text-[#FFFFFF] font-semibold' : 'text-[#567C8E] hover:text-[#10243A]'
                }`}
              >
                Consolidated (All 3)
              </button>
              {BRANCHES.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setBranchView(b.id)}
                  className={`px-3 py-1.5 rounded-[7px] text-[12px] font-medium ${
                    branchView === b.id ? 'bg-[#1769AA] text-[#FFFFFF] font-semibold' : 'text-[#567C8E] hover:text-[#10243A]'
                  }`}
                >
                  {b.shortName}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-[#FFFFFF] border border-[#E2F0F9] rounded-[14px] overflow-hidden">
            {/* Mobile Branch Stock Cards (< md) */}
            <div className="md:hidden divide-y divide-[#E2F0F9]">
              {consolidatedRows.rows.map((r) => (
                <div key={`mob-br-${r.name}`} className="p-3.5 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-[14px] font-semibold text-[#10243A]">{r.name}</div>
                      <div className="text-[11px] text-[#567C8E] capitalize">{r.category.replace('_', ' ')}</div>
                    </div>
                    {branchView === 'all' && (
                      <div className="font-mono font-bold text-[#0F7B4B] text-[13px] whitespace-nowrap">
                        {r.total} <span className="text-[11px] font-normal text-[#567C8E]">{r.unit}</span>
                      </div>
                    )}
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center bg-[#F4FAFE] border border-[#E3EDF4] rounded-[10px] p-2 text-[12px]">
                    {(branchView === 'all' || branchView === 'katraj') && (
                      <div>
                        <div className="text-[10px] text-[#71869A]">Katraj</div>
                        <div className="font-mono font-semibold text-[#10243A]">{r.katraj}</div>
                      </div>
                    )}
                    {(branchView === 'all' || branchView === 'gangadham') && (
                      <div>
                        <div className="text-[10px] text-[#71869A]">Gangadham</div>
                        <div className="font-mono font-semibold text-[#10243A]">{r.gangadham}</div>
                      </div>
                    )}
                    {(branchView === 'all' || branchView === 'camp') && (
                      <div>
                        <div className="text-[10px] text-[#71869A]">Camp</div>
                        <div className="font-mono font-semibold text-[#10243A]">{r.camp}</div>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table (>= md) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[600px]">
                <thead>
                  <tr className="border-b border-[#E2F0F9] bg-[#EAF5FC] text-[12px] font-semibold text-[#10243A] uppercase tracking-wider">
                    <th className="py-3 px-4">Product</th>
                    <th className="py-3 px-4">Category</th>
                    {(branchView === 'all' || branchView === 'katraj') && <th className="py-3 px-4 text-right">Katraj</th>}
                    {(branchView === 'all' || branchView === 'gangadham') && <th className="py-3 px-4 text-right">Gangadham</th>}
                    {(branchView === 'all' || branchView === 'camp') && <th className="py-3 px-4 text-right">Camp</th>}
                    {branchView === 'all' && <th className="py-3 px-4 text-right">Total</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2F0F9] text-[13px]">
                  {consolidatedRows.rows.map((r) => (
                    <tr key={r.name} className="hover:bg-[#EAF5FC]/60">
                      <td className="py-2.5 px-4 font-medium text-[#10243A]">{r.name}</td>
                      <td className="py-2.5 px-4 capitalize text-[#567C8E]">{r.category.replace('_', ' ')}</td>
                      {(branchView === 'all' || branchView === 'katraj') && (
                        <td className="py-2.5 px-4 text-right font-mono text-[#10243A]">{r.katraj}</td>
                      )}
                      {(branchView === 'all' || branchView === 'gangadham') && (
                        <td className="py-2.5 px-4 text-right font-mono text-[#10243A]">{r.gangadham}</td>
                      )}
                      {(branchView === 'all' || branchView === 'camp') && (
                        <td className="py-2.5 px-4 text-right font-mono text-[#10243A]">{r.camp}</td>
                      )}
                      {branchView === 'all' && (
                        <td className="py-2.5 px-4 text-right font-mono font-bold text-[#0F7B4B]">
                          {r.total} <span className="text-[11px] font-normal text-[#567C8E]">{r.unit}</span>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-[#FFFFFF] border border-[#E2F0F9] rounded-[14px] overflow-hidden">
            <div className="px-4 py-3 border-b border-[#E2F0F9] text-[13px] font-semibold text-[#10243A]">
              Branch Transfer History ({stockTransfers.length})
            </div>
            {stockTransfers.length === 0 ? (
              <div className="p-6 text-center text-[13px] text-[#567C8E]">
                No inter-branch stock transfers recorded yet.
              </div>
            ) : (
              <>
                {/* Mobile Transfer History Cards (< md) */}
                <div className="md:hidden divide-y divide-[#E2F0F9]">
                  {stockTransfers.map((trf) => (
                    <div key={`mob-trf-${trf.id}`} className="p-3.5 space-y-1.5 text-[12px]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-semibold text-[#0F7B4B]">{trf.transferRef}</span>
                        <Badge variant="emerald" size="sm">{trf.status}</Badge>
                      </div>
                      <div className="text-[13px] font-semibold text-[#10243A]">
                        {trf.itemName}{' '}
                        <span className="font-mono font-normal text-[#567C8E]">· {trf.quantity} {trf.unit}</span>
                      </div>
                      <div className="flex items-center justify-between gap-2 text-[11px] text-[#567C8E]">
                        <span className="capitalize text-[#10243A] font-medium">{trf.fromBranchId} → {trf.toBranchId}</span>
                        <span>{formatDateTime(trf.createdAt)}</span>
                      </div>
                      <div className="text-[11px] text-[#71869A]">By {trf.performedBy}</div>
                    </div>
                  ))}
                </div>

                {/* Desktop Table (>= md) */}
                <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[680px]">
                  <thead>
                    <tr className="border-b border-[#E2F0F9] bg-[#EAF5FC] text-[11px] font-semibold text-[#567C8E] uppercase tracking-wider">
                      <th className="py-2.5 px-4">Ref #</th>
                      <th className="py-2.5 px-4">Date</th>
                      <th className="py-2.5 px-4">Product</th>
                      <th className="py-2.5 px-4">Qty</th>
                      <th className="py-2.5 px-4">Route</th>
                      <th className="py-2.5 px-4">Status</th>
                      <th className="py-2.5 px-4">By</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2F0F9] text-[12px]">
                    {stockTransfers.map((trf) => (
                      <tr key={trf.id}>
                        <td className="py-2.5 px-4 font-mono font-semibold text-[#0F7B4B]">{trf.transferRef}</td>
                        <td className="py-2.5 px-4 text-[#567C8E] whitespace-nowrap">{formatDateTime(trf.createdAt)}</td>
                        <td className="py-2.5 px-4 font-medium text-[#10243A]">{trf.itemName}</td>
                        <td className="py-2.5 px-4 font-mono text-[#10243A]">{trf.quantity} {trf.unit}</td>
                        <td className="py-2.5 px-4 text-[#10243A] capitalize">{trf.fromBranchId} → {trf.toBranchId}</td>
                        <td className="py-2.5 px-4"><Badge variant="emerald" size="sm">{trf.status}</Badge></td>
                        <td className="py-2.5 px-4 text-[#567C8E]">{trf.performedBy}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: Movement History */}
      {activeSubTab === 'history' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <SearchInput
              value={histSearch}
              onChange={setHistSearch}
              placeholder="Search product, ref #, reason, staff..."
              className="w-full sm:w-64"
            />
            <select
              value={histType}
              onChange={(e) => setHistType(e.target.value)}
              aria-label="Filter by movement type"
              className="tcn-input w-full sm:w-52"
            >
              <option value="all">All Movement Types</option>
              <option value="addition">Stock In</option>
              <option value="sale">Sale (POS)</option>
              <option value="damaged">Damaged</option>
              <option value="expired">Expired</option>
              <option value="wastage">Wastage</option>
              <option value="internal_use">Internal Use</option>
              <option value="adjustment">Adjustment</option>
              <option value="transfer_in">Transfer In</option>
              <option value="transfer_out">Transfer Out</option>
            </select>
            <input
              type="date"
              value={histDate}
              onChange={(e) => setHistDate(e.target.value)}
              aria-label="Filter by date"
              className="tcn-input w-full sm:w-40"
            />
            {histDate && (
              <button
                type="button"
                onClick={() => setHistDate('')}
                className="text-[12px] text-[#567C8E] hover:text-[#10243A] px-2"
              >
                Clear date
              </button>
            )}
          </div>

          <div className="bg-[#FFFFFF] border border-[#E2F0F9] rounded-[14px] overflow-hidden">
            {filteredHistory.length === 0 ? (
              <div className="p-8 text-center text-[13px] text-[#567C8E]">
                No stock movements match the current filter.
              </div>
            ) : (
              <>
                {/* Mobile Movement History Cards (< md) */}
                <div className="md:hidden divide-y divide-[#E2F0F9]">
                  {filteredHistory.map((txn) => (
                    <div key={`mob-txn-${txn.id}`} className="p-3.5 space-y-1.5 text-[12px]">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-[13px] font-semibold text-[#10243A]">{txn.itemName}</div>
                          <div className="text-[11px] text-[#71869A]">{formatDateTime(txn.timestamp)}</div>
                        </div>
                        <span
                          className={`font-mono font-bold text-[14px] shrink-0 ${
                            txn.quantityDelta >= 0 ? 'text-[#0F7B4B]' : 'text-[#C53045]'
                          }`}
                        >
                          {txn.quantityDelta >= 0 ? `+${txn.quantityDelta}` : txn.quantityDelta}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <Badge variant={getTxnBadgeVariant(txn.type, txn.quantityDelta)} size="sm">
                          {formatTxnLabel(txn.type)}
                        </Badge>
                        <span className="font-mono text-[11px] text-[#567C8E]">
                          {txn.quantityBefore} → <strong className="text-[#10243A]">{txn.quantityAfter}</strong>
                        </span>
                      </div>
                      <div className="text-[11px] text-[#567C8E]">
                        {txn.reason}
                        {txn.notes ? ` · ${txn.notes}` : ''}
                      </div>
                      <div className="flex items-center justify-between gap-2 text-[11px] text-[#71869A]">
                        <span className="font-mono text-[#0F7B4B]">
                          {txn.referenceNumber || (txn.referenceBillId ? `#${txn.referenceBillId.slice(-6).toUpperCase()}` : txn.referenceOrderId ? `#${txn.referenceOrderId.slice(-6).toUpperCase()}` : '—')}
                        </span>
                        <span>By {txn.performedBy}</span>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Desktop Table (>= md) */}
                <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[820px]">
                  <thead>
                    <tr className="border-b border-[#E2F0F9] bg-[#EAF5FC] text-[12px] font-semibold text-[#10243A] uppercase tracking-wider">
                      <th className="py-3 px-4">Date &amp; Time</th>
                      <th className="py-3 px-4">Product</th>
                      <th className="py-3 px-4">Type</th>
                      <th className="py-3 px-4">Qty</th>
                      <th className="py-3 px-4">Prev → New</th>
                      <th className="py-3 px-4">Ref #</th>
                      <th className="py-3 px-4">Reason / Supplier</th>
                      <th className="py-3 px-4">Staff</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2F0F9] text-[13px]">
                    {filteredHistory.map((txn) => (
                      <tr key={txn.id}>
                        <td className="py-3 px-4 text-[#567C8E] whitespace-nowrap text-[12px]">
                          {formatDateTime(txn.timestamp)}
                        </td>
                        <td className="py-3 px-4 font-medium text-[#10243A]">{txn.itemName}</td>
                        <td className="py-3 px-4">
                          <Badge variant={getTxnBadgeVariant(txn.type, txn.quantityDelta)} size="sm">
                            {formatTxnLabel(txn.type)}
                          </Badge>
                        </td>
                        <td
                          className={`py-3 px-4 font-mono font-semibold ${
                            txn.quantityDelta >= 0 ? 'text-[#0F7B4B]' : 'text-[#C53045]'
                          }`}
                        >
                          {txn.quantityDelta >= 0 ? `+${txn.quantityDelta}` : txn.quantityDelta}
                        </td>
                        <td className="py-3 px-4 font-mono text-[#567C8E] text-[12px]">
                          {txn.quantityBefore} → <span className="text-[#10243A] font-semibold">{txn.quantityAfter}</span>
                        </td>
                        <td className="py-3 px-4 font-mono text-[12px] text-[#0F7B4B] whitespace-nowrap">
                          {txn.referenceNumber || (txn.referenceBillId ? `#${txn.referenceBillId.slice(-6).toUpperCase()}` : txn.referenceOrderId ? `#${txn.referenceOrderId.slice(-6).toUpperCase()}` : '—')}
                        </td>
                        <td className="py-3 px-4 text-[#567C8E] text-[12px]">
                          <div>{txn.reason}</div>
                          {txn.notes && <div className="text-[#567C8E] text-[11px]">{txn.notes}</div>}
                        </td>
                        <td className="py-3 px-4 text-[#567C8E] text-[12px]">{txn.performedBy}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* MODAL: Stock In */}
      <Modal
        isOpen={Boolean(stockInTarget)}
        onClose={() => setStockInTarget(null)}
        title={stockInTarget ? `Stock In — ${stockInTarget.name}` : 'Receive Stock'}
        subtitle={
          stockInTarget
            ? `Current stock: ${stockInTarget.stockQuantity ?? 0} ${stockInTarget.unit || 'pcs'}`
            : undefined
        }
        maxWidth="md"
        footer={
          <div className="flex justify-end gap-2 w-full">
            <Button type="button" variant="secondary" onClick={() => setStockInTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" form="stock-in-form" variant="gold">
              Receive Stock
            </Button>
          </div>
        }
      >
        <form id="stock-in-form" onSubmit={handleStockInSubmit} className="space-y-3.5">
          {inError && (
            <div role="alert" className="p-2.5 rounded-[8px] bg-[#E5485D]/12 border border-[#E5485D]/30 text-[#C53045] text-[12px] flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{inError}</span>
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="stockin-qty" className="block text-[12px] font-semibold text-[#567C8E] mb-1">
                Quantity Received
              </label>
              <input
                id="stockin-qty"
                type="number"
                min={1}
                required
                value={inQty}
                onChange={(e) => setInQty(e.target.value)}
                className="tcn-input font-mono"
              />
            </div>
            <div>
              <label htmlFor="stockin-cost" className="block text-[12px] font-semibold text-[#567C8E] mb-1">
                Purchase Price (₹/unit)
              </label>
              <input
                id="stockin-cost"
                type="number"
                min={0}
                value={inCost}
                onChange={(e) => setInCost(e.target.value)}
                className="tcn-input font-mono"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="stockin-supplier" className="block text-[12px] font-semibold text-[#567C8E] mb-1">
                Supplier
              </label>
              <select
                id="stockin-supplier"
                value={inSupplierId}
                onChange={(e) => setInSupplierId(e.target.value)}
                className="tcn-input"
              >
                <option value="">Select supplier (optional)</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="stockin-date" className="block text-[12px] font-semibold text-[#567C8E] mb-1">
                Purchase Date
              </label>
              <input
                id="stockin-date"
                type="date"
                value={inDate}
                onChange={(e) => setInDate(e.target.value)}
                className="tcn-input"
              />
            </div>
          </div>
          <div>
            <label htmlFor="stockin-ref" className="block text-[12px] font-semibold text-[#567C8E] mb-1">
              Invoice / Reference Number
            </label>
            <input
              id="stockin-ref"
              type="text"
              value={inRef}
              onChange={(e) => setInRef(e.target.value)}
              placeholder="e.g. SUP-INV-2026-091"
              className="tcn-input font-mono"
            />
          </div>
          <div>
            <label htmlFor="stockin-notes" className="block text-[12px] font-semibold text-[#567C8E] mb-1">
              Notes
            </label>
            <input
              id="stockin-notes"
              type="text"
              value={inNotes}
              onChange={(e) => setInNotes(e.target.value)}
              placeholder="Delivery condition / batch details"
              className="tcn-input"
            />
          </div>
        </form>
      </Modal>

      {/* MODAL: Stock Out */}
      <Modal
        isOpen={Boolean(stockOutTarget)}
        onClose={() => setStockOutTarget(null)}
        title={stockOutTarget ? `Stock Out — ${stockOutTarget.name}` : 'Remove Stock'}
        subtitle={
          stockOutTarget
            ? `Available: ${stockOutTarget.stockQuantity ?? 0} ${stockOutTarget.unit || 'pcs'}`
            : undefined
        }
        maxWidth="md"
        footer={
          <div className="flex justify-end gap-2 w-full">
            <Button type="button" variant="secondary" onClick={() => setStockOutTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" form="stock-out-form" variant="primary">
              Confirm Stock Out
            </Button>
          </div>
        }
      >
        <form id="stock-out-form" onSubmit={handleStockOutSubmit} className="space-y-3.5">
          {outError && (
            <div role="alert" className="p-2.5 rounded-[8px] bg-[#E5485D]/12 border border-[#E5485D]/30 text-[#C53045] text-[12px] flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{outError}</span>
            </div>
          )}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {STOCK_OUT_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setOutType(opt.id);
                  setOutReason(opt.label);
                  setOutError(null);
                  if (opt.id === 'adjustment' && stockOutTarget) {
                    setOutQty(String(stockOutTarget.stockQuantity ?? 0));
                  }
                }}
                className={`p-2 rounded-[8px] border text-left transition-colors ${
                  outType === opt.id
                    ? 'bg-[#1769AA]/30 border-[#16A765]/55 text-[#10243A]'
                    : 'bg-[#EAF5FC] border-[#E2F0F9] text-[#567C8E] hover:text-[#10243A]'
                }`}
              >
                <div className="text-[12px] font-semibold">{opt.label}</div>
                <div className="text-[10px] text-[#567C8E]">{opt.desc}</div>
              </button>
            ))}
          </div>
          <div>
            <label htmlFor="stockout-qty" className="block text-[12px] font-semibold text-[#567C8E] mb-1">
              {outType === 'adjustment' ? 'Actual Physical Count' : 'Quantity to Remove'}
            </label>
            <input
              id="stockout-qty"
              type="number"
              min={outType === 'adjustment' ? 0 : 1}
              required
              value={outQty}
              onChange={(e) => setOutQty(e.target.value)}
              className="tcn-input font-mono"
            />
          </div>
          <div>
            <label htmlFor="stockout-reason" className="block text-[12px] font-semibold text-[#567C8E] mb-1">
              Reason
            </label>
            <input
              id="stockout-reason"
              type="text"
              required
              value={outReason}
              onChange={(e) => setOutReason(e.target.value)}
              placeholder="e.g. Bottle leaked during handling"
              className="tcn-input"
            />
          </div>
          <div>
            <label htmlFor="stockout-notes" className="block text-[12px] font-semibold text-[#567C8E] mb-1">
              Notes (Optional)
            </label>
            <input
              id="stockout-notes"
              type="text"
              value={outNotes}
              onChange={(e) => setOutNotes(e.target.value)}
              className="tcn-input"
            />
          </div>
          {outRequiresAdminPin && (
            <div className="bg-[#1769AA]/12 border border-[#1769AA]/35 rounded-[8px] p-3 space-y-1.5">
              <label htmlFor="stockout-pin" className="text-[12px] font-semibold text-[#1769AA] flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5" /> Admin PIN Required
              </label>
              <input
                id="stockout-pin"
                type="password"
                inputMode="numeric"
                maxLength={4}
                required
                value={outPin}
                onChange={(e) => setOutPin(e.target.value.replace(/\D/g, ''))}
                placeholder="4-digit Owner PIN"
                className="tcn-input text-center font-mono tracking-[0.4em]"
              />
            </div>
          )}
        </form>
      </Modal>

      {/* MODAL: Create / Edit Product */}
      <Modal
        isOpen={productModalOpen}
        onClose={() => setProductModalOpen(false)}
        title={editingProduct ? `Edit ${editingProduct.name}` : 'Add Cafe Product'}
        maxWidth="lg"
        footer={
          <div className="flex justify-end gap-2 w-full">
            <Button type="button" variant="secondary" onClick={() => setProductModalOpen(false)} disabled={isSavingProduct}>
              Cancel
            </Button>
            <Button type="submit" form="product-save-form" variant="gold" disabled={isSavingProduct}>
              {isSavingProduct ? 'Saving...' : editingProduct ? 'Save Changes' : 'Create Product'}
            </Button>
          </div>
        }
      >
        <form id="product-save-form" noValidate onSubmit={handleProductSave} className="space-y-3.5">
          {pError && (
            <div role="alert" className="p-2.5 rounded-[8px] bg-[#E5485D]/12 border border-[#E5485D]/30 text-[#C53045] text-[12px] flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{pError}</span>
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label htmlFor="prod-name" className="block text-[12px] font-semibold text-[#567C8E] mb-1">
                Product Name
              </label>
              <input
                id="prod-name"
                type="text"
                value={pName}
                onChange={(e) => setPName(e.target.value)}
                className="tcn-input"
                required
              />
            </div>
            <div>
              <label htmlFor="prod-sku" className="block text-[12px] font-semibold text-[#567C8E] mb-1">
                SKU / Code
              </label>
              <input
                id="prod-sku"
                type="text"
                value={pSku}
                onChange={(e) => setPSku(e.target.value)}
                placeholder="e.g. BEV-014"
                className="tcn-input font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="prod-cat" className="block text-[12px] font-semibold text-[#567C8E] mb-1">
                Category
              </label>
              <select
                id="prod-cat"
                value={pCategory}
                onChange={(e) => setPCategory(e.target.value as CafeCategory)}
                className="tcn-input"
              >
                {CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>{c.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="prod-unit" className="block text-[12px] font-semibold text-[#567C8E] mb-1">
                Unit
              </label>
              <select
                id="prod-unit"
                value={pUnit}
                onChange={(e) => setPUnit(e.target.value)}
                className="tcn-input"
              >
                {STOCK_UNITS.map((u) => (
                  <option key={u} value={u}>{u}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="prod-sup" className="block text-[12px] font-semibold text-[#567C8E] mb-1">
                Supplier
              </label>
              <select
                id="prod-sup"
                value={pSupplierId}
                onChange={(e) => setPSupplierId(e.target.value)}
                className="tcn-input"
              >
                <option value="">None linked</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label htmlFor="prod-buy" className="block text-[12px] font-semibold text-[#567C8E] mb-1">
                Purchase ₹
              </label>
              <input
                id="prod-buy"
                type="number"
                min={0}
                value={pPurchasePrice}
                onChange={(e) => setPPurchasePrice(e.target.value)}
                className="tcn-input font-mono"
              />
            </div>
            <div>
              <label htmlFor="prod-sell" className="block text-[12px] font-semibold text-[#567C8E] mb-1">
                Selling ₹
              </label>
              <input
                id="prod-sell"
                type="number"
                min={0}
                value={pSellingPrice}
                onChange={(e) => setPSellingPrice(e.target.value)}
                className="tcn-input font-mono"
                required
              />
            </div>
            <div>
              <label htmlFor="prod-stock" className="block text-[12px] font-semibold text-[#567C8E] mb-1">
                {editingProduct ? 'Current Stock' : 'Initial Stock'}
              </label>
              <input
                id="prod-stock"
                type="number"
                min={0}
                disabled={Boolean(editingProduct)}
                value={pStock}
                onChange={(e) => setPStock(e.target.value)}
                className="tcn-input font-mono disabled:opacity-60"
                required
              />
            </div>
            <div>
              <label htmlFor="prod-min" className="block text-[12px] font-semibold text-[#567C8E] mb-1">
                Min Alert
              </label>
              <input
                id="prod-min"
                type="number"
                min={0}
                value={pMinStock}
                onChange={(e) => setPMinStock(e.target.value)}
                className="tcn-input font-mono"
                required
              />
            </div>
          </div>

          {editingProduct && (
            <p className="text-[11px] text-[#567C8E]">
              To preserve audit history, change stock quantities using <strong>Stock In</strong> or <strong>Stock Out</strong>.
            </p>
          )}

          <div>
            <label htmlFor="prod-img" className="block text-[12px] font-semibold text-[#567C8E] mb-1">
              Product Image URL (Optional)
            </label>
            <input
              id="prod-img"
              type="url"
              value={pImageUrl}
              onChange={(e) => setPImageUrl(e.target.value)}
              placeholder="https://..."
              className="tcn-input"
            />
          </div>
        </form>
      </Modal>

      {/* MODAL: Add / Edit Supplier */}
      <Modal
        isOpen={supplierModalOpen}
        onClose={() => setSupplierModalOpen(false)}
        title={editingSupplier ? `Edit Supplier — ${editingSupplier.name}` : 'Add Supplier'}
        maxWidth="md"
        footer={
          <div className="flex justify-end gap-2 w-full">
            <Button type="button" variant="secondary" onClick={() => setSupplierModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="supplier-save-form" variant="gold">
              {editingSupplier ? 'Save Supplier' : 'Add Supplier'}
            </Button>
          </div>
        }
      >
        <form id="supplier-save-form" noValidate onSubmit={handleSupplierSave} className="space-y-3">
          {sError && (
            <div role="alert" className="p-2.5 rounded-[8px] bg-[#E5485D]/12 border border-[#E5485D]/30 text-[#C53045] text-[12px] flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{sError}</span>
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="sup-name" className="block text-[12px] font-semibold text-[#567C8E] mb-1">
                Supplier Name *
              </label>
              <input id="sup-name" type="text" required value={sName} onChange={(e) => setSName(e.target.value)} className="tcn-input" />
            </div>
            <div>
              <label htmlFor="sup-business" className="block text-[12px] font-semibold text-[#567C8E] mb-1">
                Business Name
              </label>
              <input id="sup-business" type="text" value={sBusiness} onChange={(e) => setSBusiness(e.target.value)} className="tcn-input" />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="sup-contact" className="block text-[12px] font-semibold text-[#567C8E] mb-1">
                Contact Person
              </label>
              <input id="sup-contact" type="text" value={sContact} onChange={(e) => setSContact(e.target.value)} className="tcn-input" />
            </div>
            <div>
              <label htmlFor="sup-phone" className="block text-[12px] font-semibold text-[#567C8E] mb-1">
                Mobile Number *
              </label>
              <input
                id="sup-phone"
                type="tel"
                inputMode="tel"
                maxLength={18}
                required
                value={sPhone}
                onChange={(e) => {
                  setSPhone(sanitizeSupplierPhone(e.target.value));
                  if (sError) setSError(null);
                }}
                placeholder="10-digit Indian mobile"
                className="tcn-input font-mono"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="sup-email" className="block text-[12px] font-semibold text-[#567C8E] mb-1">
                Email Address (Optional)
              </label>
              <input
                id="sup-email"
                type="email"
                value={sEmail}
                onChange={(e) => {
                  setSEmail(e.target.value);
                  if (sError) setSError(null);
                }}
                placeholder="orders@supplier.com"
                className="tcn-input"
              />
            </div>
            <div>
              <label htmlFor="sup-gstin" className="block text-[12px] font-semibold text-[#567C8E] mb-1">
                GSTIN (Optional)
              </label>
              <input
                id="sup-gstin"
                type="text"
                maxLength={15}
                value={sGstin}
                onChange={(e) => {
                  setSGstin(e.target.value.toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 15));
                  if (sError) setSError(null);
                }}
                placeholder="e.g. 27AAPFU0939F1ZV"
                className="tcn-input font-mono uppercase"
              />
            </div>
          </div>
          <div>
            <label htmlFor="sup-address" className="block text-[12px] font-semibold text-[#567C8E] mb-1">
              Address
            </label>
            <input id="sup-address" type="text" value={sAddress} onChange={(e) => setSAddress(e.target.value)} className="tcn-input" />
          </div>
          <div>
            <label htmlFor="sup-notes" className="block text-[12px] font-semibold text-[#567C8E] mb-1">
              Notes
            </label>
            <input id="sup-notes" type="text" value={sNotes} onChange={(e) => setSNotes(e.target.value)} className="tcn-input" />
          </div>
        </form>
      </Modal>

      {/* MODAL: Branch Stock Transfer */}
      <Modal
        isOpen={transferModalOpen}
        onClose={() => setTransferModalOpen(false)}
        title="Transfer Stock Between Branches"
        subtitle="Atomically deducts source branch and credits destination branch — zero stock created or lost"
        maxWidth="md"
        footer={
          <div className="flex justify-end gap-2 w-full">
            <Button type="button" variant="secondary" onClick={() => setTransferModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="branch-transfer-form" variant="gold">
              Confirm Transfer
            </Button>
          </div>
        }
      >
        <form id="branch-transfer-form" onSubmit={handleTransferSubmit} className="space-y-3.5">
          {trfError && (
            <div role="alert" className="p-2.5 rounded-[8px] bg-[#E5485D]/12 border border-[#E5485D]/30 text-[#C53045] text-[12px] flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{trfError}</span>
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="trf-from" className="block text-[12px] font-semibold text-[#567C8E] mb-1">
                From Branch
              </label>
              <select
                id="trf-from"
                value={trfFrom}
                onChange={(e) => {
                  const nextFrom = e.target.value as BranchId;
                  setTrfFrom(nextFrom);
                  const first = consolidatedRows.snapshots[nextFrom].find((m) => !m.isArchived);
                  setTrfItemId(first?.id || '');
                  if (nextFrom === trfTo) {
                    setTrfTo(BRANCHES.find((b) => b.id !== nextFrom)?.id || 'camp');
                  }
                }}
                className="tcn-input"
              >
                {BRANCHES.map((b) => (
                  <option key={b.id} value={b.id}>{b.shortName}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="trf-to" className="block text-[12px] font-semibold text-[#567C8E] mb-1">
                To Branch
              </label>
              <select
                id="trf-to"
                value={trfTo}
                onChange={(e) => setTrfTo(e.target.value as BranchId)}
                className="tcn-input"
              >
                {BRANCHES.map((b) => (
                  <option key={b.id} value={b.id}>{b.shortName}</option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label htmlFor="trf-item" className="block text-[12px] font-semibold text-[#567C8E] mb-1">
              Product
            </label>
            <select
              id="trf-item"
              value={trfItemId}
              onChange={(e) => setTrfItemId(e.target.value)}
              className="tcn-input"
            >
              {transferSourceItems.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.stockQuantity ?? 0} {m.unit || 'pcs'} free)
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="trf-qty" className="block text-[12px] font-semibold text-[#567C8E] mb-1">
              Quantity {selectedTransferItem ? `(max ${selectedTransferItem.stockQuantity ?? 0})` : ''}
            </label>
            <input
              id="trf-qty"
              type="number"
              min={1}
              max={Math.max(1, selectedTransferItem?.stockQuantity ?? 0)}
              required
              value={trfQty}
              onChange={(e) => setTrfQty(e.target.value)}
              className="tcn-input font-mono"
            />
          </div>
          <div>
            <label htmlFor="trf-notes" className="block text-[12px] font-semibold text-[#567C8E] mb-1">
              Notes (Optional)
            </label>
            <input
              id="trf-notes"
              type="text"
              value={trfNotes}
              onChange={(e) => setTrfNotes(e.target.value)}
              placeholder="e.g. Weekend rush balancing"
              className="tcn-input"
            />
          </div>
        </form>
      </Modal>
    </div>
  );
};
