import React, { useState, useMemo, useEffect, useId, useRef } from 'react';
import { Table, TableSession } from '../../types/table.types';
import { MenuItem } from '../../types/cafe.types';
import { useCafe } from '../../context/CafeContext';
import { useAuth } from '../../context/AuthContext';
import { getBranchBillingConfig } from '../../config/branches';
import { getReceiptConfig, onReceiptConfigChange } from '../../utils/receiptStorage';
import { formatINR, formatTimeOnly } from '../../utils/formatters';
import { CafeProductArt } from './CafeProductArt';
import {
  Search,
  SlidersHorizontal,
  LayoutGrid,
  CupSoda,
  Sandwich,
  Plus,
  Minus,
  Trash2,
  ShoppingCart,
  Tag,
  Check,
  ChevronRight,
  Clock,
  Coffee,
  X,
  Zap,
  AlertCircle,
} from 'lucide-react';
import { useToast } from '../../context/ToastContext';

interface TableCafeItemsModalProps {
  table: Table;
  session?: TableSession | null;
  isOpen: boolean;
  onClose: () => void;
}

type ModalCategory = 'all' | 'beverages' | 'snacks';
type SortOption = 'default' | 'price_asc' | 'price_desc';

function formatHourLabel(hour24: number): string {
  const h = ((hour24 % 24) + 24) % 24;
  if (h === 0) return '12 AM';
  if (h === 12) return '12 PM';
  return h < 12 ? `${h} AM` : `${h - 12} PM`;
}

function matchesCategory(item: MenuItem, filter: ModalCategory): boolean {
  if (filter === 'all') return true;
  if (filter === 'beverages') {
    return item.category === 'beverages' || item.category === 'coffee' || item.category === 'shakes';
  }
  return (
    item.category === 'snacks' ||
    item.category === 'sandwiches' ||
    item.category === 'quick_bites' ||
    item.category === 'desserts'
  );
}

