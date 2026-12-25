/* Brex Design System – Fintech Modern, High-Contrast, Inter Typography */

import React, { useState, useMemo } from 'react';
import { Table, TableSession } from '../../types/table.types';
import { useCafe } from '../../context/CafeContext';
import { formatINR, formatTimeOnly } from '../../utils/formatters';
import {
  Utensils,
  Plus,
  Minus,
  Trash2,
  Clock,
  Coffee,
  PlusCircle,
  Search,
} from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { useToast } from '../../context/ToastContext';

interface TableCafeItemsModalProps {
  table: Table;
  session?: TableSession | null;
  isOpen: boolean;
  onClose: () => void;
}

export const TableCafeItemsModal: React.FC<TableCafeItemsModalProps> = ({
  table,
  session,
  isOpen,
  onClose,
}) => {
  const { menu, orders, addItemToTableOrder, updateTableOrderItemQty, removeTableOrderItem } = useCafe();
  const { success, warning } = useToast();

  const [customName, setCustomName] = useState('');
  const [customPrice, setCustomPrice] = useState<number | ''>('');
  const [menuSearch, setMenuSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'beverages' | 'snacks'>('all');

  const isSnooker = table.type === 'snooker';

  const handleAddCustom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customName.trim()) {
      warning('Please enter an item name (e.g. Soda, Cigarette).', 'Name Required');
      return;
    }
    const priceNum = Number(customPrice);
    if (isNaN(priceNum) || priceNum < 0) {
      warning('Please enter a valid price in INR.', 'Invalid Price');
      return;
    }

    addItemToTableOrder(table.id, {
      name: customName.trim(),
      price: priceNum,
      quantity: 1,
    });

    success(`Added custom item "${customName.trim()}" to ${table.name}`, 'Item Attached');
    setCustomName('');
    setCustomPrice('');
  };

  // Collect all unbilled active orders explicitly linked to this session/table
  const linkedOrders = useMemo(() => {
    return orders.filter(
      (o) =>
        !o.isBilled &&
        !o.isDeleted &&
        o.status !== 'cancelled' &&
        (Boolean(session?.linkedCafeOrderIds?.includes(o.id)) || o.tableId === table.id)
    );
  }, [orders, session?.linkedCafeOrderIds, table.id]);

  // Flatten items with their parent orderId and index
  const flattenedItems = useMemo(() => {
    const list: {
      orderId: string;
      orderNumber: string;
      itemIndex: number;
      name: string;
      price: number;
      quantity: number;
      notes?: string;
      createdAt: string;
    }[] = [];

    linkedOrders.forEach((ord) => {
      ord.items.forEach((item, idx) => {
        list.push({
          orderId: ord.id,
          orderNumber: ord.orderNumber,
          itemIndex: idx,
          name: item.name,
          price: item.price,
          quantity: item.quantity,
          notes: item.notes,
          createdAt: ord.createdAt,
        });
      });
    });

    return list;
  }, [linkedOrders]);

  const cafeSubtotal = useMemo(() => {
    return flattenedItems.reduce((sum, item) => sum + item.price * item.quantity, 0);
  }, [flattenedItems]);

  const availableMenuItems = menu.filter((m) => m.isAvailable);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`${table.name} · Café Tab`}
      subtitle={`Guest: ${session?.primaryCustomerName || 'Walk-in Guest'}${session?.primaryCustomerPhone ? ` (${session.primaryCustomerPhone})` : ''}`}
      maxWidth="xl"
      footer={
        <div className="flex items-center justify-between gap-3 w-full">
          <div>
            <span className="text-[12px] text-[#567C8E] block">Current Café Total</span>
            <div className="text-lg font-mono tabular-nums font-bold text-[#0F7B4B]">
              {formatINR(cafeSubtotal)}
            </div>
          </div>
          <Button variant="primary" size="md" onClick={onClose}>
            Done &amp; Save
          </Button>
        </div>
      }
    >
      <div className="space-y-5">
        {/* Ordered Items Table / List */}
        <div>
          <div className="flex items-center justify-between mb-2 gap-2">
            <span className="text-[12px] uppercase font-bold tracking-wider text-[#567C8E] flex items-center gap-1.5">
              <Utensils className="w-3.5 h-3.5 text-[#0F7B4B]" aria-hidden="true" />
              Attached Café Orders ({flattenedItems.length})
            </span>
            <span className="text-[12px] font-mono tabular-nums font-semibold text-[#0F7B4B]">
              Subtotal: {formatINR(cafeSubtotal)}
            </span>
          </div>

          {flattenedItems.length === 0 ? (
            <div className="bg-[#EAF5FC] border border-dashed border-[#E2F0F9] rounded-[8px] p-5 text-center space-y-1.5">
              <Coffee className="w-7 h-7 text-[#567C8E] mx-auto opacity-75" aria-hidden="true" />
              <p className="text-[13px] font-semibold text-[#10243A]">No drinks or snacks ordered yet</p>
              <p className="text-[12px] text-[#567C8E]">
                Tap items below or add a custom off-menu item onto {table.name} ({isSnooker ? 'Snooker' : 'Pool'}).
              </p>
            </div>
          ) : (
            <div className="border border-[#E2F0F9] rounded-[8px] overflow-hidden divide-y divide-[#E2F0F9] bg-[#FFFFFF]">
              {flattenedItems.map((item, idx) => (
                <div
                  key={`${item.orderId}_${idx}`}
                  className="p-3 sm:px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 [@media(hover:hover)]:hover:bg-[#EAF5FC]/70 transition-colors"
                >
                  {/* Item Details */}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[13px] font-semibold text-[#10243A] truncate">
                        {item.name}
                      </span>
                      {item.notes && (
                        <span className="text-[12px] text-[#0F7B4B] bg-[#EAF5FC] px-1.5 py-0.5 rounded-[4px] border border-[#16A765]/25">
                          {item.notes}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 mt-0.5 text-[12px] text-[#567C8E] tabular-nums">
                      <span>{formatINR(item.price)} each</span>
                      <span>·</span>
                      <span className="font-mono flex items-center gap-1">
                        <Clock className="w-3 h-3" aria-hidden="true" />
                        {formatTimeOnly(item.createdAt)}
                      </span>
                    </div>
                  </div>

                  {/* Quantity Controls & Line Total (>= 44x44px hit boxes + 8px gap) */}
                  <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => updateTableOrderItemQty(item.orderId, item.itemIndex, -1)}
                        className="min-w-[44px] min-h-[44px] rounded-[6px] border border-[#E2F0F9] bg-[#FFFFFF] flex items-center justify-center [@media(hover:hover)]:hover:bg-[#EAF5FC] text-[#10243A] transition-colors"
                        title="Decrease quantity"
                        aria-label={`Decrease ${item.name} quantity`}
                      >
                        <Minus className="w-4 h-4" aria-hidden="true" />
                      </button>
                      <span className="w-7 text-center text-[13px] font-mono tabular-nums font-bold text-[#10243A]">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateTableOrderItemQty(item.orderId, item.itemIndex, 1)}
                        className="min-w-[44px] min-h-[44px] rounded-[6px] border border-[#E2F0F9] bg-[#FFFFFF] flex items-center justify-center [@media(hover:hover)]:hover:bg-[#EAF5FC] text-[#10243A] transition-colors"
                        title="Increase quantity"
                        aria-label={`Increase ${item.name} quantity`}
                      >
                        <Plus className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>

                    <span className="w-16 text-right font-mono tabular-nums font-bold text-[13px] text-[#10243A]">
                      {formatINR(item.price * item.quantity)}
                    </span>

                    <button
                      type="button"
                      onClick={() => removeTableOrderItem(item.orderId, item.itemIndex)}
                      className="min-w-[44px] min-h-[44px] rounded-[6px] border border-[#E5485D]/30 bg-[#E5485D]/12 text-[#C53045] [@media(hover:hover)]:hover:bg-[#E5485D] [@media(hover:hover)]:hover:text-white flex items-center justify-center transition-colors"
                      title="Remove item"
                      aria-label={`Remove ${item.name} from table`}
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Fast 1-Tap Add Section */}
        <div className="bg-[#EAF5FC] border border-[#E2F0F9] rounded-[8px] p-3.5 sm:p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <span className="text-[12px] uppercase font-bold tracking-wider text-[#10243A] flex items-center gap-1.5">
              <PlusCircle className="w-4 h-4 text-[#0F7B4B]" aria-hidden="true" /> 1-Tap Add to Table
            </span>

            {/* Category Filter Pills & Search */}
            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                {(['all', 'beverages', 'snacks'] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(cat)}
                    aria-pressed={categoryFilter === cat}
                    className={`min-h-[44px] min-w-[44px] px-3 text-[12px] rounded-[6px] border font-medium transition-colors whitespace-nowrap ${
                      categoryFilter === cat
                        ? 'bg-[#1769AA] border-[#16A765]/50 text-white font-semibold'
                        : 'bg-[#FFFFFF] border-[#E2F0F9] text-[#10243A] [@media(hover:hover)]:hover:bg-[#EAF5FC]'
                    }`}
                  >
                    {cat === 'all' ? 'All' : cat === 'beverages' ? 'Beverages' : 'Snacks'}
                  </button>
                ))}
              </div>

              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#567C8E]" aria-hidden="true" />
                <input
                  id="table-cafe-menu-search"
                  type="search"
                  value={menuSearch}
                  onChange={(e) => setMenuSearch(e.target.value)}
                  placeholder="Search menu..."
                  aria-label="Search café menu items"
                  className="tcn-input pl-9 sm:w-44"
                />
              </div>
            </div>
          </div>

          {/* 1-Tap Item Cards Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 max-h-[210px] overflow-y-auto pr-0.5">
            {availableMenuItems
              .filter((item) => {
                const matchCat = categoryFilter === 'all' || item.category === categoryFilter;
                const matchSearch =
                  !menuSearch.trim() || item.name.toLowerCase().includes(menuSearch.toLowerCase().trim());
                return matchCat && matchSearch;
              })
              .map((item) => {
                const countInTab = flattenedItems
                  .filter((i) => i.name.toLowerCase() === item.name.toLowerCase())
                  .reduce((sum, i) => sum + i.quantity, 0);

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      addItemToTableOrder(table.id, {
                        menuItemId: item.id,
                        name: item.name,
                        price: item.price,
                        quantity: 1,
                      });
                      success(`Added +1 ${item.name} (${formatINR(item.price)})`, 'Item Added');
                    }}
                    className={`min-h-[60px] p-3 rounded-[8px] border text-left flex flex-col justify-between transition-all duration-150 active:scale-[0.98] cursor-pointer ${
                      countInTab > 0
                        ? 'bg-[#EAF5FC] border-[#16A765]/50 shadow-tcn-sm'
                        : 'bg-[#FFFFFF] border-[#E2F0F9] [@media(hover:hover)]:hover:border-[#16A765]/50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-semibold text-[13px] text-[#10243A] leading-tight line-clamp-1">
                        {item.name}
                      </span>
                      {countInTab > 0 && (
                        <span className="bg-[#1769AA] text-[#FFFFFF] text-[12px] font-mono tabular-nums font-bold px-2 py-0.5 rounded-full shrink-0 leading-none">
                          ×{countInTab}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-between mt-1.5 text-[12px]">
                      <span className="font-mono tabular-nums font-bold text-[#0F7B4B]">
                        {formatINR(item.price)}
                      </span>
                      <span className="text-[#0F7B4B] font-semibold flex items-center gap-0.5">
                        <Plus className="w-3.5 h-3.5" aria-hidden="true" /> Tap to Add
                      </span>
                    </div>
                  </button>
                );
              })}
          </div>

          {/* Quick 1-Line Custom Item Row */}
          <div className="pt-3 border-t border-[#E2F0F9]">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <span className="text-[12px] font-semibold text-[#10243A]">Or Add Off-Menu Item:</span>
              <span className="text-[12px] text-[#567C8E]">e.g. Soda, Beverage, Snack</span>
            </div>
            <form onSubmit={handleAddCustom} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <input
                id="table-cafe-custom-name"
                type="text"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="Item Name"
                aria-label="Off-menu custom item name"
                className="tcn-input flex-1"
              />
              <div className="flex items-center gap-2">
                <div className="relative w-28 shrink-0">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[13px] text-[#567C8E] font-mono" aria-hidden="true">₹</span>
                  <input
                    id="table-cafe-custom-price"
                    type="number"
                    inputMode="decimal"
                    min="0"
                    value={customPrice}
                    onChange={(e) => setCustomPrice(e.target.value === '' ? '' : Number(e.target.value))}
                    placeholder="Price"
                    aria-label="Off-menu custom item price"
                    className="tcn-input pl-7 font-mono tabular-nums font-bold"
                  />
                </div>
                <Button type="submit" variant="primary" size="md" icon={<Plus className="w-4 h-4" aria-hidden="true" />} className="flex-1 sm:flex-initial">
                  Add
                </Button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </Modal>
  );
};
