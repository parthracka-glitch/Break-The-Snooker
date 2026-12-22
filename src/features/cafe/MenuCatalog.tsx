/* Brex Design System – Verified: High-contrast Fintech, Inter typography, 0px letter spacing, Deep Green & Subtle Orange */

import React, { useState } from 'react';
import { CafeCategory, MenuItem } from '../../types/cafe.types';
import { useCafe } from '../../context/CafeContext';
import { useAuth } from '../../context/AuthContext';
import { SearchInput } from '../../components/ui/SearchInput';
import { Modal } from '../../components/ui/Modal';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { formatINR } from '../../utils/formatters';
import { Plus, Trash2, Edit2, AlertCircle, Check } from 'lucide-react';

export const MenuCatalog: React.FC = () => {
  const { menu, addToCart, addMenuItem, updateMenuItem, deleteMenuItem } = useCafe();
  const { isAdmin } = useAuth();

  const [selectedCategory, setSelectedCategory] = useState<CafeCategory | 'all'>('beverages');
  const [searchQuery, setSearchQuery] = useState('');

  // Admin Quick Item Modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const [deletingItem, setDeletingItem] = useState<MenuItem | null>(null);
  const [itemName, setItemName] = useState('');
  const [itemCategory, setItemCategory] = useState<CafeCategory>('beverages');
  const [itemPrice, setItemPrice] = useState('');
  const [itemDesc, setItemDesc] = useState('');
  const [isVegetarian, setIsVegetarian] = useState(true);
  const [isAvailable, setIsAvailable] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);

  // Dynamic Categories: Prominently feature "Beverages" and "All Items", plus any other existing categories
  const standardCategories: { id: CafeCategory | 'all'; label: string }[] = [
    { id: 'beverages', label: 'Beverages' },
    { id: 'all', label: 'All Items' },
  ];

  // Check if any other categories exist in the current menu
  const otherCatIds = Array.from(
    new Set(menu.map((m) => m.category).filter((c) => c !== 'beverages'))
  );

  const categories = [
    ...standardCategories,
    ...otherCatIds.map((c) => ({
      id: c,
      label: c.charAt(0).toUpperCase() + c.slice(1).replace('_', ' '),
    })),
  ];

  // Filtering logic
  const filteredMenu = menu.filter((item) => {
    const matchesCategory = selectedCategory === 'all' || item.category === selectedCategory;
    const matchesSearch =
      item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (item.description && item.description.toLowerCase().includes(searchQuery.toLowerCase()));
    return matchesCategory && matchesSearch;
  });

  const openAddModal = () => {
    setEditingItem(null);
    setItemName('');
    setItemCategory('beverages');
    setItemPrice('');
    setItemDesc('');
    setIsVegetarian(true);
    setIsAvailable(true);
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
      });
      if (!res.success) {
        setFormError(res.error || 'Could not update item.');
        return;
      }
    } else {
      const res = await addMenuItem({
        name: itemName.trim(),
        category: itemCategory,
        price,
        description: itemDesc.trim() || undefined,
        isVegetarian,
        isAvailable,
        prepTimeMinutes: 1,
      });
      if (!res.success) {
        setFormError(res.error || 'Could not add item.');
        return;
      }
    }

    setIsModalOpen(false);
  };

  const handleDeleteItem = (item: MenuItem) => {
    setDeletingItem(item);
  };

  const confirmDeleteItem = () => {
    if (!deletingItem) return;
    deleteMenuItem(deletingItem.id);
    setDeletingItem(null);
  };

  return (
    <div className="space-y-4">
      {/* Category Pills & Search & Admin Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 max-w-full">
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategory(cat.id)}
              className={`min-h-[44px] px-3.5 py-1.5 rounded-[6px] text-xs whitespace-nowrap transition-colors duration-150 ${
                selectedCategory === cat.id
                  ? 'bg-[#155D43] text-[#F1F5F3] font-medium'
                  : 'bg-[#161B19] hover:bg-[#1B7354]/[0.04] text-[#F1F5F3] font-normal border border-[#26302C]'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 w-full md:w-auto">
          <SearchInput
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Search drinks & items"
            className="w-full md:w-60"
          />

          {isAdmin && (
            <button
              type="button"
              onClick={openAddModal}
              className="min-h-[44px] px-3.5 rounded-[6px] bg-[#155D43] hover:bg-[#1B7354] active:bg-[#0E1110] text-white text-xs font-medium flex items-center gap-1.5 shrink-0 transition-colors"
              title="Admin: Add new drink or menu item"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Add Item</span>
            </button>
          )}
        </div>
      </div>

      {/* Grid of Menu Items */}
      {filteredMenu.length === 0 ? (
        <div className="bg-[#161B19] border border-[#26302C] rounded-[8px] p-8 text-center text-[#9AA8A1]">
          <p className="text-sm text-[#F1F5F3] font-medium">No items found in this category.</p>
          {isAdmin && (
            <button
              type="button"
              onClick={openAddModal}
              className="mt-3 min-h-[44px] px-4 py-2 bg-[#155D43] hover:bg-[#1B7354] text-white rounded-[6px] text-xs font-medium"
            >
              Add First Item
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filteredMenu.map((item) => (
            <div
              key={item.id}
              className={`flex flex-col justify-between p-4 rounded-[8px] border transition-colors duration-150 relative group ${
                item.isAvailable
                  ? 'bg-[#161B19] border-[#26302C] shadow-[0px_2px_8px_rgba(0,0,0,0.06)]'
                  : 'bg-[#1D2421] border-[#26302C] opacity-60'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h4 className="text-sm font-medium text-[#F1F5F3] leading-snug">{item.name}</h4>
                  
                  <div className="flex items-center gap-1 shrink-0">
                    {item.isVegetarian ? (
                      <span className="w-3.5 h-3.5 border border-[#0D9926] flex items-center justify-center rounded-[3px]">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#0D9926]" />
                      </span>
                    ) : (
                      <span className="w-3.5 h-3.5 border border-[#FF3D00] flex items-center justify-center rounded-[3px]">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#FF3D00]" />
                      </span>
                    )}
                  </div>
                </div>

                {item.description && (
                  <p className="text-xs text-[#9AA8A1] mt-1 line-clamp-2">
                    {item.description}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 mt-4 pt-3 border-t border-[#26302C]">
                <span className="text-sm font-mono tabular-nums font-medium text-[#F1F5F3]">
                  {formatINR(item.price)}
                </span>

                <div className="flex items-center gap-2">
                  {isAdmin && (
                    <>
                      <button
                        type="button"
                        onClick={() => openEditModal(item)}
                        aria-label={`Edit ${item.name}`}
                        className="min-w-[44px] min-h-[44px] rounded-[6px] hover:bg-[#1D2421] flex items-center justify-center text-[#9AA8A1] hover:text-[#F1F5F3] transition-colors"
                        title="Edit item"
                      >
                        <Edit2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteItem(item)}
                        aria-label={`Remove ${item.name} from menu`}
                        className="min-w-[44px] min-h-[44px] rounded-[6px] hover:bg-[#EF4444]/12 flex items-center justify-center text-[#FCA5A5] transition-colors"
                        title="Remove item from menu"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </>
                  )}

                  {item.isAvailable ? (
                    <button
                      type="button"
                      onClick={() => addToCart(item)}
                      className="min-h-[44px] px-3.5 rounded-[6px] border border-[#18202C] bg-[#161B19] hover:bg-[#155D43] hover:border-[#22C55E]/50 hover:text-white text-[#F1F5F3] font-medium text-xs flex items-center gap-1.5 transition-colors duration-150"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" /> Add
                    </button>
                  ) : (
                    <span className="text-xs text-[#9AA8A1] font-medium">Sold Out</span>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Admin Quick Add/Edit Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingItem ? `Edit Menu Item: ${editingItem.name}` : 'Add New Drink or Item'}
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
              form="menu-catalog-item-form"
              variant="primary"
              size="md"
              className="w-full sm:w-auto"
            >
              {editingItem ? 'Save Changes' : 'Add Item'}
            </Button>
          </div>
        }
      >
        <form id="menu-catalog-item-form" onSubmit={handleSaveItem} className="space-y-4">
          {formError && (
            <div className="p-3 rounded-[6px] bg-[#EF4444]/12 border border-[#FFCCC7] text-[#FCA5A5] text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{formError}</span>
            </div>
          )}

          <div>
            <label htmlFor="menu-catalog-name" className="block text-xs font-semibold text-[#F1F5F3] mb-1">
              Item Name *
            </label>
            <input
              id="menu-catalog-name"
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
              <label htmlFor="menu-catalog-category" className="block text-xs font-medium text-[#F1F5F3] mb-1">
                Category *
              </label>
              <select
                id="menu-catalog-category"
                value={itemCategory}
                onChange={(e) => setItemCategory(e.target.value as CafeCategory)}
                className="tcn-input"
              >
                <option value="beverages">Beverages</option>
                <option value="coffee">Coffee</option>
                <option value="shakes">Shakes</option>
                <option value="snacks">Snacks</option>
                <option value="sandwiches">Sandwiches</option>
                <option value="quick_bites">Quick Bites</option>
                <option value="desserts">Desserts</option>
              </select>
            </div>

            <div>
              <label htmlFor="menu-catalog-price" className="block text-xs font-medium text-[#F1F5F3] mb-1">
                Price (₹) *
              </label>
              <input
                id="menu-catalog-price"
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
            <label htmlFor="menu-catalog-desc" className="block text-xs font-medium text-[#F1F5F3] mb-1">
              Description (Optional)
            </label>
            <input
              id="menu-catalog-desc"
              type="text"
              value={itemDesc}
              onChange={(e) => setItemDesc(e.target.value)}
              placeholder="e.g. Chilled sparkling orange soda"
              className="tcn-input"
            />
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <label
              htmlFor="menu-catalog-available"
              className={`relative min-h-[46px] px-3 rounded-[8px] border flex items-center gap-2.5 cursor-pointer text-xs font-medium select-none transition-colors focus-within:ring-2 focus-within:ring-[#E07A2F]/45 ${
                isAvailable ? 'bg-[#E07A2F]/14 border-[#22C55E]/35 text-[#F1F5F3]' : 'bg-[#1D2421] border-[#26302C] text-[#9AA8A1]'
              }`}
            >
              <input
                id="menu-catalog-available"
                type="checkbox"
                checked={isAvailable}
                onChange={(e) => setIsAvailable(e.target.checked)}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer m-0"
              />
              <span
                className={`w-5 h-5 rounded-[4px] border flex items-center justify-center shrink-0 ${
                  isAvailable ? 'bg-[#155D43] border-[#22C55E]/50 text-white' : 'bg-[#161B19] border-[#26302C]'
                }`}
                aria-hidden="true"
              >
                {isAvailable && <Check className="w-3.5 h-3.5" />}
              </span>
              <span>In Stock</span>
            </label>

            <label
              htmlFor="menu-catalog-veg"
              className={`relative min-h-[46px] px-3 rounded-[8px] border flex items-center gap-2.5 cursor-pointer text-xs font-medium select-none transition-colors focus-within:ring-2 focus-within:ring-[#E07A2F]/45 ${
                isVegetarian ? 'bg-[#155D43]/28 border-[#22C55E]/35 text-[#F1F5F3]' : 'bg-[#1D2421] border-[#26302C] text-[#9AA8A1]'
              }`}
            >
              <input
                id="menu-catalog-veg"
                type="checkbox"
                checked={isVegetarian}
                onChange={(e) => setIsVegetarian(e.target.checked)}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer m-0"
              />
              <span
                className={`w-5 h-5 rounded-[4px] border flex items-center justify-center shrink-0 ${
                  isVegetarian ? 'bg-[#155D43] border-[#22C55E]/50 text-white' : 'bg-[#161B19] border-[#26302C]'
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
        title="Remove Café Item"
        message={
          deletingItem
            ? `Remove "${deletingItem.name}" from the café menu? Existing historical receipts remain unaffected.`
            : ''
        }
        confirmLabel="Remove Item"
        variant="danger"
      />
    </div>
  );
};
