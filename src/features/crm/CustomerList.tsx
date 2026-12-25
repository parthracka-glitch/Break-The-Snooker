/* Brex Design System – High Contrast, Geometric Inter, Deep Green & Subtle Orange, Solid Surfaces */

import React, { useState } from 'react';
import { useCustomers } from '../../context/CustomerContext';
import { Customer, MembershipTier } from '../../types/customer.types';
import { SearchInput } from '../../components/ui/SearchInput';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { formatINR } from '../../utils/formatters';
import { CustomerDetailModal } from './CustomerDetailModal';
import { ManualNotebookEntryModal } from '../billing/ManualNotebookEntryModal';
import { Users, UserPlus, Wallet, Phone, Trash2, BookOpen } from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { CustomerListSkeleton } from '../../components/ui/Skeleton';

export const CustomerList: React.FC = () => {
  const {
    customers,
    filteredCustomers,
    searchQuery,
    setSearchQuery,
    addCustomer,
    topUpWallet,
    clearAllCustomers,
    isLoading,
  } = useCustomers();

  const { success, warning } = useToast();

  const [activeDetailCustomer, setActiveDetailCustomer] = useState<Customer | null>(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isManualModalOpen, setIsManualModalOpen] = useState(false);
  const [walletModalCustomer, setWalletModalCustomer] = useState<Customer | null>(null);
  const [rechargeAmount, setRechargeAmount] = useState<number | ''>('');
  const [isClearAllOpen, setIsClearAllOpen] = useState(false);

  // New customer form state
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newTier, setNewTier] = useState<MembershipTier>('standard');
  const [newPrefGame, setNewPrefGame] = useState<'pool' | 'snooker' | 'both'>('both');
  const [newNotes, setNewNotes] = useState('');

  if (isLoading && customers.length === 0) {
    return <CustomerListSkeleton />;
  }

  const handleCreateCustomer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newPhone.trim()) {
      warning('Name and phone number are required.', 'Missing Fields');
      return;
    }

    addCustomer({
      name: newName.trim(),
      phone: newPhone.trim(),
      email: newEmail.trim() || undefined,
      tier: newTier,
      preferredGame: newPrefGame,
      notes: newNotes.trim() || undefined,
    });

    success(`${newName.trim()} has been registered as a member.`, 'Customer Added');
    setIsAddModalOpen(false);
    setNewName('');
    setNewPhone('');
    setNewEmail('');
    setNewNotes('');
  };

  const handleWalletSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = typeof rechargeAmount === 'number' ? rechargeAmount : Number(rechargeAmount);
    if (!walletModalCustomer || !amt || amt <= 0) return;

    topUpWallet(walletModalCustomer.id, amt, 'Counter Cash Recharge');
    setWalletModalCustomer(null);
    setRechargeAmount('');
  };

  const getTierBadge = (tier: MembershipTier) => {
    switch (tier) {
      case 'platinum':
        return <Badge variant="blue" size="sm">PLATINUM</Badge>;
      case 'gold':
        return <Badge variant="gold" size="sm">GOLD</Badge>;
      case 'silver':
        return <Badge variant="slate" size="sm">SILVER</Badge>;
      default:
        return <Badge variant="slate" size="sm">REGULAR</Badge>;
    }
  };

  return (
    <div className="space-y-6">
      {/* Header and Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-[20px] font-medium text-[#10243A] flex items-center gap-2">
            <Users className="w-5 h-5 text-[#0F7B4B] shrink-0" aria-hidden="true" /> Member CRM &amp; Player Profiles
          </h2>
          <p className="text-[14px] text-[#567C8E] mt-0.5">
            Manage player directories, prepaid credit balances, and membership privileges
          </p>
        </div>

        <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2">
          {customers.length > 0 && (
            <Button
              variant="secondary"
              size="md"
              onClick={() => setIsClearAllOpen(true)}
              icon={<Trash2 className="w-4 h-4 text-[#C53045]" aria-hidden="true" />}
              className="text-[#C53045] hover:text-[#E5485D] border-[#E2F0F9]"
            >
              Clear All Customers
            </Button>
          )}
          <Button
            variant="secondary"
            size="md"
            onClick={() => setIsManualModalOpen(true)}
            icon={<BookOpen className="w-4 h-4 text-[#0F7B4B]" aria-hidden="true" />}
            className="w-full sm:w-auto"
          >
            Log Past Visit (Notebook)
          </Button>
          <Button
            variant="primary"
            size="md"
            onClick={() => setIsAddModalOpen(true)}
            icon={<UserPlus className="w-4 h-4" aria-hidden="true" />}
            className="w-full sm:w-auto"
          >
            Register New Member
          </Button>
        </div>
      </div>

      {/* Search and Filters */}
      <div className="flex items-center justify-between gap-4">
        <SearchInput
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="Search"
          className="w-full sm:w-96"
        />
      </div>

      {/* Customer Directory Cards */}
      {filteredCustomers.length === 0 ? (
        <div className="bg-[#FFFFFF] border border-[#E2F0F9] rounded-[8px] p-12 text-center shadow-[0px_2px_8px_rgba(0,0,0,0.08)]">
          <Users className="w-10 h-10 mx-auto mb-3 text-[#567C8E] opacity-60" aria-hidden="true" />
          <h4 className="text-[16px] font-medium text-[#10243A]">No Customer Records</h4>
          <p className="text-[13px] text-[#567C8E] max-w-md mx-auto mt-1 mb-4">
            Your member directory is clean and ready for live customers. Register a new member profile or add walk-in players during billing.
          </p>
          <Button
            variant="primary"
            size="sm"
            onClick={() => setIsAddModalOpen(true)}
            icon={<UserPlus className="w-4 h-4" aria-hidden="true" />}
          >
            Register First Member
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
        {filteredCustomers.map((cust) => (
          <div
            key={cust.id}
            className="min-w-0 bg-[#FFFFFF] border border-[#E2F0F9] rounded-[8px] p-4 sm:p-5 flex flex-col justify-between space-y-4 shadow-[0px_2px_8px_rgba(0,0,0,0.08)] hover:shadow-[0px_4px_16px_rgba(0,0,0,0.12)] transition-shadow"
          >
            {/* Header / Identity */}
            <div>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h4 className="text-[16px] font-medium text-[#10243A] truncate">{cust.name}</h4>
                  <div className="flex items-center gap-1.5 text-[12px] text-[#567C8E] font-mono tabular-nums mt-0.5">
                    <Phone className="w-3.5 h-3.5 text-[#567C8E] shrink-0" aria-hidden="true" />
                    <span className="truncate">{cust.phone}</span>
                  </div>
                </div>
                <div className="shrink-0">{getTierBadge(cust.tier)}</div>
              </div>

              {cust.notes && (
                <p className="text-[12px] text-[#10243A] mt-3 line-clamp-2 bg-[#EAF5FC] border border-[#E2F0F9] p-2.5 rounded-[6px]">
                  {cust.notes}
                </p>
              )}
            </div>

            {/* Stats Metric Bar */}
            <div className="bg-[#EAF5FC] rounded-[6px] p-3 border border-[#E2F0F9] grid grid-cols-3 gap-2 text-center">
              <div className="min-w-0">
                <div className="text-[12px] text-[#567C8E] font-medium">Wallet</div>
                <div className="text-[13px] font-mono tabular-nums font-semibold text-[#0F7B4B] mt-0.5 truncate">
                  {formatINR(cust.walletBalance)}
                </div>
              </div>
              <div className="min-w-0">
                <div className="text-[12px] text-[#567C8E] font-medium">Visits</div>
                <div className="text-[13px] font-mono tabular-nums font-semibold text-[#10243A] mt-0.5 truncate">
                  {cust.totalVisits}
                </div>
              </div>
              <div className="min-w-0">
                <div className="text-[12px] text-[#567C8E] font-medium">Spent</div>
                <div className="text-[13px] font-mono tabular-nums font-semibold text-[#10243A] mt-0.5 truncate">
                  {formatINR(cust.totalSpent)}
                </div>
              </div>
            </div>

            {/* Quick Actions */}
            <div className="flex flex-wrap gap-2 pt-2 border-t border-[#E2F0F9]">
              <Button
                variant="secondary"
                size="sm"
                className="flex-1 min-h-[44px]"
                onClick={() => setWalletModalCustomer(cust)}
                icon={<Wallet className="w-3.5 h-3.5 text-[#0F7B4B]" aria-hidden="true" />}
              >
                Top-Up
              </Button>
              <Button
                variant="secondary"
                size="sm"
                className="flex-1 min-h-[44px]"
                onClick={() => setActiveDetailCustomer(cust)}
              >
                Full Profile
              </Button>
            </div>
          </div>
        ))}
        </div>
      )}

      {/* Add Customer Modal */}
      <Modal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        title="Register Player Profile"
        subtitle="Create CRM account to record preferences, wallet balance, and visit stats"
        maxWidth="md"
        footer={
          <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 w-full">
            <Button variant="secondary" size="md" type="button" onClick={() => setIsAddModalOpen(false)} className="w-full sm:w-auto">
              Cancel
            </Button>
            <Button variant="primary" size="md" type="submit" form="crm-add-customer-form" className="w-full sm:w-auto">
              Save Member
            </Button>
          </div>
        }
      >
        <form id="crm-add-customer-form" onSubmit={handleCreateCustomer} className="space-y-4">
          <div className="space-y-3">
            <div>
              <label htmlFor="cust-add-name" className="block text-[12px] font-medium text-[#10243A] mb-1">Full Name *</label>
              <input
                id="cust-add-name"
                type="text"
                required
                autoComplete="name"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Enter your full name"
                className="tcn-input"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="cust-add-phone" className="block text-[12px] font-medium text-[#10243A] mb-1">Phone Number *</label>
                <input
                  id="cust-add-phone"
                  type="tel"
                  inputMode="tel"
                  required
                  autoComplete="tel"
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  placeholder="Enter your phone number"
                  className="tcn-input font-mono tabular-nums"
                />
              </div>

              <div>
                <label htmlFor="cust-add-email" className="block text-[12px] font-medium text-[#10243A] mb-1">Email (Optional)</label>
                <input
                  id="cust-add-email"
                  type="email"
                  autoComplete="email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="Enter your email address"
                  className="tcn-input"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="cust-add-tier" className="block text-[12px] font-medium text-[#10243A] mb-1">Membership Tier</label>
                <select
                  id="cust-add-tier"
                  value={newTier}
                  onChange={(e) => setNewTier(e.target.value as MembershipTier)}
                  className="tcn-input"
                >
                  <option value="" disabled>Select an option</option>
                  <option value="standard">Standard (0% discount)</option>
                  <option value="silver">Silver Club (10% table, 5% cafe)</option>
                  <option value="gold">Gold Pro (15% table, 10% cafe)</option>
                  <option value="platinum">Platinum Masters (20% table, 15% cafe)</option>
                </select>
              </div>

              <div>
                <label htmlFor="cust-add-game" className="block text-[12px] font-medium text-[#10243A] mb-1">Primary Game</label>
                <select
                  id="cust-add-game"
                  value={newPrefGame}
                  onChange={(e) => setNewPrefGame(e.target.value as 'pool' | 'snooker' | 'both')}
                  className="tcn-input"
                >
                  <option value="" disabled>Select an option</option>
                  <option value="both">Both Pool &amp; Snooker</option>
                  <option value="pool">Pool Specialist</option>
                  <option value="snooker">Snooker Enthusiast</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="cust-add-notes" className="block text-[12px] font-medium text-[#10243A] mb-1">Notes / Preferences</label>
              <input
                id="cust-add-notes"
                type="text"
                value={newNotes}
                onChange={(e) => setNewNotes(e.target.value)}
                placeholder="Enter your notes"
                className="tcn-input"
              />
            </div>
          </div>
        </form>
      </Modal>

      {/* Wallet Top-Up Dialog */}
      <Modal
        isOpen={!!walletModalCustomer}
        onClose={() => setWalletModalCustomer(null)}
        title={`Recharge Wallet · ${walletModalCustomer?.name}`}
        subtitle={`Current balance: ${formatINR(walletModalCustomer?.walletBalance || 0)}`}
        maxWidth="sm"
        footer={
          <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 w-full">
            <Button variant="secondary" size="md" type="button" onClick={() => setWalletModalCustomer(null)} className="w-full sm:w-auto">
              Cancel
            </Button>
            <Button variant="primary" size="md" type="submit" form="crm-wallet-topup-form" icon={<Wallet className="w-4 h-4" aria-hidden="true" />} className="w-full sm:w-auto">
              Add Credits
            </Button>
          </div>
        }
      >
        <form id="crm-wallet-topup-form" onSubmit={handleWalletSubmit} className="space-y-4">
          <div>
            <label htmlFor="cust-wallet-recharge" className="block text-[12px] font-medium text-[#10243A] mb-2">
              Select or Enter Top-Up Amount (₹)
            </label>
            <div className="grid grid-cols-3 gap-2 mb-2">
              {[500, 1000, 2000, 3000, 5000].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setRechargeAmount(amt)}
                  className={`min-h-[44px] rounded-[6px] text-[12px] font-mono tabular-nums font-medium transition-colors ${
                    rechargeAmount === amt
                      ? 'bg-[#1769AA] text-[#FFFFFF]'
                      : 'bg-[#EAF5FC] text-[#10243A] border border-[#E2F0F9] hover:bg-[#10243A]/[0.05]'
                  }`}
                >
                  ₹ {amt}
                </button>
              ))}
            </div>
            <input
              id="cust-wallet-recharge"
              type="number"
              min="1"
              step="any"
              required
              value={rechargeAmount}
              onChange={(e) => setRechargeAmount(e.target.value ? Number(e.target.value) : '')}
              placeholder="Enter the amount"
              className="tcn-input font-mono tabular-nums"
            />
          </div>

          <div className="p-3 bg-[#EAF5FC] border border-[#E2F0F9] rounded-[6px] text-[12px] flex justify-between">
            <span className="text-[#567C8E] font-medium">Balance after credit:</span>
            <span className="font-mono tabular-nums font-bold text-[#0F7B4B]">
              {formatINR((walletModalCustomer?.walletBalance || 0) + (Number(rechargeAmount) || 0))}
            </span>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={isClearAllOpen}
        onClose={() => setIsClearAllOpen(false)}
        onConfirm={clearAllCustomers}
        title="Clear All Customer Records"
        message="This will remove every customer profile and prepaid wallet balance from your CRM directory and cannot be undone."
        confirmLabel="Clear All Customers"
        variant="danger"
        requireTypedText="CLEAR"
      />

      {/* Customer Full Dossier Detail */}
      <CustomerDetailModal
        customer={activeDetailCustomer}
        isOpen={!!activeDetailCustomer}
        onClose={() => setActiveDetailCustomer(null)}
      />

      {/* Manual / Notebook Entry Modal */}
      <ManualNotebookEntryModal
        isOpen={isManualModalOpen}
        onClose={() => setIsManualModalOpen(false)}
      />
    </div>
  );
};

