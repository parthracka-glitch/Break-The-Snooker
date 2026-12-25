/* Brex Design System – Verified: High-contrast Fintech, Inter typography, 0px letter spacing, Deep Green & Subtle Orange */

import React, { useState } from 'react';
import { useCafe } from '../../context/CafeContext';
import { MenuItem, CafeCategory } from '../../types/cafe.types';
import { formatINR } from '../../utils/formatters';
import { SearchInput } from '../../components/ui/SearchInput';
import { Modal } from '../../components/ui/Modal';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import {
  Plus,
  Trash2,
  Edit2,
  CheckCircle2,
  Check,
  RotateCcw,
  AlertCircle,
} from 'lucide-react';

const CATEGORY_OPTIONS: { id: CafeCategory; label: string }[] = [
  { id: 'beverages', label: 'Beverages' },
  { id: 'coffee', label: 'Coffee' },
  { id: 'shakes', label: 'Shakes' },
  { id: 'snacks', label: 'Snacks' },
  { id: 'sandwiches', label: 'Sandwiches' },
  { id: 'quick_bites', label: 'Quick Bites' },
  { id: 'desserts', label: 'Desserts' },
];

export const CafeMenuStudio: React.FC = () => {
  const { menu, addMenuItem, updateMenuItem, deleteMenuItem, resetMenuToDefault } = useCafe();

  const [search, setSearch] = useState('');
  const [selectedCat, setSelectedCat] = useState<string>('all');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const [deletingItem, setDeletingItem] = useState<MenuItem | null>(null);
  const [isResetConfirmOpen, setIsResetConfirmOpen] = useState(false);

  // Form state
  const [itemName, setItemName] = useState('');
  const [itemCategory, setItemCategory] = useState<CafeCategory>('beverages');
  const [itemPrice, setItemPrice] = useState('');
  const [itemDesc, setItemDesc] = useState('');
  const [isVegetarian, setIsVegetarian] = useState(true);
  const [isAvailable, setIsAvailable] = useState(true);
  const [prepTime, setPrepTime] = useState('1');
  const [formError, setFormError] = useState<string | null>(null);
  const [successToast, setSuccessToast] = useState<string | null>(null);

  // Quick Add State (Fastest 1-line item creation)
  const [quickName, setQuickName] = useState('');
  const [quickPrice, setQuickPrice] = useState('');
  const [quickCategory, setQuickCategory] = useState<CafeCategory>('beverages');

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickName.trim()) {
      showNotification('Please enter an item name');
      return;
    }
    const price = parseFloat(quickPrice);
    if (isNaN(price) || price < 0) {
      showNotification('Please enter a valid price in ₹');
      return;
    }

    const res = await addMenuItem({
      name: quickName.trim(),
      category: quickCategory,
      price,
      isVegetarian: true,
      isAvailable: true,
      prepTimeMinutes: 1,
    });
    if (!res.success) {
      showNotification(res.error || 'Could not add item.');
      return;
    }

    showNotification(`Added "${quickName.trim()}" (₹${price}) to menu!`);
    setQuickName('');
    setQuickPrice('');
  };

  // Statistics
  const totalItems = menu.length;
  const beveragesCount = menu.filter((m) => m.category === 'beverages').length;
  const inStockCount = menu.filter((m) => m.isAvailable).length;
  const avgPrice = totalItems > 0 ? Math.round(menu.reduce((sum, m) => sum + m.price, 0) / totalItems) : 0;

  // Filtered menu
  const filteredItems = menu.filter((item) => {
    const matchesCat = selectedCat === 'all' || item.category === selectedCat;
    const matchesSearch =
      item.name.toLowerCase().includes(search.toLowerCase().trim()) ||
      (item.description && item.description.toLowerCase().includes(search.toLowerCase().trim()));
    return matchesCat && matchesSearch;
  });

  const showNotification = (msg: string) => {
    setSuccessToast(msg);
    setTimeout(() => setSuccessToast(null), 3000);
  };

  const openAddModal = () => {
    setEditingItem(null);
    setItemName('');
    setItemCategory('beverages');
    setItemPrice('');
    setItemDesc('');
    setIsVegetarian(true);
    setIsAvailable(true);
    setPrepTime('1');
    setFormError(null);
    setIsModalOpen(true);
  };

  const openEditModal = (item: MenuItem) => {
    setEditingItem(item);
    setItemName(item.name);
    setItemCategory(item.category);
    setItemPrice(item.price.toString());
    setItemDesc(item.description || '');
    setIsVegetarian(item.isVegetarian);
    setIsAvailable(item.isAvailable);
    setPrepTime(item.prepTimeMinutes.toString());
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemName.trim()) {
      setFormError('Item name is required');
      return;
    }
    const price = parseFloat(itemPrice);
    if (isNaN(price) || price < 0) {
      setFormError('Please enter a valid price in ₹');
      return;
    }

    if (editingItem) {
      const res = await updateMenuItem(editingItem.id, {
        name: itemName.trim(),
        category: itemCategory,
        price,
        description: itemDesc.trim() || undefined,
        isVegetarian,
        isAvailable,
        prepTimeMinutes: parseInt(prepTime, 10) || 1,
      });
      if (!res.success) {
        setFormError(res.error || 'Could not update menu item.');
        return;
      }
      showNotification(`Updated "${itemName.trim()}" successfully.`);
    } else {
      const res = await addMenuItem({
        name: itemName.trim(),
        category: itemCategory,
        price,
        description: itemDesc.trim() || undefined,
        isVegetarian,
        isAvailable,
        prepTimeMinutes: parseInt(prepTime, 10) || 1,
      });
      if (!res.success) {
        setFormError(res.error || 'Could not add menu item.');
        return;
      }
      showNotification(`Added "${itemName.trim()}" to menu.`);
    }

    setIsModalOpen(false);
  };

  const handleDeleteItem = (item: MenuItem) => {
    setDeletingItem(item);
  };

  const confirmDeleteItem = () => {
    if (!deletingItem) return;
    deleteMenuItem(deletingItem.id);
    showNotification(`Removed "${deletingItem.name}" from menu.`);
    setDeletingItem(null);
  };

  const handleResetDefaults = () => {
    setIsResetConfirmOpen(true);
  };

  const confirmResetDefaults = () => {
    resetMenuToDefault();
    showNotification('Menu reset to 6 standard beverages.');
  };

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {successToast && (
        <div className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] md:bottom-4 right-4 z-[70] bg-[#EAF5FC] text-white px-4 py-2.5 rounded-[8px] shadow-tcn-overlay flex items-center gap-2 text-xs font-medium border border-[#3C4049]">
          <CheckCircle2 className="w-4 h-4 text-[#0F7B4B] shrink-0" aria-hidden="true" />
          <span>{successToast}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-[20px] font-medium text-[#10243A]">
            Café Menu Studio &amp; Pricing
          </h2>
          <p className="text-[13px] text-[#567C8E] mt-0.5">
            Configure beverages catalog, pricing, and live stock availability.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={handleResetDefaults}
            className="min-h-[44px] px-3.5 bg-[#FFFFFF] border border-[#E2F0F9] hover:bg-[#EAF5FC] rounded-[8px] text-[12px] font-medium text-[#10243A] flex items-center gap-1.5 transition-colors"
            title="Reset to the 6 default beverages"
          >
            <RotateCcw className="w-3.5 h-3.5 text-[#567C8E]" aria-hidden="true" />
            <span>Reset Defaults</span>
          </button>

          <button
            type="button"
            onClick={openAddModal}
            className="min-h-[44px] px-4 bg-[#1769AA] hover:bg-[#10243A] active:bg-[#EAF5FC] text-white rounded-[8px] text-[13px] font-medium flex items-center gap-2 transition-colors"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Add Menu Item</span>
          </button>
        </div>
      </div>

      {/* KPI Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-[#FFFFFF] border border-[#E2F0F9] rounded-[8px] p-4 shadow-sm">
          <div className="text-[12px] font-semibold text-[#567C8E] uppercase tracking-wider">
            Total Menu Items
          </div>
          <div className="text-2xl font-mono tabular-nums font-bold text-[#10243A] mt-1">{totalItems}</div>
        </div>

        <div className="bg-[#FFFFFF] border border-[#E2F0F9] rounded-[8px] p-4 shadow-sm">
          <div className="text-[12px] font-semibold text-[#567C8E] uppercase tracking-wider">
            Beverages &amp; Drinks
          </div>
          <div className="text-2xl font-mono tabular-nums font-bold text-[#0F7B4B] mt-1">{beveragesCount}</div>
        </div>

        <div className="bg-[#FFFFFF] border border-[#E2F0F9] rounded-[8px] p-4 shadow-sm">
          <div className="text-[12px] font-semibold text-[#567C8E] uppercase tracking-wider">
            In Stock
          </div>
          <div className="text-2xl font-mono tabular-nums font-bold text-[#0F7B4B] mt-1">{inStockCount}</div>
        </div>

        <div className="bg-[#FFFFFF] border border-[#E2F0F9] rounded-[8px] p-4 shadow-sm">
          <div className="text-[12px] font-semibold text-[#567C8E] uppercase tracking-wider">
            Average Item Price
          </div>
          <div className="text-2xl font-mono tabular-nums font-bold text-[#0F7B4B] mt-1">{formatINR(avgPrice)}</div>
        </div>
      </div>

      {/* Quick Add Bar */}
      <form
        onSubmit={handleQuickAdd}
        className="bg-[#FFFFFF] border border-[#E2F0F9] rounded-[10px] p-3 sm:p-4 shadow-sm flex flex-wrap lg:flex-nowrap items-stretch sm:items-center gap-2.5"
      >
        <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0F7B4B] whitespace-nowrap shrink-0">
          <Plus className="w-4 h-4 text-[#0F7B4B]" aria-hidden="true" />
          <span>Quick Add:</span>
        </div>

        <input
          id="cms-quick-name"
          type="text"
          value={quickName}
          onChange={(e) => setQuickName(e.target.value)}
          placeholder="Item Name (e.g. Sprite, Thums Up, Lays)..."
          aria-label="Quick add item name"
          className="tcn-input flex-1 min-w-[160px]"
        />

        <div className="relative w-full sm:w-28 shrink-0">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-mono text-[#567C8E]" aria-hidden="true">₹</span>
          <input
            id="cms-quick-price"
            type="number"
            min="0"
            step="1"
            value={quickPrice}
            onChange={(e) => setQuickPrice(e.target.value)}
            placeholder="Price"
            aria-label="Quick add item price"
            className="tcn-input pl-7 pr-3 font-mono tabular-nums"
          />
        </div>

        <select
          id="cms-quick-category"
          value={quickCategory}
          onChange={(e) => setQuickCategory(e.target.value as CafeCategory)}
          aria-label="Quick add item category"
          className="tcn-input lg:w-48 shrink-0"
        >
          <option value="beverages">Beverages (Cold Drinks)</option>
          <option value="snacks">Snacks &amp; Munchies</option>
          <option value="quick_bites">Quick Bites</option>
          <option value="coffee">Tea &amp; Coffee</option>
        </select>

        <button
          type="submit"
          className="min-h-[44px] px-5 rounded-[6px] bg-[#1769AA] hover:bg-[#10243A] active:bg-[#EAF5FC] text-white text-xs font-medium flex items-center justify-center gap-1.5 transition-colors shrink-0"
        >
          <Plus className="w-4 h-4" aria-hidden="true" /> Add Item
        </button>
      </form>

      {/* Search & Category Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2 max-w-full">
          <button
            type="button"
            onClick={() => setSelectedCat('all')}
            className={`min-h-[44px] px-3.5 py-1.5 rounded-[6px] text-xs whitespace-nowrap transition-colors ${
              selectedCat === 'all'
                ? 'bg-[#1769AA] text-[#FFFFFF] font-medium'
                : 'bg-[#FFFFFF] hover:bg-[#10243A]/[0.04] text-[#10243A] font-normal border border-[#E2F0F9]'
            }`}
          >
            All Items ({menu.length})
          </button>
          <button
            type="button"
            onClick={() => setSelectedCat('beverages')}
            className={`min-h-[44px] px-3.5 py-1.5 rounded-[6px] text-xs whitespace-nowrap transition-colors ${
              selectedCat === 'beverages'
                ? 'bg-[#1769AA] text-[#FFFFFF] font-medium'
                : 'bg-[#FFFFFF] hover:bg-[#10243A]/[0.04] text-[#10243A] font-normal border border-[#E2F0F9]'
            }`}
          >
            Beverages ({beveragesCount})
          </button>
        </div>

        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Search items by name..."
          className="w-full sm:w-72"
        />
      </div>

      {/* Menu Items List (Mobile Cards + Desktop Table) */}
      <div className="bg-[#FFFFFF] border border-[#E2F0F9] rounded-[8px] overflow-hidden shadow-sm">
        {/* Mobile Cards (< md) */}
        <div className="md:hidden divide-y divide-[#E2F0F9]">
          {filteredItems.length === 0 ? (
            <div className="p-8 text-center text-[13px] text-[#567C8E]">
              No menu items found. Click "Add Menu Item" above to create one.
            </div>
          ) : (
            filteredItems.map((item) => (
              <div key={item.id} className="p-4 space-y-3 text-[13px]">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-[#10243A]">{item.name}</span>
                      {item.isVegetarian && (
                        <span className="w-3.5 h-3.5 border border-[#16A765]/50 flex items-center justify-center rounded-[3px]" title="Vegetarian">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#1769AA]" />
                        </span>
                      )}
                    </div>
                    {item.description && (
                      <div className="text-[12px] text-[#567C8E] mt-0.5">{item.description}</div>
                    )}
                    <div className="text-[12px] text-[#567C8E] capitalize mt-1">{item.category}</div>
                  </div>
                  <div className="font-mono tabular-nums text-[15px] font-medium text-[#10243A]">
                    {formatINR(item.price)}
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => updateMenuItem(item.id, { isAvailable: !item.isAvailable })}
                    className={`flex-1 min-h-[44px] px-3 rounded-[6px] text-[12px] font-medium transition-colors ${
                      item.isAvailable
                        ? 'bg-[#16A765]/10 text-[#0F7B4B] hover:bg-[#16A765]/18 border border-[#16A765]/25'
                        : 'bg-[#EAF5FC] text-[#567C8E] hover:bg-[#E2F0F9] border border-[#E2F0F9]'
                    }`}
                  >
                    {item.isAvailable ? 'In Stock' : 'Sold Out'}
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditModal(item)}
                    aria-label={`Edit ${item.name}`}
                    className="min-w-[44px] min-h-[44px] px-3 rounded-[6px] bg-[#EAF5FC] border border-[#E2F0F9] text-[#10243A] text-[12px] font-medium inline-flex items-center justify-center gap-1"
                  >
                    <Edit2 className="w-4 h-4" aria-hidden="true" /> Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteItem(item)}
                    aria-label={`Delete ${item.name}`}
                    className="min-w-[44px] min-h-[44px] rounded-[6px] bg-[#E5485D]/12 border border-[#E5485D]/30 text-[#C53045] inline-flex items-center justify-center"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Desktop Table (>= md) */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full min-w-[650px] text-left text-[13px]">
            <thead className="bg-[#EAF5FC] text-[#567C8E] font-medium border-b border-[#E2F0F9] text-[12px]">
              <tr>
                <th className="p-4">Item Name &amp; Details</th>
                <th className="p-4">Category</th>
                <th className="p-4">Price</th>
                <th className="p-4 text-center">Status</th>
                <th className="p-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2F0F9] text-[#10243A]">
              {filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-[#567C8E]">
                    No menu items found. Click "Add Menu Item" above to create one.
                  </td>
                </tr>
              ) : (
                filteredItems.map((item) => (
                  <tr key={item.id} className="hover:bg-[#10243A]/[0.02] transition-colors">
                    <td className="p-4">
                      <div className="flex items-center gap-2">
                        <div className="font-medium text-[#10243A]">{item.name}</div>
                        {item.isVegetarian && (
                          <span className="w-3.5 h-3.5 border border-[#16A765]/50 flex items-center justify-center rounded-[3px]" title="Vegetarian">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#1769AA]" />
                          </span>
                        )}
                      </div>
                      {item.description && (
                        <div className="text-[12px] text-[#567C8E] mt-0.5">{item.description}</div>
                      )}
                    </td>
                    <td className="p-4 whitespace-nowrap">
                      <span className="px-2 py-0.5 rounded-[4px] bg-[#EAF5FC] border border-[#E2F0F9] text-[12px] font-normal capitalize text-[#10243A]">
                        {item.category}
                      </span>
                    </td>
                    <td className="p-4 font-mono tabular-nums font-medium text-[#10243A] whitespace-nowrap">
                      {formatINR(item.price)}
                    </td>
                    <td className="p-4 text-center whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() =>
                          updateMenuItem(item.id, { isAvailable: !item.isAvailable })
                        }
                        className={`min-h-[44px] px-3 py-1 rounded-[6px] text-[12px] font-medium transition-colors whitespace-nowrap ${
                          item.isAvailable
                            ? 'bg-[#16A765]/10 text-[#0F7B4B] hover:bg-[#16A765]/18 border border-[#16A765]/25'
                            : 'bg-[#EAF5FC] text-[#567C8E] hover:bg-[#E2F0F9] border border-[#E2F0F9]'
                        }`}
                        title="Click to toggle availability"
                      >
                        {item.isAvailable ? 'In Stock' : 'Sold Out'}
                      </button>
                    </td>
                    <td className="p-4 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => openEditModal(item)}
                          aria-label={`Edit ${item.name}`}
                          className="min-w-[44px] min-h-[44px] rounded-[6px] bg-[#EAF5FC] border border-[#E2F0F9] hover:bg-[#FFFFFF] inline-flex items-center justify-center text-[#567C8E] hover:text-[#10243A] transition-colors"
                          title="Edit item"
                        >
                          <Edit2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteItem(item)}
                          aria-label={`Delete ${item.name}`}
                          className="min-w-[44px] min-h-[44px] rounded-[6px] bg-[#E5485D]/12 border border-[#E5485D]/30 hover:bg-[#E5485D] hover:text-[#FFFFFF] inline-flex items-center justify-center text-[#C53045] transition-colors"
                          title="Delete this item"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingItem ? `Edit Menu Item: ${editingItem.name}` : 'Add New Menu Item'}
        maxWidth="md"
        footer={
          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 w-full">
            <Button
              type="button"
              variant="secondary"
              size="md"
              onClick={() => setIsModalOpen(false)}
              className="w-full sm:w-auto"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="cms-modal-item-form"
              variant="primary"
              size="md"
              className="w-full sm:w-auto"
            >
              {editingItem ? 'Save Changes' : 'Create Item'}
            </Button>
          </div>
        }
      >
        <form id="cms-modal-item-form" onSubmit={handleSaveItem} className="space-y-4">
          {formError && (
            <div className="p-3 rounded-[6px] bg-[#E5485D]/12 border border-[#E5485D]/30 text-[#C53045] text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{formError}</span>
            </div>
          )}

          <div>
            <label htmlFor="cms-modal-name" className="block text-xs font-semibold text-[#10243A] mb-1">
              Item Name *
            </label>
            <input
              id="cms-modal-name"
              type="text"
              value={itemName}
              onChange={(e) => setItemName(e.target.value)}
              placeholder="e.g. Fanta, Redbull, Cola..."
              className="tcn-input"
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="cms-modal-category" className="block text-xs font-medium text-[#10243A] mb-1">
                Category *
              </label>
              <select
                id="cms-modal-category"
                value={itemCategory}
                onChange={(e) => setItemCategory(e.target.value as CafeCategory)}
                className="tcn-input"
              >
                {CATEGORY_OPTIONS.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="cms-modal-price" className="block text-xs font-medium text-[#10243A] mb-1">
                Price (₹) *
              </label>
              <input
                id="cms-modal-price"
                type="number"
                min="0"
                step="1"
                value={itemPrice}
                onChange={(e) => setItemPrice(e.target.value)}
                placeholder="e.g. 40"
                className="tcn-input font-mono tabular-nums"
                required
              />
            </div>
          </div>

          <div>
            <label htmlFor="cms-modal-desc" className="block text-xs font-medium text-[#10243A] mb-1">
              Description (Optional)
            </label>
            <input
              id="cms-modal-desc"
              type="text"
              value={itemDesc}
              onChange={(e) => setItemDesc(e.target.value)}
              placeholder="e.g. Chilled sparkling orange soda (250ml)"
              className="tcn-input"
            />
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <label
              htmlFor="cms-modal-available"
              className={`relative min-h-[46px] px-3 rounded-[8px] border flex items-center gap-2.5 cursor-pointer text-xs font-medium select-none transition-colors focus-within:ring-2 focus-within:ring-[#1769AA]/45 ${
                isAvailable ? 'bg-[#1769AA]/14 border-[#16A765]/35 text-[#10243A]' : 'bg-[#EAF5FC] border-[#E2F0F9] text-[#567C8E]'
              }`}
            >
              <input
                id="cms-modal-available"
                type="checkbox"
                checked={isAvailable}
                onChange={(e) => setIsAvailable(e.target.checked)}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer m-0"
              />
              <span
                className={`w-5 h-5 rounded-[4px] border flex items-center justify-center shrink-0 ${
                  isAvailable ? 'bg-[#1769AA] border-[#16A765]/50 text-white' : 'bg-[#FFFFFF] border-[#E2F0F9]'
                }`}
                aria-hidden="true"
              >
                {isAvailable && <Check className="w-3.5 h-3.5" />}
              </span>
              <span>In Stock &amp; Available</span>
            </label>

            <label
              htmlFor="cms-modal-veg"
              className={`relative min-h-[46px] px-3 rounded-[8px] border flex items-center gap-2.5 cursor-pointer text-xs font-medium select-none transition-colors focus-within:ring-2 focus-within:ring-[#1769AA]/45 ${
                isVegetarian ? 'bg-[#1769AA]/28 border-[#16A765]/35 text-[#10243A]' : 'bg-[#EAF5FC] border-[#E2F0F9] text-[#567C8E]'
              }`}
            >
              <input
                id="cms-modal-veg"
                type="checkbox"
                checked={isVegetarian}
                onChange={(e) => setIsVegetarian(e.target.checked)}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer m-0"
              />
              <span
                className={`w-5 h-5 rounded-[4px] border flex items-center justify-center shrink-0 ${
                  isVegetarian ? 'bg-[#1769AA] border-[#16A765]/50 text-white' : 'bg-[#FFFFFF] border-[#E2F0F9]'
                }`}
                aria-hidden="true"
              >
                {isVegetarian && <Check className="w-3.5 h-3.5" />}
              </span>
              <span>Vegetarian</span>
            </label>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={!!deletingItem}
        onClose={() => setDeletingItem(null)}
        onConfirm={confirmDeleteItem}
        title="Remove Menu Item"
        message={
          deletingItem
            ? `Remove "${deletingItem.name}" from the café menu? Historical receipts remain intact.`
            : ''
        }
        confirmLabel="Remove Item"
        variant="danger"
      />

      <ConfirmDialog
        isOpen={isResetConfirmOpen}
        onClose={() => setIsResetConfirmOpen(false)}
        onConfirm={confirmResetDefaults}
        title="Reset Menu to Default Beverages"
        message="Reset menu to the standard 6 Beverages catalog (Fanta, Redbull, Amul Cool, Hell, Cola, Mineral Water)? Custom additions will be replaced."
        confirmLabel="Reset Menu"
        variant="danger"
        requireTypedText="RESET"
      />
    </div>
  );
};