export const TableCafeItemsModal: React.FC<TableCafeItemsModalProps> = ({
  table,
  session,
  isOpen,
  onClose,
}) => {
  const {
    menu,
    orders,
    addItemToTableOrder,
    updateTableOrderItemQty,
    removeTableOrderItem,
  } = useCafe();
  const { activeBranch, activeBranchId } = useAuth();
  const { success, warning } = useToast();

  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const filterRef = useRef<HTMLDivElement | null>(null);
  const customInputRef = useRef<HTMLInputElement | null>(null);
  const actionLockRef = useRef(false);

  const [menuSearch, setMenuSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<ModalCategory>('all');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [sortOption, setSortOption] = useState<SortOption>('default');
  const [filterOpen, setFilterOpen] = useState(false);
  const [customExpanded, setCustomExpanded] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customPrice, setCustomPrice] = useState<string>('');
  const [customError, setCustomError] = useState<string | null>(null);
  const [mobilePanel, setMobilePanel] = useState<'menu' | 'order'>('menu');
  const [taxPercent, setTaxPercent] = useState<number>(() => getReceiptConfig().taxPercent || 0);

  // Sync live tax percentage from configured receipt settings
  useEffect(() => {
    if (!isOpen) return;
    setTaxPercent(getReceiptConfig().taxPercent || 0);
    return onReceiptConfigChange((cfg) => setTaxPercent(cfg.taxPercent || 0));
  }, [isOpen]);

  // Reset transient UI state when modal opens
  useEffect(() => {
    if (isOpen) {
      setFilterOpen(false);
      setCustomError(null);
      setMobilePanel('menu');
    }
  }, [isOpen]);

  // Close filter popover on outside click
  useEffect(() => {
    if (!filterOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (filterRef.current && !filterRef.current.contains(e.target as Node)) {
        setFilterOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [filterOpen]);

  // Keyboard Escape, focus trap, and focus restore
  useEffect(() => {
    if (!isOpen) return;
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const container = dialogRef.current;
    if (container && !container.contains(document.activeElement)) {
      const firstInput = container.querySelector<HTMLElement>(
        'input:not([disabled]):not([type="hidden"])'
      );
      const firstBtn = container.querySelector<HTMLElement>('button:not([disabled])');
      (firstInput || firstBtn)?.focus();
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (filterOpen) {
          setFilterOpen(false);
          return;
        }
        onCloseRef.current();
        return;
      }
      if (e.key === 'Tab' && dialogRef.current) {
        const focusables = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        ).filter((el) => el.offsetParent !== null);
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      previousFocusRef.current?.focus?.();
    };
  }, [isOpen, filterOpen]);

  // Lock body scroll while open
  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen]);

  // Focus custom name input when expanded
  useEffect(() => {
    if (customExpanded) {
      setTimeout(() => customInputRef.current?.focus(), 40);
    }
  }, [customExpanded]);

  // Unbilled active orders linked to this session/table
  const linkedOrders = useMemo(() => {
    return orders.filter(
      (o) =>
        !o.isBilled &&
        !o.isDeleted &&
        o.status !== 'cancelled' &&
        (Boolean(session?.linkedCafeOrderIds?.includes(o.id)) || o.tableId === table.id)
    );
  }, [orders, session?.linkedCafeOrderIds, table.id]);

  // Flatten items with parent orderId and index
  const flattenedItems = useMemo(() => {
    const list: {
      orderId: string;
      orderNumber: string;
      itemIndex: number;
      menuItemId: string;
      name: string;
      price: number;
      quantity: number;
      notes?: string;
      createdAt: string;
      menuMatch?: MenuItem;
    }[] = [];

    linkedOrders.forEach((ord) => {
      ord.items.forEach((item, idx) => {
        const menuMatch = menu.find(
          (m) =>
            m.id === item.menuItemId ||
            m.name.toLowerCase().trim() === item.name.toLowerCase().trim()
        );
        list.push({
          orderId: ord.id,
          orderNumber: ord.orderNumber,
          itemIndex: idx,
          menuItemId: item.menuItemId,
          name: item.name,
          price: item.price,
          quantity: item.quantity,
          notes: item.notes,
          createdAt: ord.createdAt,
          menuMatch,
        });
      });
    });

    return list;
  }, [linkedOrders, menu]);

  const totalItemCount = useMemo(
    () => flattenedItems.reduce((sum, i) => sum + i.quantity, 0),
    [flattenedItems]
  );

  // Exact paise-safe subtotal, tax, and total
  const cafeSubtotal = useMemo(() => {
    const paise = flattenedItems.reduce(
      (sum, item) => sum + Math.round(item.price * 100) * item.quantity,
      0
    );
    return paise / 100;
  }, [flattenedItems]);

  const taxAmount = useMemo(() => {
    if (!taxPercent || taxPercent <= 0) return 0;
    return Math.round(cafeSubtotal * (taxPercent / 100) * 100) / 100;
  }, [cafeSubtotal, taxPercent]);

  const grandTotal = useMemo(
    () => Math.round((cafeSubtotal + taxAmount) * 100) / 100,
    [cafeSubtotal, taxAmount]
  );

  // Filter & sort available real menu items
  const displayedMenu = useMemo(() => {
    const q = menuSearch.toLowerCase().trim();
    const list = menu.filter((item) => {
      if (!item.isAvailable || item.isArchived) return false;
      if (!matchesCategory(item, categoryFilter)) return false;
      if (inStockOnly && item.trackStock !== false && (item.stockQuantity ?? 0) <= 0) return false;
      if (q) {
        const hitName = item.name.toLowerCase().includes(q);
        const hitSku = Boolean(item.sku && item.sku.toLowerCase().includes(q));
        const hitDesc = Boolean(item.description && item.description.toLowerCase().includes(q));
        if (!hitName && !hitSku && !hitDesc) return false;
      }
      return true;
    });

    if (sortOption === 'price_asc') return [...list].sort((a, b) => a.price - b.price);
    if (sortOption === 'price_desc') return [...list].sort((a, b) => b.price - a.price);
    return list;
  }, [menu, menuSearch, categoryFilter, inStockOnly, sortOption]);

  const billingCfg = getBranchBillingConfig(activeBranchId);
  const operatingHoursLabel = billingCfg
    ? `${formatHourLabel(billingCfg.operatingStartHour)} – ${formatHourLabel(billingCfg.operatingEndHour)}`
    : '12 PM – 4 AM';

  const hasActiveFilter = inStockOnly || sortOption !== 'default';

  const handleAddMenuItem = (item: MenuItem) => {
    if (actionLockRef.current) return;
    const isOutOfStock = item.trackStock !== false && (item.stockQuantity ?? 0) <= 0;
    if (isOutOfStock) {
      warning(`${item.name} is currently out of stock.`, 'Out of Stock');
      return;
    }
    actionLockRef.current = true;
    try {
      addItemToTableOrder(table.id, {
        menuItemId: item.id,
        name: item.name,
        price: item.price,
        quantity: 1,
      });
      success(`Added +1 ${item.name} (${formatINR(item.price)})`, 'Item Added');
    } finally {
      setTimeout(() => {
        actionLockRef.current = false;
      }, 120);
    }
  };

  const handleIncrementOrderLine = (
    orderId: string,
    itemIndex: number,
    itemName: string,
    menuMatch?: MenuItem
  ) => {
    if (menuMatch && menuMatch.trackStock !== false && (menuMatch.stockQuantity ?? 0) <= 0) {
      warning(`No more ${itemName} available in stock.`, 'Stock Limit');
      return;
    }
    updateTableOrderItemQty(orderId, itemIndex, 1);
  };

  const handleAddCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = customName.trim();
    if (!trimmedName) {
      setCustomError('Please enter an item name (e.g. Soda, Lassi, Extra Dip).');
      warning('Please enter an item name (e.g. Soda, Cigarette).', 'Name Required');
      return;
    }
    const priceNum = Number(customPrice);
    if (customPrice === '' || Number.isNaN(priceNum) || priceNum < 0) {
      setCustomError('Please enter a valid non-negative price in INR.');
      warning('Please enter a valid price in INR.', 'Invalid Price');
      return;
    }
    setCustomError(null);
    addItemToTableOrder(table.id, {
      name: trimmedName,
      price: Math.round(priceNum * 100) / 100,
      quantity: 1,
    });
    success(`Added custom item "${trimmedName}" to ${table.name}`, 'Item Attached');
    setCustomName('');
    setCustomPrice('');
    setCustomExpanded(false);
  };

  if (!isOpen) return null;

  const guestLabel = session?.primaryCustomerName || 'Walk-in Guest';
  const sessionStatusText =
    session?.status === 'paused' ? 'Paused Session' : session ? 'Active Session' : 'Table Order';

  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4 lg:p-6 overflow-hidden">
      {/* Frosted Light-Blue Backdrop */}
      <div
        className="fixed inset-0 bg-[#0B2342]/38 backdrop-blur-[6px] transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Centered Split-Screen Modal Shell (~88% desktop width) */}
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative z-10 w-full sm:w-[95vw] xl:w-[88vw] max-w-[1260px] h-[94dvh] sm:h-[min(850px,90dvh)] bg-[#F8FAFF] border border-[#DCE5F2] rounded-t-[22px] sm:rounded-[22px] shadow-[0_24px_64px_rgba(8,59,120,0.22)] flex flex-col overflow-hidden"
      >
        {/* HEADER */}
        <header className="relative shrink-0 h-[76px] sm:h-[88px] px-4 sm:px-6 border-b border-[#DCE5F2] bg-gradient-to-r from-[#F8FAFF] via-[#F2F7FE] to-[#E5EFFD] flex items-center justify-between gap-3 overflow-hidden">
          {/* Subtle Billiards Studio Artwork on Right */}
          <div className="hidden sm:block absolute inset-y-0 right-0 w-[300px] md:w-[380px] lg:w-[460px] pointer-events-none select-none overflow-hidden">
            <img
              src="/images/cafe/header-billiards.jpg"
              alt=""
              aria-hidden="true"
              className="w-full h-full object-cover object-[86%_46%] scale-[1.08] origin-right opacity-95"
              style={{
                maskImage: 'linear-gradient(90deg, transparent 0%, rgba(0,0,0,0.45) 36%, black 66%, black 100%)',
                WebkitMaskImage:
                  'linear-gradient(90deg, transparent 0%, rgba(0,0,0,0.45) 36%, black 66%, black 100%)',
              }}
            />
          </div>

          {/* Left: BREAK Logo + Divider + Café Orders Title + Session Pill */}
          <div className="relative z-10 flex items-center gap-3 sm:gap-4 min-w-0">
            {/* Brand Mark (Triangle Rack + 8-Ball) */}
            <div className="hidden md:flex items-center gap-2.5 shrink-0">
              <svg viewBox="0 0 48 44" className="w-10 h-9 shrink-0" aria-hidden="true">
                <defs>
                  <linearGradient id="brk-rack-grad" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#E6B87A" />
                    <stop offset="100%" stopColor="#B87A3C" />
                  </linearGradient>
                </defs>
                <path
                  d="M24 3 L45 40 H3 Z"
                  fill="#0B2342"
                  stroke="url(#brk-rack-grad)"
                  strokeWidth="3.2"
                  strokeLinejoin="round"
                />
                <circle cx="24" cy="27" r="10.2" fill="#0B1320" />
                <circle cx="21" cy="22.8" r="2.2" fill="#FFFFFF" opacity="0.28" />
                <circle cx="24" cy="27" r="5" fill="#FFFFFF" />
                <text
                  x="24"
                  y="30.1"
                  textAnchor="middle"
                  fill="#0B1320"
                  fontSize="7.4"
                  fontWeight="800"
                  fontFamily="Inter, Arial, sans-serif"
                >
                  8
                </text>
              </svg>
              <div className="leading-none">
                <div className="text-[19px] font-extrabold tracking-[0.04em] text-[#14243D]">
                  BREAK
                </div>
                <div className="text-[11px] font-medium text-[#64748B] mt-0.5 whitespace-nowrap">
                  The Snook Cafe
                </div>
              </div>
            </div>

            <span className="hidden md:block w-px h-10 bg-[#C7D7EA] shrink-0" aria-hidden="true" />

            {/* Coffee Icon Badge */}
            <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-[12px] bg-[#E5EFFD] border border-[#DCE5F2] shadow-[0_2px_8px_rgba(8,59,120,0.06)] flex items-center justify-center shrink-0">
              <Coffee className="w-5 h-5 text-[#083B78]" aria-hidden="true" />
            </div>

            {/* Title & Guest Meta */}
            <div className="min-w-0">
              <h2
                id={titleId}
                className="text-[18px] sm:text-[22px] font-bold text-[#14243D] tracking-[-0.02em] leading-tight truncate"
              >
                Café Orders
              </h2>
              <p className="text-[12px] sm:text-[13px] text-[#64748B] truncate mt-0.5">
                <span className="font-medium text-[#334155]">{table.name}</span>
                <span className="mx-1.5 text-[#94A3B8]">•</span>
                <span>{guestLabel}</span>
                {session?.primaryCustomerPhone ? (
                  <span className="hidden lg:inline text-[#64748B] font-mono text-[11px] ml-1.5">
                    ({session.primaryCustomerPhone})
                  </span>
                ) : null}
              </p>
            </div>

            {/* Active Session Badge */}
            {session && (
              <span
                className={`hidden sm:inline-flex items-center gap-1.5 ml-2 px-3 py-1 rounded-full text-[12px] font-semibold border whitespace-nowrap shrink-0 shadow-[0_2px_8px_rgba(8,122,72,0.08)] ${
                  session.status === 'paused'
                    ? 'bg-[#FEF3C7] border-[#FDE68A] text-[#92400E]'
                    : 'bg-[#DDF4ED] border-[#B6E6D6] text-[#087A48]'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    session.status === 'paused' ? 'bg-[#D97706]' : 'bg-[#10B981]'
                  }`}
                />
                <span>{sessionStatusText}</span>
                {session.status !== 'paused' && (
                  <Zap className="w-3 h-3 text-[#087A48]" aria-hidden="true" />
                )}
              </span>
            )}
          </div>

          {/* Right: Circular Close Button */}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Café Orders dialog"
            className="relative z-10 w-10 h-10 rounded-full bg-[#FFFFFF] border border-[#DCE5F2] shadow-[0_4px_12px_rgba(20,36,61,0.12)] hover:bg-[#E5EFFD] hover:border-[#1769AA]/35 text-[#14243D] flex items-center justify-center shrink-0 transition-colors"
          >
            <X className="w-4 h-4 stroke-[2.4]" aria-hidden="true" />
          </button>
        </header>

        {/* Mobile / Tablet Panel Switcher (< lg) */}
        <div className="lg:hidden shrink-0 px-3.5 py-2 bg-[#EAF1FC] border-b border-[#DCE5F2] flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMobilePanel('menu')}
            className={`flex-1 min-h-[38px] rounded-[10px] text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
              mobilePanel === 'menu'
                ? 'bg-[#083B78] text-[#FFFFFF] shadow-sm'
                : 'bg-[#FFFFFF] text-[#14243D] border border-[#DCE5F2]'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Menu</span>
          </button>
          <button
            type="button"
            onClick={() => setMobilePanel('order')}
            className={`flex-1 min-h-[38px] rounded-[10px] text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
              mobilePanel === 'order'
                ? 'bg-[#083B78] text-[#FFFFFF] shadow-sm'
                : 'bg-[#FFFFFF] text-[#14243D] border border-[#DCE5F2]'
            }`}
          >
            <ShoppingCart className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Current Order</span>
            <span
              className={`px-1.5 py-0.5 rounded-full text-[11px] font-bold leading-none ${
                mobilePanel === 'order'
                  ? 'bg-[#FFFFFF]/20 text-[#FFFFFF]'
                  : 'bg-[#E5EFFD] text-[#083B78]'
              }`}
            >
              {totalItemCount}
            </span>
          </button>
        </div>

        {/* MAIN SPLIT-SCREEN BODY (68% Menu / 32% Current Order on lg+) */}
        <div className="flex-1 min-h-0 bg-[#EAF1FC]/75 p-3 sm:p-4 lg:p-5 grid grid-cols-1 lg:grid-cols-[minmax(0,68%)_minmax(0,32%)] gap-4 overflow-hidden">
          {/* LEFT SECTION (68%): Search, Categories, 2-Column Product Grid, Custom Item Card */}
          <section
            aria-label="Menu browsing"
            className={`${
              mobilePanel === 'order' ? 'hidden lg:flex' : 'flex'
            } flex-col min-h-0 min-w-0 gap-3`}
          >
            {/* Search Bar + Compact Filter Popover */}
            <div className="flex items-center gap-2.5 shrink-0">
              <div className="relative flex-1 min-w-0">
                <Search
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 w-[18px] h-[18px] text-[#64748B] pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="table-cafe-menu-search"
                  type="search"
                  value={menuSearch}
                  onChange={(e) => setMenuSearch(e.target.value)}
                  placeholder="Search menu items..."
                  aria-label="Search café menu items"
                  className="w-full h-[46px] pl-11 pr-4 rounded-[14px] bg-[#FFFFFF] border border-[#DCE5F2] shadow-[0_2px_10px_rgba(20,36,61,0.04)] text-[14px] text-[#14243D] placeholder:text-[#64748B] focus:outline-none focus:border-[#1769AA] focus:ring-2 focus:ring-[#1769AA]/15 transition-all"
                />
              </div>

              <div className="relative shrink-0" ref={filterRef}>
                <button
                  type="button"
                  onClick={() => setFilterOpen((p) => !p)}
                  aria-label="Filter and sort menu"
                  aria-expanded={filterOpen}
                  className={`w-[46px] h-[46px] rounded-[14px] border flex items-center justify-center transition-colors shadow-[0_2px_10px_rgba(20,36,61,0.04)] relative ${
                    hasActiveFilter || filterOpen
                      ? 'bg-[#083B78] border-[#083B78] text-[#FFFFFF]'
                      : 'bg-[#E5EFFD] border-[#DCE5F2] text-[#14243D] hover:bg-[#DCE9FB]'
                  }`}
                >
                  <SlidersHorizontal className="w-[18px] h-[18px]" aria-hidden="true" />
                  {hasActiveFilter && (
                    <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-[#087A48] ring-2 ring-[#EAF1FC]" />
                  )}
                </button>

                {filterOpen && (
                  <div className="absolute right-0 mt-2 w-56 bg-[#FFFFFF] border border-[#DCE5F2] rounded-[14px] shadow-[0_14px_32px_rgba(8,59,120,0.16)] p-3 z-30 space-y-3">
                    <label className="flex items-center justify-between gap-2 text-[13px] font-medium text-[#14243D] cursor-pointer">
                      <span>In stock only</span>
                      <input
                        type="checkbox"
                        checked={inStockOnly}
                        onChange={(e) => setInStockOnly(e.target.checked)}
                        className="w-4 h-4 rounded accent-[#083B78]"
                      />
                    </label>
                    <div className="border-t border-[#EDF2F9] pt-2.5 space-y-1.5">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                        Sort by
                      </div>
                      {([
                        { id: 'default', label: 'Default Menu Order' },
                        { id: 'price_asc', label: 'Price: Low to High' },
                        { id: 'price_desc', label: 'Price: High to Low' },
                      ] as const).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            setSortOption(opt.id);
                            setFilterOpen(false);
                          }}
                          className={`w-full text-left px-2.5 py-1.5 rounded-[8px] text-[12px] font-medium transition-colors ${
                            sortOption === opt.id
                              ? 'bg-[#E5EFFD] text-[#083B78] font-semibold'
                              : 'text-[#14243D] hover:bg-[#F8FAFF]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                    {hasActiveFilter && (
                      <button
                        type="button"
                        onClick={() => {
                          setInStockOnly(false);
                          setSortOption('default');
                          setFilterOpen(false);
                        }}
                        className="w-full text-center text-[12px] font-semibold text-[#1769AA] hover:underline pt-1"
                      >
                        Reset filters
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Category Selector Pills */}
            <div className="flex flex-nowrap overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden items-center gap-2.5 shrink-0 pb-0.5">
              {([
                { id: 'all', label: 'All Items', icon: LayoutGrid },
                { id: 'beverages', label: 'Beverages', icon: CupSoda },
                { id: 'snacks', label: 'Snacks', icon: Sandwich },
              ] as const).map(({ id, label, icon: Icon }) => {
                const selected = categoryFilter === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setCategoryFilter(id)}
                    aria-pressed={selected}
                    className={`h-[42px] px-4 sm:px-5 rounded-full inline-flex items-center gap-2 text-[13px] sm:text-[14px] font-semibold whitespace-nowrap shrink-0 transition-all ${
                      selected
                        ? 'bg-[#083B78] text-[#FFFFFF] shadow-[0_6px_16px_rgba(8,59,120,0.22)] border border-[#083B78]'
                        : 'bg-[#FFFFFF] text-[#14243D] border border-[#DCE5F2] hover:border-[#1769AA]/45 hover:bg-[#F8FAFF]'
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 ${selected ? 'text-[#FFFFFF]' : 'text-[#083B78]'}`}
                      aria-hidden="true"
                    />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>

            {/* Independently Scrollable 2-Column Product Grid */}
            <div className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-3 pb-1">
              {displayedMenu.length === 0 ? (
                <div className="bg-[#FFFFFF] border border-dashed border-[#DCE5F2] rounded-[16px] p-10 text-center space-y-2">
                  <Coffee className="w-8 h-8 text-[#94A3B8] mx-auto" aria-hidden="true" />
                  <p className="text-[14px] font-semibold text-[#14243D]">No matching menu items</p>
                  <p className="text-[12px] text-[#64748B]">
                    Try clearing your search or add an off-menu item below.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {displayedMenu.map((item) => {
                    const matchedLines = flattenedItems.filter(
                      (i) =>
                        i.menuItemId === item.id ||
                        i.name.toLowerCase().trim() === item.name.toLowerCase().trim()
                    );
                    const countInTab = matchedLines.reduce((sum, i) => sum + i.quantity, 0);
                    const primaryLine = matchedLines[0];
                    const stockQty = item.stockQuantity ?? 0;
                    const outOfStock = item.trackStock !== false && stockQty <= 0;
                    const lowStock =
                      !outOfStock &&
                      item.trackStock !== false &&
                      stockQty <= (item.minStockThreshold ?? 5);

                    return (
                      <div
                        key={item.id}
                        className={`min-h-[96px] rounded-[16px] bg-[#FFFFFF] border p-3 sm:p-3.5 flex items-center justify-between gap-3 transition-all ${
                          countInTab > 0
                            ? 'border-[#1769AA]/45 shadow-[0_6px_18px_rgba(8,59,120,0.09)] ring-1 ring-[#1769AA]/12'
                            : outOfStock
                            ? 'border-[#DCE5F2] opacity-65'
                            : 'border-[#DCE5F2] shadow-[0_4px_14px_rgba(20,36,61,0.045)] hover:border-[#B6CBE7] hover:shadow-[0_6px_18px_rgba(8,59,120,0.08)]'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <CafeProductArt
                            id={item.id}
                            name={item.name}
                            category={item.category}
                            imageUrl={item.imageUrl}
                            size="md"
                          />
                          <div className="min-w-0 flex-1">
                            <h3 className="text-[14px] sm:text-[15px] font-semibold text-[#14243D] leading-snug line-clamp-2">
                              {item.name}
                            </h3>
                            <div className="flex items-center gap-2 mt-1 flex-wrap">
                              <span className="text-[16px] sm:text-[17px] font-bold text-[#087A48] tabular-nums leading-none">
                                {formatINR(item.price)}
                              </span>
                              {outOfStock && (
                                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#FEE2E2] text-[#B91C1C]">
                                  Out of stock
                                </span>
                              )}
                              {lowStock && (
                                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#FEF3C7] text-[#92400E]">
                                  {stockQty} left
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Right Action: Add + pill OR subtle inline qty controls */}
                        {countInTab > 0 && primaryLine ? (
                          <div className="flex items-center gap-1 shrink-0">
                            <div className="inline-flex items-center h-[36px] rounded-full bg-[#F1F6FE] border border-[#DCE5F2] px-1 gap-0.5">
                              <button
                                type="button"
                                onClick={() =>
                                  updateTableOrderItemQty(
                                    primaryLine.orderId,
                                    primaryLine.itemIndex,
                                    -1
                                  )
                                }
                                aria-label={`Decrease ${item.name} quantity`}
                                className="w-7 h-7 rounded-full hover:bg-[#FFFFFF] text-[#14243D] flex items-center justify-center transition-colors"
                              >
                                <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                              <span className="min-w-[20px] text-center text-[13px] font-bold text-[#14243D] tabular-nums">
                                {countInTab}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  handleIncrementOrderLine(
                                    primaryLine.orderId,
                                    primaryLine.itemIndex,
                                    item.name,
                                    item
                                  )
                                }
                                aria-label={`Increase ${item.name} quantity`}
                                className="w-7 h-7 rounded-full hover:bg-[#FFFFFF] text-[#083B78] flex items-center justify-center transition-colors"
                              >
                                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                removeTableOrderItem(primaryLine.orderId, primaryLine.itemIndex)
                              }
                              aria-label={`Remove ${item.name}`}
                              title={`Remove ${item.name}`}
                              className="w-7 h-7 rounded-full hover:bg-[#FEE2E2] text-[#DC2626] flex items-center justify-center transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={outOfStock}
                            onClick={() => handleAddMenuItem(item)}
                            className="h-[38px] px-4 rounded-full bg-[#083B78] hover:bg-[#1769AA] active:scale-[0.97] disabled:bg-[#CBD5E1] disabled:cursor-not-allowed text-[#FFFFFF] text-[13px] font-semibold inline-flex items-center gap-1.5 shadow-[0_4px_12px_rgba(8,59,120,0.2)] transition-all shrink-0 whitespace-nowrap"
                          >
                            <span>Add</span>
                            <Plus className="w-3.5 h-3.5 stroke-[2.6]" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Warm Cream Custom Item Card */}
            <div className="shrink-0 relative overflow-hidden rounded-[16px] bg-[#F9EFE3] border border-[#ECDEC9] shadow-[0_3px_10px_rgba(120,82,36,0.06)]">
              {/* Subtle cup watermark artwork */}
              <svg
                viewBox="0 0 80 80"
                className="absolute right-12 -bottom-2 w-20 h-20 text-[#E6D4BC] pointer-events-none select-none opacity-80"
                aria-hidden="true"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M52 10 L44 26" />
                <path d="M24 26 H58 L53 68 H29 Z" />
                <path d="M21 26 H61" />
                <path d="M26 42 Q41 38 56 42" />
              </svg>

              {!customExpanded ? (
                <button
                  type="button"
                  onClick={() => {
                    setCustomError(null);
                    setCustomExpanded(true);
                  }}
                  className="relative z-10 w-full px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#F5E6D3]/60 transition-colors"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <span className="w-11 h-11 rounded-full border-2 border-dashed border-[#8A7D6B] flex items-center justify-center text-[#14243D] shrink-0 bg-[#FFFFFF]/40">
                      <Plus className="w-5 h-5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-[15px] font-bold text-[#14243D] leading-snug">
                        Add Custom Item
                      </div>
                      <div className="text-[12px] text-[#64748B] truncate">
                        For items not available in the menu
                      </div>
                    </div>
                  </div>
                  <ChevronRight className="w-5 h-5 text-[#14243D] shrink-0" aria-hidden="true" />
                </button>
              ) : (
                <form
                  onSubmit={handleAddCustom}
                  className="relative z-10 p-3.5 sm:px-4 sm:py-3.5 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-bold text-[#14243D] inline-flex items-center gap-1.5">
                      <Plus className="w-4 h-4 text-[#083B78]" aria-hidden="true" />
                      Add Custom Off-Menu Item
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setCustomExpanded(false);
                        setCustomError(null);
                      }}
                      className="text-[12px] font-medium text-[#64748B] hover:text-[#14243D]"
                    >
                      Cancel
                    </button>
                  </div>
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                    <input
                      ref={customInputRef}
                      id="table-cafe-custom-name"
                      type="text"
                      value={customName}
                      onChange={(e) => {
                        setCustomName(e.target.value);
                        if (customError) setCustomError(null);
                      }}
                      placeholder="Item name (e.g. Soda, Lassi, Extra Dip)"
                      aria-label="Off-menu custom item name"
                      className="flex-1 h-[40px] px-3.5 rounded-[10px] bg-[#FFFFFF] border border-[#E2D2BC] text-[13px] text-[#14243D] placeholder:text-[#64748B] focus:outline-none focus:border-[#083B78]"
                    />
                    <div className="flex items-center gap-2">
                      <div className="relative w-28 shrink-0">
                        <span
                          className="absolute left-3 top-1/2 -translate-y-1/2 text-[13px] text-[#64748B] font-semibold"
                          aria-hidden="true"
                        >
                          ₹
                        </span>
                        <input
                          id="table-cafe-custom-price"
                          type="number"
                          inputMode="decimal"
                          min="0"
                          step="any"
                          value={customPrice}
                          onChange={(e) => {
                            setCustomPrice(e.target.value);
                            if (customError) setCustomError(null);
                          }}
                          placeholder="Price"
                          aria-label="Off-menu custom item price"
                          className="w-full h-[40px] pl-7 pr-3 rounded-[10px] bg-[#FFFFFF] border border-[#E2D2BC] text-[13px] font-bold text-[#087A48] tabular-nums placeholder:text-[#64748B] placeholder:font-normal focus:outline-none focus:border-[#083B78]"
                        />
                      </div>
                      <button
                        type="submit"
                        className="flex-1 sm:flex-initial h-[40px] px-4 rounded-[10px] bg-[#083B78] hover:bg-[#1769AA] text-[#FFFFFF] text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 shadow-sm transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Add</span>
                      </button>
                    </div>
                  </div>
                  {customError && (
                    <div className="flex items-center gap-1.5 text-[12px] font-medium text-[#B91C1C]">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>{customError}</span>
                    </div>
                  )}
                </form>
              )}
            </div>
          </section>

          {/* RIGHT SECTION (32%): Dedicated White Current Order Panel */}
          <aside
            aria-label="Current order summary"
            className={`${
              mobilePanel === 'menu' ? 'hidden lg:flex' : 'flex'
            } flex-col min-h-0 min-w-0 bg-[#FFFFFF] border border-[#DCE5F2] rounded-[20px] shadow-[0_8px_28px_rgba(8,59,120,0.08)] overflow-hidden`}
          >
            {/* Order Header */}
            <div className="shrink-0 px-4 sm:px-5 py-4 border-b border-[#EDF2F9] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <ShoppingCart className="w-5 h-5 text-[#14243D] shrink-0" aria-hidden="true" />
                <h3 className="text-[17px] sm:text-[18px] font-bold text-[#14243D] tracking-[-0.015em] truncate">
                  Current Order
                </h3>
              </div>
              <span className="px-2.5 py-1 rounded-[8px] bg-[#E5EFFD] border border-[#DCE5F2] text-[#14243D] text-[12px] font-semibold tabular-nums whitespace-nowrap shrink-0">
                {totalItemCount} {totalItemCount === 1 ? 'Item' : 'Items'}
              </span>
            </div>

            {/* Scrollable Order Items List */}
            <div className="flex-1 min-h-0 overflow-y-auto px-4 divide-y divide-[#EDF2F9]">
              {flattenedItems.length === 0 ? (
                <div className="h-full min-h-[160px] flex flex-col items-center justify-center text-center py-8 px-4">
                  <div className="w-12 h-12 rounded-full bg-[#E5EFFD]/70 text-[#1769AA] flex items-center justify-center mb-3">
                    <ShoppingCart className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <p className="text-[14px] font-semibold text-[#14243D]">No items added yet</p>
                  <p className="text-[12px] text-[#64748B] mt-1 max-w-[200px]">
                    Tap Add on any menu item or add a custom item for {table.name}.
                  </p>
                </div>
              ) : (
                flattenedItems.map((item, idx) => (
                  <div
                    key={`${item.orderId}_${item.itemIndex}_${idx}`}
                    className="py-3.5 flex items-center justify-between gap-2.5"
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <CafeProductArt
                        id={item.menuItemId}
                        name={item.name}
                        category={item.menuMatch?.category}
                        imageUrl={item.menuMatch?.imageUrl}
                        size="sm"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-[14px] font-semibold text-[#14243D] leading-snug truncate">
                          {item.name}
                        </div>
                        <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                          <span className="text-[13px] font-bold text-[#087A48] tabular-nums">
                            {formatINR(item.price)}
                          </span>
                          <span className="text-[10px] text-[#94A3B8] font-mono">
                            • {formatTimeOnly(item.createdAt)}
                          </span>
                        </div>
                        {item.notes && (
                          <div className="text-[11px] text-[#1769AA] truncate mt-0.5">
                            {item.notes}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => updateTableOrderItemQty(item.orderId, item.itemIndex, -1)}
                        aria-label={`Decrease ${item.name} quantity`}
                        title="Decrease quantity"
                        className="w-7 h-7 rounded-full border border-[#DCE5F2] bg-[#F8FAFF] hover:bg-[#E5EFFD] text-[#14243D] flex items-center justify-center transition-colors"
                      >
                        <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                      <span className="w-6 text-center text-[14px] font-bold text-[#14243D] tabular-nums">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          handleIncrementOrderLine(
                            item.orderId,
                            item.itemIndex,
                            item.name,
                            item.menuMatch
                          )
                        }
                        aria-label={`Increase ${item.name} quantity`}
                        title="Increase quantity"
                        className="w-7 h-7 rounded-full border border-[#DCE5F2] bg-[#F8FAFF] hover:bg-[#E5EFFD] text-[#14243D] flex items-center justify-center transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeTableOrderItem(item.orderId, item.itemIndex)}
                        aria-label={`Remove ${item.name} from table`}
                        title="Remove item"
                        className="ml-0.5 w-7 h-7 rounded-full hover:bg-[#FEE2E2] text-[#DC2626] flex items-center justify-center transition-colors"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Bottom Summary + Total Highlight + Done & Save */}
            <div className="shrink-0 p-4 pt-3.5 border-t border-[#EDF2F9] bg-[#FFFFFF] space-y-3">
              <div className="space-y-1.5 text-[14px]">
                <div className="flex items-center justify-between text-[#64748B]">
                  <span>Subtotal</span>
                  <span className="font-semibold text-[#14243D] tabular-nums">
                    {formatINR(cafeSubtotal, true)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[#64748B]">
                  <span>Tax ({taxPercent}%)</span>
                  <span className="font-semibold text-[#14243D] tabular-nums">
                    {formatINR(taxAmount, true)}
                  </span>
                </div>
              </div>

              {/* Mint Total Amount Highlight */}
              <div className="rounded-[12px] bg-[#DDF4ED] border border-[#BDE7D8] px-3.5 py-3 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-[14px] font-bold text-[#14243D]">
                  <Tag className="w-4 h-4 text-[#087A48]" aria-hidden="true" />
                  <span>Total Amount</span>
                </span>
                <span className="text-[20px] font-extrabold text-[#087A48] tabular-nums tracking-tight">
                  {formatINR(grandTotal, true)}
                </span>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="w-full h-[52px] px-5 rounded-[14px] bg-gradient-to-b from-[#0C4C97] to-[#083B78] hover:from-[#1769AA] hover:to-[#0C4C97] active:scale-[0.99] text-[#FFFFFF] font-bold text-[15px] shadow-[0_8px_20px_rgba(8,59,120,0.28)] flex items-center justify-between transition-all"
              >
                <Check className="w-5 h-5 stroke-[2.6] shrink-0" aria-hidden="true" />
                <span>Done &amp; Save</span>
                <ChevronRight className="w-5 h-5 opacity-80 shrink-0" aria-hidden="true" />
              </button>
            </div>
          </aside>
        </div>

        {/* Mobile / Tablet Pinned Total & Checkout Bar (< lg when browsing Menu) */}
        {mobilePanel === 'menu' && (
          <div className="lg:hidden shrink-0 px-3.5 py-2.5 pb-[max(env(safe-area-inset-bottom,0px),10px)] bg-[#FFFFFF] border-t border-[#DCE5F2] flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setMobilePanel('order')}
              className="text-left min-w-0"
            >
              <div className="text-[11px] font-medium text-[#64748B]">
                {totalItemCount} {totalItemCount === 1 ? 'Item' : 'Items'} • Tap to review
              </div>
              <div className="text-[17px] font-extrabold text-[#087A48] tabular-nums leading-tight">
                {formatINR(grandTotal, true)}
              </div>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="h-[42px] px-4 rounded-[12px] bg-[#083B78] hover:bg-[#1769AA] text-[#FFFFFF] text-[13px] font-bold inline-flex items-center gap-1.5 shrink-0 shadow-[0_6px_14px_rgba(8,59,120,0.24)]"
            >
              <Check className="w-4 h-4 stroke-[2.5]" aria-hidden="true" />
              <span>Done &amp; Save</span>
            </button>
          </div>
        )}

        {/* Understated Modal Footer (Desktop) */}
        <footer className="hidden lg:flex shrink-0 h-[46px] px-6 border-t border-[#DCE5F2] bg-gradient-to-r from-[#F8FAFF] via-[#F2F7FE] to-[#E9F2FC] items-center justify-between text-[12px] text-[#64748B]">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 font-medium text-[#475569]">
              <Clock className="w-3.5 h-3.5 text-[#64748B]" aria-hidden="true" />
              {operatingHoursLabel}
            </span>
            <span className="text-[#CBD5E1]" aria-hidden="true">|</span>
            <span className="font-medium text-[#475569]">{activeBranch.shortName} Branch</span>
          </div>
          <div
            className="text-[14px] text-[#14243D] font-semibold tracking-[0.01em] italic"
            style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}
          >
            Good Games. Great Food.
          </div>
        </footer>
      </div>
    </div>
  );
};
