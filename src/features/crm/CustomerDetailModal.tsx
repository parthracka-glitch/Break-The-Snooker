/* Brex Design System – High Contrast, Geometric Inter, Deep Green & Subtle Orange, Solid Surfaces */

import React from 'react';
import { Customer } from '../../types/customer.types';
import { Modal } from '../../components/ui/Modal';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { useCustomers } from '../../context/CustomerContext';
import { MEMBERSHIP_BENEFITS } from '../../data/initialCustomers';
import { formatINR, formatDateTime } from '../../utils/formatters';
import { Phone, Mail, History, Star } from 'lucide-react';

interface CustomerDetailModalProps {
  customer: Customer | null;
  isOpen: boolean;
  onClose: () => void;
}

export const CustomerDetailModal: React.FC<CustomerDetailModalProps> = ({
  customer,
  isOpen,
  onClose,
}) => {
  const { walletTransactions } = useCustomers();

  if (!customer) return null;

  const tierBenefit = MEMBERSHIP_BENEFITS[customer.tier];
  const customerTxns = walletTransactions.filter((tx) => tx.customerId === customer.id);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={customer.name}
      subtitle={`Member ID: ${customer.id} · Member since ${customer.memberSince}`}
      maxWidth="lg"
      footer={
        <div className="flex justify-end w-full">
          <Button variant="secondary" size="md" onClick={onClose} className="w-full sm:w-auto">
            Close Profile
          </Button>
        </div>
      }
    >
      <div className="space-y-6">
        {/* Profile Card Summary */}
        <div className="bg-[#161B19] border border-[#26302C] rounded-[8px] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-[0px_2px_8px_rgba(0,0,0,0.08)]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-12 h-12 rounded-[6px] bg-[#0E1110] text-white flex items-center justify-center font-bold text-base shrink-0">
              {customer.name.substring(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-[16px] font-medium text-[#F1F5F3]">{customer.name}</h3>
                <Badge variant="blue" size="sm">
                  {tierBenefit?.label || customer.tier.toUpperCase()}
                </Badge>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-[12px] text-[#9AA8A1] mt-1">
                <span className="flex items-center gap-1 font-mono tabular-nums">
                  <Phone className="w-3.5 h-3.5 text-[#9AA8A1]" aria-hidden="true" /> {customer.phone}
                </span>
                {customer.email && (
                  <span className="flex items-center gap-1 truncate">
                    <Mail className="w-3.5 h-3.5 text-[#9AA8A1] shrink-0" aria-hidden="true" /> {customer.email}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="bg-[#1D2421] px-4 py-2 rounded-[6px] text-left sm:text-right border border-[#26302C] shrink-0">
            <div className="text-[12px] text-[#9AA8A1] uppercase font-semibold">Prepaid Balance</div>
            <div className="text-lg font-mono tabular-nums font-bold text-[#4ADE80]">
              {formatINR(customer.walletBalance)}
            </div>
          </div>
        </div>

        {/* Tier Privileges */}
        <div className="p-4 bg-[#155D43]/24 border border-[#22C55E]/25 rounded-[8px] flex flex-wrap items-center justify-between gap-2 text-[12px]">
          <div className="flex items-center gap-2">
            <Star className="w-4 h-4 text-[#4ADE80] fill-current shrink-0" aria-hidden="true" />
            <div>
              <span className="font-semibold text-[#F1F5F3]">Tier Benefits: </span>
              <span className="text-[#F1F5F3]">
                {tierBenefit?.tableDiscountPercent}% OFF Table Rates · {tierBenefit?.cafeDiscountPercent}% OFF Café Menu
              </span>
            </div>
          </div>
          <span className="text-[12px] text-[#4ADE80] font-bold">Automatic Discount</span>
        </div>

        {/* Play History & Stats */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 text-center">
          <div className="bg-[#161B19] border border-[#26302C] p-3.5 rounded-[8px] shadow-[0px_2px_8px_rgba(0,0,0,0.04)]">
            <div className="text-[12px] text-[#9AA8A1] uppercase font-semibold">Total Visits</div>
            <div className="text-base font-mono tabular-nums font-bold text-[#F1F5F3] mt-0.5">
              {customer.totalVisits} sessions
            </div>
          </div>
          <div className="bg-[#161B19] border border-[#26302C] p-3.5 rounded-[8px] shadow-[0px_2px_8px_rgba(0,0,0,0.04)]">
            <div className="text-[12px] text-[#9AA8A1] uppercase font-semibold">Lifetime Spend</div>
            <div className="text-base font-mono tabular-nums font-bold text-[#F1F5F3] mt-0.5">
              {formatINR(customer.totalSpent)}
            </div>
          </div>
          <div className="bg-[#161B19] border border-[#26302C] p-3.5 rounded-[8px] shadow-[0px_2px_8px_rgba(0,0,0,0.04)]">
            <div className="text-[12px] text-[#9AA8A1] uppercase font-semibold">Preferred Game</div>
            <div className="text-base font-medium capitalize text-[#F1F5F3] mt-0.5">
              {customer.preferredGame}
            </div>
          </div>
          <div className="bg-[#161B19] border border-[#26302C] p-3.5 rounded-[8px] shadow-[0px_2px_8px_rgba(0,0,0,0.04)]">
            <div className="text-[12px] text-[#9AA8A1] uppercase font-semibold">Last Visited</div>
            <div className="text-base font-mono tabular-nums text-[#F1F5F3] mt-0.5 font-bold">
              {customer.lastVisit || 'Today'}
            </div>
          </div>
        </div>

        {/* Member Notes */}
        {customer.notes && (
          <div>
            <div className="text-[12px] font-semibold text-[#F1F5F3] mb-1">Equipment &amp; Player Notes</div>
            <div className="bg-[#1D2421] border border-[#26302C] rounded-[6px] p-3 text-[12px] text-[#F1F5F3] leading-relaxed">
              {customer.notes}
            </div>
          </div>
        )}

        {/* Wallet Ledger History */}
        <div>
          <div className="text-[12px] font-semibold text-[#F1F5F3] mb-2 flex items-center gap-1.5">
            <History className="w-3.5 h-3.5 text-[#9AA8A1]" aria-hidden="true" /> Recent Wallet Activity
          </div>
          <div className="bg-[#161B19] border border-[#26302C] rounded-[8px] overflow-hidden max-h-40 overflow-y-auto shadow-[0px_2px_8px_rgba(0,0,0,0.04)]">
            {customerTxns.length === 0 ? (
              <div className="p-4 text-center text-[12px] text-[#9AA8A1]">
                No recent wallet credits or debits recorded.
              </div>
            ) : (
              <table className="w-full text-left text-[12px]">
                <tbody className="divide-y divide-[#232B28] text-[#F1F5F3]">
                  {customerTxns.map((txn) => (
                    <tr key={txn.id} className="hover:bg-[#1D2421] transition-colors">
                      <td className="p-3 text-[#9AA8A1] font-mono tabular-nums text-[12px]">
                        {formatDateTime(txn.timestamp)}
                      </td>
                      <td className="p-3 font-medium text-[#F1F5F3]">{txn.description}</td>
                      <td className={`p-3 text-right font-mono tabular-nums font-bold ${
                        txn.type === 'credit' ? 'text-[#4ADE80]' : 'text-[#F1F5F3]'
                      }`}>
                        {txn.type === 'credit' ? '+ ' : '- '}
                        {formatINR(txn.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
};
