import React, { useState } from 'react';
import { useCafe } from '../../context/CafeContext';
import { useBilling } from '../../context/BillingContext';
import { useAuth } from '../../context/AuthContext';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { formatDateTime, formatINR } from '../../utils/formatters';
import { ChefHat, CheckCircle2, Clock, Flame, BellRing, Receipt, Trash2 } from 'lucide-react';
import { CafeOrder, KitchenStatus } from '../../types/cafe.types';
import { KitchenOrdersSkeleton } from '../../components/ui/Skeleton';
import { SettleCafeBillModal } from './SettleCafeBillModal';
import { InvoiceReceipt } from '../billing/InvoiceReceipt';
import { AdminDeleteConfirmModal } from '../../components/ui/AdminDeleteConfirmModal';

export const KitchenOrdersView: React.FC = () => {
  const { orders, updateOrderStatus, softDeleteOrder, isLoading } = useCafe();
  const { activeBillModal, setActiveBillModal } = useBilling();
  const { currentUser } = useAuth();
  const [mobileStage, setMobileStage] = useState<KitchenStatus | 'all'>('all');
  const [orderToSettle, setOrderToSettle] = useState<CafeOrder | null>(null);
  const [deletingOrder, setDeletingOrder] = useState<CafeOrder | null>(null);

  if (isLoading && orders.length === 0) {
    return <KitchenOrdersSkeleton />;
  }

  const activeOrders = orders.filter((o) => !o.isDeleted);

  const columns: { id: KitchenStatus; title: string; icon: React.ReactNode; color: string }[] = [
    {
      id: 'pending',
      title: 'New Tickets',
      icon: <BellRing className="w-4 h-4 text-[#4ADE80]" />,
      color: 'bg-[#161B19] border-[#26302C]',
    },
    {
      id: 'cooking',
      title: 'Preparing',
      icon: <Flame className="w-4 h-4 text-[#4ADE80]" />,
      color: 'bg-[#161B19] border-[#26302C]',
    },
    {
      id: 'ready',
      title: 'Ready for Service',
      icon: <CheckCircle2 className="w-4 h-4 text-[#0D9926]" />,
      color: 'bg-[#161B19] border-[#26302C]',
    },
    {
      id: 'served',
      title: 'Served to Guest',
      icon: <Clock className="w-4 h-4 text-[#9AA8A1]" />,
      color: 'bg-[#1D2421] border-[#26302C]',
    },
  ];

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-lg sm:text-xl font-medium text-[#F1F5F3] flex items-center gap-2">
          <ChefHat className="w-5 h-5 text-[#4ADE80]" /> Kitchen Order Ticket (KOT) Display
        </h2>
        <p className="text-xs text-[#9AA8A1] mt-0.5">
          Real-time kitchen display unit (KDU) for stewards and culinary team
        </p>
      </div>

      {/* Mobile Stage Selector */}
      <div className="md:hidden flex flex-wrap items-center gap-2 max-w-full">
        <button
          type="button"
          onClick={() => setMobileStage('all')}
          className={`min-h-[44px] px-3 py-1.5 rounded-[6px] text-xs font-medium whitespace-nowrap transition-colors ${
            mobileStage === 'all'
              ? 'bg-[#155D43] text-[#F1F5F3]'
              : 'bg-[#161B19] text-[#F1F5F3] border border-[#26302C]'
          }`}
        >
          All Tickets ({activeOrders.length})
        </button>
        {columns.map((col) => {
          const count = activeOrders.filter((o) => o.status === col.id).length;
          return (
            <button
              key={col.id}
              type="button"
              onClick={() => setMobileStage(col.id)}
              className={`min-h-[44px] px-3 py-1.5 rounded-[6px] text-xs font-medium whitespace-nowrap transition-colors ${
                mobileStage === col.id
                  ? 'bg-[#155D43] text-[#F1F5F3]'
                  : 'bg-[#161B19] text-[#F1F5F3] border border-[#26302C]'
              }`}
            >
              {col.title} ({count})
            </button>
          );
        })}
      </div>

      {/* Kanban Board Columns */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 sm:gap-6 items-start">
        {columns.map((col) => {
          const colOrders = activeOrders.filter((o) => o.status === col.id);
          const isVisibleOnMobile = mobileStage === 'all' || mobileStage === col.id;

          return (
            <div
              key={col.id}
              className={`border ${col.color} rounded-[8px] p-4 flex flex-col min-h-[400px] sm:min-h-[500px] shadow-[0px_2px_8px_rgba(0,0,0,0.08)] ${
                isVisibleOnMobile ? 'flex' : 'hidden md:flex'
              }`}
            >
              {/* Column Header */}
              <div className="flex items-center justify-between pb-3 mb-3 border-b border-[#26302C] px-1">
                <div className="flex items-center gap-2 font-semibold text-xs text-[#F1F5F3] uppercase tracking-wider">
                  {col.icon}
                  <span>{col.title}</span>
                </div>
                <span className="text-xs font-mono font-bold bg-[#1D2421] border border-[#26302C] px-2 py-0.5 rounded-[6px] text-[#F1F5F3]">
                  {colOrders.length}
                </span>
              </div>

              {/* Order Cards */}
              <div className="space-y-3 flex-1 overflow-y-auto max-h-[650px] pr-1">
                {colOrders.length === 0 ? (
                  <div className="h-32 flex items-center justify-center text-center text-xs text-[#9AA8A1]">
                    No tickets in this state
                  </div>
                ) : (
                  colOrders.map((order) => (
                    <div
                      key={order.id}
                      className="bg-[#FCFCFD] border border-[#26302C] rounded-[6px] p-4 space-y-3"
                    >
                      {/* Ticket Meta */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[#F1F5F3] font-mono tabular-nums flex items-center gap-2 flex-wrap">
                            <span>{order.orderNumber}</span>
                            {order.tableName ? (
                              <Badge variant="amber" size="sm">
                                {order.tableName}
                              </Badge>
                            ) : (
                              <Badge variant="slate" size="sm">
                                Takeaway
                              </Badge>
                            )}
                          </div>
                          <div className="text-[12px] text-[#9AA8A1] font-medium mt-0.5 truncate">
                            {order.customerName}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-[12px] text-[#9AA8A1] font-mono tabular-nums">
                            {formatDateTime(order.createdAt).split(',')[1]}
                          </span>
                          <button
                            type="button"
                            onClick={() => setDeletingOrder(order)}
                            aria-label={`Delete order ${order.orderNumber}`}
                            className="min-w-[44px] min-h-[44px] rounded-[6px] hover:bg-[#EF4444]/12 text-[#9AA8A1] hover:text-[#FCA5A5] flex items-center justify-center transition-colors"
                            title="Delete order ticket (Admin PIN required)"
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                        </div>
                      </div>

                      {/* Items List */}
                      <div className="space-y-1.5 py-2 border-y border-[#26302C] text-xs">
                        {order.items.map((item, idx) => (
                          <div key={idx} className="flex justify-between items-start gap-2">
                            <span className="text-[#F1F5F3]">
                              <strong className="font-mono font-medium mr-1">{item.quantity}x</strong>{' '}
                              {item.name}
                            </span>
                            {item.notes && (
                              <span className="text-[12px] text-[#4ADE80] font-normal shrink-0">
                                ({item.notes})
                              </span>
                            )}
                          </div>
                        ))}
                      </div>

                      {/* Transition Action Buttons */}
                      <div className="space-y-2 pt-1">
                        <div className="flex gap-2">
                          {order.status === 'pending' && (
                            <Button
                              variant="secondary"
                              size="sm"
                              className="w-full text-xs font-normal"
                              onClick={() => updateOrderStatus(order.id, 'cooking')}
                            >
                              Start Cooking
                            </Button>
                          )}

                          {order.status === 'cooking' && (
                            <Button
                              variant="primary"
                              size="sm"
                              className="w-full text-xs font-medium"
                              onClick={() => updateOrderStatus(order.id, 'ready')}
                            >
                              Mark Ready
                            </Button>
                          )}

                          {order.status === 'ready' && (
                            <Button
                              variant="primary"
                              size="sm"
                              className="w-full text-xs font-medium bg-[#155D43] hover:bg-[#1B7354] border-transparent text-white"
                              onClick={() => updateOrderStatus(order.id, 'served')}
                            >
                              Confirm Served
                            </Button>
                          )}

                          {order.status === 'served' && (
                            <div className="text-[12px] text-[#4ADE80] font-semibold flex items-center justify-center w-full py-1.5">
                              <CheckCircle2 className="w-4 h-4 mr-1 text-[#4ADE80]" aria-hidden="true" /> Served
                            </div>
                          )}
                        </div>

                        {/* Separate Snacks & Drinks Customer Bill Generation */}
                        {(!order.tableName || order.destination === 'counter' || order.destination === 'takeaway') && (
                          order.isBilled ? (
                            <div className="text-[12px] font-mono text-[#4ADE80] font-semibold text-center bg-[#155D43]/25 border border-[#22C55E]/30 py-1.5 rounded-[6px]">
                              ✓ Bill Settled
                            </div>
                          ) : (
                            <Button
                              variant="secondary"
                              size="sm"
                              className="w-full text-xs font-semibold text-[#4ADE80] border-[#22C55E]/35 hover:bg-[#1D2421]"
                              onClick={() => setOrderToSettle(order)}
                              icon={<Receipt className="w-3.5 h-3.5 text-[#4ADE80]" aria-hidden="true" />}
                            >
                              Generate Bill ({formatINR(order.subtotal)})
                            </Button>
                          )
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Standalone Cafe Bill Settlement Modal */}
      {orderToSettle && (
        <SettleCafeBillModal
          isOpen={!!orderToSettle}
          onClose={() => setOrderToSettle(null)}
          order={orderToSettle}
          onSuccess={() => setOrderToSettle(null)}
        />
      )}

      {/* Thermal Invoice Receipt */}
      <InvoiceReceipt
        bill={activeBillModal}
        isOpen={!!activeBillModal}
        onClose={() => setActiveBillModal(null)}
      />

      {/* Soft Delete Order Confirm Modal */}
      {deletingOrder && (
        <AdminDeleteConfirmModal
          isOpen={!!deletingOrder}
          onClose={() => setDeletingOrder(null)}
          title={`Delete Order ${deletingOrder.orderNumber}`}
          entityType="order"
          itemDetails={`Order ${deletingOrder.orderNumber} · ${deletingOrder.customerName || 'Guest'} · ${formatINR(deletingOrder.subtotal)}`}
          onConfirm={async (reason, pin) => {
            return await softDeleteOrder(
              deletingOrder.id,
              reason,
              pin,
              currentUser?.name || 'Administrator'
            );
          }}
        />
      )}
    </div>
  );
};
